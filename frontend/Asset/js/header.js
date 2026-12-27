(() => {
  const old = document.querySelector('body > header');
  const host = document.createElement('div');
  old ? old.replaceWith(host) : document.body.prepend(host);
  // Shadow DOM keeps page CSS (including styles.css) out of the header
  // Same font, edge spacing and scrollbar space on every page
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;700&display=swap">');
  document.documentElement.style.scrollbarGutter = 'stable';
  document.body.style.margin = '0';
  const root = host.attachShadow({ mode: 'open' });
  const admin = (localStorage.getItem('userRole') || '').toLowerCase() === 'admin';
  const here = (location.pathname.split('/').pop() || '').toLowerCase();
  const links = [['summary.html','Summary'],['Comments.html','Comments'],['upload.html','Upload',1],
    ['Analytics.html','Analytics',1],['users.html','Manage Users',1],['archive.html','Archive',1]]
    .filter(l => admin || !l[2])
    .map(([url, label]) => `<a href="${url}"${url.toLowerCase() === here ? ' class="on" aria-current="page"' : ''}>${label}</a>`).join('');
  root.innerHTML = `<style>
    :host{all:initial;display:block}
    *{margin:0;padding:0;box-sizing:border-box;font-family:Inter,Arial,sans-serif}
    header{display:flex;align-items:center;justify-content:space-between;flex-wrap:nowrap;white-space:nowrap;gap:16px;height:88px;padding:0 32px;color:#fff;background:linear-gradient(100deg,#123a48,#111a2e 30%,#161a30 70%,#5c1a2a)}
    div{display:flex;align-items:center;gap:12px}
    img{height:50px;width:auto}
    h1{font-size:22px}
    nav{display:flex;min-width:0;overflow-x:auto;gap:4px;padding:6px;border-radius:12px;background:#ffffff12}
    a{color:#c5cbdc;text-decoration:none;font-size:15px;font-weight:500;padding:9px 14px;border-radius:8px;transition:background .25s,color .25s}
    a:hover{background:#ffffff18;color:#fff}
    a.on{background:#7c1626;color:#fff}
    b{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;font-size:14px;background:#3f0d12}
    button{border:0;border-radius:8px;padding:9px 16px;font-size:15px;color:#fff;background:#7c1626;cursor:pointer}
    :focus-visible{outline:2px solid #fff;outline-offset:2px}
    @media (max-width:1250px){header{padding:0 16px;gap:10px}h1{font-size:16px}a{font-size:13px;padding:8px 9px}img{height:40px}}
    @media (max-width:850px){h1{display:none}}
    @media print{header{display:none}}
  </style>
  <header>
    <div><img src="Asset/JPG/gfislogo.png" alt="logo"><h1>Faculty Evaluation Portal</h1></div>
    <nav>${links}</nav>
    <div><b>SE</b><a href="password.html" title="Change Password">⚙️</a><button>Logout</button></div>
  </header>`;
  root.querySelector('button').onclick = () => { localStorage.clear(); location.href = 'index.html'; };
})();
