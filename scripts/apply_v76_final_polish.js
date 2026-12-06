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
// 1. INDIA MAP ZOOM & HALF BOTTOM SPACING
// ============================================================================
app = mustReplace(
  app,
  `    #dottedGlobeCanvas {
      width: 100%;
      max-width: 480px;
      height: 365px;
      display: block;
    }`,
  `    #dottedGlobeCanvas {
      width: 100%;
      max-width: 480px;
      height: 365px;
      display: block;
      transform: scale(1.16);
      transform-origin: center 50%;
    }`,
  'Zoom India dotted map canvas slightly larger'
);

app = mustReplace(
  app,
  `<div class="investment-worth-section" style="padding-bottom: 110px;">`,
  `<div class="investment-worth-section" style="padding-bottom: 54px;">`,
  'Halve bottom space between India map and footer nav'
);

// ============================================================================
// 2. BOTTOM NAV CENTER BUTTON: "Wealth" + Rising Graph Icon
// ============================================================================
app = mustReplace(
  app,
  `      <!-- 3. Invest Center Highlighted Button -->
      <div class="nav-tab-center-scan" id="tabInvestCenter" onclick="switchNavTab('bonds')">
        <div class="nav-center-scan-circle" style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); box-shadow: 0 4px 16px rgba(255, 87, 34, 0.45); display: flex; flex-direction: column; align-items: center; justify-content: center; width: 56px; height: 56px; border-radius: 50%;">
          <span style="font-family: var(--font-heading); font-size: 15px; font-weight: 900; color: #FFFFFF; line-height: 1;">12%</span>
          <span style="font-size: 8px; font-weight: 800; color: #FFE0B2; text-transform: uppercase; letter-spacing: 0.5px;">Bonds</span>
        </div>
        <span class="nav-center-scan-label" style="font-weight: 800; color: #FF5722; font-size: 11px; margin-top: 4px;">Invest</span>
      </div>`,
  `      <!-- 3. Wealth Center Highlighted Button (Rising Chart Icon + Wealth Label) -->
      <div class="nav-tab-center-scan" id="tabInvestCenter" onclick="switchNavTab('bonds')">
        <div class="nav-center-scan-circle" style="background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); box-shadow: 0 4px 16px rgba(255, 87, 34, 0.45); display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; border-radius: 50%;">
          <svg viewBox="0 0 28 28" style="width: 28px; height: 28px; display: block;" fill="none">
            <rect x="4" y="18" width="3.5" height="6" rx="1.2" fill="rgba(255,255,255,0.55)"/>
            <rect x="10" y="14" width="3.5" height="10" rx="1.2" fill="rgba(255,255,255,0.75)"/>
            <rect x="16" y="10" width="3.5" height="14" rx="1.2" fill="rgba(255,255,255,0.9)"/>
            <rect x="22" y="6" width="3.5" height="18" rx="1.2" fill="#FFFFFF"/>
            <path d="M4.5 14.5L10.5 10.5L15.5 12L23.5 4.5" stroke="#FDE047" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M19.5 4.5H23.5V8.5" stroke="#FDE047" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <span class="nav-center-scan-label" style="font-weight: 800; color: #FF5722; font-size: 11px; margin-top: 4px;">Wealth</span>
      </div>`,
  'Replace 12% Bonds nav icon with rising Wealth chart icon and Wealth label'
);

// ============================================================================
// 3. REFERENCE-STYLE SIDE-MEETING CONNECTING SCREEN ("Connecting you to EasyPay Wealth")
// ============================================================================
app = mustReplace(
  app,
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
  `    function triggerRadarConnecting(title, rate, planId) {
      let overlay = document.getElementById('epRadarConnectingOverlay');
      if (overlay) overlay.remove();

      const u = (typeof appData !== 'undefined' && appData && appData.user) ? appData.user : {};
      const uName = (u.name || 'EP').trim();
      const uInitials = uName.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'EP';
      const uAvatarHtml = u.avatar
        ? '<img src="' + u.avatar + '" style="width:100%;height:100%;object-fit:cover;border-radius:14px;" alt="User">'
        : '<div style="width:100%;height:100%;border-radius:14px;background:linear-gradient(135deg,#0F172A,#334155);color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:18px;">' + uInitials + '</div>';

      overlay = document.createElement('div');
      overlay.id = 'epRadarConnectingOverlay';
      overlay.style.cssText = 'position:fixed;top:0;bottom:0;left:0;right:0;margin:0 auto;max-width:480px;width:100%;z-index:20050;background:#FFFFFF;display:flex;flex-direction:column;justify-content:space-between;padding:18px 20px 28px;';
      overlay.innerHTML = \`
        <style>
          @keyframes epMeetLeft { 0% { transform: translateX(-82px) scale(0.95); opacity: 0.7; } 75% { transform: translateX(-8px) scale(1.03); opacity: 1; } 100% { transform: translateX(-6px) scale(1); opacity: 1; } }
          @keyframes epMeetRight { 0% { transform: translateX(82px) scale(0.95); opacity: 0.7; } 75% { transform: translateX(8px) scale(1.03); opacity: 1; } 100% { transform: translateX(6px) scale(1); opacity: 1; } }
          @keyframes epRingPulse { 0%,100% { transform: scale(1); opacity: 0.55; } 50% { transform: scale(1.04); opacity: 0.9; } }
          .ep-meet-left { animation: epMeetLeft 1.25s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          .ep-meet-right { animation: epMeetRight 1.25s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          .ep-concentric-ring { position:absolute; border-radius:50%; border:1.5px solid #E2E8F0; animation: epRingPulse 2s ease-in-out infinite; }
        </style>
        <div>
          <button type="button" onclick="document.getElementById('epRadarConnectingOverlay').style.display='none'" style="width:38px;height:38px;border-radius:50%;border:1px solid #E2E8F0;background:#FFFFFF;color:#0F172A;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:15px;">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
        </div>

        <div style="text-align:center;">
          <div style="position:relative;width:270px;height:270px;margin:0 auto 22px;display:flex;align-items:center;justify-content:center;">
            <div class="ep-concentric-ring" style="width:270px;height:270px;"></div>
            <div class="ep-concentric-ring" style="width:214px;height:214px;animation-delay:0.2s;"></div>
            <div class="ep-concentric-ring" style="width:158px;height:158px;animation-delay:0.4s;"></div>
            <div class="ep-concentric-ring" style="width:104px;height:104px;border-color:#CBD5E1;animation-delay:0.6s;"></div>

            <div style="position:relative;z-index:3;display:flex;align-items:center;justify-content:center;">
              <div class="ep-meet-left" style="width:62px;height:62px;border-radius:18px;background:#FFFFFF;padding:5px;box-shadow:0 10px 26px rgba(15,23,42,0.12);border:1px solid #F1F5F9;">
                \${uAvatarHtml}
              </div>
              <div class="ep-meet-right" style="width:62px;height:62px;border-radius:18px;background:#FFFFFF;padding:6px;box-shadow:0 10px 26px rgba(255,87,34,0.16);border:1px solid #FFE0B2;display:flex;align-items:center;justify-content:center;">
                <img src="/images/ektapay_logo.png" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'" style="width:100%;height:100%;object-fit:contain;border-radius:12px;" alt="EasyPay">
                <div style="display:none;width:100%;height:100%;border-radius:12px;background:linear-gradient(135deg,#FF5722,#FF7043);color:#FFFFFF;align-items:center;justify-content:center;font-weight:900;font-size:20px;">E</div>
              </div>
            </div>
          </div>

          <div style="font-size:16px;font-weight:600;color:#475569;">Connecting you to</div>
          <div style="font-family:var(--font-heading);font-size:20px;font-weight:900;color:#0F172A;margin-top:4px;">EasyPay Wealth</div>
        </div>

        <div style="text-align:center;border-top:1px dashed #E2E8F0;padding-top:16px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#ECFDF5;color:#10B981;margin-bottom:6px;font-size:14px;">
            <i class="fa-solid fa-shield-halved"></i>
          </div>
          <div style="font-size:13px;font-weight:700;color:#334155;">Up to ₹5 lakh is insured by DICGC</div>
          <div style="font-size:11px;color:#94A3B8;margin-top:2px;">Secured by EasyPay Wealth Rail • 256-bit Encrypted</div>
        </div>\`;
      document.body.appendChild(overlay);

      setTimeout(() => {
        if (overlay && overlay.parentNode) overlay.style.display = 'none';
        openBondBookingModal(title, rate, planId);
      }, 1450);
    }`,
  'Reference-style side-meeting connecting animation to EasyPay Wealth'
);

// ============================================================================
// 4. LUCKY DRAW BOX LABELS, PROFESSIONAL BOX LOOK, "Participants", 4.5K & 10-ROW UNIQUE FEED
// ============================================================================
app = mustReplace(
  app,
  `<i class="fa-solid fa-gift"></i> MYSTERY REWARD BOX`,
  `<i class="fa-solid fa-gift"></i> LUCKY DRAW BOX`,
  'Rename MYSTERY REWARD BOX to LUCKY DRAW BOX'
);

app = mustReplace(
  app,
  `        .ep-box-lid { position: relative; z-index: 3; width: 100px; height: 26px; margin: 0 auto; background: linear-gradient(135deg, #FF7043 0%, #E64A19 100%); border-radius: 10px 10px 4px 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.35); border: 1.5px solid #FDBA74; transition: transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s; }
        .ep-box-lid::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 18px; transform: translateX(-50%); background: linear-gradient(180deg, #FDE047, #F59E0B); }
        .ep-box-bow { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); font-size: 20px; color: #FDE047; text-shadow: 0 2px 6px rgba(0,0,0,0.4); }
        .ep-box-base { position: relative; z-index: 2; width: 88px; height: 64px; margin: -2px auto 0; background: linear-gradient(180deg, #FF5722 0%, #BF360C 100%); border-radius: 4px 4px 14px 14px; box-shadow: 0 10px 22px rgba(0,0,0,0.45); border: 1.5px solid #FB923C; display: flex; align-items: center; justify-content: center; }`,
  `        .ep-box-lid { position: relative; z-index: 3; width: 108px; height: 28px; margin: 0 auto; background: linear-gradient(135deg, #FF8A65 0%, #FF5722 55%, #D84315 100%); border-radius: 12px 12px 5px 5px; box-shadow: 0 6px 16px rgba(0,0,0,0.4), inset 0 2px 3px rgba(255,255,255,0.4); border: 1.5px solid #FED7AA; transition: transform 0.55s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s; }
        .ep-box-lid::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; width: 20px; transform: translateX(-50%); background: linear-gradient(180deg, #FEF08A, #F59E0B); box-shadow: inset 0 1px 2px rgba(255,255,255,0.6); }
        .ep-box-bow { position: absolute; top: -14px; left: 50%; transform: translateX(-50%); font-size: 22px; color: #FDE047; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.45)); }
        .ep-box-base { position: relative; z-index: 2; width: 94px; height: 68px; margin: -2px auto 0; background: linear-gradient(180deg, #FF5722 0%, #D84315 65%, #9A3412 100%); border-radius: 5px 5px 16px 16px; box-shadow: 0 14px 28px rgba(0,0,0,0.5), inset 0 2px 4px rgba(255,255,255,0.2); border: 1.5px solid #FDBA74; display: flex; align-items: center; justify-content: center; }`,
  'Enhance Lucky Draw 3D Box styling'
);

app = mustReplace(
  app,
  `<i class="fa-solid fa-wand-magic-sparkles"></i> Open Mystery Box`,
  `<i class="fa-solid fa-wand-magic-sparkles"></i> Open Lucky Draw`,
  'Button text Open Lucky Draw'
);

app = mustReplace(
  app,
  `tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Open Mystery Box';`,
  `tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Open Lucky Draw';`,
  'Replay button text Open Lucky Draw'
);

app = mustReplace(
  app,
  `tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Tap to Open Mystery Box';`,
  `tapBtn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles"></i> Tap to Open Lucky Draw';`,
  'Tap to Open Lucky Draw text'
);

app = mustReplace(
  app,
  `<span style="font-size: 13px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">Participants Who Entered</span>`,
  `<span style="font-size: 14px; font-weight: 800; color: #0F172A; white-space: nowrap;">Participants</span>`,
  'Rename Participants Who Entered to Participants'
);

// Replace LIVE_PARTICIPANT_POOL + initLiveParticipantsFeed + renderLiveParticipantsFeed for 4.5K count, 10 rows, non-consecutive unique names, unique ticket IDs, random 1-4 chances
app = mustReplace(
  app,
  `    const LIVE_PARTICIPANT_POOL = [
      { userName: 'Aarav Sharma', ticketId: 'TKT-SUN-84219' },
      { userName: 'Priya Nair', ticketId: 'TKT-SUN-71904' },
      { userName: 'Rohan Kulkarni', ticketId: 'TKT-SUN-56382' },
      { userName: 'Sneha Patel', ticketId: 'TKT-SUN-90412' },
      { userName: 'Vikram Singh', ticketId: 'TKT-SUN-33875' },
      { userName: 'Ananya Verma', ticketId: 'TKT-SUN-62140' },
      { userName: 'Karan Mehta', ticketId: 'TKT-SUN-48723' },
      { userName: 'Divya Reddy', ticketId: 'TKT-SUN-19564' },
      { userName: 'Siddharth Joshi', ticketId: 'TKT-SUN-77318' },
      { userName: 'Meera Iyer', ticketId: 'TKT-SUN-50927' },
      { userName: 'Arjun Malhotra', ticketId: 'TKT-SUN-66401' },
      { userName: 'Neha Gupta', ticketId: 'TKT-SUN-88153' }
    ];
    let liveFeedEntries = [];
    let liveFeedPoolCursor = 0;
    let liveFeedTotalCounter = 0;
    let liveFeedInterval = null;

    function initLiveParticipantsFeed(realParts) {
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
        if (!view || view.style.display === 'none' || window.__ldEntriesClosed) return;
        // Drop 2 oldest from bottom, add 2 fresh entries at top
        const next1 = LIVE_PARTICIPANT_POOL[liveFeedPoolCursor % LIVE_PARTICIPANT_POOL.length];
        liveFeedPoolCursor++;
        const next2 = LIVE_PARTICIPANT_POOL[liveFeedPoolCursor % LIVE_PARTICIPANT_POOL.length];
        liveFeedPoolCursor++;
        const fresh1 = { userName: next1.userName, ticketId: 'TKT-SUN-' + Math.floor(10000 + Math.random() * 89999), isNew: true };
        const fresh2 = { userName: next2.userName, ticketId: 'TKT-SUN-' + Math.floor(10000 + Math.random() * 89999), isNew: true };
        liveFeedEntries = [fresh1, fresh2, ...liveFeedEntries.map(e => ({ ...e, isNew: false }))].slice(0, 7);
        liveFeedTotalCounter += 2;
        renderLiveParticipantsFeed();
      }, 6000);
    }

    function renderLiveParticipantsFeed() {
      const participantsContainer = document.getElementById('credParticipantsContainer');
      const liveCountEl = document.getElementById('credLiveCount');
      if (liveCountEl) liveCountEl.innerHTML = '<i class="fa-solid fa-users"></i> ' + liveFeedTotalCounter + ' Entered';
      if (!participantsContainer) return;

      if (window.__ldEntriesClosed && liveFeedEntries.length === 0) {
        participantsContainer.innerHTML = '<div style="text-align:center;padding:18px 12px;color:#64748B;font-size:12px;background:#F8FAFC;border-radius:12px;border:1px dashed #CBD5E1;">Entries are currently closed for this draw.</div>';
        return;
      }
      participantsContainer.innerHTML = liveFeedEntries.map(p => {
        const name = p.userName || 'User';
        const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
        return \`
          <div style="background: \${p.isNew ? '#FFF8F5' : '#F8FAFC'}; border: 1px solid \${p.isNew ? '#FED7AA' : '#E2E8F0'}; border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: all 0.25s ease;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <div style="width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); color: #FFFFFF; font-size: 12px; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">\${initials}</div>
              <div style="min-width: 0;">
                <div style="font-size: 13.5px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">\${name}</div>
                <div style="font-size: 11px; font-weight: 600; color: #475569; margin-top: 1px;">Ticket #\${p.ticketId} • \${p.isNew ? 'Just Entered' : 'Enrolled'}</div>
              </div>
            </div>
            <span style="font-size: 10.5px; font-weight: 800; color: \${p.isNew ? '#047857' : '#EA580C'}; background: \${p.isNew ? '#DCFCE7' : '#FFF3E0'}; border: 1px solid \${p.isNew ? '#86EFAC' : '#FED7AA'}; padding: 4px 9px; border-radius: 999px; flex-shrink: 0;">\${p.isNew ? 'JUST IN' : '1 Chance'}</span>
          </div>
        \`;
      }).join('');
    }`,
  `    const LIVE_PARTICIPANT_POOL = [
      'Aarav Sharma', 'Priya Nair', 'Rohan Kulkarni', 'Sneha Patel', 'Vikram Singh',
      'Ananya Verma', 'Karan Mehta', 'Divya Reddy', 'Siddharth Joshi', 'Meera Iyer',
      'Arjun Malhotra', 'Neha Gupta', 'Rahul Deshmukh', 'Pooja Chatterjee', 'Aditya Bansal',
      'Kavita Rao', 'Suresh Menon', 'Ritika Kapoor', 'Manish Tiwari', 'Shreya Sengupta',
      'Nikhil Agarwal', 'Tanvi Bhatt', 'Deepak Choudhary', 'Swati Mishra', 'Gaurav Saxena',
      'Ishita Bose', 'Varun Khanna', 'Nandini Pillai', 'Harsh Vardhan', 'Komal Yadav',
      'Abhishek Jain', 'Roshni Hegde', 'Pranav Gokhale', 'Aarti Deshpande', 'Vivek Sinha'
    ];
    const _usedTicketSet = new Set();
    let liveFeedEntries = [];
    let liveFeedPoolCursor = 0;
    let liveFeedTotalCounter = 4520;
    let liveFeedInterval = null;

    function genUniqueTicketId() {
      let tid;
      do {
        tid = 'TKT-SUN-' + Math.floor(10000 + Math.random() * 89999);
      } while (_usedTicketSet.has(tid));
      _usedTicketSet.add(tid);
      return tid;
    }

    function formatKCount(n) {
      if (n >= 1000) return (Math.floor(n / 100) / 10).toFixed(1).replace(/\\.0$/, '') + 'K';
      return String(n);
    }

    function spaceOutConsecutiveNames(list) {
      const pool = list.slice();
      const out = [];
      while (pool.length > 0) {
        const last = out.length ? out[out.length - 1].userName.toLowerCase() : '';
        let idx = pool.findIndex(item => item.userName.toLowerCase() !== last);
        if (idx === -1) idx = 0;
        out.push(pool.splice(idx, 1)[0]);
      }
      return out;
    }

    function pickNextRealisticParticipant(excludeNames) {
      for (let i = 0; i < LIVE_PARTICIPANT_POOL.length; i++) {
        const name = LIVE_PARTICIPANT_POOL[(liveFeedPoolCursor + i) % LIVE_PARTICIPANT_POOL.length];
        if (!excludeNames.has(name.toLowerCase())) {
          liveFeedPoolCursor = (liveFeedPoolCursor + i + 1) % LIVE_PARTICIPANT_POOL.length;
          const chances = [1, 2, 2, 3, 4][Math.floor(Math.random() * 5)];
          return { userName: name, ticketId: genUniqueTicketId(), chances, isNew: true };
        }
      }
      const fallback = LIVE_PARTICIPANT_POOL[liveFeedPoolCursor % LIVE_PARTICIPANT_POOL.length];
      liveFeedPoolCursor++;
      return { userName: fallback, ticketId: genUniqueTicketId(), chances: 2, isNew: true };
    }

    function initLiveParticipantsFeed(realParts) {
      _usedTicketSet.clear();
      const realMapped = (realParts || []).map(p => {
        const tid = p.ticketId || genUniqueTicketId();
        _usedTicketSet.add(tid);
        return {
          userName: p.userName || 'EasyPay User',
          ticketId: tid,
          chances: p.chances || [1, 2, 3, 4][Math.floor(Math.random() * 4)],
          isNew: false
        };
      });

      const spacedReal = spaceOutConsecutiveNames(realMapped);

      if (window.__ldEntriesClosed) {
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
      }, 4500);
    }

    function renderLiveParticipantsFeed() {
      const participantsContainer = document.getElementById('credParticipantsContainer');
      const liveCountEl = document.getElementById('credLiveCount');
      if (liveCountEl) liveCountEl.innerHTML = '<i class="fa-solid fa-users"></i> ' + formatKCount(liveFeedTotalCounter) + ' Entered';
      if (!participantsContainer) return;

      if (window.__ldEntriesClosed && liveFeedEntries.length === 0) {
        participantsContainer.innerHTML = '<div style="text-align:center;padding:18px 12px;color:#64748B;font-size:12px;background:#F8FAFC;border-radius:12px;border:1px dashed #CBD5E1;">Entries are currently closed for this draw.</div>';
        return;
      }
      participantsContainer.innerHTML = liveFeedEntries.map(p => {
        const name = p.userName || 'User';
        const initials = name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
        const ch = Number(p.chances || 1);
        const chLabel = ch + (ch === 1 ? ' Chance' : ' Chances');
        return \`
          <div style="background: \${p.isNew ? '#FFF8F5' : '#F8FAFC'}; border: 1px solid \${p.isNew ? '#FED7AA' : '#E2E8F0'}; border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; transition: all 0.25s ease;">
            <div style="display: flex; align-items: center; gap: 10px; min-width: 0;">
              <div style="width: 36px; height: 36px; border-radius: 50%; background: linear-gradient(135deg, #FF5722 0%, #FF7043 100%); color: #FFFFFF; font-size: 12px; font-weight: 800; display: flex; align-items: center; justify-content: center; flex-shrink: 0;">\${initials}</div>
              <div style="min-width: 0;">
                <div style="font-size: 13.5px; font-weight: 800; color: #0F172A; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">\${name}</div>
                <div style="font-size: 11px; font-weight: 600; color: #475569; margin-top: 1px;">Ticket #\${p.ticketId} • \${p.isNew ? 'Just Entered' : 'Enrolled'}</div>
              </div>
            </div>
            <span style="font-size: 10.5px; font-weight: 800; color: \${p.isNew ? '#047857' : '#EA580C'}; background: \${p.isNew ? '#DCFCE7' : '#FFF3E0'}; border: 1px solid \${p.isNew ? '#86EFAC' : '#FED7AA'}; padding: 4px 9px; border-radius: 999px; flex-shrink: 0;">\${p.isNew ? 'JUST IN • ' + chLabel : chLabel}</span>
          </div>
        \`;
      }).join('');
    }`,
  'Realistic 4.5K+ count, 10 rotating unique-spaced rows, unique ticket IDs, random 1-4 chances'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V76 FINAL POLISH APPLIED OK. Scripts validated:', scripts.length);
