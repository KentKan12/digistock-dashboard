import { query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const paymentMethod = String(searchParams.get('payment_method') || '').trim();
    const customerId = String(searchParams.get('customer_id') || '').trim();
    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(50, Math.max(5, Number.parseInt(searchParams.get('limit') || '15', 10) || 15));
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];
    if (q) {
      const like = `%${q}%`;
      where.push('(o.order_id LIKE ? OR c.full_name LIKE ? OR c.customer_id LIKE ? OR ct.city_name LIKE ?)');
      params.push(like, like, like, like);
    }
    if (paymentMethod) {
      where.push('o.payment_method = ?');
      params.push(paymentMethod);
    }
    if (customerId) {
      where.push('o.customer_id = ?');
      params.push(customerId);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [countRow] = await query(
      `SELECT COUNT(*) AS total
       FROM orders o
       JOIN customers c ON c.customer_id = o.customer_id
       JOIN customer_addresses ca ON ca.address_id = o.shipping_address_id
       JOIN cities ct ON ct.city_id = ca.city_id
       ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const orders = await query(
      `SELECT
         o.order_id,
         o.customer_id,
         o.shipping_address_id,
         o.order_date,
         o.payment_method,
         c.full_name,
         c.email,
         c.membership_tier,
         mt.discount_pct,
         ca.street_address,
         ct.city_name,
         ct.region
       FROM orders o
       JOIN customers c ON c.customer_id = o.customer_id
       JOIN membership_tiers mt ON mt.tier_name = c.membership_tier
       JOIN customer_addresses ca ON ca.address_id = o.shipping_address_id
       JOIN cities ct ON ct.city_id = ca.city_id
       ${whereSql}
       ORDER BY o.order_date DESC, o.order_id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    if (orders.length === 0) {
      return jsonOk({
        items: [],
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      });
    }

    const orderIds = orders.map((o) => o.order_id);
    const placeholders = orderIds.map(() => '?').join(', ');
    const itemRows = await query(
      `SELECT
         oi.order_id,
         oi.sku_id,
         oi.quantity,
         oi.unit_price,
         pv.variant_name,
         p.title AS product_title
       FROM order_items oi
       JOIN product_variants pv ON pv.sku_id = oi.sku_id
       JOIN products p ON p.product_id = pv.product_id
       WHERE oi.order_id IN (${placeholders})
       ORDER BY oi.sku_id ASC`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const row of itemRows) {
      if (!itemsByOrder.has(row.order_id)) itemsByOrder.set(row.order_id, []);
      itemsByOrder.get(row.order_id).push(row);
    }

    const enriched = orders.map((o) => {
      const items = itemsByOrder.get(o.order_id) || [];
      const grossTotal = items.reduce(
        (sum, it) => sum + Number(it.unit_price) * Number(it.quantity),
        0
      );
      const discountPct = Number(o.discount_pct || 0);
      const discountAmount = Math.round((grossTotal * discountPct) / 100);
      const netTotal = grossTotal - discountAmount;
      return {
        ...o,
        items,
        gross_total: grossTotal,
        discount_amount: discountAmount,
        net_total: netTotal,
      };
    });

    return jsonOk({
      items: enriched,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil daftar pesanan.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const customerId = String(body?.customer_id || '').trim();
    const shippingAddressId = Number(body?.shipping_address_id);
    const paymentMethod = String(body?.payment_method || '').trim();
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    if (!customerId || Number.isNaN(shippingAddressId) || !paymentMethod || rawItems.length === 0) {
      return jsonError(
        'customer_id, shipping_address_id, payment_method, dan minimal 1 item SKU wajib diisi.',
        400
      );
    }

    // Merge duplicate SKU lines if any
    const itemMap = new Map();
    for (const it of rawItems) {
      const skuId = String(it?.sku_id || '').trim();
      const qty = Number(it?.quantity);
      if (!skuId || Number.isNaN(qty) || qty < 1) {
        return jsonError('Setiap item harus memiliki sku_id valid dan quantity >= 1.', 400);
      }
      itemMap.set(skuId, (itemMap.get(skuId) || 0) + Math.round(qty));
    }

    const result = await withTransaction(async (conn) => {
      const [custRows] = await conn.query(
        `SELECT c.customer_id, c.full_name, c.membership_tier, mt.discount_pct
         FROM customers c
         JOIN membership_tiers mt ON mt.tier_name = c.membership_tier
         WHERE c.customer_id = ?`,
        [customerId]
      );
      if (custRows.length === 0) {
        throw Object.assign(new Error(`Pelanggan ${customerId} tidak ditemukan.`), { statusCode: 404 });
      }
      const customer = custRows[0];

      const [addrRows] = await conn.query(
        'SELECT address_id FROM customer_addresses WHERE address_id = ? AND customer_id = ?',
        [shippingAddressId, customerId]
      );
      if (addrRows.length === 0) {
        throw Object.assign(
          new Error('Alamat pengiriman tidak sesuai dengan pelanggan yang dipilih.'),
          { statusCode: 400 }
        );
      }

      let orderId = String(body?.order_id || '').trim();
      if (!orderId) {
        const [maxRows] = await conn.query(
          `SELECT order_id FROM orders WHERE order_id LIKE 'ORD-%' ORDER BY order_id DESC LIMIT 1`
        );
        let nextNum = 401;
        if (maxRows.length > 0) {
          const parsed = Number.parseInt(maxRows[0].order_id.replace('ORD-', ''), 10);
          if (!Number.isNaN(parsed)) nextNum = parsed + 1;
        }
        orderId = `ORD-${String(nextNum).padStart(5, '0')}`;
      }

      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const orderDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
        now.getDate()
      )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      await conn.query(
        `INSERT INTO orders (order_id, customer_id, shipping_address_id, order_date, payment_method)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, customerId, shippingAddressId, orderDate, paymentMethod]
      );

      let grossTotal = 0;
      const insertedItems = [];

      for (const [skuId, qty] of itemMap.entries()) {
        const [skuRows] = await conn.query(
          `SELECT sku_id, variant_name, variant_price, variant_stock
           FROM product_variants
           WHERE sku_id = ?
           FOR UPDATE`,
          [skuId]
        );
        if (skuRows.length === 0) {
          throw Object.assign(new Error(`SKU ${skuId} tidak ditemukan.`), { statusCode: 404 });
        }
        const sku = skuRows[0];
        if (Number(sku.variant_stock) < qty) {
          throw Object.assign(
            new Error(
              `Stok tidak mencukupi untuk SKU ${skuId} (${sku.variant_name}). Tersedia: ${sku.variant_stock}, diminta: ${qty}.`
            ),
            { statusCode: 400 }
          );
        }

        const unitPrice = Number(sku.variant_price);
        await conn.query(
          `INSERT INTO order_items (order_id, sku_id, quantity, unit_price) VALUES (?, ?, ?, ?)`,
          [orderId, skuId, qty, unitPrice]
        );
        await conn.query(
          `UPDATE product_variants SET variant_stock = variant_stock - ? WHERE sku_id = ?`,
          [qty, skuId]
        );

        // Keep per-warehouse supplier_skus.warehouse_stock synced when SKU is warehouse-tracked
        const [whRows] = await conn.query(
          `SELECT supplier_id, warehouse_code, warehouse_stock
           FROM supplier_skus
           WHERE sku_id = ? AND warehouse_stock > 0
           ORDER BY warehouse_stock DESC, lead_time_days ASC
           FOR UPDATE`,
          [skuId]
        );
        let remainingToDeduct = qty;
        for (const w of whRows) {
          if (remainingToDeduct <= 0) break;
          const avail = Number(w.warehouse_stock);
          const take = Math.min(avail, remainingToDeduct);
          await conn.query(
            `UPDATE supplier_skus
             SET warehouse_stock = warehouse_stock - ?
             WHERE supplier_id = ? AND warehouse_code = ? AND sku_id = ?`,
            [take, w.supplier_id, w.warehouse_code, skuId]
          );
          remainingToDeduct -= take;
        }

        grossTotal += unitPrice * qty;
        insertedItems.push({ sku_id: skuId, quantity: qty, unit_price: unitPrice });
      }

      const discountPct = Number(customer.discount_pct || 0);
      const discountAmount = Math.round((grossTotal * discountPct) / 100);
      const netTotal = grossTotal - discountAmount;

      return {
        order_id: orderId,
        customer_id: customerId,
        membership_tier: customer.membership_tier,
        discount_pct: discountPct,
        gross_total: grossTotal,
        discount_amount: discountAmount,
        net_total: netTotal,
        items: insertedItems,
      };
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err, 'Gagal membuat pesanan baru.');
  }
}
