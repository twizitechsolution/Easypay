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

// 1. SERVER.JS: Add hasApprovedDep + activeTeam/inactiveTeam counts
srv = mustReplace(
  srv,
  `        const isAct = m.status === 'ACTIVE' || m.isActivated === true || Number(m.walletBalance || 0) > 0 || totalInv > 0;`,
  `        const hasApprovedDep = allDeps.some(d => matchM(d));
        const isAct = m.status === 'ACTIVE' || m.isActivated === true || hasApprovedDep || Number(m.walletBalance || 0) > 0 || totalInv > 0;`,
  'server active check includes approved deposit'
);

srv = mustReplace(
  srv,
  `        agent: {
          id: myId,
          name: (me && me.name) || 'Agent',
          walletBalance: Number((me && me.walletBalance) || 0),
          personalInvestment: myInvestmentsTotal,
          totalTeam: downline.length,
          totalCommission: totalCommissionAll
        },`,
  `        agent: {
          id: myId,
          name: (me && me.name) || 'Agent',
          walletBalance: Number((me && me.walletBalance) || 0),
          personalInvestment: myInvestmentsTotal,
          totalTeam: downline.length,
          activeTeam: memberDetails.filter(m => m.status === 'ACTIVE').length,
          inactiveTeam: memberDetails.filter(m => m.status !== 'ACTIVE').length,
          totalCommission: totalCommissionAll
        },`,
  'server agent activeTeam and inactiveTeam counts'
);

// 2. APP.HTML: Add ACTIVE MEMBERS card in Agent Summary & All/Active/Inactive filter in Downline Member Breakdown
app = mustReplace(
  app,
  `              <div style="background: #F8FAFC; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">TOTAL TEAM</div>
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; margin-top: 2px;" id="repAgentTeam">0 Members</div>
              </div>
              <div style="background: #ECFDF5; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #047857;">TOTAL COMMISSION</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 2px;" id="repAgentComm">₹0.00</div>
              </div>`,
  `              <div style="background: #F8FAFC; border-radius: 12px; padding: 10px;">
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">TOTAL JOINED</div>
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; margin-top: 2px;" id="repAgentTeam">0 Members</div>
              </div>
              <div style="background: #ECFDF5; border-radius: 12px; padding: 10px; border: 1px solid #A7F3D0;">
                <div style="font-size: 10px; font-weight: 700; color: #047857;">ACTIVE MEMBERS (PAID)</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 2px;" id="repAgentActiveTeam">0 Active</div>
              </div>
              <div style="grid-column: span 2; background: #FFF8F5; border-radius: 12px; padding: 10px; display: flex; justify-content: space-between; align-items: center;">
                <div style="font-size: 10.5px; font-weight: 800; color: #64748B;">TOTAL COMMISSION EARNED</div>
                <div style="font-size: 16px; font-weight: 900; color: #059669;" id="repAgentComm">₹0.00</div>
              </div>`,
  'Add ACTIVE MEMBERS (PAID) card in Agent Summary'
);

app = mustReplace(
  app,
  `          <!-- Team Member Activity List -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 14px;">
            <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Downline Member Breakdown</div>
            <div id="repMembersListContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>
          </div>`,
  `          <!-- Team Member Activity List with Active/Inactive Filter -->
          <div style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; flex-wrap: wrap;">
              <div style="font-size: 12.5px; font-weight: 800; color: #0F172A;">Downline Members</div>
              <div style="display: flex; gap: 5px;">
                <button type="button" onclick="setRepMemberStatusFilter('ALL', this)" class="rep-status-pill active" style="padding: 4px 9px; border-radius: 999px; border: 1px solid #0F172A; background: #0F172A; color: #FFFFFF; font-size: 10px; font-weight: 800; cursor: pointer;">All (<span id="repCntAll">0</span>)</button>
                <button type="button" onclick="setRepMemberStatusFilter('ACTIVE', this)" class="rep-status-pill" style="padding: 4px 9px; border-radius: 999px; border: 1px solid #A7F3D0; background: #ECFDF5; color: #047857; font-size: 10px; font-weight: 800; cursor: pointer;">Active (<span id="repCntActive">0</span>)</button>
                <button type="button" onclick="setRepMemberStatusFilter('INACTIVE', this)" class="rep-status-pill" style="padding: 4px 9px; border-radius: 999px; border: 1px solid #E2E8F0; background: #F8FAFC; color: #64748B; font-size: 10px; font-weight: 800; cursor: pointer;">Inactive (<span id="repCntInactive">0</span>)</button>
              </div>
            </div>
            <div id="repMembersListContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>
          </div>`,
  'Add All/Active/Inactive filter pills on Downline Members'
);

app = mustReplace(
  app,
  `        if (document.getElementById('repAgentTeam')) document.getElementById('repAgentTeam').innerText = d.agent.totalTeam + ' Members';
        if (document.getElementById('repAgentComm')) document.getElementById('repAgentComm').innerText = fmt(d.agent.totalCommission);`,
  `        if (document.getElementById('repAgentTeam')) document.getElementById('repAgentTeam').innerText = d.agent.totalTeam + ' Members';
        if (document.getElementById('repAgentActiveTeam')) document.getElementById('repAgentActiveTeam').innerText = (d.agent.activeTeam || 0) + ' Active';
        if (document.getElementById('repAgentComm')) document.getElementById('repAgentComm').innerText = fmt(d.agent.totalCommission);
        if (document.getElementById('repCntAll')) document.getElementById('repCntAll').innerText = d.agent.totalTeam || 0;
        if (document.getElementById('repCntActive')) document.getElementById('repCntActive').innerText = d.agent.activeTeam || 0;
        if (document.getElementById('repCntInactive')) document.getElementById('repCntInactive').innerText = d.agent.inactiveTeam || 0;
        window.__repAllMembers = d.members || [];`,
  'Populate activeTeam & filter counts'
);

app = mustReplace(
  app,
  `        const listWrap = document.getElementById('repMembersListContainer');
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
        }`,
  `        renderRepMembersFilteredList();`,
  'Call renderRepMembersFilteredList'
);

app = mustReplace(
  app,
  `    window.loadReferralReport = loadReferralReport;`,
  `    window.loadReferralReport = loadReferralReport;
    let currentRepMemberFilter = 'ALL';

    function setRepMemberStatusFilter(mode, btn) {
      currentRepMemberFilter = mode || 'ALL';
      document.querySelectorAll('.rep-status-pill').forEach(b => {
        b.style.background = '#F8FAFC';
        b.style.color = '#64748B';
        b.style.borderColor = '#E2E8F0';
      });
      if (btn) {
        btn.style.background = mode === 'ACTIVE' ? '#059669' : (mode === 'INACTIVE' ? '#475569' : '#0F172A');
        btn.style.color = '#FFFFFF';
        btn.style.borderColor = btn.style.background;
      }
      renderRepMembersFilteredList();
    }
    window.setRepMemberStatusFilter = setRepMemberStatusFilter;

    function renderRepMembersFilteredList() {
      const listWrap = document.getElementById('repMembersListContainer');
      if (!listWrap) return;
      const fmtInt = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
      const all = window.__repAllMembers || [];
      const list = currentRepMemberFilter === 'ALL' ? all : all.filter(m => m.status === currentRepMemberFilter);
      if (list.length === 0) {
        listWrap.innerHTML = '<div style="text-align:center;padding:20px 10px;color:#64748B;font-size:12px;">No ' + (currentRepMemberFilter === 'ALL' ? '' : currentRepMemberFilter.toLowerCase() + ' ') + 'downline members found.</div>';
        return;
      }
      listWrap.innerHTML = list.map(m => \`
        <div style="background:#F8FAFC;border:1px solid \${m.status === 'ACTIVE' ? '#A7F3D0' : '#E2E8F0'};border-radius:12px;padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:800;color:#0F172A;">\${m.name} <span style="font-size:10px;color:#64748B;">(\${m.id})</span></div>
              <div style="font-size:10.5px;color:#64748B;margin-top:1px;">Level \${m.level} • <strong style="color:\${m.status === 'ACTIVE' ? '#059669' : '#94A3B8'};">\${m.status === 'ACTIVE' ? 'ACTIVE (PAID)' : 'INACTIVE'}</strong></div>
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
    window.renderRepMembersFilteredList = renderRepMembersFilteredList;`,
  'Add setRepMemberStatusFilter and renderRepMembersFilteredList'
);

fs.writeFileSync(srvPath, srv, 'utf8');
fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V83 ACTIVE MEMBERS REPORT OPTION APPLIED OK. Scripts validated:', scripts.length);
