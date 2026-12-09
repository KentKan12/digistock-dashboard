import { ensureReviewFollowupColumns, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

const ALLOWED_STATUSES = ['Belum Ditindaklanjuti', 'Sedang Diproses', 'Selesai'];

export async function PUT(request, context) {
  try {
    await ensureReviewFollowupColumns();

    const { review_id: rawId } = await context.params;
    const reviewId = decodeURIComponent(rawId);
    const body = await request.json();

    const followupStatus =
      body?.followup_status !== undefined ? String(body.followup_status).trim() : undefined;
    const adminNote =
      body?.admin_note !== undefined
        ? body.admin_note
          ? String(body.admin_note).trim()
          : null
        : undefined;

    if (followupStatus !== undefined && !ALLOWED_STATUSES.includes(followupStatus)) {
      return jsonError(
        `Status penanganan harus salah satu dari: ${ALLOWED_STATUSES.join(', ')}.`,
        400
      );
    }

    await withTransaction(async (conn) => {
      const [exists] = await conn.query('SELECT review_id FROM reviews WHERE review_id = ?', [
        reviewId,
      ]);
      if (exists.length === 0) {
        throw Object.assign(new Error(`Review ${reviewId} tidak ditemukan.`), { statusCode: 404 });
      }

      const updates = [];
      const params = [];
      if (followupStatus !== undefined && followupStatus) {
        updates.push('followup_status = ?');
        params.push(followupStatus);
      }
      if (adminNote !== undefined) {
        updates.push('admin_note = ?');
        params.push(adminNote);
      }
      if (updates.length > 0) {
        await conn.query(`UPDATE reviews SET ${updates.join(', ')} WHERE review_id = ?`, [
          ...params,
          reviewId,
        ]);
      }
    });

    return jsonOk({ review_id: reviewId, followup_status: followupStatus });
  } catch (err) {
    return handleApiError(err, 'Gagal memperbarui tindak lanjut ulasan.');
  }
}
