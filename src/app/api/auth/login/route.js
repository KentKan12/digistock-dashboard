import { ensureAdminUsersTable, query } from '@/lib/db';
import { createSessionToken, SESSION_COOKIE_NAME, verifyPassword } from '@/lib/auth';
import { jsonError, jsonOk } from '@/lib/api-utils';

export async function POST(request) {
  try {
    await ensureAdminUsersTable();

    const body = await request.json();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');

    if (!email || !password) {
      return jsonError('Email dan password wajib diisi.', 400);
    }

    const rows = await query(
      'SELECT admin_id, full_name, email, password_hash, role FROM admin_users WHERE email = ?',
      [email]
    );

    if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
      return jsonError('Email atau password tidak valid.', 401);
    }

    const admin = rows[0];
    const token = createSessionToken({
      admin_id: admin.admin_id,
      email: admin.email,
      name: admin.full_name,
    });

    const res = jsonOk({
      authenticated: true,
      user: {
        admin_id: admin.admin_id,
        email: admin.email,
        name: admin.full_name,
        role: 'Admin Operasional & Inventaris',
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    console.error('[Auth Login Error]', err);
    return jsonError('Gagal memproses login.', 500);
  }
}
