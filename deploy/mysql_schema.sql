-- Ekta Pay Dedicated Production MySQL Schema
-- Run automatically by server/db.js on startup, or manually via aaPanel phpMyAdmin / mysql CLI

CREATE DATABASE IF NOT EXISTS ektapay_prod
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ektapay_prod;

-- Atomic JSON state snapshot for system settings, catalogs, adminAuth & real-time recovery
CREATE TABLE IF NOT EXISTS app_kv_store (
  state_key VARCHAR(64) NOT NULL PRIMARY KEY,
  state_json LONGTEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Registered Users (Strict per-user isolation, 0.00 default wallet)
CREATE TABLE IF NOT EXISTS users (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ledger Transactions
CREATE TABLE IF NOT EXISTS transactions (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User Investments
CREATE TABLE IF NOT EXISTS investments (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Deposit Requests
CREATE TABLE IF NOT EXISTS deposit_requests (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Withdrawal Requests
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(32) NOT NULL,
  user_mobile VARCHAR(24) DEFAULT '',
  amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  raw_json LONGTEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_wd_user_id (user_id),
  INDEX idx_wd_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mall Orders
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(32) NOT NULL,
  user_mobile VARCHAR(24) DEFAULT '',
  total_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(32) NOT NULL DEFAULT 'PLACED',
  raw_json LONGTEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ord_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Purchased Gift Card Vouchers
CREATE TABLE IF NOT EXISTS vouchers (
  id VARCHAR(64) NOT NULL PRIMARY KEY,
  user_id VARCHAR(32) NOT NULL,
  user_mobile VARCHAR(24) DEFAULT '',
  brand VARCHAR(120) DEFAULT '',
  amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  raw_json LONGTEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vch_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
