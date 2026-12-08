'use strict';

const fs = require('fs');
const path = require('path');

const SERVER_PATH = path.join(__dirname, '..', 'server', 'server.js');
let src = fs.readFileSync(SERVER_PATH, 'utf8');

function replaceExact(label, target, replacement) {
  if (!src.includes(target)) {
    throw new Error(`Patch target not found for [${label}]`);
  }
  src = src.replace(target, replacement);
  console.log(`✓ Patched: ${label}`);
}

// 1. Replace JSON-only readDb/writeDb block with server/db.js MySQL + JSON layer
replaceExact(
  'db.js integration',
`const PORT = process.env.PORT || 5000;
const DB_PATH = path.join(__dirname, 'db.json');
const TMP_DB_PATH = path.join('/tmp', 'db.json');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

let defaultDbData = null;
try {
  defaultDbData = require('./db.json');
} catch (e) {
  defaultDbData = {};
}

function getDbFilePath() {
  if (process.env.VERCEL) {
    if (!fs.existsSync(TMP_DB_PATH)) {
      try {
        let seed = '';
        if (fs.existsSync(DB_PATH)) {
          seed = fs.readFileSync(DB_PATH, 'utf8');
        } else if (defaultDbData) {
          seed = JSON.stringify(defaultDbData, null, 2);
        }
        fs.writeFileSync(TMP_DB_PATH, seed, 'utf8');
      } catch (e) {
        console.error('Failed to seed /tmp/db.json:', e);
      }
    }
    return TMP_DB_PATH;
  }
  return DB_PATH;
}

function readDb() {
  try {
    const target = getDbFilePath();
    if (fs.existsSync(target)) {
      const raw = fs.readFileSync(target, 'utf8');
      return JSON.parse(raw);
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      return JSON.parse(raw);
    }
    return JSON.parse(JSON.stringify(defaultDbData || {}));
  } catch (e) {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = fs.readFileSync(DB_PATH, 'utf8');
        return JSON.parse(raw);
      }
    } catch (err) {}
    return JSON.parse(JSON.stringify(defaultDbData || {}));
  }
}

function writeDb(data) {
  try {
    const target = getDbFilePath();
    fs.writeFileSync(target, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to write DB:', e);
  }
}`,
`const db = require('./db');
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
}`
);

// 2. Fix /api/auth/verify-otp so login doesn't mutate global data.user singleton
replaceExact(
  'verify-otp isolation',
`        if (existingUser && type === 'login') {
          data.user = existingUser;
          writeDb(data);
        } else if (!existingUser && type === 'login') {`,
`        if (!existingUser && type === 'login') {`
);

// 3. Fix /api/auth/signup: zero balance, zero bonus, unique ID & username, no global data.user overwrite
replaceExact(
  'signup production zero balance & unique ID',
`        const existing = data.users.find(u => (u.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile));
        if (existing) {
          data.user = existing;
          writeDb(data);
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

        const nameParts = name.trim().split(' ');
        let newId;
        do {
          newId = 'EPY' + Math.floor(10000 + Math.random() * 90000);
        } while ((data.users || []).some(u => u.id === newId));
        const newUser = {
          id: newId,
          firstName: nameParts[0] || 'User',
          middleName: '',
          lastName: nameParts.slice(1).join(' ') || '',
          name: name.trim(),
          mobile: cleanMobile,
          maskedMobile: 'xxxxxx' + cleanMobile.slice(-4),
          email: email ? email.trim() : \`\${cleanMobile}@easypay.in\`,
          emailVerified: true,
          state: state || 'Maharashtra',
          city: city || 'Mumbai',
          mpin: mpin || '1234',
          securityPin: mpin || '1234',
          password: password || 'EasyPay@123',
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
          walletBalance: 100.00,
          cashbackEarned: 25.00,
          dailyInterestWallet: 0,
          dailyPayoutRate: 0.25,
          rewardPoints: 100,
          payId: cleanMobile + '@easypay',
          bankName: 'STATE BANK OF INDIA',
          bankAccountMasked: 'xxxx ' + Math.floor(1000 + Math.random() * 9000),
          createdAt: new Date().toISOString()
        };

        data.users.push(newUser);
        data.user = newUser;

        data.transactions = data.transactions || [];
        data.transactions.unshift({
          id: 'TXN_' + Date.now(),
          type: 'CREDIT',
          category: 'WELCOME_BONUS',
          title: 'EasyPay Welcome Joining Bonus',
          subtitle: 'Welcome bonus credited to wallet',
          amount: 100.00,
          status: 'SUCCESS',
          date: new Date().toISOString(),
          reference: 'JOIN_' + newId
        });

        writeDb(data);
        delete activeOtps[cleanMobile];

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          message: 'Account created successfully! Welcome bonus ₹100 credited to wallet.',
          user: newUser,
          token: 'usr_' + Date.now() + '_' + cleanMobile
        }));`,
`        const existing = data.users.find(u => (u.mobile || '').replace(/[^0-9]/g, '') === cleanMobile || (cleanMobile.length === 10 && (u.mobile || '').replace(/[^0-9]/g, '').slice(-10) === cleanMobile));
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

        const nameParts = name.trim().split(/\\s+/);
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
          email: email ? email.trim() : \`\${cleanMobile}@ektapay.com\`,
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
        }));`
);

// 4. Fix GET /api/data strict user isolation (never leak global data.user or other users' arrays)
replaceExact(
  'GET /api/data strict isolation',
`    if (qUserId || qMobile) {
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
      }
    }`,
`    if (qUserId || qMobile) {
      const matched = (data.users || []).find(u =>
        (qUserId && String(u.id) === qIdOr(qUserId)) ||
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
    }`
);
// fix typo qIdOr(qUserId) -> qUserId immediately
src = src.replace('String(u.id) === qIdOr(qUserId)', 'String(u.id) === qUserId');

// 5. Fix /api/user/lookup: never auto-create fake user with 1000.00 balance
replaceExact(
  'user/lookup stop synthetic 1000 user creation',
`    // If not found, dynamically generate a verified EasyPay user entry for seamless transfer
    if (!found && q) {
      const cleanDigits = q.replace(/[^0-9]/g, '');
      const mobileNum = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '98' + Math.floor(10000000 + Math.random() * 90000000);
      const generatedPayId = mobileNum + '@easypay';
      const generatedId = 'EPY' + mobileNum.slice(-5);
      let genName = 'EasyPay User';
      if (q.includes('@') && !cleanDigits) {
        genName = q.split('@')[0].replace(/[._-]/g, ' ').replace(/\\b\\w/g, l => l.toUpperCase());
      }
      
      found = {
        id: generatedId,
        name: genName,
        mobile: mobileNum,
        maskedMobile: 'xxxxxx' + mobileNum.slice(-4),
        payId: generatedPayId,
        walletBalance: 1000.00
      };
      data.users = data.users || [];
      data.users.push(found);
      writeDb(data);
    }`,
`    // Production: do not synthesize unverified users with fake ₹1,000 balances`
);

// 6. Fix /api/p2p/transfer: resolve sender cleanly, stop creating fake ₹500 recipient
replaceExact(
  'p2p/transfer strict sender & recipient',
`        const { recipientQuery, amount, pin, note } = JSON.parse(body || '{}');
        const data = readDb();
        const sendAmt = parseFloat(amount) || 0;
        
        if (sendAmt <= 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Please enter a valid amount' }));
          return;
        }
        
        // 1. PIN verification
        const validPin = (data.user && data.user.securityPin) ? data.user.securityPin.toString() : '1234';
        if (!pin || pin.toString() !== validPin) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Incorrect 4-digit Security PIN. (Default PIN: 1234)' }));
          return;
        }
        
        // 2. Balance check
        if ((data.user?.walletBalance || 0) < sendAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Insufficient wallet balance' }));
          return;
        }
        
        // 3. Resolve recipient
        const q = (recipientQuery || '').trim().toLowerCase();
        let recipient = (data.users || []).find(u => 
          (u.payId && u.payId.toLowerCase() === q) ||
          (u.mobile && (u.mobile.includes(q) || q.includes(u.mobile))) ||
          (u.id && u.id.toLowerCase() === q)
        );
        
        if (!recipient) {
          const cleanDigits = q.replace(/[^0-9]/g, '');
          const mobileNum = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : '98' + Math.floor(10000000 + Math.random() * 90000000);
          recipient = {
            id: 'EPY' + mobileNum.slice(-5),
            name: q.includes('@') ? q.split('@')[0].toUpperCase() : 'EasyPay User',
            mobile: mobileNum,
            maskedMobile: 'xxxxxx' + mobileNum.slice(-4),
            payId: mobileNum + '@easypay',
            walletBalance: 500
          };
          data.users = data.users || [];
          data.users.push(recipient);
        }
        
        // 4. Debit sender
        data.user.walletBalance = Math.round(Math.max(0, data.user.walletBalance - sendAmt) * 100) / 100;`,
`        const payload = JSON.parse(body || '{}');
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
        if (data.user && data.user.id === sender.id) data.user.walletBalance = sender.walletBalance;`
);

replaceExact(
  'p2p/transfer txn userId attribution',
`        // Sender DEBIT
        const debitTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: 'Paid to ' + recipient.name,`,
`        // Sender DEBIT
        const debitTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          userId: sender.id,
          userMobile: sender.mobile,
          title: 'Paid to ' + recipient.name,`
);

replaceExact(
  'p2p/transfer credit txn userId attribution',
`        // Recipient CREDIT
        const creditTxn = {
          id: 'TXN_' + (Date.now() + 1).toString().slice(-8),
          title: 'Received from ' + data.user.name,`,
`        // Recipient CREDIT
        const creditTxn = {
          id: 'TXN_' + (Date.now() + 1).toString().slice(-8),
          userId: recipient.id,
          userMobile: recipient.mobile,
          title: 'Received from ' + sender.name,`
);

// 7. Fix /api/buy-gift-card: remove || 5000 fallback & Arman Khan fallback
replaceExact(
  'buy-gift-card remove 5000 & Arman Khan fallback',
`        // Check user wallet balance
        const currentBalance = (data.user && typeof data.user.walletBalance === 'number') ? data.user.walletBalance : 5000;
        if (currentBalance < netPayable) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ 
            success: false, 
            error: \`Insufficient wallet balance. Required: ₹\${netPayable}, Available: ₹\${currentBalance}. Please add money to your wallet.\` 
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
          const userObj = data.user || {};
          hubbleResult = await hubble.placeOrder({
            productId: card.hubbleId || card.id,
            denomination: amount,
            quantity: 1,
            customerDetails: {
              name: userObj.name || 'Arman Khan',
              phoneNumber: userObj.mobile || '7013893165',
              email: userObj.email || 'arman@easypay.com'
            }
          });`,
`        const giftReqPayload = JSON.parse(body || '{}');
        const activeBuyer = resolveRequestUser(data, giftReqPayload) || data.user;
        const currentBalance = activeBuyer ? Number(activeBuyer.walletBalance || 0) : 0;
        if (!activeBuyer || currentBalance < netPayable) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ 
            success: false, 
            error: \`Insufficient wallet balance. Required: ₹\${netPayable}, Available: ₹\${currentBalance}. Please add money to your wallet.\` 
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
          });`
);

// 8. Fix /api/recharge: enforce wallet balance check & user attribution
replaceExact(
  'recharge enforce balance check',
`        const { serviceType, operator, number, amount, planDetails, paymentMethod } = JSON.parse(body || '{}');
        const data = readDb();
        const rechargeAmt = parseFloat(amount) || 299;
        const cashback = (rechargeAmt * 0.025);`,
`        const reqBody = JSON.parse(body || '{}');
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
        const cashback = (rechargeAmt * 0.025);`
);

replaceExact(
  'recharge txn userId',
`        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: \`\${operator || 'Mobile'} Recharge (\${number})\`,`,
`        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          userId: activeUser.id,
          userMobile: activeUser.mobile,
          title: \`\${operator || 'Mobile'} Recharge (\${number})\`,`
);

// 9. Fix /api/wallet/transact: remove || 5000 fallback
replaceExact(
  'wallet/transact remove 5000 fallback',
`        // 1. Resolve logged-in / active user
        const mob = (userMobile || data.user.mobile || '').trim();
        let activeUser = data.users.find(u => u.mobile === mob) || data.user;

        // 2. Validate wallet balance
        const currentBal = (typeof activeUser.walletBalance === 'number')
          ? activeUser.walletBalance
          : (typeof data.user.walletBalance === 'number' ? data.user.walletBalance : 5000);`,
`        // 1. Resolve logged-in / active user strictly
        const reqPayload = JSON.parse(body || '{}');
        let activeUser = resolveRequestUser(data, reqPayload) || (data.user && data.user.id ? data.user : null);
        if (!activeUser) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: 'User session not found. Please log in.' }));
          return;
        }
        const mob = activeUser.mobile || '';

        // 2. Validate wallet balance
        const currentBal = Number(activeUser.walletBalance || 0);`
);

// 10. Lock /api/wallet/add behind admin auth (no unauthenticated money minting)
replaceExact(
  'wallet/add require admin auth',
`  // API: Wallet Add Money
  if (url === '/api/wallet/add' && req.method === 'POST') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const { amount, upiApp } = JSON.parse(body || '{}');
        const data = readDb();`,
`  // API: Wallet Add Money (Disabled for direct unauthenticated minting — Admin only)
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
        const { amount, upiApp } = JSON.parse(body || '{}');`
);

// 11. Lock /api/investments/credit-daily-interest behind admin auth
replaceExact(
  'credit-daily-interest require admin auth',
`  // API: Trigger / Verify Midnight Daily Interest Payout
  if (url === '/api/investments/credit-daily-interest' && req.method === 'POST') {
    const credited = creditDailyInvestmentInterest(true);
    const data = readDb();`,
`  // API: Trigger / Verify Midnight Daily Interest Payout (Admin only)
  if (url === '/api/investments/credit-daily-interest' && req.method === 'POST') {
    const preData = readDb();
    if (!isAdminAuthorized(req, preData)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Admin authorization required' }));
      return;
    }
    const credited = creditDailyInvestmentInterest(true);
    const data = readDb();`
);

// 12. Remove hardcoded EPY98808 / Nirod Behera fallbacks in luckydraw & withdrawal
replaceExact(
  'luckydraw remove Nirod fallback',
`        const newTicket = {
          ticketId,
          userId: (data.user && data.user.id) || 'EPY98808',
          userName: (data.user && data.user.name) || 'Nirod behera',
          userMobile: (data.user && data.user.mobile) || '9876548808',`,
`        const newTicket = {
          ticketId,
          userId: (data.user && data.user.id) || '',
          userName: (data.user && data.user.name) || '',
          userMobile: (data.user && data.user.mobile) || '',`
);

replaceExact(
  'withdrawal remove Nirod fallback',
`          userId: u ? u.id : (payload.userId || 'EPY98808'),
          userName: u ? u.name : (payload.userName || 'Nirod Behera'),
          userMobile: u ? u.mobile : (payload.userMobile || '9876548808'),`,
`          userId: u ? u.id : (payload.userId || ''),
          userName: u ? u.name : (payload.userName || ''),
          userMobile: u ? u.mobile : (payload.userMobile || ''),`
);

// 13. Add /api/db-status endpoint & call await db.initDb() on startup
replaceExact(
  'add /api/db-status & initDb on listen',
`if (require.main === module) {
  server.listen(PORT, () => {
    console.log(\`====================================================\`);
    console.log(\`  EASYPAY ENTERPRISE PLATFORM (ONLINE ON PORT \${PORT})\`);
    console.log(\`  -> Official Website:      http://localhost:\${PORT}/\`);
    console.log(\`  -> Mobile Native App:     http://localhost:\${PORT}/app\`);
    console.log(\`  -> Enterprise Admin:      http://localhost:\${PORT}/admin\`);
    console.log(\`====================================================\`);
  });
}`,
`if (require.main === module) {
  db.initDb().then((dbStatus) => {
    server.listen(PORT, () => {
      console.log(\`====================================================\`);
      console.log(\`  EKTA PAY ENTERPRISE PLATFORM (ONLINE ON PORT \${PORT})\`);
      console.log(\`  -> DB Engine:             \${dbStatus.engine} (\${dbStatus.mysqlConnected ? dbStatus.database : 'local JSON'})\`);
      console.log(\`  -> Official Website:      http://localhost:\${PORT}/\`);
      console.log(\`  -> Mobile Native App:     http://localhost:\${PORT}/app\`);
      console.log(\`  -> Enterprise Admin:      http://localhost:\${PORT}/admin\`);
      console.log(\`====================================================\`);
    });
  });
}`
);

fs.writeFileSync(SERVER_PATH, src, 'utf8');
console.log('Successfully updated server/server.js!');
