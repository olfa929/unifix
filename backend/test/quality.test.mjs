import assert from 'node:assert/strict';
import test from 'node:test';
import { maintenanceDueAlerts, snapshotKpis } from '../src/quality.mjs';
import { fixture, frontendOrigin } from './helpers.mjs';

test('quality management: audit trail, safety, equipment, corrective actions, KPIs, exports, review', async t => {
  const { json, post, request, bootstrap, invite, flush, pool, sent } = await fixture(t);
  const { admin } = await bootstrap();
  const student = await invite(admin, 'Lina', 'Student');
  const tech = await invite(admin, 'Ines', 'Technician', { specialties: ['Electrical'] });
  await json('/rooms', post(admin.cookie, { numbers: '101-103', building: 'Bloc A' }));
  await flush();

  await t.test('report history and reports are append-only in the database', async () => {
    const { report } = await json('/reports', post(student.cookie, { title: 'Lamp', description: 'Flickers', category: 'Electrical', room: '101' }, 201));
    await assert.rejects(pool.query("UPDATE report_events SET message = 'edited'"), /append-only/);
    await assert.rejects(pool.query('DELETE FROM report_events'), /append-only/);
    await assert.rejects(pool.query('DELETE FROM reports WHERE id = $1', [report.id]), /append-only/);
  });

  await t.test('administrative actions are recorded in a verifiable hash chain', async () => {
    const { entries, integrity } = await json('/audit', { cookie: admin.cookie });
    assert.equal(integrity.ok, true);
    const actions = entries.map(e => e.action);
    for (const expected of ['account.activated', 'member.invite', 'rooms.save']) assert.ok(actions.includes(expected), expected);
    await json('/audit', { cookie: tech.cookie, status: 403 });
    await assert.rejects(pool.query("UPDATE audit_log SET target = 'x'"), /append-only/);
    // A database superuser could bypass the trigger; the hash chain still exposes it.
    const tamper = async value => pool.query(`DO $$ BEGIN
      ALTER TABLE audit_log DISABLE TRIGGER audit_log_append_only;
      UPDATE audit_log SET target = ${value} WHERE seq = (SELECT min(seq) + 1 FROM audit_log);
      ALTER TABLE audit_log ENABLE TRIGGER audit_log_append_only; END $$`);
    const original = (await pool.query('SELECT target FROM audit_log WHERE seq = (SELECT min(seq) + 1 FROM audit_log)')).rows[0].target;
    await tamper("'tampered'");
    const broken = await json('/audit', { cookie: admin.cookie });
    assert.equal(broken.integrity.ok, false);
    await tamper("'" + original.replace(/'/g, "''") + "'");
    assert.equal((await json('/audit', { cookie: admin.cookie })).integrity.ok, true);
  });

  let safetyId;
  await t.test('safety hazards get 4-hour review targets and an immediate alert', async () => {
    const { report } = await json('/reports', post(student.cookie, { title: 'Exposed wires', description: 'Live wires near the door.', category: 'Electrical', room: '102', safety: true }, 201));
    safetyId = report.id;
    assert.equal(report.safety, true);
    assert.equal(Date.parse(report.dueAt) - Date.parse(report.createdAt), 4 * 3600 * 1000);
    const mails = await flush();
    assert.ok(mails.some(m => m.to === 'admin@example.test' && m.subject.includes('⚠')));
    await json('/reports/' + safetyId + '/actions', post(admin.cookie, { action: 'safety', safety: true }, 422));
    const { report: assigned } = await json('/reports/' + safetyId + '/actions', post(admin.cookie, { action: 'assign', technicianId: tech.id, priority: 'Low' }));
    assert.equal(Date.parse(assigned.dueAt) - Date.parse(assigned.assignedAt), 24 * 3600 * 1000);
  });

  let equipmentId, planId;
  await t.test('equipment register, calibration plans and immutable maintenance records', async () => {
    await json('/equipment', post(tech.cookie, { name: 'x', category: 'Equipment', room: '101' }, 403));
    ({ id: equipmentId } = await json('/equipment', post(admin.cookie, { name: 'ECG simulator', category: 'Equipment', room: '103', calibrationRequired: true, inventoryCode: 'INV-77' }, 201)));
    await json('/maintenance-plans', post(admin.cookie, { title: 'Calibration', kind: 'Calibration', room: '103', intervalDays: 365, nextDue: '2026-01-01' }, 422));
    const today = new Date().toISOString().slice(0, 10);
    ({ id: planId } = await json('/maintenance-plans', post(admin.cookie, { title: 'Annual calibration', kind: 'Calibration', equipmentId, intervalDays: 365, nextDue: today, technicianId: tech.id }, 201)));
    assert.equal(await maintenanceDueAlerts(pool, { enabled: true, send: async () => {} }, frontendOrigin), 1);
    assert.equal(await maintenanceDueAlerts(pool, { enabled: true, send: async () => {} }, frontendOrigin), 0);
    const reminders = await flush();
    assert.ok(reminders.some(m => m.to === 'ines@example.test' && /Annual calibration/.test(m.subject)));

    await json('/maintenance-plans/' + planId + '/records', post(tech.cookie, { outcome: 'Done' }, 422));
    await json('/maintenance-plans/' + planId + '/records', post(tech.cookie, { outcome: 'Failed' }, 422));
    await json('/maintenance-plans/' + planId + '/records', post(tech.cookie, { outcome: 'Failed', notes: 'Drift of 4 %.' }));
    let { equipment, plans } = await json('/assets', { cookie: tech.cookie });
    assert.equal(equipment.find(e => e.id === equipmentId).status, 'Out of service');
    assert.equal(plans.find(p => p.id === planId).lastOutcome, 'Failed');
    assert.ok((await flush()).some(m => m.to === 'admin@example.test'));
    const { plan } = await json('/maintenance-plans/' + planId + '/records', post(tech.cookie, { outcome: 'Passed', certificate: 'CAL-2026-001' }));
    assert.equal(plan.records.length, 2);
    assert.equal(plan.records[0].onTime, true);
    ({ equipment } = await json('/assets', { cookie: admin.cookie }));
    assert.equal(equipment.find(e => e.id === equipmentId).status, 'In service');
    await assert.rejects(pool.query('DELETE FROM maintenance_records'), /append-only/);
    await json('/assets', { cookie: student.cookie, status: 403 });
    // Reports can point at equipment in the same salle only.
    await json('/reports', post(student.cookie, { title: 'ECG', description: 'No signal', category: 'Equipment', room: '101', equipmentId }, 422));
    const { report } = await json('/reports', post(student.cookie, { title: 'ECG', description: 'No signal', category: 'Equipment', room: '103', equipmentId }, 201));
    assert.equal(report.equipmentName, 'ECG simulator');
  });

  let actionId;
  await t.test('recurring problems are suggested and corrective actions follow a verified lifecycle', async () => {
    for (let i = 0; i < 2; i++) await json('/reports', post(student.cookie, { title: 'Lamp again ' + i, description: 'Flickers', category: 'Electrical', room: '101' }, 201));
    const { suggestions } = await json('/corrective-actions', { cookie: admin.cookie });
    const recurring = suggestions.find(s => s.source === 'Recurring problem' && s.room === '101');
    assert.equal(recurring.count, 3);
    assert.ok(suggestions.some(s => s.source === 'Safety' && s.reportIds[0] === safetyId));
    await json('/corrective-actions', post(tech.cookie, { title: 'x', source: 'Other', description: 'x' }, 403));
    const created = await json('/corrective-actions', post(admin.cookie, {
      title: 'Lighting in 101 keeps failing', source: 'Recurring problem', room: '101', category: 'Electrical', reportIds: recurring.reportIds,
      description: 'Three lighting failures in 90 days.', ownerId: tech.id, dueDate: '2099-01-01' }, 201));
    actionId = created.action.id;
    assert.equal(created.action.reports.length, 3);
    assert.ok((await flush()).some(m => m.to === 'ines@example.test' && m.subject.includes(actionId)));
    assert.equal((await json('/corrective-actions', { cookie: admin.cookie })).suggestions.some(s => s.source === 'Recurring problem' && s.room === '101'), false);
    const path = '/corrective-actions/' + actionId;
    assert.deepEqual((await json('/corrective-actions', { cookie: tech.cookie })).actions.map(a => a.id), [actionId]);
    await json(path, post(tech.cookie, { action: 'update', rootCause: 'Ballast overheating.', actionPlan: 'Replace all ballasts with LED drivers.' }));
    await json(path, post(tech.cookie, { action: 'start' }));
    await json(path, post(tech.cookie, { action: 'implement', note: 'Drivers replaced.' }));
    await json(path, post(tech.cookie, { action: 'verify', effective: true, note: 'x' }, 403));
    let { action } = await json(path, post(admin.cookie, { action: 'verify', effective: false, note: 'Failed again after two weeks.' }));
    assert.equal(action.status, 'In progress');
    assert.equal(action.reopenCount, 1);
    await json(path, post(tech.cookie, { action: 'implement', note: 'Wiring replaced as well.' }));
    ({ action } = await json(path, post(admin.cookie, { action: 'verify', effective: true, note: 'No failure in 30 days.' })));
    assert.equal(action.status, 'Closed');
    assert.ok(action.closedAt);
    assert.deepEqual(action.events.map(e => e.kind), ['created', 'update', 'start', 'implement', 'verify', 'implement', 'verify']);
    await json(path, post(admin.cookie, { action: 'cancel', note: 'x' }, 409));
    await assert.rejects(pool.query('DELETE FROM corrective_actions'), /append-only/);
  });

  await t.test('KPIs compare with targets; targets are audited; monthly snapshots are immutable', async () => {
    const data = await json('/kpis?days=90', { cookie: admin.cookie });
    const kpi = key => data.kpis.find(k => k.key === key);
    assert.equal(kpi('capa_opened').value, 1);
    assert.equal(kpi('capa_effective_pct').value, 0);
    assert.equal(kpi('capa_effective_pct').status, 'off');
    assert.equal(kpi('calibration_compliance_pct').value, 100);
    assert.equal(kpi('safety_count').value, 1);
    assert.equal(kpi('repeat_pct').value > 0, true);
    assert.equal(kpi('pm_on_time_pct').value, 100);
    await json('/kpis', { cookie: tech.cookie, status: 403 });
    await json('/kpis/targets', post(admin.cookie, { key: 'on_target_pct', target: 150 }, 422));
    await json('/kpis/targets', post(admin.cookie, { key: 'capa_effective_pct', target: 0 }));
    assert.equal((await json('/kpis?days=90', { cookie: admin.cookie })).kpis.find(k => k.key === 'capa_effective_pct').status, 'ok');
    assert.ok((await json('/audit', { cookie: admin.cookie })).entries.some(e => e.action === 'kpi.target'));

    await pool.query("UPDATE reports SET created_at = created_at - interval '75 days'");
    assert.ok(await snapshotKpis(pool) >= 2);
    assert.equal(await snapshotKpis(pool), 0);
    const rows = (await pool.query('SELECT count(DISTINCT month)::int AS months FROM kpi_snapshots')).rows[0];
    assert.ok(rows.months >= 2);
    await assert.rejects(pool.query('UPDATE kpi_snapshots SET value = 1'), /append-only/);
    const trend = (await json('/kpis?days=365', { cookie: admin.cookie })).kpis.find(k => k.key === 'safety_count').trend;
    assert.ok(trend.length >= 2);
  });

  await t.test('registers export as Excel-friendly CSV and every export is logged', async () => {
    await json('/reports', post(student.cookie, { title: '=HYPERLINK("x")', description: 'Formula; with "quotes"', category: 'Other', room: '101' }, 201));
    const response = await request('/export/reports?from=2000-01-01', { cookie: admin.cookie });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/csv/);
    assert.match(response.headers.get('content-disposition'), /unifix-reports-2000-01-01-/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.deepEqual([...bytes.slice(0, 3)], [0xEF, 0xBB, 0xBF]);
    const body = new TextDecoder().decode(bytes);
    assert.ok(body.includes(`'=HYPERLINK(""x"")`));
    for (const name of ['history', 'audit-log', 'corrective-actions', 'equipment', 'maintenance', 'kpis']) {
      assert.equal((await request('/export/' + name, { cookie: admin.cookie })).status, 200, name);
    }
    assert.equal((await request('/export/passwords', { cookie: admin.cookie })).status, 404);
    assert.equal((await request('/export/reports', { cookie: tech.cookie })).status, 403);
    assert.ok((await json('/audit', { cookie: admin.cookie })).entries.filter(e => e.action === 'export').length >= 7);
  });

  await t.test('the management review gathers performance, actions, maintenance and integrity', async () => {
    const review = await json('/management-review?from=2000-01-01', { cookie: admin.cookie });
    assert.equal(review.integrity.ok, true);
    assert.ok(review.integrity.entries > 10);
    assert.equal(review.capa.closed.length, 1);
    assert.equal(review.reports.safety.length, 1);
    assert.equal(review.maintenance.records.total, 2);
    assert.equal(review.indicators.length, 19);
    assert.ok(Array.isArray(review.offTarget));
    await json('/management-review?from=2030-01-01&to=2020-01-01', { cookie: admin.cookie, status: 422 });
    assert.ok(sent.length >= 0);
  });
});
