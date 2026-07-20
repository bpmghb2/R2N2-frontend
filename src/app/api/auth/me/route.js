import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { backendFetch, ACCESS_COOKIE } from '@/lib/backend';

// GET /api/auth/me → revalida a sessão no backend usando o cookie.
export async function GET() {
  const store = await cookies();
  const token = store.get(ACCESS_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ success: false, message: 'Não autenticado' }, { status: 401 });
  }
  const { status, data } = await backendFetch('/auth/me', { token });
  return NextResponse.json(data || { success: false }, { status });
}
