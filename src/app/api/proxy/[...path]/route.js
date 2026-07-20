import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { BACKEND_URL, ACCESS_COOKIE } from '@/lib/backend';

// Proxy BFF: repassa qualquer chamada /api/proxy/<path> para o backend,
// injetando o JWT do cookie httpOnly. O backend nunca é exposto ao browser.
async function handle(request, ctx) {
  const params = await ctx.params;
  const segments = params.path || [];
  const path = segments.join('/');

  const store = await cookies();
  const token = store.get(ACCESS_COOKIE)?.value;

  const search = request.nextUrl.search || '';
  const url = `${BACKEND_URL}/api/${path}${search}`;

  const headers = { Accept: 'application/json' };
  const contentType = request.headers.get('content-type');
  if (contentType) headers['Content-Type'] = contentType;
  if (token) headers.Authorization = `Bearer ${token}`;

  const method = request.method;
  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    body = await request.text();
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body || undefined,
    cache: 'no-store',
  });

  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') || 'application/json' },
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
