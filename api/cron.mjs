// Daily job (vercel.json "crons"): monthly KPI snapshots, maintenance reminders,
// overdue alerts and the email outbox. Vercel calls it with "Authorization: Bearer $CRON_SECRET".
import { timingSafeEqual } from 'node:crypto';
import { createPool } from '../backend/src/db.mjs';
import { dueSql } from '../backend/src/domain.mjs';
import { createMailer, startOutboxWorker } from '../backend/src/mail.mjs';
import { maintenanceDueAlerts, snapshotKpis } from '../backend/src/quality.mjs';

let pool, mail;

function authorized(header) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from('Bearer ' + secret);
  const actual = Buffer.from(String(header || ''));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export default async function cron(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!authorized(req.headers.authorization)) {
    res.statusCode = 401;
    return res.end('{"error":"Unauthorized"}');
  }
  pool ??= createPool(process.env.DATABASE_URL);
  mail ??= createMailer();
  const origin = process.env.FRONTEND_ORIGIN;
  const result = {};
  try {
    result.snapshots = await snapshotKpis(pool);
    result.reminders = await maintenanceDueAlerts(pool, mail, origin);
    const outbox = startOutboxWorker({ pool, mail, origin, dueSql, intervalMs: 24 * 3600000, overdueEveryMs: 0 });
    await outbox.tick();
    outbox.stop();
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ ok: true, ...result }));
  } catch (error) {
    console.error('Cron failed', error.code || error.message);
    res.statusCode = 500;
    res.end('{"error":"Job failed"}');
  }
}
