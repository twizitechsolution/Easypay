'use strict';

const http = require('http');

function req(method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: '127.0.0.1',
      port: 5000,
      path,
      method,
      headers: {
        ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}),
        ...headers
      }
    };
    const r = http.request(opts, res => {
      let buf = '';
      res.on('data', c => (buf += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(buf || '{}') });
        } catch (e) {
          resolve({ status: res.statusCode, body: buf });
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
  console.log('=== Ekta Pay v88 Production & Zero-Demo Verification ===');

  // 1. Fresh user signup -> must get ₹0 balance, unique ID & username, zero transactions
  const testMob = '9111222333';
  const signupRes = await req('POST', '/api/auth/signup', {
    name: 'Audit Test User',
    mobile: testMob,
    email: 'audittest@ektapay.com',
    otp: '1234',
    mpin: '4321'
  });
  assert(signupRes.status === 200 && signupRes.body.success, 'Fresh signup succeeds');
  const u = signupRes.body.user;
  assert(u && u.id && u.id.startsWith('EPY'), `Generated fresh unique ID: ${u && u.id}`);
  assert(u && u.username && u.username.startsWith('ep_'), `Generated fresh unique username: ${u && u.username}`);
  assert(u.walletBalance === 0, `New user walletBalance is ₹0 (got ${u.walletBalance})`);
  assert(u.cashbackEarned === 0, `New user cashbackEarned is ₹0 (got ${u.cashbackEarned})`);
  assert(u.rewardPoints === 0, `New user rewardPoints is 0 (got ${u.rewardPoints})`);
  assert(u.isActivated === false && u.status === 'INACTIVE', 'New user starts INACTIVE until deposit/activation');

  // 2. Scoped /api/data for new user -> strictly empty arrays & ₹0
  const dataRes = await req('GET', `/api/data?userId=${encodeURIComponent(u.id)}&mobile=${testMob}`);
  assert(dataRes.status === 200, 'GET /api/data for new user returns 200');
  assert(dataRes.body.user && dataRes.body.user.walletBalance === 0, 'GET /api/data user walletBalance === 0');
  assert(Array.isArray(dataRes.body.transactions) && dataRes.body.transactions.length === 0, 'New user has 0 transactions');
  assert(Array.isArray(dataRes.body.investments) && dataRes.body.investments.length === 0, 'New user has 0 investments');
  assert(Array.isArray(dataRes.body.orders) && dataRes.body.orders.length === 0, 'New user has 0 orders');
  assert(Array.isArray(dataRes.body.vouchers) && dataRes.body.vouchers.length === 0, 'New user has 0 vouchers');

  // 3. Unknown userId /api/data -> user === null (no global data.user leak!)
  const unknownRes = await req('GET', '/api/data?userId=EPY_DOES_NOT_EXIST');
  assert(unknownRes.status === 200 && unknownRes.body.user === null, 'Unknown userId returns user: null (zero data leak)');

  // 4. Unauthenticated /api/wallet/add -> 403 blocked
  const addRes = await req('POST', '/api/wallet/add', { amount: 25000 });
  assert(addRes.status === 403, `Unauthenticated /api/wallet/add blocked with 403 (got ${addRes.status})`);

  // 5. Unauthenticated /api/investments/credit-daily-interest -> 403 blocked
  const intRes = await req('POST', '/api/investments/credit-daily-interest', {});
  assert(intRes.status === 403, `Unauthenticated /api/investments/credit-daily-interest blocked with 403 (got ${intRes.status})`);

  // 6. Recharge on ₹0 user -> 400 Insufficient wallet balance
  const rchRes = await req('POST', '/api/recharge', {
    userId: u.id,
    userMobile: testMob,
    serviceType: 'Mobile',
    operator: 'Jio',
    number: '9876543210',
    amount: 299
  });
  assert(rchRes.status === 400, `Recharge on ₹0 user rejected with 400 (got ${rchRes.status})`);

  // 7. Lookup nonexistent mobile -> 404 (no fake ₹1,000 user created)
  const lkpRes = await req('GET', '/api/user/lookup?q=9000090000');
  assert(lkpRes.status === 404, `User lookup for unknown number returns 404 (got ${lkpRes.status})`);

  console.log('ALL 13 PRODUCTION VERIFICATION CHECKS PASSED!');
})();
