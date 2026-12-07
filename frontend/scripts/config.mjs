import { fileURLToPath } from 'node:url';

export const packageRoot = fileURLToPath(new URL('../', import.meta.url));
export const requiredAssets = ['index.html', 'app.js', 'api.js', 'style.css', 'dialogs.js', 'dialogs.css', 'symbol.png', 'auth.js', 'auth.css',
  'i18n.js', 'i18n-quality.js', 'ui.js', 'analytics.js', 'quality-ui.js', 'home.js', 'i18n-home.js', 'sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
export const defaultApiBase = 'http://localhost:4000/api/v1';

export function configModule(value) {
  return 'export const apiBaseUrl = ' + JSON.stringify(value) + ';\n';
}
