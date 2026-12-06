const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const appPath = path.join(root, 'public', 'app.html');
const indexPath = path.join(root, 'public', 'index.html');
const adminPath = path.join(root, 'public', 'admin.html');
const serverPath = path.join(root, 'server', 'server.js');

let app = fs.readFileSync(appPath, 'utf8');
let adm = fs.readFileSync(adminPath, 'utf8');
let srv = fs.readFileSync(serverPath, 'utf8');

function mustReplace(src, target, replacement, label) {
  if (!src.includes(target)) {
    throw new Error('Target not found for: ' + label);
  }
  return src.replace(target, replacement);
}

// ============================================================================
// 1. PRODUCT PAGE (#viewProductDetails):
//    - Fix fixed-inside-transform overlapping bottom bar by converting to flex column
//    - Fix FontAwesome Free icons (fa-shield-halved, fa-circle-check)
//    - Add Flipkart/Amazon-style PIN Code Delivery Checker
//    - Render admin-managed returnPolicy, authenticityBadge, deliveryInfo, warranty
// ============================================================================
app = mustReplace(
  app,
  `      <div id="viewProductDetails" style="display: none; position: fixed; top: 0; left: 50%; transform: translateX(-50%); width: 100%; max-width: 480px; bottom: 0; z-index: 9999; background: #F8FAFC; overflow-y: auto; -webkit-overflow-scrolling: touch;">
        <!-- Unified EasyPay Orange Hero Header -->
        <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 18px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; position: relative; z-index: 100;">`,
  `      <div id="viewProductDetails" style="display: none; position: fixed; top: 0; left: 0; right: 0; margin: 0 auto; width: 100%; max-width: 480px; bottom: 0; z-index: 9999; background: #F8FAFC; flex-direction: column; overflow: hidden;">
        <!-- Unified EasyPay Orange Hero Header -->
        <div style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); padding: 14px 16px 16px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; position: relative; z-index: 100; flex-shrink: 0;">`,
  'viewProductDetails flex-column container'
);

app = mustReplace(
  app,
  `        <!-- Product Image Hero -->`,
  `        <div id="productDetailScrollBody" style="flex: 1; overflow-y: auto; -webkit-overflow-scrolling: touch; overflow-x: hidden;">
        <!-- Product Image Hero -->`,
  'productDetailScrollBody open'
);

app = mustReplace(
  app,
  `        <!-- Delivery & Trust Badges -->
        <div style="padding: 16px; border-bottom: 8px solid #F1F5F9;">
          <div style="font-size: 14px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Delivery Options</div>
          <div style="display: flex; align-items: center; gap: 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px 14px;">
            <i class="fa-solid fa-truck-fast" style="color: #FF5722; font-size: 18px;"></i>
            <div>
              <div style="font-size: 13px; font-weight: 700; color: #0F172A;">FREE Delivery by Tomorrow</div>
              <div style="font-size: 11px; color: #64748B;">Delivering to: <span id="deliveryPincodeSpan" style="font-weight: 700; color: #0F172A;">400001, Mumbai</span></div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 14px;">
            <div style="text-align: center; background: #FFF5F7; border: 1px solid #FFE4E6; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-rotate-left" style="color: #E11D48; font-size: 16px; margin-bottom: 4px;"></i>
              <div style="font-size: 10px; font-weight: 700; color: #0F172A;">7 Days Replacement</div>
            </div>
            <div style="text-align: center; background: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-shield-check" style="color: #16A34A; font-size: 16px; margin-bottom: 4px;"></i>
              <div style="font-size: 10px; font-weight: 700; color: #0F172A;">1 Year Warranty</div>
            </div>
            <div style="text-align: center; background: #EFF6FF; border: 1px solid #DBEAFE; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-badge-check" style="color: #2563EB; font-size: 16px; margin-bottom: 4px;"></i>
              <div style="font-size: 10px; font-weight: 700; color: #0F172A;">100% Genuine</div>
            </div>
          </div>
        </div>`,
  `        <!-- Delivery & Trust Badges + PIN Code Checker -->
        <div style="padding: 16px; border-bottom: 8px solid #F1F5F9; background: #FFFFFF;">
          <div style="font-size: 14px; font-weight: 800; color: #0F172A; margin-bottom: 10px;">Delivery &amp; Serviceability</div>

          <!-- Flipkart/Amazon-style PIN Code Checker -->
          <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 10px;">
            <div style="flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; background: #F8FAFC; border: 1.5px solid #E2E8F0; border-radius: 11px; padding: 8px 12px;">
              <i class="fa-solid fa-location-dot" style="color: #FF5722; font-size: 14px; flex-shrink: 0;"></i>
              <input type="text" id="pdPincodeInput" maxlength="6" inputmode="numeric" placeholder="Enter 6-digit PIN code" style="border: none; background: transparent; outline: none; font-size: 13px; font-weight: 700; color: #0F172A; width: 100%; min-width: 0;" onkeydown="if(event.key==='Enter'){event.preventDefault();checkProductDeliveryPincode();}">
            </div>
            <button type="button" onclick="checkProductDeliveryPincode()" style="background: #FF5722; color: #FFFFFF; border: none; border-radius: 11px; padding: 10px 16px; font-size: 12.5px; font-weight: 800; cursor: pointer; flex-shrink: 0;">Check</button>
          </div>

          <div style="display: flex; align-items: center; gap: 10px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 10px 14px;">
            <i class="fa-solid fa-truck-fast" style="color: #FF5722; font-size: 18px; flex-shrink: 0;"></i>
            <div style="min-width: 0;">
              <div id="pdDeliveryHeadline" style="font-size: 13px; font-weight: 700; color: #0F172A;">FREE Delivery by Tomorrow</div>
              <div id="pdDeliveryStatusMsg" style="font-size: 11px; color: #64748B; margin-top: 1px;">Delivering to: <span id="deliveryPincodeSpan" style="font-weight: 700; color: #0F172A;">400001, Mumbai</span> • COD Available</div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 14px;">
            <div style="text-align: center; background: #FFF5F7; border: 1px solid #FFE4E6; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-rotate-left" style="color: #E11D48; font-size: 17px; margin-bottom: 5px; display: block;"></i>
              <div id="pdBadgeReturn" style="font-size: 10.5px; font-weight: 700; color: #0F172A; line-height: 1.25;">7 Days Replacement</div>
            </div>
            <div style="text-align: center; background: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-shield-halved" style="color: #16A34A; font-size: 17px; margin-bottom: 5px; display: block;"></i>
              <div id="pdBadgeWarranty" style="font-size: 10.5px; font-weight: 700; color: #0F172A; line-height: 1.25;">1 Year Warranty</div>
            </div>
            <div style="text-align: center; background: #EFF6FF; border: 1px solid #DBEAFE; border-radius: 10px; padding: 10px 6px;">
              <i class="fa-solid fa-circle-check" style="color: #2563EB; font-size: 17px; margin-bottom: 5px; display: block;"></i>
              <div id="pdBadgeGenuine" style="font-size: 10.5px; font-weight: 700; color: #0F172A; line-height: 1.25;">100% Genuine</div>
            </div>
          </div>
        </div>`,
  'product delivery pincode checker & free FA6 icons'
);

app = mustReplace(
  app,
  `        <!-- Customer Reviews -->
        <div style="padding: 16px; padding-bottom: 90px;">
          <div style="font-size: 14px; font-weight: 800; color: #0F172A; margin-bottom: 12px;">Customer Ratings & Reviews</div>
          <div id="productDetailReviewsList" style="display: flex; flex-direction: column; gap: 12px;">
            <!-- Injected by JS -->
          </div>
        </div>

        <!-- Bottom Sticky Action Bar -->
        <div style="position: fixed; bottom: 0; left: 0; right: 0; background: #FFFFFF; border-top: 1px solid #E2E8F0; padding: 12px 16px; display: flex; gap: 10px; z-index: 1000; box-shadow: 0 -4px 12px rgba(0,0,0,0.06);">
          <button onclick="addToCartFromDetail()" style="flex: 1; background: #FFF1EE; color: #FF5722; border: 1.5px solid #FF5722; font-weight: 800; font-size: 14px; border-radius: 24px; padding: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
            <i class="fa-solid fa-cart-shopping"></i> Add to Cart
          </button>
          <button onclick="buyNowFromDetail()" style="flex: 1; background: #FF5722; color: #FFFFFF; border: none; font-weight: 800; font-size: 14px; border-radius: 24px; padding: 12px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(255, 87, 34, 0.3);">
            <i class="fa-solid fa-bolt"></i> Buy Now
          </button>
        </div>`,
  `        <!-- Customer Reviews -->
        <div style="padding: 16px 16px 24px; background: #FFFFFF;">
          <div style="font-size: 14px; font-weight: 800; color: #0F172A; margin-bottom: 12px;">Customer Ratings & Reviews</div>
          <div id="productDetailReviewsList" style="display: flex; flex-direction: column; gap: 12px;">
            <!-- Injected by JS -->
          </div>
        </div>
        </div><!-- end #productDetailScrollBody -->

        <!-- Non-Overlapping Flex Footer Action Bar -->
        <div style="flex-shrink: 0; background: #FFFFFF; border-top: 1px solid #E2E8F0; padding: 10px 14px calc(10px + env(safe-area-inset-bottom, 0px)); display: flex; gap: 10px; z-index: 100; box-shadow: 0 -4px 12px rgba(0,0,0,0.06);">
          <button onclick="addToCartFromDetail()" style="flex: 1; min-width: 0; background: #FFF1EE; color: #FF5722; border: 1.5px solid #FF5722; font-weight: 800; font-size: 14px; border-radius: 24px; padding: 12px 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px;">
            <i class="fa-solid fa-cart-shopping"></i> Add to Cart
          </button>
          <button onclick="buyNowFromDetail()" style="flex: 1; min-width: 0; background: #FF5722; color: #FFFFFF; border: none; font-weight: 800; font-size: 14px; border-radius: 24px; padding: 12px 10px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 12px rgba(255, 87, 34, 0.3);">
            <i class="fa-solid fa-bolt"></i> Buy Now
          </button>
        </div>`,
  'productDetail bottom action bar non-overlapping flex footer'
);

// Update openProductDetails JS to display: flex, populate admin-managed fields, and add checkProductDeliveryPincode()
app = mustReplace(
  app,
  `      const view = document.getElementById('viewProductDetails');
      if (view) {
        view.style.display = 'block';
        view.scrollTop = 0;
      }`,
  `      const view = document.getElementById('viewProductDetails');
      if (view) {
        view.style.display = 'flex';
        const sb = document.getElementById('productDetailScrollBody');
        if (sb) sb.scrollTop = 0;
      }`,
  'openProductDetails flex display'
);

app = mustReplace(
  app,
  `      if (brandEl) brandEl.innerText = p.brand || (p.title ? p.title.split(' ')[0] : 'EasyPay Mall');
      if (titleEl) titleEl.innerText = p.title;`,
  `      if (brandEl) brandEl.innerText = p.brand || (p.title ? p.title.split(' ')[0] : 'EasyPay Mall');
      if (titleEl) titleEl.innerText = p.title;
      const retEl = document.getElementById('pdBadgeReturn');
      if (retEl) retEl.innerText = p.returnPolicy || '7 Days Replacement';
      const warEl = document.getElementById('pdBadgeWarranty');
      if (warEl) warEl.innerText = p.warrantyBadge || (p.warranty && p.warranty.length <= 22 ? p.warranty : '1 Year Warranty');
      const genEl = document.getElementById('pdBadgeGenuine');
      if (genEl) genEl.innerText = p.authenticityBadge || '100% Genuine';
      const delHead = document.getElementById('pdDeliveryHeadline');
      if (delHead) delHead.innerText = p.deliveryInfo || 'FREE Delivery by Tomorrow';`,
  'populate admin-managed product badges and delivery'
);

app = mustReplace(
  app,
  `    function openNotificationsModal() {`,
  `    function checkProductDeliveryPincode() {
      const inp = document.getElementById('pdPincodeInput');
      const pin = (inp ? inp.value : '').replace(/\\D/g, '');
      const head = document.getElementById('pdDeliveryHeadline');
      const msg = document.getElementById('pdDeliveryStatusMsg');
      if (pin.length !== 6) {
        if (msg) msg.innerHTML = '<span style="color:#DC2626; font-weight:700;">Please enter a valid 6-digit Indian PIN code.</span>';
        showToast('Enter a valid 6-digit PIN code');
        return;
      }
      const p2 = pin.slice(0, 2);
      const metroMap = {
        '40': { city: 'Mumbai', days: 1 },
        '11': { city: 'New Delhi', days: 1 },
        '56': { city: 'Bengaluru', days: 1 },
        '50': { city: 'Hyderabad', days: 2 },
        '60': { city: 'Chennai', days: 2 },
        '70': { city: 'Kolkata', days: 2 },
        '41': { city: 'Pune', days: 2 },
        '38': { city: 'Ahmedabad', days: 2 },
        '30': { city: 'Jaipur', days: 3 },
        '22': { city: 'Lucknow', days: 3 },
        '75': { city: 'Bhubaneswar', days: 3 },
        '16': { city: 'Chandigarh', days: 2 }
      };
      const info = metroMap[p2] || { city: 'India Post Zone ' + pin[0], days: 4 };
      const eta = new Date(Date.now() + info.days * 86400000);
      const etaStr = info.days === 1 ? 'Tomorrow' : eta.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
      if (head) head.innerHTML = '<span style="color:#059669;">FREE Delivery by ' + etaStr + '</span>';
      if (msg) msg.innerHTML = 'Delivering to: <span id="deliveryPincodeSpan" style="font-weight:700;color:#0F172A;">' + pin + ', ' + info.city + '</span> • COD Available';
      showToast('Delivery available for PIN ' + pin + ' (' + info.city + ')');
    }
    window.checkProductDeliveryPincode = checkProductDeliveryPincode;

    function openNotificationsModal() {`,
  'checkProductDeliveryPincode helper'
);

// Also make sure checkProductDeliveryPincode is not shadowed by old checkout trust badges
app = mustReplace(
  app,
  `          <i class="fa-solid fa-shield-check" style="color: #16A34A; font-size: 15px; margin-bottom: 4px;"></i>`,
  `          <i class="fa-solid fa-circle-check" style="color: #16A34A; font-size: 15px; margin-bottom: 4px;"></i>`,
  'fix checkout trust badge FA6 free icon'
);

// ============================================================================
// 2. NOTIFICATIONS: Remove dummy / duplicate / internal-error items; show real updates only
// ============================================================================
app = mustReplace(
  app,
  `    function renderNotificationsPage() {
      const wrap = document.getElementById('notificationsFeedContainer');
      if (!wrap) return;
      const items = [];
      const ann = appData.announcement;
      if (ann && ann.enabled && ann.title) {
        items.push({
          title: 'Admin Announcement: ' + ann.title,
          body: 'Tap to explore the latest EasyPay featured update & rewards.',
          time: 'Featured',
          icon: 'fa-bullhorn',
          bg: '#FFF3E0',
          color: '#FF5722'
        });
      }
      const txns = (appData.transactions || []).slice(0, 10);
      txns.forEach(t => {
        const isCred = t.type === 'CREDIT' || t.type === 'UPI_CREDIT' || t.type === 'WALLET_ADD';
        items.push({
          title: (isCred ? 'Payment Received: +₹' : 'Payment Sent: -₹') + Math.abs(t.amount || 0).toLocaleString('en-IN'),
          body: (typeof formatShortTxnTitle === 'function' ? formatShortTxnTitle(t) : (t.title || 'Wallet Transaction')) + ' • ' + (t.utr || t.id || 'Success'),
          time: (typeof formatShortTxnDate === 'function' ? formatShortTxnDate(t.date || t.timestamp) : (t.date || 'Recent')),
          icon: isCred ? 'fa-arrow-down' : 'fa-arrow-up',
          bg: isCred ? '#ECFDF5' : '#FFF1EE',
          color: isCred ? '#059669' : '#FF5722'
        });
      });`,
  `    function renderNotificationsPage() {
      const wrap = document.getElementById('notificationsFeedContainer');
      if (!wrap) return;
      const items = [];
      const seenKeys = new Set();
      const curUser = appData.user || {};
      const curId = curUser.id || '';
      const curMob = String(curUser.mobile || '').replace(/\\D/g, '');

      const ann = appData.announcement;
      if (ann && ann.enabled && ann.title && !/dummy|test/i.test(ann.title)) {
        items.push({
          title: ann.title,
          body: ann.subtitle || 'Official EasyPay update & announcement.',
          time: 'Update',
          icon: 'fa-bullhorn',
          bg: '#FFF3E0',
          color: '#FF5722'
        });
      }

      // Real server-sent notifications for this user (if any)
      (appData.notifications || []).forEach(n => {
        if (!n || (n.userId && curId && n.userId !== curId && n.userId !== 'ALL')) return;
        const k = 'N|' + (n.id || n.title || '');
        if (seenKeys.has(k)) return;
        seenKeys.add(k);
        items.push({
          title: n.title || 'EasyPay Alert',
          body: n.body || n.message || '',
          time: (typeof formatShortTxnDate === 'function' ? formatShortTxnDate(n.timestamp || n.date) : 'Recent'),
          icon: n.icon || 'fa-bell',
          bg: '#EFF6FF',
          color: '#2563EB'
        });
      });

      // Real user transactions only (filtered to active user, deduplicated, no internal API error spam)
      const creditTypes = ['CREDIT', 'UPI_CREDIT', 'WALLET_ADD', 'INVESTMENT_INTEREST', 'REFUND', 'LUCKY_DRAW_WIN', 'REWARD'];
      const userTxns = (appData.transactions || []).filter(t => {
        if (!t) return false;
        const tMob = String(t.userMobile || '').replace(/\\D/g, '');
        if (curId && t.userId && t.userId !== curId && (!curMob || tMob !== curMob)) return false;
        const rawTitle = String(t.title || '') + ' ' + String(t.utr || '');
        if (/Authentication fail|Token does not match/i.test(rawTitle)) return false;
        if (t.status === 'FAILED' && !t.refunded) return false;
        return true;
      });

      userTxns.forEach(t => {
        if (items.length >= 20) return;
        const dedupKey = (t.utr || t.id || '') + '|' + (t.title || '') + '|' + (t.amount || 0);
        if (seenKeys.has(dedupKey)) return;
        seenKeys.add(dedupKey);
        const isCred = creditTypes.includes(String(t.type || '').toUpperCase());
        items.push({
          title: (isCred ? 'Payment Received: +₹' : 'Payment Sent: -₹') + Math.abs(t.amount || 0).toLocaleString('en-IN'),
          body: (typeof formatShortTxnTitle === 'function' ? formatShortTxnTitle(t) : (t.title || 'Wallet Transaction')) + ' • ' + (t.utr || t.id || 'Success'),
          time: (typeof formatShortTxnDate === 'function' ? formatShortTxnDate(t.date || t.timestamp) : (t.date || 'Recent')),
          icon: isCred ? 'fa-arrow-down' : 'fa-arrow-up',
          bg: isCred ? '#ECFDF5' : '#FFF1EE',
          color: isCred ? '#059669' : '#FF5722'
        });
      });`,
  'clean real-only deduplicated notifications'
);

// ============================================================================
// 3. INVEST PAGE (#viewBonds): Banking/Wealth App Redesign + Benefits + Single-Line Lucky Draw Banner
// ============================================================================
app = mustReplace(
  app,
  `        <!-- 1. Top Rate Increased Card (Clean Mobile Flex, EasyPay Invest) -->
        <div class="bonds-rate-slider-card" style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 16px;">
          <div style="flex: 1; min-width: 0;">
            <span class="rate-badge-pill">RATE INCREASED</span>
            <div class="slider-bank-title" style="font-size: 18px; line-height: 1.25; margin-top: 8px;">FD rate just increased<br>for EasyPay Invest</div>
            <div class="slider-sub-text" style="margin-top: 4px;">Lock-in your FD</div>
            <button class="btn-invest-slider" style="margin-top: 12px;" onclick="triggerRadarConnecting('EasyPay Invest FD', '8.60%', 'suryoday_fd')">
              Invest now <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>

          <!-- New Rate Pillar Only -->
          <div style="display: flex; flex-direction: column; align-items: center; flex-shrink: 0; padding-right: 4px;">
            <span class="green-growth-curve" style="margin-bottom: 2px;"><i class="fa-solid fa-arrow-trend-up"></i></span>
            <span class="rate-bar-label">NEW RATE</span>
            <span class="rate-bar-value new" style="white-space: nowrap;">8.60%/mo</span>
            <div class="rate-bar-pillar new" style="margin-top: 6px;">
              <div class="rupee-coin-3d">₹</div>
            </div>
          </div>
        </div>

        <!-- 2. "Invest with EasyPay" Top 3 Cards (Screenshot 1) -->
        <div style="padding: 4px 18px 0;">
          <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 800; color: #0F172A;">Invest with EasyPay</div>
        </div>

        <div class="bonds-category-row">
          <!-- Card 1: Fixed Deposit (FD) -->
          <div class="bonds-cat-card" onclick="triggerRadarConnecting('Suryoday SF Bank FD', '8.60%', 'suryoday_fd')" style="border: 1.5px solid #FFE0B2;">
            <div class="cat-card-header">
              <div class="cat-title-row">
                <span class="cat-name">Fixed Deposit</span>
                <span class="cat-badge-pill" style="background: #FFF3E0; color: #FF5722;">DICGC</span>
              </div>
              <span class="cat-reg-text">RBI-insured FD</span>
              <div class="cat-rate-text" style="color: #FF5722;">8.60% <span style="font-size: 11px; font-weight: 700; color: #059669;">/mo</span></div>
            </div>
            <div class="cat-illustration-box" style="background: #FFF8F5; border: 1px solid #FFE8DC;"><svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-fd-vault"/></svg></div>
          </div>

          <!-- Card 2: Recurring Deposit (RD) -->
          <div class="bonds-cat-card" onclick="triggerRadarConnecting('RBI Regulated Recurring Deposit', '9.10%', 'rbi_rd')" style="border: 1.5px solid #E2E8F0;">
            <div class="cat-card-header">
              <div class="cat-title-row">
                <span class="cat-name">Recurring RD</span>
              </div>
              <span class="cat-reg-text">RBI-regulated</span>
              <div class="cat-rate-text" style="color: #059669;">9.10% <span style="font-size: 11px; font-weight: 700; color: #059669;">/mo</span></div>
            </div>
            <div class="cat-illustration-box" style="background: #ECFDF5; border: 1px solid #D1FAE5;"><svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-rd-calendar"/></svg></div>
          </div>

          <!-- Card 3: Senior Secured Bonds -->
          <div class="bonds-cat-card" onclick="triggerRadarConnecting('Senior Secured Corporate Bonds', '12.00%', 'senior_secured_bonds')" style="border: 1.5px solid #E2E8F0;">
            <div class="cat-card-header">
              <div class="cat-title-row">
                <span class="cat-name">Senior Bonds</span>
              </div>
              <span class="cat-reg-text">SEBI-registered</span>
              <div class="cat-rate-text" style="color: #FF5722;">12.00% <span style="font-size: 11px; font-weight: 700; color: #059669;">/mo</span></div>
            </div>
            <div class="cat-illustration-box" style="background: #FFF8F5; border: 1px solid #FFE8DC;"><svg class="ep-svg-icon" style="width:24px;height:24px;"><use href="#ep-ic-bond-cert"/></svg></div>
          </div>
        </div>

        <!-- 3. WEEKLY LUCKY DRAW PROMO BANNER (Unified EasyPay Orange Theme) -->
        <div onclick="openLuckyDrawDedicatedPage()" style="margin: 14px 16px; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); border-radius: 18px; padding: 16px; color: #FFFFFF; display: flex; align-items: center; justify-content: space-between; cursor: pointer; box-shadow: 0 6px 18px rgba(255,87,34,0.22);">
          <div>
            <div style="display: inline-flex; align-items: center; gap: 6px; background: rgba(255,255,255,0.2); border-radius: 999px; padding: 3px 10px; font-size: 10px; font-weight: 800; margin-bottom: 6px;">
              <span style="width: 7px; height: 7px; border-radius: 50%; background: #B9F6CA;"></span>
              WEEKLY LUCKY DRAW • SUNDAY 8 PM
            </div>
            <div style="font-family: var(--font-heading); font-size: 17px; font-weight: 900;">Win ₹25,000 Mega Jackpot</div>
            <div style="font-size: 11.5px; color: rgba(255,255,255,0.9); margin-top: 2px;">Direct wallet prize • Enter from ₹50</div>
          </div>
          <button type="button" onclick="event.stopPropagation(); openLuckyDrawDedicatedPage();" style="background: #FFFFFF; color: #FF5722; border: none; border-radius: 12px; padding: 9px 14px; font-size: 12.5px; font-weight: 800; cursor: pointer; display: flex; align-items: center; gap: 6px; flex-shrink: 0; box-shadow: 0 2px 8px rgba(0,0,0,0.12);">
            <span>Enter</span> <i class="fa-solid fa-arrow-right"></i>
          </button>
        </div>`,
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
  'Invest page banking redesign and single-line Lucky Draw banner'
);

// ============================================================================
// 4. LUCKY DRAW MYSTERY BOX ANIMATION & WINNER REVEAL (app.html + admin.html)
// ============================================================================
app = mustReplace(
  app,
  `      <!-- Latest Winner Spotlight (Clean Non-Overlapping Card) -->
      <div id="giftboxRevealedPrize" style="background: #ECFDF5; border: 1.5px solid #A7F3D0; border-radius: 16px; padding: 14px; margin-bottom: 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <div style="width: 42px; height: 42px; border-radius: 12px; background: #059669; color: #FFFFFF; display: flex; align-items: center; justify-content: center; font-size: 18px; flex-shrink: 0;">
            <i class="fa-solid fa-trophy"></i>
          </div>
          <div>
            <div style="font-size: 10px; font-weight: 800; color: #047857;">LAST SUNDAY WINNER</div>
            <div style="font-size: 14px; font-weight: 800; color: #0F172A;" id="giftboxWinnerName">Nirod Behera</div>
            <div style="font-size: 11px; color: #065F46;" id="giftboxWinnerTicket">Ticket #TKT-SUN-42569</div>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 13px; font-weight: 900; color: #059669;" id="giftboxWinnerPrize">₹25,000</div>
          <div style="font-size: 10px; color: #047857; font-weight: 700;">Credited</div>
        </div>
      </div>`,
  `      <!-- Interactive 3D Mystery Box Winner Reveal Arena -->
      <style>
        @keyframes epBoxFloat { 0%, 100% { transform: translateY(0px) scale(1); } 50% { transform: translateY(-7px) scale(1.03); } }
        @keyframes epBoxShake { 0%,100% { transform: rotate(0deg) scale(1.04); } 20% { transform: rotate(-6deg) scale(1.08); } 40% { transform: rotate(6deg) scale(1.1); } 60% { transform: rotate(-5deg) scale(1.12); } 80% { transform: rotate(5deg) scale(1.08); } }
        @keyframes epSparklePulse { 0%, 100% { opacity: 0.35; transform: scale(0.9); } 50% { opacity: 1; transform: scale(1.15); } }
        @keyframes epRevealPop { 0% { opacity: 0; transform: translateY(22px) scale(0.8); } 70% { opacity: 1; transform: translateY(-4px) scale(1.03); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes epConfettiFall { 0% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); } 100% { opacity: 0; transform: translate(var(--tx), var(--ty)) rotate(var(--rot)) scale(0.6); } }
        .ep-mystery-stage { position: relative; overflow: hidden; background: radial-gradient(circle at 50% 35%, #431407 0%, #1E1B4B 60%, #0F172A 100%); border-radius: 22px; padding: 20px 16px; margin-bottom: 14px; text-align: center; color: #FFFFFF; box-shadow: 0 10px 28px rgba(15, 23, 42, 0.25); border: 1.5px solid rgba(251, 146, 60, 0.35); }
        .ep-mystery-box-wrap { position: relative; width: 112px; height: 112px; margin: 12px auto 10px; cursor: pointer; animation: epBoxFloat 2.8s ease-in-out infinite; user-select: none; }
        .ep-mystery-box-wrap.shaking { animation: epBoxShake 0.55s ease-in-out infinite; }
        .ep-mystery-aura { position: absolute; inset: -14px; border-radius: 50%; background: radial-gradient(circle, rgba(255, 87, 34, 0.55) 0%, rgba(251, 191, 36, 0.18) 50%, transparent 72%); filter: blur(6px); animation: epSparklePulse 2s ease-in-out infinite; }
        .ep-box-lid { position: relative; z-index: 3; width: 100px; height: 26px; margin: 0 auto; background: linear-gradient(135deg, #FF7043 0%, #E64A19 100%); border-radius: 10px 10px 4px 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.35); border: 1.5px solid #FDBA74; transition: transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s; }
        .ep-box-lid::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 18px; transform: translateX(-50%); background: linear-gradient(180deg, #FDE047, #F59E0B); }
        .ep-box-bow { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); font-size: 20px; color: #FDE047; text-shadow: 0 2px 6px rgba(0,0,0,0.4); }
        .ep-box-base { position: relative; z-index: 2; width: 88px; height: 64px; margin: -2px auto 0; background: linear-gradient(180deg, #FF5722 0%, #BF360C 100%); border-radius: 4px 4px 14px 14px; box-shadow: 0 10px 22px rgba(0,0,0,0.45); border: 1.5px solid #FB923C; display: flex; align-items: center; justify-content: center; }
        .ep-box-base::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 18px; transform: translateX(-50%); background: linear-gradient(180deg, #FDE047, #D97706); }
        .ep-box-emblem { position: relative; z-index: 3; width: 30px; height: 30px; border-radius: 50%; background: #FFFBEB; color: #D97706; font-weight: 900; font-size: 14px; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.3); }
        .ep-mystery-stage.box-opened .ep-box-lid { transform: translateY(-28px) rotate(-14deg) scale(0.95); opacity: 0.9; }
        .ep-mystery-stage.box-opened .ep-mystery-box-wrap { animation: none; }
        .ep-winner-reveal-card { display: none; margin-top: 12px; background: linear-gradient(135deg, rgba(255,255,255,0.97) 0%, #FFFBEB 100%); color: #0F172A; border-radius: 16px; padding: 14px; border: 2px solid #FBBF24; box-shadow: 0 8px 24px rgba(251, 191, 36, 0.3); animation: epRevealPop 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        .ep-mystery-stage.box-opened .ep-winner-reveal-card { display: block; }
        .ep-confetti-piece { position: absolute; left: 50%; top: 45%; width: 9px; height: 9px; border-radius: 2px; pointer-events: none; z-index: 10; animation: epConfettiFall 1.15s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      </style>

      <div id="giftboxSceneStage" class="ep-mystery-stage">
        <div id="epMysteryConfettiLayer" style="position:absolute; inset:0; pointer-events:none; overflow:hidden; z-index:10;"></div>
        <div style="display: inline-flex; align-items: center; gap: 6px; background: rgba(251,191,36,0.18); border: 1px solid rgba(251,191,36,0.45); color: #FDE047; font-size: 10px; font-weight: 800; padding: 4px 11px; border-radius: 999px; letter-spacing: 0.5px;">
          <i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX
        </div>
        <div id="epMysteryHeadline" style="font-family: var(--font-heading); font-size: 17px; font-weight: 900; margin-top: 8px; color: #FFFFFF;">Tap Mystery Box to Reveal Winner!</div>
        <div id="epMysterySubline" style="font-size: 11.5px; color: rgba(255,255,255,0.78); margin-top: 2px;">Winner is announced in real-time by Admin after Sunday 8:00 PM draw</div>

        <!-- Single Animated Mystery Box -->
        <div id="epMysteryBoxTrigger" class="ep-mystery-box-wrap" onclick="openMysteryBoxReveal()">
          <div class="ep-mystery-aura"></div>
          <div class="ep-box-lid">
            <i class="fa-solid fa-ribbon ep-box-bow"></i>
          </div>
          <div class="ep-box-base">
            <div class="ep-box-emblem">₹</div>
          </div>
        </div>

        <button type="button" id="epMysteryTapBtn" onclick="openMysteryBoxReveal()" style="background: linear-gradient(135deg, #FDE047, #F59E0B); color: #451A03; border: none; border-radius: 999px; padding: 8px 18px; font-size: 12px; font-weight: 900; cursor: pointer; box-shadow: 0 4px 14px rgba(245,158,11,0.4);">
          <i class="fa-solid fa-wand-magic-sparkles"></i> Open Mystery Box
        </button>

        <!-- Animated Winner Card Revealed Inside Box -->
        <div id="giftboxRevealedPrize" class="ep-winner-reveal-card">
          <div style="display: inline-flex; align-items: center; gap: 6px; background: #DCFCE7; color: #047857; font-size: 10.5px; font-weight: 900; padding: 3px 10px; border-radius: 999px; margin-bottom: 6px;">
            <i class="fa-solid fa-trophy"></i> CONGRATULATIONS! WINNER ANNOUNCED
          </div>
          <div style="font-family: var(--font-heading); font-size: 20px; font-weight: 900; color: #0F172A;" id="giftboxWinnerName">Nirod Behera</div>
          <div style="font-size: 12px; font-weight: 700; color: #64748B; margin-top: 2px;" id="giftboxWinnerTicket">Ticket #TKT-SUN-42569</div>
          <div style="margin-top: 8px; display: inline-flex; align-items: center; gap: 6px; background: linear-gradient(135deg, #FF5722, #FF7043); color: #FFFFFF; font-size: 13px; font-weight: 900; padding: 6px 14px; border-radius: 10px;" id="giftboxWinnerPrize">Won ₹25,000 Mega Cash</div>
          <div style="margin-top: 8px;">
            <button type="button" onclick="replayMysteryBoxReveal()" style="background: transparent; border: none; color: #EA580C; font-size: 11px; font-weight: 800; cursor: pointer; text-decoration: underline;">
              <i class="fa-solid fa-rotate-right"></i> Replay Celebration
            </button>
          </div>
        </div>
      </div>`,
  'Interactive Mystery Box Winner Reveal Arena'
);

app = mustReplace(
  app,
  `    // Toggle Gift Box Lid Preview (Clickable preview)
    function toggleGiftboxPreview() {
      const stage = document.getElementById('giftboxSceneStage');
      if (stage) {
        stage.classList.toggle('box-opened');
      }
    }`,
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
    }
    window.openMysteryBoxReveal = openMysteryBoxReveal;

    function replayMysteryBoxReveal() {
      const stage = document.getElementById('giftboxSceneStage');
      const tapBtn = document.getElementById('epMysteryTapBtn');
      if (!stage) return;
      stage.classList.remove('box-opened');
      if (tapBtn) {
        tapBtn.style.display = 'inline-block';
        tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Open Mystery Box';
      }
      setTimeout(() => openMysteryBoxReveal(), 180);
    }
    window.replayMysteryBoxReveal = replayMysteryBoxReveal;

    function toggleGiftboxPreview() { openMysteryBoxReveal(); }`,
  'Mystery Box interactive reveal and confetti JS'
);

// Sync renderLuckyDrawUI so when boxState === 'OPENED' it updates tap prompt cleanly
app = mustReplace(
  app,
  `      // Box Visual State: COUNTDOWN vs OPENED
      const stage = document.getElementById('giftboxSceneStage');
      if (stage) {
        if (ld.boxState === 'OPENED') {
          stage.classList.add('box-opened');
        } else {
          stage.classList.remove('box-opened');
        }
      }`,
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
  'renderLuckyDrawUI mystery box state sync'
);

// ============================================================================
// 5. ADMIN PANEL UPDATES (Product Fields + Lucky Draw Winner Selector)
// ============================================================================
adm = mustReplace(
  adm,
  `        <div class="form-row-2">
          <div class="form-group">
            <label>Stock Availability</label>
            <select id="productInStockSelect">
              <option value="true">In Stock (Available for Purchase)</option>
              <option value="false">Out of Stock</option>
            </select>
          </div>
          <div class="form-group">
            <label>Warranty / Guarantee</label>
            <input type="text" id="productWarrantyInput" value="1 Year Brand Replacement Warranty">
          </div>
        </div>`,
  `        <div class="form-row-2">
          <div class="form-group">
            <label>Brand Name</label>
            <input type="text" id="productBrandInput" placeholder="e.g. boAt, JBL, EasyPay">
          </div>
          <div class="form-group">
            <label>Product Badge</label>
            <input type="text" id="productBadgeInput" placeholder="e.g. Best Seller, Hot Deal">
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label>Stock Availability</label>
            <select id="productInStockSelect">
              <option value="true">In Stock (Available for Purchase)</option>
              <option value="false">Out of Stock</option>
            </select>
          </div>
          <div class="form-group">
            <label>Warranty Badge Text</label>
            <input type="text" id="productWarrantyInput" value="1 Year Warranty">
          </div>
        </div>
        <div class="form-row-2">
          <div class="form-group">
            <label>Return Policy Badge</label>
            <input type="text" id="productReturnPolicyInput" value="7 Days Replacement">
          </div>
          <div class="form-group">
            <label>Authenticity / Genuine Badge</label>
            <input type="text" id="productGenuineInput" value="100% Genuine">
          </div>
        </div>
        <div class="form-group">
          <label>Default Delivery Headline</label>
          <input type="text" id="productDeliveryInfoInput" value="FREE Delivery by Tomorrow">
        </div>`,
  'admin product modal extra fields'
);

adm = mustReplace(
  adm,
  `      document.getElementById('productWarrantyInput').value = '1 Year Brand Replacement Warranty';`,
  `      document.getElementById('productBrandInput').value = '';
      document.getElementById('productBadgeInput').value = 'Best Seller';
      document.getElementById('productWarrantyInput').value = '1 Year Warranty';
      document.getElementById('productReturnPolicyInput').value = '7 Days Replacement';
      document.getElementById('productGenuineInput').value = '100% Genuine';
      document.getElementById('productDeliveryInfoInput').value = 'FREE Delivery by Tomorrow';`,
  'openAddProductModal reset extra fields'
);

adm = mustReplace(
  adm,
  `      document.getElementById('productWarrantyInput').value = p.warranty || '1 Year Brand Warranty';`,
  `      document.getElementById('productBrandInput').value = p.brand || '';
      document.getElementById('productBadgeInput').value = p.badge || 'Best Seller';
      document.getElementById('productWarrantyInput').value = p.warrantyBadge || p.warranty || '1 Year Warranty';
      document.getElementById('productReturnPolicyInput').value = p.returnPolicy || '7 Days Replacement';
      document.getElementById('productGenuineInput').value = p.authenticityBadge || '100% Genuine';
      document.getElementById('productDeliveryInfoInput').value = p.deliveryInfo || 'FREE Delivery by Tomorrow';`,
  'openEditProductModal populate extra fields'
);

adm = mustReplace(
  adm,
  `      const warranty = document.getElementById('productWarrantyInput').value.trim();`,
  `      const brand = document.getElementById('productBrandInput').value.trim() || 'EasyPay';
      const badge = document.getElementById('productBadgeInput').value.trim() || 'Best Seller';
      const warranty = document.getElementById('productWarrantyInput').value.trim() || '1 Year Warranty';
      const returnPolicy = document.getElementById('productReturnPolicyInput').value.trim() || '7 Days Replacement';
      const authenticityBadge = document.getElementById('productGenuineInput').value.trim() || '100% Genuine';
      const deliveryInfo = document.getElementById('productDeliveryInfoInput').value.trim() || 'FREE Delivery by Tomorrow';`,
  'submitProductForm read extra fields'
);

adm = mustReplace(
  adm,
  `          id, title, category, price, originalPrice, discount, rating, reviewsCount, inStock, warranty, image, images: galleryImages.length > 0 ? galleryImages : [image], description, features`,
  `          id, title, brand, badge, category, price, originalPrice, discount, rating, reviewsCount, inStock, warranty, warrantyBadge: warranty, returnPolicy, authenticityBadge, deliveryInfo, image, images: galleryImages.length > 0 ? galleryImages : [image], description, features`,
  'submitProductForm payload extra fields'
);

// Admin Lucky Draw: Add winner selector dropdown + Reset Mystery Box button
adm = mustReplace(
  adm,
  `              <div style="display: flex; gap: 10px;">
                <button class="btn-topbar success" onclick="triggerLuckyDrawWinner()" style="background: linear-gradient(135deg, #F59E0B, #D97706); border-color: #F59E0B; color: #451A03; font-weight: 900;">
                  <i class="fa-solid fa-dice"></i> Conduct Live Draw & Pick Winner
                </button>
              </div>`,
  `              <div style="display: flex; gap: 8px; flex-wrap: wrap; align-items: center;">
                <select id="adminLdSpecificTicketSelect" style="padding: 8px 10px; border: 1.5px solid #CBD5E1; border-radius: 8px; font-size: 12px; font-weight: 700; color: #0F172A; background: #FFFFFF; max-width: 240px;">
                  <option value="">Auto-Pick Random Winner</option>
                </select>
                <button class="btn-topbar success" onclick="triggerLuckyDrawWinner()" style="background: linear-gradient(135deg, #F59E0B, #D97706); border-color: #F59E0B; color: #451A03; font-weight: 900;">
                  <i class="fa-solid fa-dice"></i> Conduct Live Draw &amp; Open Mystery Box
                </button>
                <button class="btn-topbar" onclick="resetLuckyDrawBox()" style="border-color: #CBD5E1;">
                  <i class="fa-solid fa-rotate-left"></i> Reset Box
                </button>
              </div>`,
  'admin lucky draw specific winner selector & reset button'
);

adm = mustReplace(
  adm,
  `      // Render Active Tickets Table
      const ticketsBody = document.getElementById('adminLdTicketsTableBody');
      if (ticketsBody) {
        const tkts = ld.tickets || [];`,
  `      // Populate Admin Winner Selection Dropdown
      const sel = document.getElementById('adminLdSpecificTicketSelect');
      if (sel) {
        const tkts = ld.tickets || [];
        const prevVal = sel.value;
        sel.innerHTML = '<option value="">Auto-Pick Random Winner (' + tkts.length + ' tickets)</option>' +
          tkts.map(t => '<option value="' + t.ticketId + '">#' + t.ticketId + ' — ' + (t.userName || 'Participant') + '</option>').join('');
        if (prevVal && tkts.some(t => t.ticketId === prevVal)) sel.value = prevVal;
      }

      // Render Active Tickets Table
      const ticketsBody = document.getElementById('adminLdTicketsTableBody');
      if (ticketsBody) {
        const tkts = ld.tickets || [];`,
  'renderLuckyDrawAdmin populate winner select'
);

adm = mustReplace(
  adm,
  `      if (confirm('Conduct Lucky Draw now? The system will pick a winner from ' + tkts.length + ' enrolled tickets, announce the result, and credit the prize to the winner wallet!')) {
        const res = await fetch('/api/admin/luckydraw/draw-winner', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prizeAmount: 25000 })
        });`,
  `      const specificTicketId = document.getElementById('adminLdSpecificTicketSelect')?.value || '';
      const prizeAmount = parseFloat(document.getElementById('adminLdPoolInput')?.value) ? (ld.prizeAmount || 25000) : 25000;
      const modeMsg = specificTicketId ? ('selected ticket #' + specificTicketId) : ('a random pick from ' + tkts.length + ' enrolled tickets');
      if (confirm('Conduct Lucky Draw now with ' + modeMsg + '? The Mystery Box will unlock in real-time and credit the winner wallet!')) {
        const res = await fetch('/api/admin/luckydraw/draw-winner', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ specificTicketId: specificTicketId || undefined, prizeAmount })
        });`,
  'triggerLuckyDrawWinner pass specificTicketId'
);

adm = mustReplace(
  adm,
  `    // Copy to clipboard helper`,
  `    async function resetLuckyDrawBox() {
      if (!confirm('Reset Mystery Box to sealed state for the next draw?')) return;
      await fetch('/api/admin/luckydraw/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ boxState: 'COUNTDOWN' })
      });
      showToast('Mystery Box sealed for next draw!');
      refreshAdminData();
    }

    // Copy to clipboard helper`,
  'resetLuckyDrawBox helper'
);

// Server: Ensure newProd stores returnPolicy, authenticityBadge, deliveryInfo, warrantyBadge
srv = mustReplace(
  srv,
  `          description: prod.description || 'High quality product from EasyPay Mall.',`,
  `          warranty: prod.warranty || '1 Year Warranty',
          warrantyBadge: prod.warrantyBadge || prod.warranty || '1 Year Warranty',
          returnPolicy: prod.returnPolicy || '7 Days Replacement',
          authenticityBadge: prod.authenticityBadge || '100% Genuine',
          deliveryInfo: prod.deliveryInfo || 'FREE Delivery by Tomorrow',
          features: Array.isArray(prod.features) ? prod.features : [],
          description: prod.description || 'High quality product from EasyPay Mall.',`,
  'server products/add store all product fields'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');
fs.writeFileSync(adminPath, adm, 'utf8');
fs.writeFileSync(serverPath, srv, 'utf8');

function validateHtmlScripts(html, name) {
  const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  scripts.forEach((code, idx) => {
    new vm.Script(code, { filename: name + '#script_' + idx });
  });
  return scripts.length;
}

const appScripts = validateHtmlScripts(app, 'app.html');
const admScripts = validateHtmlScripts(adm, 'admin.html');
console.log(`V73 UPGRADES APPLIED OK. Validated scripts: app.html=${appScripts}, admin.html=${admScripts}`);
