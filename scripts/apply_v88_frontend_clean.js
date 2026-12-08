'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP_PATH = path.join(__dirname, '..', 'public', 'app.html');
const INDEX_PATH = path.join(__dirname, '..', 'public', 'index.html');

let html = fs.readFileSync(APP_PATH, 'utf8');

// 1. Clean initial appData JSON block
const marker = '    let appData = {';
const startIdx = html.indexOf(marker);
if (startIdx === -1) throw new Error('Could not find let appData = { in public/app.html');

const jsonStart = html.indexOf('{', startIdx);
let depth = 0;
let inStr = false;
let esc = false;
let jsonEnd = -1;
for (let i = jsonStart; i < html.length; i++) {
  const ch = html[i];
  if (inStr) {
    if (esc) { esc = false; }
    else if (ch === '\\') { esc = true; }
    else if (ch === '"') { inStr = false; }
  } else {
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        jsonEnd = i + 1;
        break;
      }
    }
  }
}
if (jsonEnd === -1) throw new Error('Could not find end of appData JSON object');

const rawJson = html.slice(jsonStart, jsonEnd);
const appDataObj = JSON.parse(rawJson);

appDataObj.savedBanks = [];
appDataObj.analytics = {
  totalGmv: 0,
  totalUsers: 0,
  giftCardsSold: 0,
  rechargesDone: 0,
  platformCommissionEarned: 0
};
appDataObj.user = {
  id: '',
  firstName: 'User',
  middleName: '',
  lastName: '',
  name: 'Ekta Pay User',
  mobile: '',
  maskedMobile: '',
  email: '',
  emailVerified: false,
  pincode: '',
  payId: '',
  walletBalance: 0,
  cashbackEarned: 0,
  dailyInterestWallet: 0,
  dailyPayoutRate: 0,
  rewardPoints: 0,
  securityPin: '1234',
  bankName: '',
  bankAccountMasked: ''
};
appDataObj.transactions = [];
appDataObj.investments = [];
appDataObj.vouchers = [];
appDataObj.orders = [];
appDataObj.users = [];
appDataObj.depositRequests = [];
appDataObj.withdrawalRequests = [];
if ('investmentWorth' in appDataObj) appDataObj.investmentWorth = 0;

const cleanJson = JSON.stringify(appDataObj, null, 2);
html = html.slice(0, jsonStart) + cleanJson + html.slice(jsonEnd);
console.log('✓ Cleaned initial appData object (zero demo balances, zero demo orders/investments/transactions/vouchers/users)');

// 2. Replace falsy-zero fallbacks & hardcoded demo balances in JS & HTML
const replacements = [
  ['all || 5234.13 falsy-zero fallbacks (3 places)', 'const bal = (appData.user && appData.user.walletBalance) || 5234.13;', 'const bal = Number((appData.user && appData.user.walletBalance) || 0);'],
  ['updateWalletDisplay fallback', ': 5234.13;', ': 0;'],
  ['showInlinePinPaymentSuccess fallback', '(appData.user.walletBalance || 5000)', 'Number(appData.user.walletBalance || 0)'],
  ['renderUserDisplays Object.assign', 'appData.user = Object.assign(appData.user || {}, u);', 'appData.user = Object.assign({}, u);'],
  ['renderUserDisplays mobile fallback', "const mobile = u.mobile || '7013893165';", "const mobile = u.mobile || '';"],
  ['checkoutWalletBalanceLabel HTML', 'id="checkoutWalletBalanceLabel" style="color: #16A34A;">₹24,500.00</strong>', 'id="checkoutWalletBalanceLabel" style="color: #16A34A;">₹0.00</strong>'],
  ['enterPayAvailableBalance HTML', 'id="enterPayAvailableBalance">₹24,500.00</strong>', 'id="enterPayAvailableBalance">₹0.00</strong>'],
  ['modalWalletBalanceDisplay HTML', 'id="modalWalletBalanceDisplay">Available: ₹5,234.13</div>', 'id="modalWalletBalanceDisplay">Available: ₹0.00</div>']
];

for (const [label, target, repl] of replacements) {
  if (!html.includes(target)) {
    throw new Error(`Target not found for [${label}]`);
  }
  html = html.split(target).join(repl);
  console.log(`✓ Patched: ${label}`);
}

// Validate inline <script> blocks with vm.Script
const scriptMatches = [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
let checked = 0;
for (const m of scriptMatches) {
  if (!m[0].toLowerCase().includes('src=')) {
    new vm.Script(m[1]);
    checked++;
  }
}
console.log(`✓ Validated ${checked} inline <script> blocks via vm.Script`);

fs.writeFileSync(APP_PATH, html, 'utf8');
fs.writeFileSync(INDEX_PATH, html, 'utf8');
console.log('✓ Synced public/app.html and public/index.html byte-identically.');
