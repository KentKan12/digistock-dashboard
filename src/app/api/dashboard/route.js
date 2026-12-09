import { ensureReviewFollowupColumns, query } from '@/lib/db';
import { handleApiError, jsonOk } from '@/lib/api-utils';

export async function GET() {
  try {
    await ensureReviewFollowupColumns();

    const [skuStats] = await query(
      `SELECT
         COUNT(*) AS totalSkus,
         SUM(CASE WHEN variant_stock <= 15 THEN 1 ELSE 0 END) AS lowStockCount
       FROM product_variants`
    );

    const [orderStats] = await query(`SELECT COUNT(*) AS totalOrders FROM orders`);
    const [reviewStats] = await query(
      `SELECT COUNT(*) AS lowRatingCount FROM reviews WHERE rating_score <= 3`
    );

    const lowStockItems = await query(
      `SELECT
         pv.sku_id,
         pv.variant_name,
         pv.variant_price,
         pv.variant_stock,
         p.product_id,
         p.title,
         c.category_name,
         s.shop_name,
         fs.supplier_id,
         fs.supplier_name,
         fs.warehouse_code,
         fs.warehouse_stock,
         fs.lead_time_days
       FROM product_variants pv
       JOIN products p ON p.product_id = pv.product_id
       JOIN categories c ON c.category_id = p.category_id
       JOIN shops s ON s.shop_id = p.shop_id
       LEFT JOIN (
         SELECT
           ss.sku_id,
           ss.supplier_id,
           ss.warehouse_code,
           ss.warehouse_stock,
           sup.supplier_name,
           ss.lead_time_days,
           ROW_NUMBER() OVER (
             PARTITION BY ss.sku_id
             ORDER BY ss.lead_time_days ASC, ss.warehouse_stock DESC, ss.supplier_id ASC
           ) AS rn
         FROM supplier_skus ss
         JOIN suppliers sup ON sup.supplier_id = ss.supplier_id
       ) fs ON fs.sku_id = pv.sku_id AND fs.rn = 1
       WHERE pv.variant_stock <= 15
       ORDER BY (fs.lead_time_days IS NULL) ASC, pv.variant_stock ASC, fs.lead_time_days ASC, pv.sku_id ASC
       LIMIT 25`
    );

    const lowRatingReviews = await query(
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
       WHERE r.rating_score <= 3
       GROUP BY
         r.review_id, r.order_id, r.sku_id, r.rating_score, r.review_date,
         r.followup_status, r.admin_note, c.customer_id, c.full_name,
         pv.variant_name, p.title
       ORDER BY r.review_date DESC
       LIMIT 15`
    );

    return jsonOk({
      kpis: {
        totalSkus: Number(skuStats?.totalSkus || 0),
        lowStockCount: Number(skuStats?.lowStockCount || 0),
        totalOrders: Number(orderStats?.totalOrders || 0),
        lowRatingCount: Number(reviewStats?.lowRatingCount || 0),
      },
      lowStockItems,
      lowRatingReviews,
    });
  } catch (err) {
    return handleApiError(err, 'Gagal memuat data dashboard overview.');
  }
}
