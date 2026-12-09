import { query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    const warehouseCode = String(searchParams.get('warehouse_code') || '').trim();
    const supplierFilter = String(searchParams.get('supplier_id') || '').trim();
    const skuQ = String(searchParams.get('sku_q') || '').trim();
    const multiOnly = searchParams.get('multiOnly') === '1' || searchParams.get('multiOnly') === 'true';

    // 1. Tab 1: Performa & Daftar Supplier (zero Cartesian multiplication via derived aggregations)
    const supWhere = [];
    const supParams = [];
    if (q) {
      const like = `%${q}%`;
      supWhere.push(
        `(s.supplier_id LIKE ? OR s.supplier_name LIKE ? OR COALESCE(wh.warehouse_summary, '') LIKE ?)`
      );
      supParams.push(like, like, like);
    }
    if (warehouseCode) {
      supWhere.push(
        `EXISTS (SELECT 1 FROM supplier_warehouses swf WHERE swf.supplier_id = s.supplier_id AND swf.warehouse_code = ?)`
      );
      supParams.push(warehouseCode);
    }
    const supWhereSql = supWhere.length ? `WHERE ${supWhere.join(' AND ')}` : '';

    const suppliers = await query(
      `SELECT
         s.supplier_id,
         s.supplier_name,
         wh.warehouse_summary,
         wh.warehouse_codes,
         COALESCE(wh.warehouse_count, 0) AS warehouse_count,
         COALESCE(sk.total_skus, 0) AS total_skus,
         COALESCE(sk.mapping_rows, 0) AS mapping_rows,
         COALESCE(sk.low_stock_skus, 0) AS low_stock_skus,
         COALESCE(sk.total_warehouse_stock, 0) AS total_warehouse_stock,
         sk.avg_lead_time,
         sk.min_lead_time
       FROM suppliers s
       LEFT JOIN (
         SELECT
           sw.supplier_id,
           COUNT(DISTINCT sw.warehouse_code) AS warehouse_count,
           GROUP_CONCAT(
             DISTINCT CONCAT(w.warehouse_code, ' (', c.city_name, ', ', c.region, ')')
             ORDER BY w.warehouse_code SEPARATOR ' | '
           ) AS warehouse_summary,
           GROUP_CONCAT(DISTINCT w.warehouse_code ORDER BY w.warehouse_code SEPARATOR ',') AS warehouse_codes
         FROM supplier_warehouses sw
         JOIN warehouses w ON w.warehouse_code = sw.warehouse_code
         JOIN cities c ON c.city_id = w.city_id
         GROUP BY sw.supplier_id
       ) wh ON wh.supplier_id = s.supplier_id
       LEFT JOIN (
         SELECT
           ss.supplier_id,
           COUNT(DISTINCT ss.sku_id) AS total_skus,
           COUNT(*) AS mapping_rows,
           COUNT(DISTINCT CASE WHEN pv.variant_stock <= 15 THEN ss.sku_id END) AS low_stock_skus,
           SUM(ss.warehouse_stock) AS total_warehouse_stock,
           ROUND(AVG(ss.lead_time_days), 1) AS avg_lead_time,
           MIN(ss.lead_time_days) AS min_lead_time
         FROM supplier_skus ss
         JOIN product_variants pv ON pv.sku_id = ss.sku_id
         GROUP BY ss.supplier_id
       ) sk ON sk.supplier_id = s.supplier_id
       ${supWhereSql}
       ORDER BY (sk.min_lead_time IS NULL) ASC, sk.min_lead_time ASC, s.supplier_id ASC`,
      supParams
    );

    // 2. Tab 2: Pemetaan SKU & Stok per Gudang (supplier_skus)
    const mapWhere = [];
    const mapParams = [];
    if (supplierFilter) {
      mapWhere.push('ss.supplier_id = ?');
      mapParams.push(supplierFilter);
    }
    if (warehouseCode) {
      mapWhere.push('ss.warehouse_code = ?');
      mapParams.push(warehouseCode);
    }
    if (skuQ) {
      const like = `%${skuQ}%`;
      mapWhere.push(
        '(ss.sku_id LIKE ? OR p.title LIKE ? OR pv.variant_name LIKE ? OR sup.supplier_name LIKE ? OR ss.supplier_id LIKE ?)'
      );
      mapParams.push(like, like, like, like, like);
    }
    if (multiOnly) {
      mapWhere.push('swc.wh_count > 1');
    }
    const mapWhereSql = mapWhere.length ? `WHERE ${mapWhere.join(' AND ')}` : '';

    const skuMappings = await query(
      `SELECT
         ss.supplier_id,
         sup.supplier_name,
         ss.warehouse_code,
         c.city_name,
         c.region,
         ss.sku_id,
         ss.warehouse_stock,
         ss.lead_time_days,
         pv.variant_name,
         pv.variant_stock AS total_variant_stock,
         pv.variant_price,
         p.title AS product_title,
         swc.wh_count AS sku_warehouse_count
       FROM supplier_skus ss
       JOIN suppliers sup ON sup.supplier_id = ss.supplier_id
       JOIN warehouses w ON w.warehouse_code = ss.warehouse_code
       JOIN cities c ON c.city_id = w.city_id
       JOIN product_variants pv ON pv.sku_id = ss.sku_id
       JOIN products p ON p.product_id = pv.product_id
       JOIN (
         SELECT sku_id, COUNT(DISTINCT warehouse_code) AS wh_count
         FROM supplier_skus
         GROUP BY sku_id
       ) swc ON swc.sku_id = ss.sku_id
       ${mapWhereSql}
       ORDER BY (swc.wh_count > 1) DESC, ss.supplier_id ASC, ss.sku_id ASC, ss.warehouse_code ASC
       LIMIT 350`,
      mapParams
    );

    // 3. Tab 2: Relasi Supplier <-> Gudang (supplier_warehouses) with SKU count & total stock per warehouse
    const whMapWhere = [];
    const whMapParams = [];
    if (warehouseCode) {
      whMapWhere.push('sw.warehouse_code = ?');
      whMapParams.push(warehouseCode);
    }
    if (supplierFilter) {
      whMapWhere.push('sw.supplier_id = ?');
      whMapParams.push(supplierFilter);
    }
    const whMapWhereSql = whMapWhere.length ? `WHERE ${whMapWhere.join(' AND ')}` : '';

    const warehouseMappings = await query(
      `SELECT
         sw.supplier_id,
         sup.supplier_name,
         sw.warehouse_code,
         c.city_name,
         c.region,
         COUNT(ss.sku_id) AS sku_count,
         COALESCE(SUM(ss.warehouse_stock), 0) AS warehouse_total_stock
       FROM supplier_warehouses sw
       JOIN suppliers sup ON sup.supplier_id = sw.supplier_id
       JOIN warehouses w ON w.warehouse_code = sw.warehouse_code
       JOIN cities c ON c.city_id = w.city_id
       LEFT JOIN supplier_skus ss
         ON ss.supplier_id = sw.supplier_id AND ss.warehouse_code = sw.warehouse_code
       ${whMapWhereSql}
       GROUP BY sw.supplier_id, sup.supplier_name, sw.warehouse_code, c.city_name, c.region
       ORDER BY sw.supplier_id ASC, sw.warehouse_code ASC`,
      whMapParams
    );

    return jsonOk({ suppliers, skuMappings, warehouseMappings });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil data supplier dan gudang.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const supplierId = String(body?.supplier_id || '').trim();
    const supplierName = String(body?.supplier_name || '').trim();
    const warehouseCodes = Array.isArray(body?.warehouse_codes) ? body.warehouse_codes : [];

    if (!supplierId || !supplierName) {
      return jsonError('supplier_id dan supplier_name wajib diisi.', 400);
    }

    await withTransaction(async (conn) => {
      await conn.query('INSERT INTO suppliers (supplier_id, supplier_name) VALUES (?, ?)', [
        supplierId,
        supplierName,
      ]);
      for (const code of warehouseCodes) {
        const cleanCode = String(code || '').trim();
        if (cleanCode) {
          await conn.query(
            'INSERT INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)',
            [supplierId, cleanCode]
          );
        }
      }
    });

    return jsonOk({ supplier_id: supplierId, supplier_name: supplierName }, 201);
  } catch (err) {
    return handleApiError(err, 'Gagal menambahkan supplier baru.');
  }
}
