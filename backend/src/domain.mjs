import { enqueue } from './mail.mjs'
import { audit } from './audit.mjs'
import { handleQuality, qualityRoute } from './quality.mjs'

export const categoryList = ['Equipment', 'Electrical', 'Plumbing', 'IT & network', 'Furniture', 'Other']
const categories = new Set(categoryList)
const priorities = ['Low', 'Medium', 'High']
const openStatuses = ['Submitted', 'Assigned', 'In progress']
const maxPhotoBytes = 2 * 1024 * 1024
const maxPhotos = 3
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Response-time targets. A submitted report should be reviewed within reviewHours;
// an assigned repair should be resolved within the hours for its priority.
// Safety hazards override both: review within 4 hours, resolve within 24 hours.
export const sla = { reviewHours: 48, resolveHours: { High: 48, Medium: 168, Low: 336 }, safety: { reviewHours: 4, resolveHours: 24 } }
const hours = value => Number(value) + ' hours'
export const targetSql = `CASE WHEN r.safety THEN interval '${hours(sla.safety.resolveHours)}' ELSE CASE r.priority WHEN 'High' THEN interval '${hours(sla.resolveHours.High)}'
  WHEN 'Low' THEN interval '${hours(sla.resolveHours.Low)}' ELSE interval '${hours(sla.resolveHours.Medium)}' END END`
export const dueSql = `CASE WHEN r.status = 'Submitted' THEN r.created_at + CASE WHEN r.safety THEN interval '${hours(sla.safety.reviewHours)}' ELSE interval '${hours(sla.reviewHours)}' END
  WHEN r.status IN ('Assigned','In progress') THEN COALESCE(r.assigned_at, r.created_at) + ${targetSql} END`

function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}

function field(value, label, limit) {
  const result = typeof value === 'string' ? value.trim() : ''
  if (!result || result.length > limit || result.includes('\0')) {
    fail(422, 'Enter ' + label + ' of up to ' + limit + ' characters.')
  }
  return result
}

function optionalText(value, limit) {
  if (value == null) return ''
  if (typeof value !== 'string' || value.length > limit || value.includes('\0')) fail(422, 'Enter up to ' + limit + ' characters.')
  return value.trim()
}

function photoAttachment(input) {
  if (input == null || input === '') return null
  if (typeof input !== 'string') fail(422, 'Choose an image file.')
  const header = /^data:(image\/(?:png|jpeg|gif|webp));base64,/.exec(input)
  if (!header) fail(422, 'Choose a PNG, JPEG, GIF, or WebP image.')
  const encoded = input.slice(header[0].length)
  if (encoded.length > 4 * Math.ceil(maxPhotoBytes / 3)) fail(413, 'Choose a photo of 2 MB or less.')
  if (!encoded || encoded.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) fail(422, 'Invalid image data.')
  const content = Buffer.from(encoded, 'base64')
  if (content.length > maxPhotoBytes) fail(413, 'Choose a photo of 2 MB or less.')
  const signature = content.subarray(0, 12).toString('latin1')
  const signatures = {
    'image/png': signature.startsWith('\x89PNG\r\n\x1a\n'),
    'image/jpeg': signature.startsWith('\xff\xd8\xff'),
    'image/gif': signature.startsWith('GIF87a') || signature.startsWith('GIF89a'),
    'image/webp': signature.startsWith('RIFF') && signature.slice(8) === 'WEBP',
  }
  if (!signatures[header[1]]) fail(422, 'The file does not match its image type.')
  return { mime: header[1], content }
}

// Accepts `photos: [dataUrl, ...]` and the original single `photo` field.
function photoList(input) {
  let list = input.photos
  if (list == null) list = input.photo ? [input.photo] : []
  if (!Array.isArray(list)) fail(422, 'Choose up to ' + maxPhotos + ' photos.')
  list = list.filter(item => item != null && item !== '')
  if (list.length > maxPhotos) fail(422, 'Choose up to ' + maxPhotos + ' photos.')
  return list.map(photoAttachment)
}

async function savePhotos(client, reportId, photos, kind, userId) {
  for (const photo of photos) {
    await client.query('INSERT INTO report_photos(report_id, mime_type, content, kind, added_by) VALUES ($1, $2, $3, $4, $5)',
      [reportId, photo.mime, photo.content, kind, userId])
  }
}

// The role comes from the users row read within this transaction. Only these fixed
// SQL fragments are interpolated. All request values are bound parameters.
const reporterScope = '(r.owner_id = $1 OR EXISTS (SELECT 1 FROM report_followers f WHERE f.report_id = r.id AND f.user_id = $1))'
const scopes = {
  Administrator: 'true',
  Student: reporterScope,
  Professor: reporterScope,
  Technician: 'r.technician_id = $1',
}

function scope(viewer) {
  const clause = scopes[viewer.role]
  if (!clause) fail(403, 'Workspace access is required.')
  // For all roles, $1 remains a typed parameter, even on administrative reads.
  return '($1::uuid IS NOT NULL AND ' + clause + ')'
}

const projection = `r.id, r.owner_id AS "ownerId", r.technician_id AS "technicianId",
  r.title, r.category, r.room, COALESCE(rm.building, '') AS building, COALESCE(rm.floor, '') AS floor,
  COALESCE(rm.label, '') AS "roomLabel", r.description, r.status, r.priority,
  r.created_at AS "createdAt", r.updated_at AS "updatedAt", r.assigned_at AS "assignedAt",
  r.started_at AS "startedAt", r.closed_at AS "closedAt", r.safety, r.equipment_id AS "equipmentId", eq.name AS "equipmentName",
  (${dueSql}) AS "dueAt", COALESCE((${dueSql}) < now(), false) AS overdue,
  (SELECT count(*)::int FROM report_followers f WHERE f.report_id = r.id) AS "followerCount",
  EXISTS (SELECT 1 FROM report_followers f WHERE f.report_id = r.id AND f.user_id = $1) AS following,
  (SELECT count(*)::int FROM report_photos p WHERE p.report_id = r.id) AS "photoCount",
  COALESCE((
    SELECT json_agg(json_build_object('at', e.occurred_at, 'actorId', e.actor_id, 'text', e.message,
      'kind', e.kind, 'data', e.data) ORDER BY e.seq)
    FROM report_events e WHERE e.report_id = r.id
  ), '[]'::json) AS history`
const fromReports = 'FROM reports r LEFT JOIN rooms rm ON rm.number = r.room LEFT JOIN equipment eq ON eq.id = r.equipment_id'
const roomOrder = 'ORDER BY building, (number)::bigint, number'

async function roomCatalogue(client, includeInactive) {
  const { rows } = await client.query(
    `SELECT number, building, floor, label, active FROM rooms WHERE active OR $1::boolean ${roomOrder}`, [includeInactive])
  return rows
}

async function workspace(client, viewer, { mail }) {
  const records = await client.query(
    `SELECT ${projection} ${fromReports} WHERE ${scope(viewer)} ORDER BY r.created_at DESC, r.id`, [viewer.id])
  const reports = records.rows.map(row => ({ ...row, photo: null }))
  const personIds = new Set([viewer.id])
  for (const report of reports) {
    personIds.add(report.ownerId)
    if (report.technicianId) personIds.add(report.technicianId)
    for (const event of report.history) personIds.add(event.actorId)
  }
  const admin = viewer.role === 'Administrator'
  const people = await client.query(`
    SELECT id, name, role, specialties, deactivated_at IS NULL AS active FROM users
    WHERE id = ANY($1::uuid[]) OR ($2::boolean AND role = 'Technician' AND deactivated_at IS NULL) ORDER BY name, id
  `, [[...personIds], admin])
  let members = []
  if (admin) {
    const result = await client.query(`
      SELECT email, name, role, true AS active, CASE WHEN deactivated_at IS NULL THEN 'active' ELSE 'deactivated' END AS status,
        specialties FROM users
      UNION ALL
      SELECT i.email, NULL AS name, i.role, false AS active, 'pending' AS status, i.specialties FROM invites i
      WHERE i.used_at IS NULL AND i.expires_at > now()
        AND NOT EXISTS (SELECT 1 FROM users u WHERE u.email = i.email)
      ORDER BY email`)
    members = result.rows
  }
  const rooms = await roomCatalogue(client, admin)
  const equipment = await client.query(`SELECT id, name, room, category, status FROM equipment
    WHERE status <> 'Retired' ORDER BY room, name`)
  return {
    person: viewer, people: people.rows, reports, members, rooms, equipment: equipment.rows, sla,
    categories: categoryList, features: { email: Boolean(mail?.enabled) },
  }
}

async function detail(client, viewer, reportId) {
  const result = await client.query(`SELECT ${projection} ${fromReports} WHERE ${scope(viewer)} AND r.id = $2`, [viewer.id, reportId])
  if (!result.rowCount) fail(404, 'Report unavailable.')
  const report = result.rows[0]
  const photos = await client.query(`SELECT id, kind, mime_type, content, added_by AS "addedBy", added_at AS "addedAt"
    FROM report_photos WHERE report_id = $1 ORDER BY id`, [reportId])
  report.photos = photos.rows.map(({ mime_type, content, ...photo }) => ({
    ...photo, id: String(photo.id), src: 'data:' + mime_type + ';base64,' + content.toString('base64'),
  }))
  report.photo = report.photos.find(photo => photo.kind === 'before')?.src ?? null
  return { report }
}

async function recordEvent(client, reportId, actorId, message, kind = null, data = {}) {
  await client.query(
    'INSERT INTO report_events(report_id, actor_id, message, kind, data) VALUES ($1, $2, $3, $4, $5)',
    [reportId, actorId, message, kind, JSON.stringify(data)])
}

async function audience(client, reportId) {
  const { rows } = await client.query(`SELECT r.owner_id, r.technician_id,
    COALESCE(array_agg(f.user_id) FILTER (WHERE f.user_id IS NOT NULL), '{}') AS followers
    FROM reports r LEFT JOIN report_followers f ON f.report_id = r.id WHERE r.id = $1 GROUP BY r.id`, [reportId])
  const row = rows[0]
  return { reporters: [row.owner_id, ...row.followers], technician: row.technician_id }
}

async function activeRoom(client, number) {
  if (typeof number !== 'string' || !/^[0-9]{1,6}$/.test(number)) fail(422, 'Enter a salle number with one to six digits.')
  const room = await client.query('SELECT number FROM rooms WHERE number = $1 AND active', [number])
  if (!room.rowCount) fail(422, 'Choose a salle from the room catalogue.')
  return number
}

async function createReport(client, viewer, input, ctx) {
  if (!['Professor', 'Student'].includes(viewer.role)) fail(403, 'Only students and professors can submit reports.')
  const title = field(input.title, 'a title', 120)
  const description = field(input.description, 'a description', 3000)
  if (!categories.has(input.category)) fail(422, 'Choose an available category.')
  const photos = photoList(input)
  const room = await activeRoom(client, input.room)
  if (input.safety != null && typeof input.safety !== 'boolean') fail(422, 'Choose whether this is a safety hazard.')
  const safety = input.safety === true
  let equipmentId = null
  if (input.equipmentId != null && input.equipmentId !== '') {
    const found = await client.query("SELECT id FROM equipment WHERE id = $1 AND room = $2 AND status <> 'Retired'", [input.equipmentId, room])
    if (!found.rowCount) fail(422, 'Choose equipment from this salle.')
    equipmentId = found.rows[0].id
  }
  const result = await client.query(`
    INSERT INTO reports(owner_id, title, category, room, description, safety, equipment_id)
    VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
    [viewer.id, title, input.category, room, description, safety, equipmentId])
  const reportId = result.rows[0].id
  await savePhotos(client, reportId, photos, 'before', viewer.id)
  await recordEvent(client, reportId, viewer.id, 'Report submitted.', 'submitted')
  await enqueue(client, { ...ctx, kind: safety ? 'safety_report' : 'new_report', admins: true, exclude: viewer.id,
    data: { id: reportId, title, room, category: input.category } })
  return detail(client, viewer, reportId)
}

function requireState(report, ...expected) {
  if (!expected.includes(report.status)) fail(409, 'This action is unavailable in the current report state. Refresh the report.')
}

async function activeTechnician(client, id) {
  if (typeof id !== 'string' || !uuid.test(id)) fail(422, 'Choose an active technician.')
  const tech = await client.query("SELECT id, name FROM users WHERE id = $1 AND role = 'Technician' AND deactivated_at IS NULL FOR SHARE", [id])
  if (!tech.rowCount) fail(422, 'Choose an active technician.')
  return tech.rows[0]
}

function choosePriority(value, fallback) {
  const priority = value ?? fallback
  if (!priorities.includes(priority)) fail(422, 'Choose an available priority.')
  return priority
}

async function changeReport(client, viewer, reportId, operation, input, ctx) {
  // Serialize writers to a report, including comments, to keep state and its
  // dated history consistent when multiple clients act at the same time.
  const current = await client.query(`SELECT r.status, r.technician_id, r.priority, r.title, r.room, r.safety,
    r.assigned_at, r.started_at, r.closed_at
    FROM reports r WHERE ${scope(viewer)} AND r.id = $2 FOR UPDATE`, [viewer.id, reportId])
  if (!current.rowCount) fail(404, 'Report unavailable.')
  const report = current.rows[0]
  const next = { status: report.status, technicianId: report.technician_id, priority: report.priority, safety: report.safety,
    assignedAt: report.assigned_at, startedAt: report.started_at, closedAt: report.closed_at }
  const now = new Date()
  const admin = viewer.role === 'Administrator'
  const info = { id: reportId, title: report.title, room: report.room }
  const notices = []
  let message, kind, data = {}
  let afterPhotos = []

  if (operation === 'comments') {
    message = field(input.note, 'a comment', 2000)
    kind = 'comment'
    data = { note: message }
    const people = await audience(client, reportId)
    notices.push({ kind: 'comment', ids: [...people.reporters, people.technician], data: { ...info, by: viewer.name, note: message } })
  } else {
    switch (input.action) {
      case 'assign': {
        if (!admin) fail(403, 'Only an administrator can assign repairs.')
        requireState(report, 'Submitted')
        const tech = await activeTechnician(client, input.technicianId)
        next.priority = choosePriority(input.priority, report.priority)
        Object.assign(next, { technicianId: tech.id, status: 'Assigned', assignedAt: now, startedAt: null })
        message = 'Assigned to ' + tech.name + ' with ' + next.priority.toLowerCase() + ' priority.'
        kind = 'assigned'
        data = { technicianId: tech.id, technician: tech.name, priority: next.priority }
        notices.push({ kind: 'assigned', ids: [tech.id], data: { ...info, priority: next.priority } })
        notices.push({ kind: 'status', reporters: true, data: { ...info, status: 'Assigned' } })
        break
      }
      case 'reassign': {
        if (!admin) fail(403, 'Only an administrator can reassign repairs.')
        requireState(report, 'Assigned', 'In progress')
        const tech = await activeTechnician(client, input.technicianId)
        if (tech.id === report.technician_id) fail(422, 'Choose a different technician.')
        const previous = (await client.query('SELECT name FROM users WHERE id = $1', [report.technician_id])).rows[0]?.name || ''
        next.priority = choosePriority(input.priority, report.priority)
        Object.assign(next, { technicianId: tech.id, status: 'Assigned', assignedAt: now, startedAt: null })
        message = 'Reassigned from ' + previous + ' to ' + tech.name + ' with ' + next.priority.toLowerCase() + ' priority.'
        kind = 'reassigned'
        data = { fromId: report.technician_id, from: previous, technicianId: tech.id, technician: tech.name, priority: next.priority }
        notices.push({ kind: 'assigned', ids: [tech.id], data: { ...info, priority: next.priority } })
        notices.push({ kind: 'unassigned', ids: [report.technician_id], data: info })
        break
      }
      case 'unassign': {
        if (!admin) fail(403, 'Only an administrator can unassign repairs.')
        requireState(report, 'Assigned', 'In progress')
        const note = optionalText(input.note, 2000)
        const previous = (await client.query('SELECT name FROM users WHERE id = $1', [report.technician_id])).rows[0]?.name || ''
        Object.assign(next, { technicianId: null, status: 'Submitted', assignedAt: null, startedAt: null })
        message = 'Returned to the review queue.' + (note ? ' ' + note : '')
        kind = 'unassigned'
        data = { fromId: report.technician_id, from: previous, note }
        notices.push({ kind: 'unassigned', ids: [report.technician_id], data: info })
        break
      }
      case 'priority': {
        if (!admin) fail(403, 'Only an administrator can change the priority.')
        requireState(report, ...openStatuses)
        next.priority = choosePriority(input.priority)
        if (next.priority === report.priority) fail(422, 'Choose a different priority.')
        message = 'Priority changed to ' + next.priority.toLowerCase() + '.'
        kind = 'priority'
        data = { priority: next.priority }
        if (report.technician_id) notices.push({ kind: 'assigned', ids: [report.technician_id], data: { ...info, priority: next.priority } })
        break
      }
      case 'safety': {
        if (!admin) fail(403, 'Only an administrator can change the safety flag.')
        requireState(report, ...openStatuses)
        if (typeof input.safety !== 'boolean' || input.safety === report.safety) fail(422, 'Choose a different safety setting.')
        next.safety = input.safety
        message = input.safety ? 'Marked as a safety hazard.' : 'Safety hazard flag removed.'
        kind = 'safety'
        data = { safety: input.safety }
        if (input.safety && report.technician_id) notices.push({ kind: 'assigned', ids: [report.technician_id], data: { ...info, priority: next.priority } })
        break
      }
      case 'reject':
        if (!admin) fail(403, 'Only an administrator can reject reports.')
        requireState(report, 'Submitted')
        data = { note: field(input.note, 'a rejection reason', 2000) }
        message = 'Report rejected. ' + data.note
        kind = 'rejected'
        Object.assign(next, { status: 'Rejected', closedAt: now })
        notices.push({ kind: 'status', reporters: true, data: { ...info, status: 'Rejected', note: data.note } })
        break
      case 'start':
      case 'resolve':
        if (viewer.role !== 'Technician' || viewer.id !== report.technician_id) fail(403, 'Only the assigned technician can update repairs.')
        if (input.action === 'start') {
          requireState(report, 'Assigned')
          Object.assign(next, { status: 'In progress', startedAt: now })
          message = 'Repair started.'
          kind = 'started'
          notices.push({ kind: 'status', reporters: true, data: { ...info, status: 'In progress' } })
        } else {
          requireState(report, 'In progress')
          data = { note: field(input.note, 'a repair note', 2000) }
          afterPhotos = photoList(input)
          data.photos = afterPhotos.length
          Object.assign(next, { status: 'Resolved', closedAt: now })
          message = 'Repair completed. ' + data.note
          kind = 'resolved'
          notices.push({ kind: 'status', reporters: true, admins: true, data: { ...info, status: 'Resolved', note: data.note } })
        }
        break
      default:
        fail(422, 'Choose an available report action.')
    }
  }

  const workflowChanged = next.status !== report.status || next.technicianId !== report.technician_id ||
    next.priority !== report.priority || next.safety !== report.safety
  await client.query(`UPDATE reports SET status = $1, technician_id = $2, priority = $3, assigned_at = $4, started_at = $5,
    closed_at = $6, overdue_notified_at = CASE WHEN $7 THEN NULL ELSE overdue_notified_at END, safety = $9,
    updated_at = clock_timestamp() WHERE id = $8`,
    [next.status, next.technicianId, next.priority, next.assignedAt, next.startedAt, next.closedAt, workflowChanged, reportId, next.safety])
  await savePhotos(client, reportId, afterPhotos, 'after', viewer.id)
  await recordEvent(client, reportId, viewer.id, message, kind, data)
  for (const notice of notices) {
    const ids = notice.ids || []
    if (notice.reporters) ids.push(...(await audience(client, reportId)).reporters)
    await enqueue(client, { ...ctx, kind: notice.kind, ids, admins: Boolean(notice.admins), exclude: viewer.id, data: notice.data })
  }
  return detail(client, viewer, reportId)
}

async function followReport(client, viewer, reportId, input) {
  if (!['Professor', 'Student'].includes(viewer.role)) fail(403, 'Only students and professors can follow reports.')
  if (typeof input.follow !== 'boolean') fail(422, 'Choose whether to follow this report.')
  const found = await client.query('SELECT status, owner_id FROM reports WHERE id = $1 FOR UPDATE', [reportId])
  if (!found.rowCount) fail(404, 'Report unavailable.')
  const report = found.rows[0]
  if (report.owner_id === viewer.id) fail(409, 'You submitted this report.')
  if (input.follow) {
    if (!openStatuses.includes(report.status)) fail(409, 'This report is already closed.')
    const added = await client.query('INSERT INTO report_followers(report_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [reportId, viewer.id])
    if (added.rowCount) await recordEvent(client, reportId, viewer.id, 'Also affected by this problem.', 'followed')
    return detail(client, viewer, reportId)
  }
  await client.query('DELETE FROM report_followers WHERE report_id = $1 AND user_id = $2', [reportId, viewer.id])
  return { report: null, following: false }
}

// Open reports in a salle, shown before submitting so members can follow instead of duplicating.
async function openInRoom(client, viewer, room) {
  if (!['Professor', 'Student', 'Administrator'].includes(viewer.role)) fail(403, 'Workspace access is required.')
  const { rows } = await client.query(`
    SELECT r.id, r.title, r.category, r.status, r.created_at AS "createdAt", r.owner_id = $2 AS mine,
      EXISTS (SELECT 1 FROM report_followers f WHERE f.report_id = r.id AND f.user_id = $2) AS following,
      (SELECT count(*)::int FROM report_followers f WHERE f.report_id = r.id) AS "followerCount"
    FROM reports r WHERE r.room = $1 AND r.status IN ('Submitted','Assigned','In progress')
    ORDER BY r.created_at DESC LIMIT 20`, [room, viewer.id])
  return { room, reports: rows }
}

function roomNumbers(input) {
  if (typeof input !== 'string' || input.length > 2000) fail(422, 'Enter salle numbers such as 101, 102 or 101-120.')
  const numbers = new Set()
  for (const part of input.split(/[\s,;]+/).filter(Boolean)) {
    const range = /^([0-9]{1,6})-([0-9]{1,6})$/.exec(part)
    if (range) {
      const [start, end] = [Number(range[1]), Number(range[2])]
      if (end < start || end - start > 300) fail(422, 'Use ranges of up to 300 salles, such as 101-120.')
      const width = range[1].startsWith('0') ? range[1].length : 0
      for (let n = start; n <= end; n++) numbers.add(String(n).padStart(width, '0'))
    } else if (/^[0-9]{1,6}$/.test(part)) {
      numbers.add(part)
    } else {
      fail(422, 'Enter salle numbers such as 101, 102 or 101-120.')
    }
    if (numbers.size > 300) fail(422, 'Save up to 300 salles at once.')
  }
  if (!numbers.size) fail(422, 'Enter salle numbers such as 101, 102 or 101-120.')
  return [...numbers]
}

async function saveRooms(client, viewer, input) {
  if (viewer.role !== 'Administrator') fail(403, 'Administrator access is required.')
  const numbers = roomNumbers(input.numbers)
  const building = optionalText(input.building, 80)
  const floor = optionalText(input.floor, 40)
  const label = optionalText(input.label, 120)
  const active = input.active ?? true
  if (typeof active !== 'boolean') fail(422, 'Choose whether the salle is available.')
  await client.query(`INSERT INTO rooms(number, building, floor, label, active)
    SELECT n, $2, $3, $4, $5 FROM unnest($1::text[]) AS n
    ON CONFLICT (number) DO UPDATE SET building = EXCLUDED.building, floor = EXCLUDED.floor,
      label = EXCLUDED.label, active = EXCLUDED.active`, [numbers, building, floor, label, active])
  await audit(client, viewer.id, 'rooms.save', numbers.length > 5 ? numbers[0] + '…' + numbers.at(-1) : numbers.join(', '),
    { numbers, building, floor, label, active })
  return { saved: numbers.length, rooms: await roomCatalogue(client, true) }
}

const round = expression => `round((${expression})::numeric, 1)::float`
const resolutionHours = 'extract(epoch FROM r.closed_at - r.created_at) / 3600'

async function analytics(client, viewer, query) {
  if (viewer.role !== 'Administrator') fail(403, 'Administrator access is required.')
  const days = Number(query.get('days') || 90)
  if (![30, 90, 365, 0].includes(days)) fail(422, 'Choose a period of 30, 90 or 365 days, or all time.')
  const since = days ? `r.created_at >= now() - make_interval(days => ${days})` : 'true'
  const resolved = "r.status = 'Resolved'"
  const summary = (await client.query(`SELECT count(*)::int AS total,
    count(*) FILTER (WHERE r.status IN ('Submitted','Assigned','In progress'))::int AS open,
    count(*) FILTER (WHERE ${resolved})::int AS resolved,
    count(*) FILTER (WHERE r.status = 'Rejected')::int AS rejected,
    count(*) FILTER (WHERE (${dueSql}) < now())::int AS overdue,
    ${round(`avg(${resolutionHours}) FILTER (WHERE ${resolved})`)} AS "avgResolutionHours",
    ${round(`percentile_cont(0.5) WITHIN GROUP (ORDER BY ${resolutionHours}) FILTER (WHERE ${resolved})`)} AS "medianResolutionHours",
    ${round("avg(extract(epoch FROM r.assigned_at - r.created_at) / 3600) FILTER (WHERE r.assigned_at IS NOT NULL)")} AS "avgAssignHours",
    round(100.0 * count(*) FILTER (WHERE ${resolved} AND r.closed_at <= COALESCE(r.assigned_at, r.created_at) + ${targetSql})
      / NULLIF(count(*) FILTER (WHERE ${resolved}), 0))::int AS "slaCompliance"
    FROM reports r WHERE ${since}`)).rows[0]
  const byStatus = (await client.query(`SELECT r.status, count(*)::int AS count FROM reports r WHERE ${since} GROUP BY r.status`)).rows
  const byCategory = (await client.query(`SELECT r.category, count(*)::int AS total,
    count(*) FILTER (WHERE r.status IN ('Submitted','Assigned','In progress'))::int AS open,
    ${round(`avg(${resolutionHours}) FILTER (WHERE ${resolved})`)} AS "avgResolutionHours"
    FROM reports r WHERE ${since} GROUP BY r.category ORDER BY total DESC, r.category`)).rows
  const byRoom = (await client.query(`SELECT r.room, COALESCE(rm.building, '') AS building, COALESCE(rm.label, '') AS label,
    count(*)::int AS total, count(*) FILTER (WHERE r.status IN ('Submitted','Assigned','In progress'))::int AS open
    ${fromReports} WHERE ${since} GROUP BY r.room, rm.building, rm.label ORDER BY total DESC, r.room LIMIT 10`)).rows
  const byMonth = (await client.query(`SELECT to_char(m, 'YYYY-MM') AS month,
    (SELECT count(*)::int FROM reports r WHERE date_trunc('month', r.created_at) = m) AS submitted,
    (SELECT count(*)::int FROM reports r WHERE ${resolved} AND date_trunc('month', r.closed_at) = m) AS resolved
    FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') AS m
    ORDER BY m`)).rows
  const technicians = (await client.query(`SELECT u.id, u.name, u.specialties,
    count(r.id) FILTER (WHERE r.status = 'Assigned')::int AS assigned,
    count(r.id) FILTER (WHERE r.status = 'In progress')::int AS "inProgress",
    count(r.id) FILTER (WHERE r.status IN ('Assigned','In progress') AND (${dueSql}) < now())::int AS overdue,
    count(r.id) FILTER (WHERE ${resolved} AND ${since.replace('r.created_at', 'r.closed_at')})::int AS resolved,
    ${round(`avg(${resolutionHours}) FILTER (WHERE ${resolved} AND ${since.replace('r.created_at', 'r.closed_at')})`)} AS "avgResolutionHours"
    FROM users u LEFT JOIN reports r ON r.technician_id = u.id
    WHERE u.role = 'Technician' AND u.deactivated_at IS NULL GROUP BY u.id ORDER BY u.name`)).rows
  return { days, sla, summary, byStatus, byCategory, byRoom, byMonth, technicians }
}

export async function handleDomain({ method, path, query = new URLSearchParams(), body, user, pool, mail, config }) {
  if (!user?.id) fail(401, 'Sign in to UniFix.')
  if (!['GET', 'POST'].includes(method)) fail(405, 'Method unavailable.')
  const read = method === 'GET'
  const reportRoute = /^\/api\/v1\/reports\/([A-Za-z0-9-]{1,80})(?:\/(actions|comments|follow))?$/.exec(path)
  const roomRoute = /^\/api\/v1\/rooms\/([0-9]{1,6})\/open$/.exec(path)
  let route
  if (read && path === '/api/v1/workspace') route = 'workspace'
  else if (read && path === '/api/v1/analytics') route = 'analytics'
  else if (read && roomRoute) route = 'room-open'
  else if (!read && path === '/api/v1/reports') route = 'create'
  else if (!read && path === '/api/v1/rooms') route = 'rooms'
  else if (reportRoute && read && !reportRoute[2]) route = 'detail'
  else if (reportRoute && !read && reportRoute[2] === 'follow') route = 'follow'
  else if (reportRoute && !read && reportRoute[2]) route = 'change'
  else if (qualityRoute(method, path)) route = 'quality'
  else fail(404, 'Endpoint unavailable.')
  const quality = route === 'quality' ? qualityRoute(method, path) : null
  if (!read && (!body || typeof body !== 'object' || Array.isArray(body))) fail(400, 'Send a JSON object.')

  const ctx = { mail, origin: config?.frontendOrigin }
  const client = await pool.connect()
  try {
    const readOnly = read && !quality?.writes
    await client.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN')
    // A write holds the actor's role stable through commit, in addition to the
    // target technician lock on assignment. Read operations use a single snapshot.
    const actor = await client.query(`SELECT id, email, name, role, language, email_notifications AS "emailNotifications"
      FROM users WHERE id = $1 AND role = $2 AND deactivated_at IS NULL` + (readOnly ? '' : ' FOR SHARE'), [user.id, user.role])
    if (!actor.rowCount) fail(401, 'Sign in to UniFix.')
    const viewer = actor.rows[0]
    let data
    switch (route) {
      case 'workspace': data = await workspace(client, viewer, ctx); break
      case 'analytics': data = await analytics(client, viewer, query); break
      case 'room-open': data = await openInRoom(client, viewer, roomRoute[1]); break
      case 'create': data = await createReport(client, viewer, body, ctx); break
      case 'rooms': data = await saveRooms(client, viewer, body); break
      case 'detail': data = await detail(client, viewer, reportRoute[1]); break
      case 'follow': data = await followReport(client, viewer, reportRoute[1], body); break
      case 'quality': data = await handleQuality(client, viewer, quality, { query, body, ctx }); break
      default: data = await changeReport(client, viewer, reportRoute[1], reportRoute[2], body, ctx)
    }
    await client.query('COMMIT')
    if (data?.raw !== undefined) return { status: 200, raw: data.raw, contentType: data.contentType, filename: data.filename }
    return { status: route === 'create' || data?.created ? 201 : 200, data }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
