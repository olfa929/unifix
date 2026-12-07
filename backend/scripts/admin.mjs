import {createPool} from '../src/db.mjs';
import { bootstrapAdminInvite } from '../src/auth.mjs';

const {DATABASE_URL, FRONTEND_ORIGIN, ADMIN_EMAIL} = process.env;
if ((!DATABASE_URL && !process.env.PGDATABASE) || !FRONTEND_ORIGIN || !ADMIN_EMAIL) {
  console.error('Set the PostgreSQL connection, FRONTEND_ORIGIN and ADMIN_EMAIL to create the administrator invitation.');
  process.exitCode = 1;
} else {
  const pool = createPool(DATABASE_URL);
  try {
    const url = new URL(FRONTEND_ORIGIN);
    if (url.origin !== FRONTEND_ORIGIN.replace(/\/$/, '') || !['http:', 'https:'].includes(url.protocol) ||
        (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')) throw new Error('Invalid FRONTEND_ORIGIN');
    const link = await bootstrapAdminInvite({pool,frontendOrigin:url.origin,email:ADMIN_EMAIL});
    console.log('Administrator activation link (private, one use, valid for 24 hours):\n' + link);
  } catch (error) {
    console.error(error.status ? error.message : 'Could not issue the administrator invitation. Check the origin, database connection and migrations.');
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
