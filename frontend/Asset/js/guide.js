// Quick guide. header.js loads it after a login, or from "Quick guide" in the account menu.
// To change what it says, edit the steps below. Each one is [title, text, picture].
window.guide = (() => {
const admin = (localStorage.getItem('userRole') || '').toLowerCase() === 'admin';
const key = `guideOff:${localStorage.getItem('userId') || 'me'}`;

// ---------- Pictures, drawn on a 430 x 240 stage. --i sets the order things arrive in ----------
const glyphs = {
  scores: '<path d="M5 20V12M12 20V4M19 20V9"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4"/>',
  remarks: '<path d="M4 5h16v11H11l-4 4v-4H4zM8 9h8M8 12h5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 2.5-6 6-6s6 2 6 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2 .8 3 2.7 3 5.5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/>',
  box: '<path d="M3 5h18v4H3zM5 9v11h14V9M10 13h4"/>'
};
const glyph = (name, x, y, size) => `<svg class="ln" x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24">${glyphs[name]}</svg>`;
const part = (motion, i, inside) => `<g class="${motion}" style="--i:${i}">${inside}</g>`;
const card = (x, y, w, h, r = 14) => `<rect class="card" x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const line = (x, y, w, h = 7) => `<rect class="soft" x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}"/>`;
const bubble = (x, y, flip) => `<path class="card" transform="translate(${x} ${y})${flip ? ' translate(150 0) scale(-1 1)' : ''}" d="M14 0h122a14 14 0 0 1 14 14v38a14 14 0 0 1-14 14H40L22 82V66h-8A14 14 0 0 1 0 52V14A14 14 0 0 1 14 0z"/>`;

const welcome = names => names.map((name, i) => {
  const x = i < 2 ? 50 : 312, y = i % 2 ? 130 : 42;
  return `<g class="g-fly" style="--i:${i};--fx:${215 - x - 34}px;--fy:${120 - y - 34}px">${card(x, y, 68, 68, 16)}${glyph(name, x + 18, y + 18, 32)}</g>`;
}).join('') + part('g-pop', 0, '<rect class="tile" x="165" y="70" width="100" height="100" rx="24"/><image href="Asset/JPG/gfislogo.png" x="179" y="84" width="72" height="72"/>');

const upload = '<rect class="zone" x="85" y="22" width="260" height="196" rx="18"/>' +
  part('g-drop', 1, card(170, 42, 90, 112, 10) + '<path class="ln" d="M170 66h90M170 88h90M170 110h90M170 132h90M200 42v112M230 42v112"/>') +
  '<rect class="soft" x="125" y="180" width="180" height="10" rx="5"/>' + part('g-grow', 6, '<rect class="fill" x="125" y="180" width="180" height="10" rx="5"/>') +
  part('g-pop', 13, '<circle class="fill" cx="260" cy="150" r="21"/>') + '<path class="ln tickline g-draw" style="--i:16" pathLength="1" d="m250 151 7 7 13-15"/>';

const scores = card(75, 20, 280, 200) + '<circle class="face" cx="107" cy="50" r="17"/>' + line(134, 38, 92, 9) + line(134, 54, 60) +
  part('g-pop', 9, '<text class="big" x="334" y="59" text-anchor="end">4.6</text>') +
  [['Student', .94], ['Peer', .84], ['Head', .9], ['Principal', .97]].map(([label, share], i) =>
    `<text x="95" y="${99 + i * 31}">${label}</text><rect class="soft" x="164" y="${89 + i * 31}" width="170" height="12" rx="6"/>` +
    part('g-grow', 2 + i * 2, `<rect class="fill" x="164" y="${89 + i * 31}" width="${170 * share}" height="12" rx="6"/>`)).join('') +
  '<path class="mark" d="M317 82v118"/>';

const talk = part('g-pop', 1, bubble(36, 34) + line(54, 52, 110) + line(54, 68, 84)) + part('g-pop', 5, bubble(62, 130, 1) + line(82, 148, 108) + line(82, 164, 70));
const trend = part('g-pop', 3, card(244, 48, 150, 144)) + '<path class="mark" d="M262 84h114"/><path class="ln wide g-draw" style="--i:7" pathLength="1" d="m264 156 34-22 34 8 40-54"/>' +
  [[264, 156], [298, 134], [332, 142], [372, 88]].map(([x, y], i) => part('g-pop', 8 + i * 2, `<circle class="dot" cx="${x}" cy="${y}" r="6"/>`)).join('');
const heart = 'M60 106C20 78 5 58 5 36 5 18 18 6 33 6c11 0 21 6 27 16C66 12 76 6 87 6c15 0 28 12 28 30 0 22-15 42-55 70z';
const love = part('g-pop', 3, `<g transform="translate(262 64)"><clipPath id="guideHeart"><path d="${heart}"/></clipPath><path class="card" d="${heart}"/>
  <g clip-path="url(#guideHeart)"><path class="heart g-rise" style="--i:6" d="M-60 40q15-9 30 0t30 0 30 0 30 0 30 0 30 0 30 0V120H-60z"/></g></g>`);

const manage = [0, 1, 2].map(i => part('g-side', 1 + i * 2, card(36, 26 + i * 66, 206, 56) + `<circle class="face" cx="66" cy="${54 + i * 66}" r="15"/>` +
  line(92, 42 + i * 66, 76, 8) + line(92, 57 + i * 66, 50) + `<rect class="chip" x="184" y="${43 + i * 66}" width="44" height="22" rx="11"/>`)).join('') +
  part('g-drop', 9, card(270, 44, 122, 38, 19) + '<text x="331" y="68" text-anchor="middle">2023-2024</text>') +
  part('g-pop', 5, `<rect class="tile" x="286" y="100" width="90" height="90" rx="22"/>${glyph('box', 308, 122, 46)}`);

const yours = part('g-pop', 1, card(52, 74, 148, 92, 20)) + '<rect class="fill" x="76" y="95" width="100" height="50" rx="25"/>' +
  `<g class="g-knob" style="--i:5"><circle class="knob" cx="151" cy="120" r="20"/>${glyph('moon', 139, 108, 24)}</g>` +
  part('g-pop', 3, '<circle class="tile" cx="358" cy="52" r="24"/><text class="on" x="358" y="57" text-anchor="middle">You</text>') +
  part('g-menu', 8, card(236, 88, 146, 116) + glyph('key', 252, 104, 24) + line(286, 112, 76, 8) + glyph('remarks', 252, 137, 24) + line(286, 145, 58, 8) + line(252, 178, 66, 8));

const again = 'To see this guide again, open the account menu at the top right.';
const steps = admin ? [
  ['Welcome to the Faculty Evaluation Portal', 'Take a quick look around. You can skip it at any time.', welcome(['upload', 'scores', 'remarks', 'users'])],
  ['Upload the evaluations', 'Pick the school year and type, then drop in the Excel file. You see a preview before anything is imported.', upload],
  ['Read the summary', 'Each card shows the student, peer, head and principal ratings. The dashed line marks the 4.5 benchmark.', scores],
  ['Dig into comments and scores', 'Comments shows what students wrote about each teacher. Analytics charts the scores by school year.', talk + trend],
  ['Manage users and years', `Add accounts in Manage Users, and hide old school years in Archive. ${again}`, manage]
] : [
  ['Welcome to the Faculty Evaluation Portal', 'Take a quick look around. You can skip it at any time.', welcome(['scores', 'remarks', 'moon', 'key'])],
  ['Read the summary', 'Each card shows the student, peer, head and principal ratings. The dashed line marks the 4.5 benchmark.', scores],
  ['See what students say', 'Open Comments and choose a name to read the remarks. The heart fills with the share that are positive.', talk + love],
  ['Make it yours', `Switch to dark mode, or change your password in the account menu. ${again}`, yours]
];

// ---------- Dialog ----------
const box = document.createElement('div');
box.className = 'modal-overlay guide';
box.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="guideName" tabindex="-1">
  <div class="guide-head"><div><h2 id="guideName">Quick guide</h2><small id="guideCount"></small></div><button class="guide-x" aria-label="Close the guide">${ui.icons.close}</button></div>
  <div class="guide-body">
    <div class="stage" aria-hidden="true"></div>
    <div class="guide-text">${steps.map(s => `<div class="room" aria-hidden="true"><h3>${s[0]}</h3><p>${s[1]}</p></div>`).join('')}<div class="now" aria-live="polite"></div></div>
    <div class="guide-dots" aria-hidden="true">${'<b></b>'.repeat(steps.length)}</div>
  </div>
  <div class="guide-foot">
    <button class="guide-off" role="switch"><span class="rail"><i></i></span>Don't show this next time</button>
    <div class="guide-go"><button class="btn quiet" data-go="skip">Skip</button><button class="btn" data-go="back">Back</button><button class="btn primary" data-go="next"></button></div>
  </div></div>`;
document.body.append(box);
const $ = s => box.querySelector(s);
const panel = $('.modal'), stage = $('.stage'), dots = $('.guide-dots'), off = $('.guide-off');
const next = $('[data-go=next]'), back = $('[data-go=back]'), skip = $('[data-go=skip]');
let at = 0, from;

function show(i, first) {
  const way = i < at ? -1 : 1, old = stage.lastElementChild, [title, text, picture] = steps[i];
  at = i;
  const scene = document.createElement('div');
  scene.className = 'scene';
  scene.innerHTML = `<svg viewBox="0 0 430 240">${picture}</svg>`;
  if (first) stage.textContent = '';
  stage.append(scene);
  const now = $('.now');
  now.innerHTML = `<h3>${title}</h3><p>${text}</p>`;
  if (!first && !ui.calm.matches) {
    // The new picture wipes in over the old one, which moves off more slowly
    const time = { duration: 480, easing: ui.EASE };
    scene.animate({ clipPath: [way > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', 'inset(0)'] }, time);
    old?.animate({ transform: ['none', `translateX(${way * -22}%)`] }, { ...time, fill: 'forwards' });
    now.animate({ transform: [`translateX(${way * 22}px)`, 'none'], opacity: [0, 1] }, time);
  }
  // Fast clicking can leave several old pictures behind. Clear them all once this one covers the stage.
  setTimeout(() => { while (scene.isConnected && scene.previousElementSibling) scene.previousElementSibling.remove(); }, ui.calm.matches ? 0 : 480);
  ui.odo($('#guideCount'), `Step ${i + 1} of ${steps.length}`);
  [...dots.querySelectorAll('b')].forEach((d, n) => d.classList.toggle('on', n === i));
  if (first) { dots.querySelector('.glide')?.remove(); dots._glide = null; }
  ui.glide(dots);
  const last = i === steps.length - 1;
  if (!i && document.activeElement === back) next.focus();
  if (last && document.activeElement === skip) next.focus();
  back.hidden = !i;
  skip.hidden = last;
  next.textContent = last ? 'Done' : 'Next';
}
const go = step => { if (steps[at + step]) show(at + step); };

const setOff = on => off.setAttribute('aria-checked', on);
off.onclick = () => {
  const on = off.getAttribute('aria-checked') !== 'true';
  setOff(on);
  if (ui.calm.matches) return;
  // Stretches on the way, then lands round
  const a = on ? 3 : 25, b = on ? 25 : 3;
  off.querySelector('i').animate([{ left: a + 'px', width: '22px' }, { left: (on ? 9 : 3) + 'px', width: '38px', offset: .45 },
    { left: b + (on ? 2 : -1) + 'px', width: '20px', offset: .8 }, { left: b + 'px', width: '22px' }], { duration: 400, easing: 'ease-out' });
};

next.onclick = () => at === steps.length - 1 ? ui.closeModal(box) : go(1);
back.onclick = () => go(-1);
skip.onclick = $('.guide-x').onclick = () => ui.closeModal(box);
box.addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') go(1);
  if (e.key === 'ArrowLeft') go(-1);
  // The dialog itself holds focus at first, so Shift+Tab has to wrap from there too
  if (e.key === 'Tab' && e.shiftKey && document.activeElement === panel) { e.preventDefault(); e.stopPropagation(); next.focus(); }
});

// Swipe the picture. It resists at the first and last step.
let pull = null;
stage.addEventListener('pointerdown', e => { if (!e.button) { pull = { x: e.clientX, dx: 0 }; stage.setPointerCapture(e.pointerId); } });
stage.addEventListener('pointermove', e => {
  if (!pull) return;
  const dx = pull.dx = e.clientX - pull.x, free = steps[at + (dx < 0 ? 1 : -1)];
  stage.lastElementChild.firstElementChild.style.transform = `translateX(${free ? dx * .5 : ui.rubber(dx)}px)`;
});
const drop = e => {
  if (!pull) return;
  const { dx } = pull, svg = stage.lastElementChild.firstElementChild, was = svg.style.transform;
  pull = null;
  if (e.type === 'pointerup' && Math.abs(dx) > 50 && steps[at + (dx < 0 ? 1 : -1)]) return go(dx < 0 ? 1 : -1);
  svg.style.transform = '';
  if (was && !ui.calm.matches) svg.animate({ transform: [was, 'none'] }, { duration: 380, easing: ui.EASE });
};
stage.addEventListener('pointerup', drop);
stage.addEventListener('pointercancel', drop);

// Grows from, and shrinks back to, the button that brings it back
const aim = () => {
  const b = from.getBoundingClientRect();
  panel.style.transformOrigin = `${b.left + b.width / 2 - (innerWidth - panel.offsetWidth) / 2}px ${b.top + b.height / 2 - (innerHeight - panel.offsetHeight) / 2}px`;
};
box.addEventListener('close', () => {
  localStorage.setItem(key, off.getAttribute('aria-checked') === 'true' ? '1' : '0');
  aim();
  from.focus({ preventScroll: true });
  if (!ui.calm.matches) from.animate({ transform: ['none', 'scale(1.22)', 'none'] }, { duration: 420, delay: 240, easing: 'ease-out' });
});

addEventListener('resize', () => { if (box.classList.contains('active')) ui.glide(dots); });

function open(button, afterLogin) {
  if (box.classList.contains('active')) return;
  from = button;
  setOff(localStorage.getItem(key) !== '0');
  show(0, true);
  ui.openModal(box);
  afterLogin ? panel.style.transformOrigin = '50% 50%' : aim();
  panel.focus({ preventScroll: true });
}
return { open, wanted: () => localStorage.getItem(key) !== '1' };
})();
