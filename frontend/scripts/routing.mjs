import { isIP } from 'node:net';

export const clientRoutes = ['/', '/login', '/activate', '/reset', '/admin', '/professor', '/student', '/technician'];

export function securityHeaders(connectSource) {
  return {
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
      + "font-src 'self'; connect-src " + connectSource + "; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
  };
}

export function validateApiBase(value, production = process.env.NODE_ENV === 'production') {
  const invalid = 'Set API_BASE_URL to the public API URL ending in /api/v1. Use HTTPS in production or loopback HTTP for development.';
  let url;
  try { url = new URL(value); } catch { throw new Error(invalid); }
  const loopback = ['localhost', '[::1]'].includes(url.hostname)
    || (isIP(url.hostname) === 4 && url.hostname.startsWith('127.'));
  const developmentHttp = !production && url.protocol === 'http:' && loopback;
  if ((!developmentHttp && url.protocol !== 'https:') || url.username || url.password
      || /[?#]/.test(value) || !/^\/api\/v1\/?$/.test(url.pathname)) {
    throw new Error(invalid);
  }
  return url.origin + '/api/v1';
}

