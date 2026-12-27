// Shared interactions for every page. Load it in <head> so the saved theme applies before the first paint.
window.ui = (() => {
const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const store = (key, value) => {
  try { return value === undefined ? localStorage.getItem(key) : localStorage.setItem(key, value); } catch (e) { return null; }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wait = ms => new Promise(r => setTimeout(r, ms));
const EASE = 'cubic-bezier(.22,1,.36,1)';
const icon = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const icons = {
  search: icon('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
  close: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  eye: icon('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: icon('<path d="M4 4l16 16M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3 3.7M6.5 7A18 18 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-.9"/>'),
  sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M19 5l-1.4 1.4M6.400 17.6 5 19"/>'),
  moon: icon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'),
  more: icon('<path d="m14 6-6 6 6 6"/>'),
  menu: icon('<path d="M4 7h16M4 12h16M4 17h16"/>'),
  down: icon('<path d="m6 9 6 6 6-6"/>'),
  grip: icon('<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>')
};

// ---------- Theme ----------
if (store('theme') === 'dark') root.dataset.theme = 'dark';
const isDark = () => root.dataset.theme === 'dark';
function setTheme(dark) {
  dark ? root.dataset.theme = 'dark' : delete root.dataset.theme;
  store('theme', dark ? 'dark' : 'light');
  dispatchEvent(new Event('themechange'));
}
function toggleTheme(from) {
  const next = !isDark();
  if (!document.startViewTransition || calm.matches) return setTheme(next);
  const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  // An uneven edge that spreads like ink. The smallest bump still clears the far corner at the end.
  const bumps = Array.from({ length: 48 }, (_, i) => 1 + .07 * Math.sin(i / 48 * Math.PI * 2 * 5 + x) + .05 * Math.sin(i / 48 * Math.PI * 2 * 9));
  const blob = size => `polygon(${bumps.map((b, i) => {
    const a = i / 48 * Math.PI * 2;
    return `${(x + Math.cos(a) * b * size).toFixed(1)}px ${(y + Math.sin(a) * b * size).toFixed(1)}px`;
  }).join(',')})`;
  root.classList.add('theming');
  const change = document.startViewTransition(() => setTheme(next));
  change.ready.then(() => root.animate({ clipPath: [blob(0), blob(reach * 1.2)] },
    { duration: 650, easing: 'cubic-bezier(.5,0,.3,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {});
  change.finished.finally(() => root.classList.remove('theming'));
}

// ---------- Frequency of use: full motion at first, quicker after 3 visits, none after 10 ----------
const pace = (() => {
  let seen = {};
  try { seen = JSON.parse(store('seen')) || {}; } catch (e) { /* start again */ }
  const page = location.pathname.split('/').pop().toLowerCase() || 'index.html';
  const n = seen[page] = (seen[page] || 0) + 1;
  store('seen', JSON.stringify(seen));
  return n <= 3 ? 1 : n <= 10 ? .5 : 0;
})();
root.style.setProperty('--pace', pace);

// If the computer can't hold 24 frames a second, drop the costly effects
addEventListener('load', () => setTimeout(() => {
  let n = 0, start;
  requestAnimationFrame(function tick(t) {
    start ??= t;
    if (n++ < 20) return requestAnimationFrame(tick);
    if (!document.hidden && 20000 / (t - start) < 24) root.classList.add('lite');
  });
}, 900));

// ---------- Text ----------
function odo(el, text) {
  text = String(text);
  if (el._odo === text) return;
  const old = el.querySelectorAll('.odo i span'), digits = [...text].filter(c => /\d/.test(c)).length;
  el._odo = text;
  if (old.length === digits && el._shape === text.replace(/\d/g, '0')) {
    el.querySelector('.sr').textContent = text;
    const d = text.match(/\d/g) || [];
    old.forEach((s, i) => s.style.setProperty('--d', d[i]));
    return;
  }
  // Line columns up from the right so a digit rolls on from the value it already shows
  const last = [...old].map(s => s.style.getPropertyValue('--d'));
  let k = digits;
  const start = {};
  for (let i = 0; i < digits; i++) start[i] = last[last.length - k--] ?? 0;
  el._shape = text.replace(/\d/g, '0');
  let n = 0;
  el.innerHTML = `<span class="sr">${esc(text)}</span><span class="odo" aria-hidden="true">${[...text].map(c => /\d/.test(c)
    ? `<i><span data-d="${c}" style="--d:${start[n++]}">${'0123456789'.replace(/./g, '<b>$&</b>')}</span></i>` : esc(c)).join('')}</span>`;
  el.offsetWidth;
  el.querySelectorAll('[data-d]').forEach(s => s.style.setProperty('--d', s.dataset.d));
}

function decode(el) {
  if (!el || pace < 1 || calm.matches) return;
  const text = el.textContent, pool = 'abcdefghikmnoprstuvxyz', start = performance.now(), time = 650;
  el.innerHTML = `<span class="sr">${esc(text)}</span><span aria-hidden="true"></span>`;
  const out = el.lastChild;
  requestAnimationFrame(function tick(now) {
    const done = Math.floor((now - start) / time * text.length);
    if (done >= text.length) { el.textContent = text; return; }
    out.textContent = [...text].map((c, i) => i < done || !/[a-z]/i.test(c) ? c : pool[Math.random() * pool.length | 0]).join('');
    requestAnimationFrame(tick);
  });
}

// ---------- Loading ----------
const skeleton = (rows = 3, height = 44) => Array.from({ length: rows }, () => `<span class="sk" style="height:${height}px;margin:10px 0"></span>`).join('');
// Replaces a skeleton. The shimmer band passes over once and leaves the content behind it.
function handoff(el, fill) {
  if (!el.querySelector('.sk') || calm.matches) return fill();
  const ghost = document.createElement('div');
  ghost.className = 'ghost ' + el.className;
  ghost.setAttribute('aria-hidden', 'true');
  ghost.innerHTML = el.innerHTML;
  ghost.style.cssText = `left:${el.offsetLeft}px;top:${el.offsetTop}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;margin:0`;
  fill();
  el.after(ghost);
  el.classList.add('handoff');
  setTimeout(() => { ghost.remove(); el.classList.remove('handoff'); }, 720);
}

// ---------- Toasts ----------
let pile;
function layout() {
  const open = pile.matches(':hover, :focus-within');
  let up = 0;
  [...pile.children].reverse().filter(t => !t._gone).forEach((t, i) => {
    t.style.zIndex = 100 - i;
    t.style.transform = open ? `translateY(${-up}px)` : `translateY(${-i * 11}px) scale(${1 - i * .05})`;
    t.style.opacity = open || i < 3 ? 1 : 0;
    t.style.pointerEvents = open || !i ? '' : 'none';
    up += t.offsetHeight + 8;
  });
  // The hit area covers the open pile, so it doesn't snap shut between two toasts
  pile.style.height = (open ? up : pile.lastElementChild ? pile.lastElementChild.offsetHeight : 0) + 'px';
}
function toast(text, type = 'success', action) {
  if (!pile) {
    pile = document.createElement('div');
    pile.className = 'toasts';
    pile.setAttribute('role', 'status');
    document.body.append(pile);
    ['pointerenter', 'pointerleave', 'focusin', 'focusout'].forEach(e => pile.addEventListener(e, () => setTimeout(layout)));
  }
  const t = document.createElement('div');
  t.className = type === 'error' ? 'toast error' : 'toast';
  t.innerHTML = `<span>${type === 'error' ? '<b>Error:</b> ' : ''}${esc(text)}</span>${action ? `<button data-do>${esc(action.label)}</button>` : ''}<button aria-label="Dismiss">${icons.close}</button>`;
  t.style.transform = 'translateY(120%)';
  pile.append(t);
  const close = () => {
    if (t._gone) return;
    t._gone = true;
    t.style.transform += ' translateX(40px)';
    t.style.opacity = 0;
    layout();
    setTimeout(() => { t.remove(); layout(); }, 300);
  };
  t.lastChild.onclick = close;
  if (action) t.querySelector('[data-do]').onclick = () => { close(); action.run(); };
  t.offsetWidth;
  layout();
  let left = type === 'error' ? 9 : action ? 8 : 5;
  const timer = setInterval(() => {
    if (t._gone) return clearInterval(timer);
    if (!pile.matches(':hover, :focus-within') && --left <= 0) close();
  }, 1000);
}

// ---------- Success ----------
const tick = '<svg class="tick" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="26" pathLength="1" transform="rotate(-90 30 30)"/><path d="m19 31 8 8 15-17" pathLength="1"/></svg>';
// Covers a panel with a drawn tick, holds long enough to register, then hands the panel back
async function success(panel, title, detail = '', hold = 1700) {
  const s = document.createElement('div');
  s.className = 'success';
  s.setAttribute('role', 'status');
  s.innerHTML = `${tick}<h3>${esc(title)}</h3><p class="small">${esc(detail)}</p>`;
  panel.append(s);
  await wait(hold);
  s.classList.add('out');
  setTimeout(() => s.remove(), 320);
}

// ---------- Buttons ----------
const label = btn => btn.querySelector('.lbl') || (() => {
  const s = document.createElement('span');
  s.className = 'lbl';
  s.append(...btn.childNodes);
  btn.append(s);
  return s;
})();

// progress(btn).set(0 to 1), .wait() for work with no known length, .done('Saved'), .reset()
// .seen() resolves once the bar has been up long enough to read, so quick saves don't flicker
function progress(btn) {
  const lbl = label(btn), text = lbl.innerHTML, start = performance.now();
  const seen = () => wait(calm.matches ? 0 : Math.max(0, 420 - (performance.now() - start)));
  btn.setAttribute('aria-busy', 'true');
  btn.style.setProperty('--p', 0);
  btn.dataset.bar = 'run';
  const reset = () => { delete btn.dataset.bar; btn.removeAttribute('aria-busy'); lbl.innerHTML = text; };
  return {
    set(p) { btn.style.setProperty('--p', p); },
    wait() { btn.dataset.bar = 'wait'; },
    seen,
    async done(word) {
      await seen();
      btn.style.setProperty('--p', 1);
      await wait(calm.matches ? 0 : 250);
      lbl.textContent = word;
      btn.dataset.bar = 'done';
      await wait(900);
      reset();
    },
    reset
  };
}

function hold(btn, run) {
  btn.classList.add('hold');
  label(btn);
  let timer = 0, pressed = false;
  const down = e => {
    if (e.type === 'keydown' && (e.repeat || ![' ', 'Enter'].includes(e.key))) return;
    if (e.button || btn.disabled || timer) return;
    pressed = true;
    btn.classList.add('holding');
    timer = setTimeout(() => { timer = 0; btn.classList.remove('holding'); navigator.vibrate?.(20); run(); }, 900);
  };
  const up = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    btn.classList.remove('holding');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('keydown', down);
  ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(e => btn.addEventListener(e, up));
  btn.addEventListener('contextmenu', e => e.preventDefault());
  // Screen readers send a click with no press before it, so ask in words instead
  btn.addEventListener('click', () => {
    if (!pressed && confirm(`${btn.dataset.ask || btn.textContent.trim()}?`)) run();
    pressed = false;
  });
}

// Magnetic buttons: the button leans toward the cursor and its label leans further
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  let frame = 0;
  document.addEventListener('pointermove', e => {
    if (frame || calm.matches) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      document.querySelectorAll('[data-magnetic]').forEach(b => {
        const r = b.getBoundingClientRect(), [mx, my] = b._lean || [0, 0];
        const dx = e.clientX - (r.left - mx + r.width / 2), dy = e.clientY - (r.top - my + r.height / 2);
        const near = !b.dataset.bar && r.width && Math.abs(dx) < r.width / 2 + 36 && Math.abs(dy) < r.height / 2 + 36;
        const x = near ? Math.max(-9, Math.min(9, dx * .12)) : 0, y = near ? Math.max(-6, Math.min(6, dy * .22)) : 0;
        if (!near && !b._lean) return;
        b._lean = near ? [x, y] : null;
        b.style.translate = `${x}px ${y}px`;
        label(b).style.translate = `${x * .6}px ${y * .6}px`;
        b.style.transition = label(b).style.transition = near ? '' : `translate .45s ${EASE}`;
      });
    });
  });
}

// ---------- Moving pill. Survives re-rendering, and can start from a saved position ----------
function glide(box, from) {
  const on = box.querySelector('.on');
  if (!on) return;
  const to = { left: on.offsetLeft, right: box.clientWidth - on.offsetLeft - on.offsetWidth, top: on.offsetTop, height: on.offsetHeight };
  const was = from || box._glide;
  let p = box.querySelector('.glide');
  const put = v => Object.keys(v).forEach(k => p.style[k] = v[k] + 'px');
  if (!p) {
    p = document.createElement('i');
    p.className = 'glide';
    p.setAttribute('aria-hidden', 'true');
    box.prepend(p);
    put(was || to);
    p.offsetWidth;
  }
  if (was) p.className = 'glide ' + (to.left > was.left ? 'fwd' : 'back');
  put(to);
  box._glide = to;
}

// ---------- Menus ----------
function menu(btn, panel) {
  const items = () => [...panel.querySelectorAll('a,button')];
  const set = open => {
    if (open) {
      const b = btn.getBoundingClientRect(), wrap = panel.offsetParent.getBoundingClientRect();
      panel.style.transformOrigin = `${b.left + b.width / 2 - wrap.left - panel.offsetLeft}px ${b.top + b.height / 2 - wrap.top - panel.offsetTop}px`;
    }
    panel.classList.toggle('open', open);
    btn.classList.toggle('on', open);
    btn.setAttribute('aria-expanded', open);
  };
  btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', e => {
    const open = !panel.classList.contains('open');
    set(open);
    if (open && !e.detail) items()[0]?.focus();
  });
  panel.addEventListener('click', e => { if (e.target.closest('button,a')) set(false); });
  document.addEventListener('pointerdown', e => {
    const path = e.composedPath();
    if (!path.includes(panel) && !path.includes(btn)) set(false);
  });
  panel.parentNode.addEventListener('keydown', e => {
    if (!panel.classList.contains('open')) return;
    if (e.key === 'Escape') { set(false); btn.focus(); }
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const list = items(), at = list.indexOf(panel.getRootNode().activeElement);
    list[(at + step + list.length) % list.length].focus();
  });
}

// ---------- Search. Turns <div class="search" data-label="..."> into an unrolling field ----------
function search(box, run) {
  const name = esc(box.dataset.label);
  box.innerHTML = `<input type="text" placeholder="${name}" aria-label="${name}"><button type="button" aria-label="${name}" aria-expanded="false"><span class="swap">${icons.search}${icons.close}</span></button>`;
  const [input, btn] = box.children;
  const set = open => {
    // The icon swap reads .on from the button, the width from the box
    box.classList.toggle('on', open);
    btn.classList.toggle('on', open);
    btn.setAttribute('aria-expanded', open);
    btn.setAttribute('aria-label', open ? 'Clear and close search' : box.dataset.label);
    if (open) input.focus();
    else if (input.value) { input.value = ''; run(); }
  };
  btn.onclick = () => set(!box.classList.contains('on'));
  input.oninput = run;
  input.onkeydown = e => { if (e.key === 'Escape') { set(false); btn.focus(); } };
  return input;
}
// Escapes text and marks what matched
function highlight(text, q) {
  if (!q) return esc(text);
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  return at < 0 ? esc(text) : `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + q.length))}</mark>${highlight(text.slice(at + q.length), q)}`;
}

// ---------- Rows ----------
// Folds a table row or list item away, then removes it
async function collapse(row) {
  if (!calm.matches) {
    const parts = row.cells ? [...row.cells] : [row], opt = { duration: 340, easing: EASE, fill: 'forwards' };
    const height = row.offsetHeight;
    row.style.pointerEvents = 'none';
    parts.forEach(cell => {
      const inner = document.createElement('div');
      inner.append(...cell.childNodes);
      cell.append(inner);
      inner.style.overflow = 'hidden';
      inner.animate({ height: [inner.offsetHeight + 'px', '0px'], opacity: [1, 0] }, opt);
      cell.animate({ paddingTop: [getComputedStyle(cell).paddingTop, '0px'], paddingBottom: [getComputedStyle(cell).paddingBottom, '0px'] }, opt);
    });
    row.animate({ height: [height + 'px', '0px'], minHeight: [height + 'px', '0px'] }, opt);
    await wait(340);
  }
  row.remove();
}

const rubber = over => Math.sign(over) * 46 * (1 - 1 / (Math.abs(over) * .55 / 46 + 1));

// Swipe a row left to stretch out its action. The .more button does the same with a tap.
function swipe(list, width = 148) {
  let row, x0, y0, base, active;
  const small = matchMedia('(max-width:700px)');
  const at = r => parseFloat(r.style.getPropertyValue('--x')) || 0;
  const settle = (r, x) => { r.style.transition = `--x .38s ${EASE}`; r.style.setProperty('--x', x + 'px'); r.classList.toggle('swiped', x > 0); };
  const shut = except => list.querySelectorAll('.swiped').forEach(r => r !== except && settle(r, 0));
  list.addEventListener('click', e => {
    const more = e.target.closest('.more');
    if (!more) return;
    const r = more.closest('tr');
    shut(r);
    settle(r, at(r) ? 0 : width);
  });
  list.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' || !small.matches || e.target.closest('button')) return;
    row = e.target.closest('tr');
    if (!row || !row.querySelector('.more')) return row = null;
    [x0, y0, base, active] = [e.clientX, e.clientY, at(row), false];
  });
  list.addEventListener('pointermove', e => {
    if (!row) return;
    const dx = x0 - e.clientX;
    if (!active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y0)) return;
      active = true;
      row.setPointerCapture(e.pointerId);
      shut(row);
      row.style.transition = 'none';
    }
    const x = base + dx;
    row.style.setProperty('--x', (x < 0 ? 0 : x > width ? width + rubber(x - width) : x) + 'px');
    row.style.setProperty('--pull', (x < 0 ? -rubber(x) : 0) + 'px');
  });
  const end = () => {
    if (row && active) { row.style.setProperty('--pull', '0px'); settle(row, at(row) > width / 2 ? width : 0); }
    row = null;
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
}

// Copies column names onto cells for the phone layout
function stack(table) {
  const names = [...table.querySelectorAll('th')].map(h => h.textContent);
  table.classList.add('stack');
  table.querySelectorAll('tr').forEach(r => [...r.cells].forEach((c, i) => { if (c.tagName === 'TD' && c.colSpan < 2) c.dataset.label = names[i] || ''; }));
}

// ---------- Dialogs: grow from the button that opened them, keep focus inside ----------
let opener;
function openModal(overlay) {
  opener = document.activeElement;
  const box = overlay.querySelector('.modal');
  if (opener && opener !== document.body) {
    const o = opener.getBoundingClientRect();
    box.style.transformOrigin = `${o.left + o.width / 2 - (innerWidth - box.offsetWidth) / 2}px ${o.top + o.height / 2 - (innerHeight - box.offsetHeight) / 2}px`;
  }
  overlay.classList.add('active');
  overlay.querySelector('button').focus();
}
function closeModal(overlay) {
  if (!overlay.classList.contains('active')) return;
  overlay.classList.remove('active');
  opener?.focus?.();
  overlay.dispatchEvent(new Event('close'));
}
document.addEventListener('keydown', e => {
  const box = document.querySelector('.modal-overlay.active');
  if (!box) return;
  if (e.key === 'Escape') closeModal(box);
  if (e.key !== 'Tab') return;
  const all = [...box.querySelectorAll('button')], edge = e.shiftKey ? all[0] : all.at(-1);
  if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
});
document.addEventListener('pointerdown', e => { if (e.target.matches?.('.modal-overlay.active')) closeModal(e.target); });

function logout() {
  // Keeps the theme and visit counts, removes the sign-in
  localStorage.removeItem('userRole');
  localStorage.removeItem('userEmail');
  localStorage.removeItem('userId');
  location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.eye').forEach(b => {
    const input = document.getElementById(b.dataset.for);
    b.type = 'button';
    b.innerHTML = `<span class="swap">${icons.eye}${icons.eyeOff}</span>`;
    const show = on => {
      input.type = on ? 'text' : 'password';
      b.classList.toggle('on', on);
      b.setAttribute('aria-label', on ? 'Hide password' : 'Show password');
    };
    show(false);
    b.onclick = () => show(input.type === 'password');
  });
  decode(document.querySelector('[data-decode]'));
});

return { esc, icons, wait, calm, pace, isDark, toggleTheme, odo, decode, skeleton, handoff, toast, success, progress, hold, glide, menu, search,
  highlight, collapse, rubber, swipe, stack, openModal, closeModal, logout, EASE };
})();
