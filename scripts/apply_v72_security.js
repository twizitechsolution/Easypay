const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const serverPath = path.join(root, 'server', 'server.js');
const adminPath = path.join(root, 'public', 'admin.html');

let srv = fs.readFileSync(serverPath, 'utf8');
let adm = fs.readFileSync(adminPath, 'utf8');

function mustReplace(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error('Target not found for: ' + label);
  }
  return src.replace(target, replacement);
}

// 1. Add crypto import & rate limiter + isAdminAuthorized helpers near top of server/server.js
srv = mustReplace(
  srv,
  `const path = require('path');`,
  `const path = require('path');
const crypto = require('crypto');

// In-memory sliding-window rate limiter & security helpers
const _rateLimitStore = new Map();
function checkRateLimit(ip, key, maxHits, windowMs) {
  const now = Date.now();
  const bucketKey = ip + '|' + key;
  let list = _rateLimitStore.get(bucketKey) || [];
  list = list.filter(ts => now - ts < windowMs);
  if (list.length >= maxHits) {
    _rateLimitStore.set(bucketKey, list);
    return false;
  }
  list.push(now);
  _rateLimitStore.set(bucketKey, list);
  if (_rateLimitStore.size > 5000) {
    for (const [k, v] of _rateLimitStore.entries()) {
      if (!v.length || now - v[v.length - 1] > 10 * 60 * 1000) _rateLimitStore.delete(k);
    }
  }
  return true;
}

function getAdminTokenFromReq(req) {
  const authHeader = String(req.headers['authorization'] || '');
  if (authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  const xTok = req.headers['x-admin-token'];
  return xTok ? String(xTok).trim() : '';
}

function isAdminAuthorized(req, data) {
  const token = getAdminTokenFromReq(req);
  if (!token) return false;
  const auth = (data && data.adminAuth) || {};
  const sessions = Array.isArray(auth.sessions) ? auth.sessions : [];
  return sessions.some(s => s && s.token === token && Number(s.expiresAt || 0) > Date.now());
}`,
  'crypto and rate limit helpers'
);

// 2. Security headers, restricted CORS, 5MB payload guard, rate limiting & central /api/admin/* auth guard
srv = mustReplace(
  srv,
  `async function requestHandler(req, res) {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = req.url.split('?')[0];`,
  `async function requestHandler(req, res) {
  // Security Headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Restricted CORS Allowlist
  const origin = req.headers.origin;
  const allowedOrigins = [
    'http://localhost:5000', 'http://127.0.0.1:5000',
    'http://localhost:5850', 'http://127.0.0.1:5850',
    'https://ektapay.in', 'https://www.ektapay.in',
    'https://easypay.twizitech.com'
  ];
  if (origin && (allowedOrigins.includes(origin) || /^http:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$/.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Admin-Token');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // Request size guard (5MB max)
  const contentLength = parseInt(req.headers['content-length'] || '0', 10);
  if (contentLength > 5 * 1024 * 1024) {
    res.writeHead(413, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Payload too large (max 5MB)' }));
    return;
  }

  const url = req.url.split('?')[0];
  const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

  // Sliding-window rate limiting on sensitive endpoints
  if (url === '/api/auth/send-otp' && req.method === 'POST' && !checkRateLimit(clientIp, 'send-otp', 10, 60 * 1000)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Too many OTP requests. Please wait 1 minute.' }));
    return;
  }
  if (url === '/api/auth/verify-otp' && req.method === 'POST' && !checkRateLimit(clientIp, 'verify-otp', 15, 60 * 1000)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Too many verification attempts. Please wait 1 minute.' }));
    return;
  }
  if (url === '/api/admin/login' && req.method === 'POST' && !checkRateLimit(clientIp, 'admin-login', 10, 60 * 1000)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Too many login attempts. Please try again in 1 minute.' }));
    return;
  }
  if (url === '/api/recharge/execute' && req.method === 'POST' && !checkRateLimit(clientIp, 'recharge', 20, 60 * 1000)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Rate limit exceeded for recharge requests.' }));
    return;
  }
  if (url === '/api/withdrawal/request' && req.method === 'POST' && !checkRateLimit(clientIp, 'withdrawal', 10, 60 * 1000)) {
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Too many withdrawal requests. Please wait 1 minute.' }));
    return;
  }

  // Central Admin Authorization Guard (protects all /api/admin/* routes except login/verify/logout and public GET payment-settings)
  if (
    url.startsWith('/api/admin/') &&
    url !== '/api/admin/login' &&
    url !== '/api/admin/verify' &&
    url !== '/api/admin/logout' &&
    !(url === '/api/admin/payment-settings' && req.method === 'GET')
  ) {
    const authData = readDb();
    if (!isAdminAuthorized(req, authData)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Unauthorized: Valid admin session required' }));
      return;
    }
  }`,
  'requestHandler headers, CORS, rate limit, and admin guard'
);

// 3. Crypto-random admin token in /api/admin/login
srv = mustReplace(
  srv,
  `const token = 'adm_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);`,
  `const token = 'adm_' + crypto.randomBytes(24).toString('hex');`,
  'crypto randomBytes admin token'
);

// 4. Remove demo_admin_token bypass in /api/admin/verify
srv = mustReplace(
  srv,
  `if (validSession || token === 'demo_admin_token') {`,
  `if (validSession) {`,
  'remove demo_admin_token bypass'
);

// 5. Accept oldPassword || currentPassword in /api/admin/change-password
srv = mustReplace(
  srv,
  `const { currentPassword, newPassword } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.adminAuth) data.adminAuth = {};
        if (data.adminAuth.password && currentPassword !== data.adminAuth.password) {`,
  `const parsedBody = JSON.parse(body || '{}');
        const currentPassword = parsedBody.currentPassword || parsedBody.oldPassword || '';
        const newPassword = parsedBody.newPassword || '';
        const data = readDb();
        if (!data.adminAuth) data.adminAuth = {};
        if (data.adminAuth.password && currentPassword !== data.adminAuth.password) {`,
  'admin change-password oldPassword compatibility'
);

// 6. Fix /api/data query parsing bug & sanitize secrets
srv = mustReplace(
  srv,
  `  if (url.startsWith('/api/data') && req.method === 'GET') {
    creditDailyInvestmentInterest(false);
    const data = readDb();
    const parsedUrl = new URL(url, 'http://localhost');`,
  `  if (url.startsWith('/api/data') && req.method === 'GET') {
    creditDailyInvestmentInterest(false);
    const data = readDb();
    const parsedUrl = new URL(req.url, 'http://localhost');`,
  'fix /api/data URL query parsing'
);

srv = mustReplace(
  srv,
  `    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
    return;
  }

  // ==============================================================
  // HUBBLE MONEY GIFT CARDS & VOUCHERS API`,
  `    const safeData = { ...data };
    delete safeData.adminAuth;
    if (safeData.smsConfig) {
      safeData.smsConfig = { ...safeData.smsConfig };
      delete safeData.smsConfig.apikey;
    }
    if (safeData.systemSettings && safeData.systemSettings.a1topup) {
      safeData.systemSettings = {
        ...safeData.systemSettings,
        a1topup: { mode: safeData.systemSettings.a1topup.mode || 'live' }
      };
    }
    if (Array.isArray(safeData.users)) {
      safeData.users = safeData.users.map(u => {
        const c = { ...u };
        delete c.password;
        delete c.securityPin;
        delete c.mpin;
        delete c.pin;
        return c;
      });
    }
    if (safeData.user) {
      safeData.user = { ...safeData.user };
      delete safeData.user.password;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(safeData));
    return;
  }

  // ==============================================================
  // HUBBLE MONEY GIFT CARDS & VOUCHERS API`,
  'sanitize /api/data response'
);

// 7. Reject unverified Hubble webhook signatures
srv = mustReplace(
  srv,
  `        const sigHeader = req.headers['x-verify'];
        const isValid = hubble.verifyWebhookSignature(body, sigHeader);
        console.log(\`[Hubble Webhook] Received webhook event (Valid signature: \${isValid})\`);
        
        const payload = JSON.parse(body || '{}');`,
  `        const sigHeader = req.headers['x-verify'];
        const isValid = hubble.verifyWebhookSignature(body, sigHeader);
        console.log(\`[Hubble Webhook] Received webhook event (Valid signature: \${isValid})\`);
        if (!isValid) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid webhook signature' }));
          return;
        }
        
        const payload = JSON.parse(body || '{}');`,
  'hubble webhook signature enforcement'
);

// 8. Persist wallet debit BEFORE awaiting async recharge API (prevent double-spend race)
srv = mustReplace(
  srv,
  `        // Debit wallet immediately
        user.walletBalance = Math.round((Number(user.walletBalance || 0) - amt) * 100) / 100;
        if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;

        const orderid = 'EPYRCG' + Date.now().toString().slice(-8) + Math.floor(10 + Math.random() * 89);`,
  `        // Debit wallet immediately and persist BEFORE async external API call (prevents double-spend race)
        user.walletBalance = Math.round((Number(user.walletBalance || 0) - amt) * 100) / 100;
        if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;
        writeDb(data);

        const orderid = 'EPYRCG' + Date.now().toString().slice(-8) + Math.floor(10 + Math.random() * 89);`,
  'recharge persist debit before async call'
);

srv = mustReplace(
  srv,
  `        const finalStatus = (apiRes.status || 'Pending').toUpperCase();
        const isFailure = finalStatus === 'FAILURE' || finalStatus === 'FAILED';
        if (isFailure) {
          // Auto-refund wallet immediately on Failure
          user.walletBalance = Math.round((Number(user.walletBalance || 0) + amt) * 100) / 100;
          if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;
        }`,
  `        // Reload fresh DB after async external call to avoid overwriting concurrent updates
        const freshData = readDb();
        const freshUser = (freshData.users || []).find(u => u.id === user.id) || freshData.user;
        const finalStatus = (apiRes.status || 'Pending').toUpperCase();
        const isFailure = finalStatus === 'FAILURE' || finalStatus === 'FAILED';
        if (isFailure && freshUser) {
          // Auto-refund wallet immediately on Failure
          freshUser.walletBalance = Math.round((Number(freshUser.walletBalance || 0) + amt) * 100) / 100;
          if (freshData.user && freshData.user.id === freshUser.id) freshData.user.walletBalance = freshUser.walletBalance;
        }`,
  'recharge reload fresh DB after async call'
);

srv = mustReplace(
  srv,
  `        data.transactions = data.transactions || [];
        data.transactions.unshift(txn);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: !isFailure,
          status: apiRes.status || 'Success',
          txid: apiRes.txid,
          opid: apiRes.opid,
          orderid,
          simulated: Boolean(apiRes.simulated),
          mode,
          newBalance: user.walletBalance,
          transaction: txn,`,
  `        freshData.transactions = freshData.transactions || [];
        freshData.transactions.unshift(txn);
        writeDb(freshData);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: !isFailure,
          status: apiRes.status || 'Success',
          txid: apiRes.txid,
          opid: apiRes.opid,
          orderid,
          simulated: Boolean(apiRes.simulated),
          mode,
          newBalance: freshUser ? freshUser.walletBalance : user.walletBalance,
          transaction: txn,`,
  'recharge write freshData'
);

// 9. A1 callback refund guard: only refund if txn.status === 'PENDING' && !txn.refunded
srv = mustReplace(
  srv,
  `      if (upper === 'FAILURE' && !txn.refunded) {`,
  `      if (upper === 'FAILURE' && txn.status === 'PENDING' && !txn.refunded) {`,
  'a1 callback pending-only refund guard'
);

// 10. Deposit approval idempotency guard
srv = mustReplace(
  srv,
  `        if (!dep) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request not found' }));
          return;
        }

        dep.status = 'APPROVED';`,
  `        if (!dep) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request not found' }));
          return;
        }
        if (dep.status === 'APPROVED') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request is already approved' }));
          return;
        }

        dep.status = 'APPROVED';`,
  'deposit approve idempotency guard'
);

// 11. Withdrawal reject idempotency guard: only refund if PENDING
srv = mustReplace(
  srv,
  `        if (wdr.status !== 'REJECTED') {`,
  `        if (wdr.status === 'PENDING') {`,
  'withdrawal reject pending-only guard'
);

// 12. User profile mass-assignment prevention
srv = mustReplace(
  srv,
  `        if (u) {
          Object.assign(u, payload);
        }
        if (data.user && (data.user.id === userId || data.user.mobile === payload.mobile)) {
          Object.assign(data.user, payload);
        }`,
  `        const allowedFields = ['name', 'firstName', 'lastName', 'email', 'city', 'state', 'pincode', 'avatar'];
        const safeUpdate = {};
        for (const k of allowedFields) {
          if (payload[k] !== undefined) safeUpdate[k] = payload[k];
        }
        if (u) {
          Object.assign(u, safeUpdate);
        }
        if (data.user && (data.user.id === userId || data.user.mobile === payload.mobile)) {
          Object.assign(data.user, safeUpdate);
        }`,
  'user profile whitelist fields'
);

// 13. Static file server path traversal prevention
srv = mustReplace(
  srv,
  `  // Static File Serving & Multi-Page Website / App Routing
  let filePath = path.join(PUBLIC_DIR, url);`,
  `  // Static File Serving & Multi-Page Website / App Routing (with path traversal prevention)
  const resolvedPublic = path.resolve(PUBLIC_DIR);
  let safeRelUrl = url;
  try { safeRelUrl = decodeURIComponent(url); } catch (e) {}
  let filePath = path.resolve(PUBLIC_DIR, '.' + (safeRelUrl.startsWith('/') ? safeRelUrl : '/' + safeRelUrl));
  if (!filePath.startsWith(resolvedPublic + path.sep) && filePath !== resolvedPublic) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }`,
  'static file path traversal guard'
);

fs.writeFileSync(serverPath, srv, 'utf8');

// ---- ADMIN.HTML UPDATES ----
// 1. Add fetch interceptor for /api/admin/ Authorization header
if (!adm.includes('window._adminFetchAuthPatched')) {
  adm = mustReplace(
    adm,
    `    // Handle Login`,
    `    // Attach Bearer token automatically to all /api/admin/* calls
    if (!window._adminFetchAuthPatched) {
      window._adminFetchAuthPatched = true;
      const _origFetch = window.fetch.bind(window);
      window.fetch = function(input, init) {
        try {
          const urlStr = typeof input === 'string' ? input : (input && input.url) || '';
          if (urlStr.includes('/api/admin/') && !urlStr.includes('/api/admin/login')) {
            const tok = (typeof adminToken !== 'undefined' && adminToken) || localStorage.getItem('adminToken') || '';
            if (tok) {
              init = init ? { ...init } : {};
              const headers = new Headers(init.headers || (typeof input !== 'string' && input.headers) || {});
              if (!headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + tok);
              init.headers = headers;
            }
          }
        } catch (e) {}
        return _origFetch(input, init);
      };
    }

    // Handle Login`,
    'admin fetch Authorization interceptor'
  );
}

// 2. Remove exposed default Super Admin password toast & hardcoded HSPSMS key fallback in admin.html
adm = adm.replace(
  `onclick="showToast('Default Super Admin password is EasyPay@Admin2026')"`,
  `onclick="showToast('Contact your system administrator to reset Super Admin credentials.')"`
);
adm = adm.replace(
  `value="e1f62636-1fc6-4c6c-8693-5995873a9180"`,
  `value="" placeholder="Configured on server"`
);
adm = adm.replace(
  `document.getElementById('adminSmsKeyInput').value = s.apikey || 'e1f62636-1fc6-4c6c-8693-5995873a9180';`,
  `document.getElementById('adminSmsKeyInput').value = s.apikey || '';`
);

fs.writeFileSync(adminPath, adm, 'utf8');

// Validate all <script> blocks in admin.html
const scripts = [...adm.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'admin.html#script_' + idx });
});

console.log('SECURITY PATCHES APPLIED OK. Admin scripts validated:', scripts.length);
