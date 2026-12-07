import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pg from 'pg';
import { migrate } from '../src/db.mjs';
import { fixture, password, photo } from './helpers.mjs';

test('maintenance operations: rooms, duplicates, photos, reassignment, SLA, analytics and email', async t => {
  const { json, post, request, tokenFrom, bootstrap, invite, flush, pool, sent } = await fixture(t);
  const { admin } = await bootstrap();
  const student = await invite(admin, 'Lina', 'Student');
  const professor = await invite(admin, 'Sami', 'Professor');
  const electrician = await invite(admin, 'Ines', 'Technician', { specialties: ['Electrical'] });
  const itTech = await invite(admin, 'Amal', 'Technician', { specialties: ['IT & network', 'Equipment'] });
  await flush();

  await t.test('administrators manage the room catalogue and reports must use it', async () => {
    await json('/rooms', post(student.cookie, { numbers: '101' }, 403));
    await json('/rooms', post(admin.cookie, { numbers: 'Main hall' }, 422));
    const { saved, rooms } = await json('/rooms', post(admin.cookie, { numbers: '101-103, 007', building: 'Bloc A', floor: '1', label: 'Salle TP' }));
    assert.equal(saved, 4);
    assert.deepEqual(rooms.map(r => r.number), ['007', '101', '102', '103']);
    await json('/rooms', post(admin.cookie, { numbers: '103', building: 'Bloc A', active: false }));
    const workspace = await json('/workspace', { cookie: student.cookie });
    assert.deepEqual(workspace.rooms.map(r => r.number), ['007', '101', '102']);
    assert.equal(workspace.features.email, true);
    assert.equal(workspace.sla.reviewHours, 48);
    await json('/reports', post(student.cookie, { title: 'Lamp', description: 'Broken', category: 'Electrical', room: '103' }, 422));
    await json('/reports', post(student.cookie, { title: 'Lamp', description: 'Broken', category: 'Electrical', room: '999' }, 422));
    assert.equal((await json('/workspace', { cookie: admin.cookie })).rooms.length, 4);
  });

  let reportId;
  await t.test('new reports notify the administrator and accept several before photos', async () => {
    await json('/reports', post(student.cookie, { title: 'x', description: 'y', category: 'Electrical', room: '101', photos: [photo, photo, photo, photo] }, 422));
    const { report } = await json('/reports', post(student.cookie,
      { title: 'Sockets dead', description: 'No power on the left wall.', category: 'Electrical', room: '101', photos: [photo, photo] }, 201));
    reportId = report.id;
    assert.equal(report.photos.length, 2);
    assert.ok(report.photos.every(p => p.kind === 'before' && p.src === photo));
    assert.equal(report.photo, photo);
    assert.equal(report.building, 'Bloc A');
    assert.equal(report.history[0].kind, 'submitted');
    const mails = await flush();
    assert.deepEqual(mails.map(m => m.to), ['admin@example.test']);
    assert.match(mails[0].subject, new RegExp(reportId));
    assert.match(mails[0].text, /report=UF-/);
  });

  await t.test('members see open reports in a salle and follow them instead of duplicating', async () => {
    const { reports } = await json('/rooms/101/open', { cookie: professor.cookie });
    assert.deepEqual(reports.map(r => r.id), [reportId]);
    assert.equal(reports[0].mine, false);
    await json('/rooms/101/open', { cookie: electrician.cookie, status: 403 });
    await json('/reports/' + reportId, { cookie: professor.cookie, status: 404 });
    await json('/reports/' + reportId + '/follow', post(student.cookie, { follow: true }, 409));
    const { report } = await json('/reports/' + reportId + '/follow', post(professor.cookie, { follow: true }));
    assert.equal(report.following, true);
    assert.equal(report.followerCount, 1);
    assert.equal(report.history.at(-1).kind, 'followed');
    const workspace = await json('/workspace', { cookie: professor.cookie });
    assert.deepEqual(workspace.reports.map(r => r.id), [reportId]);
    await json('/reports/' + reportId + '/comments', post(professor.cookie, { note: 'Same issue during my lecture.' }));
    const mails = await flush();
    assert.deepEqual(mails.map(m => m.to), ['lina@example.test']);
    assert.match(mails[0].text, /Same issue during my lecture/);
  });

  await t.test('administration assigns, reassigns and unassigns; notifications follow the work', async () => {
    const actions = '/reports/' + reportId + '/actions';
    const { report } = await json(actions, post(admin.cookie, { action: 'assign', technicianId: electrician.id, priority: 'High' }));
    assert.equal(report.status, 'Assigned');
    assert.ok(report.assignedAt);
    assert.ok(Date.parse(report.dueAt) - Date.parse(report.assignedAt) === 48 * 3600 * 1000);
    let mails = await flush();
    assert.deepEqual(mails.map(m => m.to).sort(), ['ines@example.test', 'lina@example.test', 'sami@example.test']);
    assert.ok(mails.find(m => m.to === 'ines@example.test').subject.includes('intervention'), 'French is the default language');

    await json(actions, post(admin.cookie, { action: 'reassign', technicianId: electrician.id }, 422));
    await json(actions, post(electrician.cookie, { action: 'start' }));
    const reassigned = (await json(actions, post(admin.cookie, { action: 'reassign', technicianId: itTech.id }))).report;
    assert.equal(reassigned.status, 'Assigned');
    assert.equal(reassigned.technicianId, itTech.id);
    assert.equal(reassigned.startedAt, null);
    assert.equal(reassigned.history.at(-1).kind, 'reassigned');
    await json('/reports/' + reportId, { cookie: electrician.cookie, status: 404 });
    mails = await flush();
    assert.ok(mails.some(m => m.to === 'amal@example.test'));
    assert.ok(mails.some(m => m.to === 'ines@example.test'));

    await json(actions, post(admin.cookie, { action: 'priority', priority: 'High' }, 422));
    await json(actions, post(admin.cookie, { action: 'priority', priority: 'Low' }));
    const back = (await json(actions, post(admin.cookie, { action: 'unassign', note: 'Needs a site visit first.' }))).report;
    assert.equal(back.status, 'Submitted');
    assert.equal(back.technicianId, null);
    await json(actions, post(admin.cookie, { action: 'assign', technicianId: electrician.id }));
  });

  await t.test('technicians resolve with after photos and the reporter is told', async () => {
    const actions = '/reports/' + reportId + '/actions';
    await json(actions, post(electrician.cookie, { action: 'start' }));
    await flush();
    const { report } = await json(actions, post(electrician.cookie, { action: 'resolve', note: 'Replaced the breaker.', photos: [photo] }));
    assert.equal(report.status, 'Resolved');
    assert.ok(report.closedAt);
    assert.deepEqual(report.photos.map(p => p.kind), ['before', 'before', 'after']);
    assert.equal(report.dueAt, null);
    const mails = await flush();
    assert.deepEqual(mails.map(m => m.to).sort(), ['admin@example.test', 'lina@example.test', 'sami@example.test']);
    await json('/reports/' + reportId + '/follow', post(student.cookie, { follow: true }, 409));
  });

  await t.test('overdue reports are flagged and notified once', async () => {
    const { report } = await json('/reports', post(professor.cookie, { title: 'Wi-Fi down', description: 'No signal.', category: 'IT & network', room: '102' }, 201));
    await pool.query("UPDATE reports SET created_at = now() - interval '3 days' WHERE id = $1", [report.id]);
    const { reports } = await json('/workspace', { cookie: admin.cookie });
    assert.equal(reports.find(r => r.id === report.id).overdue, true);
    const mails = await flush();
    assert.ok(mails.some(m => m.to === 'admin@example.test' && /Délai dépassé/.test(m.subject)));
  });

  await t.test('analytics summarise volumes, timings, rooms and technician workload', async () => {
    await json('/analytics', { cookie: student.cookie, status: 403 });
    await json('/analytics?days=7', { cookie: admin.cookie, status: 422 });
    const data = await json('/analytics?days=90', { cookie: admin.cookie });
    assert.equal(data.summary.total, 2);
    assert.equal(data.summary.resolved, 1);
    assert.equal(data.summary.overdue, 1);
    assert.equal(data.summary.slaCompliance, 100);
    assert.equal(typeof data.summary.avgResolutionHours, 'number');
    assert.equal(data.byMonth.length, 12);
    assert.deepEqual(data.byRoom.map(r => r.room).sort(), ['101', '102']);
    const ines = data.technicians.find(tech => tech.name === 'Ines');
    assert.equal(ines.resolved, 1);
    assert.deepEqual(ines.specialties, ['Electrical']);
    assert.equal((await json('/analytics?days=0', { cookie: admin.cookie })).days, 0);
  });

  await t.test('members can be deactivated and reactivated; technicians with open jobs are protected', async () => {
    const { reports } = await json('/workspace', { cookie: admin.cookie });
    const wifi = reports.find(r => r.title === 'Wi-Fi down');
    await json('/reports/' + wifi.id + '/actions', post(admin.cookie, { action: 'assign', technicianId: itTech.id }));
    await json('/members', post(admin.cookie, { email: itTech.email, action: 'deactivate' }, 409));
    await json('/members', post(admin.cookie, { email: admin.email, action: 'deactivate' }, 409));
    const { member } = await json('/members', post(admin.cookie, { email: student.email, action: 'deactivate' }));
    assert.equal(member.status, 'deactivated');
    await json('/workspace', { cookie: student.cookie, status: 401 });
    await json('/auth/login', post(undefined, { email: student.email, password }, 403));
    await json('/members', post(admin.cookie, { email: student.email, action: 'reactivate' }));
    await json('/auth/login', post(undefined, { email: student.email, password }));
    const members = (await json('/workspace', { cookie: admin.cookie })).members;
    assert.deepEqual(members.find(m => m.email === 'ines@example.test').specialties, ['Electrical']);
    await json('/members', post(admin.cookie, { email: 'ines@example.test', role: 'Technician', specialties: ['Plumbing', 'Bad'] }, 422));
  });

  await t.test('password reset by email and from the administrator; password change signs out other devices', async () => {
    await flush();
    await json('/auth/forgot', post(undefined, { email: 'nobody@example.test' }));
    await json('/auth/forgot', post(undefined, { email: professor.email }));
    await new Promise(resolve => setTimeout(resolve, 50));
    const resetMail = sent.find(m => m.to === professor.email && /reset#token=/.test(m.text));
    assert.match(resetMail.text, /\/reset#token=/);
    assert.equal(sent.filter(m => m.to === 'nobody@example.test').length, 0);
    const { resetUrl, emailed } = await json('/members', post(admin.cookie, { email: professor.email, action: 'reset-link' }));
    assert.equal(emailed, true);
    const token = tokenFrom(resetUrl, '/reset');
    await json('/auth/reset', post(undefined, { token, password: 'short' }, 422));
    const newPassword = 'A brand new password ' + randomUUID();
    const reset = await request('/auth/reset', post(undefined, { token, password: newPassword }));
    assert.equal(reset.status, 200);
    await json('/auth/reset', post(undefined, { token, password: newPassword }, 400));
    await json('/workspace', { cookie: professor.cookie, status: 401 });
    const cookie = reset.headers.getSetCookie()[0].split(';')[0];
    await json('/auth/password', post(cookie, { currentPassword: 'wrong', newPassword: password }, 422));
    const changed = await request('/auth/password', post(cookie, { currentPassword: newPassword, newPassword: password }));
    assert.equal(changed.status, 200);
    await json('/workspace', { cookie, status: 401 });
    await json('/auth/login', post(undefined, { email: professor.email, password }));
  });

  await t.test('account preferences control language and notification emails', async () => {
    const login = await request('/auth/login', post(undefined, { email: student.email, password }));
    const studentCookie = login.headers.getSetCookie()[0].split(';')[0];
    await json('/account', post(studentCookie, { language: 'xx' }, 422));
    const { person } = await json('/account', post(studentCookie, { language: 'ar', emailNotifications: false, name: 'Lina B.' }));
    assert.equal(person.language, 'ar');
    assert.equal(person.emailNotifications, false);
    const { person: tech } = await json('/account', post(electrician.cookie, { language: 'en' }));
    assert.equal(tech.language, 'en');
    await flush();
    const profLogin = await request('/auth/login', post(undefined, { email: professor.email, password }));
    const profCookie = profLogin.headers.getSetCookie()[0].split(';')[0];
    const { report } = await json('/reports', post(profCookie, { title: 'Chair', description: 'Broken leg.', category: 'Furniture', room: '007' }, 201));
    await json('/reports/' + report.id + '/actions', post(admin.cookie, { action: 'assign', technicianId: electrician.id }));
    const mails = await flush();
    assert.match(mails.find(m => m.to === 'ines@example.test').subject, /New repair assigned/);
  });
});

test('email features degrade gracefully when no provider is configured', async t => {
  const { json, post, bootstrap } = await fixture(t, { mailEnabled: false });
  const { admin } = await bootstrap();
  await json('/auth/forgot', post(undefined, { email: admin.email }, 503));
  const created = await json('/members', post(admin.cookie, { email: 'new@example.test', role: 'Student' }, 201));
  assert.equal(created.emailed, false);
  assert.ok(created.inviteUrl);
  assert.equal((await json('/workspace', { cookie: admin.cookie })).features.email, false);
});

test('migration 003 upgrades a database that already holds reports', async t => {
  assert.ok(process.env.TEST_DATABASE_URL);
  const schema = 'unifix_upgrade_' + randomUUID().replaceAll('-', '');
  const master = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  const url = new URL(process.env.TEST_DATABASE_URL);
  url.searchParams.set('options', '-c search_path=' + schema);
  const pool = new pg.Pool({ connectionString: url.href });
  t.after(async () => {
    await pool.end();
    await master.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
    await master.end();
  });
  await master.query('CREATE SCHEMA ' + schema);
  await pool.query('CREATE TABLE schema_migrations (filename text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
  for (const file of ['001_core.sql', '002_auth.sql']) {
    const sql = await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8');
    await pool.query(sql);
    await pool.query('INSERT INTO schema_migrations VALUES ($1, $2)', [file, createHash('sha256').update(sql).digest('hex')]);
  }
  const [owner, tech] = [randomUUID(), randomUUID()];
  await pool.query(`INSERT INTO users(id,email,name,role,password_hash) VALUES ($1,'s@x.test','S','Student','x'), ($2,'t@x.test','T','Technician','x')`, [owner, tech]);
  await pool.query(`INSERT INTO reports(owner_id,technician_id,title,category,room,description,status) VALUES
    ($1,NULL,'A','Other','12','d','Submitted'), ($1,$2,'B','Other','12','d','Resolved'), ($1,NULL,'C','Other','044','d','Rejected')`, [owner, tech]);
  await pool.query(`INSERT INTO report_events(report_id,actor_id,message) VALUES ('UF-1',$1,'Report submitted.'), ('UF-2',$2,'Assigned to T with high priority.'), ('UF-2',$2,'Repair started.')`, [owner, tech]);
  await pool.query(`INSERT INTO report_photos(report_id,mime_type,content) VALUES ('UF-1','image/png','\\x89')`);
  await migrate(pool);
  assert.deepEqual((await pool.query('SELECT number FROM rooms ORDER BY number')).rows.map(r => r.number), ['044', '12']);
  const rows = (await pool.query('SELECT id, assigned_at IS NOT NULL AS a, started_at IS NOT NULL AS s, closed_at IS NOT NULL AS c FROM reports ORDER BY id')).rows;
  assert.deepEqual(rows, [{ id: 'UF-1', a: false, s: false, c: false }, { id: 'UF-2', a: true, s: true, c: true }, { id: 'UF-3', a: false, s: false, c: true }]);
  assert.deepEqual((await pool.query('SELECT kind FROM report_photos')).rows, [{ kind: 'before' }]);
  assert.equal((await pool.query("SELECT count(*)::int AS n FROM report_events WHERE kind IS NOT NULL")).rows[0].n, 2);
  await migrate(pool);
});
