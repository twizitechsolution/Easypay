'use strict';

const fs = require('fs');
const path = require('path');
const db = require('../server/db');

(async () => {
  console.log('=== Ekta Pay MySQL Migration & Sync ===');
  const status = await db.initDb();
  console.log('Initial DB status:', status);
  if (!status.mysqlConnected) {
    console.error('ERROR: MySQL is not connected. Please configure .env with MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, MYSQL_DATABASE.');
    process.exit(1);
  }
  const dbPath = path.join(__dirname, '..', 'server', 'db.json');
  const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  await db.syncSnapshotToMysql(raw);
  await db.flushDb();
  console.log('SUCCESS: Synced server/db.json into dedicated MySQL database:', status.database);
  console.log(`Users: ${(raw.users || []).length}, Transactions: ${(raw.transactions || []).length}, Investments: ${(raw.investments || []).length}`);
  process.exit(0);
})();
