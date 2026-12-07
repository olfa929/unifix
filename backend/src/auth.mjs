import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { pickLanguage, renderEmail } from './mail.mjs';
import { categoryList } from './domain.mjs';
import { audit } from './audit.mjs';

const scrypt = promisify(scryptCallback);
const memberRoles = new Set(['Professor', 'Student', 'Technician']);
const isoToken = /^[A-Za-z0-9_-]{43}$/;
const sessionSeconds = 7 * 24 * 60 * 60;
const passwordCost = { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 };
const dummyHash = 'scrypt-v1$00000000000000000000000000000000$' + '0'.repeat(64);
const publicColumns = 'id, email, name, role, language, email_notifications AS "emailNotifications"';

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function digest(value) {
  return createHash('sha256').update(value).digest('hex');
}

function normalizeEmail(input) {
  const email = typeof input === 'string' ? input.trim().toLowerCase() : '';
  return email.length <= 254 && !/[\u0000-\u001f\u007f]/u.test(email) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128)
    reject(422, 'Choose a password between 12 and 128 characters.');
}

async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, Buffer.from(salt, 'hex'), 32, passwordCost);
  return 'scrypt-v1$' + salt + '$' + key.toString('hex');
}

async function passwordMatches(password, encoded) {
  if (!/^scrypt-v1\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(encoded)) return false;
  const [, salt, hex] = encoded.split('$');
  const actual = await scrypt(password, Buffer.from(salt, 'hex'), 32, passwordCost);
  return timingSafeEqual(actual, Buffer.from(hex, 'hex'));
}

function cookieName(config) {
  return config.production ? '__Host-unifix_session' : 'unifix_session';
}

function readSession(req, config) {
  const name = cookieName(config) + '=';
  const item = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name));
  const token = item?.slice(name.length);
  return token && isoToken.test(token) ? token : null;
}

function sessionCookie(token, config) {
  return cookieName(config) + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' +
    (token ? sessionSeconds : 0) + (config.production ? '; Secure' : '');
}

export async function getSessionUser({ req, pool, config }) {
  const token = readSession(req, config);
  if (!token) return null;
  const result = await pool.query(
    `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now() AND u.deactivated_at IS NULL`, [digest(token)]);
  return result.rows[0] || null;
}

async function transaction(pool, run) {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    const value = await run(db);
    await db.query('COMMIT');
    return value;
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    db.release();
  }
}

async function makeSession(db, userId) {
  const token = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM sessions WHERE expires_at <= now()');
  await db.query(`INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES ($1, $2, now() + interval '7 days')`, [digest(token), userId]);
  return token;
}

function signedIn(person, token, config) {
  return {status: 200, data: { person }, headers: { 'Set-Cookie': sessionCookie(token, config) }};
}

// Count requests atomically before password derivation, including unknown accounts.
// Peer addresses come from the TCP socket; arbitrary forwarded IP headers are ignored.
async function checkRate(pool, operation, req, identity) {
  // Behind a trusted proxy (TRUSTED_IP_HEADER, e.g. x-real-ip on Vercel) the socket address is the
  // proxy's, so the header the proxy sets is used instead. Other forwarded headers are ignored.
  const trusted = process.env.TRUSTED_IP_HEADER?.toLowerCase();
  const forwarded = trusted ? String(req.headers[trusted] || '').split(',')[0].trim() : '';
  const peer = forwarded || req.socket.remoteAddress || 'unknown';
  const peerKey = digest(operation + '|peer|' + peer);
  const keys = [peerKey];
  if (identity) keys.push(digest(operation + '|account|' + identity));
  await pool.query("DELETE FROM auth_rate_limits WHERE expires_at < now() - interval '1 day'");
  const {rows} = await pool.query(
    `INSERT INTO auth_rate_limits (bucket, attempts, expires_at)
     SELECT bucket, 1, now() + interval '10 minutes' FROM unnest($1::text[]) AS keys(bucket) ORDER BY bucket
     ON CONFLICT (bucket) DO UPDATE SET
       attempts = CASE WHEN auth_rate_limits.expires_at <= now() THEN 1 ELSE auth_rate_limits.attempts + 1 END,
       expires_at = CASE WHEN auth_rate_limits.expires_at <= now() THEN EXCLUDED.expires_at ELSE auth_rate_limits.expires_at END
     RETURNING bucket, attempts`, [keys]);
  if (rows.some(row => row.attempts > (row.bucket === peerKey ? 180 : 15)))
    reject(429, 'Too many attempts. Try again in ten minutes.');
}

async function login({body, req, pool, config}) {
  const email = normalizeEmail(body.email);
  await checkRate(pool, 'login', req, email);
  if (!email || typeof body.password !== 'string' || !body.password.length || body.password.length > 128)
    reject(401, 'Email or password is incorrect.');
  const result = await pool.query('SELECT ' + publicColumns + ', password_hash, deactivated_at FROM users WHERE email = $1', [email]);
  const stored = result.rows[0];
  const matches = await passwordMatches(body.password, stored?.password_hash || dummyHash);
  if (!matches || !stored) reject(401, 'Email or password is incorrect.');
  if (stored.deactivated_at) reject(403, 'This account has been deactivated. Contact the administrator.');

  return transaction(pool, async db => {
    // Recheck under a lock so a simultaneous credential change cannot issue a stale session.
    const current = await db.query('SELECT ' + publicColumns + ' FROM users WHERE id=$1 AND password_hash=$2 AND deactivated_at IS NULL FOR SHARE',
      [stored.id, stored.password_hash]);
    if (!current.rowCount) reject(401, 'Email or password is incorrect.');
    return signedIn(current.rows[0], await makeSession(db, stored.id), config);
  });
}

async function logout({req, pool, config}) {
  const token = readSession(req, config);
  if (token) await pool.query('DELETE FROM sessions WHERE token_hash=$1', [digest(token)]);
  return {status: 200, data: {ok: true}, headers: {'Set-Cookie': sessionCookie('', config)}};
}

function inviteUrl(origin, token) {
  const url = new URL('/activate', origin);
  url.hash = 'token=' + token;
  return url.href;
}

async function lockInvitation(db, email) {
  // Also serializes the first invitation for an email, when there is no row to lock yet.
  await db.query('SELECT pg_advisory_xact_lock(7171, hashtext($1))', [email]);
}

async function issueInvite(db, email, role, creatorId, origin, specialties = []) {
  const rawToken = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM invites WHERE email=$1 AND used_at IS NULL', [email]);
  await db.query(`INSERT INTO invites(id,email,role,token_hash,created_by,expires_at,specialties)
    VALUES ($1,$2,$3,$4,$5,now() + interval '24 hours',$6)`, [randomUUID(),email,role,digest(rawToken),creatorId,specialties]);
  return inviteUrl(origin, rawToken);
}

async function invariantAdminLock(db) {
  await db.query('SELECT pg_advisory_xact_lock(7172, 1)');
}

export async function bootstrapAdminInvite({pool,frontendOrigin,email}) {
  email = normalizeEmail(email);
  if (!email) reject(422, 'Set ADMIN_EMAIL to a valid administrator email.');
  return transaction(pool, async db => {
    await invariantAdminLock(db);
    await lockInvitation(db, email);
    const active = await db.query("SELECT 1 FROM users WHERE role='Administrator' OR email=$1", [email]);
    if (active.rowCount) reject(409, 'An administrator or an active account for this email already exists.');
    await db.query("DELETE FROM invites WHERE role='Administrator' AND used_at IS NULL");
    return issueInvite(db, email, 'Administrator', null, frontendOrigin);
  });
}

async function activate({pool,req,body,config}) {
  await checkRate(pool, 'activate', req);
  const token = body.token;
  if (typeof token !== 'string' || !isoToken.test(token)) reject(400, 'This invitation is invalid or has expired.');
  const tokenHash = digest(token);
  const validSelect = 'SELECT id,email,role,specialties FROM invites WHERE token_hash=$1 AND used_at IS NULL AND expires_at > clock_timestamp()';
  const preview = (await pool.query(validSelect, [tokenHash])).rows[0];
  if (!preview) reject(400, 'This invitation is invalid or has expired.');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/u.test(name)) reject(422, 'Enter a name of up to 100 characters.');
  validatePassword(body.password);
  const hash = await hashPassword(body.password);

  return transaction(pool, async db => {
    if (preview.role === 'Administrator') await invariantAdminLock(db);
    await lockInvitation(db, preview.email);
    const invite = (await db.query(validSelect + ' FOR UPDATE', [tokenHash])).rows[0];
    if (!invite) reject(400, 'This invitation is invalid or has expired.');
    const userId = randomUUID();
    const inserted = await db.query(`INSERT INTO users(id,email,name,role,password_hash,language,specialties) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT DO NOTHING RETURNING ` + publicColumns, [userId, invite.email, name, invite.role, hash, pickLanguage(body.language), invite.specialties]);
    if (!inserted.rowCount) reject(409, 'This account is already active. Sign in to continue.');
    await db.query('UPDATE invites SET used_at=now() WHERE id=$1', [invite.id]);
    await audit(db, userId, 'account.activated', invite.email, { role: invite.role });
    return signedIn(inserted.rows[0], await makeSession(db, userId), config);
  });
}

function resetUrl(origin, token) {
  const url = new URL('/reset', origin);
  url.hash = 'token=' + token;
  return url.href;
}

async function issueReset(db, userId, origin) {
  const rawToken = randomBytes(32).toString('base64url');
  await db.query('DELETE FROM password_resets WHERE user_id=$1 OR expires_at <= now()', [userId]);
  await db.query(`INSERT INTO password_resets(token_hash,user_id,expires_at) VALUES ($1,$2,now() + interval '1 hour')`,
    [digest(rawToken), userId]);
  return resetUrl(origin, rawToken);
}

// Sends account emails directly, after the transaction that created the link has committed.
async function sendNow(mail, to, kind, language, data) {
  if (!mail?.enabled) return false;
  try {
    await mail.send({ to, ...renderEmail(kind, language, data) });
    return true;
  } catch (error) {
    console.error('Account email failed', kind, error.message);
    return false;
  }
}

function specialtyList(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.some(item => !categoryList.includes(item))) reject(422, 'Choose specialties from the report categories.');
  return [...new Set(value)];
}

async function manageMember({pool,user,body,config,req,mail}) {
  if (!user) reject(401, 'Please sign in.');
  if (user.role !== 'Administrator') reject(403, 'Administrator access is required.');
  const email = normalizeEmail(body.email);
  const action = body.action ?? 'save';
  if (!email) reject(422, 'Choose a valid email and member role.');
  const language = pickLanguage(req.headers['accept-language']);
  const outcome = await transaction(pool, async db => {
    await lockInvitation(db,email);
    const authorized = await db.query("SELECT id FROM users WHERE id=$1 AND role='Administrator' AND deactivated_at IS NULL FOR SHARE", [user.id]);
    if (!authorized.rowCount) reject(403, 'Administrator access is required.');
    const existing = (await db.query('SELECT ' + publicColumns + ', specialties, deactivated_at FROM users WHERE email=$1 FOR UPDATE', [email])).rows[0];
    const openJobs = async () => existing.role === 'Technician' && (await db.query(
      "SELECT 1 FROM reports WHERE technician_id=$1 AND status IN ('Assigned','In progress') LIMIT 1", [existing.id])).rowCount > 0;

    if (action !== 'save') {
      if (!existing) reject(404, 'Choose an activated member.');
      if (existing.role === 'Administrator') reject(409, 'The administrator role is protected.');
      if (action === 'deactivate') {
        if (await openJobs()) reject(409, 'Reassign this technician’s open repairs before deactivating the account.');
        await db.query('UPDATE users SET deactivated_at=now() WHERE id=$1 AND deactivated_at IS NULL', [existing.id]);
        await db.query('DELETE FROM sessions WHERE user_id=$1', [existing.id]);
        await db.query('DELETE FROM password_resets WHERE user_id=$1', [existing.id]);
        await audit(db, user.id, 'member.deactivate', email, { role: existing.role });
      } else if (action === 'reactivate') {
        await db.query('UPDATE users SET deactivated_at=NULL WHERE id=$1', [existing.id]);
        await audit(db, user.id, 'member.reactivate', email, { role: existing.role });
      } else if (action === 'reset-link') {
        if (existing.deactivated_at) reject(409, 'Reactivate this member before issuing a reset link.');
        const link = await issueReset(db, existing.id, config.frontendOrigin);
        await audit(db, user.id, 'member.reset_link', email, {});
        return {status:200, data:{resetUrl:link, member:{email, name:existing.name, role:existing.role}}, mailTo: existing};
      } else {
        reject(422, 'Choose an available member action.');
      }
      const status = action === 'deactivate' ? 'deactivated' : 'active';
      return {status:200, data:{member:{email, name:existing.name, role:existing.role, active:true, status, specialties:existing.specialties}}};
    }

    const role = body.role;
    if (!memberRoles.has(role)) reject(422, 'Choose a valid email and member role.');
    const specialties = role === 'Technician' ? specialtyList(body.specialties) : [];
    if (!existing) {
      const link = await issueInvite(db, email, role, user.id, config.frontendOrigin, specialties);
      await audit(db, user.id, 'member.invite', email, { role, specialties });
      return {status:201, data:{inviteUrl:link, member:{email,role,active:false,status:'pending',specialties}}, invite: {link, role}};
    }
    if (existing.role === 'Administrator') reject(409, 'The administrator role is protected.');
    if (existing.role === 'Technician' && role !== 'Technician' && await openJobs()) {
      reject(409, 'Complete the assigned repairs before changing this technician’s role.');
    }
    if (existing.role !== role) {
      await db.query('UPDATE users SET role=$1 WHERE id=$2', [role, existing.id]);
      await db.query('DELETE FROM sessions WHERE user_id=$1', [existing.id]);
    }
    await db.query('UPDATE users SET specialties=$1 WHERE id=$2', [specialties, existing.id]);
    await audit(db, user.id, 'member.update', email, { from: existing.role, role, specialties });
    const status = existing.deactivated_at ? 'deactivated' : 'active';
    return {status:200,data:{member:{email,role,name:existing.name,active:true,status,specialties}}};
  });
  if (outcome.invite) {
    outcome.data.emailed = await sendNow(mail, email, 'invite', language, { role: outcome.invite.role, url: outcome.invite.link });
  } else if (outcome.mailTo) {
    outcome.data.emailed = await sendNow(mail, email, 'reset', outcome.mailTo.language, { url: outcome.data.resetUrl });
  }
  delete outcome.invite;
  delete outcome.mailTo;
  return outcome;
}

async function forgotPassword({pool,req,body,config,mail}) {
  const email = normalizeEmail(body.email);
  await checkRate(pool, 'forgot', req, email);
  if (!mail?.enabled) reject(503, 'Password reset by email is unavailable. Ask your administrator for a reset link.');
  if (!email) reject(422, 'Enter a valid email address.');
  const found = (await pool.query('SELECT id, language FROM users WHERE email=$1 AND deactivated_at IS NULL', [email])).rows[0];
  if (found) {
    const link = await transaction(pool, db => issueReset(db, found.id, config.frontendOrigin));
    // Not awaited, so the response time does not reveal whether the account exists.
    void sendNow(mail, email, 'reset', found.language, { url: link });
  }
  return {status:200, data:{ok:true}};
}

async function resetPassword({pool,req,body,config}) {
  await checkRate(pool, 'reset', req);
  const token = body.token;
  if (typeof token !== 'string' || !isoToken.test(token)) reject(400, 'This reset link is invalid or has expired.');
  validatePassword(body.password);
  const hash = await hashPassword(body.password);
  return transaction(pool, async db => {
    const found = (await db.query(`SELECT p.user_id FROM password_resets p JOIN users u ON u.id = p.user_id
      WHERE p.token_hash=$1 AND p.used_at IS NULL AND p.expires_at > clock_timestamp() AND u.deactivated_at IS NULL
      FOR UPDATE OF p, u`, [digest(token)])).rows[0];
    if (!found) reject(400, 'This reset link is invalid or has expired.');
    await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [hash, found.user_id]);
    await db.query('DELETE FROM password_resets WHERE user_id=$1', [found.user_id]);
    await db.query('DELETE FROM sessions WHERE user_id=$1', [found.user_id]);
    await audit(db, found.user_id, 'account.password_reset', '', {});
    const person = (await db.query('SELECT ' + publicColumns + ' FROM users WHERE id=$1', [found.user_id])).rows[0];
    return signedIn(person, await makeSession(db, found.user_id), config);
  });
}

async function changePassword({pool,req,body,user,config}) {
  if (!user) reject(401, 'Please sign in.');
  await checkRate(pool, 'password', req, user.id);
  if (typeof body.currentPassword !== 'string' || body.currentPassword.length > 128) reject(422, 'Enter your current password.');
  validatePassword(body.newPassword);
  const stored = (await pool.query('SELECT password_hash FROM users WHERE id=$1', [user.id])).rows[0];
  if (!stored || !(await passwordMatches(body.currentPassword, stored.password_hash))) reject(422, 'Your current password is incorrect.');
  const hash = await hashPassword(body.newPassword);
  return transaction(pool, async db => {
    const updated = await db.query('UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3 AND deactivated_at IS NULL',
      [hash, user.id, stored.password_hash]);
    if (!updated.rowCount) reject(409, 'Your password changed in the meantime. Sign in again.');
    // Sign out every other device and continue with a fresh session here.
    await db.query('DELETE FROM sessions WHERE user_id=$1', [user.id]);
    await db.query('DELETE FROM password_resets WHERE user_id=$1', [user.id]);
    await audit(db, user.id, 'account.password_changed', '', {});
    const person = (await db.query('SELECT ' + publicColumns + ' FROM users WHERE id=$1', [user.id])).rows[0];
    return signedIn(person, await makeSession(db, user.id), config);
  });
}

async function updateAccount({pool,body,user}) {
  if (!user) reject(401, 'Please sign in.');
  const sets = [];
  const values = [];
  if (body.name !== undefined) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 100 || /[\u0000-\u001f\u007f]/u.test(name)) reject(422, 'Enter a name of up to 100 characters.');
    values.push(name); sets.push('name=$' + values.length);
  }
  if (body.language !== undefined) {
    if (!['fr','en','ar'].includes(body.language)) reject(422, 'Choose French, English or Arabic.');
    values.push(body.language); sets.push('language=$' + values.length);
  }
  if (body.emailNotifications !== undefined) {
    if (typeof body.emailNotifications !== 'boolean') reject(422, 'Choose whether to receive email notifications.');
    values.push(body.emailNotifications); sets.push('email_notifications=$' + values.length);
  }
  if (!sets.length) reject(422, 'Choose a setting to update.');
  values.push(user.id);
  const result = await pool.query('UPDATE users SET ' + sets.join(', ') + ' WHERE id=$' + values.length +
    ' AND deactivated_at IS NULL RETURNING ' + publicColumns, values);
  if (!result.rowCount) reject(401, 'Please sign in.');
  return {status:200, data:{person: result.rows[0]}};
}

export async function handleAuth(context) {
  if (context.method !== 'POST') reject(405, 'Method unavailable.');
  switch (context.path) {
    case '/api/v1/auth/login': return login(context);
    case '/api/v1/auth/activate': return activate(context);
    case '/api/v1/auth/logout': return logout(context);
    case '/api/v1/auth/forgot': return forgotPassword(context);
    case '/api/v1/auth/reset': return resetPassword(context);
    case '/api/v1/auth/password': return changePassword(context);
    case '/api/v1/account': return updateAccount(context);
    case '/api/v1/members': return manageMember(context);
    default: reject(404, 'Endpoint unavailable.');
  }
}
