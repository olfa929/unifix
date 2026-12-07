import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import pg from 'pg';
import { bootstrapAdminInvite } from '../src/auth.mjs';
import { migrate } from '../src/db.mjs';
import { dueSql } from '../src/domain.mjs';
import { startOutboxWorker } from '../src/mail.mjs';
import { createApiServer } from '../src/server.mjs';

export const frontendOrigin = 'http://localhost:3000';
export const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aR1kAAAAASUVORK5CYII=';
export const password = 'For integration tests only ' + randomUUID();

// Creates an isolated schema, migrates it and starts the API. `mail` defaults to a
// recording fake so notification tests can inspect what would have been sent.
export async function fixture(t, { mailEnabled = true } = {}) {
  assert.ok(process.env.TEST_DATABASE_URL, 'Set TEST_DATABASE_URL to a test PostgreSQL database before running npm test.');
  const schema = 'unifix_test_' + randomUUID().replaceAll('-', '');
  const master = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  const isolated = new URL(process.env.TEST_DATABASE_URL);
  isolated.searchParams.set('options', '-c search_path=' + schema);
  const pool = new pg.Pool({ connectionString: isolated.href });
  const sent = [];
  const mail = mailEnabled ? { enabled: true, async send(message) { sent.push(message); } } : undefined;
  const outbox = mail ? startOutboxWorker({ pool, mail, origin: frontendOrigin, dueSql, intervalMs: 3600000, overdueEveryMs: 0 }) : undefined;
  let server;
  let schemaCreated = false;
  t.after(async () => {
    outbox?.stop();
    if (server?.listening) await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    await pool.end();
    try {
      if (schemaCreated) await master.query('DROP SCHEMA ' + schema + ' CASCADE');
    } finally {
      await master.end();
    }
  });
  await master.query('CREATE SCHEMA ' + schema);
  schemaCreated = true;
  assert.equal((await pool.query('SELECT current_schema() AS name')).rows[0].name, schema);
  await migrate(pool);
  // The worker is driven manually by tests through `flush`.
  server = createApiServer({ pool, config: { frontendOrigin, production: false }, mail });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const apiUrl = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  async function request(path, { method = 'GET', body, cookie, headers: extra } = {}) {
    const headers = { Origin: frontendOrigin, ...extra };
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    return fetch(apiUrl + path, { method, headers, body: JSON.stringify(body) });
  }
  async function json(path, { status = 200, ...options } = {}) {
    const response = await request(path, options);
    const data = await response.json();
    assert.equal(response.status, status, path + ': ' + (data.error || response.statusText));
    return data;
  }
  const post = (cookie, body, status) => ({ cookie, method: 'POST', body, status });
  const tokenFrom = (link, pathname = '/activate') => {
    const url = new URL(link);
    assert.equal(url.origin, frontendOrigin);
    assert.equal(url.pathname, pathname);
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    assert.ok(token);
    return token;
  };
  async function activate(name, inviteUrl) {
    const response = await request('/auth/activate', post(undefined, { name, token: tokenFrom(inviteUrl), password }));
    assert.equal(response.status, 200);
    const setCookie = response.headers.getSetCookie()[0];
    const { person } = await response.json();
    return { ...person, cookie: setCookie.split(';')[0], setCookie };
  }
  async function bootstrap() {
    const adminUrl = await bootstrapAdminInvite({ pool, frontendOrigin, email: 'admin@example.test' });
    const admin = await activate('Maintenance office', adminUrl);
    return { admin, adminUrl };
  }
  async function invite(admin, name, role, extra = {}) {
    const email = name.toLowerCase() + '@example.test';
    const { inviteUrl } = await json('/members', post(admin.cookie, { email, role, ...extra }, 201));
    return activate(name, inviteUrl);
  }
  async function flush() {
    sent.length = 0;
    await outbox?.tick();
    return [...sent];
  }
  return { pool, request, json, post, tokenFrom, activate, bootstrap, invite, flush, sent, outbox };
}
