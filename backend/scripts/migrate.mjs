import {createPool, migrate} from '../src/db.mjs';
const pool = createPool(process.env.DATABASE_URL);
try {
  await migrate(pool);
  console.log('UniFix database migrations are up to date.');
} finally {
  await pool.end();
}
