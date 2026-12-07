import { clientRoutes, securityHeaders, validateApiBase } from './scripts/routing.mjs';

const upstream = validateApiBase(process.env.API_BASE_URL, true);

export const config = {
  framework: null,
  buildCommand: 'npm run build:vercel',
  outputDirectory: 'dist',
  rewrites: [
    { source: '/api/v1/:path*', destination: upstream + '/:path*' },
    ...clientRoutes.filter(path => path !== '/').map(path => ({ source: path, destination: '/index.html' })),
  ],
  headers: [
    {
      source: '/(.*)',
      headers: Object.entries(securityHeaders("'self'")).map(([key, value]) => ({ key, value })),
    },
    {
      source: '/api/v1/:path*',
      headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
    },
  ],
};
