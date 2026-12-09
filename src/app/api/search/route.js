import { query } from '@/lib/db';
import { handleApiError, jsonOk } from '@/lib/api-utils';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = String(searchParams.get('q') || '').trim();
    if (!q) {
      return jsonOk({ skus: [], orders: [], customers: [], suppliers: [] });
    }

    const like = `%${q}%`;

    const [skus, orders, customers, suppliers] = await Promise.all([
      query(
        `SELECT
           pv.sku_id,
           pv.product_id,
           pv.variant_name,
           pv.variant_price,
           pv.variant_stock,
           p.title
         FROM product_variants pv
         JOIN products p ON p.product_id = pv.product_id
         WHERE pv.sku_id LIKE ?
            OR pv.product_id LIKE ?
            OR p.title LIKE ?
            OR pv.variant_name LIKE ?
         ORDER BY pv.variant_stock ASC, pv.sku_id ASC
         LIMIT 10`,
        [like, like, like, like]
      ),
      query(
        `SELECT
           o.order_id,
           o.order_date,
           o.payment_method,
           c.customer_id,
           c.full_name
         FROM orders o
         JOIN customers c ON c.customer_id = o.customer_id
         WHERE o.order_id LIKE ?
            OR c.full_name LIKE ?
            OR c.customer_id LIKE ?
         ORDER BY o.order_date DESC
         LIMIT 8`,
        [like, like, like]
      ),
      query(
        `SELECT
           customer_id,
           full_name,
           email,
           membership_tier
         FROM customers
         WHERE customer_id LIKE ?
            OR full_name LIKE ?
            OR email LIKE ?
         ORDER BY customer_id ASC
         LIMIT 8`,
        [like, like, like]
      ),
      query(
        `SELECT
           supplier_id,
           supplier_name
         FROM suppliers
         WHERE supplier_id LIKE ?
            OR supplier_name LIKE ?
         ORDER BY supplier_id ASC
         LIMIT 8`,
        [like, like]
      ),
    ]);

    return jsonOk({ skus, orders, customers, suppliers });
  } catch (err) {
    return handleApiError(err, 'Gagal melakukan pencarian global.');
  }
}
