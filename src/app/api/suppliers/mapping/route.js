import { syncVariantStockFromWarehouses, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function POST(request) {
  try {
    const body = await request.json();
    const type = String(body?.type || '').trim();

    if (type === 'sku') {
      const supplierId = String(body?.supplier_id || '').trim();
      const warehouseCode = String(body?.warehouse_code || '').trim();
      const skuId = String(body?.sku_id || '').trim();
      const warehouseStock = Number(body?.warehouse_stock ?? 0);
      const leadTimeDays = Number(body?.lead_time_days);

      if (
        !supplierId ||
        !warehouseCode ||
        !skuId ||
        Number.isNaN(warehouseStock) ||
        warehouseStock < 0 ||
        Number.isNaN(leadTimeDays) ||
        leadTimeDays < 1
      ) {
        return jsonError(
          'supplier_id, warehouse_code, sku_id, warehouse_stock (>= 0), dan lead_time_days (>= 1) wajib diisi.',
          400
        );
      }

      const result = await withTransaction(async (conn) => {
        // Ensure supplier is linked to warehouse in supplier_warehouses
        await conn.query(
          `INSERT IGNORE INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)`,
          [supplierId, warehouseCode]
        );

        await conn.query(
          `INSERT INTO supplier_skus (supplier_id, warehouse_code, sku_id, warehouse_stock, lead_time_days)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             warehouse_stock = VALUES(warehouse_stock),
             lead_time_days = VALUES(lead_time_days)`,
          [supplierId, warehouseCode, skuId, Math.round(warehouseStock), Math.round(leadTimeDays)]
        );

        const syncRes = await syncVariantStockFromWarehouses(conn, skuId);
        return {
          type: 'sku',
          supplier_id: supplierId,
          warehouse_code: warehouseCode,
          sku_id: skuId,
          warehouse_stock: Math.round(warehouseStock),
          lead_time_days: Math.round(leadTimeDays),
          total_variant_stock: syncRes.total_stock,
        };
      });

      return jsonOk(result, 201);
    }

    if (type === 'warehouse') {
      const supplierId = String(body?.supplier_id || '').trim();
      const warehouseCode = String(body?.warehouse_code || '').trim();

      if (!supplierId || !warehouseCode) {
        return jsonError('supplier_id dan warehouse_code wajib diisi.', 400);
      }

      await withTransaction(async (conn) => {
        if (body?.city_id) {
          await conn.query(
            `INSERT IGNORE INTO warehouses (warehouse_code, city_id) VALUES (?, ?)`,
            [warehouseCode, Number(body.city_id)]
          );
        }
        await conn.query(
          `INSERT IGNORE INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)`,
          [supplierId, warehouseCode]
        );
      });

      return jsonOk({ type: 'warehouse', supplier_id: supplierId, warehouse_code: warehouseCode }, 201);
    }

    return jsonError("Parameter type harus bernilai 'sku' atau 'warehouse'.", 400);
  } catch (err) {
    return handleApiError(err, 'Gagal menyimpan pemetaan supplier.');
  }
}

export async function PUT(request) {
  try {
    const body = await request.json();
    const supplierId = String(body?.supplier_id || '').trim();
    const warehouseCode = String(body?.warehouse_code || '').trim();
    const skuId = String(body?.sku_id || '').trim();
    const warehouseStock = Number(body?.warehouse_stock);
    const leadTimeDays = Number(body?.lead_time_days);

    if (
      !supplierId ||
      !warehouseCode ||
      !skuId ||
      Number.isNaN(warehouseStock) ||
      warehouseStock < 0 ||
      Number.isNaN(leadTimeDays) ||
      leadTimeDays < 1
    ) {
      return jsonError(
        'supplier_id, warehouse_code, sku_id, warehouse_stock (>= 0), dan lead_time_days (>= 1) wajib valid.',
        400
      );
    }

    const result = await withTransaction(async (conn) => {
      const [existing] = await conn.query(
        `SELECT sku_id FROM supplier_skus
         WHERE supplier_id = ? AND warehouse_code = ? AND sku_id = ?`,
        [supplierId, warehouseCode, skuId]
      );
      if (existing.length === 0) {
        throw Object.assign(new Error('Pemetaan SKU & gudang tidak ditemukan.'), { statusCode: 404 });
      }

      await conn.query(
        `UPDATE supplier_skus
         SET warehouse_stock = ?, lead_time_days = ?
         WHERE supplier_id = ? AND warehouse_code = ? AND sku_id = ?`,
        [Math.round(warehouseStock), Math.round(leadTimeDays), supplierId, warehouseCode, skuId]
      );

      const syncRes = await syncVariantStockFromWarehouses(conn, skuId);
      return {
        supplier_id: supplierId,
        warehouse_code: warehouseCode,
        sku_id: skuId,
        warehouse_stock: Math.round(warehouseStock),
        lead_time_days: Math.round(leadTimeDays),
        total_variant_stock: syncRes.total_stock,
      };
    });

    return jsonOk(result);
  } catch (err) {
    return handleApiError(err, 'Gagal memperbarui stok gudang & lead time SKU.');
  }
}

export async function DELETE(request) {
  try {
    const body = await request.json();
    const type = String(body?.type || '').trim();
    const supplierId = String(body?.supplier_id || '').trim();

    if (!supplierId) {
      return jsonError('supplier_id wajib diisi.', 400);
    }

    if (type === 'sku') {
      const skuId = String(body?.sku_id || '').trim();
      const warehouseCode = String(body?.warehouse_code || '').trim();
      if (!skuId || !warehouseCode) {
        return jsonError('warehouse_code dan sku_id wajib diisi.', 400);
      }
      const syncRes = await withTransaction(async (conn) => {
        await conn.query(
          `DELETE FROM supplier_skus
           WHERE supplier_id = ? AND warehouse_code = ? AND sku_id = ?`,
          [supplierId, warehouseCode, skuId]
        );
        return syncVariantStockFromWarehouses(conn, skuId);
      });
      return jsonOk({
        deleted: { type: 'sku', supplier_id: supplierId, warehouse_code: warehouseCode, sku_id: skuId },
        total_variant_stock: syncRes.total_stock,
      });
    }

    if (type === 'warehouse') {
      const warehouseCode = String(body?.warehouse_code || '').trim();
      if (!warehouseCode) return jsonError('warehouse_code wajib diisi.', 400);
      await withTransaction(async (conn) => {
        const [skuRefs] = await conn.query(
          `SELECT COUNT(*) AS cnt FROM supplier_skus
           WHERE supplier_id = ? AND warehouse_code = ?`,
          [supplierId, warehouseCode]
        );
        if (Number(skuRefs[0].cnt) > 0) {
          throw Object.assign(
            new Error(
              `Gudang ${warehouseCode} untuk ${supplierId} masih memiliki ${skuRefs[0].cnt} pemetaan SKU di supplier_skus. Hapus pemetaan SKU di gudang tersebut terlebih dahulu.`
            ),
            { statusCode: 409 }
          );
        }
        await conn.query(
          'DELETE FROM supplier_warehouses WHERE supplier_id = ? AND warehouse_code = ?',
          [supplierId, warehouseCode]
        );
      });
      return jsonOk({
        deleted: { type: 'warehouse', supplier_id: supplierId, warehouse_code: warehouseCode },
      });
    }

    return jsonError("Parameter type harus bernilai 'sku' atau 'warehouse'.", 400);
  } catch (err) {
    return handleApiError(err, 'Gagal menghapus pemetaan supplier.');
  }
}
