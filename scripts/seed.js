const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(process.cwd(), '.env.local') });

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        // ignore CR
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => cleanStr(h));
  return rows
    .slice(1)
    .filter((r) => r.length > 1 || (r.length === 1 && r[0].trim() !== ''))
    .map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = cleanStr(r[idx] ?? '');
      });
      return obj;
    });
}

function cleanStr(val) {
  return String(val ?? '')
    .replace(/\u00A0/g, ' ')
    .trim();
}

function toInt(val, fallback = 0) {
  const cleaned = cleanStr(val).replace(/[^\d-]/g, '');
  if (!cleaned) return fallback;
  const num = Number.parseInt(cleaned, 10);
  return Number.isNaN(num) ? fallback : num;
}

function toDecimal(val, fallback = null) {
  const cleaned = cleanStr(val).replace(',', '.');
  if (!cleaned) return fallback;
  const num = Number.parseFloat(cleaned);
  return Number.isNaN(num) ? fallback : Number(num.toFixed(1));
}

function normalizeDateTime(val) {
  const s = cleanStr(val);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error(`Invalid datetime value: "${s}"`);
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

const CITY_REGION_FALLBACK = {
  jakarta: 'Jawa',
  bandung: 'Jawa',
  surabaya: 'Jawa',
  yogyakarta: 'Jawa',
  semarang: 'Jawa',
  medan: 'Sumatera',
  denpasar: 'Bali',
  makassar: 'Sulawesi',
};

async function batchInsert(conn, tableName, columns, rows, chunkSize = 500) {
  if (!rows.length) return;
  const placeholdersPerRow = `(${columns.map(() => '?').join(', ')})`;
  const colList = columns.map((c) => `\`${c}\``).join(', ');

  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const valuesSql = chunk.map(() => placeholdersPerRow).join(', ');
    const flatParams = [];
    for (const r of chunk) {
      for (const val of r) flatParams.push(val);
    }
    await conn.query(`INSERT INTO \`${tableName}\` (${colList}) VALUES ${valuesSql}`, flatParams);
  }
}

function parseSqlStatements(sqlText) {
  const lines = sqlText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--'));
  const joined = lines.join('\n');
  return joined
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function main() {
  const useSsl = String(process.env.DB_SSL || 'true').toLowerCase() === 'true';
  const dbName = process.env.DB_NAME || 'digitech_erd';

  if (!process.env.DB_HOST || !process.env.DB_USER || !process.env.DB_PASSWORD) {
    throw new Error('Missing DB_HOST, DB_USER, or DB_PASSWORD in .env.local');
  }

  console.log(`Connecting to ${process.env.DB_HOST}:${process.env.DB_PORT || 4000} ...`);
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: useSsl ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  });

  try {
    // 1. Execute DDL from docs/ERD_SQL.txt (without DROP DATABASE)
    console.log('Step 1: Executing DDL from docs/ERD_SQL.txt (safe mode, no DROP DATABASE) ...');
    const ddlPath = path.resolve(process.cwd(), 'docs', 'ERD_SQL.txt');
    const ddlText = fs.readFileSync(ddlPath, 'utf8');
    const statements = parseSqlStatements(ddlText);

    for (const rawStmt of statements) {
      if (/^\s*DROP\s+DATABASE\b/i.test(rawStmt)) {
        continue;
      }
      let stmt = rawStmt
        .replace(/^\s*CREATE\s+DATABASE\s+(?!IF\s+NOT\s+EXISTS)/i, 'CREATE DATABASE IF NOT EXISTS ')
        .replace(/^\s*CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS)/i, 'CREATE TABLE IF NOT EXISTS ');
      await conn.query(stmt);
    }
    await conn.query(`USE \`${dbName}\``);

    // Clear tables in reverse FK order so seed.js is idempotent without dropping the database
    const clearOrder = [
      'review_tags',
      'reviews',
      'order_items',
      'orders',
      'supplier_skus',
      'product_variants',
      'supplier_warehouses',
      'customer_addresses',
      'customer_phones',
      'products',
      'warehouses',
      'customers',
      'suppliers',
      'categories',
      'shops',
      'cities',
      'membership_tiers',
    ];
    for (const tbl of clearOrder) {
      await conn.query(`DELETE FROM \`${tbl}\``);
    }

    // Safe ALTER TABLE for reviews follow-up workflow
    const [revCols] = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'reviews'`,
      [dbName]
    );
    const revColSet = new Set(revCols.map((c) => c.COLUMN_NAME));
    if (!revColSet.has('followup_status')) {
      await conn.query(
        `ALTER TABLE reviews ADD COLUMN followup_status VARCHAR(40) NOT NULL DEFAULT 'Belum Ditindaklanjuti'`
      );
    }
    if (!revColSet.has('admin_note')) {
      await conn.query(`ALTER TABLE reviews ADD COLUMN admin_note TEXT NULL`);
    }

    // 2. Read & Parse 5 UNF CSV files
    console.log('Step 2: Reading & cleaning 5 UNF CSV files ...');
    const unfDir = path.resolve(process.cwd(), 'docs', 'unf_data');
    const productsRaw = parseCSV(fs.readFileSync(path.join(unfDir, '1_dirty_products_unf.csv'), 'utf8'));
    const customersRaw = parseCSV(fs.readFileSync(path.join(unfDir, '2_dirty_customers_unf.csv'), 'utf8'));
    const ordersRaw = parseCSV(fs.readFileSync(path.join(unfDir, '3_dirty_orders_unf.csv'), 'utf8'));
    const suppliersRaw = parseCSV(fs.readFileSync(path.join(unfDir, '4_dirty_suppliers_inventory_unf.csv'), 'utf8'));
    const reviewsRaw = parseCSV(fs.readFileSync(path.join(unfDir, '5_dirty_reviews_unf.csv'), 'utf8'));

    // --- STAGE A: MASTER TABLES ---
    console.log('Step 3A: Inserting Master tables ...');

    // A1. membership_tiers
    const tierMap = new Map();
    for (const c of customersRaw) {
      const tier = cleanStr(c.membership_tier);
      const disc = toInt(c.tier_discount_pct, 0);
      if (tier && !tierMap.has(tier)) {
        tierMap.set(tier, disc);
      }
    }
    await batchInsert(
      conn,
      'membership_tiers',
      ['tier_name', 'discount_pct'],
      [...tierMap.entries()]
    );

    // A2. cities
    const cityRegionMap = new Map();
    for (const s of suppliersRaw) {
      const cname = cleanStr(s.warehouse_city);
      const reg = cleanStr(s.warehouse_region);
      if (cname) cityRegionMap.set(cname, reg || CITY_REGION_FALLBACK[cname.toLowerCase()] || 'Lainnya');
    }
    for (const c of customersRaw) {
      const addrs = c.addresses.split('|').map(cleanStr).filter(Boolean);
      for (const a of addrs) {
        const lastComma = a.lastIndexOf(',');
        const cname = lastComma >= 0 ? cleanStr(a.slice(lastComma + 1)) : '';
        if (cname && !cityRegionMap.has(cname)) {
          cityRegionMap.set(cname, CITY_REGION_FALLBACK[cname.toLowerCase()] || 'Lainnya');
        }
      }
    }
    for (const o of ordersRaw) {
      const cname = cleanStr(o.shipping_city);
      if (cname && !cityRegionMap.has(cname)) {
        cityRegionMap.set(cname, CITY_REGION_FALLBACK[cname.toLowerCase()] || 'Lainnya');
      }
    }
    await batchInsert(
      conn,
      'cities',
      ['city_name', 'region'],
      [...cityRegionMap.entries()]
    );
    const [cityRows] = await conn.query('SELECT city_id, city_name FROM cities');
    const cityNameToId = new Map(cityRows.map((r) => [r.city_name.toLowerCase(), r.city_id]));

    // A3. shops
    const shopMap = new Map();
    for (const p of productsRaw) {
      const sid = cleanStr(p.shop_id);
      const sname = cleanStr(p.shop_name);
      if (sid && !shopMap.has(sid)) shopMap.set(sid, sname);
    }
    await batchInsert(conn, 'shops', ['shop_id', 'shop_name'], [...shopMap.entries()]);

    // A4. categories (insert level 1 -> level 2 -> level 3)
    const catPaths = productsRaw.map((p) =>
      p.category_hierarchy
        .split('>')
        .map(cleanStr)
        .filter(Boolean)
    );
    const maxDepth = Math.max(...catPaths.map((arr) => arr.length), 1);
    const catKeyToId = new Map(); // key: `${level}::${parentId ?? 'NULL'}::${name}`
    const pathToLeafCatId = new Map();

    for (let level = 1; level <= maxDepth; level++) {
      const toInsert = [];
      const seenAtLevel = new Set();

      for (const parts of catPaths) {
        if (parts.length < level) continue;
        let parentId = null;
        let validChain = true;
        for (let i = 0; i < level - 1; i++) {
          const pKey = `${i + 1}::${parentId ?? 'NULL'}::${parts[i]}`;
          parentId = catKeyToId.get(pKey) ?? null;
          if (parentId === null) {
            validChain = false;
            break;
          }
        }
        if (!validChain) continue;
        const name = parts[level - 1];
        const key = `${level}::${parentId ?? 'NULL'}::${name}`;
        if (!catKeyToId.has(key) && !seenAtLevel.has(key)) {
          seenAtLevel.add(key);
          toInsert.push([name, parentId, level]);
        }
      }

      if (toInsert.length > 0) {
        await batchInsert(conn, 'categories', ['category_name', 'parent_id', 'level_no'], toInsert);
        const [insertedCats] = await conn.query(
          'SELECT category_id, category_name, parent_id, level_no FROM categories WHERE level_no = ?',
          [level]
        );
        for (const r of insertedCats) {
          const key = `${r.level_no}::${r.parent_id ?? 'NULL'}::${r.category_name}`;
          catKeyToId.set(key, r.category_id);
        }
      }
    }

    for (const parts of catPaths) {
      let parentId = null;
      for (let i = 0; i < parts.length; i++) {
        const key = `${i + 1}::${parentId ?? 'NULL'}::${parts[i]}`;
        parentId = catKeyToId.get(key) ?? null;
      }
      if (parentId !== null) {
        pathToLeafCatId.set(parts.join(' > '), parentId);
      }
    }

    // A5. suppliers
    const supplierMap = new Map();
    for (const s of suppliersRaw) {
      const sid = cleanStr(s.supplier_id);
      const sname = cleanStr(s.supplier_name);
      if (sid && !supplierMap.has(sid)) supplierMap.set(sid, sname);
    }
    await batchInsert(conn, 'suppliers', ['supplier_id', 'supplier_name'], [...supplierMap.entries()]);

    // --- STAGE B: CORE ENTITIES ---
    console.log('Step 3B: Inserting Customers, Warehouses, Products ...');

    // B1. customers
    const seenEmails = new Set();
    const seenCustIds = new Set();
    const customerRows = [];
    for (const c of customersRaw) {
      const cid = cleanStr(c.customer_id);
      const email = cleanStr(c.email).toLowerCase();
      if (!cid || !email || seenCustIds.has(cid) || seenEmails.has(email)) continue;
      seenCustIds.add(cid);
      seenEmails.add(email);
      customerRows.push([cid, cleanStr(c.full_name), email, cleanStr(c.membership_tier)]);
    }
    await batchInsert(
      conn,
      'customers',
      ['customer_id', 'full_name', 'email', 'membership_tier'],
      customerRows
    );

    // B2. warehouses
    const warehouseMap = new Map();
    for (const s of suppliersRaw) {
      const wcode = cleanStr(s.warehouse_code);
      const cityId = cityNameToId.get(cleanStr(s.warehouse_city).toLowerCase());
      if (wcode && cityId && !warehouseMap.has(wcode)) {
        warehouseMap.set(wcode, cityId);
      }
    }
    await batchInsert(conn, 'warehouses', ['warehouse_code', 'city_id'], [...warehouseMap.entries()]);

    // B3. products
    const seenProducts = new Set();
    const productRows = [];
    for (const p of productsRaw) {
      const pid = cleanStr(p.product_id);
      if (!pid || seenProducts.has(pid)) continue;
      seenProducts.add(pid);
      const normPath = p.category_hierarchy
        .split('>')
        .map(cleanStr)
        .filter(Boolean)
        .join(' > ');
      const catId = pathToLeafCatId.get(normPath);
      productRows.push([
        pid,
        cleanStr(p.title),
        catId,
        cleanStr(p.shop_id),
        toDecimal(p.rating, null),
        toInt(p.exact_sold_count, 0),
        p.description || null,
      ]);
    }
    await batchInsert(
      conn,
      'products',
      ['product_id', 'title', 'category_id', 'shop_id', 'rating', 'exact_sold_count', 'description'],
      productRows,
      200
    );

    // --- STAGE C: DETAILS & WAREHOUSE RELATIONS ---
    console.log('Step 3C: Inserting Phones, Addresses, Supplier-Warehouses, Product Variants ...');

    // C1. customer_phones
    const phoneSet = new Set();
    const phoneRows = [];
    for (const c of customersRaw) {
      const cid = cleanStr(c.customer_id);
      if (!seenCustIds.has(cid)) continue;
      const phones = c.phone_numbers.split(',').map(cleanStr).filter(Boolean);
      for (const ph of phones) {
        const key = `${cid}::${ph}`;
        if (!phoneSet.has(key)) {
          phoneSet.add(key);
          phoneRows.push([cid, ph]);
        }
      }
    }
    await batchInsert(conn, 'customer_phones', ['customer_id', 'phone_number'], phoneRows);

    // C2. customer_addresses
    const addrRows = [];
    const addrSeen = new Set();
    for (const c of customersRaw) {
      const cid = cleanStr(c.customer_id);
      if (!seenCustIds.has(cid)) continue;
      const addrs = c.addresses.split('|').map(cleanStr).filter(Boolean);
      for (const a of addrs) {
        const lastComma = a.lastIndexOf(',');
        const street = lastComma >= 0 ? cleanStr(a.slice(0, lastComma)) : a;
        const cityName = lastComma >= 0 ? cleanStr(a.slice(lastComma + 1)) : '';
        const cityId = cityNameToId.get(cityName.toLowerCase());
        if (!cityId) continue;
        const key = `${cid}::${street}::${cityId}`;
        if (!addrSeen.has(key)) {
          addrSeen.add(key);
          addrRows.push([cid, street, cityId]);
        }
      }
    }
    await batchInsert(
      conn,
      'customer_addresses',
      ['customer_id', 'street_address', 'city_id'],
      addrRows
    );

    const [addrDbRows] = await conn.query(
      `SELECT ca.address_id, ca.customer_id, c.city_name
       FROM customer_addresses ca
       JOIN cities c ON c.city_id = ca.city_id
       ORDER BY ca.address_id ASC`
    );
    const custCityToAddrId = new Map();
    const custFirstAddrId = new Map();
    for (const r of addrDbRows) {
      const k = `${r.customer_id}::${r.city_name.toLowerCase()}`;
      if (!custCityToAddrId.has(k)) custCityToAddrId.set(k, r.address_id);
      if (!custFirstAddrId.has(r.customer_id)) custFirstAddrId.set(r.customer_id, r.address_id);
    }

    // C3. supplier_warehouses
    const supWhSet = new Set();
    const supWhRows = [];
    for (const s of suppliersRaw) {
      const sid = cleanStr(s.supplier_id);
      const wcode = cleanStr(s.warehouse_code);
      const key = `${sid}::${wcode}`;
      if (sid && wcode && !supWhSet.has(key)) {
        supWhSet.add(key);
        supWhRows.push([sid, wcode]);
      }
    }
    await batchInsert(
      conn,
      'supplier_warehouses',
      ['supplier_id', 'warehouse_code'],
      supWhRows
    );

    // C4. product_variants
    const validSkuSet = new Set();
    const skuInitialStockMap = new Map();
    const variantRows = [];
    for (const p of productsRaw) {
      const pid = cleanStr(p.product_id);
      const skus = p.variant_sku_ids.split('|').map(cleanStr).filter(Boolean);
      const names = p.variant_names.split('|').map(cleanStr);
      const prices = p.variant_prices.split('|').map(cleanStr);
      const stocks = p.variant_stocks.split('|').map(cleanStr);

      const nameGroupSize =
        names.length > skus.length && names.length % skus.length === 0
          ? names.length / skus.length
          : 1;

      for (let i = 0; i < skus.length; i++) {
        const sku = skus[i];
        if (!sku || validSkuSet.has(sku)) continue;
        validSkuSet.add(sku);
        const vName =
          nameGroupSize > 1
            ? names.slice(i * nameGroupSize, (i + 1) * nameGroupSize).join(' | ')
            : names[i] || `Varian ${i + 1}`;
        const vStock = toInt(stocks[i], 0);
        skuInitialStockMap.set(sku, vStock);
        variantRows.push([
          sku,
          pid,
          vName.slice(0, 255),
          toInt(prices[i], 0),
          vStock,
        ]);
      }
    }
    await batchInsert(
      conn,
      'product_variants',
      ['sku_id', 'product_id', 'variant_name', 'variant_price', 'variant_stock'],
      variantRows,
      500
    );

    // --- STAGE D: SUPPLIER SKUS (PER WAREHOUSE) & ORDERS ---
    console.log('Step 3D: Inserting Supplier SKUs (per warehouse) & Orders ...');

    // D1. supplier_skus from CSV (with warehouse_code & warehouse_stock)
    const supSkuSet = new Set();
    const supSkuRows = [];
    const seenSkuInSupCsv = new Set();
    for (const s of suppliersRaw) {
      const sid = cleanStr(s.supplier_id);
      const wcode = cleanStr(s.warehouse_code);
      const lead = toInt(s.lead_time_days, 1);
      const skus = s.supplied_sku_ids.split('|').map(cleanStr).filter(Boolean);
      for (const sku of skus) {
        if (!validSkuSet.has(sku) || !wcode) continue;
        const key = `${sid}::${wcode}::${sku}`;
        if (!supSkuSet.has(key)) {
          supSkuSet.add(key);
          // Assign CSV stock once if SKU appears in multiple CSV rows, avoiding unintended stock doubling
          const whStock = seenSkuInSupCsv.has(sku) ? 0 : skuInitialStockMap.get(sku) ?? 0;
          seenSkuInSupCsv.add(sku);
          supSkuRows.push([sid, wcode, sku, whStock, lead]);
        }
      }
    }
    await batchInsert(
      conn,
      'supplier_skus',
      ['supplier_id', 'warehouse_code', 'sku_id', 'warehouse_stock', 'lead_time_days'],
      supSkuRows
    );

    // D1b. Multi-Warehouse Sample Data (SUP-001, SUP-002, SUP-004)
    console.log('Step 3D-extra: Seeding Multi-Warehouse sample mappings & syncing variant_stock ...');
    const multiWarehouseLinks = [
      // SUP-001 (default WH-SBY) -> tambah WH-JKT & WH-DPS
      ['SUP-001', 'WH-JKT'],
      ['SUP-001', 'WH-DPS'],
      // SUP-002 (default WH-DPS) -> tambah WH-MKS & WH-JKT
      ['SUP-002', 'WH-MKS'],
      ['SUP-002', 'WH-JKT'],
      // SUP-004 (default WH-JKT) -> tambah WH-SBY
      ['SUP-004', 'WH-SBY'],
    ];
    for (const [sid, wcode] of multiWarehouseLinks) {
      await conn.query(
        'INSERT IGNORE INTO supplier_warehouses (supplier_id, warehouse_code) VALUES (?, ?)',
        [sid, wcode]
      );
    }

    const multiWarehouseSkuSamples = [
      // SUP-001 @ WH-JKT (lead time 2 hari)
      ['SUP-001', 'WH-JKT', '103090478123', 18, 2],
      ['SUP-001', 'WH-JKT', '103888516592', 25, 2],
      ['SUP-001', 'WH-JKT', '103181761458', 12, 2],
      // SUP-001 @ WH-DPS (lead time 5 hari)
      ['SUP-001', 'WH-DPS', '103090478123', 9, 5],
      ['SUP-001', 'WH-DPS', '104458278058', 14, 5],
      ['SUP-001', 'WH-DPS', '103181761458', 7, 5],
      // SUP-002 @ WH-MKS (lead time 7 hari)
      ['SUP-002', 'WH-MKS', '104458607613', 11, 7],
      ['SUP-002', 'WH-MKS', '103893396843', 20, 7],
      ['SUP-002', 'WH-MKS', '104489382823', 8, 7],
      // SUP-002 @ WH-JKT (lead time 3 hari)
      ['SUP-002', 'WH-JKT', '104458607613', 16, 3],
      ['SUP-002', 'WH-JKT', '103184813025', 22, 3],
      ['SUP-002', 'WH-JKT', '104489382823', 10, 3],
      // SUP-004 @ WH-JKT & WH-SBY (2 SKU yang sama tersebar di 2 gudang dengan stok berbeda)
      ['SUP-004', 'WH-JKT', '104426036021', 15, 8],
      ['SUP-004', 'WH-JKT', '103630467313', 20, 8],
      ['SUP-004', 'WH-SBY', '104426036021', 10, 4],
      ['SUP-004', 'WH-SBY', '103630467313', 12, 5],
    ];
    for (const [sid, wcode, sku, whStock, lead] of multiWarehouseSkuSamples) {
      if (!validSkuSet.has(sku)) continue;
      await conn.query(
        `INSERT INTO supplier_skus (supplier_id, warehouse_code, sku_id, warehouse_stock, lead_time_days)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           warehouse_stock = VALUES(warehouse_stock),
           lead_time_days = VALUES(lead_time_days)`,
        [sid, wcode, sku, whStock, lead]
      );
    }

    // Final sync: pastikan product_variants.variant_stock === SUM(warehouse_stock) untuk setiap SKU terpetakan
    await conn.query(
      `UPDATE product_variants pv
       JOIN (
         SELECT sku_id, SUM(warehouse_stock) AS total_wh_stock
         FROM supplier_skus
         GROUP BY sku_id
       ) agg ON agg.sku_id = pv.sku_id
       SET pv.variant_stock = agg.total_wh_stock`
    );

    // D2. orders
    const validOrderSet = new Set();
    const orderRows = [];
    for (const o of ordersRaw) {
      const oid = cleanStr(o.order_id);
      const cid = cleanStr(o.customer_id);
      const shipCity = cleanStr(o.shipping_city).toLowerCase();
      if (!oid || validOrderSet.has(oid) || !seenCustIds.has(cid)) continue;

      const addrId =
        custCityToAddrId.get(`${cid}::${shipCity}`) ?? custFirstAddrId.get(cid);
      if (!addrId) continue;

      validOrderSet.add(oid);
      orderRows.push([
        oid,
        cid,
        addrId,
        normalizeDateTime(o.order_date),
        cleanStr(o.payment_method),
      ]);
    }
    await batchInsert(
      conn,
      'orders',
      ['order_id', 'customer_id', 'shipping_address_id', 'order_date', 'payment_method'],
      orderRows
    );

    // --- STAGE E: ORDER ITEMS, REVIEWS, REVIEW TAGS ---
    console.log('Step 3E: Inserting Order Items, Reviews, Review Tags ...');

    // E1. order_items
    const validOrderItemSet = new Set();
    const orderItemRows = [];
    for (const o of ordersRaw) {
      const oid = cleanStr(o.order_id);
      if (!validOrderSet.has(oid)) continue;
      const skus = o.purchased_sku_ids.split('|').map(cleanStr).filter(Boolean);
      const qtys = o.quantities.split('|').map(cleanStr);
      const prices = o.unit_prices.split('|').map(cleanStr);

      for (let i = 0; i < skus.length; i++) {
        const sku = skus[i];
        if (!validSkuSet.has(sku)) continue;
        const key = `${oid}::${sku}`;
        if (validOrderItemSet.has(key)) continue;
        validOrderItemSet.add(key);
        orderItemRows.push([oid, sku, toInt(qtys[i], 1), toInt(prices[i], 0)]);
      }
    }
    await batchInsert(
      conn,
      'order_items',
      ['order_id', 'sku_id', 'quantity', 'unit_price'],
      orderItemRows,
      500
    );

    // E2. reviews
    const validReviewSet = new Set();
    const reviewRows = [];
    let skippedReviews = 0;
    for (const r of reviewsRaw) {
      const rid = cleanStr(r.review_id);
      const oid = cleanStr(r.order_id);
      const sku = cleanStr(r.sku_id);
      if (!rid || validReviewSet.has(rid) || !validOrderItemSet.has(`${oid}::${sku}`)) {
        skippedReviews++;
        continue;
      }
      validReviewSet.add(rid);
      reviewRows.push([
        rid,
        oid,
        sku,
        toInt(r.rating_score, 5),
        normalizeDateTime(r.review_date),
        'Belum Ditindaklanjuti',
        null,
      ]);
    }
    await batchInsert(
      conn,
      'reviews',
      ['review_id', 'order_id', 'sku_id', 'rating_score', 'review_date', 'followup_status', 'admin_note'],
      reviewRows
    );

    // E3. review_tags
    const reviewTagSet = new Set();
    const reviewTagRows = [];
    for (const r of reviewsRaw) {
      const rid = cleanStr(r.review_id);
      if (!validReviewSet.has(rid)) continue;
      const tags = r.review_tags.split('|').map(cleanStr).filter(Boolean);
      for (const t of tags) {
        const key = `${rid}::${t}`;
        if (!reviewTagSet.has(key)) {
          reviewTagSet.add(key);
          reviewTagRows.push([rid, t]);
        }
      }
    }
    await batchInsert(conn, 'review_tags', ['review_id', 'review_tag'], reviewTagRows);

    // 4. Verification Report across all 17 tables
    console.log('\n=== ETL SEEDING SUMMARY (17 TABLES) ===');
    const tables = [
      'membership_tiers',
      'cities',
      'shops',
      'categories',
      'suppliers',
      'customers',
      'customer_phones',
      'customer_addresses',
      'warehouses',
      'supplier_warehouses',
      'products',
      'product_variants',
      'supplier_skus',
      'orders',
      'order_items',
      'reviews',
      'review_tags',
    ];
    for (const t of tables) {
      const [cntRows] = await conn.query(`SELECT COUNT(*) AS total FROM \`${t}\``);
      console.log(`${t.padEnd(22, ' ')} : ${cntRows[0].total} rows`);
    }
    const [syncCheck] = await conn.query(
      `SELECT COUNT(*) AS mismatch
       FROM product_variants pv
       JOIN (
         SELECT sku_id, SUM(warehouse_stock) AS total_wh_stock
         FROM supplier_skus
         GROUP BY sku_id
       ) agg ON agg.sku_id = pv.sku_id
       WHERE pv.variant_stock <> agg.total_wh_stock`
    );
    console.log(`Stock sync mismatch    : ${syncCheck[0].mismatch} rows`);
    const [multiWhCheck] = await conn.query(
      `SELECT sku_id, COUNT(DISTINCT warehouse_code) AS wh_count, SUM(warehouse_stock) AS total_stock
       FROM supplier_skus
       GROUP BY sku_id
       HAVING COUNT(DISTINCT warehouse_code) > 1`
    );
    console.log(`Multi-warehouse SKUs   : ${multiWhCheck.length} SKUs`);
    if (skippedReviews > 0) {
      console.log(`(Skipped ${skippedReviews} invalid reviews not matching order_items)`);
    }
    console.log('=== SEEDING COMPLETED SUCCESSFULLY ===');
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error('Seeding failed:', err);
  process.exit(1);
});
