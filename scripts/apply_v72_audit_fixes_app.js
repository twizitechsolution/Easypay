const fs = require('fs');
const vm = require('vm');

function validateScripts(html, label) {
  const regex = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let m, idx = 0;
  while ((m = regex.exec(html)) !== null) {
    idx++;
    const code = m[1].trim();
    if (!code) continue;
    new vm.Script(code, { filename: `${label}_script_${idx}.js` });
  }
  return idx;
}

// ==============================================================
// 1. UPDATE public/app.html & public/index.html
// ==============================================================
let appHtml = fs.readFileSync('public/app.html', 'utf8');

// 1A. Viewport-fit=cover for iOS/Android notch & edge-to-edge safe areas
appHtml = appHtml.replace(
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">'
);

// 1B. Add safe-area CSS + .ep-activate-fund-btn + .denom-chip nowrap
const chipCssOld = `    .denom-chip {`;
const chipCssNew = `    .ep-activate-fund-btn {
      background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%);
      color: #FFFFFF;
      border: none;
      border-radius: 10px;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      flex-shrink: 0;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(255, 87, 34, 0.28);
      transition: transform 0.15s, box-shadow 0.15s;
    }
    .ep-activate-fund-btn:hover {
      transform: translateY(-1px);
      box-shadow: 0 6px 16px rgba(255, 87, 34, 0.38);
    }
    .denom-chip {
      white-space: nowrap;
      flex-shrink: 0;`;
if (!appHtml.includes(chipCssOld)) throw new Error('denom-chip CSS not found');
appHtml = appHtml.replace(chipCssOld, chipCssNew);

// Safe-area bottom padding on .app-bottom-nav
const bottomNavOld = `padding: 8px 16px 12px !important;`;
const bottomNavNew = `padding: 8px 16px calc(12px + env(safe-area-inset-bottom)) !important;`;
if (appHtml.includes(bottomNavOld)) {
  appHtml = appHtml.replace(bottomNavOld, bottomNavNew);
}

// 1C. Issue A: Account Activation Notice spacing, card polish & Add Funds button CSS
const actOld = `        <div id="profileNotActiveAlert" style="display: none; background: #FFF3E0; border: 1.5px solid #FFE0B2; border-radius: 12px; margin: 12px 16px 0; padding: 12px 14px;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <div style="width: 28px; height: 28px; border-radius: 50%; background: #FF9800; color: white; display: flex; align-items: center; justify-content: center; font-size: 14px;">
              <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div style="flex: 1;">
              <div style="font-size: 13px; font-weight: 800; color: #E65100;">Your account is not active.</div>
              <div style="font-size: 11px; color: #BF360C; margin-top: 1px;">Complete your first deposit to activate full features & KYC.</div>
            </div>
            <button class="btn-topbar primary" style="padding: 5px 10px; font-size: 11px;" onclick="openAddFundsModal()">
              Add Funds
            </button>
          </div>
        </div>`;

const actNew = `        <div id="profileNotActiveAlert" style="display: none; background: linear-gradient(135deg, #FFF7ED 0%, #FFFBEB 100%); border: 1.5px solid #FDBA74; border-radius: 16px; margin: 14px 16px 16px; padding: 14px 16px; box-shadow: 0 4px 14px rgba(234, 88, 12, 0.08);">
          <div style="display: flex; align-items: center; gap: 12px;">
            <div style="width: 34px; height: 34px; border-radius: 50%; background: #FF5722; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-size: 15px; flex-shrink: 0; box-shadow: 0 4px 10px rgba(255, 87, 34, 0.25);">
              <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <div style="flex: 1; min-width: 0;">
              <div style="font-size: 13.5px; font-weight: 800; color: #9A3412; line-height: 1.25;">Your account is not active.</div>
              <div style="font-size: 11.5px; color: #C2410C; margin-top: 3px; line-height: 1.35;">Complete your first deposit to activate full features &amp; KYC.</div>
            </div>
            <button type="button" class="ep-activate-fund-btn" onclick="openAddFundsModal()">
              Add Funds
            </button>
          </div>
        </div>`;
if (!appHtml.includes(actOld)) throw new Error('profileNotActiveAlert not found');
appHtml = appHtml.replace(actOld, actNew);

// 1D. Issue B: Fix #viewRechargePay layout distortion, grid blowout & mobile safe areas
const rcgHtmlOld = `  <div class="view-panel" id="viewRechargePay" style="display: none; position: fixed; top: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; bottom: 0; z-index: 10010; background: #F8FAFC; overflow-y: auto; -webkit-overflow-scrolling: touch;">
    <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 22px; color: #FFFFFF; position: relative;">
      <div style="display: flex; align-items: center; justify-content: space-between;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <button onclick="closeRechargePayView()" style="background: rgba(255,255,255,0.2); border: none; font-size: 16px; color: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 800; color: #FFFFFF;" id="rcgPageTitle">Mobile Recharge</div>
            <div style="font-size: 11px; color: rgba(255,255,255,0.9);">Instant Operator Fetch • ₹0 Convenience Fee</div>
          </div>
        </div>
        <span style="background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.35); padding: 4px 10px; border-radius: 999px; font-size: 10.5px; font-weight: 800; white-space: nowrap;">
          Bharat Connect
        </span>
      </div>
    </div>

    <div style="padding: 0 14px 100px; margin-top: -12px; position: relative; z-index: 5;">
      <!-- Number / Consumer ID Input Card -->
      <div style="background: #FFFFFF; border: 1.5px solid #FFE0B2; border-radius: 18px; padding: 16px; margin-bottom: 12px; box-shadow: 0 4px 14px rgba(255,87,34,0.06);">
        <label id="rcgNumberLabel" style="font-size: 11px; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; display: block; margin-bottom: 8px;">Enter 10-Digit Mobile Number</label>
        <div style="display: flex; align-items: center; gap: 10px; background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 10px 12px;">
          <i class="fa-solid fa-mobile-screen-button" id="rcgInputIcon" style="color: #FF5722; font-size: 17px;"></i>
          <input type="text" id="rcgNumberInput" oninput="onRechargeNumberInput(this.value)" placeholder="Enter 10-digit mobile number" style="border: none; outline: none; background: transparent; width: 100%; font-size: 16px; font-weight: 800; color: #0F172A; letter-spacing: 0.5px;">
          <button type="button" onclick="const i=document.getElementById('rcgNumberInput'); if(i){i.value=''; onRechargeNumberInput('');}" style="background: #FFF3E0; color: #FF5722; border: none; border-radius: 8px; padding: 4px 8px; font-size: 11px; font-weight: 800; cursor: pointer;">Clear</button>
        </div>

        <!-- Professional Custom Operator & Circle Picker Triggers -->
        <div id="rcgSelectorsGrid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 12px;">
          <div>
            <label style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 5px; letter-spacing: 0.3px;">OPERATOR / BILLER</label>
            <select id="rcgOperatorSelect" onchange="onRechargeOperatorChanged()" style="display: none;"></select>
            <button type="button" id="rcgOperatorTrigger" onclick="openRcgPickerModal('operator')" style="width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; border-radius: 13px; border: 1.5px solid #E2E8F0; background: #F8FAFC; cursor: pointer; text-align: left; transition: all 0.15s; box-shadow: 0 2px 6px rgba(15,23,42,0.03);">
              <span style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                <span id="rcgOpTriggerBadge" style="width: 24px; height: 24px; border-radius: 50%; background: #0A2885; color: #FFFFFF; font-size: 10px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;">J</span>
                <span id="rcgOpTriggerText" style="font-size: 12.5px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Select Operator</span>
              </span>
              <i class="fa-solid fa-chevron-down" style="font-size: 11px; color: #64748B; flex-shrink: 0;"></i>
            </button>
          </div>
          <div id="rcgCircleWrap">
            <label style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 5px; letter-spacing: 0.3px;">STATE / CIRCLE</label>
            <select id="rcgCircleSelect" style="display: none;"></select>
            <button type="button" id="rcgCircleTrigger" onclick="openRcgPickerModal('circle')" style="width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 9px 11px; border-radius: 13px; border: 1.5px solid #E2E8F0; background: #F8FAFC; cursor: pointer; text-align: left; transition: all 0.15s; box-shadow: 0 2px 6px rgba(15,23,42,0.03);">
              <span style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                <span style="width: 24px; height: 24px; border-radius: 50%; background: #FFF3E0; color: #FF5722; font-size: 11px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;"><i class="fa-solid fa-location-dot"></i></span>
                <span id="rcgCircleTriggerText" style="font-size: 12.5px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Select State</span>
              </span>
              <i class="fa-solid fa-chevron-down" style="font-size: 11px; color: #64748B; flex-shrink: 0;"></i>
            </button>
          </div>
        </div>`;

const rcgHtmlNew = `  <div class="view-panel" id="viewRechargePay" style="display: none; position: fixed; top: 0; left: 0; right: 0; margin: 0 auto; width: 100%; max-width: 480px; bottom: 0; z-index: 10010; background: #F8FAFC; overflow-y: auto; overflow-x: hidden; box-sizing: border-box; -webkit-overflow-scrolling: touch;">
    <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: calc(14px + env(safe-area-inset-top)) 16px 22px; color: #FFFFFF; position: relative; box-sizing: border-box;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
          <button onclick="closeRechargePayView()" style="background: rgba(255,255,255,0.2); border: none; font-size: 16px; color: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div style="min-width: 0; flex: 1;">
            <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 800; color: #FFFFFF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" id="rcgPageTitle">Mobile Recharge</div>
            <div style="font-size: 11px; color: rgba(255,255,255,0.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Instant Operator Fetch • ₹0 Convenience Fee</div>
          </div>
        </div>
        <span style="background: rgba(255,255,255,0.2); border: 1px solid rgba(255,255,255,0.35); padding: 4px 10px; border-radius: 999px; font-size: 10.5px; font-weight: 800; white-space: nowrap; flex-shrink: 0;">
          Bharat Connect
        </span>
      </div>
    </div>

    <div style="padding: 0 14px calc(100px + env(safe-area-inset-bottom)); margin-top: -12px; position: relative; z-index: 5; box-sizing: border-box; width: 100%; max-width: 100%;">
      <!-- Number / Consumer ID Input Card -->
      <div style="background: #FFFFFF; border: 1.5px solid #FFE0B2; border-radius: 18px; padding: 15px; margin-bottom: 12px; box-shadow: 0 4px 14px rgba(255,87,34,0.06); box-sizing: border-box;">
        <label id="rcgNumberLabel" style="font-size: 11px; font-weight: 800; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; display: block; margin-bottom: 8px;">Enter 10-Digit Mobile Number</label>
        <div style="display: flex; align-items: center; gap: 10px; background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 12px; padding: 10px 12px; box-sizing: border-box;">
          <i class="fa-solid fa-mobile-screen-button" id="rcgInputIcon" style="color: #FF5722; font-size: 17px; flex-shrink: 0;"></i>
          <input type="text" id="rcgNumberInput" oninput="onRechargeNumberInput(this.value)" placeholder="Enter 10-digit mobile number" style="border: none; outline: none; background: transparent; min-width: 0; flex: 1; width: 100%; font-size: 16px; font-weight: 800; color: #0F172A; letter-spacing: 0.5px;">
          <button type="button" onclick="const i=document.getElementById('rcgNumberInput'); if(i){i.value=''; onRechargeNumberInput('');}" style="background: #FFF3E0; color: #FF5722; border: none; border-radius: 8px; padding: 5px 9px; font-size: 11px; font-weight: 800; cursor: pointer; flex-shrink: 0;">Clear</button>
        </div>

        <!-- Professional Custom Operator & Circle Picker Triggers (minmax(0,1fr) prevents grid blowout) -->
        <div id="rcgSelectorsGrid" style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; margin-top: 12px; width: 100%;">
          <div style="min-width: 0; overflow: hidden;">
            <label style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 5px; letter-spacing: 0.3px;">OPERATOR / BILLER</label>
            <select id="rcgOperatorSelect" onchange="onRechargeOperatorChanged()" style="display: none;"></select>
            <button type="button" id="rcgOperatorTrigger" onclick="openRcgPickerModal('operator')" style="width: 100%; max-width: 100%; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 9px 10px; border-radius: 13px; border: 1.5px solid #E2E8F0; background: #F8FAFC; cursor: pointer; text-align: left; transition: all 0.15s; box-sizing: border-box;">
              <span style="display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; overflow: hidden;">
                <span id="rcgOpTriggerBadge" style="width: 22px; height: 22px; border-radius: 50%; background: #0A2885; color: #FFFFFF; font-size: 9.5px; font-weight: 900; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;">J</span>
                <span id="rcgOpTriggerText" style="font-size: 12px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; min-width: 0;">Select Operator</span>
              </span>
              <i class="fa-solid fa-chevron-down" style="font-size: 10px; color: #64748B; flex-shrink: 0;"></i>
            </button>
          </div>
          <div id="rcgCircleWrap" style="min-width: 0; overflow: hidden;">
            <label style="font-size: 10px; font-weight: 800; color: #64748B; display: block; margin-bottom: 5px; letter-spacing: 0.3px;">STATE / CIRCLE</label>
            <select id="rcgCircleSelect" style="display: none;"></select>
            <button type="button" id="rcgCircleTrigger" onclick="openRcgPickerModal('circle')" style="width: 100%; max-width: 100%; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 9px 10px; border-radius: 13px; border: 1.5px solid #E2E8F0; background: #F8FAFC; cursor: pointer; text-align: left; transition: all 0.15s; box-sizing: border-box;">
              <span style="display: flex; align-items: center; gap: 7px; min-width: 0; flex: 1; overflow: hidden;">
                <span style="width: 22px; height: 22px; border-radius: 50%; background: #FFF3E0; color: #FF5722; font-size: 10.5px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;"><i class="fa-solid fa-location-dot"></i></span>
                <span id="rcgCircleTriggerText" style="font-size: 12px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block; min-width: 0;">Select State</span>
              </span>
              <i class="fa-solid fa-chevron-down" style="font-size: 10px; color: #64748B; flex-shrink: 0;"></i>
            </button>
          </div>
        </div>`;

if (!appHtml.includes(rcgHtmlOld)) throw new Error('rcgHtmlOld not found');
appHtml = appHtml.replace(rcgHtmlOld, rcgHtmlNew);

// Fix JS gridTemplateColumns to minmax(0, 1fr) minmax(0, 1fr) + plan card flex-wrap
appHtml = appHtml.replace(
  "if (selGrid) selGrid.style.gridTemplateColumns = isMobile ? '1fr 1fr' : '1fr';",
  "if (selGrid) selGrid.style.gridTemplateColumns = isMobile ? 'minmax(0, 1fr) minmax(0, 1fr)' : 'minmax(0, 1fr)';"
);
appHtml = appHtml.replace(
  `<input type="number" id="rcgAmountInput" value="299" oninput="updateRechargePayBtn()" style="border: none; outline: none; font-size: 24px; font-weight: 900; color: #0F172A; width: 100%; background: transparent;">`,
  `<input type="number" id="rcgAmountInput" value="299" oninput="updateRechargePayBtn()" style="border: none; outline: none; font-size: 24px; font-weight: 900; color: #0F172A; min-width: 0; flex: 1; width: 100%; background: transparent;">`
);
appHtml = appHtml.replace(
  `<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">`,
  `<div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 6px; margin-bottom: 6px;">`
);

const appCount = validateScripts(appHtml, 'app.html');
fs.writeFileSync('public/app.html', appHtml, 'utf8');
fs.writeFileSync('public/index.html', appHtml, 'utf8');
console.log(`OK: Updated public/app.html & public/index.html (validated ${appCount} scripts)`);

// ==============================================================
// 2. UPDATE public/admin.html (viewport-fit=cover, KPI clipping, table scroll & pagination bar placement)
// ==============================================================
let adminHtml = fs.readFileSync('public/admin.html', 'utf8');
adminHtml = adminHtml.replace(
  '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
  '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">'
);

// Fix pagination bar insertion to place AFTER .table-responsive / .table-wrap (so pagination never scrolls horizontally!)
const pagerInsertOld = `      const tableWrap = tbody.closest('.table-wrap') || tbody.parentElement;`;
const pagerInsertNew = `      const tableWrap = tbody.closest('.table-responsive') || tbody.closest('.table-wrap') || tbody.parentElement;`;
if (!adminHtml.includes(pagerInsertOld)) throw new Error('pagerInsertOld not found');
adminHtml = adminHtml.replace(pagerInsertOld, pagerInsertNew);

// Add responsive KPI, table-wrap, search-box-wrap, and modal-grid fixes
const adminCssAnchor = `    .action-btn:hover {`;
const adminCssFixes = `    .table-wrap, .table-responsive {
      width: 100%;
      max-width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
      border-radius: 12px;
      border: 1px solid var(--border-color);
    }
    .panel-card { min-width: 0; }
    .kpi-card { min-width: 0; }
    .kpi-top-row { gap: 8px; }
    .kpi-label { min-width: 0; }
    .kpi-icon-box { flex-shrink: 0; }
    .kpi-value { font-size: clamp(19px, 2vw, 25px) !important; overflow-wrap: anywhere; }
    @media (max-width: 900px) {
      .table-card, .panel-card, .card { overflow-x: visible !important; }
      .search-box-wrap { min-width: 0 !important; width: 100% !important; flex: 1 1 100%; }
      .card-head { flex-wrap: wrap; gap: 10px; }
    }
    .action-btn:hover {`;
if (!adminHtml.includes(adminCssAnchor)) throw new Error('adminCssAnchor not found');
adminHtml = adminHtml.replace(adminCssAnchor, adminCssFixes);

const adminCount = validateScripts(adminHtml, 'admin.html');
fs.writeFileSync('public/admin.html', adminHtml, 'utf8');
console.log(`OK: Updated public/admin.html (validated ${adminCount} scripts)`);

// ==============================================================
// 3. UPDATE website HTML files (viewport-fit=cover)
// ==============================================================
for (const wf of ['public/website.html', 'public/about.html', 'public/services.html', 'public/platform.html', 'public/contact.html']) {
  let wc = fs.readFileSync(wf, 'utf8');
  wc = wc.replace(
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">'
  );
  fs.writeFileSync(wf, wc, 'utf8');
}
console.log('OK: Added viewport-fit=cover across all website pages');
