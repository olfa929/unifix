import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configModule, packageRoot, requiredAssets } from './config.mjs';
import { clientRoutes, securityHeaders, validateApiBase } from './routing.mjs';

const output = join(packageRoot, 'dist');
const configFile = join(output, 'runtime-config.js');
let builtConfig;
try {
  builtConfig = await import(pathToFileURL(configFile));
} catch (error) {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  throw new Error('Frontend assets are missing. Run npm run build in frontend first.');
}
const apiBase = validateApiBase(process.env.API_BASE_URL ?? builtConfig.apiBaseUrl);
const assets = new Map();
for (const file of requiredAssets) {
  assets.set('/' + file, await readFile(join(output, file)));
}
assets.set('/runtime-config.js', Buffer.from(configModule(apiBase)));

const contentType = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const headers = securityHeaders(new URL(apiBase).origin);

const server = createServer((req, res) => {
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  let pathname;
  try { pathname = new URL(req.url, 'http://localhost').pathname; }
  catch { res.writeHead(400); return res.end(); }
  const asset = clientRoutes.includes(pathname) ? '/index.html' : pathname;
  const body = assets.get(asset);
  if (!body) { res.writeHead(404); return res.end(); }
  res.writeHead(200, {
    'Content-Type': contentType[extname(asset)],
    'Content-Length': body.length,
    'Cache-Control': ['/index.html', '/runtime-config.js', '/sw.js'].includes(asset) ? 'no-store' : 'no-cache'
  });
  res.end(req.method === 'HEAD' ? undefined : body);
});

const host = process.env.HOST || 'localhost';
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid frontend PORT.');
server.listen(port, host, () => console.log('UniFix frontend listening on ' + host + ' port ' + server.address().port + '.'));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => server.close());
