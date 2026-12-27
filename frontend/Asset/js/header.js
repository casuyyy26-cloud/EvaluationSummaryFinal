(() => {
  const old = document.querySelector('body > header');
  const host = document.createElement('div');
  old ? old.replaceWith(host) : document.body.prepend(host);
  // Shadow DOM keeps page CSS out of the header. Colour tokens from theme.css still reach it.
  const root = host.attachShadow({ mode: 'open' });
  const admin = (localStorage.getItem('userRole') || '').toLowerCase() === 'admin';
  const email = localStorage.getItem('userEmail') || '';
  const here = (location.pathname.split('/').pop() || '').toLowerCase();
  // The About page is public. Visitors get a login button there instead of the portal's pages.
  const guest = here === 'about.html' && !localStorage.getItem('userRole');
  const links = guest ? '' : [['summary.html','Summary'],['Comments.html','Comments'],['upload.html','Upload',1],
    ['Analytics.html','Analytics',1],['users.html','Manage Users',1],['archive.html','Archive',1]]
    .filter(l => admin || !l[2])
    .map(([url, label]) => `<a href="${url}"${url.toLowerCase() === here ? ' class="on" aria-current="page"' : ''}><span>${label}</span></a>`).join('');
  const { icons } = ui;
  root.innerHTML = `<style>
    :host{all:initial;display:block;position:relative;z-index:100}
    *{margin:0;padding:0;box-sizing:border-box;font-family:var(--font)}
    header{display:flex;align-items:center;justify-content:space-between;white-space:nowrap;gap:16px;height:88px;padding:0 clamp(16px,4vw,48px);color:var(--head-ink);background:var(--head);border-bottom:var(--head-line);box-shadow:0 4px 16px hsl(var(--shadow)/.16)}
    .side{display:flex;align-items:center;gap:12px}
    img{height:50px;width:auto}
    h1{font-size:20px;font-family:var(--font-head)}
    nav{position:relative;display:flex;gap:4px;padding:6px;border-radius:12px;background:var(--head-tint)}
    nav a{position:relative;display:flex;align-items:center;min-height:44px;color:var(--head-mute);text-decoration:none;font-size:15px;font-weight:500;padding:0 14px;border-radius:8px;transition:color .25s}
    nav a:hover{color:var(--head-ink)}nav a.on{color:var(--head-on)}
    nav span{position:relative}
    .glide{position:absolute;border-radius:8px;background:var(--head-pill);transition:left .42s var(--ease),right .42s var(--ease)}
    .glide.fwd{transition-duration:.6s,.24s}.glide.back{transition-duration:.24s,.6s}
    button{cursor:pointer;border:0;white-space:nowrap}
    svg.i{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .theme{position:relative;width:64px;height:44px;background:none;border-radius:22px}
    .theme::before{content:'';position:absolute;inset:6px 2px;border-radius:16px;background:var(--head-track)}
    .knob{position:absolute;top:9px;left:5px;width:26px;height:26px;border-radius:13px;background:#fff;color:#33201f;display:grid;place-items:center;box-shadow:0 2px 6px hsl(var(--shadow)/.35)}
    [aria-checked=true] .knob{left:33px}
    .knob svg{grid-area:1/1;width:16px;height:16px;transition:opacity .25s,filter .25s,transform .3s}
    [aria-checked=false] .knob svg:last-child,[aria-checked=true] .knob svg:first-child{opacity:0;filter:blur(5px);transform:scale(.4)}
    .round{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-weight:700;color:var(--head-ink);background:var(--head-tint);box-shadow:inset 0 0 0 1px var(--head-track)}
    .round:hover{background:var(--head-track)}
    .login{display:flex;align-items:center;min-height:44px;padding:0 18px;border-radius:10px;font-size:15px;font-weight:600;color:var(--head-on);background:var(--head-pill);text-decoration:none}
    .wrap{position:relative}
    #navBtn{display:none;border-radius:10px}
    .menu{position:absolute;right:0;top:calc(100% + 10px);min-width:220px;padding:6px;border-radius:12px;border:1px solid var(--line);background:var(--surface);box-shadow:0 16px 40px hsl(var(--shadow)/.3);visibility:hidden;opacity:0;transform:scale(.3);transition:transform .28s var(--ease),opacity .16s,visibility .28s}
    .menu.open{visibility:visible;opacity:1;transform:none;transition:transform .28s var(--ease),opacity .16s}
    .menu a,.menu button{display:flex;align-items:center;width:100%;min-height:44px;padding:0 12px;border-radius:8px;background:none;color:var(--ink);font-size:15px;font-weight:500;text-decoration:none}
    .menu a:hover,.menu button:hover{background:var(--hover)}
    .menu a.on{background:var(--brand-soft);color:var(--brand-text);font-weight:700}
    .menu p{padding:8px 12px;font-size:13px;font-weight:500;color:var(--mute);max-width:260px;overflow:hidden;text-overflow:ellipsis}
    :focus-visible{outline:3px solid var(--head-ink);outline-offset:2px}
    .menu :focus-visible{outline-color:var(--focus);outline-offset:-3px}
    @media (max-width:1280px){header{gap:10px}h1{font-size:16px}nav a{font-size:14px;padding:0 10px}img{height:42px}}
    @media (max-width:1040px){nav{display:none}#navBtn{display:grid}h1{font-size:17px}header{height:72px}}
    @media (max-width:480px){h1{font-size:15px;white-space:normal;line-height:1.2}.side{gap:8px}}
    @media (prefers-reduced-motion:reduce){*{transition:none!important}}
    @media print{header{display:none}}
  </style>
  <header>
    <div class="side"><img src="Asset/JPG/gfislogo.png" alt=""><h1>Faculty Evaluation Portal</h1></div>
    ${guest ? '' : `<nav aria-label="Main">${links}</nav>`}
    <div class="side">
      <button class="theme" role="switch" aria-label="Dark mode" aria-checked="${ui.isDark()}"><span class="knob">${icons.sun}${icons.moon}</span></button>
      ${guest ? '<a class="login" href="index.html">Log in</a>' : `<div class="wrap"><button class="round" id="navBtn" aria-label="Pages">${icons.menu}</button><div class="menu" id="navMenu">${links}</div></div>
      <div class="wrap"><button class="round" id="meBtn" aria-label="Account">${(ui.esc(email.slice(0, 2)) || 'SE').toUpperCase()}</button>
        <div class="menu" id="meMenu"><p>${ui.esc(email)}</p><a href="about.html">About the school</a><a href="password.html">Change password</a><button id="guideBtn">Quick guide</button><button id="logout">Log out</button></div></div>`}
    </div>
  </header>`;
  const $ = s => root.querySelector(s);
  if (!guest) {
    ui.menu($('#navBtn'), $('#navMenu'));
    ui.menu($('#meBtn'), $('#meMenu'));
    $('#logout').onclick = ui.logout;
  }

  // The guide's code loads only when it is needed
  let guide;
  const loadGuide = () => guide ??= new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = 'Asset/js/guide.js';
    s.onload = () => done(window.guide);
    s.onerror = () => { guide = null; fail(new Error('guide.js did not load')); };
    document.head.append(s);
  });
  if (!guest) $('#guideBtn').onclick = () => loadGuide().then(g => g.open($('#meBtn'))).catch(() => ui.toast('The guide did not load. Refresh and try again.', 'error'));
  // Set by the login page, so it opens once per login and not on every page
  if (!guest && sessionStorage.getItem('justLoggedIn')) {
    sessionStorage.removeItem('justLoggedIn');
    Promise.all([loadGuide(), ui.wait(450)]).then(([g]) => { if (g.wanted()) g.open($('#meBtn'), true); }).catch(console.error);
  }

  const theme = $('.theme');
  theme.onclick = () => ui.toggleTheme(theme);
  addEventListener('themechange', () => {
    const on = ui.isDark();
    theme.setAttribute('aria-checked', on);
    if (ui.calm.matches) return;
    // Stretches on the way, then lands round
    const a = on ? 5 : 33, b = on ? 33 : 5, mid = 5;
    $('.knob').animate([{ left: a + 'px', width: '26px' }, { left: (on ? mid + 4 : mid) + 'px', width: '46px', offset: .45 },
      { left: b + (on ? 2 : -1) + 'px', width: '23px', offset: .8 }, { left: b + 'px', width: '26px' }], { duration: 420, easing: 'ease-out' });
  });

  if (guest) return;
  // The pill starts where it sat on the previous page and glides to this one
  const nav = $('nav');
  let from;
  try { from = JSON.parse(sessionStorage.getItem('nav')); } catch (e) { /* no saved spot */ }
  const place = start => {
    if (!nav.offsetWidth || !nav.querySelector('.on')) return;
    ui.glide(nav, start);
    sessionStorage.setItem('nav', JSON.stringify(nav._glide));
  };
  place(from);
  document.fonts?.ready.then(() => place());
  addEventListener('resize', () => place());
})();
