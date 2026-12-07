const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const srvPath = path.join(root, 'server', 'server.js');
const appPath = path.join(root, 'public', 'app.html');
const indexPath = path.join(root, 'public', 'index.html');

let srv = fs.readFileSync(srvPath, 'utf8');
let app = fs.readFileSync(appPath, 'utf8');

function mustReplace(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error('Target not found for: ' + label);
  }
  return src.replace(target, replacement);
}

// ============================================================================
// 1. SERVER.JS: Add GET /api/referral/report Endpoint
// ============================================================================
srv = mustReplace(
  srv,
  `  // ==============================================================
  // 10-LEVEL REFERRAL NETWORK API
  // ==============================================================`,
  `  // ==============================================================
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
      const teamMobs = new Set(downline.map(d => String(d.user.mobile || '').replace(/\\D/g, '')).filter(Boolean));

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
        const mob = String(rec.userMobile || '').replace(/\\D/g, '');
        return Boolean(mob && teamMobs.has(mob));
      };

      const isMeRecord = (rec) => {
        if (!rec || !me) return false;
        if (rec.userId && rec.userId === myId) return true;
        const mob = String(rec.userMobile || '').replace(/\\D/g, '');
        const myMob = String(me.mobile || '').replace(/\\D/g, '');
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
        const mMob = String(m.mobile || '').replace(/\\D/g, '');
        const matchM = (r) => (r.userId && r.userId === m.id) || (mMob && String(r.userMobile || '').replace(/\\D/g, '') === mMob);
        const totalInv = allInvs.filter(inv => matchM(inv)).reduce((s, inv) => s + Number(inv.principal || inv.amount || 0), 0);
        const periodDep = allDeps.filter(d => matchM(d) && inRange(d.approvedAt || d.timestamp || d.date, filterStart, filterEnd)).reduce((s, d) => s + Number(d.amount || 0), 0);
        const periodRcg = allTxns.filter(t => matchM(t) && (t.type === 'RECHARGE' || String(t.category || '').toLowerCase().includes('recharge')) && t.status !== 'FAILED' && inRange(t.timestamp || t.date, filterStart, filterEnd)).reduce((s, t) => s + Number(t.amount || 0), 0);
        const isAct = m.status === 'ACTIVE' || m.isActivated === true || Number(m.walletBalance || 0) > 0 || totalInv > 0;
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
  // ==============================================================`,
  'Add GET /api/referral/report endpoint'
);

// ============================================================================
// 2. APP.HTML: Replace "Rules" with "Report" button & build #viewReferralReport
// ============================================================================
app = mustReplace(
  app,
  `            <button onclick="showToast('Earn 5% First Deposit Bonus + 10-Level Commissions!')" style="background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.35); border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 800; color: #FFFFFF; cursor: pointer;">
              Rules
            </button>`,
  `            <button onclick="openReferralReportView()" style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.4); border-radius: 999px; padding: 6px 12px; font-size: 11.5px; font-weight: 800; color: #FFFFFF; cursor: pointer; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap;">
              <i class="fa-solid fa-chart-column"></i> Report
            </button>`,
  'Replace Rules button with Report button on Refer & Earn'
);

// Add Dedicated #viewReferralReport panel right after #viewReferEarn
app = mustReplace(
  app,
  `      <!-- ==============================================================
           PAYMENT DETAILS MANAGEMENT VIEW (SCREENSHOTS 8 & 9)`,
  `      <!-- ==============================================================
           VIEW 7B: DEDICATED AGENT & TEAM REPORT PAGE
           ============================================================== -->
      <div class="view-panel" id="viewReferralReport" style="display: none; position: fixed; top: 0; left: 0; right: 0; margin: 0 auto; width: 100%; max-width: 480px; bottom: 0; z-index: 10010; background: #F8FAFC; overflow-y: auto; -webkit-overflow-scrolling: touch;">
        <!-- Ekta Pay Orange Header -->
        <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 24px; color: #FFFFFF; position: sticky; top: 0; z-index: 50;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <button onclick="closeReferralReportView()" style="background: rgba(255,255,255,0.22); border: none; font-size: 16px; color: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;">
                <i class="fa-solid fa-arrow-left"></i>
              </button>
              <div style="min-width: 0;">
                <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 800; white-space: nowrap;">Agent &amp; Team Report</div>
                <div style="font-size: 11px; color: rgba(255,255,255,0.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Wallet, Investments, Deposits &amp; Recharges</div>
              </div>
            </div>
            <button onclick="loadReferralReport()" style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.38); border-radius: 999px; padding: 5px 11px; color: #FFFFFF; font-size: 11px; font-weight: 800; cursor: pointer; flex-shrink: 0;">
              <i class="fa-solid fa-rotate"></i> Sync
            </button>
          </div>
        </div>

        <div style="padding: 14px 14px 60px;">
          <!-- Date Filter Controls -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 12px; margin-bottom: 12px; box-shadow: 0 2px 8px rgba(15,23,42,0.03);">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
              <span style="font-size: 12px; font-weight: 800; color: #0F172A;"><i class="fa-regular fa-calendar" style="color:#FF5722; margin-right:5px;"></i>Filter by Date</span>
              <div style="display: flex; gap: 6px;">
                <button type="button" onclick="setRefReportPreset('today', this)" class="ref-rep-pill active" style="padding: 4px 10px; border-radius: 999px; border: 1px solid #FF5722; background: #FF5722; color: #FFFFFF; font-size: 10.5px; font-weight: 800; cursor: pointer;">Today</button>
                <button type="button" onclick="setRefReportPreset('month', this)" class="ref-rep-pill" style="padding: 4px 10px; border-radius: 999px; border: 1px solid #E2E8F0; background: #F8FAFC; color: #475569; font-size: 10.5px; font-weight: 800; cursor: pointer;">This Month</button>
                <button type="button" onclick="setRefReportPreset('all', this)" class="ref-rep-pill" style="padding: 4px 10px; border-radius: 999px; border: 1px solid #E2E8F0; background: #F8FAFC; color: #475569; font-size: 10.5px; font-weight: 800; cursor: pointer;">All</button>
              </div>
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; align-items: center;">
              <input type="date" id="refRepStartDate" style="padding: 7px 8px; border: 1px solid #CBD5E1; border-radius: 9px; font-size: 11.5px; font-weight: 700; color: #0F172A; min-width: 0;">
              <input type="date" id="refRepEndDate" style="padding: 7px 8px; border: 1px solid #CBD5E1; border-radius: 9px; font-size: 11.5px; font-weight: 700; color: #0F172A; min-width: 0;">
              <button type="button" onclick="applyCustomRefReportDates()" style="background: #0F172A; color: #FFFFFF; border: none; border-radius: 9px; padding: 8px 12px; font-size: 11.5px; font-weight: 800; cursor: pointer;">Apply</button>
            </div>
          </div>

          <!-- Agent Personal Overview -->
          <div style="background: #FFFFFF; border: 1.5px solid #FFE0B2; border-radius: 16px; padding: 14px; margin-bottom: 12px;">
            <div style="font-size: 12px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Your Agent Summary</div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
              <div style="background: #FFF8F5; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">WALLET BALANCE</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 2px;" id="repAgentWallet">₹0.00</div>
              </div>
              <div style="background: #FFF8F5; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">YOUR INVESTMENT</div>
                <div style="font-size: 16px; font-weight: 900; color: #0F172A; margin-top: 2px;" id="repAgentInvest">₹0.00</div>
              </div>
              <div style="background: #F8FAFC; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">TOTAL TEAM</div>
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; margin-top: 2px;" id="repAgentTeam">0 Members</div>
              </div>
              <div style="background: #ECFDF5; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #047857;">TOTAL COMMISSION</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 2px;" id="repAgentComm">₹0.00</div>
              </div>
            </div>
          </div>

          <!-- Selected Date Range Performance -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 14px; margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
              <span style="font-size: 12.5px; font-weight: 800; color: #0F172A;">Team Activity (<span id="repPeriodLabel">Today</span>)</span>
              <span style="font-size: 10px; font-weight: 800; color: #FF5722; background: #FFF3E0; padding: 2px 8px; border-radius: 999px;">Filtered</span>
            </div>
            <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px;">
              <div style="border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">NEW JOININGS</div>
                <div style="font-size: 16px; font-weight: 900; color: #0F172A; margin-top: 2px;" id="repFiltJoin">0</div>
              </div>
              <div style="border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">TEAM DEPOSITS</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 2px;" id="repFiltDep">₹0</div>
              </div>
              <div style="border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">TEAM RECHARGE</div>
                <div style="font-size: 16px; font-weight: 900; color: #2563EB; margin-top: 2px;" id="repFiltRcg">₹0</div>
              </div>
              <div style="border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">COMMISSION EARNED</div>
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; margin-top: 2px;" id="repFiltComm">₹0</div>
              </div>
            </div>
          </div>

          <!-- Today vs This Month Comparison -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 14px; margin-bottom: 12px;">
            <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-bottom: 8px;">Today vs. This Month Snapshot</div>
            <div style="display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; font-size: 11px; padding: 6px 0; border-bottom: 1px solid #F1F5F9; font-weight: 800; color: #64748B;">
              <span>Metric</span><span style="text-align:right;">Today</span><span style="text-align:right;">This Month</span>
            </div>
            <div style="display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; font-size: 12px; padding: 7px 0; border-bottom: 1px solid #F1F5F9;">
              <span style="color:#334155;font-weight:700;">Joinings</span><strong style="text-align:right;" id="repSnapTodayJoin">0</strong><strong style="text-align:right;" id="repSnapMonthJoin">0</strong>
            </div>
            <div style="display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; font-size: 12px; padding: 7px 0; border-bottom: 1px solid #F1F5F9;">
              <span style="color:#334155;font-weight:700;">Deposits</span><strong style="text-align:right;color:#059669;" id="repSnapTodayDep">₹0</strong><strong style="text-align:right;color:#059669;" id="repSnapMonthDep">₹0</strong>
            </div>
            <div style="display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; font-size: 12px; padding: 7px 0; border-bottom: 1px solid #F1F5F9;">
              <span style="color:#334155;font-weight:700;">Team Recharge</span><strong style="text-align:right;color:#2563EB;" id="repSnapTodayRcg">₹0</strong><strong style="text-align:right;color:#2563EB;" id="repSnapMonthRcg">₹0</strong>
            </div>
            <div style="display: grid; grid-template-columns: 1.2fr 1fr 1fr; gap: 6px; font-size: 12px; padding: 7px 0;">
              <span style="color:#334155;font-weight:700;">Commission</span><strong style="text-align:right;color:#FF5722;" id="repSnapTodayComm">₹0</strong><strong style="text-align:right;color:#FF5722;" id="repSnapMonthComm">₹0</strong>
            </div>
          </div>

          <!-- Team Member Activity List -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 14px;">
            <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Downline Member Breakdown</div>
            <div id="repMembersListContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>
          </div>
        </div>
      </div>

      <!-- ==============================================================
           PAYMENT DETAILS MANAGEMENT VIEW (SCREENSHOTS 8 & 9)`,
  'Add #viewReferralReport page'
);

// Register viewReferralReport in popstate back handler & add JS functions
app = mustReplace(
  app,
  `        if (isVis('viewReferEarn')) { closeReferEarnView(); return; }`,
  `        if (isVis('viewReferralReport')) { closeReferralReportView(); return; }
        if (isVis('viewReferEarn')) { closeReferEarnView(); return; }`,
  'Register viewReferralReport in popstate back handler'
);

app = mustReplace(
  app,
  `    function closeReferEarnView() {`,
  `    let currentRefReportPreset = 'today';

    function openReferralReportView() {
      pushAppNavState('viewReferralReport');
      const v = document.getElementById('viewReferralReport');
      if (v) {
        v.style.display = 'block';
        v.scrollTop = 0;
      }
      setRefReportPreset('today', document.querySelector('.ref-rep-pill'));
    }
    window.openReferralReportView = openReferralReportView;

    function closeReferralReportView() {
      const v = document.getElementById('viewReferralReport');
      if (v) v.style.display = 'none';
    }
    window.closeReferralReportView = closeReferralReportView;

    function setRefReportPreset(preset, btn) {
      currentRefReportPreset = preset;
      document.querySelectorAll('.ref-rep-pill').forEach(b => {
        b.style.background = '#F8FAFC';
        b.style.color = '#475569';
        b.style.borderColor = '#E2E8F0';
      });
      if (btn) {
        btn.style.background = '#FF5722';
        btn.style.color = '#FFFFFF';
        btn.style.borderColor = '#FF5722';
      }
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const todayStr = yyyy + '-' + mm + '-' + dd;
      const monthStartStr = yyyy + '-' + mm + '-01';
      const sInp = document.getElementById('refRepStartDate');
      const eInp = document.getElementById('refRepEndDate');
      const lbl = document.getElementById('repPeriodLabel');
      if (preset === 'today') {
        if (sInp) sInp.value = todayStr;
        if (eInp) eInp.value = todayStr;
        if (lbl) lbl.innerText = 'Today';
      } else if (preset === 'month') {
        if (sInp) sInp.value = monthStartStr;
        if (eInp) eInp.value = todayStr;
        if (lbl) lbl.innerText = 'This Month';
      } else {
        if (sInp) sInp.value = '';
        if (eInp) eInp.value = '';
        if (lbl) lbl.innerText = 'All Time';
      }
      loadReferralReport();
    }
    window.setRefReportPreset = setRefReportPreset;

    function applyCustomRefReportDates() {
      const lbl = document.getElementById('repPeriodLabel');
      const s = document.getElementById('refRepStartDate')?.value || '';
      const e = document.getElementById('refRepEndDate')?.value || '';
      if (lbl) lbl.innerText = (s && e) ? (s + ' to ' + e) : 'Custom';
      loadReferralReport();
    }
    window.applyCustomRefReportDates = applyCustomRefReportDates;

    async function loadReferralReport() {
      try {
        const u = appData.user || {};
        const s = document.getElementById('refRepStartDate')?.value || '';
        const e = document.getElementById('refRepEndDate')?.value || '';
        const qs = new URLSearchParams({
          userId: u.id || '',
          mobile: u.mobile || '',
          ...(s ? { startDate: s } : {}),
          ...(e ? { endDate: e } : {})
        });
        const resp = await fetch((typeof API_BASE !== 'undefined' ? API_BASE : '') + '/api/referral/report?' + qs.toString());
        const d = await resp.json();
        if (!d || !d.success) return;

        const fmt = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const fmtInt = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

        if (document.getElementById('repAgentWallet')) document.getElementById('repAgentWallet').innerText = fmt(d.agent.walletBalance);
        if (document.getElementById('repAgentInvest')) document.getElementById('repAgentInvest').innerText = fmt(d.agent.personalInvestment);
        if (document.getElementById('repAgentTeam')) document.getElementById('repAgentTeam').innerText = d.agent.totalTeam + ' Members';
        if (document.getElementById('repAgentComm')) document.getElementById('repAgentComm').innerText = fmt(d.agent.totalCommission);

        if (document.getElementById('repFiltJoin')) document.getElementById('repFiltJoin').innerText = d.filtered.joinings;
        if (document.getElementById('repFiltDep')) document.getElementById('repFiltDep').innerText = fmtInt(d.filtered.deposits);
        if (document.getElementById('repFiltRcg')) document.getElementById('repFiltRcg').innerText = fmtInt(d.filtered.recharges);
        if (document.getElementById('repFiltComm')) document.getElementById('repFiltComm').innerText = fmtInt(d.filtered.commission);

        if (document.getElementById('repSnapTodayJoin')) document.getElementById('repSnapTodayJoin').innerText = d.today.joinings;
        if (document.getElementById('repSnapMonthJoin')) document.getElementById('repSnapMonthJoin').innerText = d.month.joinings;
        if (document.getElementById('repSnapTodayDep')) document.getElementById('repSnapTodayDep').innerText = fmtInt(d.today.deposits);
        if (document.getElementById('repSnapMonthDep')) document.getElementById('repSnapMonthDep').innerText = fmtInt(d.month.deposits);
        if (document.getElementById('repSnapTodayRcg')) document.getElementById('repSnapTodayRcg').innerText = fmtInt(d.today.recharges);
        if (document.getElementById('repSnapMonthRcg')) document.getElementById('repSnapMonthRcg').innerText = fmtInt(d.month.recharges);
        if (document.getElementById('repSnapTodayComm')) document.getElementById('repSnapTodayComm').innerText = fmtInt(d.today.commission);
        if (document.getElementById('repSnapMonthComm')) document.getElementById('repSnapMonthComm').innerText = fmtInt(d.month.commission);

        const listWrap = document.getElementById('repMembersListContainer');
        if (listWrap) {
          if (!d.members || d.members.length === 0) {
            listWrap.innerHTML = '<div style="text-align:center;padding:20px 10px;color:#64748B;font-size:12px;">No downline members yet. Share your referral link to build your team.</div>';
          } else {
            listWrap.innerHTML = d.members.map(m => \`
              <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <div style="min-width:0;">
                    <div style="font-size:13px;font-weight:800;color:#0F172A;">\${m.name} <span style="font-size:10px;color:#64748B;">(\${m.id})</span></div>
                    <div style="font-size:10.5px;color:#64748B;margin-top:1px;">Level \${m.level} • \${m.status}</div>
                  </div>
                  <span style="font-size:10.5px;font-weight:800;color:#059669;background:#ECFDF5;padding:3px 8px;border-radius:999px;">Inv: \${fmtInt(m.totalInvestment)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;font-size:11px;color:#475569;margin-top:7px;padding-top:6px;border-top:1px dashed #CBD5E1;">
                  <span>Wallet: <strong>\${fmtInt(m.walletBalance)}</strong></span>
                  <span>Dep: <strong style="color:#059669;">\${fmtInt(m.periodDeposit)}</strong></span>
                  <span>Rcg: <strong style="color:#2563EB;">\${fmtInt(m.periodRecharge)}</strong></span>
                </div>
              </div>\`).join('');
          }
        }
      } catch (err) {
        console.error('Failed to load referral report:', err);
      }
    }
    window.loadReferralReport = loadReferralReport;

    function closeReferEarnView() {`,
  'Add referral report JS controller'
);

// ============================================================================
// 3. LUCKY DRAW PRIZE RANGE: Show ₹10,000 – ₹5,00,000 (Win ₹10,000 – ₹5 Lakh)
// ============================================================================
app = mustReplace(
  app,
  `<div class="ld-promo-title" style="font-family: var(--font-heading); font-size: 15.5px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Win ₹25,000 Mega Jackpot</div>`,
  `<div class="ld-promo-title" style="font-family: var(--font-heading); font-size: 15.5px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Win ₹10,000 – ₹5,00,000</div>`,
  'Home Lucky Draw banner title prize range'
);

app = mustReplace(
  app,
  `<div style="font-size: 11px; color: rgba(255,255,255,0.9);">Win ₹25,000 Every Sunday at 8:00 PM</div>`,
  `<div style="font-size: 11px; color: rgba(255,255,255,0.9);">Win ₹10,000 – ₹5 Lakh Every Sunday at 8:00 PM</div>`,
  'Lucky Draw header subtitle prize range'
);

app = mustReplace(
  app,
  `<div style="font-family: var(--font-heading); font-size: 36px; font-weight: 900; color: #FF5722; line-height: 1.1;" id="giftboxFrontAmount">₹25,000</div>`,
  `<div style="font-family: var(--font-heading); font-size: 28px; font-weight: 900; color: #FF5722; line-height: 1.15;" id="giftboxFrontAmount">₹10,000 – ₹5,00,000</div>`,
  'Lucky Draw Entry Card prize range'
);

app = mustReplace(
  app,
  `      // Update configured Prize Amount displays
      const prizeStr = '₹' + currentLdPrizeAmount.toLocaleString('en-IN');
      const boxAmount = document.getElementById('giftboxFrontAmount');
      if (boxAmount) boxAmount.innerText = prizeStr;
      const heroPrize = document.getElementById('credHeroPrizeAmountDisplay');
      if (heroPrize) heroPrize.innerText = prizeStr;

      // Update Promo Banner on Invest page
      const bannerTitle = document.querySelector('.ld-promo-title');
      if (bannerTitle) bannerTitle.innerText = 'Win ' + prizeStr + ' Mega Jackpot';`,
  `      // Update configured Prize Range displays (₹10,000 – ₹5,00,000)
      const prizeStr = '₹10,000 – ₹5,00,000';
      const boxAmount = document.getElementById('giftboxFrontAmount');
      if (boxAmount) boxAmount.innerText = prizeStr;
      const heroPrize = document.getElementById('credHeroPrizeAmountDisplay');
      if (heroPrize) heroPrize.innerText = prizeStr;

      // Update Promo Banner on Home page
      const bannerTitle = document.querySelector('.ld-promo-title');
      if (bannerTitle) bannerTitle.innerText = 'Win ' + prizeStr;`,
  'Keep Lucky Draw prize range ₹10,000 – ₹5,00,000 in renderLuckyDrawUI'
);

fs.writeFileSync(srvPath, srv, 'utf8');
fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V82 REFERRAL REPORT & LUCKY DRAW PRIZE RANGE APPLIED OK. Scripts validated:', scripts.length);
