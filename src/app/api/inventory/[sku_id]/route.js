import { withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function PUT(request, context) {
  try {
    const { sku_id: rawSkuId } = await context.params;
    const skuId = decodeURIComponent(rawSkuId);
    const body = await request.json();

    const variantName = body?.variant_name !== undefined ? String(body.variant_name).trim() : undefined;
    const variantPrice = body?.variant_price !== undefined ? Number(body.variant_price) : undefined;
    const variantStock = body?.variant_stock !== undefined ? Number(body.variant_stock) : undefined;
    const title = body?.title !== undefined ? String(body.title).trim() : undefined;
    const categoryId = body?.category_id !== undefined ? Number(body.category_id) : undefined;
    const shopId = body?.shop_id !== undefined ? String(body.shop_id).trim() : undefined;

    if (variantPrice !== undefined && (Number.isNaN(variantPrice) || variantPrice < 0)) {
      return jsonError('Harga varian tidak valid.', 400);
    }
    if (variantStock !== undefined && (Number.isNaN(variantStock) || variantStock < 0)) {
      return jsonError('Stok varian tidak valid.', 400);
    }

    const updated = await withTransaction(async (conn) => {
      const [rows] = await conn.query(
        'SELECT sku_id, product_id FROM product_variants WHERE sku_id = ?',
        [skuId]
      );
      if (rows.length === 0) {
        const e = new Error(`SKU ${skuId} tidak ditemukan.`);
        e.statusCode = 404;
        throw e;
      }
      const productId = rows[0].product_id;

      const vUpdates = [];
      const vParams = [];
      if (variantName !== undefined) {
        vUpdates.push('variant_name = ?');
        vParams.push(variantName);
      }
      if (variantPrice !== undefined) {
        vUpdates.push('variant_price = ?');
        vParams.push(Math.round(variantPrice));
      }
      if (variantStock !== undefined) {
        vUpdates.push('variant_stock = ?');
        vParams.push(Math.round(variantStock));
      }
      if (vUpdates.length > 0) {
        await conn.query(
          `UPDATE product_variants SET ${vUpdates.join(', ')} WHERE sku_id = ?`,
          [...vParams, skuId]
        );
      }

      const pUpdates = [];
      const pParams = [];
      if (title !== undefined && title) {
        pUpdates.push('title = ?');
        pParams.push(title);
      }
      if (categoryId !== undefined && !Number.isNaN(categoryId)) {
        pUpdates.push('category_id = ?');
        pParams.push(categoryId);
      }
      if (shopId !== undefined && shopId) {
        pUpdates.push('shop_id = ?');
        pParams.push(shopId);
      }
      if (pUpdates.length > 0) {
        await conn.query(
          `UPDATE products SET ${pUpdates.join(', ')} WHERE product_id = ?`,
          [...pParams, productId]
        );
      }

      return { sku_id: skuId, product_id: productId };
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err, 'Gagal memperbarui data SKU.');
  }
}

export async function DELETE(_request, context) {
  try {
    const { sku_id: rawSkuId } = await context.params;
    const skuId = decodeURIComponent(rawSkuId);

    const deleted = await withTransaction(async (conn) => {
      const [existing] = await conn.query(
        'SELECT sku_id, product_id FROM product_variants WHERE sku_id = ?',
        [skuId]
      );
      if (existing.length === 0) {
        const e = new Error(`SKU ${skuId} tidak ditemukan.`);
        e.statusCode = 404;
        throw e;
      }

      const [orderRefs] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM order_items WHERE sku_id = ?',
        [skuId]
      );
      const [supRefs] = await conn.query(
        'SELECT COUNT(*) AS cnt FROM supplier_skus WHERE sku_id = ?',
        [skuId]
      );

      if (Number(orderRefs[0].cnt) > 0 || Number(supRefs[0].cnt) > 0) {
        const reasons = [];
        if (Number(orderRefs[0].cnt) > 0) reasons.push(`${orderRefs[0].cnt} item pesanan (order_items)`);
        if (Number(supRefs[0].cnt) > 0) reasons.push(`${supRefs[0].cnt} pemetaan supplier (supplier_skus)`);
        const e = new Error(
          `SKU ${skuId} tidak dapat dihapus karena masih terikat Foreign Key pada ${reasons.join(' dan ')}.`
        );
        e.statusCode = 409;
        throw e;
      }

      await conn.query('DELETE FROM product_variants WHERE sku_id = ?', [skuId]);
      return { deleted: skuId };
    });

    return jsonOk(deleted);
  } catch (err) {
    return handleApiError(err, 'Gagal menghapus SKU.');
  }
}
