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

app = mustReplace(
  app,
  `  <!-- 1. Native Animated Ekta Pay Splash Screen -->
  <div class="ep-auth-fullscreen active" id="epSplashScreen" style="position: fixed; inset: 0; background: linear-gradient(180deg, #FFFBF7 0%, #FFFFFF 48%, #FFF2E6 100%); z-index: 999999; display: flex; flex-direction: column; justify-content: space-between; align-items: center; overflow: hidden; box-sizing: border-box;" onclick="goToEasyPayLogin()">
    <style>
      @keyframes epEktaLogoPop { 0% { opacity: 0; transform: scale(0.72) translateY(14px); } 70% { opacity: 1; transform: scale(1.04) translateY(-2px); } 100% { opacity: 1; transform: scale(1) translateY(0); } }
      @keyframes epWaveRise { 0% { opacity: 0; transform: translateY(28px); } 100% { opacity: 1; transform: translateY(0); } }
      @keyframes epBarGrow { 0% { transform: scaleY(0); } 100% { transform: scaleY(1); } }
      .ep-ekta-logo-anim { animation: epEktaLogoPop 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      .ep-ekta-bottom-wave { animation: epWaveRise 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    </style>

    <!-- Top-Left Flowing Orange Ribbon Accent -->
    <svg viewBox="0 0 220 140" style="position: absolute; top: 0; left: 0; width: 200px; height: auto; pointer-events: none; opacity: 0.92;" fill="none">
      <defs>
        <linearGradient id="epTopRibbonGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FF5722"/>
          <stop offset="100%" stop-color="#FF9800" stop-opacity="0.15"/>
        </linearGradient>
      </defs>
      <path d="M0 0 H170 C115 38 65 78 0 125 Z" fill="url(#epTopRibbonGrad)"/>
      <path d="M0 0 H105 C62 32 32 62 0 92 Z" fill="#E64A19" opacity="0.65"/>
    </svg>

    <div style="height: 36px;"></div>

    <!-- Center Brand Mark + Typed "Ekta Pay" + Typed "Invest • Transact • Grow" -->
    <div style="position: relative; z-index: 3; text-align: center; padding: 0 24px; display: flex; flex-direction: column; align-items: center;">
      <div class="ep-ekta-logo-anim" style="width: 112px; height: 96px; display: flex; align-items: center; justify-content: center; margin-bottom: 10px;">
        <svg viewBox="0 0 120 105" style="width: 100%; height: 100%; filter: drop-shadow(0 10px 20px rgba(255,87,34,0.22));" fill="none">
          <defs>
            <linearGradient id="epMarkGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FF9800"/>
              <stop offset="55%" stop-color="#FF5722"/>
              <stop offset="100%" stop-color="#E64A19"/>
            </linearGradient>
          </defs>
          <!-- Stylized E Body -->
          <path d="M26 20 C26 14 31 10 38 10 H82 C87 10 90 14 88 19 L84 29 C83 32 80 34 76 34 H46 L42 46 H70 C74 46 77 49 75 54 L72 62 C71 65 68 67 64 67 H38 L34 78 H76 C80 78 82 81 80 86 L77 93 C76 96 73 98 68 98 H26 C18 98 14 92 16 84 L26 20 Z" fill="url(#epMarkGrad)"/>
          <!-- 3 Rising Growth Bars inside lower right -->
          <rect x="46" y="75" width="7" height="12" rx="2" fill="#FFFFFF" opacity="0.95"/>
          <rect x="57" y="69" width="7" height="18" rx="2" fill="#FFFFFF" opacity="0.95"/>
          <rect x="68" y="62" width="7" height="25" rx="2" fill="#FFFFFF" opacity="0.95"/>
          <!-- Upward Swoosh Arrow -->
          <path d="M10 74 C32 84 72 64 102 18" stroke="#FF6D00" stroke-width="5.5" stroke-linecap="round"/>
          <path d="M91 18 L107 10 L106 27 Z" fill="#FF6D00"/>
        </svg>
      </div>

      <div style="font-family: var(--font-heading); font-size: 36px; font-weight: 900; letter-spacing: -0.8px; line-height: 1.1; min-height: 42px;">
        <span id="epTypewriterText" style="color: #0F172A;"></span><span id="epTypewriterPay" style="color: #FF5722;"></span><span class="ep-typewriter-cursor" style="background:#FF5722;"></span>
      </div>

      <div id="epTaglineType" style="font-size: 13px; font-weight: 700; color: #334155; letter-spacing: 0.6px; margin-top: 8px; min-height: 20px;"></div>
    </div>

    <!-- Bottom Rising Growth Bars + Flowing Orange Waves -->
    <div class="ep-ekta-bottom-wave" style="position: relative; width: 100%; max-width: 480px; height: 175px; pointer-events: none;">
      <svg viewBox="0 0 400 175" preserveAspectRatio="none" style="width: 100%; height: 100%; display: block;" fill="none">
        <defs>
          <linearGradient id="epBottomWave1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FF9800" stop-opacity="0.35"/>
            <stop offset="100%" stop-color="#FF5722" stop-opacity="0.88"/>
          </linearGradient>
          <linearGradient id="epBottomWave2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#FF7043" stop-opacity="0.9"/>
            <stop offset="100%" stop-color="#E64A19"/>
          </linearGradient>
          <linearGradient id="epBarColGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FF6D00" stop-opacity="0.62"/>
            <stop offset="100%" stop-color="#FF5722" stop-opacity="0.08"/>
          </linearGradient>
        </defs>
        <!-- Soft Rising Bar Chart Silhouettes -->
        <rect x="82"  y="108" width="18" height="58" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="112" y="96"  width="18" height="70" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="142" y="84"  width="18" height="82" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="172" y="72"  width="18" height="94" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="202" y="58"  width="18" height="108" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="232" y="44"  width="18" height="122" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="262" y="30"  width="18" height="136" rx="4" fill="url(#epBarColGrad)"/>
        <!-- Rising Growth Arrow -->
        <path d="M55 135 C140 120 225 75 298 16" stroke="#FF6D00" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
        <path d="M284 14 L305 8 L301 29 Z" fill="#FF6D00" opacity="0.9"/>
        <!-- Flowing Bottom Orange Waves -->
        <path d="M0 132 C105 95 215 155 400 92 L400 175 L0 175 Z" fill="url(#epBottomWave1)"/>
        <path d="M0 148 C135 170 255 112 400 138 L400 175 L0 175 Z" fill="url(#epBottomWave2)"/>
      </svg>
    </div>
  </div>`,
  `  <!-- 1. Native Full-Width Ekta Pay Splash Screen (Exact Cropped E Mark + Full-Width Growth Wave) -->
  <div class="ep-auth-fullscreen active" id="epSplashScreen" style="position: fixed; inset: 0; width: 100vw; height: 100dvh; background: linear-gradient(180deg, #FFFBF7 0%, #FFFFFF 52%, #FFF1E6 100%); z-index: 999999; display: flex; flex-direction: column; justify-content: space-between; align-items: center; overflow: hidden; box-sizing: border-box;" onclick="goToEasyPayLogin()">
    <style>
      @keyframes epSplashFadeUp { 0% { opacity: 0; transform: translateY(14px); } 100% { opacity: 1; transform: translateY(0); } }
      @keyframes epArcDraw { 0% { opacity: 0; transform: scaleX(0.3); } 100% { opacity: 1; transform: scaleX(1); } }
      @keyframes epBarsSlideUp { 0% { opacity: 0; transform: translateY(24px); } 100% { opacity: 1; transform: translateY(0); } }
      .ep-splash-fade { opacity: 0; animation: epSplashFadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      .ep-splash-arc { opacity: 0; animation: epArcDraw 0.6s 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; transform-origin: center; }
      .ep-splash-bars-anim { animation: epBarsSlideUp 0.75s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    </style>

    <!-- Top-Left Flowing Orange Ribbon Accent -->
    <svg viewBox="0 0 220 140" style="position: absolute; top: 0; left: 0; width: min(48vw, 220px); height: auto; pointer-events: none; opacity: 0.92;" fill="none">
      <defs>
        <linearGradient id="epTopRibbonGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#FF5722"/>
          <stop offset="100%" stop-color="#FF9800" stop-opacity="0.14"/>
        </linearGradient>
      </defs>
      <path d="M0 0 H175 C118 40 66 80 0 128 Z" fill="url(#epTopRibbonGrad)"/>
      <path d="M0 0 H108 C64 34 34 64 0 94 Z" fill="#E64A19" opacity="0.65"/>
    </svg>

    <div style="height: 28px;"></div>

    <!-- Center: Fixed Official Cropped 'E' Icon + Animated Ekta Pay + Invest • Transact • Grow + Curved Orange Line -->
    <div style="position: relative; z-index: 3; text-align: center; padding: 0 24px; display: flex; flex-direction: column; align-items: center;">
      <img src="/images/ektapay_icon.png" alt="Ekta Pay" style="width: 112px; height: auto; display: block; margin: 0 auto 12px; filter: drop-shadow(0 8px 18px rgba(255, 87, 34, 0.16));" />

      <div class="ep-splash-fade" style="animation-delay: 0.12s; font-family: var(--font-heading); font-size: clamp(32px, 8vw, 40px); font-weight: 900; letter-spacing: -0.7px; line-height: 1.1;">
        <span id="epTypewriterText" style="color: #0F172A;">Ekta </span><span id="epTypewriterPay" style="color: #FF5722;">Pay</span>
      </div>

      <div id="epTaglineType" class="ep-splash-fade" style="animation-delay: 0.25s; font-size: 13.5px; font-weight: 700; color: #334155; letter-spacing: 0.5px; margin-top: 8px;">
        Invest <span style="color: #FF5722; margin: 0 4px;">•</span> Transact <span style="color: #FF5722; margin: 0 4px;">•</span> Grow
      </div>

      <!-- Curved Orange Line Under Tagline -->
      <svg class="ep-splash-arc" viewBox="0 0 220 14" style="width: 210px; height: 12px; margin-top: 6px; display: block;" fill="none">
        <path d="M4 10 Q110 0 216 10" stroke="url(#epTopRibbonGrad)" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M12 10 Q110 1 208 10" stroke="#FF5722" stroke-width="2" stroke-linecap="round"/>
      </svg>
    </div>

    <!-- Full-Width Bottom Rising Growth Bars + Arrow + Flowing Orange Waves -->
    <div class="ep-splash-bars-anim" style="position: relative; width: 100%; height: 175px; pointer-events: none;">
      <!-- Full-width background wave SVG -->
      <svg viewBox="0 0 1200 175" preserveAspectRatio="none" style="position: absolute; inset: 0; width: 100%; height: 100%; display: block;" fill="none">
        <defs>
          <linearGradient id="epBottomWave1" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FF9800" stop-opacity="0.32"/>
            <stop offset="100%" stop-color="#FF5722" stop-opacity="0.86"/>
          </linearGradient>
          <linearGradient id="epBottomWave2" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#FF7043" stop-opacity="0.92"/>
            <stop offset="100%" stop-color="#E64A19"/>
          </linearGradient>
        </defs>
        <path d="M0 124 C320 84 680 156 1200 84 L1200 175 L0 175 Z" fill="url(#epBottomWave1)"/>
        <path d="M0 142 C410 168 780 106 1200 132 L1200 175 L0 175 Z" fill="url(#epBottomWave2)"/>
      </svg>

      <!-- Centered Rising Bars & Upward Growth Arrow -->
      <svg viewBox="0 0 360 175" style="position: relative; z-index: 2; width: min(100%, 420px); height: 100%; margin: 0 auto; display: block;" fill="none">
        <defs>
          <linearGradient id="epBarColGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FF6D00" stop-opacity="0.65"/>
            <stop offset="100%" stop-color="#FF5722" stop-opacity="0.1"/>
          </linearGradient>
        </defs>
        <rect x="64"  y="108" width="18" height="58" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="94"  y="96"  width="18" height="70" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="124" y="84"  width="18" height="82" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="154" y="72"  width="18" height="94" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="184" y="58"  width="18" height="108" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="214" y="44"  width="18" height="122" rx="4" fill="url(#epBarColGrad)"/>
        <rect x="244" y="30"  width="18" height="136" rx="4" fill="url(#epBarColGrad)"/>
        <path d="M36 135 C120 120 205 75 280 16" stroke="#FF6D00" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
        <path d="M266 14 L287 8 L283 29 Z" fill="#FF6D00" opacity="0.92"/>
      </svg>
    </div>
  </div>`,
  'Full-width Ekta Pay splash screen with exact cropped E icon and curved orange arc'
);

// Replace typewriter JS so text never gets cut off mid-word
app = mustReplace(
  app,
  `      const target = document.getElementById('epTypewriterText');
      const targetPay = document.getElementById('epTypewriterPay');
      const taglineEl = document.getElementById('epTaglineType');
      if (target) {
        target.innerText = '';
        if (targetPay) targetPay.innerText = '';
        if (taglineEl) taglineEl.innerText = '';
        const part1 = 'Ekta ';
        const part2 = 'Pay';
        const fullBrand = part1 + part2;
        const tagline = 'Invest • Transact • Grow';
        let i = 0;
        let j = 0;
        typewriterInterval = setInterval(() => {
          if (i < fullBrand.length) {
            if (i < part1.length) target.innerText += fullBrand.charAt(i);
            else if (targetPay) targetPay.innerText += fullBrand.charAt(i);
            i++;
          } else if (j < tagline.length) {
            if (taglineEl) taglineEl.innerText += tagline.charAt(j);
            j++;
          } else {
            clearInterval(typewriterInterval);
            typewriterInterval = null;
            setTimeout(() => {
              const sp = document.getElementById('epSplashScreen');
              if (sp && (sp.classList.contains('active') || sp.style.display === 'flex')) {
                finishEasyPaySplash();
              }
            }, 650);
          }
        }, 58);
      }

      // Safety watchdog: advance smoothly after 2.6 seconds
      setTimeout(() => {
        const sp = document.getElementById('epSplashScreen');
        const login = document.getElementById('epLoginScreen');
        if (sp && (sp.classList.contains('active') || sp.style.display === 'flex')) {
          if (login && !login.classList.contains('active')) {
            finishEasyPaySplash();
          }
        }
      }, 2600);`,
  `      // Advance cleanly after 2.2 seconds once full Ekta Pay + Invest • Transact • Grow + arc animation completes
      setTimeout(() => {
        const sp = document.getElementById('epSplashScreen');
        const login = document.getElementById('epLoginScreen');
        if (sp && (sp.classList.contains('active') || sp.style.display === 'flex')) {
          if (login && !login.classList.contains('active')) {
            finishEasyPaySplash();
          }
        }
      }, 2200);`,
  'Clean 2.2s splash timing without mid-word truncation'
);

fs.writeFileSync(appPath, app, 'utf8');
fs.writeFileSync(indexPath, app, 'utf8');

const scripts = [...app.matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
scripts.forEach((code, idx) => {
  new vm.Script(code, { filename: 'app.html#script_' + idx });
});
console.log('V78 SPLASH SCREEN APPLIED OK. Scripts validated:', scripts.length);
