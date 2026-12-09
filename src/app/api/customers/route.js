import { query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const tier = String(searchParams.get('tier') || '').trim();
    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(200, Math.max(5, Number.parseInt(searchParams.get('limit') || '20', 10) || 20));
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];
    if (q) {
      const like = `%${q}%`;
      where.push('(c.customer_id LIKE ? OR c.full_name LIKE ? OR c.email LIKE ?)');
      params.push(like, like, like);
    }
    if (tier) {
      where.push('c.membership_tier = ?');
      params.push(tier);
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [countRow] = await query(
      `SELECT COUNT(*) AS total FROM customers c ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const customers = await query(
      `SELECT
         c.customer_id,
         c.full_name,
         c.email,
         c.membership_tier,
         mt.discount_pct,
         (SELECT GROUP_CONCAT(cp.phone_number ORDER BY cp.phone_number SEPARATOR ', ')
          FROM customer_phones cp WHERE cp.customer_id = c.customer_id) AS phones,
         (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.customer_id) AS order_count,
         (SELECT COUNT(*)
          FROM reviews r JOIN orders o2 ON o2.order_id = r.order_id
          WHERE o2.customer_id = c.customer_id) AS review_count
       FROM customers c
       JOIN membership_tiers mt ON mt.tier_name = c.membership_tier
       ${whereSql}
       ORDER BY c.customer_id ASC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // Also attach address rows for selected customers so Orders/Customer forms have address_ids ready
    if (customers.length > 0) {
      const ids = customers.map((c) => c.customer_id);
      const placeholders = ids.map(() => '?').join(', ');
      const addrs = await query(
        `SELECT ca.address_id, ca.customer_id, ca.street_address, ca.city_id, ct.city_name, ct.region
         FROM customer_addresses ca
         JOIN cities ct ON ct.city_id = ca.city_id
         WHERE ca.customer_id IN (${placeholders})
         ORDER BY ca.address_id ASC`,
        ids
      );
      const addrMap = new Map();
      for (const a of addrs) {
        if (!addrMap.has(a.customer_id)) addrMap.set(a.customer_id, []);
        addrMap.get(a.customer_id).push(a);
      }
      for (const c of customers) {
        c.address_list = addrMap.get(c.customer_id) || [];
      }
    }

    return jsonOk({
      items: customers,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil daftar pelanggan.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const customerId = String(body?.customer_id || '').trim();
    const fullName = String(body?.full_name || '').trim();
    const email = String(body?.email || '').trim().toLowerCase();
    const membershipTier = String(body?.membership_tier || '').trim();
    const phones = Array.isArray(body?.phones)
      ? body.phones.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    const addresses = Array.isArray(body?.addresses) ? body.addresses : [];

    if (!customerId || !fullName || !email || !membershipTier) {
      return jsonError('customer_id, full_name, email, dan membership_tier wajib diisi.', 400);
    }

    await withTransaction(async (conn) => {
      await conn.query(
        `INSERT INTO customers (customer_id, full_name, email, membership_tier)
         VALUES (?, ?, ?, ?)`,
        [customerId, fullName, email, membershipTier]
      );

      for (const ph of [...new Set(phones)]) {
        await conn.query('INSERT INTO customer_phones (customer_id, phone_number) VALUES (?, ?)', [
          customerId,
          ph,
        ]);
      }

      for (const addr of addresses) {
        const street = String(addr?.street_address || '').trim();
        const cityId = Number(addr?.city_id);
        if (street && !Number.isNaN(cityId)) {
          await conn.query(
            'INSERT INTO customer_addresses (customer_id, street_address, city_id) VALUES (?, ?, ?)',
            [customerId, street, cityId]
          );
        }
      }
    });

    return jsonOk({ customer_id: customerId, full_name: fullName }, 201);
  } catch (err) {
    return handleApiError(err, 'Gagal menambahkan pelanggan baru.');
  }
}
