import { createHash } from 'node:crypto';

// Each entry stores the hash of the previous one. Changing, inserting or removing any
// past entry breaks the chain, which verifyAuditLog reports. The table itself is
// append-only through a database trigger.
const GENESIS = '0'.repeat(64);

function entryHash(prev, entry) {
  return createHash('sha256').update([prev, entry.occurredAt, entry.actorId || '', entry.action, entry.target, entry.details].join('\n')).digest('hex');
}

export async function audit(client, actorId, action, target = '', details = {}) {
  // Serialize writers so the chain stays linear; released at commit.
  await client.query('SELECT pg_advisory_xact_lock(7174, 1)');
  const last = await client.query('SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1');
  const prev = last.rows[0]?.hash || GENESIS;
  const entry = { occurredAt: new Date().toISOString(), actorId, action, target: String(target).slice(0, 200), details: JSON.stringify(details) };
  const hash = entryHash(prev, entry);
  await client.query(`INSERT INTO audit_log (occurred_at, actor_id, action, target, details, prev_hash, hash)
    VALUES ($1, $2, $3, $4, $5, $6, $7)`, [entry.occurredAt, actorId, action, entry.target, entry.details, prev, hash]);
  return hash;
}

export async function verifyAuditLog(client) {
  const { rows } = await client.query('SELECT seq, occurred_at, actor_id, action, target, details, prev_hash, hash FROM audit_log ORDER BY seq');
  let prev = GENESIS;
  for (const row of rows) {
    const expected = entryHash(prev, { occurredAt: row.occurred_at, actorId: row.actor_id, action: row.action, target: row.target, details: row.details });
    if (row.prev_hash !== prev || row.hash !== expected) {
      return { ok: false, entries: rows.length, brokenAt: String(row.seq), lastHash: prev };
    }
    prev = row.hash;
  }
  return { ok: true, entries: rows.length, brokenAt: null, lastHash: prev };
}
