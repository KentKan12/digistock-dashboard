import mysql from 'mysql2/promise';
import { hashPassword } from './auth';

function getPoolConfig() {
  const useSsl = String(process.env.DB_SSL || 'true').toLowerCase() === 'true';
  return {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 4000),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'digitech_erd',
    connectionLimit: 1,
    maxIdle: 1,
    enableKeepAlive: true,
    waitForConnections: true,
    queueLimit: 0,
    ssl: useSsl
      ? {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true,
        }
      : undefined,
  };
}

export function getPool() {
  if (!globalThis.__digistockDbPool) {
    globalThis.__digistockDbPool = mysql.createPool(getPoolConfig());
  }
  return globalThis.__digistockDbPool;
}

export async function query(sql, params = []) {
  const pool = getPool();
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function withTransaction(callback) {
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // ignore rollback error
    }
    throw err;
  } finally {
    conn.release();
  }
}

export async function ensureAdminUsersTable() {
  if (globalThis.__digistockAdminUsersReady) return;

  await query(
    `CREATE TABLE IF NOT EXISTS admin_users (
       admin_id INT NOT NULL AUTO_INCREMENT,
       full_name VARCHAR(100) NOT NULL,
       email VARCHAR(100) NOT NULL,
       password_hash VARCHAR(255) NOT NULL,
       role VARCHAR(60) NOT NULL DEFAULT 'Admin Operasional & Inventaris',
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       PRIMARY KEY (admin_id),
       UNIQUE KEY uq_admin_users_email (email)
     )`
  );

  // Seed default admin account if not yet present
  const defaultEmail = (process.env.ADMIN_EMAIL || 'hanshen@digistock.com').trim().toLowerCase();
  const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const defaultName = process.env.ADMIN_NAME || 'Hanshen';

  const existing = await query('SELECT admin_id FROM admin_users WHERE email = ?', [defaultEmail]);
  if (existing.length === 0) {
    await query(
      `INSERT IGNORE INTO admin_users (full_name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [defaultName, defaultEmail, hashPassword(defaultPassword), 'Admin Operasional & Inventaris']
    );
  }

  globalThis.__digistockAdminUsersReady = true;
}

export async function ensureReviewFollowupColumns() {
  if (globalThis.__digistockReviewColsReady) return;
  const dbName = process.env.DB_NAME || 'digitech_erd';
  const cols = await query(
    `SELECT COLUMN_NAME
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'reviews'`,
    [dbName]
  );
  const existing = new Set(cols.map((c) => c.COLUMN_NAME));
  if (!existing.has('followup_status')) {
    await query(
      `ALTER TABLE reviews ADD COLUMN followup_status VARCHAR(40) NOT NULL DEFAULT 'Belum Ditindaklanjuti'`
    );
  } else {
    // Expand column width safely if needed and set default to Indonesian status
    await query(
      `ALTER TABLE reviews MODIFY COLUMN followup_status VARCHAR(40) NOT NULL DEFAULT 'Belum Ditindaklanjuti'`
    );
  }
  if (!existing.has('admin_note')) {
    await query(`ALTER TABLE reviews ADD COLUMN admin_note TEXT NULL`);
  }

  // Normalize any legacy English status labels to Indonesian business labels
  await query(
    `UPDATE reviews SET followup_status = 'Belum Ditindaklanjuti' WHERE followup_status = 'Open' OR followup_status = ''`
  );
  await query(
    `UPDATE reviews SET followup_status = 'Sedang Diproses' WHERE followup_status = 'In Progress'`
  );
  await query(
    `UPDATE reviews SET followup_status = 'Selesai' WHERE followup_status = 'Resolved'`
  );

  globalThis.__digistockReviewColsReady = true;
}

export async function syncVariantStockFromWarehouses(conn, skuId) {
  const [rows] = await conn.query(
    `SELECT COUNT(*) AS cnt, COALESCE(SUM(warehouse_stock), 0) AS total_stock
     FROM supplier_skus
     WHERE sku_id = ?`,
    [skuId]
  );
  const cnt = Number(rows[0]?.cnt || 0);
  const totalStock = Number(rows[0]?.total_stock || 0);
  if (cnt > 0) {
    await conn.query('UPDATE product_variants SET variant_stock = ? WHERE sku_id = ?', [
      totalStock,
      skuId,
    ]);
    return { synced: true, total_stock: totalStock, mapping_count: cnt };
  }
  return { synced: false, total_stock: null, mapping_count: 0 };
}
