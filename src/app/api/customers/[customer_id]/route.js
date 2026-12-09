import { ensureReviewFollowupColumns, query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(_request, context) {
  try {
    await ensureReviewFollowupColumns();

    const { customer_id: rawId } = await context.params;
    const customerId = decodeURIComponent(rawId);

    const custRows = await query(
      `SELECT c.customer_id, c.full_name, c.email, c.membership_tier, mt.discount_pct
       FROM customers c
       JOIN membership_tiers mt ON mt.tier_name = c.membership_tier
       WHERE c.customer_id = ?`,
      [customerId]
    );

    if (custRows.length === 0) {
      return jsonError(`Pelanggan ${customerId} tidak ditemukan.`, 404);
    }

    const customer = custRows[0];
    const discountPct = Number(customer.discount_pct || 0);

    const [phones, addresses, rawOrders, reviews] = await Promise.all([
      query('SELECT phone_number FROM customer_phones WHERE customer_id = ? ORDER BY phone_number', [
        customerId,
      ]),
      query(
        `SELECT ca.address_id, ca.street_address, ca.city_id, ct.city_name, ct.region
         FROM customer_addresses ca
         JOIN cities ct ON ct.city_id = ca.city_id
         WHERE ca.customer_id = ?
         ORDER BY ca.address_id ASC`,
        [customerId]
      ),
      query(
        `SELECT o.order_id, o.order_date, o.payment_method, ca.street_address, ct.city_name,
                SUM(oi.quantity * oi.unit_price) AS gross_total,
                COUNT(oi.sku_id) AS item_count
         FROM orders o
         JOIN customer_addresses ca ON ca.address_id = o.shipping_address_id
         JOIN cities ct ON ct.city_id = ca.city_id
         LEFT JOIN order_items oi ON oi.order_id = o.order_id
         WHERE o.customer_id = ?
         GROUP BY o.order_id, o.order_date, o.payment_method, ca.street_address, ct.city_name
         ORDER BY o.order_date DESC`,
        [customerId]
      ),
      query(
        `SELECT r.review_id, r.order_id, r.sku_id, r.rating_score, r.review_date,
                r.followup_status, r.admin_note,
                pv.variant_name, p.title AS product_title,
                GROUP_CONCAT(rt.review_tag ORDER BY rt.review_tag SEPARATOR ' | ') AS tags
         FROM reviews r
         JOIN orders o ON o.order_id = r.order_id
         JOIN product_variants pv ON pv.sku_id = r.sku_id
         JOIN products p ON p.product_id = pv.product_id
         LEFT JOIN review_tags rt ON rt.review_id = r.review_id
         WHERE o.customer_id = ?
         GROUP BY r.review_id, r.order_id, r.sku_id, r.rating_score, r.review_date,
                  r.followup_status, r.admin_note, pv.variant_name, p.title
         ORDER BY r.review_date DESC`,
        [customerId]
      ),
    ]);

    const orders = rawOrders.map((o) => {
      const gross = Number(o.gross_total || 0);
      const disc = Math.round((gross * discountPct) / 100);
      return {
        ...o,
        gross_total: gross,
        discount_amount: disc,
        net_total: gross - disc,
      };
    });

    return jsonOk({
      customer,
      phones: phones.map((p) => p.phone_number),
      addresses,
      orders,
      reviews,
    });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil detail pelanggan.');
  }
}

export async function PUT(request, context) {
  try {
    const { customer_id: rawId } = await context.params;
    const customerId = decodeURIComponent(rawId);
    const body = await request.json();

    const fullName = String(body?.full_name || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const membershipTier = String(body?.membership_tier || '').trim();
    const phones = Array.isArray(body?.phones)
      ? [...new Set(body.phones.map((p) => String(p || '').trim()).filter(Boolean))]
      : null;
    const addresses = Array.isArray(body?.addresses) ? body.addresses : null;

    if (!fullName || !email || !membershipTier) {
      return jsonError('full_name, email, dan membership_tier wajib diisi.', 400);
    }

    await withTransaction(async (conn) => {
      const [exists] = await conn.query(
        'SELECT customer_id FROM customers WHERE customer_id = ?',
        [customerId]
      );
      if (exists.length === 0) {
        throw Object.assign(new Error(`Pelanggan ${customerId} tidak ditemukan.`), { statusCode: 404 });
      }

      await conn.query(
        'UPDATE customers SET full_name = ?, email = ?, membership_tier = ? WHERE customer_id = ?',
        [fullName, email, membershipTier, customerId]
      );

      if (phones !== null) {
        await conn.query('DELETE FROM customer_phones WHERE customer_id = ?', [customerId]);
        for (const ph of phones) {
          await conn.query(
            'INSERT INTO customer_phones (customer_id, phone_number) VALUES (?, ?)',
            [customerId, ph]
          );
        }
      }

      if (addresses !== null) {
        const [existingAddrs] = await conn.query(
          'SELECT address_id FROM customer_addresses WHERE customer_id = ?',
          [customerId]
        );
        const keepIds = new Set();
        for (const addr of addresses) {
          const street = String(addr?.street_address || '').trim();
          const cityId = Number(addr?.city_id);
          if (!street || Number.isNaN(cityId)) continue;
          if (addr?.address_id) {
            const aid = Number(addr.address_id);
            keepIds.add(aid);
            await conn.query(
              'UPDATE customer_addresses SET street_address = ?, city_id = ? WHERE address_id = ? AND customer_id = ?',
              [street, cityId, aid, customerId]
            );
          } else {
            const [ins] = await conn.query(
              'INSERT INTO customer_addresses (customer_id, street_address, city_id) VALUES (?, ?, ?)',
              [customerId, street, cityId]
            );
            keepIds.add(ins.insertId);
          }
        }
        for (const row of existingAddrs) {
          if (!keepIds.has(row.address_id)) {
            const [ordRef] = await conn.query(
              'SELECT COUNT(*) AS cnt FROM orders WHERE shipping_address_id = ?',
              [row.address_id]
            );
            if (Number(ordRef[0].cnt) === 0) {
              await conn.query('DELETE FROM customer_addresses WHERE address_id = ?', [row.address_id]);
            }
          }
        }
      }
    });

    return jsonOk({ customer_id: customerId, full_name: fullName });
  } catch (err) {
    return handleApiError(err, 'Gagal memperbarui data pelanggan.');
  }
}

export async function DELETE(_request, context) {
  try {
    const { customer_id: rawId } = await context.params;
    const customerId = decodeURIComponent(rawId);

    await withTransaction(async (conn) => {
      const [exists] = await conn.query(
        'SELECT customer_id FROM customers WHERE customer_id = ?',
        [customerId]
      );
      if (exists.length === 0) {
        throw Object.assign(new Error(`Pelanggan ${customerId} tidak ditemukan.`), { statusCode: 404 });
      }

      const [ordRefs] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM orders WHERE customer_id = ?',
        [customerId]
      );
      if (Number(ordRefs[0].cnt) > 0) {
        throw Object.assign(
          new Error(
            `Penghapusan ditolak oleh Foreign Key Constraint (fk_orders_customer): pelanggan ${customerId} sudah memiliki ${ordRefs[0].cnt} riwayat transaksi di tabel orders demi menjaga integritas riwayat pesanan.`
          ),
          { statusCode: 409 }
        );
      }

      await conn.query('DELETE FROM customer_phones WHERE customer_id = ?', [customerId]);
      await conn.query('DELETE FROM customer_addresses WHERE customer_id = ?', [customerId]);
      await conn.query('DELETE FROM customers WHERE customer_id = ?', [customerId]);
    });

    return jsonOk({ deleted: customerId });
  } catch (err) {
    return handleApiError(err, 'Gagal menghapus akun pelanggan.');
  }
}
