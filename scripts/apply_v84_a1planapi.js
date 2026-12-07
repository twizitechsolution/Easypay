const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const srvPath = path.join(root, 'server', 'server.js');
const appPath = path.join(root, 'public', 'app.html');
const indexPath = path.join(root, 'public', 'index.html');
const admPath = path.join(root, 'public', 'admin.html');

let srv = fs.readFileSync(srvPath, 'utf8');
let app = fs.readFileSync(appPath, 'utf8');
let adm = fs.readFileSync(admPath, 'utf8');

function mustReplace(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error('Target not found for: ' + label);
  }
  return src.replace(target, replacement);
}

// ============================================================================
// 1. SERVER.JS: Require a1planapi + sanitize a1planapi creds + upgrade /api/recharge/* + admin routes
// ============================================================================
srv = mustReplace(
  srv,
  `const a1topup = require('./a1topup');`,
  `const a1topup = require('./a1topup');
const a1planapi = require('./a1planapi');

function getA1PlanConfig(data) {
  const cfg = (data && data.systemSettings && data.systemSettings.a1planapi) || {};
  return {
    mode: cfg.mode || process.env.A1PLAN_MODE || 'sandbox',
    username: cfg.username || process.env.A1PLAN_USERNAME || '',
    pwd: cfg.pwd || process.env.A1PLAN_PWD || ''
  };
}`,
  'Require a1planapi and add getA1PlanConfig'
);

srv = mustReplace(
  srv,
  `    if (safeData.systemSettings && safeData.systemSettings.a1topup) {
      safeData.systemSettings = {
        ...safeData.systemSettings,
        a1topup: { mode: safeData.systemSettings.a1topup.mode || 'live' }
      };
    }`,
  `    if (safeData.systemSettings) {
      safeData.systemSettings = { ...safeData.systemSettings };
      if (safeData.systemSettings.a1topup) {
        safeData.systemSettings.a1topup = { mode: safeData.systemSettings.a1topup.mode || 'live' };
      }
      if (safeData.systemSettings.a1planapi) {
        safeData.systemSettings.a1planapi = { mode: safeData.systemSettings.a1planapi.mode || 'sandbox' };
      }
    }`,
  'Sanitize a1planapi secrets in /api/data'
);

srv = mustReplace(
  srv,
  `  // --- 7B. A1Topup Recharge & Bill Payment APIs ---
  if (url.startsWith('/api/recharge/lookup') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const num = parsedUrl.searchParams.get('number') || '';
    const opOverride = parsedUrl.searchParams.get('operatorcode') || '';
    const info = a1topup.lookupOperatorAndCircle(num);
    if (!info) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: false, error: 'Enter at least 4 digits' }));
      return;
    }
    if (opOverride) {
      info.operatorCode = opOverride;
      info.plans = a1topup.getPlansForOperator(opOverride);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, ...info, circles: a1topup.CIRCLES }));
    return;
  }`,
  `  // --- 7B. A1Topup + A1PlanAPI Auto-Fetch, Plans, R-Offer & Bill Fetch APIs ---
  if (url.startsWith('/api/recharge/lookup') && req.method === 'GET') {
    const parsedUrl = new URL(req.url, 'http://localhost');
    const num = parsedUrl.searchParams.get('number') || '';
    const opOverride = parsedUrl.searchParams.get('operatorcode') || '';
    const circleOverride = parsedUrl.searchParams.get('circle') || '';
    const service = parsedUrl.searchParams.get('service') || 'Mobile Prepaid';
    const data = readDb();
    const planCfg = getA1PlanConfig(data);
    const digits = String(num || '').replace(/\\D/g, '');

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
  }`,
  'Wire A1PlanAPI lookup, roffer, and bill-fetch routes in server.js'
);

srv = mustReplace(
  srv,
  `  if (url === '/api/admin/a1topup/balance' && req.method === 'GET') {`,
  `  if (url === '/api/admin/a1planapi/config' && req.method === 'GET') {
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

  if (url === '/api/admin/a1topup/balance' && req.method === 'GET') {`,
  'Add Admin A1PlanAPI config & usage endpoints'
);

// ============================================================================
// 2. APP.HTML: Add Fetch Bill button, Bill Details Card, R-Offers Tab, & Live Auto-Lookup
// ============================================================================
app = mustReplace(
  app,
  `        <div id="rcgValue1Wrap" style="display: none; margin-top: 10px;">
          <label id="rcgValue1Label" style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 4px;">ADDITIONAL DETAILS</label>
          <input type="text" id="rcgValue1Input" placeholder="Enter required value" style="width: 100%; padding: 9px 12px; border-radius: 10px; border: 1.5px solid #E2E8F0; background: #F8FAFC; font-size: 13px; font-weight: 700; color: #0F172A; outline: none; box-sizing: border-box;">
        </div>
      </div>`,
  `        <div id="rcgValue1Wrap" style="display: none; margin-top: 10px;">
          <label id="rcgValue1Label" style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 4px;">ADDITIONAL DETAILS</label>
          <input type="text" id="rcgValue1Input" placeholder="Enter required value" style="width: 100%; padding: 9px 12px; border-radius: 10px; border: 1.5px solid #E2E8F0; background: #F8FAFC; font-size: 13px; font-weight: 700; color: #0F172A; outline: none; box-sizing: border-box;">
        </div>

        <!-- Auto Bill Fetch Button & Customer Details Card (Electricity / Postpaid / FASTag / DTH) -->
        <div id="rcgBillFetchBar" style="display: none; margin-top: 10px;">
          <button type="button" id="rcgFetchBillBtn" onclick="fetchLiveUtilityBill()" style="width: 100%; background: #FFF7ED; color: #EA580C; border: 1.5px solid #FDBA74; border-radius: 12px; padding: 9px 12px; font-size: 12.5px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px;">
            <i class="fa-solid fa-magnifying-glass-dollar"></i> <span>Fetch Customer &amp; Bill Details</span>
          </button>
          <div id="rcgBillDetailsCard" style="display: none; margin-top: 8px; background: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 12px; padding: 10px 12px; font-size: 12px; color: #065F46;"></div>
        </div>
      </div>`,
  'Add Fetch Bill button & Customer Bill Details Card in viewRechargePay'
);

app = mustReplace(
  app,
  `          <button type="button" class="denom-chip" onclick="filterRcgPlans('Topup', this)">Topup</button>
        </div>`,
  `          <button type="button" class="denom-chip" onclick="filterRcgPlans('Topup', this)">Topup</button>
          <button type="button" class="denom-chip" onclick="loadRcgROffers(this)" style="border-color:#FDBA74; color:#EA580C;"><i class="fa-solid fa-bolt"></i> R-Offers</button>
        </div>`,
  'Add R-Offers tab chip in Recharge Plans'
);

app = mustReplace(
  app,
  `    async function onRechargeNumberInput(val) {
      const isMobile = activeRcgService.toLowerCase().includes('mobile');
      if (!isMobile) return;
      const digits = String(val || '').replace(/\\D/g, '').slice(-10);
      if (digits.length < 4) return;
      const mySeq = ++rcgLookupSeq;
      try {
        const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/lookup?number=' + encodeURIComponent(digits));`,
  `    async function onRechargeNumberInput(val) {
      const svcLow = activeRcgService.toLowerCase();
      const isMobile = svcLow.includes('mobile');
      const isDth = svcLow.includes('dth');
      if (!isMobile && !isDth) return;
      const digits = String(val || '').replace(/\\D/g, '').slice(-12);
      if (isDth && digits.length < 8) return;
      if (isMobile && digits.length < 4) return;
      const cleanMobile = digits.slice(-10);
      const mySeq = ++rcgLookupSeq;
      try {
        const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/lookup?number=' + encodeURIComponent(isDth ? digits : cleanMobile) + '&service=' + encodeURIComponent(activeRcgService));`,
  'Support both Mobile 10-digit & DTH A1PlanAPI auto-lookup'
);

app = mustReplace(
  app,
  `          syncRcgTriggerLabels();
          const tagEl = document.getElementById('rcgPlansOperatorTag');
          if (tagEl) tagEl.innerText = data.operatorName + ' Plans';
          activeRcgPlans = data.plans || [];
          renderRcgPlans();
        }
      } catch (e) {}
    }`,
  `          syncRcgTriggerLabels();
          const tagEl = document.getElementById('rcgPlansOperatorTag');
          if (tagEl) tagEl.innerText = data.operatorName + (data.source === 'a1planapi' ? ' • Live Plans' : ' Plans');
          if (data.billDetails) {
            renderFetchedBillCard(data.billDetails);
          }
          if (Array.isArray(data.plans) && data.plans.length > 0) {
            activeRcgPlans = data.plans;
            renderRcgPlans();
          }
        }
      } catch (e) {}
    }

    async function loadRcgROffers(btn) {
      document.querySelectorAll('#rcgPlanCategoryTabs .denom-chip').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const num = String(document.getElementById('rcgNumberInput')?.value || '').replace(/\\D/g, '').slice(-10);
      const opCode = document.getElementById('rcgOperatorSelect')?.value || 'RC';
      const wrap = document.getElementById('rcgPlansList');
      if (num.length !== 10) {
        if (wrap) wrap.innerHTML = '<div style="text-align:center; padding:14px; color:#EA580C; font-size:12px; font-weight:700;">Enter a 10-digit mobile number to check special R-Offers.</div>';
        return;
      }
      if (wrap) wrap.innerHTML = '<div style="text-align:center; padding:14px; color:#64748B; font-size:12px;"><i class="fa-solid fa-spinner fa-spin"></i> Checking R-Offers...</div>';
      try {
        const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/roffer?number=' + encodeURIComponent(num) + '&operatorcode=' + encodeURIComponent(opCode));
        const d = await res.json();
        if (d && d.success && Array.isArray(d.offers) && d.offers.length > 0) {
          activeRcgPlanCategory = 'R-Offer';
          activeRcgPlans = d.offers;
          renderRcgPlans();
        } else {
          if (wrap) wrap.innerHTML = '<div style="text-align:center; padding:14px; color:#64748B; font-size:12px;">No special R-Offers available for this number right now.</div>';
        }
      } catch (e) {
        if (wrap) wrap.innerHTML = '<div style="text-align:center; padding:14px; color:#DC2626; font-size:12px;">Could not fetch R-Offers.</div>';
      }
    }
    window.loadRcgROffers = loadRcgROffers;

    function renderFetchedBillCard(bd) {
      const card = document.getElementById('rcgBillDetailsCard');
      if (!card || !bd) return;
      card.style.display = 'block';
      const dueAmt = parseFloat(bd.dueAmount || 0);
      if (dueAmt > 0 && document.getElementById('rcgAmountInput')) {
        document.getElementById('rcgAmountInput').value = dueAmt;
        if (typeof updateRechargePayBtn === 'function') updateRechargePayBtn();
      }
      card.innerHTML = '<div style="font-weight:800; color:#047857; margin-bottom:4px;"><i class="fa-solid fa-circle-check"></i> Customer Details Fetched</div>' +
        '<div style="display:flex; justify-content:space-between;"><span>Name:</span><strong>' + (bd.customerName || 'Verified Customer') + '</strong></div>' +
        (dueAmt > 0 ? '<div style="display:flex; justify-content:space-between;"><span>Bill Due:</span><strong>₹' + dueAmt.toLocaleString('en-IN') + '</strong></div>' : '') +
        (bd.dueDate && bd.dueDate !== 'NA' ? '<div style="display:flex; justify-content:space-between;"><span>Due Date:</span><strong>' + bd.dueDate + '</strong></div>' : '') +
        (bd.balance ? '<div style="display:flex; justify-content:space-between;"><span>Balance:</span><strong>₹' + bd.balance + '</strong></div>' : '');
    }

    async function fetchLiveUtilityBill() {
      const num = (document.getElementById('rcgNumberInput')?.value || '').trim();
      const opCode = document.getElementById('rcgOperatorSelect')?.value || '';
      const opt1 = (document.getElementById('rcgValue1Input')?.value || '').trim();
      const btn = document.getElementById('rcgFetchBillBtn');
      const card = document.getElementById('rcgBillDetailsCard');
      if (!num || !opCode) {
        showToast('Enter consumer/account number and select operator first');
        return;
      }
      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Fetching Bill...';
      try {
        const qs = new URLSearchParams({ service: activeRcgService, operatorcode: opCode, number: num, optional1: opt1 });
        const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/bill-fetch?' + qs.toString());
        const d = await res.json();
        if (d && d.success && d.billDetails) {
          renderFetchedBillCard(d.billDetails);
          showToast('Bill details fetched successfully!');
        } else {
          if (card) {
            card.style.display = 'block';
            card.innerHTML = '<span style="color:#B45309; font-weight:700;">' + ((d && d.error) || 'Could not fetch bill details') + '</span>';
          }
        }
      } catch (e) {
        showToast('Bill fetch error');
      } finally {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-magnifying-glass-dollar"></i> <span>Fetch Customer &amp; Bill Details</span>';
      }
    }
    window.fetchLiveUtilityBill = fetchLiveUtilityBill;`,
  'Add R-Offer & Utility Bill Fetch JS controllers'
);

// Show #rcgBillFetchBar for Electricity / Postpaid / FASTag / DTH inside openRechargeModal / updateValue1FieldForOperator
app = mustReplace(
  app,
  `      const selGrid = document.getElementById('rcgSelectorsGrid');
      if (selGrid) selGrid.style.gridTemplateColumns = isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)';
      if (plansSec) plansSec.style.display = isMobile ? 'block' : 'none';
      if (circleWrap) circleWrap.style.display = isMobile ? 'block' : 'none';`,
  `      const selGrid = document.getElementById('rcgSelectorsGrid');
      const svcL = activeRcgService.toLowerCase();
      if (selGrid) selGrid.style.gridTemplateColumns = isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)';
      if (plansSec) plansSec.style.display = (isMobile && !svcL.includes('postpaid')) ? 'block' : 'none';
      if (circleWrap) circleWrap.style.display = isMobile ? 'block' : 'none';
      const billBar = document.getElementById('rcgBillFetchBar');
      const billCard = document.getElementById('rcgBillDetailsCard');
      if (billCard) billCard.style.display = 'none';
      if (billBar) billBar.style.display = (svcL.includes('electric') || svcL.includes('postpaid') || svcL.includes('fastag') || svcL.includes('dth')) ? 'block' : 'none';`,
  'Show Bill Fetch Bar for Electricity, Postpaid, FASTag, and DTH'
);

// Also pass circle code when operator changes on mobile
app = mustReplace(
  app,
  `const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/lookup?number=9876543210&operatorcode=' + encodeURIComponent(code));`,
  `const cirCode = document.getElementById('rcgCircleSelect')?.value || '13';
        const res = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/recharge/lookup?number=9876543210&operatorcode=' + encodeURIComponent(code) + '&circle=' + encodeURIComponent(cirCode));`,
  'Pass selected circle code to /api/recharge/lookup on operator change'
);

// ============================================================================
// 3. ADMIN.HTML: Add A1PlanAPI Auto-Fetch & Plan Engine Card
// ============================================================================
adm = mustReplace(
  adm,
  `          <!-- Admin Console Security & Password -->`,
  `          <!-- A1PlanAPI Auto-Fetch, Plans, R-Offer & Bill Fetch Manager -->
          <div class="panel-card" style="margin-top: 20px;">
            <div class="card-head">
              <div>
                <div class="card-title">A1PlanAPI Auto-Operator, Plans &amp; Bill Fetch</div>
                <div class="card-subtitle">Configure a1planapi.com credentials for automatic operator/circle detection, live plans, R-Offers, DTH info, and BBPS bill fetch</div>
              </div>
              <button type="button" class="btn-topbar" onclick="checkA1PlanUsageAdmin()">
                <i class="fa-solid fa-gauge-high"></i> Check Usage &amp; Quota
              </button>
            </div>
            <form onsubmit="saveA1PlanConfigAdmin(event)">
              <div class="form-row-2">
                <div class="form-group">
                  <label>A1PlanAPI Username</label>
                  <input type="text" id="a1planUsernameInput" placeholder="Enter your A1PlanAPI Username">
                </div>
                <div class="form-group">
                  <label>A1PlanAPI Password</label>
                  <input type="password" id="a1planPasswordInput" placeholder="Enter A1PlanAPI Password (stored on server)">
                </div>
              </div>
              <div class="form-group">
                <label>PlanAPI Environment Mode</label>
                <select id="a1planModeSelect">
                  <option value="sandbox">Sandbox Testing Mode (a1planapi.com/sandbox_api)</option>
                  <option value="live">Live Production Mode (a1planapi.com/planapi)</option>
                </select>
              </div>
              <div class="modal-foot" style="display:flex; justify-content:space-between; align-items:center;">
                <span id="a1planStatusLabel" style="font-size:12px; font-weight:700; color:#64748B;">Mode: Sandbox</span>
                <button type="submit" class="btn-topbar primary">
                  <i class="fa-solid fa-key"></i> Save A1PlanAPI Settings
                </button>
              </div>
            </form>
          </div>

          <!-- Admin Console Security & Password -->`,
  'Add A1PlanAPI config card in admin.html'
);

adm = mustReplace(
  adm,
  `    document.addEventListener('DOMContentLoaded', loadA1TopupConfigAdmin);`,
  `    async function loadA1PlanConfigAdmin() {
      try {
        const res = await fetch('/api/admin/a1planapi/config');
        const d = await res.json();
        if (d && d.success) {
          const sel = document.getElementById('a1planModeSelect');
          const lbl = document.getElementById('a1planStatusLabel');
          const usrInp = document.getElementById('a1planUsernameInput');
          const pwdInp = document.getElementById('a1planPasswordInput');
          if (sel) sel.value = d.mode || 'sandbox';
          if (usrInp && d.username) usrInp.value = d.username;
          if (pwdInp && d.hasPassword) pwdInp.placeholder = 'Password Saved on Server (enter only to change)';
          if (lbl) lbl.innerText = 'Mode: ' + (d.mode || 'sandbox').toUpperCase() + (d.hasPassword ? ' • Live Auth Configured' : ' • Using Sandbox Demo');
        }
      } catch (e) {}
    }

    async function saveA1PlanConfigAdmin(e) {
      e.preventDefault();
      const mode = document.getElementById('a1planModeSelect')?.value || 'sandbox';
      const username = (document.getElementById('a1planUsernameInput')?.value || '').trim();
      const pwd = (document.getElementById('a1planPasswordInput')?.value || '').trim();
      const res = await fetch('/api/admin/a1planapi/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, ...(username ? { username } : {}), ...(pwd ? { pwd } : {}) })
      });
      const out = await res.json();
      if (out.success) {
        showToast('A1PlanAPI settings saved (' + out.mode.toUpperCase() + ')');
        loadA1PlanConfigAdmin();
      } else {
        showToast(out.error || 'Failed to save A1PlanAPI settings');
      }
    }

    async function checkA1PlanUsageAdmin() {
      try {
        const res = await fetch('/api/admin/a1planapi/usage');
        const d = await res.json();
        if (d.success) {
          showToast('A1PlanAPI (' + (d.mode || 'sandbox').toUpperCase() + '): ' + (d.PlanName || 'Active') + ' • Left Today: ' + (d.HitsLeftToday !== undefined ? d.HitsLeftToday : 'OK'));
        } else {
          showToast(d.error || 'Could not fetch A1PlanAPI usage');
        }
      } catch (e) { showToast('Could not fetch A1PlanAPI usage'); }
    }

    document.addEventListener('DOMContentLoaded', () => {
      loadA1TopupConfigAdmin();
      loadA1PlanConfigAdmin();
    });`,
  'Add Admin A1PlanAPI JS handlers'
);

fs.writeFileSync(srvPath, srv, 'utf8');
fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');
fs.writeFileSync(admPath, adm, 'utf8');

function validateHtmlScripts(html, name) {
  const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  scripts.forEach((code, idx) => {
    new vm.Script(code, { filename: name + '#script_' + idx });
  });
  return scripts.length;
}

const appScripts = validateHtmlScripts(app, 'app.html');
const admScripts = validateHtmlScripts(adm, 'admin.html');
console.log(`V84 A1PLANAPI INTEGRATION APPLIED OK. Scripts validated: app.html=${appScripts}, admin.html=${admScripts}`);
