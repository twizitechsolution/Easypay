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
  console.log(`✓ Patched server.js: ${label}`);
}

// 1. /api/upi/send: strict user resolution & balance check
replaceExact(
  'upi/send strict user & wallet check',
`        const { recipient, amount, note, type } = JSON.parse(body || '{}');
        const data = readDb();
        const sendAmt = parseFloat(amount) || 100;

        if ((data.user?.walletBalance || 0) < sendAmt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Insufficient wallet balance' }));
          return;
        }

        if (data.user) {
          data.user.walletBalance = Math.round(Math.max(0, (data.user.walletBalance || 0) - sendAmt) * 100) / 100;
        }

        const utr = 'UPI' + Date.now().toString().slice(-10);
        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-8),
          title: 'Paid to ' + (recipient || 'UPI User'),`,
`        const payload = JSON.parse(body || '{}');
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
          title: 'Paid to ' + (recipient || 'UPI User'),`
);

// 2. /api/recharge/execute: strict user resolution (no fallback to data.user when userId/userMobile supplied)
replaceExact(
  'recharge/execute strict user resolution',
`        const cleanMob = String(userMobile || '').replace(/\\D/g, '');
        const user = data.users.find(u => (userId && u.id === userId) || (cleanMob && String(u.mobile || '').replace(/\\D/g, '') === cleanMob)) || data.user;`,
`        const cleanMob = String(userMobile || '').replace(/\\D/g, '').slice(-10);
        const user = (userId || cleanMob)
          ? data.users.find(u => (userId && u.id === userId) || (cleanMob && String(u.mobile || '').replace(/\\D/g, '').slice(-10) === cleanMob))
          : data.user;`
);

// 3. /api/orders/create: enforce wallet balance check for wallet orders if not already debited
replaceExact(
  'orders/create enforce wallet check',
`        const orderData = JSON.parse(body || '{}');
        const data = readDb();
        if (!data.orders) data.orders = [];`,
`        const orderData = JSON.parse(body || '{}');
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
        }`
);

// 4. Deposit Approval: 50% Wallet + 50% Auto 6-Month Locked FD + First Deposit Bonus ONLY (10-level moved to Daily Interest)
replaceExact(
  'deposit approve 50/50 split + 6M locked FD + first deposit bonus only',
`        // Credit to target user wallet and activate account
        const users = data.users || [];
        const u = users.find(usr => usr.id === dep.userId || usr.mobile === dep.userMobile);
        if (u) {
          u.walletBalance = (Number(u.walletBalance) || 0) + Number(dep.amount);
          u.isActivated = true;
          u.status = 'ACTIVE';
        }
        const isFirstDeposit = u ? !u.firstDepositBonusPaid : false;
        if (u) u.firstDepositBonusPaid = true;

        if (data.user && (data.user.id === dep.userId || data.user.mobile === dep.userMobile)) {
          data.user.walletBalance = (Number(data.user.walletBalance) || 0) + Number(dep.amount);
          data.user.isActivated = true;
          data.user.status = 'ACTIVE';
          data.user.firstDepositBonusPaid = true;
        }

        // First Deposit Bonus & 10-Level Referral Commission Engine
        const refCfg = data.referralSettings || { firstDepositBonusPercent: 5, levelCommissions: [5, 3, 2, 1.5, 1, 0.75, 0.5, 0.5, 0.25, 0.25] };
        const depositAmt = Number(dep.amount) || 0;
        let currentSponsorId = u ? u.referredBy : null;
        let lvl = 1;
        while (currentSponsorId && currentSponsorId !== 'SYSTEM' && lvl <= 10) {
          const sponsor = users.find(usr => usr.id === currentSponsorId);
          if (!sponsor) break;

          // Level 1 gets First Deposit Bonus (default 5%) on user's first deposit
          if (lvl === 1 && isFirstDeposit) {
            const bonusPct = Number(refCfg.firstDepositBonusPercent || 5);
            const bonusAmt = Math.round((depositAmt * bonusPct / 100) * 100) / 100;
            if (bonusAmt > 0) {
              sponsor.walletBalance = (Number(sponsor.walletBalance) || 0) + bonusAmt;
              sponsor.referralEarnings = (Number(sponsor.referralEarnings) || 0) + bonusAmt;
              if (data.user && data.user.id === sponsor.id) {
                data.user.walletBalance = sponsor.walletBalance;
                data.user.referralEarnings = sponsor.referralEarnings;
              }
              if (!data.transactions) data.transactions = [];
              data.transactions.unshift({
                id: 'TXN_FDB_' + Date.now().toString().slice(-6) + '_' + lvl,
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

          // 10-Level Commission distribution
          const lvlPct = Number((refCfg.levelCommissions && refCfg.levelCommissions[lvl - 1]) || 0);
          const commAmt = Math.round((depositAmt * lvlPct / 100) * 100) / 100;
          if (commAmt > 0 && !(lvl === 1 && isFirstDeposit)) {
            sponsor.walletBalance = (Number(sponsor.walletBalance) || 0) + commAmt;
            sponsor.referralEarnings = (Number(sponsor.referralEarnings) || 0) + commAmt;
            if (data.user && data.user.id === sponsor.id) {
              data.user.walletBalance = sponsor.walletBalance;
              data.user.referralEarnings = sponsor.referralEarnings;
            }
            if (!data.transactions) data.transactions = [];
            data.transactions.unshift({
              id: 'TXN_LVL_' + Date.now().toString().slice(-6) + '_' + lvl,
              userId: sponsor.id,
              userMobile: sponsor.mobile,
              timestamp: new Date().toISOString(),
              title: 'Level ' + lvl + ' Commission (' + lvlPct + '% from ' + (u.name || u.id) + ')',
              category: 'Level Income',
              amount: commAmt,
              type: 'CREDIT',
              status: 'SUCCESS',
              utr: 'LVL' + lvl + '_' + Date.now().toString().slice(-6)
            });
          }

          currentSponsorId = sponsor.referredBy;
          lvl++;
        }

        // Add real transaction to ledger
        if (!data.transactions) data.transactions = [];
        const newTxn = {
          id: 'TXN_' + Date.now().toString().slice(-6),
          userId: dep.userId,
          userMobile: dep.userMobile,
          timestamp: new Date().toISOString(),
          title: 'Wallet Deposit Approved (' + dep.method + ')',
          category: 'Wallet',
          amount: Number(dep.amount),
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
          updatedWallet: u ? u.walletBalance : (data.user ? data.user.walletBalance : dep.amount)
        }));`,
`        // 50% Wallet Credit + 50% Locked 6-Month Fixed Deposit (FD) on Deposit Approval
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
        }));`
);

// 5. Daily Interest Cron: distribute 10-Level Commission on Daily Interest Amount (creditAmt), NOT on principal
replaceExact(
  'daily interest 10-level commission engine',
`        inv.lastInterestDate = todayStr;
        inv.totalInterestCredited = Math.round(((Number(inv.totalInterestCredited) || 0) + creditAmt) * 100) / 100;
        changed = true;`,
`        inv.lastInterestDate = todayStr;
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

        changed = true;`
);

fs.writeFileSync(SERVER_PATH, src, 'utf8');
console.log('Successfully updated server/server.js!');
