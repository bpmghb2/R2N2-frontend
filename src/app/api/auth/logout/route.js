import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { backendFetch, ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/backend';

// POST /api/auth/logout → notifica o backend (best-effort) e limpa cookies.
export async function POST() {
  const store = await cookies();
  const token = store.get(ACCESS_COOKIE)?.value;
  if (token) {
    await backendFetch('/auth/logout', { method: 'POST', token }).catch(() => {});
  }
  store.delete(ACCESS_COOKIE);
  store.delete(REFRESH_COOKIE);
  return NextResponse.json({ success: true, message: 'Sessão encerrada' });
}
