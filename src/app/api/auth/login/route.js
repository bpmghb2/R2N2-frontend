import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { backendFetch, ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions } from '@/lib/backend';

// POST /api/auth/login → autentica no backend e grava tokens em cookies httpOnly.
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const { status, data } = await backendFetch('/auth/login', { method: 'POST', body });

  if (status !== 200 || !data?.success) {
    return NextResponse.json(data || { success: false, message: 'Falha no login' }, { status });
  }

  const { accessToken, refreshToken, usuario } = data.data;
  const store = await cookies();
  // access ~ 2 dias (alinhado ao JWT_EXPIRACAO); refresh ~ 7 dias.
  store.set(ACCESS_COOKIE, accessToken, cookieOptions(60 * 60 * 24 * 2));
  store.set(REFRESH_COOKIE, refreshToken, cookieOptions(60 * 60 * 24 * 7));

  return NextResponse.json({ success: true, data: { usuario }, message: data.message });
}
