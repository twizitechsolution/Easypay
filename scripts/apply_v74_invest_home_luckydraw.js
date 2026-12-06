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
// 1. MOVE WEEKLY LUCKY DRAW BANNER TO HOME PAGE (Between Recharges & Gift Cards)
// ============================================================================
app = mustReplace(
  app,
  `        <!-- 4. GIFT CARDS & DEALS (SCREENSHOT 1 EXACT REPLICA) -->`,
  `        <!-- 3B. WEEKLY LUCKY DRAW PROMO BANNER (Between Recharges & Gift Cards) -->
        <div onclick="openLuckyDrawDedicatedPage()" style="margin: 0 0 14px; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); border-radius: 18px; padding: 14px 15px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; box-shadow: 0 6px 18px rgba(255,87,34,0.22);">
          <div style="min-width: 0; flex: 1;">
            <div style="display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.22); border-radius: 999px; padding: 3px 9px; font-size: 9px; font-weight: 800; margin-bottom: 6px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;">
              <span style="width: 6px; height: 6px; border-radius: 50%; background: #B9F6CA; flex-shrink: 0;"></span>
              <span>WEEKLY LUCKY DRAW • SUNDAY 8:00 PM</span>
            </div>
            <div class="ld-promo-title" style="font-family: var(--font-heading); font-size: 15.5px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Win ₹25,000 Mega Jackpot</div>
            <div class="ld-promo-sub" style="font-size: 11px; color: rgba(255,255,255,0.92); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Direct wallet prize • Enter from ₹50</div>
          </div>
          <button type="button" onclick="event.stopPropagation(); openLuckyDrawDedicatedPage();" style="background: #FFFFFF; color: #FF5722; border: none; border-radius: 12px; padding: 9px 13px; font-size: 12px; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 5px; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.12); white-space: nowrap;">
            <span>Enter</span> <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>

        <!-- 4. GIFT CARDS & DEALS (SCREENSHOT 1 EXACT REPLICA) -->`,
  'Insert Weekly Lucky Draw banner on Home between Recharges and Gift Cards'
);

// ============================================================================
// 2. INVEST PAGE (#viewBonds):
//    - Attractive header title ("Smart Wealth Hub")
//    - Single-line subtitle ("Daily Payout up to 12% p.a.") - no DICGC Insured
//    - Portfolio button: icon left, text right, single line
//    - Attractive Growth Graph Card with SVG compounding curve + "Start Growing Wealth ->" CTA
//    - Remove "Invest with EasyPay" 3-plan section & Lucky Draw banner from Invest page
// ============================================================================
app = mustReplace(
  app,
  `        <!-- Unified EasyPay Orange Hero Header -->
        <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 24px; color: #FFFFFF; border-radius: 0 0 22px 22px; margin-bottom: 14px; box-shadow: 0 4px 14px rgba(255,87,34,0.18);">
          <div style="display: flex; align-items: center; justify-content: space-between;">
            <div>
              <div style="font-family: var(--font-heading); font-size: 19px; font-weight: 800; color: #FFFFFF;">EasyPay Wealth & FDs</div>
              <div style="font-size: 11.5px; color: rgba(255,255,255,0.9);">DICGC Insured • Daily Payouts • Up to 12% p.m.</div>
            </div>
            <button onclick="openPassbookFromProfile()" style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.35); border-radius: 999px; padding: 6px 12px; color: #FFFFFF; font-size: 11.5px; font-weight: 800; cursor: pointer;">
              <i class="fa-solid fa-chart-pie"></i> Portfolio
            </button>
          </div>
        </div>`,
  `        <!-- Unified EasyPay Orange Hero Header -->
        <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 22px; color: #FFFFFF; border-radius: 0 0 22px 22px; margin-bottom: 14px; box-shadow: 0 4px 14px rgba(255,87,34,0.18);">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
            <div style="min-width: 0; flex: 1;">
              <div style="font-family: var(--font-heading); font-size: 19px; font-weight: 900; color: #FFFFFF; letter-spacing: -0.2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Smart Wealth Hub</div>
              <div style="font-size: 11.5px; color: rgba(255,255,255,0.94); font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 2px;">Daily Payout up to 12% p.a.</div>
            </div>
            <button onclick="openPassbookFromProfile()" style="background: rgba(255,255,255,0.22); border: 1px solid rgba(255,255,255,0.38); border-radius: 999px; padding: 7px 13px; color: #FFFFFF; font-size: 12px; font-weight: 800; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; flex-shrink: 0;">
              <i class="fa-solid fa-chart-pie"></i>
              <span>Portfolio</span>
            </button>
          </div>
        </div>`,
  'Invest page header redesign'
);

app = mustReplace(
  app,
  `        <!-- 1. Professional Banking Wealth Spotlight Card -->
        <div style="margin: 0 16px 14px; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 20px; padding: 16px; box-shadow: 0 6px 20px rgba(15, 23, 42, 0.05);">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;">
            <div style="min-width: 0;">
              <span style="display: inline-flex; align-items: center; gap: 5px; background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; font-size: 10px; font-weight: 800; padding: 3px 9px; border-radius: 999px; letter-spacing: 0.3px;">
                <i class="fa-solid fa-arrow-trend-up"></i> HIGH-YIELD OFFER • DICGC INSURED
              </span>
              <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; color: #0F172A; margin-top: 8px; line-height: 1.25;">EasyPay Premier Fixed Deposit</div>
              <div style="font-size: 12px; color: #64748B; margin-top: 3px;">Guaranteed fixed returns with automated daily wallet payouts</div>
            </div>
            <div style="text-align: right; flex-shrink: 0; background: #FFF8F5; border: 1px solid #FFE0B2; border-radius: 14px; padding: 8px 12px;">
              <div style="font-size: 9.5px; font-weight: 800; color: #EA580C; letter-spacing: 0.4px;">RETURNS</div>
              <div style="font-size: 19px; font-weight: 900; color: #FF5722; white-space: nowrap; line-height: 1.15;">8.60%<span style="font-size: 11px; font-weight: 700; color: #059669;">/mo</span></div>
            </div>
          </div>

          <!-- Key Banking Metrics Strip -->
          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 9px 8px; text-align: center;">
            <div>
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">MIN. INVEST</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-top: 1px;">₹500</div>
            </div>
            <div style="border-left: 1px solid #E2E8F0; border-right: 1px solid #E2E8F0;">
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">PAYOUT CYCLE</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #059669; margin-top: 1px;">Daily 12 AM</div>
            </div>
            <div>
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">SAFETY</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-top: 1px;">₹5L Insured</div>
            </div>
          </div>

          <button type="button" onclick="triggerRadarConnecting('EasyPay Invest FD', '8.60%', 'suryoday_fd')" style="margin-top: 12px; width: 100%; background: linear-gradient(135deg, #FF5722, #FF7043); color: #FFFFFF; border: none; border-radius: 12px; padding: 11px 16px; font-size: 13.5px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(255,87,34,0.24);">
            <span>Lock-in FD Rate Now</span> <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>

        <!-- 2. "Invest with EasyPay" Banking Product Suite with Benefits -->
        <div style="padding: 4px 16px 8px; display: flex; align-items: center; justify-content: space-between;">
          <div style="font-family: var(--font-heading); font-size: 16px; font-weight: 900; color: #0F172A;">Invest with EasyPay</div>
          <span style="font-size: 11px; font-weight: 700; color: #FF5722;">3 Regulated Plans</span>
        </div>

        <div style="padding: 0 16px; display: flex; flex-direction: column; gap: 12px;">
          <!-- Product 1: Fixed Deposit (FD) -->
          <div onclick="triggerRadarConnecting('Suryoday SF Bank FD', '8.60%', 'suryoday_fd')" style="background: #FFFFFF; border: 1.5px solid #FFE0B2; border-radius: 16px; padding: 14px; cursor: pointer; box-shadow: 0 2px 10px rgba(15,23,42,0.03);">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                <div style="width: 42px; height: 42px; border-radius: 12px; background: #FFF8F5; border: 1px solid #FFE8DC; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                  <svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-fd-vault"/></svg>
                </div>
                <div style="min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span style="font-size: 14.5px; font-weight: 800; color: #0F172A;">Fixed Deposit (FD)</span>
                    <span style="background: #FFF3E0; color: #FF5722; font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px;">DICGC ₹5L</span>
                  </div>
                  <div style="font-size: 11.5px; color: #64748B; margin-top: 2px;">RBI-insured partner bank deposits</div>
                </div>
              </div>
              <div style="text-align: right; flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; white-space: nowrap;">8.60%<span style="font-size: 11px; color: #059669;">/mo</span></div>
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">Fixed Yield</div>
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #E2E8F0; font-size: 11px; color: #334155; font-weight: 600;">
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Daily midnight credit</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Zero lock-in penalty</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Instant withdrawal</span>
            </div>
          </div>

          <!-- Product 2: Recurring Deposit (RD) -->
          <div onclick="triggerRadarConnecting('RBI Regulated Recurring Deposit', '9.10%', 'rbi_rd')" style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 16px; padding: 14px; cursor: pointer; box-shadow: 0 2px 10px rgba(15,23,42,0.03);">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                <div style="width: 42px; height: 42px; border-radius: 12px; background: #ECFDF5; border: 1px solid #D1FAE5; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                  <svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-rd-calendar"/></svg>
                </div>
                <div style="min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span style="font-size: 14.5px; font-weight: 800; color: #0F172A;">Recurring Deposit (RD)</span>
                    <span style="background: #ECFDF5; color: #059669; font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px;">RBI-REGULATED</span>
                  </div>
                  <div style="font-size: 11.5px; color: #64748B; margin-top: 2px;">Systematic monthly wealth builder</div>
                </div>
              </div>
              <div style="text-align: right; flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 900; color: #059669; white-space: nowrap;">9.10%<span style="font-size: 11px; color: #059669;">/mo</span></div>
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">Compounded</div>
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #E2E8F0; font-size: 11px; color: #334155; font-weight: 600;">
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Start from ₹500/mo</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Guaranteed returns</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Auto-compound daily</span>
            </div>
          </div>

          <!-- Product 3: Senior Secured Bonds -->
          <div onclick="triggerRadarConnecting('Senior Secured Corporate Bonds', '12.00%', 'senior_secured_bonds')" style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 16px; padding: 14px; cursor: pointer; box-shadow: 0 2px 10px rgba(15,23,42,0.03);">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
              <div style="display: flex; align-items: center; gap: 11px; min-width: 0;">
                <div style="width: 42px; height: 42px; border-radius: 12px; background: #FFF8F5; border: 1px solid #FFE8DC; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">
                  <svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-bond-cert"/></svg>
                </div>
                <div style="min-width: 0;">
                  <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                    <span style="font-size: 14.5px; font-weight: 800; color: #0F172A;">Senior Secured Bonds</span>
                    <span style="background: #EFF6FF; color: #2563EB; font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 6px;">SEBI-REG</span>
                  </div>
                  <div style="font-size: 11.5px; color: #64748B; margin-top: 2px;">AAA / AA+ rated corporate debt</div>
                </div>
              </div>
              <div style="text-align: right; flex-shrink: 0;">
                <div style="font-size: 16px; font-weight: 900; color: #FF5722; white-space: nowrap;">12.00%<span style="font-size: 11px; color: #059669;">/mo</span></div>
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">Max Yield</div>
              </div>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed #E2E8F0; font-size: 11px; color: #334155; font-weight: 600;">
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Asset-backed security</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>Priority coupon payout</span>
              <span><i class="fa-solid fa-circle-check" style="color:#059669; margin-right:4px;"></i>SEBI compliant</span>
            </div>
          </div>
        </div>

        <!-- 3. WEEKLY LUCKY DRAW PROMO BANNER (Single-Line Badge & Clean Sizing) -->
        <div onclick="openLuckyDrawDedicatedPage()" style="margin: 14px 16px; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); border-radius: 18px; padding: 14px 15px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; box-shadow: 0 6px 18px rgba(255,87,34,0.22);">
          <div style="min-width: 0; flex: 1;">
            <div style="display: inline-flex; align-items: center; gap: 5px; background: rgba(255,255,255,0.22); border-radius: 999px; padding: 3px 9px; font-size: 9px; font-weight: 800; margin-bottom: 6px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;">
              <span style="width: 6px; height: 6px; border-radius: 50%; background: #B9F6CA; flex-shrink: 0;"></span>
              <span>WEEKLY LUCKY DRAW • SUNDAY 8:00 PM</span>
            </div>
            <div class="ld-promo-title" style="font-family: var(--font-heading); font-size: 15.5px; font-weight: 900; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Win ₹25,000 Mega Jackpot</div>
            <div class="ld-promo-sub" style="font-size: 11px; color: rgba(255,255,255,0.92); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Direct wallet prize • Enter from ₹50</div>
          </div>
          <button type="button" onclick="event.stopPropagation(); openLuckyDrawDedicatedPage();" style="background: #FFFFFF; color: #FF5722; border: none; border-radius: 12px; padding: 9px 13px; font-size: 12px; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 5px; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.12); white-space: nowrap;">
            <span>Enter</span> <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>`,
  `        <!-- 1. Interactive Wealth Growth Chart & Yield Card -->
        <div style="margin: 0 16px 14px; background: #FFFFFF; border: 1.5px solid #FFE0B2; border-radius: 22px; padding: 16px; box-shadow: 0 8px 24px rgba(255, 87, 34, 0.08);">
          <div style="display: flex; align-items: flex-start; justify-content: space-between; gap: 10px;">
            <div style="min-width: 0;">
              <span style="display: inline-flex; align-items: center; gap: 5px; background: #ECFDF5; color: #047857; border: 1px solid #A7F3D0; font-size: 9.5px; font-weight: 800; padding: 3px 9px; border-radius: 999px; letter-spacing: 0.3px;">
                <i class="fa-solid fa-arrow-trend-up"></i> LIVE COMPOUNDING GROWTH
              </span>
              <div style="font-family: var(--font-heading); font-size: 17.5px; font-weight: 900; color: #0F172A; margin-top: 8px; line-height: 1.25;">Watch Your Wealth Grow Daily</div>
              <div style="font-size: 11.5px; color: #64748B; margin-top: 2px;">Automated midnight payouts credited to your wallet</div>
            </div>
            <div style="text-align: right; flex-shrink: 0; background: linear-gradient(135deg, #FFF7ED, #FFEDD5); border: 1px solid #FDBA74; border-radius: 14px; padding: 8px 11px;">
              <div style="font-size: 9px; font-weight: 800; color: #C2410C; letter-spacing: 0.4px;">MAX YIELD</div>
              <div style="font-size: 18px; font-weight: 900; color: #FF5722; white-space: nowrap; line-height: 1.15;">12.0%<span style="font-size: 10.5px; font-weight: 800; color: #059669;">/mo</span></div>
            </div>
          </div>

          <!-- Wealth Growth Area Chart (SVG) -->
          <div style="margin-top: 12px; background: linear-gradient(180deg, #F8FAFC 0%, #FFFFFF 100%); border: 1px solid #E2E8F0; border-radius: 16px; padding: 12px 12px 8px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <div>
                <div style="font-size: 10px; font-weight: 700; color: #64748B;">PROJECTED 12-MONTH VALUE (₹1L)</div>
                <div style="font-size: 17px; font-weight: 900; color: #0F172A;">₹2,44,000 <span style="font-size: 11px; font-weight: 800; color: #059669; background: #ECFDF5; padding: 2px 6px; border-radius: 6px;">+144% Growth</span></div>
              </div>
              <span style="font-size: 10px; font-weight: 800; color: #059669;"><i class="fa-solid fa-circle-dot"></i> Daily Credit</span>
            </div>
            <svg viewBox="0 0 300 84" style="width: 100%; height: 78px; display: block; overflow: visible;">
              <defs>
                <linearGradient id="epWealthAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#10B981" stop-opacity="0.32"/>
                  <stop offset="100%" stop-color="#10B981" stop-opacity="0.02"/>
                </linearGradient>
                <linearGradient id="epWealthLineGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="#FF5722"/>
                  <stop offset="100%" stop-color="#10B981"/>
                </linearGradient>
              </defs>
              <line x1="0" y1="22" x2="300" y2="22" stroke="#E2E8F0" stroke-dasharray="3 3" stroke-width="1"/>
              <line x1="0" y1="50" x2="300" y2="50" stroke="#E2E8F0" stroke-dasharray="3 3" stroke-width="1"/>
              <path d="M 4 74 C 55 70, 95 62, 145 48 C 195 34, 245 20, 292 8 L 292 80 L 4 80 Z" fill="url(#epWealthAreaGrad)"/>
              <path d="M 4 74 C 55 70, 95 62, 145 48 C 195 34, 245 20, 292 8" fill="none" stroke="url(#epWealthLineGrad)" stroke-width="3.2" stroke-linecap="round"/>
              <circle cx="4" cy="74" r="3.5" fill="#FF5722"/>
              <circle cx="145" cy="48" r="3.5" fill="#F59E0B"/>
              <circle cx="292" cy="8" r="5" fill="#10B981" stroke="#FFFFFF" stroke-width="2"/>
            </svg>
            <div style="display: flex; justify-content: space-between; font-size: 9.5px; font-weight: 700; color: #94A3B8; margin-top: 2px;">
              <span>Day 1</span><span>Month 3</span><span>Month 6</span><span>Month 9</span><span style="color: #059669; font-weight: 800;">Month 12</span>
            </div>
          </div>

          <!-- Key Banking Metrics Strip -->
          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 9px 8px; text-align: center;">
            <div>
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">MIN. START</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-top: 1px;">₹500</div>
            </div>
            <div style="border-left: 1px solid #E2E8F0; border-right: 1px solid #E2E8F0;">
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">PAYOUT</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #059669; margin-top: 1px;">Daily 12 AM</div>
            </div>
            <div>
              <div style="font-size: 9.5px; color: #64748B; font-weight: 700;">LIQUIDITY</div>
              <div style="font-size: 12.5px; font-weight: 800; color: #0F172A; margin-top: 1px;">Instant</div>
            </div>
          </div>

          <button type="button" onclick="triggerRadarConnecting('EasyPay Smart Wealth Plan', '12.00%', 'suryoday_fd')" style="margin-top: 12px; width: 100%; background: linear-gradient(135deg, #FF5722, #FF7043); color: #FFFFFF; border: none; border-radius: 12px; padding: 12px 16px; font-size: 13.5px; font-weight: 900; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 5px 14px rgba(255,87,34,0.28);">
            <span>Start Growing Wealth</span> <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>`,
  'Invest page growth graph card and remove 3-plan + lucky draw sections'
);

// ============================================================================
// 3. LUCKY DRAW PAGE (#viewLuckyDrawDedicated):
//    - Wrap Entry Card with id="ldEntryCard"
//    - Fix Mystery Box lid-pop overlap (more top spacing) + add #epMysteryMiniTimer
//    - Implement 2-minute pre-draw swap + midnight 12 AM reset in updateTimerDisplay & renderLuckyDrawUI
// ============================================================================
app = mustReplace(
  app,
  `      <!-- Main Jackpot & Live Countdown Card -->
      <div style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 20px; padding: 18px; margin-bottom: 14px; text-align: center; box-shadow: 0 3px 12px rgba(15,23,42,0.04);">`,
  `      <!-- Main Jackpot & Live Countdown Entry Card (Hides 2 mins before draw until 12 AM) -->
      <div id="ldEntryCard" style="background: #FFFFFF; border: 1.5px solid #E2E8F0; border-radius: 20px; padding: 18px; margin-bottom: 14px; text-align: center; box-shadow: 0 3px 12px rgba(15,23,42,0.04);">`,
  'Add id=ldEntryCard'
);

app = mustReplace(
  app,
  `        .ep-mystery-box-wrap { position: relative; width: 112px; height: 112px; margin: 12px auto 10px; cursor: pointer; animation: epBoxFloat 2.8s ease-in-out infinite; user-select: none; }`,
  `        .ep-mystery-box-wrap { position: relative; width: 112px; height: 112px; margin: 34px auto 10px; cursor: pointer; animation: epBoxFloat 2.8s ease-in-out infinite; user-select: none; }`,
  'Add top margin on Mystery Box so opened lid never overlaps subline'
);

app = mustReplace(
  app,
  `      <div id="giftboxSceneStage" class="ep-mystery-stage">
        <div id="epMysteryConfettiLayer" style="position:absolute; inset:0; pointer-events:none; overflow:hidden; z-index:10;"></div>
        <div style="display: inline-flex; align-items: center; gap: 6px; background: rgba(251,191,36,0.18); border: 1px solid rgba(251,191,36,0.45); color: #FDE047; font-size: 10px; font-weight: 800; padding: 4px 11px; border-radius: 999px; letter-spacing: 0.5px;">
          <i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX
        </div>
        <div id="epMysteryHeadline" style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; margin-top: 8px; color: #FFFFFF;">Tap Mystery Box to Reveal Winner!</div>
        <div id="epMysterySubline" style="font-size: 11.5px; color: rgba(255,255,255,0.78); margin-top: 2px;">Winner is announced in real-time by Admin after Sunday 8:00 PM draw</div>`,
  `      <div id="giftboxSceneStage" class="ep-mystery-stage" style="display: none;">
        <div id="epMysteryConfettiLayer" style="position:absolute; inset:0; pointer-events:none; overflow:hidden; z-index:10;"></div>
        <div style="display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;">
          <span style="display: inline-flex; align-items: center; gap: 6px; background: rgba(251,191,36,0.18); border: 1px solid rgba(251,191,36,0.45); color: #FDE047; font-size: 10px; font-weight: 800; padding: 4px 11px; border-radius: 999px; letter-spacing: 0.5px;">
            <i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX
          </span>
          <span id="epMysteryMiniTimer" style="display: none; align-items: center; gap: 5px; background: rgba(239,68,68,0.25); border: 1px solid rgba(248,113,113,0.6); color: #FECACA; font-size: 10px; font-weight: 900; padding: 4px 10px; border-radius: 999px; letter-spacing: 0.4px;">
            <i class="fa-solid fa-clock"></i> <span>02:00</span>
          </span>
        </div>
        <div id="epMysteryHeadline" style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; margin-top: 10px; color: #FFFFFF;">Mystery Box Unlocking Soon!</div>
        <div id="epMysterySubline" style="font-size: 11.5px; color: rgba(255,255,255,0.8); margin-top: 3px;">Entries closed • Winner reveal stays live until 12:00 AM</div>`,
  'Mystery Box default hidden until 2-min pre-draw window + mini timer'
);

app = mustReplace(
  app,
  `      // Box Visual State: COUNTDOWN vs OPENED
      const stage = document.getElementById('giftboxSceneStage');
      const tapBtn = document.getElementById('epMysteryTapBtn');
      const mHead = document.getElementById('epMysteryHeadline');
      if (stage) {
        if (ld.boxState === 'OPENED' && ld.latestWinner) {
          if (mHead) mHead.innerText = 'Draw Complete! Tap Box to Reveal Winner';
          if (tapBtn && !stage.classList.contains('box-opened')) {
            tapBtn.style.display = 'inline-block';
            tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Tap to Open &amp; Reveal Winner';
          }
        } else {
          stage.classList.remove('box-opened');
          if (mHead) mHead.innerText = 'Mystery Reward Box Sealed';
          if (tapBtn) {
            tapBtn.style.display = 'inline-block';
            tapBtn.innerHTML = '<i class="fa-solid fa-lock"></i> Unlocks on Live Draw';
          }
        }
      }`,
  `      // Box Visual State synced with 2-min pre-draw & midnight 12 AM lifecycle
      window.__ldBoxState = ld.boxState || 'COUNTDOWN';
      window.__ldHasWinner = Boolean(ld.latestWinner);
      if (typeof updateTimerDisplay === 'function') updateTimerDisplay();`,
  'Sync renderLuckyDrawUI with updateTimerDisplay lifecycle'
);

app = mustReplace(
  app,
  `    function updateTimerDisplay() {
      const now = new Date();
      const target = currentLdNextDrawTime || getNextSunday8PM();
      const diff = target - now;

      const stage = document.getElementById('giftboxSceneStage');
      const headline = document.getElementById('giftboxCountdownHeadline');
      const humanEl = document.getElementById('giftboxHumanReadable');

      if (diff <= 0) {
        // Timer ran out! Open the gift box automatically
        if (stage) stage.classList.add('box-opened');
        if (headline) headline.innerText = '🎉 DRAW CONCLUDED';
        if (humanEl) humanEl.innerText = 'Timer reached! Winner announced inside the gift box.';
        
        ['cdDays', 'cdHours', 'cdMins', 'cdSecs'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.innerText = '00';
        });
        return;
      }`,
  `    function updateTimerDisplay() {
      const now = new Date();
      const target = currentLdNextDrawTime || getNextSunday8PM();
      const diff = target - now;

      const entryCard = document.getElementById('ldEntryCard');
      const stage = document.getElementById('giftboxSceneStage');
      const miniTimer = document.getElementById('epMysteryMiniTimer');
      const tapBtn = document.getElementById('epMysteryTapBtn');
      const mHead = document.getElementById('epMysteryHeadline');
      const headline = document.getElementById('giftboxCountdownHeadline');
      const humanEl = document.getElementById('giftboxHumanReadable');

      // Midnight 12:00 AM end-of-draw-day boundary
      const midnightEnd = new Date(target);
      midnightEnd.setHours(23, 59, 59, 999);

      const isOpenedByAdmin = window.__ldBoxState === 'OPENED' && window.__ldHasWinner;
      const isPreDraw2Min = diff > 0 && diff <= 120000;
      const isRevealWindow = (diff <= 0 && now <= midnightEnd) || (isOpenedByAdmin && now <= midnightEnd);

      if (isPreDraw2Min) {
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
      if (miniTimer) miniTimer.style.display = 'none';

      if (diff <= 0) {
        // Past midnight -> compute next week's Sunday 8:00 PM automatically
        currentLdNextDrawTime = getNextSunday8PM();
        return;
      }`,
  'updateTimerDisplay 2-min pre-draw & midnight 12 AM lifecycle'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V74 INVEST + HOME + LUCKY DRAW LIFECYCLE APPLIED OK. Scripts validated:', scripts.length);
