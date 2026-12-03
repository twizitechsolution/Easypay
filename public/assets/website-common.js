/* Shared Navigation, Footer, Slider & Interactive Helpers for Ekta Pay Private Limited */
(function () {
  const path = window.location.pathname.toLowerCase();
  const isHome = path === '/' || path === '/home' || path === '/website.html';
  const isAbout = path.startsWith('/about');
  const isServices = path.startsWith('/services');
  const isPlatform = path.startsWith('/platform');
  const isContact = path.startsWith('/contact');

  const logoSvg = `
    <span class="ep-brand-badge" aria-hidden="true">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
        <path d="M5 6.5C5 5.67 5.67 5 6.5 5H17.5C18.33 5 19 5.67 19 6.5C19 7.33 18.33 8 17.5 8H8.5V10.5H15.5C16.33 10.5 17 11.17 17 12C17 12.83 16.33 13.5 15.5 13.5H8.5V16H17.5C18.33 16 19 16.67 19 17.5C19 18.33 18.33 19 17.5 19H6.5C5.67 19 5 18.33 5 17.5V6.5Z" fill="#FFFFFF"/>
      </svg>
    </span>`;

  const loginIconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>`;

  const navHost = document.getElementById('epSiteHeader');
  if (navHost) {
    navHost.innerHTML = `
      <header class="ep-nav-wrap">
        <div class="ep-container ep-nav">
          <a href="/" class="ep-brand" aria-label="Ekta Pay Private Limited Home">
            ${logoSvg}
            <span style="display:flex;flex-direction:column;line-height:1.05;">
              <span>Ekta <span style="color:#FF5722;">Pay</span></span>
              <span style="font-size:9.5px;font-weight:700;color:#64748B;letter-spacing:0.6px;text-transform:uppercase;">Private Limited</span>
            </span>
          </a>

          <nav class="ep-nav-links" aria-label="Primary Navigation">
            <a href="/" class="${isHome ? 'active' : ''}">Home</a>
            <a href="/about" class="${isAbout ? 'active' : ''}">About Us</a>
            <a href="/services" class="${isServices ? 'active' : ''}">Services</a>
            <a href="/platform" class="${isPlatform ? 'active' : ''}">Digital App</a>
            <a href="/contact" class="${isContact ? 'active' : ''}">Contact Us</a>
          </nav>

          <div class="ep-nav-actions">
            <a href="/app" class="ep-btn ep-btn-primary">
              ${loginIconSvg}
              <span>Login / Sign-up</span>
            </a>
            <button type="button" class="ep-hamburger" id="epMenuBtn" aria-label="Toggle Menu">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
            </button>
          </div>
        </div>
        <div class="ep-mobile-menu" id="epMobileMenu">
          <a href="/" class="${isHome ? 'active' : ''}">Home</a>
          <a href="/about" class="${isAbout ? 'active' : ''}">About Us</a>
          <a href="/services" class="${isServices ? 'active' : ''}">Services</a>
          <a href="/platform" class="${isPlatform ? 'active' : ''}">Digital App</a>
          <a href="/contact" class="${isContact ? 'active' : ''}">Contact Us</a>
          <a href="/app" class="ep-btn ep-btn-primary" style="margin-top:6px;">${loginIconSvg} <span>Login / Sign-up</span></a>
        </div>
      </header>
    `;
    const btn = document.getElementById('epMenuBtn');
    const menu = document.getElementById('epMobileMenu');
    if (btn && menu) {
      btn.addEventListener('click', () => menu.classList.toggle('open'));
    }
  }

  const footHost = document.getElementById('epSiteFooter');
  if (footHost) {
    footHost.innerHTML = `
      <footer class="ep-footer">
        <div class="ep-container">
          <div class="ep-footer-grid">
            <div>
              <a href="/" class="ep-brand" style="color:#FFFFFF; margin-bottom:14px;">
                ${logoSvg}
                <span style="display:flex;flex-direction:column;line-height:1.05;">
                  <span>Ekta <span style="color:#FF7043;">Pay</span></span>
                  <span style="font-size:9.5px;font-weight:700;color:#94A3B8;letter-spacing:0.6px;text-transform:uppercase;">Private Limited</span>
                </span>
              </a>
              <p style="font-size:14px; color:#94A3B8; margin:0 0 12px; max-width:310px;">
                <strong style="color:#FFFFFF;">Building Trust. Creating Opportunities.</strong><br>
                Your Trusted Partner for Growth and Success across Wealth &amp; Fixed-Return Investments, Digital Payments, Real Estate, and Enterprise Services.
              </p>
              <div class="ep-social-row" aria-label="Social Media Links">
                <a href="https://linkedin.com" target="_blank" rel="noopener" class="ep-social-btn" aria-label="LinkedIn">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>
                </a>
                <a href="https://x.com" target="_blank" rel="noopener" class="ep-social-btn" aria-label="X Twitter">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                </a>
                <a href="https://instagram.com" target="_blank" rel="noopener" class="ep-social-btn" aria-label="Instagram">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>
                </a>
                <a href="https://facebook.com" target="_blank" rel="noopener" class="ep-social-btn" aria-label="Facebook">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4z"/></svg>
                </a>
                <a href="https://youtube.com" target="_blank" rel="noopener" class="ep-social-btn" aria-label="YouTube">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
                </a>
              </div>
            </div>

            <div>
              <h4>Company</h4>
              <ul>
                <li><a href="/">Home</a></li>
                <li><a href="/about">About Ekta Pay</a></li>
                <li><a href="/services">Our Services</a></li>
                <li><a href="/platform">Digital App</a></li>
                <li><a href="/contact">Contact Us</a></li>
              </ul>
            </div>

            <div>
              <h4>Verticals</h4>
              <ul>
                <li><a href="/services#consultancy">Investment &amp; Business Consultancy</a></li>
                <li><a href="/services#realestate">Real Estate Services</a></li>
                <li><a href="/services#project">Project Management</a></li>
                <li><a href="/services#manpower">Labour &amp; Manpower</a></li>
                <li><a href="/app">Recharges, Bills &amp; Fixed Returns</a></li>
              </ul>
            </div>

            <div>
              <h4>Corporate Office</h4>
              <ul>
                <li><strong>Ekta Pay Private Limited</strong></li>
                <li>Corporate Business Tower, India</li>
                <li>Phone: <a href="tel:+919876548808">+91 98765 48808</a></li>
                <li>Email: <a href="mailto:support@champwars.com">support@champwars.com</a></li>
                <li>Web: <a href="https://champwars.com">https://champwars.com</a></li>
              </ul>
            </div>
          </div>
          <div class="ep-footer-bottom">
            <span>© ${new Date().getFullYear()} Ekta Pay Private Limited. All rights reserved.</span>
            <span>Integrity • Transparency • Trust • Quality • Commitment</span>
          </div>
        </div>
      </footer>
    `;
  }

  // Home Page Showcase Slider
  const slides = document.querySelectorAll('.ep-slide');
  const dots = document.querySelectorAll('.ep-slider-dot');
  if (slides.length && dots.length) {
    let cur = 0;
    const showSlide = (idx) => {
      cur = (idx + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('active', i === cur));
      dots.forEach((d, i) => d.classList.toggle('active', i === cur));
    };
    dots.forEach((d, i) => d.addEventListener('click', () => showSlide(i)));
    setInterval(() => showSlide(cur + 1), 5000);
  }
})();
