// Vercel serverless entry point: the same UniFix API as backend/src/server.mjs, served
// on the website's own domain so the session cookie stays first-party.
import { createPool } from '../backend/src/db.mjs';
import { dueSql } from '../backend/src/domain.mjs';
import { createMailer, startOutboxWorker } from '../backend/src/mail.mjs';
import { createApiServer, readConfig } from '../backend/src/server.mjs';

let handler;

function init() {
  const config = readConfig();
  const pool = createPool(process.env.DATABASE_URL);
  const mail = createMailer();
  // No background timer in a serverless function: queued emails are sent right after the
  // request that created them (best effort) and by the daily job in api/cron.mjs.
  const outbox = startOutboxWorker({ pool, mail, origin: config.frontendOrigin, dueSql, intervalMs: 24 * 3600000 });
  const server = createApiServer({ pool, config, mail, outbox });
  return server.listeners('request')[0];
}

export default function unifixApi(req, res) {
  try {
    handler ??= init();
  } catch (error) {
    // Configuration problems (missing DATABASE_URL, wrong origin) get a clear answer instead of a crash.
    console.error('UniFix API configuration error:', error.message);
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({ error: 'UniFix is not configured yet: ' + error.message }));
  }
  return handler(req, res);
}
