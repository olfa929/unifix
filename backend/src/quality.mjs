// Quality management for ISO 21001 / ISO 41001 evidence: KPIs with targets and monthly
// snapshots, corrective actions, the equipment register, preventive maintenance,
// the audit log, CSV registers and the management review report.
import { audit, verifyAuditLog } from './audit.mjs';
import { categoryList, dueSql, sla, targetSql } from './domain.mjs';
import { enqueue } from './mail.mjs';

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function text(value, limit, label, required = false) {
  if (value == null) value = '';
  if (typeof value !== 'string' || value.includes('\0')) fail(422, 'Enter ' + label + ' of up to ' + limit + ' characters.');
  const result = value.trim();
  if ((required && !result) || result.length > limit) fail(422, 'Enter ' + label + ' of up to ' + limit + ' characters.');
  return result;
}
function dateValue(value, label, required = false) {
  if ((value == null || value === '') && !required) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value + 'T00:00:00Z'))) fail(422, 'Choose a valid ' + label + '.');
  return value;
}
const requireAdmin = viewer => { if (viewer.role !== 'Administrator') fail(403, 'Administrator access is required.'); };
const requireStaff = viewer => { if (!['Administrator', 'Technician'].includes(viewer.role)) fail(403, 'Workspace access is required.'); };

// ---------------------------------------------------------------- KPIs

// clauses: where each indicator serves as evidence (ISO 21001:2018 and ISO 41001:2018).
export const kpiDefinitions = [
  { key: 'review_hours', group: 'responsiveness', unit: 'hours', better: 'lower', target: 48, clauses: ['21001 7.1.3', '41001 8.1'] },
  { key: 'resolution_hours', group: 'responsiveness', unit: 'hours', better: 'lower', target: 120, clauses: ['21001 7.1.3', '41001 8.1'] },
  { key: 'resolution_median_hours', group: 'responsiveness', unit: 'hours', better: 'lower', target: 72, clauses: ['21001 9.1'] },
  { key: 'on_target_pct', group: 'responsiveness', unit: 'percent', better: 'higher', target: 90, clauses: ['21001 9.1', '41001 9.1'] },
  { key: 'safety_response_hours', group: 'responsiveness', unit: 'hours', better: 'lower', target: 4, clauses: ['21001 7.1.4', '41001 8.1'] },
  { key: 'open_at_end', group: 'backlog', unit: 'count', better: 'lower', target: null, clauses: ['21001 9.1'] },
  { key: 'aged_open', group: 'backlog', unit: 'count', better: 'lower', target: 0, clauses: ['21001 9.1', '41001 9.1'] },
  { key: 'repeat_pct', group: 'quality', unit: 'percent', better: 'lower', target: 10, clauses: ['21001 10.1', '41001 10.1'] },
  { key: 'rejection_pct', group: 'quality', unit: 'percent', better: 'lower', target: 20, clauses: ['21001 9.1'] },
  { key: 'safety_count', group: 'infrastructure', unit: 'count', better: 'lower', target: null, clauses: ['21001 7.1.4'] },
  { key: 'out_of_service', group: 'infrastructure', unit: 'count', better: 'lower', target: 0, live: true, clauses: ['21001 7.1.3', '41001 8.1'] },
  { key: 'preventive_ratio_pct', group: 'prevention', unit: 'percent', better: 'higher', target: 30, clauses: ['41001 8.1', '41001 10.1'] },
  { key: 'pm_on_time_pct', group: 'prevention', unit: 'percent', better: 'higher', target: 90, clauses: ['21001 7.1.3', '41001 8.1'] },
  { key: 'calibration_compliance_pct', group: 'prevention', unit: 'percent', better: 'higher', target: 100, clauses: ['21001 7.1.5'] },
  { key: 'overdue_tasks', group: 'prevention', unit: 'count', better: 'lower', target: 0, live: true, clauses: ['21001 7.1.3', '41001 8.1'] },
  { key: 'capa_opened', group: 'improvement', unit: 'count', better: 'lower', target: null, clauses: ['21001 10.1', '41001 10.1'] },
  { key: 'capa_overdue', group: 'improvement', unit: 'count', better: 'lower', target: 0, clauses: ['21001 10.1', '41001 10.1'] },
  { key: 'capa_effective_pct', group: 'improvement', unit: 'percent', better: 'higher', target: 80, clauses: ['21001 10.1', '21001 10.2'] },
  { key: 'capa_close_days', group: 'improvement', unit: 'days', better: 'lower', target: 30, clauses: ['21001 10.1'] },
];
const definitionByKey = new Map(kpiDefinitions.map(d => [d.key, d]));
const round = value => value == null ? null : Math.round(Number(value) * 10) / 10;

const decisionHours = `extract(epoch FROM (SELECT min(e.occurred_at) FROM report_events e WHERE e.report_id = r.id
  AND (e.kind IN ('assigned','rejected') OR e.message LIKE 'Assigned to %' OR e.message LIKE 'Report rejected.%')) - r.created_at) / 3600`;

// All indicators for the window [from, to). "As of" indicators use the state at `to`.
export async function computeKpis(client, from, to, { includeLive = true } = {}) {
  const p = [from, to];
  const review = (await client.query(`SELECT avg(h) FILTER (WHERE NOT safety) AS review, avg(h) FILTER (WHERE safety) AS safety
    FROM (SELECT r.safety, ${decisionHours} AS h FROM reports r WHERE r.created_at >= $1 AND r.created_at < $2) x WHERE h IS NOT NULL`, p)).rows[0];
  const closed = (await client.query(`SELECT
      avg(h) FILTER (WHERE status = 'Resolved') AS avg_h,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY h) FILTER (WHERE status = 'Resolved') AS median_h,
      100.0 * count(*) FILTER (WHERE status = 'Resolved' AND on_target) / NULLIF(count(*) FILTER (WHERE status = 'Resolved'), 0) AS on_target,
      100.0 * count(*) FILTER (WHERE status = 'Rejected') / NULLIF(count(*), 0) AS rejected,
      count(*) FILTER (WHERE status = 'Resolved')::int AS resolved
    FROM (SELECT r.status, extract(epoch FROM r.closed_at - r.created_at) / 3600 AS h,
      r.closed_at <= COALESCE(r.assigned_at, r.created_at) + ${targetSql} AS on_target
      FROM reports r WHERE r.closed_at >= $1 AND r.closed_at < $2 AND r.status IN ('Resolved','Rejected')) x`, p)).rows[0];
  const backlog = (await client.query(`SELECT count(*)::int AS open,
      count(*) FILTER (WHERE r.created_at < $1::timestamptz - interval '30 days')::int AS aged
    FROM reports r WHERE r.created_at < $1 AND (r.closed_at IS NULL OR r.closed_at >= $1)`, [to])).rows[0];
  const created = (await client.query(`SELECT
      100.0 * count(*) FILTER (WHERE EXISTS (SELECT 1 FROM reports o WHERE o.room = r.room AND o.category = r.category
        AND o.id <> r.id AND o.created_at < r.created_at AND o.created_at >= r.created_at - interval '90 days')) / NULLIF(count(*), 0) AS repeat,
      count(*) FILTER (WHERE r.safety)::int AS safety
    FROM reports r WHERE r.created_at >= $1 AND r.created_at < $2`, p)).rows[0];
  const records = (await client.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE m.performed_at::date <= m.due_date)::int AS on_time
    FROM maintenance_records m WHERE m.performed_at >= $1 AND m.performed_at < $2`, p)).rows[0];
  const calibration = (await client.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE compliant)::int AS ok FROM (
      SELECT EXISTS (SELECT 1 FROM maintenance_plans pl WHERE pl.equipment_id = e.id AND pl.kind = 'Calibration' AND pl.created_at < $1 AND (
        EXISTS (SELECT 1 FROM maintenance_records m WHERE m.plan_id = pl.id AND m.outcome = 'Passed' AND m.performed_at < $1
          AND m.performed_at >= $1::timestamptz - make_interval(days => pl.interval_days))
        OR (pl.first_due >= $1::date AND NOT EXISTS (SELECT 1 FROM maintenance_records m WHERE m.plan_id = pl.id AND m.performed_at < $1))
      )) AS compliant
      FROM equipment e WHERE e.calibration_required AND e.status <> 'Retired' AND e.created_at < $1) x`, [to])).rows[0];
  const capa = (await client.query(`SELECT
      count(*) FILTER (WHERE c.created_at >= $1 AND c.created_at < $2)::int AS opened,
      count(*) FILTER (WHERE c.created_at < $2 AND c.due_date < $2::date AND (c.closed_at IS NULL OR c.closed_at >= $2))::int AS overdue,
      100.0 * count(*) FILTER (WHERE c.status = 'Closed' AND c.closed_at >= $1 AND c.closed_at < $2 AND c.reopen_count = 0)
        / NULLIF(count(*) FILTER (WHERE c.status = 'Closed' AND c.closed_at >= $1 AND c.closed_at < $2), 0) AS effective,
      avg(extract(epoch FROM c.closed_at - c.created_at) / 86400) FILTER (WHERE c.status = 'Closed' AND c.closed_at >= $1 AND c.closed_at < $2) AS close_days
    FROM corrective_actions c`, p)).rows[0];
  let live = { out: null, overdue: null };
  if (includeLive) {
    live = (await client.query(`SELECT (SELECT count(*)::int FROM equipment WHERE status = 'Out of service') AS out,
      (SELECT count(*)::int FROM maintenance_plans WHERE active AND next_due < current_date) AS overdue`)).rows[0];
  }
  const preventiveBase = records.total + closed.resolved;
  return {
    review_hours: round(review.review),
    resolution_hours: round(closed.avg_h),
    resolution_median_hours: round(closed.median_h),
    on_target_pct: round(closed.on_target),
    safety_response_hours: round(review.safety),
    open_at_end: backlog.open,
    aged_open: backlog.aged,
    repeat_pct: round(created.repeat),
    rejection_pct: round(closed.rejected),
    safety_count: created.safety,
    out_of_service: live.out,
    preventive_ratio_pct: preventiveBase ? round(100 * records.total / preventiveBase) : null,
    pm_on_time_pct: records.total ? round(100 * records.on_time / records.total) : null,
    calibration_compliance_pct: calibration.total ? round(100 * calibration.ok / calibration.total) : null,
    overdue_tasks: live.overdue,
    capa_opened: capa.opened,
    capa_overdue: capa.overdue,
    capa_effective_pct: round(capa.effective),
    capa_close_days: round(capa.close_days),
  };
}

async function targets(client) {
  const { rows } = await client.query('SELECT key, target FROM kpi_targets');
  const overrides = new Map(rows.map(r => [r.key, Number(r.target)]));
  return new Map(kpiDefinitions.map(d => [d.key, overrides.has(d.key) ? overrides.get(d.key) : d.target]));
}

export function kpiStatus(definition, value, target) {
  if (value == null) return 'nodata';
  if (target == null) return 'info';
  return (definition.better === 'lower' ? value <= target : value >= target) ? 'ok' : 'off';
}

async function kpis(client, query) {
  const days = Number(query.get('days') || 90);
  if (![30, 90, 365].includes(days)) fail(422, 'Choose a period of 30, 90 or 365 days.');
  const to = new Date();
  const from = new Date(to.getTime() - days * 86400000);
  const before = new Date(from.getTime() - days * 86400000);
  const [current, previous, goal] = [await computeKpis(client, from, to), await computeKpis(client, before, from, { includeLive: false }), await targets(client)];
  const snapshots = (await client.query(`SELECT to_char(month, 'YYYY-MM') AS month, key, value::float AS value, target::float AS target
    FROM kpi_snapshots WHERE month >= date_trunc('month', now()) - interval '12 months' ORDER BY month`)).rows;
  return {
    days, from: from.toISOString(), to: to.toISOString(), sla,
    kpis: kpiDefinitions.map(d => ({
      key: d.key, group: d.group, unit: d.unit, better: d.better, clauses: d.clauses, live: Boolean(d.live),
      target: goal.get(d.key), defaultTarget: d.target, value: current[d.key], previous: previous[d.key],
      status: kpiStatus(d, current[d.key], goal.get(d.key)),
      trend: snapshots.filter(s => s.key === d.key).map(s => ({ month: s.month, value: s.value, target: s.target })),
    })),
  };
}

async function saveTarget(client, viewer, body) {
  requireAdmin(viewer);
  const definition = definitionByKey.get(body.key);
  if (!definition) fail(422, 'Choose an available indicator.');
  if (body.target === null) {
    await client.query('DELETE FROM kpi_targets WHERE key = $1', [body.key]);
  } else {
    const target = Number(body.target);
    if (!Number.isFinite(target) || target < 0 || target > 100000 || (definition.unit === 'percent' && target > 100)) fail(422, 'Enter a valid target.');
    await client.query(`INSERT INTO kpi_targets (key, target, updated_by, updated_at) VALUES ($1, $2, $3, now())
      ON CONFLICT (key) DO UPDATE SET target = EXCLUDED.target, updated_by = EXCLUDED.updated_by, updated_at = now()`, [body.key, target, viewer.id]);
  }
  await audit(client, viewer.id, 'kpi.target', body.key, { target: body.target, default: definition.target });
  return { key: body.key, target: body.target === null ? definition.target : Number(body.target) };
}

// Monthly snapshots are written once per completed month and can never change, so
// trends shown to an auditor reflect what was measured at the time.
export async function snapshotKpis(pool, now = new Date()) {
  const client = await pool.connect();
  let written = 0;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(7175, 1)');
    const first = (await client.query(`SELECT date_trunc('month', min(t)) AS m FROM (
      SELECT min(created_at) AS t FROM reports UNION ALL SELECT min(created_at) FROM equipment
      UNION ALL SELECT min(created_at) FROM corrective_actions) x`)).rows[0].m;
    if (first) {
      const existing = new Set((await client.query("SELECT DISTINCT to_char(month, 'YYYY-MM') AS m FROM kpi_snapshots")).rows.map(r => r.m));
      const goal = await targets(client);
      const lastComplete = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      for (let month = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1)); month < lastComplete;
        month = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1))) {
        const label = month.toISOString().slice(0, 7);
        if (existing.has(label)) continue;
        const end = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1));
        // Live indicators are only meaningful right after the month closes.
        const values = await computeKpis(client, month, end, { includeLive: now - end < 7 * 86400000 });
        for (const d of kpiDefinitions) {
          await client.query('INSERT INTO kpi_snapshots (month, key, value, target) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
            [label + '-01', d.key, values[d.key], goal.get(d.key)]);
        }
        written++;
      }
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return written;
}

// ---------------------------------------------------------------- Assets

const equipmentStatuses = ['In service', 'Out of service', 'Retired'];
const planKinds = ['Preventive', 'Calibration', 'Inspection'];

async function assets(client, viewer) {
  requireStaff(viewer);
  const equipment = (await client.query(`SELECT e.id, e.name, e.category, e.room, COALESCE(rm.building, '') AS building,
      e.inventory_code AS "inventoryCode", e.manufacturer, e.model, e.serial, e.calibration_required AS "calibrationRequired",
      e.status, e.notes, e.created_at AS "createdAt",
      (SELECT count(*)::int FROM reports r WHERE r.equipment_id = e.id AND r.status IN ('Submitted','Assigned','In progress')) AS "openReports",
      (SELECT count(*)::int FROM reports r WHERE r.equipment_id = e.id) AS "totalReports"
    FROM equipment e LEFT JOIN rooms rm ON rm.number = e.room ORDER BY e.room, e.name`)).rows;
  const plans = (await client.query(`SELECT p.id, p.title, p.kind, p.equipment_id AS "equipmentId", e.name AS "equipmentName",
      COALESCE(p.room, e.room) AS room, p.interval_days AS "intervalDays", to_char(p.next_due, 'YYYY-MM-DD') AS "nextDue",
      p.technician_id AS "technicianId", u.name AS "technicianName", p.instructions, p.active,
      p.next_due < current_date AS overdue, p.next_due <= current_date + 7 AS "dueSoon",
      last.performed_at AS "lastDoneAt", last.outcome AS "lastOutcome"
    FROM maintenance_plans p LEFT JOIN equipment e ON e.id = p.equipment_id LEFT JOIN users u ON u.id = p.technician_id
    LEFT JOIN LATERAL (SELECT performed_at, outcome FROM maintenance_records m WHERE m.plan_id = p.id ORDER BY performed_at DESC LIMIT 1) last ON true
    ORDER BY p.active DESC, p.next_due, p.id`)).rows;
  const technicians = (await client.query(`SELECT id, name FROM users WHERE role = 'Technician' AND deactivated_at IS NULL ORDER BY name`)).rows;
  return { equipment, plans, technicians, categories: categoryList };
}

async function saveEquipment(client, viewer, body) {
  requireAdmin(viewer);
  const name = text(body.name, 120, 'a name', true);
  if (!categoryList.includes(body.category)) fail(422, 'Choose an available category.');
  const room = text(body.room, 6, 'a salle', true);
  if (!(await client.query('SELECT 1 FROM rooms WHERE number = $1', [room])).rowCount) fail(422, 'Choose a salle from the room catalogue.');
  const status = body.status ?? 'In service';
  if (!equipmentStatuses.includes(status)) fail(422, 'Choose an available status.');
  if (body.calibrationRequired != null && typeof body.calibrationRequired !== 'boolean') fail(422, 'Choose whether calibration is required.');
  const values = [name, body.category, room, text(body.inventoryCode, 60, 'an inventory code'), text(body.manufacturer, 80, 'a manufacturer'),
    text(body.model, 80, 'a model'), text(body.serial, 80, 'a serial number'), body.calibrationRequired === true, status, text(body.notes, 1000, 'notes')];
  let id = body.id;
  if (id) {
    const updated = await client.query(`UPDATE equipment SET name = $1, category = $2, room = $3, inventory_code = $4, manufacturer = $5,
      model = $6, serial = $7, calibration_required = $8, status = $9, notes = $10, updated_at = now() WHERE id = $11 RETURNING id`, [...values, id]);
    if (!updated.rowCount) fail(404, 'Equipment unavailable.');
  } else {
    id = (await client.query(`INSERT INTO equipment (name, category, room, inventory_code, manufacturer, model, serial, calibration_required, status, notes)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`, values)).rows[0].id;
  }
  await audit(client, viewer.id, body.id ? 'equipment.update' : 'equipment.create', id, { name, room, status, calibrationRequired: values[7] });
  return { id, created: !body.id };
}

async function savePlan(client, viewer, body) {
  requireAdmin(viewer);
  const title = text(body.title, 120, 'a title', true);
  if (!planKinds.includes(body.kind)) fail(422, 'Choose a maintenance type.');
  const interval = Number(body.intervalDays);
  if (!Number.isInteger(interval) || interval < 1 || interval > 1825) fail(422, 'Enter an interval between 1 and 1825 days.');
  const nextDue = dateValue(body.nextDue, 'due date', true);
  let equipmentId = body.equipmentId || null;
  let room = body.room || null;
  if (equipmentId) {
    const found = (await client.query("SELECT room FROM equipment WHERE id = $1 AND status <> 'Retired'", [equipmentId])).rows[0];
    if (!found) fail(422, 'Choose equipment from the register.');
    room = null;
  } else {
    if (!room || !(await client.query('SELECT 1 FROM rooms WHERE number = $1', [room])).rowCount) fail(422, 'Choose equipment or a salle.');
  }
  if (body.kind === 'Calibration' && !equipmentId) fail(422, 'Calibration plans need equipment.');
  let technicianId = body.technicianId || null;
  if (technicianId && (!uuid.test(technicianId) || !(await client.query("SELECT 1 FROM users WHERE id = $1 AND role = 'Technician' AND deactivated_at IS NULL", [technicianId])).rowCount)) {
    fail(422, 'Choose an active technician.');
  }
  if (body.active != null && typeof body.active !== 'boolean') fail(422, 'Choose whether the plan is active.');
  const values = [title, body.kind, equipmentId, room, interval, nextDue, technicianId, text(body.instructions, 2000, 'instructions'), body.active !== false];
  let id = body.id;
  if (id) {
    const updated = await client.query(`UPDATE maintenance_plans SET title = $1, kind = $2, equipment_id = $3, room = $4, interval_days = $5,
      due_notified_for = CASE WHEN next_due <> $6::date THEN NULL ELSE due_notified_for END, next_due = $6,
      technician_id = $7, instructions = $8, active = $9 WHERE id = $10 RETURNING id`, [...values, id]);
    if (!updated.rowCount) fail(404, 'Maintenance plan unavailable.');
  } else {
    id = (await client.query(`INSERT INTO maintenance_plans (title, kind, equipment_id, room, interval_days, next_due, first_due, technician_id, instructions, active)
      VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8, $9) RETURNING id`, values)).rows[0].id;
  }
  await audit(client, viewer.id, body.id ? 'plan.update' : 'plan.create', id, { title, kind: body.kind, intervalDays: interval, nextDue, equipmentId, room });
  return { id, created: !body.id };
}

async function planDetail(client, viewer, id) {
  requireStaff(viewer);
  const plan = (await client.query(`SELECT p.id, p.title, p.kind, p.equipment_id AS "equipmentId", e.name AS "equipmentName",
      COALESCE(p.room, e.room) AS room, p.interval_days AS "intervalDays", to_char(p.next_due, 'YYYY-MM-DD') AS "nextDue",
      p.instructions, p.active FROM maintenance_plans p LEFT JOIN equipment e ON e.id = p.equipment_id WHERE p.id = $1`, [id])).rows[0];
  if (!plan) fail(404, 'Maintenance plan unavailable.');
  plan.records = (await client.query(`SELECT m.seq::text AS id, m.performed_at AS "performedAt", u.name AS "performedBy",
      to_char(m.due_date, 'YYYY-MM-DD') AS "dueDate", m.performed_at::date <= m.due_date AS "onTime", m.outcome, m.notes, m.certificate
    FROM maintenance_records m JOIN users u ON u.id = m.performed_by WHERE m.plan_id = $1 ORDER BY m.performed_at DESC`, [id])).rows;
  return { plan };
}

async function recordMaintenance(client, viewer, id, body, ctx) {
  requireStaff(viewer);
  const plan = (await client.query('SELECT * FROM maintenance_plans WHERE id = $1 FOR UPDATE', [id])).rows[0];
  if (!plan || !plan.active) fail(404, 'Maintenance plan unavailable.');
  const allowed = plan.kind === 'Calibration' || plan.kind === 'Inspection' ? ['Passed', 'Failed'] : ['Done', 'Failed'];
  if (!allowed.includes(body.outcome)) fail(422, 'Choose an available outcome.');
  const notes = text(body.notes, 2000, 'notes', body.outcome === 'Failed');
  const certificate = text(body.certificate, 120, 'a certificate reference');
  await client.query(`INSERT INTO maintenance_records (plan_id, performed_by, due_date, outcome, notes, certificate)
    VALUES ($1, $2, $3, $4, $5, $6)`, [id, viewer.id, plan.next_due, body.outcome, notes, certificate]);
  await client.query(`UPDATE maintenance_plans SET next_due = current_date + interval_days, due_notified_for = NULL WHERE id = $1`, [id]);
  if (plan.equipment_id && plan.kind !== 'Preventive') {
    if (body.outcome === 'Failed') await client.query("UPDATE equipment SET status = 'Out of service', updated_at = now() WHERE id = $1 AND status = 'In service'", [plan.equipment_id]);
    else await client.query("UPDATE equipment SET status = 'In service', updated_at = now() WHERE id = $1 AND status = 'Out of service'", [plan.equipment_id]);
  }
  if (body.outcome === 'Failed') {
    await enqueue(client, { ...ctx, kind: 'maintenance_failed', admins: true, exclude: viewer.id,
      data: { id: '', plan: plan.title, kind: plan.kind, by: viewer.name, note: notes } });
  }
  await audit(client, viewer.id, 'maintenance.record', id, { outcome: body.outcome, dueDate: plan.next_due, certificate });
  return planDetail(client, viewer, id);
}

// Email technicians (or administrators, for unassigned plans) about tasks due within three days.
export async function maintenanceDueAlerts(pool, mail, origin) {
  if (!mail?.enabled) return 0;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`UPDATE maintenance_plans p SET due_notified_for = p.next_due
      WHERE p.active AND p.next_due <= current_date + 3 AND p.due_notified_for IS DISTINCT FROM p.next_due
      RETURNING p.id, p.title, p.kind, to_char(p.next_due, 'YYYY-MM-DD') AS due, p.technician_id,
        (SELECT name FROM equipment e WHERE e.id = p.equipment_id) AS equipment, COALESCE(p.room, (SELECT room FROM equipment e WHERE e.id = p.equipment_id)) AS room`);
    for (const plan of rows) {
      await enqueue(client, { mail, origin, kind: 'maintenance_due', ids: plan.technician_id ? [plan.technician_id] : [], admins: !plan.technician_id,
        data: { id: '', plan: plan.title, kind: plan.kind, due: plan.due, equipment: plan.equipment || '', room: plan.room || '' } });
    }
    await client.query('COMMIT');
    return rows.length;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------- Corrective actions

const capaSources = ['Recurring problem', 'Safety', 'Calibration', 'Audit finding', 'Other'];
const capaColumns = `c.id, c.title, c.source, c.room, c.category, c.equipment_id AS "equipmentId", e.name AS "equipmentName",
  c.report_ids AS "reportIds", c.description, c.root_cause AS "rootCause", c.action_plan AS "actionPlan",
  c.owner_id AS "ownerId", u.name AS "ownerName", to_char(c.due_date, 'YYYY-MM-DD') AS "dueDate", c.status,
  c.reopen_count AS "reopenCount", c.created_at AS "createdAt", c.updated_at AS "updatedAt", c.closed_at AS "closedAt",
  (c.due_date < current_date AND c.status NOT IN ('Closed','Cancelled')) AS overdue`;
const capaFrom = 'FROM corrective_actions c LEFT JOIN equipment e ON e.id = c.equipment_id LEFT JOIN users u ON u.id = c.owner_id';

export async function capaSuggestions(client) {
  const recurring = (await client.query(`SELECT r.room, r.category, count(*)::int AS count, array_agg(r.id ORDER BY r.created_at) AS "reportIds"
    FROM reports r WHERE r.created_at >= now() - interval '90 days'
      AND NOT EXISTS (SELECT 1 FROM corrective_actions c WHERE c.room = r.room AND c.category = r.category AND c.status NOT IN ('Closed','Cancelled'))
    GROUP BY r.room, r.category HAVING count(*) >= 3 ORDER BY count(*) DESC LIMIT 20`)).rows
    .map(r => ({ source: 'Recurring problem', room: r.room, category: r.category, count: r.count, reportIds: r.reportIds }));
  const safety = (await client.query(`SELECT r.id, r.title, r.room, r.category FROM reports r
    WHERE r.safety AND r.created_at >= now() - interval '90 days'
      AND NOT EXISTS (SELECT 1 FROM corrective_actions c WHERE r.id = ANY (c.report_ids)) ORDER BY r.created_at DESC LIMIT 20`)).rows
    .map(r => ({ source: 'Safety', room: r.room, category: r.category, title: r.title, reportIds: [r.id] }));
  const calibration = (await client.query(`SELECT DISTINCT ON (p.equipment_id) p.equipment_id AS "equipmentId", e.name, e.room, e.category, m.performed_at
    FROM maintenance_records m JOIN maintenance_plans p ON p.id = m.plan_id JOIN equipment e ON e.id = p.equipment_id
    WHERE m.outcome = 'Failed' AND m.performed_at >= now() - interval '180 days'
      AND NOT EXISTS (SELECT 1 FROM corrective_actions c WHERE c.equipment_id = p.equipment_id AND c.created_at >= m.performed_at)
    ORDER BY p.equipment_id, m.performed_at DESC`)).rows
    .map(r => ({ source: 'Calibration', room: r.room, category: r.category, equipmentId: r.equipmentId, title: r.name, reportIds: [] }));
  return [...safety, ...calibration, ...recurring];
}

async function capaList(client, viewer) {
  requireStaff(viewer);
  const mine = viewer.role === 'Technician';
  const actions = (await client.query(`SELECT ${capaColumns} ${capaFrom} WHERE ($1::boolean = false OR c.owner_id = $2)
    ORDER BY (c.status IN ('Closed','Cancelled')), c.due_date NULLS LAST, c.created_at DESC`, [mine, viewer.id])).rows;
  const owners = mine ? [] : (await client.query(`SELECT id, name, role FROM users WHERE role IN ('Administrator','Technician') AND deactivated_at IS NULL ORDER BY name`)).rows;
  return { actions, owners, suggestions: mine ? [] : await capaSuggestions(client) };
}

async function capaDetail(client, viewer, id) {
  requireStaff(viewer);
  const action = (await client.query(`SELECT ${capaColumns} ${capaFrom} WHERE c.id = $1`, [id])).rows[0];
  if (!action || (viewer.role === 'Technician' && action.ownerId !== viewer.id)) fail(404, 'Corrective action unavailable.');
  action.events = (await client.query(`SELECT ev.occurred_at AS at, ev.kind, ev.note, ev.data, u.name AS "actorName"
    FROM corrective_action_events ev JOIN users u ON u.id = ev.actor_id WHERE ev.action_id = $1 ORDER BY ev.seq`, [id])).rows;
  action.reports = (await client.query(`SELECT id, title, status, room, created_at AS "createdAt" FROM reports WHERE id = ANY ($1::text[]) ORDER BY created_at`, [action.reportIds])).rows;
  return { action };
}

async function validOwner(client, ownerId) {
  if (!ownerId) return null;
  if (!uuid.test(ownerId) || !(await client.query(`SELECT 1 FROM users WHERE id = $1 AND role IN ('Administrator','Technician') AND deactivated_at IS NULL`, [ownerId])).rowCount) {
    fail(422, 'Choose an active administrator or technician as owner.');
  }
  return ownerId;
}

async function capaEvent(client, id, actorId, kind, note = '', data = {}) {
  await client.query('INSERT INTO corrective_action_events (action_id, actor_id, kind, note, data) VALUES ($1, $2, $3, $4, $5)', [id, actorId, kind, note, JSON.stringify(data)]);
}

async function capaCreate(client, viewer, body, ctx) {
  requireAdmin(viewer);
  const title = text(body.title, 160, 'a title', true);
  if (!capaSources.includes(body.source)) fail(422, 'Choose a source.');
  const description = text(body.description, 3000, 'a description of the nonconformity', true);
  const room = body.room || null;
  if (room && !(await client.query('SELECT 1 FROM rooms WHERE number = $1', [room])).rowCount) fail(422, 'Choose a salle from the room catalogue.');
  const category = body.category || null;
  if (category && !categoryList.includes(category)) fail(422, 'Choose an available category.');
  const equipmentId = body.equipmentId || null;
  if (equipmentId && !(await client.query('SELECT 1 FROM equipment WHERE id = $1', [equipmentId])).rowCount) fail(422, 'Choose equipment from the register.');
  const reportIds = body.reportIds ?? [];
  if (!Array.isArray(reportIds) || reportIds.length > 50 || reportIds.some(r => typeof r !== 'string')) fail(422, 'Choose up to 50 linked reports.');
  if (reportIds.length && (await client.query('SELECT count(*)::int AS n FROM reports WHERE id = ANY ($1::text[])', [reportIds])).rows[0].n !== new Set(reportIds).size) fail(422, 'Choose existing reports.');
  const ownerId = await validOwner(client, body.ownerId);
  const dueDate = dateValue(body.dueDate, 'due date');
  const id = (await client.query(`INSERT INTO corrective_actions (title, source, room, category, equipment_id, report_ids, description,
      root_cause, action_plan, owner_id, due_date, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
    [title, body.source, room, category, equipmentId, [...new Set(reportIds)], description, text(body.rootCause, 3000, 'a root cause'),
      text(body.actionPlan, 3000, 'an action plan'), ownerId, dueDate, viewer.id])).rows[0].id;
  await capaEvent(client, id, viewer.id, 'created', description, { source: body.source });
  await audit(client, viewer.id, 'capa.create', id, { title, source: body.source, ownerId, dueDate });
  if (ownerId) await enqueue(client, { ...ctx, kind: 'capa_assigned', ids: [ownerId], exclude: viewer.id, data: { id: '', action: id, title, due: dueDate || '' } });
  return { ...(await capaDetail(client, viewer, id)), created: true };
}

async function capaChange(client, viewer, id, body, ctx) {
  requireStaff(viewer);
  const action = (await client.query('SELECT * FROM corrective_actions WHERE id = $1 FOR UPDATE', [id])).rows[0];
  const admin = viewer.role === 'Administrator';
  if (!action || (!admin && action.owner_id !== viewer.id)) fail(404, 'Corrective action unavailable.');
  const finished = ['Closed', 'Cancelled'].includes(action.status);
  const require = (...states) => { if (!states.includes(action.status)) fail(409, 'This action is unavailable in the current state. Refresh the page.'); };
  let note = '';
  const data = {};
  switch (body.action) {
    case 'update': {
      if (finished) fail(409, 'This corrective action is closed.');
      const sets = { root_cause: text(body.rootCause ?? action.root_cause, 3000, 'a root cause'), action_plan: text(body.actionPlan ?? action.action_plan, 3000, 'an action plan') };
      if (admin) {
        if (body.ownerId !== undefined) sets.owner_id = await validOwner(client, body.ownerId);
        if (body.dueDate !== undefined) sets.due_date = dateValue(body.dueDate, 'due date');
        if (body.title !== undefined) sets.title = text(body.title, 160, 'a title', true);
      }
      const keys = Object.keys(sets);
      await client.query(`UPDATE corrective_actions SET ${keys.map((k, i) => k + ' = $' + (i + 2)).join(', ')}, updated_at = now() WHERE id = $1`, [id, ...keys.map(k => sets[k])]);
      for (const k of keys) if (String(sets[k] ?? '') !== String(action[k] ?? '')) data[k] = k === 'due_date' ? sets[k] : k === 'owner_id' ? sets[k] : true;
      if (sets.owner_id && sets.owner_id !== action.owner_id) {
        await enqueue(client, { ...ctx, kind: 'capa_assigned', ids: [sets.owner_id], exclude: viewer.id, data: { id: '', action: id, title: sets.title || action.title, due: sets.due_date || '' } });
      }
      break;
    }
    case 'start':
      require('Open');
      await client.query("UPDATE corrective_actions SET status = 'In progress', updated_at = now() WHERE id = $1", [id]);
      break;
    case 'implement':
      require('Open', 'In progress');
      note = text(body.note, 2000, 'what was implemented', true);
      await client.query("UPDATE corrective_actions SET status = 'Implemented', updated_at = now() WHERE id = $1", [id]);
      break;
    case 'verify':
      if (!admin) fail(403, 'Only an administrator can verify effectiveness.');
      require('Implemented');
      if (typeof body.effective !== 'boolean') fail(422, 'Choose whether the action was effective.');
      note = text(body.note, 2000, 'the effectiveness check', true);
      data.effective = body.effective;
      await client.query(body.effective
        ? "UPDATE corrective_actions SET status = 'Closed', closed_at = now(), updated_at = now() WHERE id = $1"
        : "UPDATE corrective_actions SET status = 'In progress', reopen_count = reopen_count + 1, updated_at = now() WHERE id = $1", [id]);
      break;
    case 'cancel':
      if (!admin) fail(403, 'Only an administrator can cancel a corrective action.');
      if (finished) fail(409, 'This corrective action is closed.');
      note = text(body.note, 2000, 'a reason', true);
      await client.query("UPDATE corrective_actions SET status = 'Cancelled', closed_at = now(), updated_at = now() WHERE id = $1", [id]);
      break;
    case 'comment':
      note = text(body.note, 2000, 'a comment', true);
      await client.query('UPDATE corrective_actions SET updated_at = now() WHERE id = $1', [id]);
      break;
    default:
      fail(422, 'Choose an available action.');
  }
  await capaEvent(client, id, viewer.id, body.action, note, data);
  await audit(client, viewer.id, 'capa.' + body.action, id, { note: note.slice(0, 200), ...data });
  return capaDetail(client, viewer, id);
}

// ---------------------------------------------------------------- Audit log

async function auditList(client, viewer, query) {
  requireAdmin(viewer);
  const before = query.get('before');
  if (before && !/^\d{1,18}$/.test(before)) fail(422, 'Invalid page.');
  const entries = (await client.query(`SELECT a.seq::text AS seq, a.occurred_at AS at, a.actor_id AS "actorId", u.name AS "actorName",
      a.action, a.target, a.details, a.hash FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
    WHERE ($1::bigint IS NULL OR a.seq < $1) ORDER BY a.seq DESC LIMIT 100`, [before || null])).rows;
  return { entries, integrity: await verifyAuditLog(client) };
}

// ---------------------------------------------------------------- Exports

function csvCell(value) {
  if (value == null) return '';
  let s = value instanceof Date ? value.toISOString() : Array.isArray(value) ? value.join(' ') : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep spreadsheet formulas from running
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function csv(rows, columns) {
  // Semicolons and a byte-order mark open correctly in French-locale Excel.
  return '﻿' + [columns.join(';'), ...rows.map(row => columns.map(c => csvCell(row[c])).join(';'))].join('\r\n') + '\r\n';
}

function period(query, defaultDays = 365) {
  const today = new Date().toISOString().slice(0, 10);
  const to = dateValue(query.get('to') || today, 'end date', true);
  const from = dateValue(query.get('from') || new Date(Date.now() - defaultDays * 86400000).toISOString().slice(0, 10), 'start date', true);
  if (from > to) fail(422, 'The start date must be before the end date.');
  const end = new Date(Date.parse(to + 'T00:00:00Z') + 86400000);
  return { from, to, start: new Date(from + 'T00:00:00Z'), end };
}

const exportsByName = {
  reports: async (client, p) => csv((await client.query(`SELECT r.id, r.created_at, r.title, r.category, r.room, rm.building, eq.name AS equipment,
      r.safety, r.status, r.priority, o.name AS reporter, t.name AS technician, r.assigned_at, r.started_at, r.closed_at,
      (${dueSql}) AS due_at, CASE WHEN r.status = 'Resolved' THEN r.closed_at <= COALESCE(r.assigned_at, r.created_at) + ${targetSql} END AS on_target,
      (SELECT count(*) FROM report_followers f WHERE f.report_id = r.id) AS also_affected
    FROM reports r LEFT JOIN rooms rm ON rm.number = r.room LEFT JOIN equipment eq ON eq.id = r.equipment_id
    JOIN users o ON o.id = r.owner_id LEFT JOIN users t ON t.id = r.technician_id
    WHERE r.created_at >= $1 AND r.created_at < $2 ORDER BY r.created_at`, [p.start, p.end])).rows,
    ['id', 'created_at', 'title', 'category', 'room', 'building', 'equipment', 'safety', 'status', 'priority', 'reporter', 'technician', 'assigned_at', 'started_at', 'closed_at', 'due_at', 'on_target', 'also_affected']),
  history: async (client, p) => csv((await client.query(`SELECT e.report_id, e.occurred_at, u.name AS actor, u.role AS actor_role, e.kind, e.message
    FROM report_events e JOIN users u ON u.id = e.actor_id WHERE e.occurred_at >= $1 AND e.occurred_at < $2 ORDER BY e.seq`, [p.start, p.end])).rows,
    ['report_id', 'occurred_at', 'actor', 'actor_role', 'kind', 'message']),
  'audit-log': async (client, p) => csv((await client.query(`SELECT a.seq, a.occurred_at, u.name AS actor, a.action, a.target, a.details, a.prev_hash, a.hash
    FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id WHERE a.occurred_at >= $1 AND a.occurred_at < $2 ORDER BY a.seq`, [p.start.toISOString(), p.end.toISOString()])).rows,
    ['seq', 'occurred_at', 'actor', 'action', 'target', 'details', 'prev_hash', 'hash']),
  'corrective-actions': async (client, p) => csv((await client.query(`SELECT c.id, c.created_at, c.title, c.source, c.room, c.category, e.name AS equipment,
      c.report_ids, c.description, c.root_cause, c.action_plan, u.name AS owner, c.due_date, c.status, c.reopen_count, c.closed_at
    FROM corrective_actions c LEFT JOIN equipment e ON e.id = c.equipment_id LEFT JOIN users u ON u.id = c.owner_id
    WHERE c.created_at < $2 AND (c.closed_at IS NULL OR c.closed_at >= $1) ORDER BY c.created_at`, [p.start, p.end])).rows,
    ['id', 'created_at', 'title', 'source', 'room', 'category', 'equipment', 'report_ids', 'description', 'root_cause', 'action_plan', 'owner', 'due_date', 'status', 'reopen_count', 'closed_at']),
  equipment: async client => csv((await client.query(`SELECT e.id, e.name, e.category, e.room, rm.building, e.inventory_code, e.manufacturer, e.model, e.serial,
      e.calibration_required, e.status, e.notes, e.created_at FROM equipment e LEFT JOIN rooms rm ON rm.number = e.room ORDER BY e.room, e.name`)).rows,
    ['id', 'name', 'category', 'room', 'building', 'inventory_code', 'manufacturer', 'model', 'serial', 'calibration_required', 'status', 'notes', 'created_at']),
  maintenance: async (client, p) => csv((await client.query(`SELECT m.seq AS record, pl.id AS plan, pl.title, pl.kind, e.name AS equipment,
      COALESCE(pl.room, e.room) AS room, u.name AS performed_by, m.performed_at, m.due_date, m.performed_at::date <= m.due_date AS on_time,
      m.outcome, m.certificate, m.notes
    FROM maintenance_records m JOIN maintenance_plans pl ON pl.id = m.plan_id LEFT JOIN equipment e ON e.id = pl.equipment_id
    JOIN users u ON u.id = m.performed_by WHERE m.performed_at >= $1 AND m.performed_at < $2 ORDER BY m.performed_at`, [p.start, p.end])).rows,
    ['record', 'plan', 'title', 'kind', 'equipment', 'room', 'performed_by', 'performed_at', 'due_date', 'on_time', 'outcome', 'certificate', 'notes']),
  kpis: async (client, p) => csv((await client.query(`SELECT to_char(month, 'YYYY-MM') AS month, key, value, target, computed_at FROM kpi_snapshots
    WHERE month >= date_trunc('month', $1::timestamptz) AND month < $2 ORDER BY month, key`, [p.start, p.end])).rows,
    ['month', 'key', 'value', 'target', 'computed_at']),
};

async function exportRegister(client, viewer, name, query) {
  requireAdmin(viewer);
  const build = exportsByName[name];
  if (!build) fail(404, 'Endpoint unavailable.');
  const p = period(query);
  const raw = await build(client, p);
  await audit(client, viewer.id, 'export', name, { from: p.from, to: p.to });
  return { raw, contentType: 'text/csv; charset=utf-8', filename: `unifix-${name}-${p.from}-${p.to}.csv` };
}

// ---------------------------------------------------------------- Management review (ISO 21001 9.3)

async function managementReview(client, viewer, query) {
  requireAdmin(viewer);
  const p = period(query, 365);
  const length = p.end - p.start;
  const previousStart = new Date(p.start.getTime() - length);
  const goal = await targets(client);
  const current = await computeKpis(client, p.start, p.end);
  const previous = await computeKpis(client, previousStart, p.start, { includeLive: false });
  const range = [p.start, p.end];
  const reports = {
    byStatus: (await client.query(`SELECT status, count(*)::int AS count FROM reports WHERE created_at >= $1 AND created_at < $2 GROUP BY status ORDER BY status`, range)).rows,
    byCategory: (await client.query(`SELECT category, count(*)::int AS count FROM reports WHERE created_at >= $1 AND created_at < $2 GROUP BY category ORDER BY count DESC`, range)).rows,
    byBuilding: (await client.query(`SELECT COALESCE(NULLIF(rm.building, ''), '—') AS building, count(*)::int AS count FROM reports r LEFT JOIN rooms rm ON rm.number = r.room
      WHERE r.created_at >= $1 AND r.created_at < $2 GROUP BY 1 ORDER BY count DESC`, range)).rows,
    safety: (await client.query(`SELECT r.id, r.title, r.room, r.status, r.created_at AS "createdAt", round((${decisionHours})::numeric, 1)::float AS "responseHours"
      FROM reports r WHERE r.safety AND r.created_at >= $1 AND r.created_at < $2 ORDER BY r.created_at`, range)).rows,
    total: (await client.query('SELECT count(*)::int AS n FROM reports WHERE created_at >= $1 AND created_at < $2', range)).rows[0].n,
  };
  const capa = {
    opened: (await client.query(`SELECT ${capaColumns} ${capaFrom} WHERE c.created_at >= $1 AND c.created_at < $2 ORDER BY c.created_at`, range)).rows,
    closed: (await client.query(`SELECT ${capaColumns} ${capaFrom} WHERE c.closed_at >= $1 AND c.closed_at < $2 ORDER BY c.closed_at`, range)).rows,
    open: (await client.query(`SELECT ${capaColumns} ${capaFrom} WHERE c.status NOT IN ('Closed','Cancelled') ORDER BY c.due_date NULLS LAST`)).rows,
  };
  const maintenance = {
    records: (await client.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE outcome = 'Failed')::int AS failed,
      count(*) FILTER (WHERE performed_at::date <= due_date)::int AS "onTime" FROM maintenance_records WHERE performed_at >= $1 AND performed_at < $2`, range)).rows[0],
    overduePlans: (await client.query(`SELECT p.id, p.title, p.kind, e.name AS equipment, COALESCE(p.room, e.room) AS room, to_char(p.next_due, 'YYYY-MM-DD') AS "nextDue"
      FROM maintenance_plans p LEFT JOIN equipment e ON e.id = p.equipment_id WHERE p.active AND p.next_due < current_date ORDER BY p.next_due`)).rows,
    outOfService: (await client.query(`SELECT id, name, room, category, updated_at AS "since" FROM equipment WHERE status = 'Out of service' ORDER BY room, name`)).rows,
  };
  const technicians = (await client.query(`SELECT u.name,
      count(r.id) FILTER (WHERE r.status IN ('Assigned','In progress'))::int AS open,
      count(r.id) FILTER (WHERE r.status = 'Resolved' AND r.closed_at >= $1 AND r.closed_at < $2)::int AS resolved,
      (SELECT count(*)::int FROM maintenance_records m WHERE m.performed_by = u.id AND m.performed_at >= $1 AND m.performed_at < $2) AS maintenance
    FROM users u LEFT JOIN reports r ON r.technician_id = u.id WHERE u.role = 'Technician' AND u.deactivated_at IS NULL GROUP BY u.id ORDER BY u.name`, range)).rows;
  const indicators = kpiDefinitions.map(d => ({ key: d.key, group: d.group, unit: d.unit, better: d.better, clauses: d.clauses,
    target: goal.get(d.key), value: current[d.key], previous: previous[d.key], status: kpiStatus(d, current[d.key], goal.get(d.key)) }));
  const integrity = await verifyAuditLog(client);
  const auditEntries = (await client.query('SELECT count(*)::int AS n FROM audit_log WHERE occurred_at >= $1 AND occurred_at < $2', [p.start.toISOString(), p.end.toISOString()])).rows[0].n;
  const generatedAt = new Date().toISOString();
  await audit(client, viewer.id, 'review.generate', p.from + '..' + p.to, {});
  return {
    from: p.from, to: p.to, previousFrom: previousStart.toISOString().slice(0, 10), generatedAt, generatedBy: viewer.name, sla,
    indicators, offTarget: indicators.filter(k => k.status === 'off').map(k => k.key),
    reports, capa, suggestions: await capaSuggestions(client), maintenance, technicians,
    integrity: { ...integrity, entriesInPeriod: auditEntries },
  };
}

// ---------------------------------------------------------------- Routing

const routes = [
  ['GET', /^\/api\/v1\/kpis$/, 'kpis'],
  ['POST', /^\/api\/v1\/kpis\/targets$/, 'kpi-target'],
  ['GET', /^\/api\/v1\/assets$/, 'assets'],
  ['POST', /^\/api\/v1\/equipment$/, 'equipment-save'],
  ['POST', /^\/api\/v1\/maintenance-plans$/, 'plan-save'],
  ['GET', /^\/api\/v1\/maintenance-plans\/(PM-\d{1,12})$/, 'plan-detail'],
  ['POST', /^\/api\/v1\/maintenance-plans\/(PM-\d{1,12})\/records$/, 'plan-record'],
  ['GET', /^\/api\/v1\/corrective-actions$/, 'capa-list'],
  ['POST', /^\/api\/v1\/corrective-actions$/, 'capa-create'],
  ['GET', /^\/api\/v1\/corrective-actions\/(CA-\d{1,12})$/, 'capa-detail'],
  ['POST', /^\/api\/v1\/corrective-actions\/(CA-\d{1,12})$/, 'capa-change'],
  ['GET', /^\/api\/v1\/audit$/, 'audit'],
  ['GET', /^\/api\/v1\/export\/([a-z-]{1,30})$/, 'export', true],
  ['GET', /^\/api\/v1\/management-review$/, 'review', true],
];

export function qualityRoute(method, path) {
  for (const [verb, pattern, name, writes] of routes) {
    const match = verb === method && pattern.exec(path);
    if (match) return { name, id: match[1], writes: Boolean(writes) };
  }
  return null;
}

export async function handleQuality(client, viewer, route, { query, body, ctx }) {
  switch (route.name) {
    case 'kpis': requireAdmin(viewer); return kpis(client, query);
    case 'kpi-target': return saveTarget(client, viewer, body);
    case 'assets': return assets(client, viewer);
    case 'equipment-save': return saveEquipment(client, viewer, body);
    case 'plan-save': return savePlan(client, viewer, body);
    case 'plan-detail': return planDetail(client, viewer, route.id);
    case 'plan-record': return recordMaintenance(client, viewer, route.id, body, ctx);
    case 'capa-list': return capaList(client, viewer);
    case 'capa-create': return capaCreate(client, viewer, body, ctx);
    case 'capa-detail': return capaDetail(client, viewer, route.id);
    case 'capa-change': return capaChange(client, viewer, route.id, body, ctx);
    case 'audit': return auditList(client, viewer, query);
    case 'export': return exportRegister(client, viewer, route.id, query);
    case 'review': return managementReview(client, viewer, query);
    default: fail(404, 'Endpoint unavailable.');
  }
}

// Background jobs: monthly KPI snapshots and maintenance reminders.
export function startQualityJobs({ pool, mail, origin, intervalMs = 15 * 60000 }) {
  let running = false;
  async function run() {
    if (running) return;
    running = true;
    try {
      await snapshotKpis(pool);
      await maintenanceDueAlerts(pool, mail, origin);
    } catch (error) {
      console.error('Quality job error', error.code || error.message);
    } finally {
      running = false;
    }
  }
  const first = setTimeout(run, 5000);
  const timer = setInterval(run, intervalMs);
  first.unref?.();
  timer.unref?.();
  return { run, stop() { clearTimeout(first); clearInterval(timer); } };
}
