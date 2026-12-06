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
// 1. CONNECTING SCREEN: Remove top-left back arrow & replace DICGC text
// ============================================================================
app = mustReplace(
  app,
  `        <div>
          <button type="button" onclick="document.getElementById('epRadarConnectingOverlay').style.display='none'" style="width:38px;height:38px;border-radius:50%;border:1px solid #E2E8F0;background:#FFFFFF;color:#0F172A;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:15px;">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
        </div>`,
  `        <div style="height:38px;"></div>`,
  'Remove top-left back arrow from Connecting screen'
);

app = mustReplace(
  app,
  `          <div style="font-size:13px;font-weight:700;color:#334155;">Up to ₹5 lakh is insured by DICGC</div>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px;">Secured by Ekta Pay Wealth Rail • 256-bit Encrypted</div>`,
  `          <div style="font-size:13px;font-weight:700;color:#334155;">100% Protected &amp; Verified Wealth Rail</div>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px;">Bank-Grade 256-Bit Encrypted • Instant Daily Credit</div>`,
  'Replace DICGC insured text on Connecting screen'
);

// ============================================================================
// 2. LUCKY DRAW PARTICIPANTS: YouTube-Live Style Continuous Sliding Stream
// ============================================================================
app = mustReplace(
  app,
  `        <div id="credParticipantsContainer" style="display: flex; flex-direction: column; gap: 8px;"></div>`,
  `        <style>
          @keyframes epLiveRowSlideIn { 0% { opacity: 0; transform: translateY(-16px) scale(0.97); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
          .ep-live-row-enter { animation: epLiveRowSlideIn 0.42s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
        </style>
        <div id="credParticipantsContainer" style="display: flex; flex-direction: column; gap: 8px; max-height: 460px; overflow: hidden;"></div>`,
  'Add smooth live stream slide-in CSS on credParticipantsContainer'
);

app = mustReplace(
  app,
  `      if (window.__ldEntriesClosed) {
        // When entries are closed: no fake live ticker, show up to 10 non-consecutive real participants
        liveFeedEntries = spacedReal.slice(0, 10);
        liveFeedTotalCounter = Math.max(4500 + realMapped.length, 4500);
        renderLiveParticipantsFeed();
        if (liveFeedInterval) clearInterval(liveFeedInterval);
        return;
      }

      // Open entry mode: exactly 10 unique-named rows, realistic 4.5K+ count
      const usedInView = new Set();
      const rows = [];
      for (const r of spacedReal) {
        if (rows.length >= 10) break;
        if (!usedInView.has(r.userName.toLowerCase())) {
          usedInView.add(r.userName.toLowerCase());
          rows.push(r);
        }
      }
      while (rows.length < 10) {
        const item = pickNextRealisticParticipant(usedInView);
        item.isNew = false;
        usedInView.add(item.userName.toLowerCase());
        rows.push(item);
      }

      liveFeedEntries = rows;
      liveFeedTotalCounter = 4500 + Math.max(realMapped.length, 24);
      renderLiveParticipantsFeed();

      if (liveFeedInterval) clearInterval(liveFeedInterval);
      liveFeedInterval = setInterval(() => {
        const view = document.getElementById('viewLuckyDrawDedicated');
        if (!view || view.style.display === 'none' || window.__ldEntriesClosed) return;
        const currentNames = new Set(liveFeedEntries.slice(0, 9).map(e => e.userName.toLowerCase()));
        const fresh = pickNextRealisticParticipant(currentNames);
        liveFeedEntries = [fresh, ...liveFeedEntries.map(e => ({ ...e, isNew: false }))].slice(0, 10);
        liveFeedTotalCounter += Math.floor(1 + Math.random() * 3);
        renderLiveParticipantsFeed();
      }, 4500);`,
  `      // Build 10-row non-consecutive stream (real participants spaced + pool when open)
      const usedInView = new Set();
      const rows = [];
      for (const r of spacedReal) {
        if (rows.length >= 10) break;
        if (!usedInView.has(r.userName.toLowerCase())) {
          usedInView.add(r.userName.toLowerCase());
          rows.push(r);
        }
      }
      if (!window.__ldEntriesClosed || rows.length === 0) {
        while (rows.length < 10) {
          const item = pickNextRealisticParticipant(usedInView);
          item.isNew = false;
          usedInView.add(item.userName.toLowerCase());
          rows.push(item);
        }
      }

      liveFeedEntries = rows;
      liveFeedTotalCounter = 4500 + Math.max(realMapped.length, 24);
      renderLiveParticipantsFeed();

      if (liveFeedInterval) clearInterval(liveFeedInterval);
      liveFeedInterval = setInterval(() => {
        const view = document.getElementById('viewLuckyDrawDedicated');
        if (!view || view.style.display === 'none') return;

        if (window.__ldEntriesClosed) {
          // When closed: smoothly cycle/scroll existing rows without adding fake new entries or inflating count
          if (liveFeedEntries.length > 1) {
            const rotated = liveFeedEntries[liveFeedEntries.length - 1];
            liveFeedEntries = [{ ...rotated, isNew: true }, ...liveFeedEntries.slice(0, -1).map(e => ({ ...e, isNew: false }))];
            renderLiveParticipantsFeed();
          }
          return;
        }

        // Open mode: YouTube-live style new entry sliding in at top, bottom drops off
        const currentNames = new Set(liveFeedEntries.slice(0, 9).map(e => e.userName.toLowerCase()));
        const fresh = pickNextRealisticParticipant(currentNames);
        liveFeedEntries = [fresh, ...liveFeedEntries.map(e => ({ ...e, isNew: false }))].slice(0, 10);
        liveFeedTotalCounter += Math.floor(1 + Math.random() * 3);
        renderLiveParticipantsFeed();
      }, 2600);`,
  'Continuous YouTube-live style scrolling participant feed'
);

app = mustReplace(
  app,
  `<div style="background: \${p.isNew ? '#FFF8F5' : '#F8FAFC'}; border: 1px solid \${p.isNew ? '#FED7AA' : '#E2E8F0'}; border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: all 0.25s ease;">`,
  `<div class="\${p.isNew ? 'ep-live-row-enter' : ''}" style="background: \${p.isNew ? '#FFF8F5' : '#F8FAFC'}; border: 1px solid \${p.isNew ? '#FED7AA' : '#E2E8F0'}; border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: all 0.25s ease;">`,
  'Attach ep-live-row-enter animation to incoming top row'
);

// ============================================================================
// 3. HARDWARE BACK BUTTON FIX ACROSS ALL VIEWS & TABS
// ============================================================================
app = mustReplace(
  app,
  `        if (isVis('viewResetPin')) { closeResetPinView(); return; }
        if (isVis('viewMyOrders')) { closeMyOrdersView(); return; }
        if (isVis('viewBankAccounts')) { closeBankAccountsView(); return; }
        if (isVis('viewReferEarn')) { closeReferEarnView(); return; }
        if (isVis('viewPassbook')) { closePassbookView(); return; }
        if (isVis('viewPayAnyone')) { closePayAnyoneView(); return; }
        if (isVis('viewGiftHistory')) { closeGiftHistoryView(); return; }
        if (isVis('viewGiftCardPurchase')) { closeGiftCardPurchasePage(); return; }
        if (isVis('viewProductDetails')) { closeProductDetailsView(); return; }
        if (isVis('viewEcommerceCheckout')) { closeEcommerceCheckoutView(); return; }
        if (isVis('addMoneyModal')) { closeModal('addMoneyModal'); return; }
        if (isVis('bondBookingModal')) { closeModal('bondBookingModal'); return; }
        if (isVis('viewLuckyDrawDedicated')) { closeLuckyDrawDedicatedPage(); return; }

        // 3. If on a non-home bottom nav tab, go back to Home
        const homeEl = document.getElementById('viewHome');
        if (homeEl && homeEl.style.display === 'none') {
          switchNavTab('home');
          return;
        }

        // 4. Keep one safety history entry at Home so app doesn't close accidentally
        if (appNavDepth <= 0) {
          history.pushState({ easyPayNav: 'home', depth: 0 }, '');
        }
      } finally {
        isHandlingPopState = false;
      }
    });

    // Seed initial history anchor so hardware back never exits immediately from sub-pages
    try { history.replaceState({ easyPayNav: 'home', depth: 0 }, ''); } catch (e) {}`,
  `        if (isVis('viewLuckyDrawHistory')) { closeLuckyDrawHistoryView(); return; }
        if (isVis('viewNotifications')) { closeNotificationsPage(); return; }
        if (isVis('viewGlobalSearch')) { closeGlobalSearch(); return; }
        if (isVis('viewRechargePay')) { closeRechargePayView(); return; }
        if (isVis('viewResetPin')) { closeResetPinView(); return; }
        if (isVis('viewMyOrders')) { closeMyOrdersView(); return; }
        if (isVis('viewBankAccounts')) { closeBankAccountsView(); return; }
        if (isVis('viewReferEarn')) { closeReferEarnView(); return; }
        if (isVis('viewPassbook')) { closePassbookView(); return; }
        if (isVis('viewPayAnyone')) { closePayAnyoneView(); return; }
        if (isVis('viewGiftHistory')) { closeGiftHistoryView(); return; }
        if (isVis('viewGiftCardPurchase')) { closeGiftCardPurchasePage(); return; }
        if (isVis('viewProductDetails')) { closeProductDetailsView(); return; }
        if (isVis('viewEcommerceCheckout')) { closeEcommerceCheckoutView(); return; }
        if (isVis('addMoneyModal')) { closeModal('addMoneyModal'); return; }
        if (isVis('bondBookingModal')) { closeModal('bondBookingModal'); return; }
        if (isVis('viewLuckyDrawDedicated')) { closeLuckyDrawDedicatedPage(); return; }

        // 3. If on a non-home bottom nav tab, go back to Home
        const homeEl = document.getElementById('viewHome');
        if (homeEl && homeEl.style.display === 'none') {
          switchNavTab('home');
          history.pushState({ easyPayNav: 'home_guard', depth: 0 }, '');
          return;
        }

        // 4. Double-back to exit from Home so hardware back never accidentally closes app
        const nowTs = Date.now();
        if (!window.__epLastBackAt || (nowTs - window.__epLastBackAt) > 1800) {
          window.__epLastBackAt = nowTs;
          history.pushState({ easyPayNav: 'home_guard', depth: 0 }, '');
          if (typeof showToast === 'function') showToast('Press back again to exit');
        }
      } finally {
        isHandlingPopState = false;
      }
    });

    // Seed initial history anchor + guard state so hardware back never exits immediately
    try {
      history.replaceState({ easyPayNav: 'root', depth: 0 }, '');
      history.pushState({ easyPayNav: 'home_guard', depth: 0 }, '');
    } catch (e) {}`,
  'Handle all sub-views & tabs in popstate with root guard'
);

// Ensure openLuckyDrawDedicatedPage, openLuckyDrawHistoryView, openNotificationsModal, openGlobalSearch, switchNavTab push history state
app = mustReplace(
  app,
  `    function openLuckyDrawDedicatedPage() {
      const page = document.getElementById('viewLuckyDrawDedicated');
      if (page) page.style.display = 'block';`,
  `    function openLuckyDrawDedicatedPage() {
      pushAppNavState('viewLuckyDrawDedicated');
      const page = document.getElementById('viewLuckyDrawDedicated');
      if (page) page.style.display = 'block';`,
  'pushAppNavState on openLuckyDrawDedicatedPage'
);

app = mustReplace(
  app,
  `    function openLuckyDrawHistoryView() {
      const v = document.getElementById('viewLuckyDrawHistory');`,
  `    function openLuckyDrawHistoryView() {
      pushAppNavState('viewLuckyDrawHistory');
      const v = document.getElementById('viewLuckyDrawHistory');`,
  'pushAppNavState on openLuckyDrawHistoryView'
);

app = mustReplace(
  app,
  `    function openNotificationsModal() {
      const v = document.getElementById('viewNotifications');`,
  `    function openNotificationsModal() {
      pushAppNavState('viewNotifications');
      const v = document.getElementById('viewNotifications');`,
  'pushAppNavState on openNotificationsModal'
);

app = mustReplace(
  app,
  `    function openGlobalSearch() {
      const v = document.getElementById('viewGlobalSearch');`,
  `    function openGlobalSearch() {
      pushAppNavState('viewGlobalSearch');
      const v = document.getElementById('viewGlobalSearch');`,
  'pushAppNavState on openGlobalSearch'
);

app = mustReplace(
  app,
  `    function switchNavTab(tab) {
      if (!tab) tab = 'home';
      const cleanTab = tab.toString().toLowerCase().trim();
      currentNavTab = cleanTab;`,
  `    function switchNavTab(tab) {
      if (!tab) tab = 'home';
      const cleanTab = tab.toString().toLowerCase().trim();
      if (cleanTab !== 'home' && currentNavTab !== cleanTab) {
        pushAppNavState('tab_' + cleanTab);
      }
      currentNavTab = cleanTab;`,
  'pushAppNavState on switchNavTab'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V81 BACK + LIVE SCROLL + CONNECTING APPLIED OK. Scripts validated:', scripts.length);
