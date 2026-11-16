import { NextRequest, NextResponse } from 'next/server';

const surface = process.env.VECTOR_WEB_SURFACE;

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (surface === 'admin' && (path === '/' || path.startsWith('/dashboard'))) {
    return NextResponse.redirect(new URL('/admin', request.url));
  }
  if (surface === 'business' && (path === '/' || path.startsWith('/admin'))) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  return NextResponse.next();
}
   
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
};
