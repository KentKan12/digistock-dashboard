import { ensureReviewFollowupColumns, query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    await ensureReviewFollowupColumns();

    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const ratingParam = String(searchParams.get('rating') || '').trim();
    const lowRating =
      searchParams.get('lowRating') === '1' || searchParams.get('lowRating') === 'true';
    const followupStatus = String(searchParams.get('followup_status') || '').trim();
    const tag = String(searchParams.get('tag') || '').trim();
    const includeCandidates = searchParams.get('candidates') === '1';
    const candidateQ = String(searchParams.get('candidateQ') || '').trim();
    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(5, Number.parseInt(searchParams.get('limit') || '20', 10) || 20));
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];
    if (q) {
      const like = `%${q}%`;
      where.push(
        '(r.review_id LIKE ? OR r.order_id LIKE ? OR r.sku_id LIKE ? OR c.full_name LIKE ? OR p.title LIKE ?)'
      );
      params.push(like, like, like, like, like);
    }
    if (ratingParam && /^[1-5]$/.test(ratingParam)) {
      where.push('r.rating_score = ?');
      params.push(Number(ratingParam));
    } else if (lowRating) {
      where.push('r.rating_score <= 3');
    }
    if (followupStatus) {
      where.push('r.followup_status = ?');
      params.push(followupStatus);
    }
    if (tag) {
      where.push(
        'EXISTS (SELECT 1 FROM review_tags rt2 WHERE rt2.review_id = r.review_id AND rt2.review_tag = ?)'
      );
      params.push(tag);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [countRow] = await query(
      `SELECT COUNT(*) AS total
       FROM reviews r
       JOIN orders o ON o.order_id = r.order_id
       JOIN customers c ON c.customer_id = o.customer_id
       JOIN product_variants pv ON pv.sku_id = r.sku_id
       JOIN products p ON p.product_id = pv.product_id
       ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const items = await query(
      `SELECT
         r.review_id,
         r.order_id,
         r.sku_id,
         r.rating_score,
         r.review_date,
         r.followup_status,
         r.admin_note,
         c.customer_id,
         c.full_name AS customer_name,
         pv.variant_name,
         p.title AS product_title,
         GROUP_CONCAT(rt.review_tag ORDER BY rt.review_tag SEPARATOR ' | ') AS tags
       FROM reviews r
       JOIN orders o ON o.order_id = r.order_id
       JOIN customers c ON c.customer_id = o.customer_id
       JOIN product_variants pv ON pv.sku_id = r.sku_id
       JOIN products p ON p.product_id = pv.product_id
       LEFT JOIN review_tags rt ON rt.review_id = r.review_id
       ${whereSql}
       GROUP BY
         r.review_id, r.order_id, r.sku_id, r.rating_score, r.review_date,
         r.followup_status, r.admin_note, c.customer_id, c.full_name,
         pv.variant_name, p.title
       ORDER BY r.review_date DESC, r.review_id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    const allTags = await query(
      'SELECT DISTINCT review_tag FROM review_tags ORDER BY review_tag ASC'
    );

    let candidates = [];
    if (includeCandidates) {
      const candWhere = [];
      const candParams = [];
      if (candidateQ) {
        const like = `%${candidateQ}%`;
        candWhere.push(
          '(oi.order_id LIKE ? OR oi.sku_id LIKE ? OR c.full_name LIKE ? OR p.title LIKE ?)'
        );
        candParams.push(like, like, like, like);
      }
      const candWhereSql = candWhere.length ? `WHERE ${candWhere.join(' AND ')}` : '';
      candidates = await query(
        `SELECT
           oi.order_id,
           oi.sku_id,
           o.order_date,
           c.customer_id,
           c.full_name AS customer_name,
           pv.variant_name,
           p.title AS product_title
         FROM order_items oi
         JOIN orders o ON o.order_id = oi.order_id
         JOIN customers c ON c.customer_id = o.customer_id
         JOIN product_variants pv ON pv.sku_id = oi.sku_id
         JOIN products p ON p.product_id = pv.product_id
         ${candWhereSql}
         ORDER BY o.order_date DESC, oi.order_id DESC
         LIMIT 100`,
        candParams
      );
    }

    return jsonOk({
      items,
      tags: allTags.map((t) => t.review_tag),
      candidates,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil daftar ulasan.');
  }
}

export async function POST(request) {
  try {
    await ensureReviewFollowupColumns();

    const body = await request.json();
    const orderId = String(body?.order_id || '').trim();
    const skuId = String(body?.sku_id || '').trim();
    const ratingScore = Number(body?.rating_score);
    const tags = Array.isArray(body?.tags)
      ? [...new Set(body.tags.map((t) => String(t || '').trim()).filter(Boolean))]
      : [];
    const adminNote = body?.admin_note ? String(body.admin_note).trim() : null;
    const followupStatus =
      String(body?.followup_status || 'Belum Ditindaklanjuti').trim() || 'Belum Ditindaklanjuti';

    if (!orderId || !skuId || Number.isNaN(ratingScore) || ratingScore < 1 || ratingScore > 5) {
      return jsonError('order_id, sku_id, dan rating_score (1-5) wajib diisi.', 400);
    }

    const result = await withTransaction(async (conn) => {
      const [validItem] = await conn.query(
        'SELECT order_id, sku_id FROM order_items WHERE order_id = ? AND sku_id = ?',
        [orderId, skuId]
      );
      if (validItem.length === 0) {
        throw Object.assign(
          new Error(
            `Kombinasi (order_id: ${orderId}, sku_id: ${skuId}) tidak ditemukan di order_items (fk_reviews_order_item).`
          ),
          { statusCode: 400 }
        );
      }

      let reviewId = String(body?.review_id || '').trim();
      if (!reviewId) {
        const [maxRows] = await conn.query(
          `SELECT review_id FROM reviews WHERE review_id LIKE 'REV-%' ORDER BY review_id DESC LIMIT 1`
        );
        let nextNum = 301;
        if (maxRows.length > 0) {
          const parsed = Number.parseInt(maxRows[0].review_id.replace('REV-', ''), 10);
          if (!Number.isNaN(parsed)) nextNum = parsed + 1;
        }
        reviewId = `REV-${String(nextNum).padStart(5, '0')}`;
      }

      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const reviewDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
        now.getDate()
      )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      await conn.query(
        `INSERT INTO reviews (review_id, order_id, sku_id, rating_score, review_date, followup_status, admin_note)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [reviewId, orderId, skuId, Math.round(ratingScore), reviewDate, followupStatus, adminNote]
      );

      for (const tag of tags) {
        await conn.query('INSERT INTO review_tags (review_id, review_tag) VALUES (?, ?)', [
          reviewId,
          tag,
        ]);
      }

      return {
        review_id: reviewId,
        order_id: orderId,
        sku_id: skuId,
        rating_score: Math.round(ratingScore),
      };
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err, 'Gagal menambahkan ulasan baru.');
  }
}
