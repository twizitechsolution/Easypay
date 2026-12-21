'use strict';

const http = require('http');

function req(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({
      hostname: '127.0.0.1',
      port: 5000,
      path,
      method,
      headers: {
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
        ...headers
      }
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(raw || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, body: raw });
        }
      });
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

function assert(cond, msg) {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
  console.log('PASS:', msg);
}

(async () => {
  console.log('=== Ekta Pay v89 Full Wallet Enforcement, 50/50 FD Split & Interest-Level Income E2E ===');

  // 1. Admin Login
  const loginRes = await req('POST', '/api/admin/login', {
    username: 'admin@easypay.com',
    password: 'EasyPay@Admin2026'
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'Admin login succeeds');
  const authHdr = { Authorization: 'Bearer ' + loginRes.body.token };

  // 2. Fresh user L2 signs up under Sponsor EPY98808 with ₹0 balance
  const mob = '9333444555';
  const signup = await req('POST', '/api/auth/signup', {
    name: 'Level2 Tester',
    mobile: mob,
    email: 'l2@ektapay.com',
    referralCode: 'REF_EPY98808',
    otp: '1234',
    mpin: '4321'
  });
  assert(signup.status === 200 && signup.body.user.walletBalance === 0, 'New user starts with ₹0.00 wallet');
  const u = signup.body.user;

  // 3. Verify EVERY service rejects ₹0 wallet balance with HTTP 400
  const gc0 = await req('POST', '/api/buy-gift-card', { userId: u.id, userMobile: mob, cardId: 'amazon', denomination: 100 });
  assert(gc0.status === 400, `Gift Card rejected on ₹0 wallet (HTTP ${gc0.status})`);

  const rch0 = await req('POST', '/api/recharge', { userId: u.id, userMobile: mob, serviceType: 'Mobile', operator: 'Jio', number: '9876543210', amount: 299 });
  assert(rch0.status === 400, `Recharge rejected on ₹0 wallet (HTTP ${rch0.status})`);

  const rchExec0 = await req('POST', '/api/recharge/execute', { userId: u.id, userMobile: mob, serviceType: 'Mobile', operatorCode: 'JIO', number: '9876543210', amount: 299 });
  assert(rchExec0.status === 400, `A1Topup Recharge Execute rejected on ₹0 wallet (HTTP ${rchExec0.status})`);

  const upi0 = await req('POST', '/api/upi/send', { userId: u.id, userMobile: mob, recipient: 'test@upi', amount: 100 });
  assert(upi0.status === 400, `UPI Send rejected on ₹0 wallet (HTTP ${upi0.status})`);

  const p2p0 = await req('POST', '/api/p2p/transfer', { userId: u.id, userMobile: mob, recipientQuery: 'EPY98808', amount: 100, pin: '4321' });
  assert(p2p0.status === 400, `P2P Transfer rejected on ₹0 wallet (HTTP ${p2p0.status})`);

  const tx0 = await req('POST', '/api/wallet/transact', { userId: u.id, userMobile: mob, type: 'SHOPPING', amount: 500, title: 'Test Order' });
  assert(tx0.status === 400, `Universal Wallet Transact rejected on ₹0 wallet (HTTP ${tx0.status})`);

  const ord0 = await req('POST', '/api/orders/create', { userId: u.id, userMobile: mob, paymentMethod: 'Ekta Pay Wallet', total: 499, items: [{ title: 'Test', price: 499 }] });
  assert(ord0.status === 400, `Mall Order (Wallet) rejected on ₹0 wallet (HTTP ${ord0.status})`);

  const inv0 = await req('POST', '/api/invest/book', { userId: u.id, userMobile: mob, amount: 1000, tenureMonths: 6 });
  assert(inv0.status === 400, `Invest Book rejected on ₹0 wallet (HTTP ${inv0.status})`);

  // 4. Submit ₹1,000 deposit and Admin Approve -> 50% Wallet (₹500) + 50% Locked 6M FD (₹500) + First Deposit Bonus to EPY98808
  const dep = await req('POST', '/api/deposit/request', {
    userId: u.id,
    userName: u.name,
    userMobile: mob,
    amount: 1000,
    method: 'Instant UPI',
    utr: '512345678901'
  });
  assert(dep.status === 200 && dep.body.deposit.status === 'PENDING', 'Deposit ₹1,000 submitted as PENDING');

  const appRes = await req('POST', '/api/admin/deposit-requests/approve', { id: dep.body.deposit.id }, authHdr);
  assert(appRes.status === 200 && appRes.body.success, 'Admin approves ₹1,000 deposit');
  assert(appRes.body.walletCredit === 500, `50% credited to wallet: ₹${appRes.body.walletCredit}`);
  assert(appRes.body.updatedWallet === 500, `User walletBalance is ₹500 (got ${appRes.body.updatedWallet})`);
  assert(appRes.body.fdBooked && appRes.body.fdBooked.principal === 500 && appRes.body.fdBooked.tenureMonths === 6 && appRes.body.fdBooked.locked === true, '50% auto-booked as 6-Month Locked FD (₹500)');

  // Verify sponsor EPY98808 got ONLY First Deposit Bonus (5% of 1000 = ₹50)
  const spAfterDep = await req('GET', '/api/data?userId=EPY98808');
  assert(spAfterDep.body.user.walletBalance === 50, `Sponsor EPY98808 received ₹50 First Deposit Bonus (got ₹${spAfterDep.body.user.walletBalance})`);
  const spLevelTxnsBefore = (spAfterDep.body.transactions || []).filter(t => t.category === 'Level Income');
  assert(spLevelTxnsBefore.length === 0, 'Zero 10-level commissions paid on deposit/invest principal');

  // 5. Trigger Daily Interest Credit -> User receives daily interest + Sponsor receives Level 1 % on Daily Interest!
  const intRes = await req('POST', '/api/investments/credit-daily-interest', {}, authHdr);
  assert(intRes.status === 200 && intRes.body.credited === true, 'Daily interest credited to user wallet');

  const uAfterInt = await req('GET', `/api/data?userId=${encodeURIComponent(u.id)}&mobile=${mob}`);
  const dailyInterest = appRes.body.fdBooked.dailyPayout;
  assert(uAfterInt.body.user.walletBalance > 500, `User wallet increased by daily interest ₹${dailyInterest} (now ₹${uAfterInt.body.user.walletBalance})`);

  const spAfterInt = await req('GET', '/api/data?userId=EPY98808');
  const spLevelTxnsAfter = (spAfterInt.body.transactions || []).filter(t => t.category === 'Level Income');
  assert(spLevelTxnsAfter.length === 1, 'Sponsor received Level 1 commission on Daily Interest credit');
  assert(spAfterInt.body.user.walletBalance > 50, `Sponsor wallet increased from ₹50 to ₹${spAfterInt.body.user.walletBalance} via daily interest commission`);

  // 6. Verify user CANNOT spend > ₹500 wallet (e.g. ₹600), CAN spend within ₹500 wallet (e.g. ₹100)
  const overSpend = await req('POST', '/api/wallet/transact', { userId: u.id, userMobile: mob, type: 'SHOPPING', amount: 600, title: 'Over Wallet' });
  assert(overSpend.status === 400, 'Spend > 50% wallet share (₹600) rejected with 400');

  const okSpend = await req('POST', '/api/wallet/transact', { userId: u.id, userMobile: mob, type: 'RECHARGE', amount: 100, title: 'Jio ₹100' });
  assert(okSpend.status === 200 && okSpend.body.success, 'Spend within 50% wallet share (₹100) succeeds');

  console.log('ALL 19 E2E CHECKS PASSED!');
})();
