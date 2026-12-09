import { query, withTransaction } from '@/lib/db';
import { handleApiError, jsonError, jsonOk } from '@/lib/api-utils';

export async function GET() {
  try {
    const [categories, shops, cities, membership_tiers, warehouses] = await Promise.all([
      query(
        `SELECT c.category_id, c.category_name, c.parent_id, c.level_no, p.category_name AS parent_name
         FROM categories c
         LEFT JOIN categories p ON p.category_id = c.parent_id
         ORDER BY c.level_no ASC, c.category_name ASC`
      ),
      query('SELECT shop_id, shop_name FROM shops ORDER BY shop_name ASC'),
      query('SELECT city_id, city_name, region FROM cities ORDER BY city_name ASC'),
      query('SELECT tier_name, discount_pct FROM membership_tiers ORDER BY discount_pct DESC'),
      query(
        `SELECT w.warehouse_code, w.city_id, c.city_name, c.region
         FROM warehouses w
         JOIN cities c ON c.city_id = w.city_id
         ORDER BY w.warehouse_code ASC`
      ),
    ]);

    return jsonOk({ categories, shops, cities, membership_tiers, warehouses });
  } catch (err) {
    return handleApiError(err, 'Gagal mengambil data master.');
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const entity = String(body?.entity || '').trim();
    const action = String(body?.action || 'create').trim();

    if (!entity) {
      return jsonError('Parameter entity wajib diisi (category, shop, city, tier).', 400);
    }

    const result = await withTransaction(async (conn) => {
      if (entity === 'category') {
        if (action === 'delete') {
          await conn.query('DELETE FROM categories WHERE category_id = ?', [Number(body.category_id)]);
          return { deleted: body.category_id };
        }
        const name = String(body.category_name || '').trim();
        const parentId = body.parent_id ? Number(body.parent_id) : null;
        if (!name) throw Object.assign(new Error('category_name wajib diisi.'), { statusCode: 400 });

        let levelNo = 1;
        if (parentId) {
          const [pRows] = await conn.query('SELECT level_no FROM categories WHERE category_id = ?', [parentId]);
          if (pRows.length === 0) throw Object.assign(new Error('Parent category tidak ditemukan.'), { statusCode: 404 });
          levelNo = Number(pRows[0].level_no) + 1;
        }
        if (action === 'update') {
          await conn.query(
            'UPDATE categories SET category_name = ?, parent_id = ?, level_no = ? WHERE category_id = ?',
            [name, parentId, levelNo, Number(body.category_id)]
          );
          return { category_id: Number(body.category_id) };
        }
        const [ins] = await conn.query(
          'INSERT INTO categories (category_name, parent_id, level_no) VALUES (?, ?, ?)',
          [name, parentId, levelNo]
        );
        return { category_id: ins.insertId };
      }

      if (entity === 'shop') {
        if (action === 'delete') {
          await conn.query('DELETE FROM shops WHERE shop_id = ?', [String(body.shop_id)]);
          return { deleted: body.shop_id };
        }
        const shopId = String(body.shop_id || '').trim();
        const shopName = String(body.shop_name || '').trim();
        if (!shopId || !shopName) throw Object.assign(new Error('shop_id dan shop_name wajib diisi.'), { statusCode: 400 });
        if (action === 'update') {
          await conn.query('UPDATE shops SET shop_name = ? WHERE shop_id = ?', [shopName, shopId]);
          return { shop_id: shopId };
        }
        await conn.query('INSERT INTO shops (shop_id, shop_name) VALUES (?, ?)', [shopId, shopName]);
        return { shop_id: shopId };
      }

      if (entity === 'city') {
        if (action === 'delete') {
          await conn.query('DELETE FROM cities WHERE city_id = ?', [Number(body.city_id)]);
          return { deleted: body.city_id };
        }
        const cityName = String(body.city_name || '').trim();
        const region = String(body.region || '').trim();
        if (!cityName || !region) throw Object.assign(new Error('city_name dan region wajib diisi.'), { statusCode: 400 });
        if (action === 'update') {
          await conn.query('UPDATE cities SET city_name = ?, region = ? WHERE city_id = ?', [
            cityName,
            region,
            Number(body.city_id),
          ]);
          return { city_id: Number(body.city_id) };
        }
        const [ins] = await conn.query('INSERT INTO cities (city_name, region) VALUES (?, ?)', [cityName, region]);
        return { city_id: ins.insertId };
      }

      if (entity === 'tier') {
        if (action === 'delete') {
          await conn.query('DELETE FROM membership_tiers WHERE tier_name = ?', [String(body.tier_name)]);
          return { deleted: body.tier_name };
        }
        const tierName = String(body.tier_name || '').trim();
        const discountPct = Number(body.discount_pct);
        if (!tierName || Number.isNaN(discountPct) || discountPct < 0 || discountPct > 100) {
          throw Object.assign(new Error('tier_name dan discount_pct (0-100) wajib valid.'), { statusCode: 400 });
        }
        if (action === 'update') {
          await conn.query('UPDATE membership_tiers SET discount_pct = ? WHERE tier_name = ?', [
            Math.round(discountPct),
            tierName,
          ]);
          return { tier_name: tierName };
        }
        await conn.query('INSERT INTO membership_tiers (tier_name, discount_pct) VALUES (?, ?)', [
          tierName,
          Math.round(discountPct),
        ]);
        return { tier_name: tierName };
      }

      throw Object.assign(new Error(`Entity '${entity}' tidak dikenal.`), { statusCode: 400 });
    });

    return jsonOk(result, action === 'create' ? 201 : 200);
  } catch (err) {
    return handleApiError(err, 'Gagal memproses data master.');
  }
}
