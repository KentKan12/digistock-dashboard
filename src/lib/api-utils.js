import { NextResponse } from 'next/server';

export function jsonOk(data, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(message, status = 400, details = null) {
  return NextResponse.json(
    { ok: false, error: message, ...(details ? { details } : {}) },
    { status }
  );
}

export function handleApiError(err, fallbackMessage = 'Internal server error') {
  console.error('[API Error]', err);
  if (err?.code === 'ER_ROW_IS_REFERENCED_2' || err?.errno === 1451) {
    return jsonError(
      'Data tidak dapat dihapus karena masih terikat referensi Foreign Key pada tabel lain.',
      409,
      err.sqlMessage
    );
  }
  if (err?.code === 'ER_NO_REFERENCED_ROW_2' || err?.errno === 1452) {
    return jsonError(
      'Referensi Foreign Key tidak valid atau data induk tidak ditemukan.',
      400,
      err.sqlMessage
    );
  }
  if (err?.code === 'ER_DUP_ENTRY' || err?.errno === 1062) {
    return jsonError(
      'Data duplikat terdeteksi (ID atau nilai unik sudah terdaftar).',
      409,
      err.sqlMessage
    );
  }
  return jsonError(err?.message || fallbackMessage, err?.statusCode || 500);
}
