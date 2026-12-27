(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const KEYS = [['Student','student_rating','#4285f4'],['Peer','peer_rating','#1db584'],['Head','coordinator_rating','#5a5cf0'],['Principal','principal_rating','#a24cf5']];
const num = v => parseFloat(v) || 0;
// Average only the ratings that exist, so pending data doesn't count as zero
const score = f => { const v = KEYS.map(k => num(f[k[1]])).filter(Boolean);
  return v.length === 4 && num(f.overall_rating) || (v.length ? v.reduce((a,b) => a+b) / v.length : 0); };
let list = [], page = 0; const SIZE = 6;
const bar = $('cardContainer').previousElementSibling;
$('cardContainer').insertAdjacentHTML('beforebegin', '<div class="stats" id="stats"></div>');
$('cardContainer').insertAdjacentHTML('afterend', '<div id="pager"></div>');
bar.insertAdjacentHTML('beforeend', '<input class="filter-select" id="search" placeholder="Search faculty" aria-label="Search faculty"><button class="tool" id="view">List view</button><button class="tool" id="csv">Export CSV</button><button class="tool primary" id="report">Export report</button>');

function draw() {
  const pages = Math.ceil(list.length / SIZE); page = Math.min(page, Math.max(pages-1, 0));
  const admin = (localStorage.getItem('userRole') || '').toLowerCase() === 'admin';
  const ranked = allData.map(score).sort((a,b) => b-a);
  const cut = ranked.length >= 10 ? ranked[Math.ceil(ranked.length/10)-1] : Infinity;
  $('cardContainer').innerHTML = list.slice(page*SIZE, page*SIZE+SIZE).map((f,i) => {
    const dept = f.department && f.department !== 'Unassigned' ? f.department : '';
    const s = score(f);
    return `<div class="summary-card" data-i="${page*SIZE+i}" style="animation-delay:${i*60}ms">
    <div class="top"><div class="card-avatar" style="background:${KEYS[i%4][2]}">${esc(String(f.faculty_name).split(' ').map(n => n[0]).join('').slice(0,2))}</div>
    <div><h3>${esc(f.faculty_name)}</h3><small>${esc(dept)}</small>${admin ? ` <button class="link" data-act="dept">${dept ? 'Edit' : '+ Assign dept'}</button>` : ''}${s >= cut ? '<span class="badge">Top 10%</span>' : ''}<br><small>${esc(f.school_year || 'Legacy data')}</small></div>
    <div class="score">${s.toFixed(1)}<small> / 5</small></div></div>
    <div class="rows"><p class="note">Dashed line: 4.5 benchmark</p>${KEYS.map(([label,key,color]) => { const v = num(f[key]);
      return `<div class="row"><span>${label}</span><div class="track mark">${v ? `<i style="width:${v*20}%;background:${v < 4 ? '#f5ac0b' : color}"></i>` : '<div class="pending">Pending data</div>'}</div><b>${v ? v.toFixed(1) : '–'}</b></div>`; }).join('')}</div>
    <div class="foot"><button class="link" data-act="grade">Grade breakdown</button><button class="link" data-act="remarks">View remarks</button></div></div>`;
  }).join('') || '<p>No faculty match these filters.</p>';
  $('pager').innerHTML = pages > 1 ? Array.from({length:pages}, (_,i) => `<button class="tool ${i === page ? 'on' : ''}" data-p="${i}">${i+1}</button>`).join('') : '';
}

window.renderCards = data => {
  const q = $('search').value.toLowerCase();
  list = data.filter(f => String(f.faculty_name).toLowerCase().includes(q));
  if ($('filterSort').value === 'highest') list.sort((a,b) => score(b)-score(a));
  if ($('filterSort').value === 'lowest') list.sort((a,b) => score(a)-score(b));
  const n = list.length, mean = n ? list.reduce((t,f) => t+score(f), 0)/n : 0;
  const full = list.filter(f => KEYS.every(k => num(f[k[1]]))).length;
  const groups = KEYS.map(([l,k]) => { const v = list.map(f => num(f[k])).filter(Boolean); return [l, v.length ? v.reduce((a,b) => a+b)/v.length : 0]; }).sort((a,b) => b[1]-a[1]);
  const best = [...list].sort((a,b) => score(b)-score(a))[0];
  $('stats').innerHTML = [['Overall mean score', mean.toFixed(2)+' / 5'], ['Complete evaluations', `${full} of ${n}`], ['Highest group', `${groups[0][0]}: ${groups[0][1].toFixed(2)}`], ['Top performer', best ? `${esc(best.faculty_name)}: ${score(best).toFixed(2)}` : '–']]
    .map(([a,b]) => `<div class="stat"><span>${a}</span><b>${b}</b></div>`).join('');
  page = 0; draw();
};

$('cardContainer').onclick = e => {
  const act = e.target.dataset.act; if (!act) return;
  const name = list[e.target.closest('[data-i]').dataset.i].faculty_name;
  ({dept: assignDepartment, grade: openGradeModal, remarks: openSentimentModal})[act](name);
};
$('pager').onclick = e => { if (e.target.dataset.p) { page = +e.target.dataset.p; draw(); } };
$('search').oninput = () => applyFilters();
$('view').onclick = () => { $('view').textContent = $('cardContainer').classList.toggle('list') ? 'Grid view' : 'List view'; };
$('report').onclick = () => openPrintModal();
$('csv').onclick = () => {
  const cell = v => { v = String(v ?? ''); if (/^[=+\-@]/.test(v)) v = "'" + v; return `"${v.replace(/"/g,'""')}"`; };
  const rows = [['Faculty','Department','School year',...KEYS.map(k => k[0]),'Overall'], ...list.map(f => [f.faculty_name, f.department, f.school_year, ...KEYS.map(k => f[k[1]]), score(f).toFixed(2)])];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(cell).join(',')).join('\n')], {type:'text/csv'}));
  a.download = 'faculty-summary.csv'; a.click();
};
if (allData.length) applyFilters();
})();
