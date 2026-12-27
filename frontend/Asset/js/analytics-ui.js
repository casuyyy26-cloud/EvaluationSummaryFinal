(() => {
const $ = id => document.getElementById(id);
$('chartCard').insertAdjacentHTML('afterend', '<div class="panel extra" id="spread" hidden></div>');
const all = window.loadAllFacultyAnalytics, one = window.loadSingleFacultyAnalytics, hide = window.hideCharts;
window.hideCharts = () => { $('spread').hidden = true; hide(); };
window.loadSingleFacultyAnalytics = () => { $('spread').hidden = true; return one(); };
window.loadAllFacultyAnalytics = async () => {
  await all();
  if ($('chartCard').style.display === 'none') return;
  const rows = [...$('historyTableBody').rows];
  const data = rows.map(r => [...r.cells].slice(1, 5).map(c => parseFloat(c.textContent) || 0));
  const avg = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const means = data.map(v => avg(v.filter(Boolean))), overall = avg(means.filter(Boolean));
  $('tableHead').insertAdjacentHTML('beforeend', '<th>Mean</th><th>vs. avg</th>');
  rows.forEach((r, i) => {
    r.querySelectorAll('.score-badge').forEach(b => {
      const v = +b.textContent;
      b.classList.add(v >= 4.7 ? 'high' : v < 4 ? 'low' : 'mid');
      if (v < 4) b.textContent = 'Low ' + b.textContent;
    });
    const d = means[i] - overall;
    r.insertAdjacentHTML('beforeend', `<td>${means[i].toFixed(2)}</td><td><span class="score-badge ${d < 0 ? 'low' : 'high'}">${d > 0 ? '+' : ''}${d.toFixed(2)}</span></td>`);
  });
  const missing = data.filter(v => !v[0]).length;
  $('spread').innerHTML = '<h2>Group mean and spread</h2><table><tr><th>Group</th><th>Mean</th><th>Lowest</th><th>Highest</th></tr>' +
    ['Student', 'Peer', 'Head', 'Principal'].map((g, i) => { const v = data.map(d => d[i]).filter(Boolean);
      return `<tr><td>${g}</td>${v.length ? [avg(v), Math.min(...v), Math.max(...v)].map(n => `<td>${n.toFixed(2)}</td>`).join('') : '<td colspan="3">No data</td>'}</tr>`; }).join('') +
    '</table>' + (missing ? `<p><b>Action needed:</b> student evaluations are missing for ${missing} of ${data.length} faculty shown.</p>` : '');
  ui.stack($('dataTable'));
  ui.stack($('spread').querySelector('table'));
  $('spread').hidden = false;
};
})();
