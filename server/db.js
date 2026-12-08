'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const ENV_PATH = path.join(ROOT_DIR, '.env');
const DB_PATH = path.join(__dirname, 'db.json');
const TMP_DB_PATH = path.join('/tmp', 'db.json');

// Lightweight zero-dependency .env loader (does not override already-set process.env keys)
function loadEnvFile() {
  try {
    if (!fs.existsSync(ENV_PATH)) return;
    const lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.warn('[DB] .env load skipped:', err.message);
  }
}

loadEnvFile();

let mysql = null;
try {
  mysql = require('mysql2/promise');
} catch (err) {
  mysql = null;
}

let defaultDbData = {};
try {
  defaultDbData = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
} catch (err) {
  defaultDbData = {};
}

function getDbFilePath() {
  if (process.env.VERCEL) {
    if (!fs.existsSync(TMP_DB_PATH)) {
      try {
        const seed = fs.existsSync(DB_PATH)
          ? fs.readFileSync(DB_PATH, 'utf8')
          : JSON.stringify(defaultDbData, null, 2);
        fs.writeFileSync(TMP_DB_PATH, seed, 'utf8');
      } catch (err) {
        console.error('[DB] Failed to seed /tmp/db.json:', err.message);
      }
    }
    return TMP_DB_PATH;
  }
  return DB_PATH;
}

function readJsonFallback() {
  try {
    const target = getDbFilePath();
    if (fs.existsSync(target)) {
      return JSON.parse(fs.readFileSync(target, 'utf8'));
    }
    if (fs.existsSync(DB_PATH)) {
      return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    }
  } catch (err) {
    console.error('[DB] JSON read error:', err.message);
  }
  return JSON.parse(JSON.stringify(defaultDbData || {}));
}

function writeJsonFallback(data) {
  try {
    const target = getDbFilePath();
    fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('[DB] JSON write error:', err.message);
  }
}

let pool = null;
let mysqlReady = false;
let memoryCache = null;
let lastMysqlError = null;
let syncChain = Promise.resolve();

function hasMysqlConfig() {
  return Boolean(
    mysql &&
    (process.env.MYSQL_URL || (process.env.MYSQL_HOST && process.env.MYSQL_USER && process.env.MYSQL_DATABASE))
  );
}

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS app_kv_store (
    state_key VARCHAR(64) NOT NULL PRIMARY KEY,
    state_json LONGTEXT NOT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(32) NOT NULL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    mobile VARCHAR(24) NOT NULL UNIQUE,
    email VARCHAR(190) DEFAULT '',
    state VARCHAR(80) DEFAULT '',
    city VARCHAR(80) DEFAULT '',
    referral_code VARCHAR(48) NOT NULL UNIQUE,
    referred_by VARCHAR(32) DEFAULT 'SYSTEM',
    wallet_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    cashback_earned DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    daily_interest_wallet DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    referral_earnings DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    reward_points INT NOT NULL DEFAULT 0,
    is_activated TINYINT(1) NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'INACTIVE',
    pay_id VARCHAR(120) DEFAULT '',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_mobile (mobile),
    INDEX idx_users_referred_by (referred_by)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS transactions (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    type VARCHAR(32) NOT NULL,
    category VARCHAR(64) DEFAULT '',
    title VARCHAR(255) DEFAULT '',
    amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'SUCCESS',
    utr VARCHAR(128) DEFAULT '',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_txn_user_id (user_id),
    INDEX idx_txn_created (created_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS investments (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    plan_name VARCHAR(160) DEFAULT '',
    principal DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    daily_payout DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    total_interest_credited DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_inv_user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS deposit_requests (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    utr VARCHAR(128) DEFAULT '',
    method VARCHAR(48) DEFAULT '',
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_dep_user_id (user_id),
    INDEX idx_dep_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS withdrawal_requests (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_wd_user_id (user_id),
    INDEX idx_wd_status (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS orders (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    total_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'PLACED',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_ord_user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS vouchers (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    user_id VARCHAR(32) NOT NULL,
    user_mobile VARCHAR(24) DEFAULT '',
    brand VARCHAR(120) DEFAULT '',
    amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    raw_json LONGTEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_vch_user_id (user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
];

function toMysqlDate(val) {
  const d = val ? new Date(val) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 19).replace('T', ' ');
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

async function syncSnapshotToMysql(data) {
  if (!pool || !mysqlReady) return;
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    await conn.query(
      'REPLACE INTO app_kv_store (state_key, state_json) VALUES (?, ?)',
      ['main_db', JSON.stringify(data)]
    );

    // Sync users
    await conn.query('DELETE FROM users');
    const users = Array.isArray(data.users) ? data.users : [];
    for (const u of users) {
      if (!u || !u.id) continue;
      await conn.query(
        `REPLACE INTO users
          (id, name, mobile, email, state, city, referral_code, referred_by,
           wallet_balance, cashback_earned, daily_interest_wallet, referral_earnings,
           reward_points, is_activated, status, pay_id, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(u.id).slice(0, 32),
          String(u.name || 'User').slice(0, 160),
          String(u.mobile || '').slice(0, 24),
          String(u.email || '').slice(0, 190),
          String(u.state || '').slice(0, 80),
          String(u.city || '').slice(0, 80),
          String(u.referralCode || ('REF_' + u.id)).slice(0, 48),
          String(u.referredBy || 'SYSTEM').slice(0, 32),
          Number(u.walletBalance || 0),
          Number(u.cashbackEarned || 0),
          Number(u.dailyInterestWallet || 0),
          Number(u.referralEarnings || 0),
          parseInt(u.rewardPoints || 0, 10) || 0,
          u.isActivated || u.status === 'ACTIVE' ? 1 : 0,
          String(u.status || (u.isActivated ? 'ACTIVE' : 'INACTIVE')).slice(0, 24),
          String(u.payId || '').slice(0, 120),
          JSON.stringify(u),
          toMysqlDate(u.createdAt)
        ]
      );
    }

    // Sync transactions
    await conn.query('DELETE FROM transactions');
    const txns = Array.isArray(data.transactions) ? data.transactions : [];
    for (const t of txns) {
      if (!t || !t.id) continue;
      await conn.query(
        `REPLACE INTO transactions
          (id, user_id, user_mobile, type, category, title, amount, status, utr, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(t.id).slice(0, 64),
          String(t.userId || '').slice(0, 32),
          String(t.userMobile || t.mobile || '').slice(0, 24),
          String(t.type || 'DEBIT').slice(0, 32),
          String(t.category || '').slice(0, 64),
          String(t.title || '').slice(0, 255),
          Number(t.amount || 0),
          String(t.status || 'SUCCESS').slice(0, 32),
          String(t.utr || t.reference || '').slice(0, 128),
          JSON.stringify(t),
          toMysqlDate(t.timestamp || t.date)
        ]
      );
    }

    // Sync investments
    await conn.query('DELETE FROM investments');
    const invs = Array.isArray(data.investments) ? data.investments : [];
    for (const inv of invs) {
      if (!inv || !inv.id) continue;
      await conn.query(
        `REPLACE INTO investments
          (id, user_id, user_mobile, plan_name, principal, daily_payout, total_interest_credited, status, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(inv.id).slice(0, 64),
          String(inv.userId || '').slice(0, 32),
          String(inv.userMobile || '').slice(0, 24),
          String(inv.planName || inv.institution || '').slice(0, 160),
          Number(inv.principal || 0),
          Number(inv.dailyPayout || 0),
          Number(inv.totalInterestCredited || 0),
          String(inv.status || 'ACTIVE').slice(0, 32),
          JSON.stringify(inv),
          toMysqlDate(inv.createdAt || inv.startDate)
        ]
      );
    }

    // Sync deposit requests
    await conn.query('DELETE FROM deposit_requests');
    const deps = Array.isArray(data.depositRequests) ? data.depositRequests : [];
    for (const dep of deps) {
      if (!dep || !dep.id) continue;
      await conn.query(
        `REPLACE INTO deposit_requests
          (id, user_id, user_mobile, amount, utr, method, status, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(dep.id).slice(0, 64),
          String(dep.userId || '').slice(0, 32),
          String(dep.userMobile || dep.mobile || '').slice(0, 24),
          Number(dep.amount || 0),
          String(dep.utr || '').slice(0, 128),
          String(dep.method || '').slice(0, 48),
          String(dep.status || 'PENDING').slice(0, 32),
          JSON.stringify(dep),
          toMysqlDate(dep.createdAt)
        ]
      );
    }

    // Sync withdrawal requests
    await conn.query('DELETE FROM withdrawal_requests');
    const wds = Array.isArray(data.withdrawalRequests) ? data.withdrawalRequests : [];
    for (const wd of wds) {
      if (!wd || !wd.id) continue;
      await conn.query(
        `REPLACE INTO withdrawal_requests
          (id, user_id, user_mobile, amount, status, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          String(wd.id).slice(0, 64),
          String(wd.userId || '').slice(0, 32),
          String(wd.userMobile || wd.mobile || '').slice(0, 24),
          Number(wd.amount || 0),
          String(wd.status || 'PENDING').slice(0, 32),
          JSON.stringify(wd),
          toMysqlDate(wd.createdAt)
        ]
      );
    }

    // Sync orders
    await conn.query('DELETE FROM orders');
    const orders = Array.isArray(data.orders) ? data.orders : [];
    for (const ord of orders) {
      if (!ord || !ord.id) continue;
      await conn.query(
        `REPLACE INTO orders
          (id, user_id, user_mobile, total_amount, status, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          String(ord.id).slice(0, 64),
          String(ord.userId || '').slice(0, 32),
          String(ord.userMobile || ord.mobile || '').slice(0, 24),
          Number(ord.total || ord.amount || 0),
          String(ord.status || 'PLACED').slice(0, 32),
          JSON.stringify(ord),
          toMysqlDate(ord.createdAt || ord.date)
        ]
      );
    }

    // Sync vouchers
    await conn.query('DELETE FROM vouchers');
    const vchs = Array.isArray(data.vouchers) ? data.vouchers : [];
    for (const v of vchs) {
      if (!v || !v.id) continue;
      await conn.query(
        `REPLACE INTO vouchers
          (id, user_id, user_mobile, brand, amount, status, raw_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(v.id).slice(0, 64),
          String(v.userId || '').slice(0, 32),
          String(v.userMobile || v.mobile || '').slice(0, 24),
          String(v.brand || v.title || '').slice(0, 120),
          Number(v.amount || v.value || 0),
          String(v.status || 'ACTIVE').slice(0, 32),
          JSON.stringify(v),
          toMysqlDate(v.createdAt || v.date)
        ]
      );
    }

    await conn.commit();
  } catch (err) {
    try { await conn.rollback(); } catch (_) {}
    lastMysqlError = err.message;
    console.error('[DB] MySQL sync error:', err.message);
  } finally {
    conn.release();
  }
}

async function initDb() {
  if (memoryCache === null) {
    memoryCache = readJsonFallback();
  }

  if (!hasMysqlConfig()) {
    return {
      engine: 'json',
      mysqlConfigured: false,
      mysqlConnected: false,
      reason: 'MYSQL_HOST / MYSQL_USER / MYSQL_DATABASE not configured in .env'
    };
  }

  try {
    pool = process.env.MYSQL_URL
      ? mysql.createPool(process.env.MYSQL_URL)
      : mysql.createPool({
          host: process.env.MYSQL_HOST || '127.0.0.1',
          port: Number(process.env.MYSQL_PORT || 3306),
          user: process.env.MYSQL_USER,
          password: process.env.MYSQL_PASSWORD || '',
          database: process.env.MYSQL_DATABASE,
          waitForConnections: true,
          connectionLimit: 10,
          queueLimit: 0,
          charset: 'utf8mb4'
        });

    for (const ddl of SCHEMA_STATEMENTS) {
      await pool.query(ddl);
    }

    mysqlReady = true;
    lastMysqlError = null;

    const [rows] = await pool.query('SELECT state_json FROM app_kv_store WHERE state_key = ? LIMIT 1', ['main_db']);
    if (rows && rows.length > 0 && rows[0].state_json) {
      memoryCache = JSON.parse(rows[0].state_json);
      if (process.env.DB_JSON_BACKUP !== 'false') {
        writeJsonFallback(memoryCache);
      }
      console.log(`[DB] Connected to dedicated MySQL (${process.env.MYSQL_DATABASE}) and loaded live state.`);
    } else {
      await syncSnapshotToMysql(memoryCache);
      console.log(`[DB] Connected to dedicated MySQL (${process.env.MYSQL_DATABASE}) and seeded initial state.`);
    }

    return {
      engine: 'mysql',
      mysqlConfigured: true,
      mysqlConnected: true,
      database: process.env.MYSQL_DATABASE
    };
  } catch (err) {
    mysqlReady = false;
    lastMysqlError = err.message;
    console.error('[DB] MySQL connection failed, falling back to JSON:', err.message);
    return {
      engine: 'json-fallback',
      mysqlConfigured: true,
      mysqlConnected: false,
      error: err.message
    };
  }
}

function readDb() {
  if (memoryCache !== null) {
    return JSON.parse(JSON.stringify(memoryCache));
  }
  const fallback = readJsonFallback();
  memoryCache = JSON.parse(JSON.stringify(fallback));
  return fallback;
}

function writeDb(data) {
  memoryCache = JSON.parse(JSON.stringify(data || {}));
  if (process.env.DB_JSON_BACKUP !== 'false') {
    writeJsonFallback(memoryCache);
  }
  if (pool && mysqlReady) {
    const snapshot = JSON.parse(JSON.stringify(memoryCache));
    syncChain = syncChain
      .then(() => syncSnapshotToMysql(snapshot))
      .catch(err => {
        lastMysqlError = err.message;
        console.error('[DB] Queued MySQL sync failed:', err.message);
      });
  }
}

async function flushDb() {
  await syncChain;
}

function getDbStatus() {
  return {
    engine: mysqlReady ? 'mysql' : 'json',
    mysqlConfigured: hasMysqlConfig(),
    mysqlConnected: mysqlReady,
    database: process.env.MYSQL_DATABASE || null,
    host: process.env.MYSQL_HOST || null,
    lastError: lastMysqlError
  };
}

module.exports = {
  initDb,
  readDb,
  writeDb,
  flushDb,
  getDbStatus,
  getDbFilePath,
  syncSnapshotToMysql
};
