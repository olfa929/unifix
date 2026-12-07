import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {readdir, readFile} from 'node:fs/promises';
import pg from 'pg';

export function createPool(databaseUrl) {
  if (!databaseUrl && !process.env.PGDATABASE) throw new Error('Set DATABASE_URL or PostgreSQL PG* connection settings before starting UniFix.');
  const schema = process.env.DATABASE_SCHEMA;
  if (schema && !/^[a-z_][a-z0-9_]{0,62}$/.test(schema)) throw new Error('DATABASE_SCHEMA must be a lowercase PostgreSQL identifier.');
  // DATABASE_SSL_CA names a PEM file (for example certs/supabase-root-2021.crt) for verified TLS
  // on hosts where NODE_EXTRA_CA_CERTS cannot be set before start, such as serverless functions.
  const caFile = process.env.DATABASE_SSL_CA;
  const ssl = caFile ? { ca: readFileSync(new URL('../' + caFile.replace(/^\/+/, ''), import.meta.url), 'utf8'), rejectUnauthorized: true } : undefined;
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    ...(ssl ? { ssl } : {}),
    max: Number(process.env.DB_POOL_MAX || 10),
    connectionTimeoutMillis: 5000,
    idleTimeoutMillis: 30000,
    statement_timeout: 15000,
    application_name: 'unifix-api',
    // Initialize every session, including connections through a session-mode pooler.
    onConnect: schema ? async client => {
      await client.query("SELECT set_config('search_path', quote_ident($1), false)", [schema]);
      const {rows} = await client.query('SELECT current_schema() AS name');
      if (rows[0].name !== schema) throw new Error('Database schema missing or inaccessible.');
    } : undefined,
  });
  pool.on('error', error => console.error('PostgreSQL connection error', error.code || error.name));
  return pool;
}

export async function migrate(pool) {
  const dir = new URL('../migrations/', import.meta.url);
  const files = (await readdir(dir)).filter(file => /^\d+_[a-z0-9_]+\.sql$/.test(file)).sort();
  const connection = await pool.connect();
  try {
    await connection.query('BEGIN');
    await connection.query("SELECT pg_advisory_xact_lock(hashtext('unifix-schema-migrations'))");
    await connection.query('CREATE TABLE IF NOT EXISTS schema_migrations (filename text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    const {rows} = await connection.query('SELECT filename, checksum FROM schema_migrations');
    const applied = new Map(rows.map(r => [r.filename,r.checksum]));
    for (const name of applied.keys()) {
      if (!files.includes(name)) throw new Error('Unknown database migration: '+name);
    }
    for (const file of files) {
      const sql = await readFile(new URL(file,dir), 'utf8');
      const hash = createHash('sha256').update(sql).digest('hex');
      if (applied.has(file)) {
        if (applied.get(file) !== hash) throw new Error('Previously applied migration changed: '+file);
        continue;
      }
      await connection.query(sql);
      await connection.query('INSERT INTO schema_migrations (filename, checksum) VALUES ($1,$2)',[file,hash]);
    }
    await connection.query('COMMIT');
  } catch (error) {
    await connection.query('ROLLBACK');
    throw error;
  } finally {
    connection.release();
  }
}
