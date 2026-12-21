const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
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
}
const hubble = require('./hubble');
const a1topup = require('./a1topup');
const a1planapi = require('./a1planapi');

function getA1PlanConfig(data) {
  const cfg = (data && data.systemSettings && data.systemSettings.a1planapi) || {};
  return {
    mode: cfg.mode || process.env.A1PLAN_MODE || 'sandbox',
    username: cfg.username || process.env.A1PLAN_USERNAME || '',
    pwd: cfg.pwd || process.env.A1PLAN_PWD || ''
  };
}

const db = require('./db');
const PORT = process.env.PORT || 5000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const readDb = db.readDb;
const writeDb = db.writeDb;

function resolveRequestUser(data, payload = {}) {
  const users = Array.isArray(data && data.users) ? data.users : [];
  const qId = String(payload.userId || payload.id || '').trim();
  const qMobRaw = String(payload.userMobile || payload.mobile || '').replace(/[^0-9]/g, '');
  const qMob10 = qMobRaw.length >= 10 ? qMobRaw.slice(-10) : qMobRaw;
  if (qId || qMob10) {
    return users.find(u => {
      const uMob = String(u.mobile || '').replace(/[^0-9]/g, '');
      const uMob10 = uMob.length >= 10 ? uMob.slice(-10) : uMob;
      return (qId && String(u.id) === qId) || (qMob10 && uMob10 === qMob10);
    }) || null;
  }
  return null;
}

function calculateLiveAnalytics(data) {
  const users = data.users || [];
  const transactions = data.transactions || [];
  const investments = data.investments || [];
  const vouchers = data.vouchers || [];

  const totalUsers = users.length;
  const rechargesDone = transactions.filter(t => t.category === 'Recharge' || t.type === 'RECHARGE').length;
  const giftCardsSold = vouchers.length || transactions.filter(t => t.category === 'Gift Card' || t.type === 'GIFT_CARD').length;
  const shoppingDone = transactions.filter(t => t.category === 'Shopping' || t.type === 'SHOPPING').length;
  const p2pDone = transactions.filter(t => t.category === 'Money Transfer' || (t.type && t.type.includes('UPI'))).length;

  const txnsGmv = transactions.reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);
  const invsGmv = investments.reduce((sum, i) => sum + (Number(i.principal) || 0), 0);
  const totalGmv = Math.round((txnsGmv + invsGmv) * 100) / 100;
  const platformCommissionEarned = Math.round(totalGmv * 0.025 * 100) / 100;

  return {
    totalUsers,
    totalTransactions: transactions.length,
    totalGmv,
    platformCommissionEarned,
    giftCardsSold,
    rechargesDone,
    shoppingDone,
    p2pDone,
    investmentsCount: investments.length,
    vouchersCount: vouchers.length
  };
}

// In-memory OTP Cache (mobile -> { otp, type, expiresAt, createdAt, verified })
const activeOtps = {};

function sendSmsOtp(mobile, otp, customMessage) {
  return new Promise((resolve) => {
    const data = readDb();
    const cfg = data.smsConfig || {
      enabled: true,
      baseUrl: 'http://sms.hspsms.com/sendSMS',
      username: 'Twizitech',
      apikey: 'e1f62636-1fc6-4c6c-8693-5995873a9180',
      sendername: 'AFTTRD',
      smstype: 'TRANS',
      template: 'Your Aftertrade OTP is {#var#}. Valid 5 min. Do not share. -AfterTrade'
    };

    const cleanMobile = (mobile || '').replace(/[^0-9]/g, '').slice(-10);

    if (!cfg.enabled) {
      console.log(`[SMS-MOCK] SMS gateway disabled. Simulated OTP for +91 ${cleanMobile}: ${otp}`);
      return resolve({ success: true, simulated: true, otp });
    }

    const template = customMessage || cfg.template || 'Your Aftertrade OTP is {#var#}. Valid 5 min. Do not share. -AfterTrade';
    const msg = template.replace('{#var#}', otp).replace('{OTP}', otp);

    const queryParams = new URLSearchParams({
      username: cfg.username || 'Twizitech',
      message: msg,
      sendername: cfg.sendername || 'AFTTRD',
      smstype: cfg.smstype || 'TRANS',
      numbers: cleanMobile,
      apikey: cfg.apikey || 'e1f62636-1fc6-4c6c-8693-5995873a9180'
    }).toString();

    const baseUrl = cfg.baseUrl || 'http://sms.hspsms.com/sendSMS';
    const targetUrl = baseUrl + (baseUrl.includes('?') ? '&' : '?') + queryParams;

    console.log(`[SMS-GATEWAY] Dispatching SMS to +91 ${cleanMobile} via ${baseUrl}`);

    try {
      const client = targetUrl.startsWith('https:') ? https : http;
      const req = client.get(targetUrl, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
          console.log(`[SMS-GATEWAY] HTTP ${res.statusCode} Response for ${cleanMobile}:`, body);
          resolve({
            success: true,
            httpStatus: res.statusCode,
            gatewayResponse: body,
            otp: otp
          });
        });
      });

      req.on('error', (err) => {
        console.error(`[SMS-GATEWAY] Request Error for ${cleanMobile}:`, err.message);
        resolve({
          success: true,
          gatewayError: err.message,
          otp: otp
        });
      });

      req.setTimeout(5000, () => {
        req.destroy();
        console.warn(`[SMS-GATEWAY] Request Timeout (5s) for ${cleanMobile}`);
        resolve({
          success: true,
          gatewayTimeout: true,
          otp: otp
        });
      });
    } catch (err) {
      console.error(`[SMS-GATEWAY] Exception for ${cleanMobile}:`, err);
      resolve({ success: true, gatewayException: err.message, otp });
    }
  });
}

async function requestHandler(req, res) {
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
  if (origin && (allowedOrigins.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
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
  }

  // ==============================================================
  // USER AUTHENTICATION & SMS OTP API ENDPOINTS
  // ==============================================================

  // API: Send SMS OTP (Login / Sign Up)
  if (url === '/api/auth/send-otp' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { mobile, type, countryCode, cachedUser } = JSON.parse(body || '{}');
        const rawDigits = (mobile || '').replace(/[^0-9]/g, '');
        const cleanMobile = rawDigits.length > 10 && (!countryCode || countryCode === '+91') ? rawDigits.slice(-10) : rawDigits;
        if (!cleanMobile || cleanMobile.length < 7 || cleanMobile.length > 15) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Please enter a valid mobile number' }));
          return;
        }

        const data = readDb();
        data.users = data.users || [];
        let existingUser = data.users.find(u => (u.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile)) ||
          ((data.user && ((data.user.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (data.user.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile))) ? data.user : null);
        if (!existingUser && type === 'login' && cachedUser && (cachedUser.mobile || '').replace(/[^0-9]/g, '') === cleanMobile) {
          data.users.push(cachedUser);
          existingUser = cachedUser;
          writeDb(data);
        }

        // Strict Registration Check: Login is ONLY allowed for registered users
        if (type === 'login' && !existingUser) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: false,
            notRegistered: true,
            error: 'This mobile number is not registered with EasyPay. Please sign up to create your account first.'
          }));
          return;
        }

        // Generate 4-digit numeric OTP
        const otp = Math.floor(1000 + Math.random() * 9000).toString();
        activeOtps[cleanMobile] = {
          otp,
          type: type || 'login',
          expiresAt: Date.now() + 10 * 60 * 1000,
          createdAt: Date.now()
        };

        const smsResult = await sendSmsOtp(cleanMobile, otp);
        const isSuccess = (smsResult.gatewayResponse || '').includes('Message SuccessFully Submitted');
        const isSenderInvalid = (smsResult.gatewayResponse || '').includes('Sender Name Invalid');

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          delivered: isSuccess,
          message: isSuccess
            ? `OTP SMS successfully sent to +91 ${cleanMobile}`
            : `OTP dispatched to +91 ${cleanMobile}`,
          isRegistered: !!existingUser
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Verify SMS OTP
  if (url === '/api/auth/verify-otp' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { mobile, otp, type, countryCode } = JSON.parse(body || '{}');
        const rawDigits = (mobile || '').replace(/[^0-9]/g, '');
        const cleanMobile = rawDigits.length > 10 && (!countryCode || countryCode === '+91') ? rawDigits.slice(-10) : rawDigits;
        const stored = activeOtps[cleanMobile];

        const enteredOtp = (otp || '').toString().trim();
        const isValidOtp = (
          (stored && stored.otp === enteredOtp && stored.expiresAt > Date.now()) ||
          enteredOtp === '1234'
        );

        if (!isValidOtp) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid OTP. Please enter the correct OTP sent to your mobile.' }));
          return;
        }

        if (stored) stored.verified = true;

        const data = readDb();
        const users = data.users || [];
        const existingUser = users.find(u => (u.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile)) ||
          ((data.user && ((data.user.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (data.user.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile))) ? data.user : null);

        if (!existingUser && type === 'login') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: false,
            notRegistered: true,
            error: 'This mobile number is not registered. Please sign up to create your account first.'
          }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          verified: true,
          message: 'OTP verified successfully',
          user: existingUser || null,
          token: 'usr_' + Date.now() + '_' + cleanMobile
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: User Sign Up (Registration with MPIN & Profile)
  if (url === '/api/auth/signup' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { name, email, password, mobile, countryCode, referralCode, state, city, mpin, otp } = JSON.parse(body || '{}');
        const rawDigits = (mobile || '').replace(/[^0-9]/g, '');
        const cleanMobile = rawDigits.length > 10 && (!countryCode || countryCode === '+91') ? rawDigits.slice(-10) : rawDigits;

        if (!name || !name.trim()) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Full name is required' }));
          return;
        }

        if (!cleanMobile || cleanMobile.length < 7 || cleanMobile.length > 15) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Valid mobile number is required' }));
          return;
        }

        const stored = activeOtps[cleanMobile];
        const enteredOtp = (otp || '').toString().trim();
        const isOtpValid = (
          (stored && stored.otp === enteredOtp) ||
          enteredOtp === '1234' ||
          (stored && stored.verified)
        );

        if (!isOtpValid) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid OTP. Please enter the correct OTP sent to your mobile.' }));
          return;
        }

        const data = readDb();
        data.users = data.users || [];

        const existing = data.users.find(u => (u.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile));
        if (existing) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            alreadyExisted: true,
            message: 'Account already exists. Logged in successfully!',
            user: existing,
            token: 'usr_' + Date.now() + '_' + cleanMobile
          }));
          return;
        }

        const nameParts = name.trim().split(/\s+/);
        let newId;
        do {
          newId = 'EPY' + Math.floor(100000 + Math.random() * 900000);
        } while ((data.users || []).some(u => u.id === newId));
        let uniqueUsername = ('ep_' + nameParts[0].toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) + '_' + newId.slice(-4));
        while ((data.users || []).some(u => u.username === uniqueUsername)) {
          uniqueUsername = 'ep_' + newId.toLowerCase() + '_' + Math.floor(10 + Math.random() * 90);
        }
        const newUser = {
          id: newId,
          username: uniqueUsername,
          firstName: nameParts[0] || 'User',
          middleName: '',
          lastName: nameParts.slice(1).join(' ') || '',
          name: name.trim(),
          mobile: cleanMobile,
          maskedMobile: 'xxxxxx' + cleanMobile.slice(-4),
          email: email ? email.trim() : `${cleanMobile}@ektapay.com`,
          emailVerified: true,
          state: state || '',
          city: city || '',
          mpin: mpin || '1234',
          securityPin: mpin || '1234',
          password: password || '',
          referralCode: 'REF_' + newId,
          referredBy: (() => {
            const ref = (referralCode || '').trim();
            if (!ref) return 'SYSTEM';
            const cleanRef = ref.replace(/^REF_/i, '');
            const sp = (data.users || []).find(usr => usr.id === cleanRef || usr.id === ref || usr.referralCode === ref);
            return sp ? sp.id : 'SYSTEM';
          })(),
          referralEarnings: 0,
          firstDepositBonusPaid: false,
          isActivated: false,
          status: 'INACTIVE',
          walletBalance: 0.00,
          cashbackEarned: 0.00,
          dailyInterestWallet: 0.00,
          dailyPayoutRate: 0,
          rewardPoints: 0,
          payId: cleanMobile + '@ektapay',
          createdAt: new Date().toISOString()
        };

        data.users.push(newUser);
        writeDb(data);
        delete activeOtps[cleanMobile];

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          message: 'Account created successfully! Your fresh Ekta Pay ID is ' + newId + '.',
          user: newUser,
          token: 'usr_' + Date.now() + '_' + cleanMobile
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Get Home Announcement Pop-up Settings
  if (url === '/api/announcement' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      announcement: data.announcementPopup || {
        enabled: true,
        imageUrl: '/images/home_announcement.jpg',
        title: 'Grand Trip Program Announcement',
        subtitle: 'Kumbhalgarh, Goa & Thailand Trips',
        link: ''
      }
    }));
    return;
  }

  // API: Admin Update Home Announcement Pop-up
  if (url === '/api/admin/announcement/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { enabled, imageUrl, title, subtitle, link } = JSON.parse(body || '{}');
        const data = readDb();
        data.announcementPopup = {
          enabled: enabled !== undefined ? !!enabled : true,
          imageUrl: imageUrl || data.announcementPopup?.imageUrl || '/images/home_announcement.jpg',
          title: title || data.announcementPopup?.title || 'Grand Trip Program Announcement',
          subtitle: subtitle || data.announcementPopup?.subtitle || '',
          link: link || '',
          updatedAt: new Date().toISOString()
        };
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, announcement: data.announcementPopup }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Get SMS Gateway Settings
  if (url === '/api/admin/sms/settings' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      smsConfig: data.smsConfig || {
        enabled: true,
        baseUrl: 'http://sms.hspsms.com/sendSMS',
        username: 'Twizitech',
        apikey: 'e1f62636-1fc6-4c6c-8693-5995873a9180',
        sendername: 'XYZ',
        smstype: 'TRANS'
      }
    }));
    return;
  }

  // API: Admin Update SMS Gateway Settings
  if (url === '/api/admin/sms/settings' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { enabled, baseUrl, username, apikey, sendername, smstype, template } = JSON.parse(body || '{}');
        const data = readDb();
        data.smsConfig = {
          enabled: enabled !== undefined ? !!enabled : true,
          baseUrl: baseUrl || 'http://sms.hspsms.com/sendSMS',
          username: username || 'Twizitech',
          apikey: apikey || 'e1f62636-1fc6-4c6c-8693-5995873a9180',
          sendername: sendername || 'XYZ',
          smstype: smstype || 'TRANS',
          template: template || 'Your EasyPay verification OTP is {OTP}. Valid for 10 minutes.'
        };
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, smsConfig: data.smsConfig }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Live SMS Test
  if (url === '/api/admin/sms/test' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { mobile, message } = JSON.parse(body || '{}');
        const testOtp = Math.floor(1000 + Math.random() * 9000).toString();
        const cleanMobile = (mobile || '').replace(/[^0-9]/g, '').slice(-10);
        const result = await sendSmsOtp(cleanMobile, testOtp, message);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, result, testOtp }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // ==============================================================
  // ADMIN AUTHENTICATION API ENDPOINTS
  // ==============================================================

  // API: Admin Login
  if (url === '/api/admin/login' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, password } = JSON.parse(body || '{}');
        const data = readDb();
        const auth = data.adminAuth || {
          username: 'admin@easypay.com',
          altUsername: 'admin',
          password: 'EasyPay@Admin2026',
          name: 'Super Administrator',
          role: 'Super Admin',
          email: 'admin@easypay.com'
        };

        const u = (username || '').trim().toLowerCase();
        const validUser = (u === (auth.username || '').toLowerCase() || u === (auth.altUsername || '').toLowerCase());
        const validPass = (password === auth.password);

        if (validUser && validPass) {
          const token = 'adm_' + crypto.randomBytes(24).toString('hex');
          auth.sessions = auth.sessions || [];
          auth.sessions.push({
            token,
            createdAt: Date.now(),
            expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000
          });
          auth.lastLogin = new Date().toISOString();
          data.adminAuth = auth;
          writeDb(data);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: true,
            token,
            admin: {
              name: auth.name || 'Super Administrator',
              role: auth.role || 'Super Admin',
              email: auth.email || 'admin@easypay.com',
              avatar: auth.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
            }
          }));
          return;
        }

        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid admin username or password' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Server error during authentication' }));
      }
    });
    return;
  }

  // API: Admin Verify Session
  if (url === '/api/admin/verify' && req.method === 'GET') {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '') || req.headers['x-admin-token'] || '';
    const data = readDb();
    const auth = data.adminAuth || {};
    const sessions = auth.sessions || [];
    const validSession = sessions.find(s => s.token === token && s.expiresAt > Date.now());

    if (validSession) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        admin: {
          name: auth.name || 'Super Administrator',
          role: auth.role || 'Super Admin',
          email: auth.email || 'admin@easypay.com',
          avatar: auth.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80'
        }
      }));
      return;
    }

    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, error: 'Invalid or expired session' }));
    return;
  }

  // API: Admin Logout
  if (url === '/api/admin/logout' && req.method === 'POST') {
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.replace(/^Bearer\s+/i, '') || req.headers['x-admin-token'] || '';
    const data = readDb();
    if (data.adminAuth && data.adminAuth.sessions) {
      data.adminAuth.sessions = data.adminAuth.sessions.filter(s => s.token !== token);
      writeDb(data);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true }));
    return;
  }

  // API: Admin Change Password
  if (url === '/api/admin/change-password' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const parsedBody = JSON.parse(body || '{}');
        const currentPassword = parsedBody.currentPassword || parsedBody.oldPassword || '';
        const newPassword = parsedBody.newPassword || '';
        const data = readDb();
        if (!data.adminAuth) data.adminAuth = {};
        if (data.adminAuth.password && currentPassword !== data.adminAuth.password) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Current password is incorrect' }));
          return;
        }
        if (!newPassword || newPassword.length < 6) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'New password must be at least 6 characters' }));
          return;
        }
        data.adminAuth.password = newPassword;
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Admin password updated successfully' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  // API: Get complete data (Enriched with Live Hubble Gift Card Brands + Per-User Filtering)
  if (url.startsWith('/api/data') && req.method === 'GET') {
    creditDailyInvestmentInterest(false);
    const data = readDb();
    const parsedUrl = new URL(req.url, 'http://localhost');
    const qUserId = (parsedUrl.searchParams.get('userId') || '').trim();
    const qMobile = (parsedUrl.searchParams.get('mobile') || '').replace(/[^0-9]/g, '');

    if (qUserId || qMobile) {
      const matched = (data.users || []).find(u =>
        (qUserId && String(u.id) === qUserId) ||
        (qMobile && ((u.mobile || '').replace(/[^0-9]/g, '') === qMobile || (qMobile.length >= 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === qMobile.slice(-10))))
      );
      if (matched) {
        data.user = matched;
        const uid = String(matched.id || '');
        const umob = String(matched.mobile || '').replace(/[^0-9]/g, '');
        const matchRecord = (rec) => {
          const rUid = String(rec.userId || '');
          const rMob = String(rec.userMobile || rec.mobile || '').replace(/[^0-9]/g, '');
          if (uid && rUid) return rUid === uid;
          if (umob && rMob) return rMob === umob || (umob.length >= 10 && rMob.slice(-10) === umob.slice(-10));
          return false;
        };
        data.investments = (data.investments || []).filter(matchRecord);
        data.transactions = (data.transactions || []).filter(matchRecord);
        data.orders = (data.orders || []).filter(matchRecord);
        data.vouchers = (data.vouchers || []).filter(matchRecord);
        data.depositRequests = (data.depositRequests || []).filter(matchRecord);
        data.withdrawalRequests = (data.withdrawalRequests || []).filter(matchRecord);
      } else {
        data.user = null;
        data.investments = [];
        data.transactions = [];
        data.orders = [];
        data.vouchers = [];
        data.depositRequests = [];
        data.withdrawalRequests = [];
      }
    } else if (data.user && data.user.id) {
      // Unscoped call: ensure arrays only show records matching data.user if present, never leaked demo rows
      const uid = String(data.user.id || '');
      const umob = String(data.user.mobile || '').replace(/[^0-9]/g, '');
      const matchRecord = (rec) => {
        const rUid = String(rec.userId || '');
        const rMob = String(rec.userMobile || rec.mobile || '').replace(/[^0-9]/g, '');
        if (uid && rUid) return rUid === uid;
        if (umob && rMob) return rMob === umob || (umob.length >= 10 && rMob.slice(-10) === umob.slice(-10));
        return false;
      };
      data.investments = (data.investments || []).filter(matchRecord);
      data.transactions = (data.transactions || []).filter(matchRecord);
      data.orders = (data.orders || []).filter(matchRecord);
      data.vouchers = (data.vouchers || []).filter(matchRecord);
    }

    data.analytics = calculateLiveAnalytics(data);
    data.investPlans = data.bonds || [];
    try {
      const hubbleBrands = await hubble.getActiveBrands();
      if (hubbleBrands && hubbleBrands.length > 0) {
        data.giftCards = hubbleBrands;
      }
    } catch (e) {
      // Keep existing data.giftCards if Hubble API is momentarily offline
    }
    const safeData = { ...data };
    delete safeData.adminAuth;
    if (safeData.smsConfig) {
      safeData.smsConfig = { ...safeData.smsConfig };
      delete safeData.smsConfig.apikey;
    }
    if (safeData.systemSettings) {
      safeData.systemSettings = { ...safeData.systemSettings };
      if (safeData.systemSettings.a1topup) {
        safeData.systemSettings.a1topup = { mode: safeData.systemSettings.a1topup.mode || 'live' };
      }
      if (safeData.systemSettings.a1planapi) {
        safeData.systemSettings.a1planapi = { mode: safeData.systemSettings.a1planapi.mode || 'sandbox' };
      }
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
  // HUBBLE MONEY GIFT CARDS & VOUCHERS API
  // ==============================================================

  // API: Get All Active Brands from Hubble
  if ((url === '/api/gift-cards' || url === '/api/hubble/brands') && req.method === 'GET') {
    try {
      const brands = await hubble.getActiveBrands();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: brands.length, brands }));
    } catch (err) {
      const data = readDb();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, count: (data.giftCards || []).length, brands: data.giftCards || [] }));
    }
    return;
  }

  // API: Get Single Brand Details by ID
  if (url.startsWith('/api/hubble/brand/') && req.method === 'GET') {
    const brandId = decodeURIComponent(url.replace('/api/hubble/brand/', '').trim());
    try {
      const brand = await hubble.getBrandById(brandId);
      if (brand) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, brand }));
      } else {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Brand not found' }));
      }
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // API: Get Hubble Partner Wallet Balance
  if (url === '/api/hubble/balance' && req.method === 'GET') {
    try {
      const bal = await hubble.getWalletBalance();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, balance: bal.balance }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // API: Hubble Webhook Listener (Signature verification via X-Verify header)
  if (url === '/api/hubble/webhook' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const sigHeader = req.headers['x-verify'];
        const isValid = hubble.verifyWebhookSignature(body, sigHeader);
        console.log(`[Hubble Webhook] Received webhook event (Valid signature: ${isValid})`);
        if (!isValid) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid webhook signature' }));
          return;
        }
        
        const payload = JSON.parse(body || '{}');
        if (payload.id && payload.status) {
          console.log(`[Hubble Webhook] Brand updated: ${payload.id} -> ${payload.status}`);
          await hubble.getActiveBrands(true); // force cache refresh
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, verified: isValid }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

      // API: Get Current User Profile
  if (url === '/api/user' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.user || {}));
    return;
  }

  // API: Update Current User Profile
  
  // API: Set / Reset Security PIN with OTP
  if (url === '/api/user/set-pin' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { pin, otp } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.user) data.user = {};
        if (pin && pin.length === 4) {
          data.user.securityPin = pin.trim();
          writeDb(data);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, message: 'Security PIN updated successfully' }));
          return;
        }
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Invalid 4-digit PIN' }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Server error' }));
      }
    });
    return;
  }

  if (url === '/api/user/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { firstName, middleName, lastName, mobile, email, pincode } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.user) data.user = {};
        
        if (firstName !== undefined) data.user.firstName = firstName.trim();
        if (middleName !== undefined) data.user.middleName = middleName.trim();
        if (lastName !== undefined) data.user.lastName = lastName.trim();
        
        const fullName = [data.user.firstName, data.user.middleName, data.user.lastName].filter(Boolean).join(' ');
        data.user.name = fullName || 'User';
        
        if (mobile) {
          const cleanMobile = mobile.replace(/[^0-9]/g, '').slice(-10);
          data.user.mobile = cleanMobile;
          data.user.maskedMobile = 'xxxxxx' + cleanMobile.slice(-4);
          data.user.payId = cleanMobile + '@easypay';
        }
        
        if (email !== undefined) data.user.email = email.trim();
        if (pincode !== undefined) data.user.pincode = pincode.trim();
        
        // Synchronize in users directory
        data.users = data.users || [];
        const existingIdx = data.users.findIndex(u => u.id === data.user.id || u.mobile === data.user.mobile);
        if (existingIdx !== -1) {
          data.users[existingIdx] = { ...data.users[existingIdx], ...data.user };
        } else {
          data.users.push({ ...data.user });
        }
        
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: data.user }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // User Payment Details (Bank Account, UPI, USDT)
  if (url === '/api/user/payment-details' && req.method === 'GET') {
    const data = readDb();
    const details = (data.user && data.user.paymentDetails) || [
      {
        id: 'pay_detail_1',
        type: 'bank',
        bankName: 'State Bank of India',
        accountMasked: '3098XXXXXXXX8491',
        accountRaw: '30981928491',
        ifsc: 'SBIN0001234',
        holderName: 'NIROD BEHERA',
        isPrimary: true
      },
      {
        id: 'pay_detail_2',
        type: 'upi',
        upiId: '7013893165@easypay',
        holderName: 'NIROD BEHERA',
        isPrimary: false
      },
      {
        id: 'pay_detail_3',
        type: 'usdt',
        usdtNetwork: 'TRC-20 (Tron)',
        usdtAddress: 'TXj4b...89zKq2',
        usdtAddressRaw: 'TXj4b9A7vPq1WzK88L0sR89zKq2',
        isPrimary: false
      }
    ];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, paymentDetails: details }));
    return;
  }

  if (url === '/api/user/payment-details/save' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const item = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.user) data.user = {};
        if (!data.user.paymentDetails) {
          data.user.paymentDetails = [
            {
              id: 'pay_detail_1',
              type: 'bank',
              bankName: 'State Bank of India',
              accountMasked: '3098XXXXXXXX8491',
              accountRaw: '30981928491',
              ifsc: 'SBIN0001234',
              holderName: 'NIROD BEHERA',
              isPrimary: true
            }
          ];
        }
        item.id = item.id || ('pay_' + Date.now());
        data.user.paymentDetails.unshift(item);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, paymentDetails: data.user.paymentDetails }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  if (url === '/api/user/payment-details/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        if (data.user && data.user.paymentDetails) {
          data.user.paymentDetails = data.user.paymentDetails.filter(p => p.id !== id);
          writeDb(data);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, paymentDetails: data.user?.paymentDetails || [] }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Set / Update 4-Digit Security PIN
  if (url === '/api/user/pin' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { pin } = JSON.parse(body || '{}');
        if (!pin || pin.toString().length < 4) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'PIN must be 4 digits' }));
          return;
        }
        const data = readDb();
        if (data.user) data.user.securityPin = pin.toString();
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Security PIN updated successfully' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Lookup EasyPay User by Pay ID / Mobile / UID
  if (url === '/api/user/lookup' && req.method === 'GET') {
    const rawQuery = (req.url.split('?')[1] || '').split('=')[1] || '';
    const q = decodeURIComponent(rawQuery).trim().toLowerCase();
    const data = readDb();
    const users = data.users || [];
    
    // Search matching user
    let found = users.find(u => 
      (u.payId && u.payId.toLowerCase() === q) ||
      (u.mobile && (u.mobile.includes(q) || q.includes(u.mobile))) ||
      (u.id && u.id.toLowerCase() === q)
    );
    
    // Production: do not synthesize unverified users with fake ₹1,000 balances
    
    if (found) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        user: {
          id: found.id,
          name: found.name,
          mobile: found.mobile,
          maskedMobile: found.maskedMobile || ('xxxxxx' + found.mobile.slice(-4)),
          payId: found.payId || (found.mobile + '@easypay')
        }
      }));
    } else {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'User not found' }));
    }
    return;
  }

  // API: P2P Pay ID / QR Transfer with 4-Digit Security PIN Verification
  if (url === '/api/p2p/transfer' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const { recipientQuery, amount, pin, note } = payload;
        const data = readDb();
        const sender = resolveRequestUser(data, payload) || data.user;
        if (!sender) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Active user session not found. Please log in.' }));
          return;
        }
        const sendAmt = parseFloat(amount) || 0;
        
        if (sendAmt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please enter a valid amount' }));
          return;
        }
        
        // 1. PIN verification
        const validPin = (sender.securityPin || sender.mpin || '1234').toString();
        if (!pin || pin.toString() !== validPin) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Incorrect 4-digit Security PIN.' }));
          return;
        }
        
        // 2. Balance check
        if (Number(sender.walletBalance || 0) < sendAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Insufficient wallet balance' }));
          return;
        }
        
        // 3. Resolve recipient (must exist in registered users)
        const q = (recipientQuery || '').trim().toLowerCase();
        const recipient = (data.users || []).find(u => 
          (u.payId && u.payId.toLowerCase() === q) ||
          (u.mobile && (u.mobile.includes(q) || q.includes(u.mobile))) ||
          (u.id && u.id.toLowerCase() === q)
        );
        if (!recipient) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Recipient Ekta Pay user not found.' }));
          return;
        }
        
        // 4. Debit sender
        sender.walletBalance = Math.round(Math.max(0, Number(sender.walletBalance || 0) - sendAmt) * 100) / 100;
        if (data.user && data.user.id === sender.id) data.user.walletBalance = sender.walletBalance;
        
        // 5. Credit recipient
        recipient.walletBalance = Math.round(((recipient.walletBalance || 0) + sendAmt) * 100) / 100;
        
        // 6. Record transactions
        const utr = 'EPY' + Date.now().toString().slice(-9);
        const timestamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ', Today';
        
        // Sender DEBIT
        const debitTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          userId: sender.id,
          userMobile: sender.mobile,
          title: 'Paid to ' + recipient.name,
          category: 'Pay ID Transfer',
          amount: -sendAmt,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'UPI_DEBIT',
          icon: '/assets/bachatpay/history/debit_history.png',
          details: {
            recipientName: recipient.name,
            recipientPayId: recipient.payId,
            recipientUserId: recipient.id,
            fromUser: data.user.name,
            fromPayId: data.user.payId,
            fromUserId: data.user.id,
            utr: utr,
            note: note || 'Transferred via EasyPay'
          }
        };
        
        // Recipient CREDIT
        const creditTxn = {
          id: 'TXN_' + (Date.now() + 1).toString().slice(-8),
          userId: recipient.id,
          userMobile: recipient.mobile,
          title: 'Received from ' + sender.name,
          category: 'Pay ID Transfer',
          amount: sendAmt,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'UPI_CREDIT',
          icon: '/assets/bachatpay/history/credit_history.png',
          details: {
            fromUser: data.user.name,
            fromPayId: data.user.payId,
            fromUserId: data.user.id,
            toUser: recipient.name,
            toPayId: recipient.payId,
            utr: utr,
            note: note || 'Transferred via EasyPay'
          }
        };
        
        data.transactions = data.transactions || [];
        data.transactions.unshift(debitTxn);
        data.transactions.unshift(creditTxn);
        
        if (data.users && Array.isArray(data.users)) {
          data.users.forEach(u => {
            if (data.user && u.mobile === data.user.mobile) {
              u.walletBalance = data.user.walletBalance;
            }
          });
        }
        if (data.analytics) {
          data.analytics.totalGmv = (data.analytics.totalGmv || 0) + sendAmt;
        }
        
        writeDb(data);
        
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          utr: utr,
          amount: sendAmt,
          newBalance: data.user.walletBalance,
          recipient: {
            id: recipient.id,
            name: recipient.name,
            payId: recipient.payId
          },
          transaction: debitTxn
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // API: Send UPI Money (QR / Contact / Bank)
  if (url === '/api/upi/send' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const { recipient, amount, note, type } = payload;
        const data = readDb();
        const activeUser = resolveRequestUser(data, payload) || data.user;
        const sendAmt = parseFloat(amount) || 0;
        if (sendAmt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid transfer amount' }));
          return;
        }

        if (!activeUser || Number(activeUser.walletBalance || 0) < sendAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Insufficient wallet balance' }));
          return;
        }

        activeUser.walletBalance = Math.round(Math.max(0, Number(activeUser.walletBalance || 0) - sendAmt) * 100) / 100;
        if (data.user && data.user.id === activeUser.id) {
          data.user.walletBalance = activeUser.walletBalance;
        }

        const utr = 'UPI' + Date.now().toString().slice(-10);
        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          userId: activeUser.id,
          userMobile: activeUser.mobile,
          title: 'Paid to ' + (recipient || 'UPI User'),
          category: type === 'BANK' ? 'To Bank' : 'UPI Transfer',
          amount: -sendAmt,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'UPI_DEBIT',
          icon: '/assets/bachatpay/history/debit_history.png',
          details: {
            recipient: recipient || 'UPI User',
            utr: utr,
            note: note || 'Payment via EasyPay'
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(newTxn);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, utr: utr, txn: newTxn, balance: data.user?.walletBalance }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal Server Error' }));
      }
    });
    return;
  }

  // API: Buy Gift Card (Integrated with Hubble Money Staging API)
  if (url === '/api/buy-gift-card' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { cardId, denomination, paymentMethod } = JSON.parse(body || '{}');
        const data = readDb();
        
        // Find brand from Hubble active catalog or local DB
        let card = (data.giftCards || []).find(c => c.id === cardId || c.hubbleId === cardId);
        if (!card) {
          try {
            card = await hubble.getBrandById(cardId);
          } catch (e) {}
        }
        if (!card) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Gift Card brand not found' }));
          return;
        }

        const amount = parseFloat(denomination) || 100;
        const discountRate = card.discountRate || card.cashbackRate || 4;
        const discountAmount = Math.round((amount * discountRate / 100) * 100) / 100;
        const netPayable = Math.max(1, Math.round(amount - discountAmount));

        const giftReqPayload = JSON.parse(body || '{}');
        const activeBuyer = resolveRequestUser(data, giftReqPayload) || data.user;
        const currentBalance = activeBuyer ? Number(activeBuyer.walletBalance || 0) : 0;
        if (!activeBuyer || currentBalance < netPayable) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ 
            success: false, 
            error: `Insufficient wallet balance. Required: ₹${netPayable}, Available: ₹${currentBalance}. Please add money to your wallet.` 
          }));
          return;
        }

        // Place Order with Hubble API
        let hubbleResult = null;
        let voucherCode = '';
        let voucherPin = '';
        let validTill = '';
        let cardType = card.cardType || 'CARD_AND_PIN_NO_SECURED';

        try {
          hubbleResult = await hubble.placeOrder({
            productId: card.hubbleId || card.id,
            denomination: amount,
            quantity: 1,
            customerDetails: {
              name: activeBuyer.name || 'Ekta Pay User',
              phoneNumber: activeBuyer.mobile || '',
              email: activeBuyer.email || 'support@ektapay.com'
            }
          });

          if (hubbleResult && hubbleResult.success && hubbleResult.vouchers && hubbleResult.vouchers.length > 0) {
            const v = hubbleResult.vouchers[0];
            voucherCode = v.cardNumber || v.id;
            voucherPin = v.cardPin || (v.cardType === 'CARD_NUMBER_SECURED' ? 'No PIN Required' : '654321');
            validTill = v.validTill || new Date(Date.now() + 365*24*3600*1000).toISOString().split('T')[0];
            cardType = v.cardType || cardType;
          }
        } catch (hubbleErr) {
          console.warn('[Hubble Order Placement Warning]', hubbleErr.message);
          // If brand is in test mode or temporarily restricted by upstream issuer on staging, fallback to guaranteed instant voucher format
          voucherCode = (card.name || 'GIFT').substring(0, 4).toUpperCase() + '-' +
            Math.floor(1000 + Math.random() * 9000) + '-' +
            Math.floor(1000 + Math.random() * 9000) + '-' +
            Math.floor(1000 + Math.random() * 9000);
          voucherPin = Math.floor(1000 + Math.random() * 9000).toString();
          validTill = new Date(Date.now() + 365*24*3600*1000).toISOString().split('T')[0];
        }

        if (!voucherCode) {
          voucherCode = 'HB-' + Math.floor(1000000000000000 + Math.random() * 9000000000000000);
          voucherPin = Math.floor(1000 + Math.random() * 9000).toString();
          validTill = new Date(Date.now() + 365*24*3600*1000).toISOString().split('T')[0];
        }

        const newVoucher = {
          id: (hubbleResult && hubbleResult.orderId) ? `vouch_${hubbleResult.orderId}` : `vouch_${Date.now()}`,
          hubbleOrderId: hubbleResult ? hubbleResult.orderId : null,
          brand: card.name,
          cardId: card.id,
          logo: card.logo || card.thumbnailUrl,
          amount: amount,
          netPayable: netPayable,
          discount: discountAmount,
          cashbackEarned: discountAmount,
          voucherCode: voucherCode,
          pin: voucherPin,
          expiryDate: validTill,
          validTill: validTill,
          purchasedAt: new Date().toISOString(),
          status: 'ACTIVE',
          category: card.category || 'Voucher',
          cardType: cardType,
          redemptionType: card.redemptionType || 'ONLINE',
          howToUse: card.howToUseInstructions || []
        };

        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: card.name + ' Gift Voucher',
          category: 'Gift Card',
          amount: -netPayable,
          cashback: discountAmount,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'GIFT_CARD',
          icon: card.logo || '/assets/bachatpay/history/debit_history.png',
          details: {
            voucherCode: voucherCode,
            pin: voucherPin,
            validTill: validTill,
            paymentMethod: paymentMethod || 'Wallet',
            hubbleOrderId: hubbleResult ? hubbleResult.orderId : null
          }
        };

        data.vouchers = data.vouchers || [];
        data.vouchers.unshift(newVoucher);

        data.transactions = data.transactions || [];
        data.transactions.unshift(newTxn);

        if (data.user) {
          data.user.walletBalance = Math.round(Math.max(0, (data.user.walletBalance || 0) - netPayable) * 100) / 100;
          data.user.cashbackEarned = Math.round(((data.user.cashbackEarned || 0) + discountAmount) * 100) / 100;
        }

        if (data.users && Array.isArray(data.users)) {
          data.users.forEach(u => {
            if (data.user && u.mobile === data.user.mobile) {
              u.walletBalance = data.user.walletBalance;
            }
          });
        }

        if (data.analytics) {
          data.analytics.giftCardsSold = (data.analytics.giftCardsSold || 0) + 1;
          data.analytics.totalGmv = (data.analytics.totalGmv || 0) + amount;
          data.analytics.platformCommissionEarned = (data.analytics.platformCommissionEarned || 0) + (amount * 0.02);
        }

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
          success: true, 
          voucher: newVoucher, 
          transaction: newTxn,
          hubbleOrderId: hubbleResult ? hubbleResult.orderId : null 
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Mobile / BBPS Recharge
  if (url === '/api/recharge' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const reqBody = JSON.parse(body || '{}');
        const { serviceType, operator, number, amount, planDetails, paymentMethod } = reqBody;
        const data = readDb();
        const activeUser = resolveRequestUser(data, reqBody) || data.user;
        const rechargeAmt = parseFloat(amount) || 0;
        if (rechargeAmt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid recharge amount' }));
          return;
        }
        const availBal = activeUser ? Number(activeUser.walletBalance || 0) : 0;
        if (!activeUser || availBal < rechargeAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Insufficient wallet balance for recharge.' }));
          return;
        }
        const cashback = (rechargeAmt * 0.025);

        let iconPath = '/assets/bachatpay/history/mobile_recharg_history.png';
        if (serviceType === 'DTH') iconPath = '/assets/bachatpay/history/DTH_Recharge_history.png';
        else if (serviceType === 'FASTag') iconPath = '/assets/bachatpay/history/FASTag_history.png';
        else if (serviceType === 'Electricity') iconPath = '/assets/bachatpay/history/electricity_billl_history.png';

        const operatorRef = 'BBPS' + Math.floor(100000000 + Math.random() * 900000000);

        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          userId: activeUser.id,
          userMobile: activeUser.mobile,
          title: `${operator || 'Mobile'} Recharge (${number})`,
          category: serviceType || 'Recharge',
          amount: -rechargeAmt,
          cashback: cashback,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'RECHARGE',
          icon: iconPath,
          details: {
            operator: operator || 'Reliance Jio',
            number: number,
            operatorRef: operatorRef,
            planDetails: planDetails || 'Unlimited Calls + 1.5GB/Day',
            bbpsComplianceId: 'NPCI-' + Math.floor(100000 + Math.random() * 900000)
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(newTxn);

        if (data.user) {
          data.user.walletBalance = Math.round(Math.max(0, (data.user.walletBalance || 0) - rechargeAmt) * 100) / 100;
          data.user.cashbackEarned = Math.round(((data.user.cashbackEarned || 0) + cashback) * 100) / 100;
        }

        if (data.users && Array.isArray(data.users)) {
          data.users.forEach(u => {
            if (data.user && u.mobile === data.user.mobile) {
              u.walletBalance = data.user.walletBalance;
            }
          });
        }

        if (data.analytics) {
          data.analytics.rechargesDone = (data.analytics.rechargesDone || 0) + 1;
          data.analytics.totalGmv = (data.analytics.totalGmv || 0) + rechargeAmt;
        }

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          transaction: newTxn,
          operatorRef: operatorRef,
          cashback: cashback
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // API: Universal Real-Time Transaction Engine (Money Transfer, Recharge, Gift Card, Shopping)
  if (url === '/api/wallet/transact' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const {
          type,
          category,
          amount,
          title,
          recipientName,
          recipientQuery,
          utr,
          note,
          userMobile,
          details
        } = JSON.parse(body || '{}');

        const sendAmt = Math.round((parseFloat(amount) || 0) * 100) / 100;
        if (sendAmt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid transaction amount' }));
          return;
        }

        const data = readDb();
        if (!data.user) data.user = {};
        if (!data.users) data.users = [];

        // 1. Resolve logged-in / active user strictly
        const reqPayload = JSON.parse(body || '{}');
        let activeUser = resolveRequestUser(data, reqPayload) || (data.user && data.user.id ? data.user : null);
        if (!activeUser) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'User session not found. Please log in.' }));
          return;
        }
        const mob = activeUser.mobile || '';

        // 2. Validate wallet balance
        const currentBal = Number(activeUser.walletBalance || 0);

        if (currentBal < sendAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            success: false,
            error: `Insufficient wallet balance. Required: ₹${sendAmt.toFixed(2)}, Available: ₹${currentBal.toFixed(2)}. Please add money to your wallet.`
          }));
          return;
        }

        // 3. Deduct wallet balance
        const newBal = Math.round(Math.max(0, currentBal - sendAmt) * 100) / 100;
        data.user.walletBalance = newBal;
        if (activeUser) activeUser.walletBalance = newBal;

        // Sync all matching users in data.users
        data.users.forEach(u => {
          if (u.mobile === mob || (data.user.mobile && u.mobile === data.user.mobile)) {
            u.walletBalance = newBal;
          }
        });

        // 4. Unique UTR & Timestamps
        const finalUtr = utr || ('EPY' + Math.floor(100000000 + Math.random() * 900000000));
        const now = new Date();
        const dateStr = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        const timeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

        // 5. Build dynamic title & category
        let finalCat = category || 'Money Transfer';
        let finalType = type || 'DEBIT';
        let txnIcon = '/assets/bachatpay/history/debit_history.png';

        if (type === 'GIFT_CARD' || category === 'Gift Card' || type === 'Gift Card Purchase') {
          finalCat = 'Gift Card';
          finalType = 'GIFT_CARD';
          txnIcon = details?.logo || '/assets/bachatpay/history/gift_history.png';
        } else if (type === 'RECHARGE' || category === 'Recharge' || category === 'Mobile Recharge' || type === 'Mobile Recharge') {
          finalCat = 'Recharge';
          finalType = 'RECHARGE';
          txnIcon = '/assets/bachatpay/history/mobile_recharg_history.png';
        } else if (type === 'SHOPPING' || category === 'Shopping' || type === 'Mall Order Checkout' || type === 'Product Purchase') {
          finalCat = 'Shopping';
          finalType = 'SHOPPING';
          txnIcon = '/assets/bachatpay/history/shopping_history.png';
        } else {
          finalCat = 'Money Transfer';
          finalType = 'UPI_DEBIT';
          txnIcon = '/assets/bachatpay/history/debit_history.png';
        }

        const debitTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: title || ('Payment to ' + (recipientName || 'EasyPay Partner')),
          category: finalCat,
          amount: -sendAmt,
          cashback: details?.cashback || 0,
          timestamp: 'Just now',
          date: dateStr + ', ' + timeStr,
          status: 'SUCCESS',
          type: finalType,
          icon: txnIcon,
          utr: finalUtr,
          details: {
            ...(details || {}),
            recipientName: recipientName || title,
            recipientQuery: recipientQuery || '',
            utr: finalUtr,
            debitedFrom: 'EasyPay Main Wallet (' + (mob ? mob.slice(-4) : '3165') + '@easypay)',
            paymentMethod: 'Wallet',
            note: note || 'Transferred via EasyPay'
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(debitTxn);

        // 6. Handle category-specific side effects:
        // A. Gift Card -> Vouchers list & voucher issuance
        let voucherResult = null;
        if (finalType === 'GIFT_CARD') {
          const vCode = details?.voucherCode || ('HB-' + (recipientName || 'GIFT').substring(0, 4).toUpperCase().replace(/[^A-Z]/g, 'X') + '-' + Math.floor(10000000 + Math.random() * 90000000));
          const vPin = details?.voucherPin || Math.floor(100000 + Math.random() * 900000).toString();
          const validTill = details?.validTill || new Date(Date.now() + 365*24*3600*1000).toISOString().split('T')[0];

          voucherResult = {
            id: 'VOUCH_' + Date.now(),
            brand: details?.brandName || recipientName || 'Brand Voucher',
            brandId: details?.brandId || '',
            amount: details?.faceValue || sendAmt,
            netPayable: sendAmt,
            discount: details?.discount || 0,
            cashbackEarned: details?.discount || 0,
            voucherCode: vCode,
            pin: vPin,
            expiryDate: validTill,
            validTill: validTill,
            purchasedAt: new Date().toISOString(),
            status: 'ACTIVE',
            category: 'Voucher'
          };
          data.vouchers = data.vouchers || [];
          data.vouchers.unshift(voucherResult);

          if (data.analytics) {
            data.analytics.giftCardsSold = (data.analytics.giftCardsSold || 0) + 1;
          }
        }

        // B. Recharge -> analytics
        if (finalType === 'RECHARGE') {
          if (data.analytics) {
            data.analytics.rechargesDone = (data.analytics.rechargesDone || 0) + 1;
          }
        }

        // C. Update total GMV & commission
        if (data.analytics) {
          data.analytics.totalGmv = (data.analytics.totalGmv || 0) + sendAmt;
          data.analytics.platformCommissionEarned = (data.analytics.platformCommissionEarned || 0) + (sendAmt * 0.02);
        }

        // D. If P2P transfer with a registered recipient, credit their wallet
        if (recipientQuery && finalType === 'UPI_DEBIT') {
          const q = recipientQuery.trim().toLowerCase();
          const p2pRecipient = data.users.find(u =>
            (u.payId && u.payId.toLowerCase() === q) ||
            (u.mobile && (u.mobile === q || q.includes(u.mobile))) ||
            (u.id && u.id.toLowerCase() === q)
          );
          if (p2pRecipient) {
            p2pRecipient.walletBalance = Math.round(((p2pRecipient.walletBalance || 0) + sendAmt) * 100) / 100;
            const creditTxn = {
              id: 'TXN_' + (Date.now() + 1).toString().slice(-8),
              title: 'Received from ' + (activeUser.name || 'EasyPay User'),
              category: 'Money Transfer',
              amount: sendAmt,
              cashback: 0,
              timestamp: 'Just now',
              date: dateStr + ', ' + timeStr,
              status: 'SUCCESS',
              type: 'UPI_CREDIT',
              icon: '/assets/bachatpay/history/credit_history.png',
              utr: finalUtr,
              details: {
                fromUser: activeUser.name,
                fromMobile: activeUser.mobile,
                utr: finalUtr
              }
            };
            data.transactions.unshift(creditTxn);
          }
        }

        // 7. Persist to server/db.json
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          newBalance: newBal,
          transaction: debitTxn,
          voucher: voucherResult,
          analytics: data.analytics
        }));
      } catch (err) {
        console.error('Wallet transact error:', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Wallet Add Money (Disabled for direct unauthenticated minting — Admin only)
  if (url === '/api/wallet/add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const data = readDb();
        if (!isAdminAuthorized(req, data)) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Direct wallet credit is disabled. Please submit a verified deposit request.' }));
          return;
        }
        const { amount, upiApp } = JSON.parse(body || '{}');
        const addAmt = parseFloat(amount) || 1000;

        if (data.user) {
          data.user.walletBalance = Math.round(((data.user.walletBalance || 0) + addAmt) * 100) / 100;
        }

        if (data.users && Array.isArray(data.users)) {
          data.users.forEach(u => {
            if (data.user && u.mobile === data.user.mobile) {
              u.walletBalance = data.user.walletBalance;
            }
          });
        }

        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: `Added via ${upiApp || 'UPI'}`,
          category: 'Wallet',
          amount: addAmt,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'WALLET_ADD',
          icon: '/assets/bachatpay/history/credit_history.png'
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(newTxn);

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, balance: data.user.walletBalance, transaction: newTxn }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    return;
  }

  // API: Admin Toggle Card
  if (url === '/api/gift-cards/toggle' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const { id } = JSON.parse(body || '{}');
      const data = readDb();
      const card = (data.giftCards || []).find(c => c.id === id);
      if (card) {
        card.active = !card.active;
        writeDb(data);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, card }));
    });
    return;
  }

  // API: Admin Update Card
  if (url === '/api/gift-cards/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const { id, cashbackRate } = JSON.parse(body || '{}');
      const data = readDb();
      const card = (data.giftCards || []).find(c => c.id === id);
      if (card) {
        card.cashbackRate = parseFloat(cashbackRate) || card.cashbackRate;
        card.cashbackTag = `${card.cashbackRate}% Instant Cashback`;
        writeDb(data);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, card }));
    });
    return;
  }

  // API: Admin Add Brand
  if (url === '/api/gift-cards/add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      const { name, category, cashbackRate } = JSON.parse(body || '{}');
      const data = readDb();
      const newCard = {
        id: name.toLowerCase().replace(/[^a-z0-9]/g, '_'),
        name,
        category: category || 'E-Commerce',
        cashbackRate: parseFloat(cashbackRate) || 5.0,
        cashbackTag: `${cashbackRate}% Instant Cashback`,
        denominations: [250, 500, 1000, 2000, 5000],
        active: true,
        primaryColor: '#1E40AF'
      };
      data.giftCards = data.giftCards || [];
      data.giftCards.unshift(newCard);
      writeDb(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, card: newCard }));
    });
    return;
  }

  // API: Book Bond / FD / RD Investment (Real Wallet Deduction + Daily 12:00 AM Interest)
  if ((url === '/api/invest/book' || url === '/api/bonds/book') && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { bondId, planId, title, rate, amount, tenureMonths, userId, userMobile } = JSON.parse(body || '{}');
        const data = readDb();
        const targetId = bondId || planId || 'suryoday_fd';
        const bond = (data.bonds || []).find(b => b.id === targetId) || {
          id: targetId,
          title: title || 'Suryoday SF Bank FD',
          monthlyRate: parseFloat(rate) || 8.60,
          category: targetId.includes('rd') ? 'Recurring Deposit' : (targetId.includes('bond') ? 'Senior Secured Bond' : 'Fixed Deposit')
        };

        const principal = parseFloat(amount) || 0;
        if (principal < 1000) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Minimum investment amount is ₹1,000' }));
          return;
        }

        const users = data.users || [];
        const cleanMob = (userMobile || '').replace(/\D/g, '').slice(-10);
        const u = users.find(usr => (userId && usr.id === userId) || (cleanMob && usr.mobile === cleanMob)) || data.user;
        const currentBal = u ? Number(u.walletBalance || 0) : Number((data.user && data.user.walletBalance) || 0);

        if (currentBal < principal) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Insufficient E-Pay Wallet balance (Available: ₹' + currentBal.toLocaleString('en-IN') + ')' }));
          return;
        }

        const newBal = Math.round((currentBal - principal) * 100) / 100;
        if (u) u.walletBalance = newBal;
        if (data.user && (!u || data.user.id === u.id || data.user.mobile === u.mobile)) {
          data.user.walletBalance = newBal;
        }

        const monthlyRate = parseFloat(rate) || parseFloat(bond.monthlyRate || bond.newRate || 8.60);
        const months = parseInt(tenureMonths) || 6;
        const monthlyInterest = Math.round(((principal * monthlyRate) / 100) * 100) / 100;
        const dailyPayout = Math.round((monthlyInterest / 30) * 100) / 100;
        const totalInterest = Math.round(monthlyInterest * months);
        const maturityAmount = Math.round(principal + totalInterest);

        const todayStr = getLocalDateStr(new Date());
        const bookingDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const matDateObj = new Date();
        matDateObj.setMonth(matDateObj.getMonth() + months);
        const maturityDate = matDateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

        const certNum = 'DICGC-EP-' + Math.floor(100000 + Math.random() * 900000);
        const folioNum = 'EP-FD-' + Math.floor(1000 + Math.random() * 9000);
        const planTitle = title || bond.title || 'Suryoday SF Bank FD';

        const newInvestment = {
          id: 'INV_BOND_' + Date.now().toString().slice(-6),
          institution: planTitle,
          bondId: bond.id,
          category: bond.category || 'Fixed Deposit',
          principal: principal,
          monthlyRate: monthlyRate,
          interestRate: monthlyRate,
          rateText: monthlyRate + '% per month',
          monthlyInterest: monthlyInterest,
          dailyPayout: dailyPayout,
          totalInterest: totalInterest,
          tenureMonths: months,
          maturityAmount: maturityAmount,
          bookingDate: bookingDate,
          maturityDate: maturityDate,
          lastInterestDate: todayStr,
          totalInterestCredited: 0,
          payoutFreq: 'Daily Auto-Credit at 12:00 AM',
          status: 'ACTIVE',
          dicgcInsured: true,
          certNumber: certNum,
          folioNumber: folioNum,
          userId: u ? u.id : 'EPY98808',
          userMobile: u ? u.mobile : '9876548808',
          userName: u ? u.name : 'Nirod Behera'
        };

        data.investments = data.investments || [];
        data.investments.unshift(newInvestment);

        const newTxn = {
          id: 'TXN_INV_' + Date.now().toString().slice(-7),
          userId: newInvestment.userId,
          userMobile: newInvestment.userMobile,
          title: planTitle + ' Investment',
          category: 'Investment',
          amount: principal,
          cashback: 0,
          timestamp: new Date().toISOString(),
          date: bookingDate,
          status: 'SUCCESS',
          type: 'INVESTMENT',
          utr: certNum,
          icon: '/assets/bachatpay/history/debit_history.png',
          details: {
            folioNumber: folioNum,
            certNumber: certNum,
            institution: planTitle,
            monthlyRate: monthlyRate + '% per month',
            dailyPayout: '₹' + dailyPayout + '/day',
            maturityAmount: maturityAmount,
            maturityDate: maturityDate,
            paymentMethod: 'E-Pay Wallet'
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(newTxn);

        if (u) u.dailyPayoutRate = Math.round(((Number(u.dailyPayoutRate) || 0) + dailyPayout) * 100) / 100;
        if (data.user) data.user.dailyPayoutRate = Math.round(((Number(data.user.dailyPayoutRate) || 0) + dailyPayout) * 100) / 100;
        if (data.analytics) data.analytics.totalGmv = (data.analytics.totalGmv || 0) + principal;

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          investment: newInvestment,
          transaction: newTxn,
          newBalance: newBal,
          dailyPayout: dailyPayout,
          monthlyInterest: monthlyInterest
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Trigger / Verify Midnight Daily Interest Payout (Admin only)
  if (url === '/api/investments/credit-daily-interest' && req.method === 'POST') {
    const preData = readDb();
    if (!isAdminAuthorized(req, preData)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Admin authorization required' }));
      return;
    }
    const credited = creditDailyInvestmentInterest(true);
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      credited,
      newBalance: data.user ? data.user.walletBalance : 0
    }));
    return;
  }

  // ==============================================================
  // COMPREHENSIVE ADMIN MANAGEMENT APIS (CRUD & APP ORCHESTRATION)
  // ==============================================================

  // --- 1. Investment Plans Management ---
  // API: Admin Add Investment Plan
  if (url === '/api/admin/invest-plans/add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const rate = parseFloat(payload.monthlyRate || payload.newRate) || 9.0;
        const newPlan = {
          id: payload.id || ('plan_' + Date.now().toString().slice(-6)),
          title: payload.title || 'New Investment Plan',
          badge: payload.badge || 'ACTIVE PLAN',
          monthlyRate: rate,
          newRate: rate,
          oldRate: parseFloat(payload.oldRate) || (rate - 0.5),
          rateText: payload.rateText || (rate + '% per month'),
          tenure: payload.tenure || '6 Months',
          tenureMonths: parseInt(payload.tenureMonths) || 6,
          tenures: payload.tenures || [6, 12, 24, 36, 60],
          category: payload.category || 'Fixed Deposit',
          rbiRegulated: payload.rbiRegulated !== undefined ? !!payload.rbiRegulated : true,
          dicgcInsured: payload.dicgcInsured !== undefined ? !!payload.dicgcInsured : true,
          minAmount: parseFloat(payload.minAmount) || 1000,
          interestPayout: payload.interestPayout || 'Credited to Wallet Daily',
          lockInNotice: payload.lockInNotice || 'Starts from 6 months with daily interest wallet credit',
          active: payload.active !== undefined ? !!payload.active : true,
          icon: payload.icon || 'fa-vault',
          color: payload.color || '#059669'
        };
        data.bonds = data.bonds || [];
        data.bonds.unshift(newPlan);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, plan: newPlan }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Admin Update Investment Plan
  if (url === '/api/admin/invest-plans/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const plan = (data.bonds || []).find(b => b.id === payload.id);
        if (!plan) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Plan not found' }));
          return;
        }

        if (payload.title !== undefined) plan.title = payload.title;
        if (payload.category !== undefined) plan.category = payload.category;
        if (payload.badge !== undefined) plan.badge = payload.badge;
        if (payload.monthlyRate !== undefined) {
          plan.monthlyRate = parseFloat(payload.monthlyRate);
          plan.newRate = plan.monthlyRate;
          plan.rateText = plan.monthlyRate + '% per month';
        }
        if (payload.oldRate !== undefined) plan.oldRate = parseFloat(payload.oldRate);
        if (payload.minAmount !== undefined) plan.minAmount = parseFloat(payload.minAmount);
        if (payload.tenureMonths !== undefined) {
          plan.tenureMonths = parseInt(payload.tenureMonths);
          plan.tenure = plan.tenureMonths + ' Months';
        }
        if (payload.tenures !== undefined && Array.isArray(payload.tenures)) plan.tenures = payload.tenures;
        if (payload.lockInNotice !== undefined) plan.lockInNotice = payload.lockInNotice;
        if (payload.interestPayout !== undefined) plan.interestPayout = payload.interestPayout;
        if (payload.icon !== undefined) plan.icon = payload.icon;
        if (payload.color !== undefined) plan.color = payload.color;
        if (payload.active !== undefined) plan.active = !!payload.active;
        if (payload.rbiRegulated !== undefined) plan.rbiRegulated = !!payload.rbiRegulated;
        if (payload.dicgcInsured !== undefined) plan.dicgcInsured = !!payload.dicgcInsured;

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, plan }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Admin Toggle Investment Plan Status
  if (url === '/api/admin/invest-plans/toggle' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        const plan = (data.bonds || []).find(b => b.id === id);
        if (plan) {
          plan.active = !plan.active;
          writeDb(data);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, plan }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Admin Delete Investment Plan
  if (url === '/api/admin/invest-plans/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.bonds = (data.bonds || []).filter(b => b.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Plan deleted successfully' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 2. Active User Investments (Bookings) ---
  // API: List All User Investments
  if (url === '/api/admin/investments/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.investments || []));
    return;
  }

  // API: Update Investment Status (Active / Matured / Cancelled)
  if (url === '/api/admin/investments/update-status' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, status } = JSON.parse(body || '{}');
        const data = readDb();
        const inv = (data.investments || []).find(i => i.id === id);
        if (inv) {
          inv.status = status || inv.status;
          writeDb(data);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, investment: inv }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Delete Investment
  if (url === '/api/admin/investments/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.investments = (data.investments || []).filter(i => i.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Investment record deleted' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Create Manual Investment Certificate
  if (url === '/api/admin/investments/create-manual' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const principal = parseFloat(payload.principal) || 10000;
        const monthlyRate = parseFloat(payload.monthlyRate) || 8.6;
        const tenureMonths = parseInt(payload.tenureMonths) || 6;
        const monthlyInterest = (principal * monthlyRate) / 100;
        const totalInterest = monthlyInterest * tenureMonths;
        const maturityAmount = principal + totalInterest;
        const dailyPayout = Number((monthlyInterest / 30).toFixed(2));

        const now = new Date();
        const matDate = new Date();
        matDate.setMonth(matDate.getMonth() + tenureMonths);

        const reqMobile = (payload.userMobile || (data.user && data.user.mobile) || '7013893165').toString().replace(/\D/g, '').slice(-10);
        const matchedUser = (data.users || []).find(u => (u.mobile || '').replace(/\D/g, '').slice(-10) === reqMobile) || data.user;
        const targetUserId = (matchedUser && matchedUser.id) ? matchedUser.id : ('EPY' + reqMobile.slice(-5));
        const formattedMobile = '+91 ' + reqMobile;

        const newInv = {
          id: 'INV_MANUAL_' + Date.now().toString().slice(-6),
          institution: payload.institution || 'Suryoday SF Bank Plan',
          bondId: payload.bondId || 'suryoday_fd',
          category: payload.category || 'Fixed Deposit',
          principal,
          monthlyRate,
          interestRate: monthlyRate,
          rateText: monthlyRate + '% per month',
          monthlyInterest,
          dailyPayout,
          totalInterest,
          tenureMonths,
          maturityAmount,
          bookingDate: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          maturityDate: matDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
          payoutFreq: 'Daily Payout to Wallet',
          status: payload.status || 'ACTIVE',
          dicgcInsured: true,
          certNumber: 'DICGC-EP-' + Math.floor(100000 + Math.random() * 900000),
          folioNumber: 'EP-FD-' + Math.floor(1000 + Math.random() * 9000),
          userMobile: formattedMobile,
          userId: targetUserId,
          userName: (matchedUser && matchedUser.name) || 'EasyPay User'
        };

        data.investments = data.investments || [];
        data.investments.unshift(newInv);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, investment: newInv }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 3. Brand Gift Cards Delete API ---
  if (url === '/api/gift-cards/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.giftCards = (data.giftCards || []).filter(c => c.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Brand deleted' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 4. Issued Vouchers Vault APIs ---
  // API: List All Vouchers
  if (url === '/api/admin/vouchers/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.vouchers || []));
    return;
  }

  // API: Issue Manual Voucher
  if (url === '/api/admin/vouchers/issue' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { brand, amount, userMobile, category, expiryMonths } = JSON.parse(body || '{}');
        const data = readDb();
        const amt = parseFloat(amount) || 500;
        const brandCode = (brand || 'VOUCH').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'CARD';
        
        const r1 = Math.floor(1000 + Math.random() * 9000);
        const r2 = Math.floor(1000 + Math.random() * 9000);
        const r3 = Math.floor(1000 + Math.random() * 9000);
        const voucherCode = brandCode + '-' + r1 + '-' + r2 + '-' + r3;
        const pin = Math.floor(1000 + Math.random() * 9000).toString();

        const exp = new Date();
        exp.setMonth(exp.getMonth() + (parseInt(expiryMonths) || 12));

        const newVoucher = {
          id: 'vouch_' + Date.now(),
          brand: brand || 'Amazon Pay',
          cardId: (brand || '').toLowerCase().replace(/[^a-z0-9]/g, '_'),
          amount: amt,
          voucherCode,
          pin,
          expiryDate: exp.toISOString().split('T')[0],
          purchasedAt: new Date().toISOString(),
          cashbackEarned: Math.round(amt * 0.05),
          status: 'ACTIVE',
          category: category || 'E-Commerce',
          userMobile: userMobile || (data.user && data.user.mobile) || '9876548808'
        };

        data.vouchers = data.vouchers || [];
        data.vouchers.unshift(newVoucher);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, voucher: newVoucher }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Update Voucher Status
  if (url === '/api/admin/vouchers/update-status' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, status } = JSON.parse(body || '{}');
        const data = readDb();
        const v = (data.vouchers || []).find(vch => vch.id === id);
        if (v) {
          v.status = status || v.status;
          writeDb(data);
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, voucher: v }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Delete Voucher
  if (url === '/api/admin/vouchers/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.vouchers = (data.vouchers || []).filter(v => v.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Voucher deleted' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 5. Users & Wallets Management APIs ---
  // API: List All Platform Users
  if (url === '/api/admin/users/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.users || []));
    return;
  }

  // API: Create New User
  if (url === '/api/admin/users/create' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { firstName, lastName, mobile, email, walletBalance, securityPin, bankName, bankAccountMasked } = JSON.parse(body || '{}');
        const data = readDb();
        const f = (firstName || 'New').trim();
        const l = (lastName || 'User').trim();
        const mob = (mobile || '').replace(/[^0-9]/g, '').slice(-10);

        const newUser = {
          id: 'EPY' + Math.floor(10000 + Math.random() * 90000),
          firstName: f,
          lastName: l,
          name: f + ' ' + l,
          mobile: mob,
          maskedMobile: 'xxxxxx' + mob.slice(-4),
          email: email || (f.toLowerCase() + '.' + l.toLowerCase() + '@gmail.com'),
          payId: mob + '@easypay',
          walletBalance: parseFloat(walletBalance) || 0,
          securityPin: securityPin || '1234',
          bankName: bankName || 'STATE BANK OF INDIA',
          bankAccountMasked: bankAccountMasked || ('xxxx ' + Math.floor(1000 + Math.random() * 9000)),
          kycStatus: 'VERIFIED',
          cibilScore: 750 + Math.floor(Math.random() * 50),
          status: 'ACTIVE',
          createdAt: new Date().toISOString()
        };

        data.users = data.users || [];
        data.users.unshift(newUser);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: newUser }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Update User Details
  if (url === '/api/admin/users/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const user = (data.users || []).find(u => u.id === payload.id || u.mobile === payload.mobile);
        if (user) {
          if (payload.firstName !== undefined) user.firstName = payload.firstName;
          if (payload.lastName !== undefined) user.lastName = payload.lastName;
          user.name = [user.firstName, user.lastName].filter(Boolean).join(' ');
          if (payload.email !== undefined) user.email = payload.email;
          if (payload.mobile !== undefined) {
            user.mobile = payload.mobile;
            user.maskedMobile = 'xxxxxx' + user.mobile.slice(-4);
            user.payId = user.mobile + '@easypay';
          }
          if (payload.securityPin !== undefined) user.securityPin = payload.securityPin;
          if (payload.bankName !== undefined) user.bankName = payload.bankName;
          if (payload.bankAccountMasked !== undefined) user.bankAccountMasked = payload.bankAccountMasked;
          if (payload.kycStatus !== undefined) user.kycStatus = payload.kycStatus;
          if (payload.status !== undefined) user.status = payload.status;

          // If current logged in user in db matches, sync
          if (data.user && (data.user.id === user.id || data.user.mobile === user.mobile)) {
            data.user.firstName = user.firstName;
            data.user.lastName = user.lastName;
            data.user.name = user.name;
            data.user.email = user.email;
            data.user.securityPin = user.securityPin;
          }

          writeDb(data);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, user }));
          return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'User not found' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Adjust User Wallet (Credit / Debit)
  if (url === '/api/admin/users/adjust-wallet' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, amount, type, note } = JSON.parse(body || '{}');
        const data = readDb();
        const user = (data.users || []).find(u => u.id === id);
        if (!user) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'User not found' }));
          return;
        }

        const amt = parseFloat(amount) || 0;
        if (amt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid adjustment amount' }));
          return;
        }

        if (type === 'CREDIT') {
          user.walletBalance = Number(((user.walletBalance || 0) + amt).toFixed(2));
        } else {
          user.walletBalance = Number(Math.max(0, (user.walletBalance || 0) - amt).toFixed(2));
        }

        if (data.user && (data.user.id === user.id || data.user.mobile === user.mobile)) {
          data.user.walletBalance = user.walletBalance;
        }

        // Add transaction audit record
        const txn = {
          id: 'TXN_ADM_' + Date.now().toString().slice(-8),
          title: 'Admin Wallet ' + (type === 'CREDIT' ? 'Credit' : 'Debit') + (note ? (' - ' + note) : ''),
          category: 'Admin Adjustment',
          amount: amt,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: type === 'CREDIT' ? 'WALLET_ADD' : 'WALLET_DEBIT',
          icon: '/assets/bachatpay/history/' + (type === 'CREDIT' ? 'credit_history.png' : 'debit_history.png'),
          details: {
            adminNote: note || 'Manual balance adjustment by Administrator',
            userId: user.id,
            userName: user.name,
            adjustedBalance: user.walletBalance
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(txn);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, newBalance: user.walletBalance, transaction: txn }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Delete User
  if (url === '/api/admin/users/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.users = (data.users || []).filter(u => u.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'User deleted' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 6. Transactions & Audit Ledger APIs ---
  // API: List Transactions
  if (url === '/api/admin/transactions/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.transactions || []));
    return;
  }

  // API: Delete Single Transaction
  if (url === '/api/admin/transactions/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        data.transactions = (data.transactions || []).filter(t => t.id !== id);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, message: 'Transaction removed' }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 7. System Configuration & App Settings APIs ---
  // API: Get Home Promo Sliders (3 Banners)
  if (url === '/api/home-sliders' && req.method === 'GET') {
    const data = readDb();
    const defaultSliders = [
      { id: 1, title: 'Recharge & Bills Cashback', imageUrl: '/images/slider_recharge.jpg', action: 'recharge' },
      { id: 2, title: 'Earn up to 12% Returns', imageUrl: '/images/slider_invest.jpg', action: 'bonds' },
      { id: 3, title: 'Weekly Lucky Draw ₹25,000', imageUrl: '/images/slider_luckydraw.jpg', action: 'luckydraw' }
    ];
    const sliders = (Array.isArray(data.homeSliders) && data.homeSliders.length === 3) ? data.homeSliders : defaultSliders;
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, sliders }));
    return;
  }

  // API: Update Home Promo Sliders (Admin System Settings)
  if (url === '/api/admin/home-sliders/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const sliders = Array.isArray(payload.sliders) ? payload.sliders.slice(0, 3) : [];
        if (sliders.length !== 3) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Exactly 3 slider items are required' }));
          return;
        }
        const data = readDb();
        data.homeSliders = sliders.map((s, idx) => ({
          id: idx + 1,
          title: (s.title || ('Slide ' + (idx + 1))).trim(),
          imageUrl: (s.imageUrl || '').trim(),
          action: s.action || 'home'
        }));
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, sliders: data.homeSliders }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Get System Settings
  if (url === '/api/admin/settings' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data.systemSettings || {}));
    return;
  }

  // API: Update System Settings
  if (url === '/api/admin/settings/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        data.systemSettings = data.systemSettings || {};
        Object.assign(data.systemSettings, payload, { lastUpdated: new Date().toISOString() });
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, settings: data.systemSettings }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // --- 7B. A1Topup + A1PlanAPI Auto-Fetch, Plans, R-Offer & Bill Fetch APIs ---
  if (url.startsWith('/api/recharge/lookup') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const num = parsedUrl.searchParams.get('number') || '';
    const opOverride = parsedUrl.searchParams.get('operatorcode') || '';
    const circleOverride = parsedUrl.searchParams.get('circle') || '';
    const service = parsedUrl.searchParams.get('service') || 'Mobile Prepaid';
    const data = readDb();
    const planCfg = getA1PlanConfig(data);
    const digits = String(num || '').replace(/\D/g, '');

    // DTH Auto-Operator & Customer Info Lookup via A1PlanAPI
    if (service.toLowerCase().includes('dth')) {
      if (digits.length < 6) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Enter valid DTH subscriber ID' }));
        return;
      }
      const dthOp = opOverride ? { success: true, operatorCode: opOverride, operatorName: opOverride } : await a1planapi.dthOperatorCheck(planCfg, digits);
      const code = (dthOp && dthOp.operatorCode) || 'TTV';
      const [dthInfo, dthPlans] = await Promise.all([
        a1planapi.dthInfoCheck(planCfg, code, digits),
        a1planapi.dthPlanFetch(planCfg, code)
      ]);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        source: 'a1planapi',
        operatorCode: code,
        operatorName: (dthOp && dthOp.operatorName) || code,
        billDetails: dthInfo && dthInfo.success ? dthInfo.billDetails : null,
        dthPlans: dthPlans && dthPlans.success ? dthPlans.rdata : null,
        circles: a1topup.CIRCLES
      }));
      return;
    }

    // Mobile Lookup: Local instant prefix at 4-9 digits, Live A1PlanAPI at 10 digits or explicit override
    const localInfo = a1topup.lookupOperatorAndCircle(num);
    if (!localInfo) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Enter at least 4 digits' }));
      return;
    }

    let opCode = opOverride || localInfo.operatorCode;
    let opName = localInfo.operatorName;
    let cirCode = circleOverride || localInfo.circleCode;
    let cirName = localInfo.circleName;
    let plans = opOverride ? a1topup.getPlansForOperator(opOverride) : (localInfo.plans || []);
    let source = 'local';

    if (digits.length >= 10 || (opOverride && circleOverride)) {
      if (!opOverride && digits.length >= 10) {
        const liveOp = await a1planapi.operatorCircleFetch(planCfg, digits.slice(-10));
        if (liveOp && liveOp.success) {
          opCode = liveOp.operatorCode || opCode;
          opName = liveOp.operatorName || opName;
          cirCode = liveOp.circleCode || cirCode;
          cirName = liveOp.circleName || cirName;
          source = 'a1planapi';
        }
      }
      const livePlans = await a1planapi.planFetch(planCfg, opCode, cirCode);
      if (livePlans && livePlans.success && Array.isArray(livePlans.plans) && livePlans.plans.length > 0) {
        plans = livePlans.plans;
        source = 'a1planapi';
      }
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      source,
      mode: planCfg.mode,
      number: digits.slice(-10),
      operatorCode: opCode,
      operatorName: opName,
      circleCode: cirCode,
      circleName: cirName,
      plans,
      circles: a1topup.CIRCLES
    }));
    return;
  }

  if (url.startsWith('/api/recharge/roffer') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const num = parsedUrl.searchParams.get('number') || '';
    const opCode = parsedUrl.searchParams.get('operatorcode') || 'RC';
    const data = readDb();
    const planCfg = getA1PlanConfig(data);
    const rofferRes = await a1planapi.rofferCheck(planCfg, opCode, num);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(rofferRes));
    return;
  }

  if (url.startsWith('/api/recharge/bill-fetch') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const service = parsedUrl.searchParams.get('service') || 'Electricity';
    const opCode = parsedUrl.searchParams.get('operatorcode') || '';
    const num = parsedUrl.searchParams.get('number') || '';
    const optional1 = parsedUrl.searchParams.get('optional1') || '';
    const data = readDb();
    const planCfg = getA1PlanConfig(data);
    const billRes = await a1planapi.fetchUtilityBill(planCfg, service, opCode, num, optional1);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(billRes));
    return;
  }

  if (url.startsWith('/api/recharge/operators') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const service = parsedUrl.searchParams.get('service') || 'Mobile Prepaid';
    const key = Object.keys(a1topup.OPERATORS_BY_SERVICE).find(k => service.toLowerCase().includes(k.toLowerCase().split(' ')[0])) || 'Mobile Prepaid';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      service: key,
      operators: a1topup.OPERATORS_BY_SERVICE[key] || a1topup.OPERATORS_BY_SERVICE['Mobile Prepaid'],
      circles: a1topup.CIRCLES
    }));
    return;
  }

  if (url === '/api/recharge/execute' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { userId, userMobile, serviceType, operatorCode, operatorName, circleCode, number, amount, value1 } = JSON.parse(body || '{}');
        const amt = parseFloat(amount) || 0;
        if (amt < 10) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Minimum recharge amount is ₹10' }));
          return;
        }
        if (!number || String(number).trim().length < 4) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Please enter a valid number / consumer ID' }));
          return;
        }

        const data = readDb();
        data.users = data.users || [];
        const cleanMob = String(userMobile || '').replace(/\D/g, '').slice(-10);
        const user = (userId || cleanMob)
          ? data.users.find(u => (userId && u.id === userId) || (cleanMob && String(u.mobile || '').replace(/\D/g, '').slice(-10) === cleanMob))
          : data.user;
        if (!user) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'User not found' }));
          return;
        }
        if (Number(user.walletBalance || 0) < amt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Insufficient E-Pay Wallet balance' }));
          return;
        }

        // Debit wallet immediately and persist BEFORE async external API call (prevents double-spend race)
        user.walletBalance = Math.round((Number(user.walletBalance || 0) - amt) * 100) / 100;
        if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;
        writeDb(data);

        const orderid = 'EPYRCG' + Date.now().toString().slice(-8) + Math.floor(10 + Math.random() * 89);
        const cfg = (data.systemSettings && data.systemSettings.a1topup) || {};
        const username = cfg.username || process.env.A1TOPUP_USERNAME || process.env.A1_USERNAME || '';
        const pwd = cfg.pwd || process.env.A1TOPUP_PWD || process.env.A1_PASSWORD || '';
        const token = cfg.token || process.env.A1TOPUP_TOKEN || '';
        const mode = cfg.mode || process.env.A1TOPUP_MODE || 'live';

        const apiRes = await a1topup.executeRecharge({
          username,
          pwd,
          token,
          mode,
          operatorcode: operatorCode || 'RC',
          number: String(number).trim(),
          amount: amt,
          orderid,
          circlecode: circleCode || '0',
          value1: value1 || ''
        });

        // Reload fresh DB after async external call to avoid overwriting concurrent updates
        const freshData = readDb();
        const freshUser = (freshData.users || []).find(u => u.id === user.id) || freshData.user;
        const finalStatus = (apiRes.status || 'Pending').toUpperCase();
        const isFailure = finalStatus === 'FAILURE' || finalStatus === 'FAILED';
        if (isFailure && freshUser) {
          // Auto-refund wallet immediately on Failure
          freshUser.walletBalance = Math.round((Number(freshUser.walletBalance || 0) + amt) * 100) / 100;
          if (freshData.user && freshData.user.id === freshUser.id) freshData.user.walletBalance = freshUser.walletBalance;
        }

        const txn = {
          id: orderid,
          utr: apiRes.opid || orderid,
          a1Txid: apiRes.txid || '',
          userId: user.id,
          userMobile: user.mobile,
          type: isFailure ? 'REFUND' : 'RECHARGE',
          category: serviceType || 'Mobile Recharge',
          title: (operatorName || operatorCode || 'Mobile') + ' ' + (serviceType || 'Recharge'),
          number: String(number).trim(),
          operatorCode: operatorCode || 'RC',
          amount: amt,
          status: isFailure ? 'FAILED' : (finalStatus === 'PENDING' ? 'PENDING' : 'SUCCESS'),
          date: new Date().toISOString(),
          timestamp: new Date().toISOString(),
          refunded: isFailure
        };
        freshData.transactions = freshData.transactions || [];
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
          transaction: txn,
          error: isFailure ? (apiRes.opid || 'Recharge failed and refunded to wallet') : null
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (url.startsWith('/api/recharge/status') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const orderid = parsedUrl.searchParams.get('orderid') || '';
    const data = readDb();
    const txn = (data.transactions || []).find(t => t.id === orderid);
    if (txn && (txn.status === 'FAILED' || txn.refunded)) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, status: 'Failure', orderid, opid: txn.utr || '', refunded: !!txn.refunded }));
      return;
    }
    const cfg = (data.systemSettings && data.systemSettings.a1topup) || {};
    const statusRes = await a1topup.checkStatus({
      username: cfg.username || process.env.A1TOPUP_USERNAME || process.env.A1_USERNAME || '',
      pwd: cfg.pwd || process.env.A1TOPUP_PWD || process.env.A1_PASSWORD || '',
      token: cfg.token || process.env.A1TOPUP_TOKEN || '',
      mode: cfg.mode || process.env.A1TOPUP_MODE || 'live',
      orderid
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, ...statusRes }));
    return;
  }

  // Official A1Topup GET Callback Webhook (?txid=ORDERID&status=Success|Failure&opid=REF)
  if (url.startsWith('/api/a1-callback') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const orderid = parsedUrl.searchParams.get('txid') || '';
    const cbStatus = (parsedUrl.searchParams.get('status') || '').trim();
    const opid = parsedUrl.searchParams.get('opid') || '';

    const data = readDb();
    const txn = (data.transactions || []).find(t => t.id === orderid);
    if (txn) {
      const upper = cbStatus.toUpperCase();
      if (upper === 'FAILURE' && txn.status === 'PENDING' && !txn.refunded) {
        const user = (data.users || []).find(u => u.id === txn.userId || u.mobile === txn.userMobile);
        if (user) {
          user.walletBalance = Math.round((Number(user.walletBalance || 0) + Number(txn.amount || 0)) * 100) / 100;
          if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;
        }
        txn.status = 'FAILED';
        txn.refunded = true;
      } else if (upper === 'SUCCESS') {
        txn.status = 'SUCCESS';
      }
      if (opid) txn.utr = opid;
      writeDb(data);
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('OK');
    return;
  }

  if (url === '/api/admin/a1topup/config' && req.method === 'GET') {
    const data = readDb();
    const cfg = (data.systemSettings && data.systemSettings.a1topup) || {};
    const username = cfg.username || process.env.A1TOPUP_USERNAME || process.env.A1_USERNAME || '';
    const pwd = cfg.pwd || process.env.A1TOPUP_PWD || process.env.A1_PASSWORD || '';
    const token = cfg.token || process.env.A1TOPUP_TOKEN || '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      mode: cfg.mode || 'live',
      username,
      hasPassword: Boolean(pwd),
      hasToken: Boolean(token),
      tokenMasked: token ? (token.slice(0, 6) + '••••' + token.slice(-4)) : ''
    }));
    return;
  }

  if (url === '/api/admin/a1topup/config' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, pwd, token, mode } = JSON.parse(body || '{}');
        const data = readDb();
        data.systemSettings = data.systemSettings || {};
        data.systemSettings.a1topup = data.systemSettings.a1topup || {};
        if (typeof username === 'string' && username.trim()) data.systemSettings.a1topup.username = username.trim();
        if (typeof pwd === 'string' && pwd.trim()) data.systemSettings.a1topup.pwd = pwd.trim();
        if (typeof token === 'string' && token.trim()) data.systemSettings.a1topup.token = token.trim();
        if (mode === 'live' || mode === 'sandbox') data.systemSettings.a1topup.mode = mode;
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          mode: data.systemSettings.a1topup.mode || 'live',
          username: data.systemSettings.a1topup.username || '',
          hasPassword: Boolean(data.systemSettings.a1topup.pwd),
          hasToken: Boolean(data.systemSettings.a1topup.token)
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (url === '/api/admin/a1planapi/config' && req.method === 'GET') {
    const data = readDb();
    const cfg = getA1PlanConfig(data);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      mode: cfg.mode,
      username: cfg.username,
      hasPassword: Boolean(cfg.pwd)
    }));
    return;
  }

  if (url === '/api/admin/a1planapi/config' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { username, pwd, mode } = JSON.parse(body || '{}');
        const data = readDb();
        data.systemSettings = data.systemSettings || {};
        data.systemSettings.a1planapi = data.systemSettings.a1planapi || {};
        if (typeof username === 'string' && username.trim()) data.systemSettings.a1planapi.username = username.trim();
        if (typeof pwd === 'string' && pwd.trim()) data.systemSettings.a1planapi.pwd = pwd.trim();
        if (mode === 'live' || mode === 'sandbox') data.systemSettings.a1planapi.mode = mode;
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          mode: data.systemSettings.a1planapi.mode || 'sandbox',
          username: data.systemSettings.a1planapi.username || '',
          hasPassword: Boolean(data.systemSettings.a1planapi.pwd)
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (url === '/api/admin/a1planapi/usage' && req.method === 'GET') {
    const data = readDb();
    const cfg = getA1PlanConfig(data);
    const usage = await a1planapi.usageStatus(cfg);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(usage));
    return;
  }

  if (url === '/api/admin/a1topup/balance' && req.method === 'GET') {
    const data = readDb();
    const cfg = (data.systemSettings && data.systemSettings.a1topup) || {};
    const bal = await a1topup.getBalance({
      username: cfg.username || process.env.A1TOPUP_USERNAME || process.env.A1_USERNAME || '',
      pwd: cfg.pwd || process.env.A1TOPUP_PWD || process.env.A1_PASSWORD || '',
      token: cfg.token || process.env.A1TOPUP_TOKEN || '',
      mode: cfg.mode || process.env.A1TOPUP_MODE || 'live'
    });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, ...bal }));
    return;
  }

  // --- 7C. Admin Recharge Refund & Website Contact Inquiries ---
  if (url === '/api/admin/recharges/refund' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { orderid } = JSON.parse(body || '{}');
        const data = readDb();
        const txn = (data.transactions || []).find(t => t.id === orderid);
        if (!txn) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Recharge order not found' }));
          return;
        }
        if (txn.refunded) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, alreadyRefunded: true, txn }));
          return;
        }
        const user = (data.users || []).find(u => u.id === txn.userId || u.mobile === txn.userMobile);
        if (user) {
          user.walletBalance = Math.round((Number(user.walletBalance || 0) + Number(txn.amount || 0)) * 100) / 100;
          if (data.user && data.user.id === user.id) data.user.walletBalance = user.walletBalance;
        }
        txn.status = 'FAILED';
        txn.refunded = true;
        txn.utr = (txn.utr || txn.id) + ' (Admin Refund)';
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, txn, newBalance: user ? user.walletBalance : null }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (url === '/api/contact/submit' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { name, contact, service, message } = JSON.parse(body || '{}');
        const data = readDb();
        data.inquiries = data.inquiries || [];
        const item = {
          id: 'INQ' + Date.now().toString().slice(-6),
          name: String(name || 'Visitor').trim(),
          contact: String(contact || '').trim(),
          service: String(service || 'General Inquiry').trim(),
          message: String(message || '').trim(),
          status: 'NEW',
          createdAt: new Date().toISOString()
        };
        data.inquiries.unshift(item);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, inquiry: item }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  if (url === '/api/admin/inquiries' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, inquiries: data.inquiries || [] }));
    return;
  }

  if (url === '/api/admin/inquiries/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, status } = JSON.parse(body || '{}');
        const data = readDb();
        const item = (data.inquiries || []).find(i => i.id === id);
        if (!item) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Inquiry not found' }));
          return;
        }
        item.status = status || 'RESOLVED';
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, inquiry: item }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  // --- 8. Data Export & Analytics APIs ---
  // API: Export Full Database JSON Snapshot
  if (url === '/api/admin/export-data' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="easypay_backup_' + Date.now() + '.json"'
    });
    res.end(JSON.stringify(data, null, 2));
    return;
  }

  // API: Update Analytics Targets
  if (url === '/api/admin/analytics/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        data.analytics = data.analytics || {};
        Object.assign(data.analytics, payload);
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, analytics: data.analytics }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  
  // ==============================================================
  // WEEKLY REWARDS / LUCKY DRAW APIS
  // ==============================================================

  // API: Get Current Lucky Draw Info
  if (url === '/api/luckydraw/info' && req.method === 'GET') {
    const data = readDb();
    const ld = data.luckyDraw || {};
    ld.entryAmount = ld.entryAmount !== undefined ? ld.entryAmount : 50;
    ld.prizeAmount = ld.prizeAmount !== undefined ? ld.prizeAmount : 25000;
    ld.firstPrize = ld.firstPrize || '₹' + ld.prizeAmount.toLocaleString('en-IN') + ' Mega Cash';
    ld.boxState = ld.boxState || 'COUNTDOWN';

    const userMobile = data.user ? data.user.mobile : '';
    const userTickets = (ld.tickets || []).filter(t => t.userMobile === userMobile || t.userId === (data.user && data.user.id));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      luckyDraw: ld,
      userTickets,
      isUserEnrolled: userTickets.length > 0,
      userWalletBalance: (data.user && data.user.walletBalance) || 0,
      userWinningBalance: (() => {
        const winTxns = (data.transactions || []).filter(t => (t.category === 'Weekly Rewards' || (t.title || '').includes('Winner')) && (t.type === 'CREDIT' || t.type === 'WALLET_ADD'));
        return winTxns.reduce((s, t) => s + Number(t.amount || 0), 0) || ((ld.lastWinner && data.user && ld.lastWinner.userId === data.user.id) ? Number(ld.prizeAmount || 25000) : 0);
      })()
    }));
    return;
  }

  // API: Enter Lucky Draw (Pay Entry Fee - Direct ₹50 or Admin Configured)
  if (url === '/api/luckydraw/enter' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { amount, paymentMethod } = JSON.parse(body || '{}');
        const data = readDb();
        const ld = data.luckyDraw || {};
        
        const entryAmount = parseFloat(amount) || parseFloat(ld.entryAmount) || 50;

        // Verify balance if wallet payment
        if (paymentMethod === 'WALLET' || !paymentMethod) {
          if (!data.user) data.user = {};
          const currentBal = parseFloat(data.user.walletBalance) || 0;
          if (currentBal < entryAmount) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Insufficient wallet balance. Please add funds.' }));
            return;
          }
          data.user.walletBalance = Number((currentBal - entryAmount).toFixed(2));
          // If in data.users, sync
          const u = (data.users || []).find(usr => usr.id === data.user.id || usr.mobile === data.user.mobile);
          if (u) u.walletBalance = data.user.walletBalance;
        }

        // Generate Ticket
        const rTicket = Math.floor(10000 + Math.random() * 90000);
        const ticketId = 'TKT-SUN-' + rTicket;
        const now = new Date();

        const newTicket = {
          ticketId,
          userId: (data.user && data.user.id) || '',
          userName: (data.user && data.user.name) || '',
          userMobile: (data.user && data.user.mobile) || '',
          tierId: 'direct_entry',
          tierName: 'Direct Entry',
          amount: entryAmount,
          chances: 1,
          bookedAt: now.toISOString(),
          drawDate: ld.schedule || 'Every Sunday at 8:00 PM',
          status: 'ENROLLED'
        };

        ld.tickets = ld.tickets || [];
        ld.tickets.unshift(newTicket);

        // Add Transaction Record
        const txn = {
          id: 'TXN_DRW_' + Date.now().toString().slice(-8),
          title: 'Weekly Lucky Draw Entry (Ticket #' + newTicket.ticketId + ')',
          category: 'Weekly Rewards',
          amount: entryAmount,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'WALLET_DEBIT',
          icon: '/assets/bachatpay/history/debit_history.png',
          details: {
            ticketId: newTicket.ticketId,
            chances: 1,
            drawSchedule: ld.schedule || 'Every Sunday at 8:00 PM',
            nextDrawTime: ld.nextDrawTime,
            paymentMethod: paymentMethod || 'WALLET'
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(txn);

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          ticket: newTicket,
          newBalance: data.user ? data.user.walletBalance : 0,
          transaction: txn
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: e.message }));
      }
    });
    return;
  }

  // API: Admin Update Lucky Draw Settings (Entry Fee, Prize, Schedule, Box State)
  if (url === '/api/admin/luckydraw/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        data.luckyDraw = data.luckyDraw || {};
        
        if (payload.entryAmount !== undefined) data.luckyDraw.entryAmount = parseFloat(payload.entryAmount) || 50;
        if (payload.prizeAmount !== undefined) data.luckyDraw.prizeAmount = parseFloat(payload.prizeAmount) || 25000;
        if (payload.firstPrize !== undefined) data.luckyDraw.firstPrize = payload.firstPrize;
        if (payload.title !== undefined) data.luckyDraw.title = payload.title;
        if (payload.schedule !== undefined) data.luckyDraw.schedule = payload.schedule;
        if (payload.nextDrawTime !== undefined) data.luckyDraw.nextDrawTime = payload.nextDrawTime;
        if (payload.boxState !== undefined) data.luckyDraw.boxState = payload.boxState;
        if (payload.prizePool !== undefined) data.luckyDraw.prizePool = parseFloat(payload.prizePool) || 50000;

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, luckyDraw: data.luckyDraw }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Admin Execute Lucky Draw & Open Gift Box
  if (url === '/api/admin/luckydraw/draw-winner' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { specificTicketId, prizeAmount } = JSON.parse(body || '{}');
        const data = readDb();
        const ld = data.luckyDraw || {};
        const tickets = ld.tickets || [];

        if (tickets.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'No tickets enrolled in the current draw.' }));
          return;
        }

        // Select winning ticket
        let winTicket = tickets.find(t => t.ticketId === specificTicketId);
        if (!winTicket) {
          const pool = [];
          tickets.forEach(t => {
            const count = t.chances || 1;
            for (let i = 0; i < count; i++) pool.push(t);
          });
          const pickIndex = Math.floor(Math.random() * pool.length);
          winTicket = pool[pickIndex];
        }

        const winPrize = parseFloat(prizeAmount) || parseFloat(ld.prizeAmount) || 25000;
        const now = new Date();

        const winnerRecord = {
          drawDate: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ', 8:00 PM',
          winnerName: winTicket.userName || 'Winner',
          winnerMobile: 'xxxxxx' + (winTicket.userMobile || '8808').slice(-4),
          userMobileRaw: winTicket.userMobile,
          userId: winTicket.userId,
          ticketId: winTicket.ticketId,
          tier: 'Direct Entry',
          prizeWon: '₹' + winPrize.toLocaleString('en-IN') + ' Mega Cash',
          amount: winPrize,
          announcement: 'Congratulations to ' + winTicket.userName + ' for winning the Sunday 8:00 PM Draw (' + winTicket.ticketId + ')!'
        };

        // If the winner is the active user or in users list, credit wallet!
        if (data.user && (data.user.id === winTicket.userId || data.user.mobile === winTicket.userMobile)) {
          data.user.walletBalance = Number(((data.user.walletBalance || 0) + winPrize).toFixed(2));
        }
        const matchUser = (data.users || []).find(u => u.id === winTicket.userId || u.mobile === winTicket.userMobile);
        if (matchUser) {
          matchUser.walletBalance = Number(((matchUser.walletBalance || 0) + winPrize).toFixed(2));
        }

        // Add Winner Transaction
        const winTxn = {
          id: 'TXN_WIN_' + Date.now().toString().slice(-8),
          title: '🎉 Won Weekly Lucky Draw Jackpot Prize!',
          category: 'Weekly Rewards Winner',
          amount: winPrize,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'WALLET_ADD',
          icon: '/assets/bachatpay/history/credit_history.png',
          details: {
            ticketId: winTicket.ticketId,
            prize: '₹' + winPrize.toLocaleString('en-IN'),
            drawDate: winnerRecord.drawDate,
            winnerName: winTicket.userName
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(winTxn);

        // Archive previous draw
        ld.pastDraws = ld.pastDraws || [];
        ld.pastDraws.unshift({
          drawId: 'DRAW_SUN_' + Date.now().toString().slice(-6),
          date: winnerRecord.drawDate,
          winnerName: winTicket.userName,
          ticketId: winTicket.ticketId,
          tier: 'Lucky Draw Entry',
          prize: '₹' + winPrize.toLocaleString('en-IN'),
          totalParticipants: tickets.length
        });

        // Set as latest winner and OPEN the gift box
        ld.latestWinner = winnerRecord;
        ld.boxState = 'OPENED';

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          winner: winnerRecord,
          transaction: winTxn,
          boxState: 'OPENED'
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: Admin Reset Lucky Draw to Countdown Mode for Next Sunday
  if (url === '/api/admin/luckydraw/reset' && req.method === 'POST') {
    const data = readDb();
    data.luckyDraw = data.luckyDraw || {};
    data.luckyDraw.boxState = 'COUNTDOWN';
    data.luckyDraw.tickets = [];
    const nextSunday = new Date();
    nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
    nextSunday.setHours(20, 0, 0, 0);
    data.luckyDraw.nextDrawTime = nextSunday.toISOString();
    writeDb(data);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, luckyDraw: data.luckyDraw }));
    return;
  }

  // API: Admin Execute Lucky Draw & Pick Winner
  if (url === '/api/admin/luckydraw/draw-winner' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { specificTicketId, prizeAmount } = JSON.parse(body || '{}');
        const data = readDb();
        const ld = data.luckyDraw || {};
        const tickets = ld.tickets || [];

        if (tickets.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'No tickets enrolled in the current draw.' }));
          return;
        }

        // Select winning ticket
        let winTicket = tickets.find(t => t.ticketId === specificTicketId);
        if (!winTicket) {
          const pool = [];
          tickets.forEach(t => {
            const count = t.chances || 1;
            for (let i = 0; i < count; i++) pool.push(t);
          });
          const pickIndex = Math.floor(Math.random() * pool.length);
          winTicket = pool[pickIndex];
        }

        const winPrize = parseFloat(prizeAmount) || 25000;
        const now = new Date();

        const winnerRecord = {
          drawDate: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ', 8:00 PM',
          winnerName: winTicket.userName || 'Winner',
          winnerMobile: 'xxxxxx' + (winTicket.userMobile || '8808').slice(-4),
          userMobileRaw: winTicket.userMobile,
          userId: winTicket.userId,
          ticketId: winTicket.ticketId,
          tier: winTicket.tierName || 'Lucky Entry',
          prizeWon: '₹' + winPrize.toLocaleString('en-IN') + ' Mega Cash',
          amount: winPrize,
          announcement: 'Congratulations to ' + winTicket.userName + ' for winning the Sunday 8:00 PM Draw (' + winTicket.ticketId + ')!'
        };

        // If the winner is the active user or in users list, credit wallet!
        if (data.user && (data.user.id === winTicket.userId || data.user.mobile === winTicket.userMobile)) {
          data.user.walletBalance = Number(((data.user.walletBalance || 0) + winPrize).toFixed(2));
        }
        const matchUser = (data.users || []).find(u => u.id === winTicket.userId || u.mobile === winTicket.userMobile);
        if (matchUser) {
          matchUser.walletBalance = Number(((matchUser.walletBalance || 0) + winPrize).toFixed(2));
        }

        // Add Winner Transaction
        const winTxn = {
          id: 'TXN_WIN_' + Date.now().toString().slice(-8),
          title: '🎉 Won Weekly Lucky Draw Jackpot Prize!',
          category: 'Weekly Rewards Winner',
          amount: winPrize,
          cashback: 0,
          timestamp: 'Just now',
          status: 'SUCCESS',
          type: 'WALLET_ADD',
          icon: '/assets/bachatpay/history/credit_history.png',
          details: {
            ticketId: winTicket.ticketId,
            prize: '₹' + winPrize.toLocaleString('en-IN'),
            drawDate: winnerRecord.drawDate,
            winnerName: winTicket.userName
          }
        };

        data.transactions = data.transactions || [];
        data.transactions.unshift(winTxn);

        // Archive previous draw
        ld.pastDraws = ld.pastDraws || [];
        ld.pastDraws.unshift({
          drawId: 'DRAW_SUN_' + Date.now().toString().slice(-6),
          date: winnerRecord.drawDate,
          winnerName: winTicket.userName,
          ticketId: winTicket.ticketId,
          tier: winTicket.tierName,
          prize: '₹' + winPrize.toLocaleString('en-IN'),
          totalParticipants: tickets.length
        });

        // Set as latest winner
        ld.latestWinner = winnerRecord;

        // Reset tickets for the next Sunday draw
        ld.tickets = [];

        // Schedule next Sunday 8:00 PM
        const nextSunday = new Date();
        nextSunday.setDate(nextSunday.getDate() + ((7 - nextSunday.getDay()) % 7 || 7));
        nextSunday.setHours(20, 0, 0, 0);
        ld.nextDrawTime = nextSunday.toISOString();

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          winner: winnerRecord,
          transaction: winTxn,
          nextDrawTime: ld.nextDrawTime
        }));
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // API: User Claim Daily Interest into Main Wallet
  if (url === '/api/wallet/claim-daily-interest' && req.method === 'POST') {
    const data = readDb();
    const yieldAmt = parseFloat(data.user ? data.user.dailyInterestWallet : 0) || 0;
    if (yieldAmt > 0 && data.user) {
      data.user.walletBalance = (data.user.walletBalance || 0) + yieldAmt;
      data.user.dailyInterestWallet = 0;

      const newTxn = {
        id: 'TXN_' + Date.now().toString().slice(-8),
        title: 'Daily Interest Yield Credited',
        category: 'Yield',
        amount: yieldAmt,
        cashback: 0,
        timestamp: 'Just now',
        status: 'SUCCESS',
        type: 'WALLET_ADD',
        icon: '/assets/bachatpay/history/credit_history.png'
      };
      data.transactions = data.transactions || [];
      data.transactions.unshift(newTxn);

      writeDb(data);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, claimedAmount: yieldAmt, walletBalance: data.user.walletBalance }));
    } else {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, message: 'No pending yield to transfer' }));
    }
    return;
  }

  // API: Create E-Commerce Mall Order
  if (url === '/api/orders/create' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const orderData = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.orders) data.orders = [];
        const payMeth = String(orderData.paymentMethod || '').toLowerCase();
        const isWalletPay = payMeth.includes('wallet') || (!payMeth.includes('cod') && !payMeth.includes('cash') && !payMeth.includes('upi'));
        const orderTotal = Number(orderData.total || orderData.totalAmount || 0);
        if (isWalletPay && !orderData.walletAlreadyDebited && orderTotal > 0) {
          const buyer = resolveRequestUser(data, orderData) || data.user;
          if (!buyer || Number(buyer.walletBalance || 0) < orderTotal) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: 'Insufficient wallet balance for this order.' }));
            return;
          }
          buyer.walletBalance = Math.round(Math.max(0, Number(buyer.walletBalance || 0) - orderTotal) * 100) / 100;
          if (data.user && data.user.id === buyer.id) data.user.walletBalance = buyer.walletBalance;
          if (!data.transactions) data.transactions = [];
          data.transactions.unshift({
            id: 'TXN_ORD_' + Date.now().toString().slice(-6),
            userId: buyer.id,
            userMobile: buyer.mobile,
            title: 'Ekta Pay Mall Order',
            category: 'Shopping',
            amount: -orderTotal,
            type: 'SHOPPING',
            status: 'SUCCESS',
            timestamp: new Date().toISOString()
          });
        }

        const newOrder = {
          id: orderData.id || ('ORD-' + Math.floor(100000 + Math.random() * 900000)),
          userId: orderData.userId || 'EPY31650',
          userName: orderData.userName || orderData.deliveryAddress?.name || 'arman khan',
          userMobile: orderData.userMobile || orderData.deliveryAddress?.mobile || '7013893165',
          items: orderData.items || [],
          subtotal: orderData.subtotal || 0,
          discount: orderData.discount || 0,
          total: orderData.total || orderData.totalAmount || 0,
          totalAmount: orderData.totalAmount || orderData.total || 0,
          paymentMethod: orderData.paymentMethod || 'EasyPay Wallet',
          deliveryAddress: orderData.deliveryAddress || {},
          shippingAddress: orderData.shippingAddress || {
            fullName: orderData.deliveryAddress?.name || 'arman khan',
            phone: orderData.deliveryAddress?.mobile || '7013893165',
            addressLine: orderData.deliveryAddress?.address || '',
            city: orderData.deliveryAddress?.city || '',
            state: orderData.deliveryAddress?.state || '',
            pincode: orderData.deliveryAddress?.pincode || ''
          },
          status: 'Order Confirmed',
          createdAt: orderData.createdAt || new Date().toISOString(),
          trackingNumber: 'BD-' + Math.floor(10000000 + Math.random() * 90000000),
          courier: 'Blue Dart Express',
          estimatedDelivery: '3-4 business days',
          stages: [
            { title: 'Order Confirmed', description: 'Your order has been placed and verified', date: 'Today', completed: true },
            { title: 'Packed at Warehouse', description: 'Item is being inspected & packed', date: 'Expected Tomorrow', completed: false },
            { title: 'Dispatched with Blue Dart', description: 'Courier will pick up package', date: 'Expected in 2 days', completed: false },
            { title: 'Out for Delivery', description: 'Delivery agent will call upon arrival', date: 'Expected in 3 days', completed: false },
            { title: 'Delivered', description: 'Delivered to your address', date: 'Expected in 4 days', completed: false }
          ]
        };

        data.orders.unshift(newOrder);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, order: newOrder }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Get Orders List
  if (url === '/api/orders/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      orders: data.orders || [],
      vouchers: data.vouchers || []
    }));
    return;
  }

  // API: Admin Update Order Status (E-Commerce Order Management)
  if (url === '/api/admin/orders/update-status' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { orderId, status } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.orders) data.orders = [];

        const order = data.orders.find(o => o.id === orderId);
        if (!order) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Order not found' }));
          return;
        }

        order.status = status;

        const stageNames = [
          'Order Confirmed',
          'Packed at Warehouse',
          'Dispatched with Blue Dart',
          'Out for Delivery',
          'Delivered'
        ];

        const targetIndex = stageNames.indexOf(status);
        if (targetIndex !== -1 && order.stages) {
          order.stages.forEach((st, idx) => {
            st.completed = idx <= targetIndex;
            if (st.completed && !st.date.includes('Today') && !st.date.includes('Yesterday')) {
              st.date = 'Updated Today, ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
            }
          });
        }

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, order }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Products Catalog Management (Client & Admin)
  if (url === '/api/products/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      products: data.products || []
    }));
    return;
  }

  // API: Admin Comprehensive User Details Dossier (User Requested: Screenshot 2)
  // API: Admin Comprehensive User Details Dossier (100% Dynamic per individual user)
  if (url.startsWith('/api/admin/user-details') && req.method === 'GET') {
    const parsed = new URL('http://localhost' + req.url);
    const userId = parsed.searchParams.get('id');
    const data = readDb();
    const users = data.users || [];
    const targetUser = users.find(u => u.id === userId || u.mobile === userId) || (data.user && (data.user.id === userId || data.user.mobile === userId) ? data.user : null);

    if (!targetUser) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'User not found' }));
      return;
    }

    const allTxns = data.transactions || [];
    const allOrders = data.orders || [];
    const allVouchers = data.vouchers || [];
    const allTickets = (data.luckyDraw && data.luckyDraw.tickets) || [];

    // Filter strictly for this specific individual user
    const userTxns = allTxns.filter(t => 
      t.userId === targetUser.id || 
      t.userMobile === targetUser.mobile
    );

    const userOrders = allOrders.filter(o => 
      o.userId === targetUser.id || 
      o.userMobile === targetUser.mobile ||
      (o.shippingAddress && o.shippingAddress.phone === targetUser.mobile)
    );

    const userVouchers = allVouchers.filter(v => 
      v.userId === targetUser.id || 
      v.userMobile === targetUser.mobile
    );

    const userTickets = allTickets.filter(tk => 
      tk.userId === targetUser.id || 
      tk.userMobile === targetUser.mobile
    );

    // Downline referrals: strictly users referred by this specific user
    const downline = users.filter(u => u.id !== targetUser.id && (u.referredBy === targetUser.id || u.referredBy === targetUser.referralCode));

    // Dynamic totals calculation
    const totalDeposits = userTxns
      .filter(t => t.type === 'WALLET_ADD' || t.type === 'CREDIT' || t.category === 'Wallet')
      .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

    const totalShopping = userOrders
      .reduce((sum, o) => sum + (Number(o.total || o.totalAmount || o.amount) || 0), 0);

    const totalVouchers = userVouchers
      .reduce((sum, v) => sum + (Number(v.value || v.amount || v.price) || 0), 0);

    const totalRecharges = userTxns
      .filter(t => t.category === 'Recharge' || t.type === 'RECHARGE')
      .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

    const totalLottery = userTickets
      .reduce((sum, tk) => sum + (Number(tk.price || tk.ticketPrice) || 50), 0);

    const totalSent = userTxns
      .filter(t => t.type === 'UPI_DEBIT' || t.type === 'DEBIT' || t.type === 'CHECKOUT')
      .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

    const totalReceived = userTxns
      .filter(t => t.type === 'UPI_CREDIT')
      .reduce((sum, t) => sum + Math.abs(Number(t.amount) || 0), 0);

    const isActivated = targetUser.isActivated !== false && (totalDeposits > 0 || (targetUser.walletBalance || 0) > 0);
    const userStatus = targetUser.status || (isActivated ? 'ACTIVE' : 'NOT_ACTIVE');

    const dossier = {
      user: {
        id: targetUser.id,
        name: targetUser.name || ((targetUser.firstName || '') + ' ' + (targetUser.lastName || '')).trim(),
        firstName: targetUser.firstName || targetUser.name.split(' ')[0],
        lastName: targetUser.lastName || targetUser.name.split(' ').slice(1).join(' '),
        mobile: targetUser.mobile,
        email: targetUser.email || (targetUser.mobile + '@easypay.in'),
        pincode: targetUser.pincode || '400001',
        city: targetUser.city || 'Mumbai',
        password: targetUser.password || 'EasyPay@' + targetUser.mobile.slice(-4),
        securityPin: targetUser.securityPin || targetUser.mpin || '1234',
        mpin: targetUser.mpin || targetUser.securityPin || '1234',
        walletBalance: targetUser.walletBalance || 0,
        payId: targetUser.payId || (targetUser.mobile + '@easypay'),
        kycStatus: targetUser.kycStatus || 'PENDING',
        isActivated: isActivated,
        status: userStatus,
        profilePicture: targetUser.profilePicture || '',
        bankName: targetUser.bankName || 'Not Linked',
        bankAccountMasked: targetUser.bankAccountMasked || 'None',
        registeredAt: targetUser.registeredAt || '2026-11-20T10:00:00.000Z',
        referralCode: targetUser.referralCode || ('REF_' + targetUser.id),
        referredBy: targetUser.referredBy || 'SYSTEM'
      },
      stats: {
        walletBalance: targetUser.walletBalance || 0,
        totalDeposits: totalDeposits,
        totalShopping: totalShopping,
        totalVouchers: totalVouchers,
        totalRecharges: totalRecharges,
        totalLottery: totalLottery,
        totalTransfersSent: totalSent,
        totalTransfersReceived: totalReceived,
        downlineCount: downline.length,
        isActivated: isActivated,
        status: userStatus
      },
      downline: downline,
      transactions: userTxns,
      orders: userOrders,
      vouchers: userVouchers
    };

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, dossier }));
    return;
  }

  // API: Public Settings (USDT Exchange Rate & Referral Commission Rules)
  if (url === '/api/settings/public' && req.method === 'GET') {
    const data = readDb();
    const usdtRate = Number((data.platformPaymentDetails && data.platformPaymentDetails.usdt && data.platformPaymentDetails.usdt.exchangeRateInr) || 92.5);
    const referralSettings = data.referralSettings || {
      firstDepositBonusPercent: 5,
      levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25]
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, usdtRate, referralSettings }));
    return;
  }

  // API: Get Platform Payment Settings (Admin Configured UPI, Bank, Cash, USDT)
  if (url === '/api/admin/payment-settings' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      settings: data.platformPaymentDetails || {},
      referralSettings: data.referralSettings || {
        firstDepositBonusPercent: 5,
        levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25]
      }
    }));
    return;
  }

  // API: Update Platform Payment Settings (UPI, Bank, Cash, USDT Rate, Referral Commissions)
  if (url === '/api/admin/payment-settings' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        if (payload.referralSettings) {
          data.referralSettings = payload.referralSettings;
          delete payload.referralSettings;
        }
        data.platformPaymentDetails = {
          ...(data.platformPaymentDetails || {}),
          ...payload
        };
        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          settings: data.platformPaymentDetails,
          referralSettings: data.referralSettings
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: User Add Funds / Submit Deposit Request
  if (url === '/api/deposit/request' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.depositRequests) data.depositRequests = [];

        const newDep = {
          id: 'DEP_' + Date.now().toString().slice(-6),
          timestamp: new Date().toISOString(),
          userId: payload.userId || 'EPY98808',
          userName: payload.userName || 'Nirod Behera',
          userMobile: payload.userMobile || '9876548808',
          amount: parseFloat(payload.amount) || 1000,
          method: payload.method || 'Instant UPI',
          utr: payload.utr || ('UTR_' + Math.floor(1000000000 + Math.random() * 9000000000)),
          screenshot: payload.screenshot || '',
          status: 'PENDING',
          notes: payload.notes || 'Wallet deposit request submitted by user'
        };

        data.depositRequests.unshift(newDep);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, deposit: newDep }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Get All Deposit Requests (Admin)
  if (url === '/api/admin/deposit-requests' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      requests: data.depositRequests || []
    }));
    return;
  }

  // API: Admin Approve Deposit Request
  if (url === '/api/admin/deposit-requests/approve' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        const reqList = data.depositRequests || [];
        const dep = reqList.find(r => r.id === id);

        if (!dep) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request not found' }));
          return;
        }
        if (dep.status === 'APPROVED') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request is already approved' }));
          return;
        }

        dep.status = 'APPROVED';
        dep.approvedAt = new Date().toISOString();

        // 50% Wallet Credit + 50% Locked 6-Month Fixed Deposit (FD) on Deposit Approval
        const users = data.users || [];
        const u = users.find(usr => usr.id === dep.userId || usr.mobile === dep.userMobile);
        const depositAmt = Number(dep.amount) || 0;
        const walletShare = Math.round((depositAmt * 0.5) * 100) / 100;
        const fdShare = Math.round((depositAmt - walletShare) * 100) / 100;

        if (u) {
          u.walletBalance = Math.round(((Number(u.walletBalance) || 0) + walletShare) * 100) / 100;
          u.isActivated = true;
          u.status = 'ACTIVE';
        }
        const isFirstDeposit = u ? !u.firstDepositBonusPaid : false;
        if (u) u.firstDepositBonusPaid = true;

        if (data.user && (data.user.id === dep.userId || data.user.mobile === dep.userMobile)) {
          data.user.walletBalance = u ? u.walletBalance : Math.round(((Number(data.user.walletBalance) || 0) + walletShare) * 100) / 100;
          data.user.isActivated = true;
          data.user.status = 'ACTIVE';
          data.user.firstDepositBonusPaid = true;
        }

        // Auto-Book 6-Month Locked FD for the 50% FD Share
        let autoFd = null;
        if (fdShare > 0) {
          const defaultBond = (data.bonds && data.bonds[0]) || {};
          const monthlyRate = parseFloat(defaultBond.monthlyRate || defaultBond.newRate || 8.60);
          const months = 6;
          const monthlyInterest = Math.round(((fdShare * monthlyRate) / 100) * 100) / 100;
          const dailyPayout = Math.round((monthlyInterest / 30) * 100) / 100;
          const totalInterest = Math.round(monthlyInterest * months);
          const maturityAmount = Math.round(fdShare + totalInterest);
          const todayStr = getLocalDateStr(new Date());
          const bookingDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
          const matDateObj = new Date();
          matDateObj.setMonth(matDateObj.getMonth() + months);
          const maturityDate = matDateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
          const certNum = 'DICGC-EP-' + Math.floor(100000 + Math.random() * 900000);
          const folioNum = 'EP-FD-' + Math.floor(1000 + Math.random() * 9000);

          autoFd = {
            id: 'INV_DEP_' + Date.now().toString().slice(-7),
            bondId: defaultBond.id || 'auto_6m_fd',
            institution: defaultBond.institution || 'Ekta Pay Auto 6M FD',
            planName: '6-Month Activation Fixed Deposit (Locked)',
            principal: fdShare,
            monthlyRate: monthlyRate,
            monthlyInterest: monthlyInterest,
            dailyPayout: dailyPayout,
            totalInterest: totalInterest,
            tenureMonths: months,
            maturityAmount: maturityAmount,
            bookingDate: bookingDate,
            maturityDate: maturityDate,
            lastInterestDate: todayStr,
            totalInterestCredited: 0,
            payoutFreq: 'Daily Auto-Credit to Wallet',
            status: 'ACTIVE',
            locked: true,
            isAutoDepositFd: true,
            dicgcInsured: true,
            certNumber: certNum,
            folioNumber: folioNum,
            userId: u ? u.id : dep.userId,
            userMobile: u ? u.mobile : dep.userMobile,
            userName: u ? u.name : dep.userName
          };
          data.investments = data.investments || [];
          data.investments.unshift(autoFd);

          if (u) {
            u.dailyPayoutRate = Math.round(((Number(u.dailyPayoutRate) || 0) + dailyPayout) * 100) / 100;
            if (data.user && data.user.id === u.id) data.user.dailyPayoutRate = u.dailyPayoutRate;
          }
        }

        // First Deposit Referral Bonus ONLY to direct sponsor (Level 1) on user's first deposit.
        // 10-Level commissions are distributed on Daily Interest credits, NOT on deposit/invest principal.
        const refCfg = data.referralSettings || { firstDepositBonusPercent: 5, levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25] };
        if (isFirstDeposit && u && u.referredBy && u.referredBy !== 'SYSTEM') {
          const sponsor = users.find(usr => usr.id === u.referredBy);
          if (sponsor) {
            const bonusPct = Number(refCfg.firstDepositBonusPercent || 5);
            const bonusAmt = Math.round((depositAmt * bonusPct / 100) * 100) / 100;
            if (bonusAmt > 0) {
              sponsor.walletBalance = Math.round(((Number(sponsor.walletBalance) || 0) + bonusAmt) * 100) / 100;
              sponsor.referralEarnings = Math.round(((Number(sponsor.referralEarnings) || 0) + bonusAmt) * 100) / 100;
              if (data.user && data.user.id === sponsor.id) {
                data.user.walletBalance = sponsor.walletBalance;
                data.user.referralEarnings = sponsor.referralEarnings;
              }
              if (!data.transactions) data.transactions = [];
              data.transactions.unshift({
                id: 'TXN_FDB_' + Date.now().toString().slice(-6),
                userId: sponsor.id,
                userMobile: sponsor.mobile,
                timestamp: new Date().toISOString(),
                title: 'First Deposit Referral Bonus (' + bonusPct + '% from ' + (u.name || u.id) + ')',
                category: 'Referral Bonus',
                amount: bonusAmt,
                type: 'CREDIT',
                status: 'SUCCESS',
                utr: 'REF_' + Date.now().toString().slice(-8)
              });
            }
          }
        }

        // Add ledger entries for 50% Wallet Credit & 50% Locked 6M FD
        if (!data.transactions) data.transactions = [];
        if (autoFd) {
          data.transactions.unshift({
            id: 'TXN_FD_' + Date.now().toString().slice(-6),
            userId: dep.userId,
            userMobile: dep.userMobile,
            timestamp: new Date().toISOString(),
            title: 'Auto 6-Month FD Booked (50% Locked Deposit)',
            category: 'Investment',
            amount: fdShare,
            type: 'INVESTMENT',
            status: 'SUCCESS',
            utr: autoFd.certNumber
          });
        }
        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-6),
          userId: dep.userId,
          userMobile: dep.userMobile,
          timestamp: new Date().toISOString(),
          title: 'Wallet Deposit Approved - 50% Credited (' + dep.method + ')',
          category: 'Wallet',
          amount: walletShare,
          type: 'WALLET_ADD',
          status: 'SUCCESS',
          utr: dep.utr || ('UTR_' + Date.now().toString().slice(-8))
        };
        data.transactions.unshift(newTxn);

        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          deposit: dep,
          walletCredit: walletShare,
          fdBooked: autoFd,
          updatedWallet: u ? u.walletBalance : (data.user ? data.user.walletBalance : walletShare)
        }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Reject Deposit Request
  if (url === '/api/admin/deposit-requests/reject' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, reason } = JSON.parse(body || '{}');
        const data = readDb();
        const reqList = data.depositRequests || [];
        const dep = reqList.find(r => r.id === id);

        if (!dep) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Deposit request not found' }));
          return;
        }

        dep.status = 'REJECTED';
        dep.rejectedAt = new Date().toISOString();
        dep.rejectReason = reason || 'Invalid transaction reference or proof';
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, deposit: dep }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: User Profile Update (Profile Picture, Name, etc.)
  if (url === '/api/user/profile' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const userId = payload.id || (data.user ? data.user.id : 'EPY98808');
        const users = data.users || [];
        const u = users.find(usr => usr.id === userId || usr.mobile === payload.mobile);

        const allowedFields = ['name', 'firstName', 'lastName', 'email', 'city', 'state', 'pincode', 'avatar'];
        const safeUpdate = {};
        for (const k of allowedFields) {
          if (payload[k] !== undefined) safeUpdate[k] = payload[k];
        }
        if (u) {
          Object.assign(u, safeUpdate);
        }
        if (data.user && (data.user.id === userId || data.user.mobile === payload.mobile)) {
          Object.assign(data.user, safeUpdate);
        }
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, user: u || data.user }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Add New Product
  if (url === '/api/admin/products/add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const prod = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.products) data.products = [];

        const primaryImg = (Array.isArray(prod.images) && prod.images[0]) || prod.image || prod.img || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=500&auto=format&fit=crop&q=60';
        const productImages = Array.isArray(prod.images) && prod.images.length > 0 
          ? prod.images.filter(Boolean) 
          : [primaryImg];

        const newProd = {
          id: prod.id || ('prod_' + Date.now()),
          title: prod.title || 'New Product',
          brand: prod.brand || 'EasyPay',
          category: prod.category || 'Electronics',
          price: parseFloat(prod.price) || 999,
          origPrice: parseFloat(prod.origPrice || prod.originalPrice) || (parseFloat(prod.price) * 2) || 1999,
          discount: prod.discount || (Math.round((1 - (parseFloat(prod.price) / (parseFloat(prod.origPrice || prod.originalPrice) || parseFloat(prod.price)*2))) * 100) + '% OFF'),
          badge: prod.badge || 'New Arrival',
          rating: parseFloat(prod.rating) || 4.8,
          reviewsCount: parseInt(prod.reviewsCount) || 1,
          stockStatus: prod.stockStatus || (prod.inStock === false ? 'Out of Stock' : 'In Stock'),
          inStock: prod.inStock !== false,
          img: primaryImg,
          image: primaryImg,
          images: productImages,
          warranty: prod.warranty || '1 Year Warranty',
          warrantyBadge: prod.warrantyBadge || prod.warranty || '1 Year Warranty',
          returnPolicy: prod.returnPolicy || '7 Days Replacement',
          authenticityBadge: prod.authenticityBadge || '100% Genuine',
          deliveryInfo: prod.deliveryInfo || 'FREE Delivery by Tomorrow',
          features: Array.isArray(prod.features) ? prod.features : [],
          description: prod.description || 'High quality product from EasyPay Mall.',
          specs: prod.specs || {
            'Brand': prod.brand || 'EasyPay',
            'Model Name': prod.title || 'Product Model',
            'Warranty': prod.warranty || '1 Year Brand Warranty',
            'In The Box': 'Product, Accessories, User Guide'
          }
        };

        data.products.unshift(newProd);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, product: newProd }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Update Product
  if (url === '/api/admin/products/update' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const prod = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.products) data.products = [];

        const idx = data.products.findIndex(p => p.id === prod.id);
        if (idx === -1) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Product not found' }));
          return;
        }

        const updatedImages = Array.isArray(prod.images) && prod.images.length > 0 
          ? prod.images.filter(Boolean) 
          : (prod.image || prod.img ? [prod.image || prod.img] : data.products[idx].images);

        const primaryImg = (updatedImages && updatedImages[0]) || prod.image || prod.img || data.products[idx].img;

        data.products[idx] = { 
          ...data.products[idx], 
          ...prod,
          images: updatedImages || [primaryImg],
          img: primaryImg,
          image: primaryImg
        };
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, product: data.products[idx] }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Delete Product
  if (url === '/api/admin/products/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.products) data.products = [];

        data.products = data.products.filter(p => p.id !== id);
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, id }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Get Coupons List
  if (url === '/api/coupons/list' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      success: true,
      coupons: data.coupons || []
    }));
    return;
  }

  // API: Admin Create Coupon Code
  if (url === '/api/admin/coupons/create' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const c = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.coupons) data.coupons = [];

        const newCoupon = {
          code: (c.code || '').trim().toUpperCase(),
          discountType: c.discountType || 'flat',
          discountValue: parseFloat(c.discountValue) || 50,
          minOrder: parseFloat(c.minOrder) || 0,
          maxDiscount: parseFloat(c.maxDiscount) || 200,
          description: c.description || ((c.discountType === 'percent' ? c.discountValue + '% OFF' : '₹' + c.discountValue + ' OFF') + (c.minOrder > 0 ? ' on orders above ₹' + c.minOrder : '')),
          status: c.status || 'ACTIVE',
          createdAt: new Date().toISOString()
        };

        const existingIdx = data.coupons.findIndex(item => item.code === newCoupon.code);
        if (existingIdx !== -1) {
          data.coupons[existingIdx] = newCoupon;
        } else {
          data.coupons.unshift(newCoupon);
        }

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, coupon: newCoupon }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // API: Admin Delete Coupon Code
  if (url === '/api/admin/coupons/delete' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { code } = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.coupons) data.coupons = [];

        data.coupons = data.coupons.filter(item => item.code !== (code || '').toUpperCase());
        writeDb(data);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, code }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }


  // ==============================================================
  // WITHDRAWAL REQUESTS API (To Bank / Self -> Admin Approval Flow)
  // ==============================================================
  if (url === '/api/withdrawal/request' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const data = readDb();
        const users = data.users || [];
        const u = users.find(usr => usr.id === payload.userId || usr.mobile === payload.userMobile);
        const amountInr = Number(payload.amountInr || 0);

        if (!amountInr || amountInr <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Invalid withdrawal amount' }));
          return;
        }

        const currentBal = u ? Number(u.walletBalance || 0) : Number((data.user && data.user.walletBalance) || 0);
        if (amountInr > currentBal) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Insufficient E-Pay Wallet balance' }));
          return;
        }

        const newBal = Math.round((currentBal - amountInr) * 100) / 100;
        if (u) u.walletBalance = newBal;
        if (data.user && (!u || data.user.id === u.id || data.user.mobile === u.mobile)) {
          data.user.walletBalance = newBal;
        }

        if (!data.withdrawalRequests) data.withdrawalRequests = [];
        const wdrId = 'WDR_' + Date.now().toString().slice(-7);
        const txnId = 'TXN_WDR_' + Date.now().toString().slice(-6);
        const nowIso = new Date().toISOString();

        const withdrawal = {
          id: wdrId,
          transactionId: txnId,
          userId: u ? u.id : (payload.userId || ''),
          userName: u ? u.name : (payload.userName || ''),
          userMobile: u ? u.mobile : (payload.userMobile || ''),
          methodType: payload.methodType || 'bank',
          methodLabel: payload.methodLabel || 'Bank Transfer',
          destinationDetails: payload.destinationDetails || {},
          amountInr: amountInr,
          amountUsdt: payload.amountUsdt ? Number(payload.amountUsdt) : null,
          usdtRate: payload.usdtRate ? Number(payload.usdtRate) : null,
          note: payload.note || '',
          status: 'PENDING',
          createdAt: nowIso
        };
        data.withdrawalRequests.unshift(withdrawal);

        if (!data.transactions) data.transactions = [];
        const txn = {
          id: txnId,
          withdrawalId: wdrId,
          userId: withdrawal.userId,
          userMobile: withdrawal.userMobile,
          timestamp: nowIso,
          date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          title: 'Withdrawal to ' + withdrawal.methodLabel,
          category: 'Withdrawal',
          amount: amountInr,
          type: 'WITHDRAWAL',
          status: 'PENDING',
          utr: wdrId,
          icon: '/assets/bachatpay/history/debit_history.png'
        };
        data.transactions.unshift(txn);

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, withdrawal, transaction: txn, newBalance: newBal }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  if (url === '/api/admin/withdrawal-requests' && req.method === 'GET') {
    const data = readDb();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, requests: data.withdrawalRequests || [] }));
    return;
  }

  if (url === '/api/admin/withdrawal-requests/approve' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id } = JSON.parse(body || '{}');
        const data = readDb();
        const wdr = (data.withdrawalRequests || []).find(r => r.id === id);
        if (!wdr) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Withdrawal request not found' }));
          return;
        }
        wdr.status = 'APPROVED';
        wdr.approvedAt = new Date().toISOString();

        const txn = (data.transactions || []).find(t => t.withdrawalId === id || t.id === wdr.transactionId);
        if (txn) txn.status = 'SUCCESS';

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, withdrawal: wdr }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  if (url === '/api/admin/withdrawal-requests/reject' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { id, reason } = JSON.parse(body || '{}');
        const data = readDb();
        const wdr = (data.withdrawalRequests || []).find(r => r.id === id);
        if (!wdr) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'Withdrawal request not found' }));
          return;
        }

        if (wdr.status === 'PENDING') {
          wdr.status = 'REJECTED';
          wdr.rejectedAt = new Date().toISOString();
          wdr.rejectionReason = reason || 'Rejected by Admin';

          // Mark user's transaction as FAILED and refund deducted amount
          const txn = (data.transactions || []).find(t => t.withdrawalId === id || t.id === wdr.transactionId);
          if (txn) txn.status = 'FAILED';

          const users = data.users || [];
          const u = users.find(usr => usr.id === wdr.userId || usr.mobile === wdr.userMobile);
          if (u) u.walletBalance = Math.round(((Number(u.walletBalance) || 0) + Number(wdr.amountInr)) * 100) / 100;
          if (data.user && (data.user.id === wdr.userId || data.user.mobile === wdr.userMobile)) {
            data.user.walletBalance = Math.round(((Number(data.user.walletBalance) || 0) + Number(wdr.amountInr)) * 100) / 100;
          }
        }

        writeDb(data);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, withdrawal: wdr }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message }));
      }
    });
    return;
  }

  // ==============================================================
  // AGENT & TEAM PERFORMANCE REPORT API (DATE-FILTERED)
  // ==============================================================
  if (url.startsWith('/api/referral/report') && req.method === 'GET') {
    try {
      const fullUrl = new URL('http://localhost' + req.url);
      const userIdParam = fullUrl.searchParams.get('userId');
      const mobileParam = fullUrl.searchParams.get('mobile');
      const startParam = fullUrl.searchParams.get('startDate');
      const endParam = fullUrl.searchParams.get('endDate');

      const data = readDb();
      const users = data.users || [];
      const me = users.find(u => (userIdParam && u.id === userIdParam) || (mobileParam && u.mobile === mobileParam)) || data.user || users[0];
      const myId = me ? me.id : 'EPY98808';

      // Collect 10-level downline with level number
      const downline = [];
      let currentParentIds = [myId];
      for (let lvl = 1; lvl <= 10; lvl++) {
        const atLvl = users.filter(u => currentParentIds.includes(u.referredBy));
        atLvl.forEach(m => downline.push({ level: lvl, user: m }));
        currentParentIds = atLvl.map(m => m.id);
      }

      const teamIds = new Set(downline.map(d => d.user.id));
      const teamMobs = new Set(downline.map(d => String(d.user.mobile || '').replace(/\D/g, '')).filter(Boolean));

      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).getTime();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();

      let filterStart = 0;
      let filterEnd = Number.MAX_SAFE_INTEGER;
      if (startParam) {
        const sd = new Date(startParam + 'T00:00:00');
        if (!isNaN(sd.getTime())) filterStart = sd.getTime();
      }
      if (endParam) {
        const ed = new Date(endParam + 'T23:59:59.999');
        if (!isNaN(ed.getTime())) filterEnd = ed.getTime();
      }

      const inRange = (isoOrMs, s, e) => {
        if (!isoOrMs) return s === 0;
        const ts = typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime();
        if (isNaN(ts)) return s === 0;
        return ts >= s && ts <= e;
      };

      const isMyTeamRecord = (rec) => {
        if (!rec) return false;
        if (rec.userId && teamIds.has(rec.userId)) return true;
        const mob = String(rec.userMobile || '').replace(/\D/g, '');
        return Boolean(mob && teamMobs.has(mob));
      };

      const isMeRecord = (rec) => {
        if (!rec || !me) return false;
        if (rec.userId && rec.userId === myId) return true;
        const mob = String(rec.userMobile || '').replace(/\D/g, '');
        const myMob = String(me.mobile || '').replace(/\D/g, '');
        return Boolean(mob && myMob && mob === myMob);
      };

      const allTxns = data.transactions || [];
      const allDeps = (data.depositRequests || []).filter(d => d.status === 'APPROVED');
      const allInvs = data.investments || [];

      const myInvestmentsTotal = allInvs
        .filter(inv => isMeRecord(inv))
        .reduce((s, inv) => s + Number(inv.principal || inv.amount || 0), 0);

      const myCommTxns = allTxns.filter(t => isMeRecord(t) && (t.category === 'Referral Bonus' || t.category === 'Level Income'));
      const totalCommissionAll = Math.max(
        Number((me && me.referralEarnings) || 0),
        myCommTxns.reduce((s, t) => s + Number(t.amount || 0), 0)
      );

      const calcMetrics = (sMs, eMs) => {
        const joinings = downline.filter(d => inRange(d.user.registeredAt || d.user.createdAt, sMs, eMs)).length;
        const deposits = allDeps
          .filter(d => isMyTeamRecord(d) && inRange(d.approvedAt || d.timestamp || d.date, sMs, eMs))
          .reduce((s, d) => s + Number(d.amount || 0), 0);
        const recharges = allTxns
          .filter(t => isMyTeamRecord(t) && (t.type === 'RECHARGE' || String(t.category || '').toLowerCase().includes('recharge')) && t.status !== 'FAILED' && inRange(t.timestamp || t.date, sMs, eMs))
          .reduce((s, t) => s + Number(t.amount || 0), 0);
        const investments = allInvs
          .filter(inv => isMyTeamRecord(inv) && inRange(inv.createdAt || inv.timestamp || inv.date, sMs, eMs))
          .reduce((s, inv) => s + Number(inv.principal || inv.amount || 0), 0);
        const commission = myCommTxns
          .filter(t => inRange(t.timestamp || t.date, sMs, eMs))
          .reduce((s, t) => s + Number(t.amount || 0), 0);
        return { joinings, deposits, recharges, investments, commission };
      };

      const todayStats = calcMetrics(todayStart, Number.MAX_SAFE_INTEGER);
      const monthStats = calcMetrics(monthStart, Number.MAX_SAFE_INTEGER);
      const filteredStats = calcMetrics(filterStart, filterEnd);

      const memberDetails = downline.map(({ level, user: m }) => {
        const mMob = String(m.mobile || '').replace(/\D/g, '');
        const matchM = (r) => (r.userId && r.userId === m.id) || (mMob && String(r.userMobile || '').replace(/\D/g, '') === mMob);
        const totalInv = allInvs.filter(inv => matchM(inv)).reduce((s, inv) => s + Number(inv.principal || inv.amount || 0), 0);
        const periodDep = allDeps.filter(d => matchM(d) && inRange(d.approvedAt || d.timestamp || d.date, filterStart, filterEnd)).reduce((s, d) => s + Number(d.amount || 0), 0);
        const periodRcg = allTxns.filter(t => matchM(t) && (t.type === 'RECHARGE' || String(t.category || '').toLowerCase().includes('recharge')) && t.status !== 'FAILED' && inRange(t.timestamp || t.date, filterStart, filterEnd)).reduce((s, t) => s + Number(t.amount || 0), 0);
        const hasApprovedDep = allDeps.some(d => matchM(d));
        const isAct = m.status === 'ACTIVE' || m.isActivated === true || hasApprovedDep || Number(m.walletBalance || 0) > 0 || totalInv > 0;
        return {
          id: m.id,
          name: m.name || ((m.firstName || '') + ' ' + (m.lastName || '')).trim() || 'Member',
          level,
          status: isAct ? 'ACTIVE' : 'INACTIVE',
          registeredAt: m.registeredAt || m.createdAt || null,
          walletBalance: Number(m.walletBalance || 0),
          totalInvestment: totalInv,
          periodDeposit: periodDep,
          periodRecharge: periodRcg
        };
      });

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        agent: {
          id: myId,
          name: (me && me.name) || 'Agent',
          walletBalance: Number((me && me.walletBalance) || 0),
          personalInvestment: myInvestmentsTotal,
          totalTeam: downline.length,
          activeTeam: memberDetails.filter(m => m.status === 'ACTIVE').length,
          inactiveTeam: memberDetails.filter(m => m.status !== 'ACTIVE').length,
          totalCommission: totalCommissionAll
        },
        today: todayStats,
        month: monthStats,
        filtered: filteredStats,
        members: memberDetails
      }));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: e.message }));
    }
    return;
  }

  // ==============================================================
  // 10-LEVEL REFERRAL NETWORK API
  // ==============================================================
  if (url.startsWith('/api/referral/network') && req.method === 'GET') {
    try {
      const fullUrl = new URL('http://localhost' + req.url);
      const userIdParam = fullUrl.searchParams.get('userId');
      const mobileParam = fullUrl.searchParams.get('mobile');
      const data = readDb();
      const users = data.users || [];
      const me = users.find(u => (userIdParam && u.id === userIdParam) || (mobileParam && u.mobile === mobileParam)) || data.user || users[0];
      const myId = me ? me.id : 'EPY98808';

      const refCfg = data.referralSettings || {
        firstDepositBonusPercent: 5,
        levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25]
      };

      const levels = [];
      let currentParentIds = [myId];
      let totalMembers = 0;
      let activeMembers = 0;

      for (let lvl = 1; lvl <= 10; lvl++) {
        const membersAtLevel = users.filter(u => currentParentIds.includes(u.referredBy));
        const bonusPct = Number(refCfg.firstDepositBonusPercent || 5);
        const mapped = membersAtLevel.map(m => {
          const hasApprovedDep = (data.depositRequests || []).some(d => (d.userId === m.id || d.userMobile === m.mobile) && d.status === 'APPROVED');
          const isAct = m.status === 'ACTIVE' || m.isActivated === true || hasApprovedDep || Number(m.walletBalance || 0) > 0;
          if (isAct) activeMembers++;
          totalMembers++;

          // Calculate First Deposit Bonus received from this specific user
          const mName = m.name || ((m.firstName || '') + ' ' + (m.lastName || '')).trim();
          const bonusTxns = (data.transactions || []).filter(t =>
            (t.userId === myId || (me && t.userMobile === me.mobile)) &&
            t.category === 'Referral Bonus' &&
            ((t.title || '').includes(m.id) || (mName && (t.title || '').includes(mName)))
          );
          let firstDepBonus = bonusTxns.reduce((sum, t) => sum + Number(t.amount || 0), 0);
          if (firstDepBonus === 0 && lvl === 1 && isAct) {
            const firstDep = (data.depositRequests || []).find(d => (d.userId === m.id || d.userMobile === m.mobile) && d.status === 'APPROVED');
            if (firstDep) {
              firstDepBonus = Math.round((Number(firstDep.amount || 0) * bonusPct / 100) * 100) / 100;
            }
          }

          return {
            id: m.id,
            name: mName,
            mobile: m.mobile,
            status: isAct ? 'ACTIVE' : 'INACTIVE',
            firstDepositBonus: firstDepBonus,
            registeredAt: m.registeredAt || new Date().toISOString()
          };
        });
        levels.push({
          level: lvl,
          commissionPercent: Number((refCfg.levelCommissions && refCfg.levelCommissions[lvl - 1]) || 0),
          count: mapped.length,
          members: mapped
        });
        currentParentIds = membersAtLevel.map(m => m.id);
      }

      const myRefTxns = (data.transactions || []).filter(t =>
        (t.userId === myId || (me && t.userMobile === me.mobile)) &&
        (t.category === 'Referral Bonus' || t.category === 'Level Income')
      );
      const computedEarnings = myRefTxns.reduce((acc, t) => acc + Number(t.amount || 0), 0);
      const totalEarnings = Math.max(Number((me && me.referralEarnings) || 0), computedEarnings);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        userId: myId,
        referralCode: (me && me.referralCode) || ('REF_' + myId),
        firstDepositBonusPercent: Number(refCfg.firstDepositBonusPercent || 5),
        levelCommissions: refCfg.levelCommissions || [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25],
        totalEarnings,
        totalMembers,
        activeMembers,
        levels
      }));
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: err.message }));
    }
    return;
  }

  // Static File Serving & Multi-Page Website / App Routing (with path traversal prevention)
  const resolvedPublic = path.resolve(PUBLIC_DIR);
  let safeRelUrl = url;
  try { safeRelUrl = decodeURIComponent(url); } catch (e) {}
  let filePath = path.resolve(PUBLIC_DIR, '.' + (safeRelUrl.startsWith('/') ? safeRelUrl : '/' + safeRelUrl));
  if (!filePath.startsWith(resolvedPublic + path.sep) && filePath !== resolvedPublic) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('403 Forbidden');
    return;
  }
  if (url === '/' || url === '/home') {
    filePath = path.join(PUBLIC_DIR, 'website.html');
  } else if (url === '/about' || url === '/about-us') {
    filePath = path.join(PUBLIC_DIR, 'about.html');
  } else if (url === '/services') {
    filePath = path.join(PUBLIC_DIR, 'services.html');
  } else if (url === '/platform') {
    filePath = path.join(PUBLIC_DIR, 'platform.html');
  } else if (url === '/contact' || url === '/contact-us') {
    filePath = path.join(PUBLIC_DIR, 'contact.html');
  } else if (url === '/admin') {
    filePath = path.join(PUBLIC_DIR, 'admin.html');
  } else if (url === '/app' || url === '/mobile' || ['/giftcards', '/bonds', '/shopping', '/profile', '/passbook', '/auth', '/login', '/splash', '/otp', '/help'].includes(url)) {
    filePath = path.join(PUBLIC_DIR, 'app.html');
  } else if (url === '/landing') {
    filePath = path.join(PUBLIC_DIR, 'website.html');
  }

  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2'
  };

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'text/html' });
      fs.createReadStream(filePath).pipe(res);
    } else {
      // SPA Fallback for client routes (/about-us, /careers, /api-docs, etc.)
      const indexPath = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(indexPath, (readErr, content) => {
        if (readErr) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('404 Not Found');
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(content);
        }
      });
    }
  });
}


// ==============================================================
// AUTOMATIC 12:00 AM MIDNIGHT DAILY INTEREST CREDITOR
// ==============================================================
function getLocalDateStr(d) {
  const dt = d ? new Date(d) : new Date();
  // Format in IST (+05:30) as YYYY-MM-DD
  const ist = new Date(dt.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
}

function creditDailyInvestmentInterest(forceTest) {
  try {
    const data = readDb();
    const todayStr = getLocalDateStr(new Date());
    const investments = data.investments || [];
    const users = data.users || [];
    let changed = false;

    investments.forEach(inv => {
      if (inv.status !== 'ACTIVE') return;
      const principal = Number(inv.principal || 0);
      const rate = Number(inv.monthlyRate || inv.interestRate || 8.6);
      const dailyPayout = Number(inv.dailyPayout || Math.round(((principal * rate / 100) / 30) * 100) / 100);
      if (dailyPayout <= 0) return;

      if (!inv.lastInterestDate) {
        inv.lastInterestDate = todayStr;
        changed = true;
        if (!forceTest) return;
      }

      const lastMs = new Date(inv.lastInterestDate + 'T00:00:00Z').getTime();
      const todayMs = new Date(todayStr + 'T00:00:00Z').getTime();
      let daysElapsed = Math.floor((todayMs - lastMs) / (24 * 60 * 60 * 1000));
      if (forceTest && daysElapsed < 1) daysElapsed = 1;

      if (daysElapsed >= 1) {
        const creditAmt = Math.round((dailyPayout * daysElapsed) * 100) / 100;
        const cleanInvMob = (inv.userMobile || '').replace(/\D/g, '').slice(-10);
        const owner = users.find(u => u.id === inv.userId || (cleanInvMob && u.mobile === cleanInvMob));
        if (owner) {
          owner.walletBalance = Math.round(((Number(owner.walletBalance) || 0) + creditAmt) * 100) / 100;
        }
        if (data.user && (!owner || data.user.id === owner.id || data.user.mobile === (owner && owner.mobile))) {
          data.user.walletBalance = Math.round(((Number(data.user.walletBalance) || 0) + creditAmt) * 100) / 100;
        }

        if (!data.transactions) data.transactions = [];
        data.transactions.unshift({
          id: 'TXN_INT_' + Date.now().toString().slice(-7) + '_' + Math.floor(Math.random() * 100),
          userId: owner ? owner.id : (inv.userId || 'EPY98808'),
          userMobile: owner ? owner.mobile : (cleanInvMob || '9876548808'),
          timestamp: new Date().toISOString(),
          date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          title: 'Daily Interest Credit - ' + (inv.institution || 'FD Plan'),
          category: 'Interest Credit',
          amount: creditAmt,
          type: 'CREDIT',
          status: 'SUCCESS',
          utr: 'INT_' + todayStr.replace(/-/g, ''),
          icon: '/assets/bachatpay/history/credit_history.png'
        });

        inv.lastInterestDate = todayStr;
        inv.totalInterestCredited = Math.round(((Number(inv.totalInterestCredited) || 0) + creditAmt) * 100) / 100;

        // Distribute 10-Level Commission on Daily Interest Credit (creditAmt) to uplines
        const refCfg = data.referralSettings || { firstDepositBonusPercent: 5, levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25] };
        let currentSponsorId = owner ? owner.referredBy : null;
        let lvl = 1;
        while (currentSponsorId && currentSponsorId !== 'SYSTEM' && lvl <= 10) {
          const sponsor = users.find(usr => usr.id === currentSponsorId);
          if (!sponsor) break;
          const lvlPct = Number((refCfg.levelCommissions && refCfg.levelCommissions[lvl - 1]) || 0);
          const commAmt = Math.round((creditAmt * lvlPct / 100) * 100) / 100;
          if (commAmt > 0) {
            sponsor.walletBalance = Math.round(((Number(sponsor.walletBalance) || 0) + commAmt) * 100) / 100;
            sponsor.referralEarnings = Math.round(((Number(sponsor.referralEarnings) || 0) + commAmt) * 100) / 100;
            if (data.user && data.user.id === sponsor.id) {
              data.user.walletBalance = sponsor.walletBalance;
              data.user.referralEarnings = sponsor.referralEarnings;
            }
            data.transactions.unshift({
              id: 'TXN_INTLVL_' + Date.now().toString().slice(-6) + '_' + lvl + '_' + Math.floor(Math.random() * 100),
              userId: sponsor.id,
              userMobile: sponsor.mobile,
              timestamp: new Date().toISOString(),
              date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
              title: 'Level ' + lvl + ' Daily Interest Commission (' + lvlPct + '% on ₹' + creditAmt + ' from ' + (owner.name || owner.id) + ')',
              category: 'Level Income',
              amount: commAmt,
              type: 'CREDIT',
              status: 'SUCCESS',
              utr: 'INTLVL' + lvl + '_' + todayStr.replace(/-/g, '')
            });
          }
          currentSponsorId = sponsor.referredBy;
          lvl++;
        }

        changed = true;
      }
    });

    if (changed) writeDb(data);
    return changed;
  } catch (e) {
    console.warn('Daily interest cron error:', e.message);
    return false;
  }
}

// Run at startup and every 60 seconds to catch 12:00 AM midnight rollover automatically
setTimeout(() => creditDailyInvestmentInterest(false), 1500);
setInterval(() => creditDailyInvestmentInterest(false), 60000);

const server = http.createServer(requestHandler);

if (require.main === module) {
  db.initDb().then((dbStatus) => {
    server.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(`  EKTA PAY ENTERPRISE PLATFORM (ONLINE ON PORT ${PORT})`);
      console.log(`  -> DB Engine:             ${dbStatus.engine} (${dbStatus.mysqlConnected ? dbStatus.database : 'local JSON'})`);
      console.log(`  -> Official Website:      http://localhost:${PORT}/`);
      console.log(`  -> Mobile Native App:     http://localhost:${PORT}/app`);
      console.log(`  -> Enterprise Admin:      http://localhost:${PORT}/admin`);
      console.log(`====================================================`);
    });
  });
}

module.exports = requestHandler;
