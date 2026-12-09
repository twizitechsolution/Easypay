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
  console.log('=== Ekta Pay Re-Enabled Deposit & Admin Approve/Reject E2E Test ===');

  // 1. Admin Login
  const loginRes = await req('POST', '/api/admin/login', {
    username: 'admin@easypay.com',
    password: 'EasyPay@Admin2026'
  });
  assert(loginRes.status === 200 && loginRes.body.token, 'Admin login succeeds');
  const authHdr = { Authorization: 'Bearer ' + loginRes.body.token };

  // 2. Save original payment settings to restore after test
  const origRes = await req('GET', '/api/admin/payment-settings');
  assert(origRes.status === 200 && origRes.body.success, 'GET /api/admin/payment-settings returns 200');
  const origSettings = origRes.body.settings || {};

  // 3. Admin updates UPI ID & Bank account
  const testSettings = {
    upi: {
      ...(origSettings.upi || {}),
      accountHolder: 'Ekta Pay Private Limited',
      upiId: 'ektapay.test@icici',
      merchantTid: 'TID: 99887766'
    },
    bank: {
      ...(origSettings.bank || {}),
      accountHolder: 'Ekta Pay Private Limited',
      bankName: 'ICICI Bank',
      accountNumber: '123456789012',
      ifscCode: 'ICIC0000123',
      branch: 'Okhla Phase-1, New Delhi'
    }
  };
  const updRes = await req('POST', '/api/admin/payment-settings', testSettings, authHdr);
  assert(updRes.status === 200 && updRes.body.success, 'Admin updates UPI ID & Bank account');

  // 4. Verify GET /api/admin/payment-settings reflects updated UPI ID & Bank account
  const checkRes = await req('GET', '/api/admin/payment-settings');
  assert(checkRes.body.settings.upi.upiId === 'ektapay.test@icici', 'Public payment-settings returns Admin-updated UPI ID');
  assert(checkRes.body.settings.bank.accountNumber === '123456789012', 'Public payment-settings returns Admin-updated Bank account');

  // 5. Fresh user signs up (₹0 balance) & submits manual UTR deposit request
  const testMob = '9222333444';
  const signup = await req('POST', '/api/auth/signup', {
    name: 'Deposit Tester',
    mobile: testMob,
    email: 'deptest@ektapay.com',
    otp: '1234',
    mpin: '4321'
  });
  assert(signup.status === 200 && signup.body.user.walletBalance === 0, 'Fresh user created with ₹0 balance');
  const u = signup.body.user;

  const dep1 = await req('POST', '/api/deposit/request', {
    userId: u.id,
    userName: u.name,
    userMobile: u.mobile,
    amount: 1500,
    method: 'Instant UPI',
    utr: '412345678901'
  });
  assert(dep1.status === 200 && dep1.body.deposit && dep1.body.deposit.status === 'PENDING', 'Manual UTR deposit submitted as PENDING');

  const dep2 = await req('POST', '/api/deposit/request', {
    userId: u.id,
    userName: u.name,
    userMobile: u.mobile,
    amount: 500,
    method: 'UPI / QR',
    utr: '412345678902'
  });
  assert(dep2.status === 200 && dep2.body.deposit.status === 'PENDING', 'Second UTR deposit submitted for reject test');

  // 6. Admin lists deposit requests
  const listRes = await req('GET', '/api/admin/deposit-requests', null, authHdr);
  assert(listRes.status === 200 && Array.isArray(listRes.body.requests) && listRes.body.requests.length >= 2, 'Admin sees pending deposit requests');

  // 7. Admin approves first deposit -> wallet credited ₹1500 & user activated
  const appRes = await req('POST', '/api/admin/deposit-requests/approve', { id: dep1.body.deposit.id }, authHdr);
  assert(appRes.status === 200 && appRes.body.success && appRes.body.updatedWallet === 1500, `Admin approve credits ₹1,500 (wallet=${appRes.body.updatedWallet})`);

  // 8. Admin rejects second deposit -> wallet stays ₹1500
  const rejRes = await req('POST', '/api/admin/deposit-requests/reject', { id: dep2.body.deposit.id, reason: 'Invalid UTR test' }, authHdr);
  assert(rejRes.status === 200 && rejRes.body.success && rejRes.body.deposit.status === 'REJECTED', 'Admin reject marks deposit REJECTED');

  const userAfter = await req('GET', `/api/data?userId=${encodeURIComponent(u.id)}&mobile=${testMob}`);
  assert(userAfter.body.user.walletBalance === 1500 && userAfter.body.user.isActivated === true, 'User wallet is ₹1500 and account is ACTIVE');

  // 9. Restore original payment settings
  await req('POST', '/api/admin/payment-settings', origSettings, authHdr);
  console.log('ALL 11 DEPOSIT & ADMIN APPROVE/REJECT CHECKS PASSED!');
})();
