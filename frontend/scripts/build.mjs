import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { configModule, defaultApiBase, packageRoot, requiredAssets } from './config.mjs';
import { validateApiBase } from './routing.mjs';

const vercelBuild = process.argv.includes('--vercel');
let apiBase = '/api/v1';
if (vercelBuild) {
  validateApiBase(process.env.API_BASE_URL, true);
} else if (!process.argv.includes('--same-origin')) {
  apiBase = validateApiBase(process.env.API_BASE_URL ?? defaultApiBase);
}
const assets = new Map();
for (const file of requiredAssets) {
  assets.set(file, await readFile(join(packageRoot, file)));
}
assets.set('runtime-config.js', configModule(apiBase));
// Version the service worker cache by the content of this build.
const version = createHash('sha256');
for (const [file, content] of [...assets].sort(([a], [b]) => a.localeCompare(b))) version.update(file).update(content);
assets.set('sw.js', assets.get('sw.js').toString().replace('__BUILD_VERSION__', version.digest('hex').slice(0, 12)));

const output = join(packageRoot, 'dist');
await rm(output, { recursive: true, force: true });
await mkdir(output);
await Promise.all([...assets].map(([file, content]) => writeFile(join(output, file), content)));
console.log('Built ' + assets.size + ' public assets in frontend/dist.');
