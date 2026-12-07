import assert from 'node:assert/strict';
import test from 'node:test';
import { bootstrapAdminInvite } from '../src/auth.mjs';
import { fixture as sharedFixture, frontendOrigin, photo } from './helpers.mjs';

const fixture = t => sharedFixture(t, { mailEnabled: false });

test('standalone API authenticates members and enforces the salle repair workflow over HTTP', async t => {
  const { pool, request, json } = await fixture(t);
  const { password } = await import('./helpers.mjs');
  const post = (cookie, body, status) => ({ cookie, method: 'POST', body, status });
  const tokenFrom = inviteUrl => {
    const url = new URL(inviteUrl);
    assert.equal(url.origin, frontendOrigin);
    assert.equal(url.pathname, '/activate');
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    assert.ok(token);
    return token;
  };
  async function activate(name, inviteUrl) {
    const body = { name, token: tokenFrom(inviteUrl), password };
    const response = await request('/auth/activate', post(undefined, body));
    assert.equal(response.status, 200);
    const setCookie = response.headers.getSetCookie()[0];
    assert.match(setCookie, /;\s*HttpOnly\b/i);
    assert.match(setCookie, /;\s*SameSite=Lax\b/i);
    const { person } = await response.json();
    return { ...person, cookie: setCookie.split(';')[0] };
  }
  const adminUrl = await bootstrapAdminInvite({ pool, frontendOrigin, email: 'admin@example.test' });
  const admin = await activate('Maintenance office', adminUrl);
  assert.equal(admin.role, 'Administrator');
  await json('/rooms', post(admin.cookie, { numbers: '007' }));
  async function invite(name, role) {
    const email = name.toLowerCase() + '@example.test';
    const { inviteUrl } = await json('/members', post(admin.cookie, { email, role }, 201));
    return activate(name, inviteUrl);
  }

  await t.test('only the configured frontend can make browser writes', async () => {
    const allow = await request('/auth/login', {
      method: 'OPTIONS', headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
    });
    assert.equal(allow.status, 204);
    assert.equal(allow.headers.get('access-control-allow-origin'), frontendOrigin);
    assert.equal(allow.headers.get('access-control-allow-credentials'), 'true');
    const denied = await request('/members', {
      ...post(admin.cookie, { email: 'unapproved@example.test', role: 'Professor' }),
      headers: { Origin: 'https://unrelated.example.test' },
    });
    assert.equal(denied.status, 403);
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
    assert.equal((await json('/workspace', { cookie: admin.cookie })).members.some(m => m.email === 'unapproved@example.test'), false);
  });

  await t.test('sign-in requires a valid reusable account, activation links are single-use, logout revokes the session', async () => {
    await json('/workspace', { status: 401, headers: { 'oai-authenticated-user-id': admin.id, 'oai-authenticated-user-email': admin.email } });
    await json('/auth/activate', post(undefined, { name: 'Reuse', password, token: tokenFrom(adminUrl) }, 400));
    await json('/auth/login', post(undefined, { email: admin.email, password: 'Incorrect password' }, 401));
    const signedIn = await request('/auth/login', post(undefined, { email: admin.email, password }));
    assert.equal(signedIn.status, 200);
    const cookie = signedIn.headers.getSetCookie()[0].split(';')[0];
    assert.equal((await json('/workspace', { cookie })).person.id, admin.id);
    const logout = await request('/auth/logout', post(cookie, {}));
    assert.ok([200, 204].includes(logout.status));
    await json('/workspace', { cookie, status: 401 });
  });

  const student = await invite('Lina', 'Student');
  const professor = await invite('Sami', 'Professor');
  const tech = await invite('Ines', 'Technician');
  const otherTech = await invite('Amal', 'Technician');
  for (const person of [student, professor, tech, otherTech]) {
    const workspace = await json('/workspace', { cookie: person.cookie });
    assert.equal(workspace.person.role, person.role);
    assert.equal(workspace.person.id, person.id);
    assert.deepEqual(workspace.members, []);
  }
  const input = { title: 'Projector signal', description: 'The image disappears after ten minutes.', room: '007', category: 'Equipment' };
  const { report } = await json('/reports', post(student.cookie, { ...input, photo }, 201));
  const { report: facultyReport } = await json('/reports', post(professor.cookie, input, 201));
  const path = '/reports/' + report.id;
  const actions = path + '/actions';
  await t.test('students and professors see only their own reports and attached photos', async () => {
    assert.equal(report.room, '007');
    assert.notEqual(report.id, facultyReport.id);
    assert.equal((await json(path, { cookie: student.cookie })).report.photo, photo);
    await json(path, { cookie: professor.cookie, status: 404 });
    await json('/reports/' + facultyReport.id, { cookie: student.cookie, status: 404 });
    const studentList = await json('/workspace', { cookie: student.cookie });
    assert.deepEqual(studentList.reports.map(r => r.id), [report.id]);
    assert.equal(studentList.reports[0].photo, null);
    await json('/reports', post(student.cookie, { ...input, room: 'Main Hall' }, 422));
    await json('/members', post(student.cookie, { email: student.email, role: 'Technician' }, 403));
    assert.equal((await json('/workspace', { cookie: admin.cookie })).reports.length, 2);
  });

  await t.test('administration assigns repairs, technicians update only their own jobs, and reporters see the dated result', async () => {
    const assignment = { action: 'assign', technicianId: tech.id, priority: 'High' };
    await json(actions, post(student.cookie, assignment, 403));
    await json(path, { cookie: tech.cookie, status: 404 });
    assert.equal((await json(actions, post(admin.cookie, assignment))).report.status, 'Assigned');
    await json(actions, post(admin.cookie, assignment, 409));
    await json(path, { cookie: otherTech.cookie, status: 404 });
    await json(actions, post(otherTech.cookie, { action: 'start' }, 404));
    await json('/members', post(admin.cookie, { email: tech.email, role: 'Professor' }, 409));
    assert.equal((await json('/workspace', { cookie: tech.cookie })).reports[0].id, report.id);
    assert.equal((await json(path, { cookie: tech.cookie })).report.photo, photo);
    await json(actions, post(tech.cookie, { action: 'start' }));
    await json(path + '/comments', post(tech.cookie, { note: 'Testing a replacement cable.' }));
    await json(actions, post(tech.cookie, { action: 'resolve', note: '' }, 422));
    await json(actions, post(tech.cookie, { action: 'resolve', note: 'Replaced the HDMI cable.' }));
    const { report: repaired } = await json(path, { cookie: student.cookie });
    assert.equal(repaired.status, 'Resolved');
    assert.equal(repaired.history.length, 5);
    assert.ok(repaired.history.every(event => Number.isFinite(Date.parse(event.at))));
    assert.match(repaired.history.at(-1).text, /Replaced the HDMI cable/);
    assert.equal(repaired.history.at(-1).actorId, tech.id);
  });

  await t.test('a rejection records the administrator’s reason for the professor', async () => {
    const actions = '/reports/' + facultyReport.id + '/actions';
    await json(actions, post(admin.cookie, { action: 'reject', note: '  ' }, 422));
    await json(actions, post(admin.cookie, { action: 'reject', note: 'The replacement is already scheduled.' }));
    const { report } = await json('/reports/' + facultyReport.id, { cookie: professor.cookie });
    assert.equal(report.status, 'Rejected');
    assert.match(report.history.at(-1).text, /replacement is already scheduled/);
  });
});
