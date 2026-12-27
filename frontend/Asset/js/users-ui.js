(() => {
const body = document.getElementById('userTableBody');
body.closest('table').insertAdjacentHTML('beforebegin', '<div class="pills" id="pills"></div><div class="pills"><input id="find" placeholder="Search users"><select id="roleFilter"><option value="">All roles</option><option>Admin</option><option>Teacher</option></select></div>');
const find = document.getElementById('find'), pick = document.getElementById('roleFilter');
function update() {
  const rows = [...body.rows].filter(r => r.cells.length === 4);
  const count = role => rows.filter(r => r.cells[2].textContent.trim() === role).length;
  document.getElementById('pills').innerHTML = [['Users', rows.length], ['Admins', count('Admin')], ['Teachers', count('Teacher')]].map(([a, b]) => `<span class="pill">${a}: <b>${b}</b></span>`).join('');
  rows.forEach(r => r.hidden = !(r.textContent.toLowerCase().includes(find.value.toLowerCase()) && (!pick.value || r.cells[2].textContent.trim() === pick.value)));
}
find.oninput = pick.onchange = update;
new MutationObserver(update).observe(body, { childList: true });
update();
})();
