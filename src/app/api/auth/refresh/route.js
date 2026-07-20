import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { backendFetch, ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions } from '@/lib/backend';

// POST /api/auth/refresh → renova o access token a partir do refresh cookie.
export async function POST() {
  const store = await cookies();
  const refreshToken = store.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) {
    return NextResponse.json({ success: false, message: 'Sem refresh token' }, { status: 401 });
  }

  const { status, data } = await backendFetch('/auth/refresh', {
    method: 'POST',
    body: { refreshToken },
    headers: { 'x-refresh-token': refreshToken },
  });

  if (status !== 200 || !data?.success) {
    store.delete(ACCESS_COOKIE);
    store.delete(REFRESH_COOKIE);
    return NextResponse.json(data || { success: false }, { status });
  }

  const novoAccess = data.data?.accessToken;
  const novoRefresh = data.data?.refreshToken;
  if (novoAccess) store.set(ACCESS_COOKIE, novoAccess, cookieOptions(60 * 60 * 24 * 2));
  if (novoRefresh) store.set(REFRESH_COOKIE, novoRefresh, cookieOptions(60 * 60 * 24 * 7));

  return NextResponse.json({ success: true });
}
