const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'public', 'app.html');
const indexPath = path.join(root, 'public', 'index.html');

let app = fs.readFileSync(appPath, 'utf8');

function mustReplace(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error('Target not found for: ' + label);
  }
  return src.replace(target, replacement);
}

// ============================================================================
// 1. RADAR CONNECTING ANIMATION & RENAME PLAN
// ============================================================================
app = mustReplace(
  app,
  `    function triggerRadarConnecting(title, rate, planId) {
      const loader = document.getElementById('fcBizLoaderModal');
      const loaderTitle = document.getElementById('fcBizLoaderTitle');
      if (loaderTitle) loaderTitle.innerText = 'Connecting to ' + (title || 'Suryoday SF Bank') + '...';
      if (loader) loader.classList.add('active');

      setTimeout(() => {
        if (loader) loader.classList.remove('active');
        openBondBookingModal(title, rate, planId);
      }, 800);
    }`,
  `    function triggerRadarConnecting(title, rate, planId) {
      let overlay = document.getElementById('epRadarConnectingOverlay');
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'epRadarConnectingOverlay';
        overlay.style.cssText = 'position:fixed;inset:0;z-index:20050;background:rgba(15,23,42,0.78);backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:20px;';
        overlay.innerHTML = \`
          <style>
            @keyframes epRadarPing { 0% { transform: scale(0.7); opacity: 0.9; } 100% { transform: scale(2.1); opacity: 0; } }
            .ep-radar-ring { position:absolute; inset:0; border-radius:50%; border:2px solid #FF5722; animation: epRadarPing 1.4s cubic-bezier(0,0,0.2,1) infinite; }
          </style>
          <div style="background:#FFFFFF;border-radius:24px;padding:28px 24px;max-width:320px;width:100%;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.3);">
            <div style="position:relative;width:72px;height:72px;margin:0 auto 18px;display:flex;align-items:center;justify-content:center;">
              <div class="ep-radar-ring"></div>
              <div class="ep-radar-ring" style="animation-delay:0.55s;border-color:#10B981;"></div>
              <div style="width:54px;height:54px;border-radius:50%;background:linear-gradient(135deg,#FF5722,#FF7043);color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:22px;position:relative;z-index:2;box-shadow:0 6px 16px rgba(255,87,34,0.35);">
                <i class="fa-solid fa-building-columns"></i>
              </div>
            </div>
            <div id="epRadarTitle" style="font-family:var(--font-heading);font-size:16px;font-weight:900;color:#0F172A;">Connecting to Bank Server...</div>
            <div style="font-size:12px;color:#64748B;margin-top:6px;">Establishing 256-bit encrypted wealth rail &amp; fetching live yield</div>
            <div style="margin-top:14px;display:inline-flex;align-items:center;gap:6px;background:#ECFDF5;color:#047857;font-size:11px;font-weight:800;padding:4px 12px;border-radius:999px;">
              <i class="fa-solid fa-shield-halved"></i> RBI-Regulated Gateway
            </div>
          </div>\`;
        document.body.appendChild(overlay);
      }
      const rt = document.getElementById('epRadarTitle');
      if (rt) rt.innerText = 'Connecting to ' + (title || 'Bank Server') + '...';
      overlay.style.display = 'flex';

      setTimeout(() => {
        overlay.style.display = 'none';
        openBondBookingModal(title, rate, planId);
      }, 1350);
    }`,
  'Restore animated radar connecting overlay'
);

app = mustReplace(
  app,
  `triggerRadarConnecting('EasyPay Smart Wealth Plan', '12.00%', 'suryoday_fd')`,
  `triggerRadarConnecting('Premier Wealth Reserve', '12.00%', 'suryoday_fd')`,
  'Rename plan trigger to Premier Wealth Reserve'
);

// ============================================================================
// 2. BOND BOOKING PAGE (#bondBookingModal):
//    - DICGC icon left + text right on single line
//    - Remove ₹ symbol next to #bondAmountInput
//    - Single-line Live Return Breakdown + animated real-time Principal/Interest bar
// ============================================================================
app = mustReplace(
  app,
  `        <div style="display: flex; align-items: center; gap: 12px;">
          <button onclick="closeModal('bondBookingModal')" style="background: rgba(255,255,255,0.2); border: none; font-size: 16px; color: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%;">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div>
            <div style="font-family: var(--font-heading); font-size: 18px; font-weight: 800; color: #FFFFFF;" id="bookBondTitle">Suryoday SF Bank FD</div>
            <div style="font-size: 11px; color: rgba(255,255,255,0.92);" id="bookBondRateTag">8.60% Guaranteed Return per month</div>
          </div>
        </div>
        <span style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.35); padding: 4px 10px; border-radius: 999px; font-size: 10.5px; font-weight: 800;">
          <i class="fa-solid fa-shield-halved"></i> DICGC
        </span>`,
  `        <div style="display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1;">
          <button onclick="closeModal('bondBookingModal')" style="background: rgba(255,255,255,0.2); border: none; font-size: 16px; color: #FFFFFF; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0;">
            <i class="fa-solid fa-arrow-left"></i>
          </button>
          <div style="min-width: 0;">
            <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 800; color: #FFFFFF; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" id="bookBondTitle">Premier Wealth Reserve</div>
            <div style="font-size: 11px; color: rgba(255,255,255,0.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" id="bookBondRateTag">12.00% Guaranteed Return per month</div>
          </div>
        </div>
        <span style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.35); padding: 5px 11px; border-radius: 999px; font-size: 11px; font-weight: 800; display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; flex-shrink: 0;">
          <i class="fa-solid fa-shield-halved"></i>
          <span>DICGC</span>
        </span>`,
  'Bond booking header single-line DICGC pill'
);

app = mustReplace(
  app,
  `        <div style="display: flex; align-items: center; gap: 8px; border-bottom: 2px solid #FF5722; padding-bottom: 6px; margin-bottom: 14px;">
          <span style="font-size: 26px; font-weight: 900; color: #FF5722;">₹</span>
          <input type="number" id="bondAmountInput" value="1000" min="1000" step="500" oninput="calculateBondMaturity()" style="font-size: 28px; font-weight: 900; color: #0F172A; border: none; outline: none; width: 100%; background: transparent;">
        </div>`,
  `        <div style="display: flex; align-items: center; border-bottom: 2px solid #FF5722; padding-bottom: 6px; margin-bottom: 14px;">
          <input type="number" id="bondAmountInput" value="1000" min="1000" step="500" oninput="calculateBondMaturity()" style="font-size: 28px; font-weight: 900; color: #0F172A; border: none; outline: none; width: 100%; background: transparent;">
        </div>`,
  'Remove Rupee symbol next to Investment Amount input'
);

app = mustReplace(
  app,
  `      <!-- Real-Time Yield & Maturity Calculator -->
      <div style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 18px; padding: 16px; margin-bottom: 16px;">
        <div style="font-size: 12px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Live Return Breakdown</div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
          <span style="color: #64748B;">Principal Invested:</span>
          <strong id="calcPrincipalDisplay">₹1,000.00</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
          <span style="color: #64748B;">Monthly Return Rate:</span>
          <strong style="color: #FF5722;" id="calcMonthlyRateDisplay">8.60% / mo (₹86.00/mo)</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px; background: #ECFDF5; padding: 8px 10px; border-radius: 10px; border: 1px solid #A7F3D0;">
          <span style="color: #047857; font-weight: 700;"><i class="fa-solid fa-clock"></i> Daily 12:00 AM Interest:</span>
          <strong style="color: #059669;" id="calcDailyCreditDisplay">+₹2.87 / day</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 8px;">
          <span style="color: #64748B;">Total Tenure Interest:</span>
          <strong style="color: #059669;" id="calcInterestDisplay">+₹516.00</strong>
        </div>
        <div style="display: flex; justify-content: space-between; font-size: 16px; border-top: 1px dashed #CBD5E1; padding-top: 10px;">
          <span style="font-weight: 800;">Guaranteed Maturity Value:</span>
          <strong style="color: #0F172A; font-size: 18px;" id="calcMaturityDisplay">₹1,516.00</strong>
        </div>
      </div>`,
  `      <!-- Real-Time Yield & Maturity Calculator with Live Animated Growth Bar -->
      <div style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 18px; padding: 16px; margin-bottom: 16px; box-shadow: 0 4px 14px rgba(15,23,42,0.03);">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
          <div style="font-size: 13px; font-weight: 900; color: #0F172A; display: flex; align-items: center; gap: 6px;">
            <i class="fa-solid fa-chart-line" style="color: #FF5722;"></i>
            <span>Live Return Breakdown</span>
          </div>
          <span style="font-size: 10px; font-weight: 800; color: #059669; background: #ECFDF5; padding: 2px 8px; border-radius: 999px;">Real-Time</span>
        </div>

        <!-- Animated Real-Time Capital vs Return Bar -->
        <div style="background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px 12px; margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; font-size: 10.5px; font-weight: 700; color: #64748B; margin-bottom: 6px;">
            <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#0F172A;margin-right:4px;"></span>Principal</span>
            <span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#10B981;margin-right:4px;"></span>Est. Profit (<span id="calcYieldPctLabel">+72%</span>)</span>
          </div>
          <div style="height: 10px; border-radius: 999px; background: #E2E8F0; overflow: hidden; display: flex;">
            <div id="calcGrowthBarPrincipal" style="width: 58%; background: #0F172A; transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);"></div>
            <div id="calcGrowthBarInterest" style="width: 42%; background: linear-gradient(90deg, #FF5722, #10B981); transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);"></div>
          </div>
        </div>

        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; margin-bottom: 8px; gap: 8px;">
          <span style="color: #64748B; white-space: nowrap;">Principal Invested</span>
          <strong style="color: #0F172A; white-space: nowrap;" id="calcPrincipalDisplay">₹1,000.00</strong>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; margin-bottom: 8px; gap: 8px;">
          <span style="color: #64748B; white-space: nowrap;">Monthly Return</span>
          <strong style="color: #FF5722; white-space: nowrap;" id="calcMonthlyRateDisplay">8.60% • ₹86.00/mo</strong>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; margin-bottom: 8px; background: #ECFDF5; padding: 8px 10px; border-radius: 10px; border: 1px solid #A7F3D0; gap: 8px;">
          <span style="color: #047857; font-weight: 700; white-space: nowrap;"><i class="fa-solid fa-clock"></i> Daily 12:00 AM Credit</span>
          <strong style="color: #059669; white-space: nowrap;" id="calcDailyCreditDisplay">+₹2.87 / day</strong>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12.5px; margin-bottom: 10px; gap: 8px;">
          <span style="color: #64748B; white-space: nowrap;">Total Tenure Interest</span>
          <strong style="color: #059669; white-space: nowrap;" id="calcInterestDisplay">+₹516.00</strong>
        </div>
        <div style="display: flex; justify-content: space-between; align-items: center; font-size: 14px; border-top: 1px dashed #CBD5E1; padding-top: 10px; gap: 8px;">
          <span style="font-weight: 800; color: #0F172A; white-space: nowrap;">Guaranteed Maturity Value</span>
          <strong style="color: #0F172A; font-size: 16.5px; white-space: nowrap;" id="calcMaturityDisplay">₹1,516.00</strong>
        </div>
      </div>`,
  'Single-line Live Return Breakdown with animated growth bar'
);

app = mustReplace(
  app,
  `      if (document.getElementById('calcMonthlyRateDisplay')) {
        document.getElementById('calcMonthlyRateDisplay').innerText = rate.toFixed(2) + '% / mo (₹' + monthlyYield.toFixed(2) + '/mo)';
      }`,
  `      if (document.getElementById('calcMonthlyRateDisplay')) {
        document.getElementById('calcMonthlyRateDisplay').innerText = rate.toFixed(2) + '% • ₹' + monthlyYield.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '/mo';
      }
      const pRatio = maturity > 0 ? Math.max(15, Math.min(85, Math.round((principal / maturity) * 100))) : 50;
      const iRatio = 100 - pRatio;
      const pBar = document.getElementById('calcGrowthBarPrincipal');
      const iBar = document.getElementById('calcGrowthBarInterest');
      const pctLbl = document.getElementById('calcYieldPctLabel');
      if (pBar) pBar.style.width = pRatio + '%';
      if (iBar) iBar.style.width = iRatio + '%';
      if (pctLbl) pctLbl.innerText = '+' + Math.round((totalInterest / principal) * 100) + '%';`,
  'Animate Live Return Breakdown bar proportions'
);

// ============================================================================
// 3. HOME LUCKY DRAW BANNER: Side margins matching .fc-bills-card + blinking animation
// ============================================================================
app = mustReplace(
  app,
  `        <!-- 3B. WEEKLY LUCKY DRAW PROMO BANNER (Between Recharges & Gift Cards) -->
        <div onclick="openLuckyDrawDedicatedPage()" style="margin: 0 0 14px; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); border-radius: 18px; padding: 14px 15px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; box-shadow: 0 6px 18px rgba(255,87,34,0.22);">
          <div style="min-width: 0; flex: 1;">
            <div style="display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.22); border-radius: 999px; padding: 3px 9px; font-size: 9px; font-weight: 800; margin-bottom: 6px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;">
              <span style="width: 6px; height: 6px; border-radius: 50%; background: #B9F6CA; flex-shrink: 0;"></span>
              <span>WEEKLY LUCKY DRAW • SUNDAY 8:00 PM</span>
            </div>`,
  `        <!-- 3B. WEEKLY LUCKY DRAW PROMO BANNER (Matched .fc-bills-card Margins & Blinking Live Dot) -->
        <style>
          @keyframes epLdBlink { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.25; transform: scale(0.75); } }
          @keyframes epLdCardPulse { 0%, 100% { box-shadow: 0 6px 18px rgba(255,87,34,0.22); } 50% { box-shadow: 0 8px 24px rgba(255,87,34,0.38); } }
          .ep-ld-home-banner { margin: 0 16px 20px; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); border-radius: 20px; padding: 15px 16px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; animation: epLdCardPulse 2.4s ease-in-out infinite; }
          .ep-ld-blink-dot { width: 7px; height: 7px; border-radius: 50%; background: #B9F6CA; flex-shrink: 0; animation: epLdBlink 1.1s ease-in-out infinite; }
        </style>
        <div onclick="openLuckyDrawDedicatedPage()" class="ep-ld-home-banner">
          <div style="min-width: 0; flex: 1;">
            <div style="display: inline-flex; align-items: center; gap: 6px; background: rgba(255,255,255,0.22); border-radius: 999px; padding: 3px 9px; font-size: 9px; font-weight: 800; margin-bottom: 6px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;">
              <span class="ep-ld-blink-dot"></span>
              <span>WEEKLY LUCKY DRAW • SUNDAY 8:00 PM</span>
            </div>`,
  'Home Lucky Draw banner spacing and blinking animation'
);

// ============================================================================
// 4. INVEST PAGE BOTTOM MAP SPACING: Add clear gap above bottom nav
// ============================================================================
app = mustReplace(
  app,
  `        <div class="investment-worth-section">`,
  `        <div class="investment-worth-section" style="padding-bottom: 110px;">`,
  'Add bottom padding below India dotted map above footer nav'
);

// ============================================================================
// 5. LUCKY DRAW PAGE (#viewLuckyDrawDedicated):
//    - Remove "LIVE RESULT • TILL 12:00 AM" text & clutter
//    - 2-min shadowed Mystery Box -> active clickable after 2 mins -> fireworks + Web Audio sound
//    - Single-line Participants header & 32 Entered badge
//    - Stop fake live entries when entry is closed (show CLOSED pill + real tickets only)
// ============================================================================
app = mustReplace(
  app,
  `        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;">
          <span style="display: inline-flex; align-items: center; gap: 6px; background: rgba(251,191,36,0.18); border: 1px solid rgba(251,191,36,0.45); color: #FDE047; font-size: 10px; font-weight: 800; padding: 4px 11px; border-radius: 999px; letter-spacing: 0.5px;">
            <i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX
          </span>
          <span id="epMysteryMiniTimer" style="display: none; align-items: center; gap: 5px; background: rgba(239,68,68,0.25); border: 1px solid rgba(248,113,113,0.6); color: #FECACA; font-size: 10px; font-weight: 900; padding: 4px 10px; border-radius: 999px; letter-spacing: 0.4px;">
            <i class="fa-solid fa-clock"></i> <span>02:00</span>
          </span>
        </div>
        <div id="epMysteryHeadline" style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; margin-top: 10px; color: #FFFFFF;">Mystery Box Unlocking Soon!</div>
        <div id="epMysterySubline" style="font-size: 11.5px; color: rgba(255,255,255,0.8); margin-top: 3px;">Entries closed • Winner reveal stays live until 12:00 AM</div>`,
  `        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;">
          <span style="display: inline-flex; align-items: center; gap: 6px; background: rgba(251,191,36,0.18); border: 1px solid rgba(251,191,36,0.45); color: #FDE047; font-size: 10px; font-weight: 800; padding: 4px 11px; border-radius: 999px; letter-spacing: 0.5px;">
            <i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX
          </span>
          <span id="epMysteryMiniTimer" style="display: none; align-items: center; gap: 5px; background: rgba(239,68,68,0.25); border: 1px solid rgba(248,113,113,0.6); color: #FECACA; font-size: 10px; font-weight: 900; padding: 4px 10px; border-radius: 999px; letter-spacing: 0.4px;">
            <i class="fa-solid fa-clock"></i> <span>02:00</span>
          </span>
        </div>
        <div id="epMysteryHeadline" style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; margin-top: 10px; color: #FFFFFF;">Mystery Box Unlocking Soon!</div>
        <div id="epMysterySubline" style="font-size: 11.5px; color: rgba(255,255,255,0.8); margin-top: 3px;">Entries Closed</div>`,
  'Clean Mystery Box header without live till 12 AM text'
);

app = mustReplace(
  app,
  `      <!-- Live Participants Feed (TOP) -->
      <div id="sectionParticipantsLive" style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 16px; margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="font-size: 14px; font-weight: 800; color: #0F172A;">Participants Who Entered</span>
            <span style="display: inline-flex; align-items: center; gap: 4px; background: #FEF2F2; color: #DC2626; font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 999px; border: 1px solid #FECACA;"><span style="width: 6px; height: 6px; border-radius: 50%; background: #DC2626; display: inline-block;"></span> LIVE</span>
          </div>
          <span id="credLiveCount" style="background: #ECFDF5; color: #059669; font-size: 11px; font-weight: 800; padding: 3px 9px; border-radius: 999px;"><i class="fa-solid fa-users"></i> Live</span>
        </div>
        <div id="credParticipantsContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>
      </div>`,
  `      <!-- Live Participants Feed (Single-line Header, Stops Fake Entries When Closed) -->
      <div id="sectionParticipantsLive" style="background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 18px; padding: 14px; margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 10px;">
          <div style="display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;">
            <span style="font-size: 13px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Participants Who Entered</span>
            <span id="ldLiveStatusBadge" style="display: inline-flex; align-items: center; gap: 4px; background: #FEF2F2; color: #DC2626; font-size: 9px; font-weight: 800; padding: 2px 7px; border-radius: 999px; border: 1px solid #FECACA; white-space: nowrap; flex-shrink: 0;"><span style="width: 5px; height: 5px; border-radius: 50%; background: #DC2626; display: inline-block;"></span> LIVE</span>
          </div>
          <span id="credLiveCount" style="background: #ECFDF5; color: #059669; font-size: 10.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; white-space: nowrap; flex-shrink: 0; display: inline-flex; align-items: center; gap: 4px;"><i class="fa-solid fa-users"></i> Live</span>
        </div>
        <div id="credParticipantsContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>
      </div>`,
  'Single-line Participants header & closed badge support'
);

// Upgrade spawnMysteryConfetti + add Web Audio celebration sound + shadowed 2-min pre-draw
app = mustReplace(
  app,
  `    function spawnMysteryConfetti() {
      const layer = document.getElementById('epMysteryConfettiLayer');
      if (!layer) return;
      layer.innerHTML = '';
      const colors = ['#FDE047', '#FF5722', '#22C55E', '#38BDF8', '#F472B6', '#FFFFFF'];
      for (let i = 0; i < 36; i++) {
        const el = document.createElement('span');
        el.className = 'ep-confetti-piece';
        const angle = (Math.PI * 2 * i) / 36 + (Math.random() * 0.25);
        const dist = 70 + Math.random() * 110;
        el.style.setProperty('--tx', Math.round(Math.cos(angle) * dist) + 'px');
        el.style.setProperty('--ty', Math.round(Math.sin(angle) * dist - 20) + 'px');
        el.style.setProperty('--rot', Math.round(Math.random() * 540 - 270) + 'deg');
        el.style.background = colors[i % colors.length];
        el.style.animationDelay = (Math.random() * 0.12) + 's';
        layer.appendChild(el);
      }
    }

    function openMysteryBoxReveal() {
      const stage = document.getElementById('giftboxSceneStage');
      const boxWrap = document.getElementById('epMysteryBoxTrigger');
      const tapBtn = document.getElementById('epMysteryTapBtn');
      const ld = window.__latestLuckyDrawPayload && window.__latestLuckyDrawPayload.luckyDraw;
      if (!stage) return;

      if (ld && ld.boxState !== 'OPENED' && !ld.latestWinner) {
        if (boxWrap) {
          boxWrap.classList.add('shaking');
          setTimeout(() => boxWrap.classList.remove('shaking'), 600);
        }
        showToast('Mystery Box unlocks when Admin conducts the Sunday 8:00 PM Live Draw!');
        return;
      }

      if (stage.classList.contains('box-opened')) {
        spawnMysteryConfetti();
        return;
      }

      if (boxWrap) boxWrap.classList.add('shaking');
      if (tapBtn) tapBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Opening...';
      setTimeout(() => {
        if (boxWrap) boxWrap.classList.remove('shaking');
        stage.classList.add('box-opened');
        if (tapBtn) tapBtn.style.display = 'none';
        spawnMysteryConfetti();
      }, 550);
    }`,
  `    function playCelebrationSound() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 victory arpeggio
        notes.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.1);
          gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.1 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.1 + 0.38);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.1);
          osc.stop(ctx.currentTime + idx * 0.1 + 0.4);
        });
      } catch (e) {}
    }

    function spawnMysteryConfetti() {
      const layer = document.getElementById('epMysteryConfettiLayer');
      if (!layer) return;
      layer.innerHTML = '';
      const colors = ['#FDE047', '#FF5722', '#22C55E', '#38BDF8', '#F472B6', '#FFFFFF', '#FBBF24'];
      for (let i = 0; i < 48; i++) {
        const el = document.createElement('span');
        el.className = 'ep-confetti-piece';
        const isStar = i % 3 === 0;
        const angle = (Math.PI * 2 * i) / 48 + (Math.random() * 0.25);
        const dist = 65 + Math.random() * 135;
        el.style.setProperty('--tx', Math.round(Math.cos(angle) * dist) + 'px');
        el.style.setProperty('--ty', Math.round(Math.sin(angle) * dist - 24) + 'px');
        el.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
        if (isStar) {
          el.innerHTML = '★';
          el.style.background = 'transparent';
          el.style.color = colors[i % colors.length];
          el.style.fontSize = (11 + Math.floor(Math.random() * 7)) + 'px';
          el.style.width = 'auto';
          el.style.height = 'auto';
        } else {
          el.style.background = colors[i % colors.length];
          el.style.borderRadius = i % 2 === 0 ? '50%' : '2px';
        }
        el.style.animationDelay = (Math.random() * 0.16) + 's';
        layer.appendChild(el);
      }
    }

    function openMysteryBoxReveal() {
      const stage = document.getElementById('giftboxSceneStage');
      const boxWrap = document.getElementById('epMysteryBoxTrigger');
      const tapBtn = document.getElementById('epMysteryTapBtn');
      if (!stage) return;

      if (window.__ldPreDrawLocked) {
        if (boxWrap) {
          boxWrap.classList.add('shaking');
          setTimeout(() => boxWrap.classList.remove('shaking'), 500);
        }
        showToast('Mystery Box unlocks as soon as the 2-minute countdown finishes!');
        return;
      }

      if (stage.classList.contains('box-opened')) {
        spawnMysteryConfetti();
        playCelebrationSound();
        return;
      }

      if (boxWrap) boxWrap.classList.add('shaking');
      if (tapBtn) tapBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Opening...';
      setTimeout(() => {
        if (boxWrap) boxWrap.classList.remove('shaking');
        stage.classList.add('box-opened');
        if (tapBtn) tapBtn.style.display = 'none';
        spawnMysteryConfetti();
        playCelebrationSound();
      }, 550);
    }`,
  'Fireworks starburst + Web Audio celebration sound'
);

// Update updateTimerDisplay + stop fake entries when entry closed
app = mustReplace(
  app,
  `      if (isPreDraw2Min) {
        // 2 minutes before draw: Hide Entry Card, Show Mystery Box with mini countdown
        if (entryCard) entryCard.style.display = 'none';
        if (stage) {
          stage.style.display = 'block';
          stage.classList.remove('box-opened');
        }
        const m = Math.floor(diff / 60000);
        const s = Math.floor((diff % 60000) / 1000);
        const mmss = (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
        if (miniTimer) {
          miniTimer.style.display = 'inline-flex';
          miniTimer.innerHTML = '<i class="fa-solid fa-clock"></i> <span>DRAW IN ' + mmss + '</span>';
        }
        if (mHead) mHead.innerText = 'Entries Locked! Get Ready...';
        if (tapBtn) {
          tapBtn.style.display = 'inline-block';
          tapBtn.innerHTML = '<i class="fa-solid fa-hourglass-half"></i> Opens in ' + mmss;
        }
        return;
      }

      if (isRevealWindow) {
        // Draw time reached (or Admin opened box) & before 12:00 AM midnight
        if (entryCard) entryCard.style.display = 'none';
        if (stage) stage.style.display = 'block';
        if (miniTimer) {
          miniTimer.style.display = 'inline-flex';
          miniTimer.innerHTML = '<i class="fa-solid fa-sparkles"></i> <span>LIVE RESULT • TILL 12:00 AM</span>';
        }
        if (mHead) mHead.innerText = 'Draw Complete! Tap Box to Reveal Winner';
        if (stage && !stage.classList.contains('box-opened') && !window.__epAutoOpenedOnce) {
          window.__epAutoOpenedOnce = true;
          openMysteryBoxReveal();
        }
        return;
      }

      // Normal Entry Mode (> 2 mins before draw, or after 12:00 AM next day)
      window.__epAutoOpenedOnce = false;
      if (entryCard) entryCard.style.display = 'block';
      if (stage) {
        stage.style.display = 'none';
        stage.classList.remove('box-opened');
      }
      if (miniTimer) miniTimer.style.display = 'none';`,
  `      const boxWrap = document.getElementById('epMysteryBoxTrigger');
      const liveBadge = document.getElementById('ldLiveStatusBadge');

      if (isPreDraw2Min) {
        // 2 minutes before draw: Hide Entry Card, Show Shadowed/Faint Mystery Box with 2-min countdown at top
        window.__ldPreDrawLocked = true;
        window.__ldEntriesClosed = true;
        if (entryCard) entryCard.style.display = 'none';
        if (stage) {
          stage.style.display = 'block';
          stage.classList.remove('box-opened');
        }
        if (boxWrap) boxWrap.style.cssText = 'opacity: 0.45; filter: brightness(0.68) grayscale(0.3); cursor: not-allowed;';
        const m = Math.floor(diff / 60000);
        const s = Math.floor((diff % 60000) / 1000);
        const mmss = (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
        if (miniTimer) {
          miniTimer.style.display = 'inline-flex';
          miniTimer.innerHTML = '<i class="fa-solid fa-clock"></i> <span>' + mmss + '</span>';
        }
        if (mHead) mHead.innerText = 'Mystery Box Unlocking Soon';
        if (tapBtn) {
          tapBtn.style.display = 'inline-block';
          tapBtn.style.opacity = '0.6';
          tapBtn.innerHTML = '<i class="fa-solid fa-lock"></i> Unlocks in ' + mmss;
        }
        if (liveBadge) {
          liveBadge.style.background = '#F1F5F9';
          liveBadge.style.color = '#475569';
          liveBadge.style.borderColor = '#CBD5E1';
          liveBadge.innerHTML = 'CLOSED';
        }
        return;
      }

      if (isRevealWindow) {
        // 2-min timer expired -> Shadow disappears, Mystery Box is bright & clickable until 12:00 AM
        window.__ldPreDrawLocked = false;
        window.__ldEntriesClosed = true;
        if (entryCard) entryCard.style.display = 'none';
        if (stage) stage.style.display = 'block';
        if (boxWrap) boxWrap.style.cssText = 'opacity: 1; filter: none; cursor: pointer;';
        if (miniTimer) miniTimer.style.display = 'none';
        if (mHead) mHead.innerText = 'Draw Complete! Tap Box to Reveal Winner';
        if (tapBtn && !stage.classList.contains('box-opened')) {
          tapBtn.style.display = 'inline-block';
          tapBtn.style.opacity = '1';
          tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Tap to Open Mystery Box';
        }
        if (liveBadge) {
          liveBadge.style.background = '#F1F5F9';
          liveBadge.style.color = '#475569';
          liveBadge.style.borderColor = '#CBD5E1';
          liveBadge.innerHTML = 'CLOSED';
        }
        return;
      }

      // Normal Entry Mode (> 2 mins before draw, or after 12:00 AM next day)
      window.__ldPreDrawLocked = false;
      window.__ldEntriesClosed = false;
      window.__epAutoOpenedOnce = false;
      if (entryCard) entryCard.style.display = 'block';
      if (stage) {
        stage.style.display = 'none';
        stage.classList.remove('box-opened');
      }
      if (boxWrap) boxWrap.style.cssText = '';
      if (miniTimer) miniTimer.style.display = 'none';
      if (liveBadge) {
        liveBadge.style.background = '#FEF2F2';
        liveBadge.style.color = '#DC2626';
        liveBadge.style.borderColor = '#FECACA';
        liveBadge.innerHTML = '<span style="width:5px;height:5px;border-radius:50%;background:#DC2626;display:inline-block;"></span> LIVE';
      }`,
  '2-min shadowed box, clickable reveal, and CLOSED status badge'
);

// Stop fake entries in initLiveParticipantsFeed when entries are closed
app = mustReplace(
  app,
  `    function initLiveParticipantsFeed(realParts) {
      const base = (realParts || []).slice(0, 4).map(p => ({
        userName: p.userName || 'EasyPay User',
        ticketId: p.ticketId || ('TKT-SUN-' + Math.floor(10000 + Math.random() * 89999)),
        isNew: false
      }));
      while (base.length < 7) {
        const item = LIVE_PARTICIPANT_POOL[liveFeedPoolCursor % LIVE_PARTICIPANT_POOL.length];
        liveFeedPoolCursor++;
        base.push({ ...item, isNew: false });
      }
      liveFeedEntries = base.slice(0, 7);
      liveFeedTotalCounter = Math.max(realParts ? realParts.length : 0, 18);
      renderLiveParticipantsFeed();

      if (liveFeedInterval) clearInterval(liveFeedInterval);
      liveFeedInterval = setInterval(() => {
        const view = document.getElementById('viewLuckyDrawDedicated');
        if (!view || view.style.display === 'none') return;`,
  `    function initLiveParticipantsFeed(realParts) {
      const realList = (realParts || []).map(p => ({
        userName: p.userName || 'EasyPay User',
        ticketId: p.ticketId || ('TKT-SUN-' + Math.floor(10000 + Math.random() * 89999)),
        isNew: false
      }));

      if (window.__ldEntriesClosed) {
        // When entries are closed, NEVER show simulated/fake entries
        liveFeedEntries = realList;
        liveFeedTotalCounter = realList.length;
        renderLiveParticipantsFeed();
        if (liveFeedInterval) clearInterval(liveFeedInterval);
        return;
      }

      const base = realList.slice(0, 4);
      while (base.length < 7) {
        const item = LIVE_PARTICIPANT_POOL[liveFeedPoolCursor % LIVE_PARTICIPANT_POOL.length];
        liveFeedPoolCursor++;
        base.push({ ...item, isNew: false });
      }
      liveFeedEntries = base.slice(0, 7);
      liveFeedTotalCounter = Math.max(realList.length, 18);
      renderLiveParticipantsFeed();

      if (liveFeedInterval) clearInterval(liveFeedInterval);
      liveFeedInterval = setInterval(() => {
        const view = document.getElementById('viewLuckyDrawDedicated');
        if (!view || view.style.display === 'none' || window.__ldEntriesClosed) return;`,
  'Disable fake live entries when Lucky Draw entry is closed'
);

app = mustReplace(
  app,
  `      participantsContainer.innerHTML = liveFeedEntries.map(p => {`,
  `      if (window.__ldEntriesClosed && liveFeedEntries.length === 0) {
        participantsContainer.innerHTML = '<div style="text-align:center;padding:18px 12px;color:#64748B;font-size:12px;background:#F8FAFC;border-radius:12px;border:1px dashed #CBD5E1;">Entries are currently closed for this draw.</div>';
        return;
      }
      participantsContainer.innerHTML = liveFeedEntries.map(p => {`,
  'Empty state when entries closed with no real participants'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V75 POLISH APPLIED OK. Scripts validated:', scripts.length);
