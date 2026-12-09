import { withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function PUT(request, context) {
  try {
    const { supplier_id: rawId } = await context.params;
    const supplierId = decodeURIComponent(rawId);
    const body = await request.json();
    const supplierName = String(body?.supplier_name || '').trim();
    const warehouseCodes = Array.isArray(body?.warehouse_codes) ? body.warehouse_codes : null;

    if (!supplierName) {
      return jsonError('supplier_name wajib diisi.', 400);
    }

    await withTransaction(async (conn) => {
      const [exists] = await conn.query(
        'SELECT supplier_id FROM suppliers WHERE supplier_id = ?',
        [supplierId]
      );
      if (exists.length === 0) {
        throw Object.assign(new Error(`Supplier ${supplierId} tidak ditemukan.`), { statusCode: 404 });
      }

      await conn.query('UPDATE suppliers SET supplier_name = ? WHERE supplier_id = ?', [
        supplierName,
        supplierId,
      ]);

      if (warehouseCodes !== null) {
        const nextSet = new Set(warehouseCodes.map((c) => String(c || '').trim()).filter(Boolean));
        const [currentWhs] = await conn.query(
          'SELECT warehouse_code FROM supplier_warehouses WHERE supplier_id = ?',
          [supplierId]
        );

        for (const row of currentWhs) {
          if (!nextSet.has(row.warehouse_code)) {
            const [skuRefs] = await conn.query(
              'SELECT COUNT(*) AS cnt FROM supplier_skus WHERE supplier_id = ? AND warehouse_code = ?',
              [supplierId, row.warehouse_code]
            );
            if (Number(skuRefs[0].cnt) > 0) {
              throw Object.assign(
                new Error(
                  `Tidak dapat melepas gudang ${row.warehouse_code} karena masih ada ${skuRefs[0].cnt} SKU terpetakan di gudang tersebut.`
                ),
                { statusCode: 409 }
              );
            }
            await conn.query(
              'DELETE FROM supplier_warehouses WHERE supplier_id = ? AND warehouse_code = ?',
              [supplierId, row.warehouse_code]
            );
          }
        }

        for (const code of nextSet) {
          await conn.query(
            'INSERT IGNORE INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)',
            [supplierId, code]
          );
        }
      }
    });

    return jsonOk({ supplier_id: supplierId, supplier_name: supplierName });
  } catch (err) {
    return handleApiError(err, 'Gagal memperbarui supplier.');
  }
}

export async function DELETE(_request, context) {
  try {
    const { supplier_id: rawId } = await context.params;
    const supplierId = decodeURIComponent(rawId);

    await withTransaction(async (conn) => {
      const [exists] = await conn.query(
        'SELECT supplier_id FROM suppliers WHERE supplier_id = ?',
        [supplierId]
      );
      if (exists.length === 0) {
        throw Object.assign(new Error(`Supplier ${supplierId} tidak ditemukan.`), { statusCode: 404 });
      }

      const [skuRefs] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM supplier_skus WHERE supplier_id = ?',
        [supplierId]
      );
      if (Number(skuRefs[0].cnt) > 0) {
        throw Object.assign(
          new Error(
            `Supplier ${supplierId} masih terhubung ke ${skuRefs[0].cnt} pemetaan SKU di supplier_skus. Hapus pemetaan SKU terlebih dahulu.`
          ),
          { statusCode: 409 }
        );
      }

      await conn.query('DELETE FROM supplier_warehouses WHERE supplier_id = ?', [supplierId]);
      await conn.query('DELETE FROM suppliers WHERE supplier_id = ?', [supplierId]);
    });

    return jsonOk({ deleted: supplierId });
  } catch (err) {
    return handleApiError(err, 'Gagal menghapus supplier.');
  }
}
