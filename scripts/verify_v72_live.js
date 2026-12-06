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
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: raw }));
    });
    r.on('error', reject);
    if (data) r.write(data);
    r.end();
  });
}

(async () => {
  await new Promise(r => setTimeout(r, 800));
  const results = [];
  function assert(name, cond, detail) {
    results.push({ name, pass: !!cond, detail });
    if (!cond) console.error('FAIL:', name, detail);
    else console.log('PASS:', name);
  }

  // 1. Public pages + Security Headers
  for (const p of ['/', '/about', '/services', '/platform', '/contact', '/app', '/admin']) {
    const r = await req('GET', p);
    assert(`GET ${p} -> 200 + headers`,
      r.status === 200 &&
      r.headers['x-content-type-options'] === 'nosniff' &&
      r.headers['x-frame-options'] === 'SAMEORIGIN',
      `status=${r.status}`);
  }

  // 2. /api/data sanitization
  const d = await req('GET', '/api/data');
  const dj = JSON.parse(d.body);
  assert('/api/data omits adminAuth', !dj.adminAuth, typeof dj.adminAuth);
  assert('/api/data omits smsConfig.apikey', !(dj.smsConfig && dj.smsConfig.apikey), JSON.stringify(dj.smsConfig));
  assert('/api/data omits a1topup.pwd', !(dj.systemSettings && dj.systemSettings.a1topup && dj.systemSettings.a1topup.pwd), JSON.stringify(dj.systemSettings?.a1topup));
  assert('/api/data omits users[].password & users[].securityPin',
    Array.isArray(dj.users) && dj.users.every(u => !u.password && !u.securityPin),
    'checked users array');

  // 3. Unauthenticated /api/admin/* blocked (401)
  const unauthExport = await req('GET', '/api/admin/export-data');
  assert('Unauthenticated GET /api/admin/export-data -> 401', unauthExport.status === 401, unauthExport.status);
  const unauthWallet = await req('POST', '/api/admin/users/adjust-wallet', { userId: 'EPY98808', amount: 100, type: 'CREDIT' });
  assert('Unauthenticated POST /api/admin/users/adjust-wallet -> 401', unauthWallet.status === 401, unauthWallet.status);

  // 4. demo_admin_token rejected
  const demoVerify = await req('GET', '/api/admin/verify', null, { Authorization: 'Bearer demo_admin_token' });
  assert('demo_admin_token rejected on /api/admin/verify', demoVerify.status === 401, demoVerify.status);

  // 5. Public GET /api/admin/payment-settings still accessible for app Add Funds
  const pubPaySettings = await req('GET', '/api/admin/payment-settings');
  assert('GET /api/admin/payment-settings -> 200', pubPaySettings.status === 200, pubPaySettings.status);

  // 6. Path traversal blocked
  const trav = await req('GET', '/../server/db.json');
  assert('Path traversal /../server/db.json blocked (403/404)', trav.status === 403 || trav.status === 404, trav.status);

  // 7. Hubble invalid webhook signature rejected (401)
  const hubbleBad = await req('POST', '/api/hubble/webhook', { id: 'test', status: 'ACTIVE' }, { 'x-verify': 'bad_sig' });
  assert('Hubble webhook bad signature -> 401', hubbleBad.status === 401, hubbleBad.status);

  // 8. Admin login + authenticated verify + authenticated export-data
  const login = await req('POST', '/api/admin/login', { username: 'admin@easypay.com', password: 'EasyPay@Admin2026' });
  const lj = JSON.parse(login.body);
  assert('Admin login succeeds with crypto token', login.status === 200 && lj.success && lj.token && lj.token.startsWith('adm_'), lj.token);
  if (lj.token) {
    const ver = await req('GET', '/api/admin/verify', null, { Authorization: 'Bearer ' + lj.token });
    assert('Authenticated /api/admin/verify -> 200', ver.status === 200, ver.status);
    const exp = await req('GET', '/api/admin/export-data', null, { Authorization: 'Bearer ' + lj.token });
    assert('Authenticated /api/admin/export-data -> 200', exp.status === 200, exp.status);
  }

  const failed = results.filter(r => !r.pass);
  console.log(`\nLIVE VERIFICATION: ${results.length - failed.length}/${results.length} PASSED`);
  process.exit(failed.length ? 1 : 0);
})();
