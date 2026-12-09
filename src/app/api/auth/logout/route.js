import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { jsonOk } from '@/lib/api-utils';

export async function POST() {
  const res = jsonOk({ authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
