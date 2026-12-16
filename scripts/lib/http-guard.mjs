// Loopback guard for the demo server. The published page is HTTPS, so Chrome's
// private-network preflight must be answered or the browser never calls 127.0.0.1.

export const PUBLISHED_ORIGIN = 'https://ancla-mu.vercel.app';

export function allowedOrigins(extra = process.env.ANCLA_UI_ORIGIN) {
  const list = [PUBLISHED_ORIGIN];
  for (const part of String(extra ?? '').split(',')) {
    const origin = part.trim();
    if (origin && !list.includes(origin)) list.push(origin);
  }
  return list;
}

export function originAllowed(origin, extra) {
  if (!origin) return true;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return allowedOrigins(extra).includes(origin);
}

export function hostAllowed(host) {
  return /^(127\.0\.0\.1|localhost):\d+$/.test(host ?? '');
}

export function corsHeaders(origin, { privateNetwork = false } = {}) {
  const headers = {
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    vary: 'Origin, Access-Control-Request-Private-Network',
  };
  if (origin) headers['access-control-allow-origin'] = origin;
  if (privateNetwork) headers['access-control-allow-private-network'] = 'true';
  return headers;
}
