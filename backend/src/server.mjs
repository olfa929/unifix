import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createPool} from './db.mjs';
import {getSessionUser, handleAuth} from './auth.mjs';
import {handleDomain, dueSql} from './domain.mjs';
import {createMailer, startOutboxWorker} from './mail.mjs';
import {startQualityJobs} from './quality.mjs';

function rejectRequest(status, message) {
  return Object.assign(new Error(message), {status});
}

export function readConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const rawOrigin = env.FRONTEND_ORIGIN || (production ? '' : 'http://localhost:3000');
  const url = new URL(rawOrigin);
  if (!['http:', 'https:'].includes(url.protocol) || rawOrigin.replace(/\/$/,'') !== url.origin || (production && url.protocol !== 'https:')) {
    throw new Error('FRONTEND_ORIGIN must be one exact web origin. Production requires HTTPS.');
  }
  const port = Number(env.PORT || 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT.');
  return { production, frontendOrigin: url.origin, port, host: env.HOST || '127.0.0.1' };
}

async function readJson(req, limit) {
  if ((req.headers['content-type'] || '').split(';')[0].trim().toLowerCase() !== 'application/json') throw rejectRequest(415,'Send a JSON request.');
  if (Number(req.headers['content-length']) > limit) throw rejectRequest(413, 'Request is too large.');
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw rejectRequest(413,'Request is too large.');
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw rejectRequest(400,'Send a valid JSON object.');
  }
}

const disabledMail = {enabled: false, async send() { throw new Error('Email is not configured.'); }};

function bodyLimit(path) {
  // Report creation and repair completion may carry up to three photos.
  if (path === '/api/v1/reports' || /^\/api\/v1\/reports\/[A-Za-z0-9-]{1,80}\/actions$/.test(path)) return 8600000;
  return 16384;
}

export function createApiServer({pool, config, mail = disabledMail, outbox}) {
  let readinessError;
  return http.createServer({maxHeaderSize:16384,headersTimeout:15000,requestTimeout:30000},async (req,res) => {
    const requestId = randomUUID();
    res.setHeader('X-Request-Id',requestId);
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Vary','Origin');
    function send(status,data,headers={}) {
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8',...headers});
      res.end(status===204?undefined:JSON.stringify(data));
    }
    try {
      const origin = req.headers.origin;
      if (origin && origin !== config.frontendOrigin) throw rejectRequest(403,'This origin does not have access.');
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin',config.frontendOrigin);
        res.setHeader('Access-Control-Allow-Credentials','true');
        res.setHeader('Access-Control-Expose-Headers','Content-Disposition, X-Request-Id');
      }
      const {pathname:path, searchParams:query} = new URL(req.url,'http://api.local');
      const method = req.method;
      if (path === '/' && (method === 'GET' || method === 'HEAD')) {
        res.writeHead(302, { Location: new URL('/login', config.frontendOrigin).href });
        return res.end();
      }
      if (path==='/health/live' && method==='GET') return send(200,{status:'ok'});
      if (path==='/health/ready' && method==='GET') {
        try {
          await pool.query('SELECT 1 FROM users, reports, report_events, report_photos, sessions, invites, auth_rate_limits, schema_migrations, rooms, report_followers, password_resets, email_outbox, audit_log, equipment, maintenance_plans, maintenance_records, corrective_actions, corrective_action_events, kpi_targets, kpi_snapshots LIMIT 0');
          readinessError = undefined;
          return send(200,{status:'ready'});
        } catch (error) {
          const code = error.code || error.name;
          if (code !== readinessError) console.error('Database readiness failed:', code);
          readinessError = code;
          return send(503,{status:'unavailable'});
        }
      }
      if (!path.startsWith('/api/v1/')) throw rejectRequest(404,'Endpoint not found.');
      if (method==='OPTIONS') {
        if (origin!==config.frontendOrigin) throw rejectRequest(403,'Origin required.');
        return send(204,null,{'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Accept','Access-Control-Max-Age':'600'});
      }
      if (!['GET','POST'].includes(method)) return send(405,{error:'Method unavailable.',requestId},{Allow:'GET, POST, OPTIONS'});
      if (method==='POST' && origin!==config.frontendOrigin) throw rejectRequest(403,'Submit changes from the UniFix web application.');
      const isAuthRoute = path.startsWith('/api/v1/auth/') || path==='/api/v1/members' || path==='/api/v1/account';
      const publicAction = method==='POST' && ['/api/v1/auth/login','/api/v1/auth/activate','/api/v1/auth/forgot','/api/v1/auth/reset'].includes(path);
      const user = publicAction ? null : await getSessionUser({req,pool,config});
      if (!user && !publicAction && path!=='/api/v1/auth/logout') throw rejectRequest(401,'Sign in to continue.');
      const body = method==='POST' ? await readJson(req, bodyLimit(path)) : undefined;
      const args = {method,path,query,body,user,pool,config,req,mail};
      const result = isAuthRoute ? await handleAuth(args) : await handleDomain(args);
      if (method==='POST') outbox?.kick();
      if (result.raw !== undefined) {
        res.writeHead(result.status || 200, {'Content-Type': result.contentType, 'Content-Disposition': 'attachment; filename="' + result.filename + '"'});
        return res.end(result.raw);
      }
      return send(result.status || 200,result.data,result.headers);
    } catch (error) {
      const safe = Number.isInteger(error.status) && error.status>=400 && (error.status<500 || error.status===503);
      if (!safe) console.error('API error', requestId, error.code || error.name);
      if (!res.headersSent) send(safe?error.status:500,{error:safe?error.message:'UniFix could not complete the request.',requestId});
    }
  });
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const config = readConfig();
  const pool = createPool(process.env.DATABASE_URL);
  const mail = createMailer();
  const outbox = startOutboxWorker({pool, mail, origin: config.frontendOrigin, dueSql});
  if (!mail.enabled) console.log('Email notifications are off. Set MAIL_PROVIDER to enable them.');
  const jobs = startQualityJobs({pool, mail, origin: config.frontendOrigin});
  const server = createApiServer({pool,config,mail,outbox});
  server.listen(config.port,config.host,()=>console.log('UniFix API listening on '+config.host+':'+config.port));
  const shutdown = () => { outbox.stop(); jobs.stop(); server.close(async()=>{await pool.end();process.exit(0);}); setTimeout(()=>process.exit(1),15000).unref(); };
  process.once('SIGTERM',shutdown); process.once('SIGINT',shutdown);
}
