(() => {
const a = document.getElementById('activeTableBody'), b = document.getElementById('archivedTableBody');
document.querySelector('.page-header').insertAdjacentHTML('beforeend', '<div class="pills" id="pills" style="margin-top:16px"></div>');
const count = t => t.querySelectorAll('button').length;
const update = () => document.getElementById('pills').innerHTML = `<span class="pill">Active years: <b>${count(a)}</b></span><span class="pill">Archived years: <b>${count(b)}</b></span>`;
[a, b].forEach(t => new MutationObserver(update).observe(t, { childList: true }));
update();
})();
