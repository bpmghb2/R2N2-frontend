// =============================================================
// Helpers do lado servidor (BFF) para falar com o backend R2DN.
// Nunca importar no cliente — usa apenas em route handlers.
// =============================================================

export const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3002';

export const ACCESS_COOKIE = 'r2dn_access';
export const REFRESH_COOKIE = 'r2dn_refresh';

// Opções padrão dos cookies httpOnly de sessão.
export function cookieOptions(maxAgeSeconds) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    ...(maxAgeSeconds ? { maxAge: maxAgeSeconds } : {}),
  };
}

// Faz uma chamada ao backend e devolve { status, data }.
export async function backendFetch(path, { method = 'GET', token, body, headers = {} } = {}) {
  const url = `${BACKEND_URL}/api${path.startsWith('/') ? path : `/${path}`}`;
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    cache: 'no-store',
  };
  if (body !== undefined && body !== null) {
    opts.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}
