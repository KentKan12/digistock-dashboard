import { ensureAdminUsersTable, query } from '@/lib/db';
import { createSessionToken, hashPassword, SESSION_COOKIE_NAME } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function POST(request) {
  try {
    await ensureAdminUsersTable();

    const body = await request.json();
    const fullName = String(body?.full_name || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const password = String(body?.password || '');
    const confirmPassword = String(body?.confirm_password || '');

    if (!fullName || !email || !password || !confirmPassword) {
      return jsonError('Nama lengkap, email, password, dan konfirmasi password wajib diisi.', 400);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonError('Format email tidak valid.', 400);
    }
    if (password.length < 6) {
      return jsonError('Password minimal terdiri dari 6 karakter.', 400);
    }
    if (password !== confirmPassword) {
      return jsonError('Konfirmasi password tidak cocok.', 400);
    }

    const existing = await query('SELECT admin_id FROM admin_users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return jsonError('Email sudah terdaftar. Silakan login menggunakan akun tersebut.', 409);
    }

    const passwordHash = hashPassword(password);
    const result = await query(
      `INSERT INTO admin_users (full_name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [fullName, email, passwordHash, 'Admin Operasional & Inventaris']
    );

    const adminId = result.insertId;
    const token = createSessionToken({
      admin_id: adminId,
      email,
      name: fullName,
    });

    const res = jsonOk(
      {
        authenticated: true,
        user: {
          admin_id: adminId,
          email,
          name: fullName,
          role: 'Admin Operasional & Inventaris',
        },
      },
      201
    );

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    return handleApiError(err, 'Gagal mendaftarkan akun admin baru.');
  }
}
