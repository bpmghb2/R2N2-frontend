import { NextResponse } from 'next/server';

const ACCESS_COOKIE = 'r2dn_access';

// Rotas públicas (sem sessão).
const PUBLIC_PATHS = ['/auth/login'];

// Proteção global de rotas: sem cookie de acesso → redireciona ao login.
// A verificação de segurança real é sempre no backend; isto é apenas UX.
export function middleware(request) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(ACCESS_COOKIE)?.value;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  if (!token && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/auth/login';
    url.searchParams.set('redirect', pathname);
    return NextResponse.redirect(url);
  }

  if (token && pathname === '/auth/login') {
    const url = request.nextUrl.clone();
    url.pathname = '/dashboard';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // Aplica a todas as rotas, exceto assets estáticos e as API routes do próprio Next.
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|logo|icon|manifest|sw).*)'],
};
