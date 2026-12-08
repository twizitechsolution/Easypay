'use strict';

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', 'server', 'db.json');
const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

const prevUsersCount = Array.isArray(db.users) ? db.users.length : 0;
const prevTxnsCount = Array.isArray(db.transactions) ? db.transactions.length : 0;
const prevInvsCount = Array.isArray(db.investments) ? db.investments.length : 0;
const prevOrdersCount = Array.isArray(db.orders) ? db.orders.length : 0;

// Keep 1 single clean master ID (EPY98808) with 0.00 balance and zero demo history
const masterUser = {
  id: 'EPY98808',
  username: 'ep_master_8808',
  firstName: 'Nirod',
  middleName: '',
  lastName: 'Behera',
  name: 'Nirod Behera',
  mobile: '9876548808',
  maskedMobile: 'xxxxxx8808',
  email: 'support@ektapay.com',
  emailVerified: true,
  state: 'Delhi',
  city: 'New Delhi',
  mpin: '1234',
  securityPin: '1234',
  password: '',
  referralCode: 'REF_EPY98808',
  referredBy: 'SYSTEM',
  referralEarnings: 0,
  firstDepositBonusPaid: false,
  isActivated: false,
  status: 'INACTIVE',
  walletBalance: 0.00,
  cashbackEarned: 0.00,
  dailyInterestWallet: 0.00,
  dailyPayoutRate: 0,
  rewardPoints: 0,
  payId: '9876548808@ektapay',
  createdAt: new Date().toISOString()
};

db.users = [masterUser];
db.user = { ...masterUser };
db.transactions = [];
db.investments = [];
db.orders = [];
db.vouchers = [];
db.depositRequests = [];
db.withdrawalRequests = [];
db.notifications = [];
db.savedBanks = [];
if (db.luckyDraw && Array.isArray(db.luckyDraw.tickets)) {
  db.luckyDraw.tickets = [];
}
db.analytics = {
  totalUsers: 1,
  totalTransactions: 0,
  totalGmv: 0,
  platformCommissionEarned: 0,
  rechargesDone: 0,
  giftCardsSold: 0,
  shoppingDone: 0,
  p2pDone: 0
};

fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
console.log(`✓ Reset DB to 1 clean master ID (${masterUser.id} / ${masterUser.mobile}) with ₹0.00 balance.`);
console.log(`  Cleared: ${prevUsersCount} users -> 1, ${prevTxnsCount} txns -> 0, ${prevInvsCount} investments -> 0, ${prevOrdersCount} orders -> 0`);
