import { query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const lowStock = searchParams.get('lowStock') === '1' || searchParams.get('lowStock') === 'true';
    const inStockFirst =
      searchParams.get('inStockFirst') === '1' || searchParams.get('inStockFirst') === 'true';
    const categoryId = searchParams.get('category_id');
    const shopId = searchParams.get('shop_id');
    const page = Math.max(1, Number.parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(5, Number.parseInt(searchParams.get('limit') || '20', 10) || 20));
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];

    if (q) {
      const like = `%${q}%`;
      where.push(
        '(pv.sku_id LIKE ? OR pv.product_id LIKE ? OR p.title LIKE ? OR pv.variant_name LIKE ?)'
      );
      params.push(like, like, like, like);
    }
    if (lowStock) {
      where.push('pv.variant_stock <= 15');
    }
    if (categoryId) {
      where.push('p.category_id = ?');
      params.push(Number(categoryId));
    }
    if (shopId) {
      where.push('p.shop_id = ?');
      params.push(shopId);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [countRow] = await query(
      `SELECT COUNT(*) AS total
       FROM product_variants pv
       JOIN products p ON p.product_id = pv.product_id
       ${whereSql}`,
      params
    );
    const total = Number(countRow?.total || 0);

    const items = await query(
      `SELECT
         pv.sku_id,
         pv.product_id,
         pv.variant_name,
         pv.variant_price,
         pv.variant_stock,
         p.title,
         p.category_id,
         p.shop_id,
         p.rating,
         p.exact_sold_count,
         c.category_name,
         s.shop_name,
         MIN(ss.lead_time_days) AS min_lead_time,
         GROUP_CONCAT(
           DISTINCT CONCAT(sup.supplier_name, ' [', ss.warehouse_code, ': ', ss.warehouse_stock, ']')
           ORDER BY ss.lead_time_days ASC, ss.warehouse_code ASC SEPARATOR ', '
         ) AS supplier_names
       FROM product_variants pv
       JOIN products p ON p.product_id = pv.product_id
       JOIN categories c ON c.category_id = p.category_id
       JOIN shops s ON s.shop_id = p.shop_id
       LEFT JOIN supplier_skus ss ON ss.sku_id = pv.sku_id
       LEFT JOIN suppliers sup ON sup.supplier_id = ss.supplier_id
       ${whereSql}
       GROUP BY
         pv.sku_id, pv.product_id, pv.variant_name, pv.variant_price, pv.variant_stock,
         p.title, p.category_id, p.shop_id, p.rating, p.exact_sold_count,
         c.category_name, s.shop_name
       ORDER BY ${
         inStockFirst
           ? '(pv.variant_stock > 0) DESC, pv.variant_stock DESC, pv.sku_id ASC'
           : 'pv.variant_stock ASC, pv.sku_id ASC'
       }
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return jsonOk({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil daftar inventaris SKU.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const skuId = String(body?.sku_id || '').trim();
    const productId = String(body?.product_id || '').trim();
    const title = String(body?.title || '').trim();
    const categoryId = Number(body?.category_id);
    const shopId = String(body?.shop_id || '').trim();
    const variantName = String(body?.variant_name || '').trim();
    const variantPrice = Number(body?.variant_price);
    const variantStock = Number(body?.variant_stock);
    const description = body?.description ? String(body.description).trim() : null;
    const supplierId = body?.supplier_id ? String(body.supplier_id).trim() : null;
    const leadTimeDays = body?.lead_time_days ? Number(body.lead_time_days) : 3;

    if (!skuId || !productId || !variantName || Number.isNaN(variantPrice) || Number.isNaN(variantStock)) {
      return jsonError('sku_id, product_id, variant_name, variant_price, dan variant_stock wajib diisi.', 400);
    }
    if (variantPrice < 0 || variantStock < 0) {
      return jsonError('Harga dan stok varian tidak boleh negatif.', 400);
    }

    const result = await withTransaction(async (conn) => {
      const [existingProd] = await conn.query(
        'SELECT product_id FROM products WHERE product_id = ?',
        [productId]
      );

      if (existingProd.length === 0) {
        if (!title || !categoryId || !shopId) {
          const e = new Error('Produk baru membutuhkan title, category_id, dan shop_id.');
          e.statusCode = 400;
          throw e;
        }
        await conn.query(
          `INSERT INTO products (product_id, title, category_id, shop_id, rating, exact_sold_count, description)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [productId, title, categoryId, shopId, 5.0, 0, description]
        );
      }

      await conn.query(
        `INSERT INTO product_variants (sku_id, product_id, variant_name, variant_price, variant_stock)
         VALUES (?, ?, ?, ?, ?)`,
        [skuId, productId, variantName, Math.round(variantPrice), Math.round(variantStock)]
      );

      if (supplierId) {
        let targetWh = body?.warehouse_code ? String(body.warehouse_code).trim() : '';
        if (!targetWh) {
          const [swRows] = await conn.query(
            'SELECT warehouse_code FROM supplier_warehouses WHERE supplier_id = ? ORDER BY warehouse_code ASC LIMIT 1',
            [supplierId]
          );
          targetWh = swRows[0]?.warehouse_code || 'WH-JKT';
        }
        await conn.query(
          'INSERT IGNORE INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)',
          [supplierId, targetWh]
        );
        await conn.query(
          `INSERT INTO supplier_skus (supplier_id, warehouse_code, sku_id, warehouse_stock, lead_time_days)
           VALUES (?, ?, ?, ?, ?)`,
          [supplierId, targetWh, skuId, Math.round(variantStock), Math.max(1, Math.round(leadTimeDays))]
        );
      }

      return { sku_id: skuId, product_id: productId };
    });

    return jsonOk(result, 201);
  } catch (err) {
    return handleApiError(err, 'Gagal menambahkan SKU varian baru.');
  }
}
