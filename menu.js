/* ------------------------------------------------------------------ *
 *  Phones: the top-right buttons (Search, Calendar, and for the owner
 *  + Add and Comments) fold into one burger menu. Each row presses the
 *  original button, so everything behaves exactly as on a big screen.
 * ------------------------------------------------------------------ */
const btn = document.getElementById('menu-btn');
const menu = document.getElementById('menu');
const phone = window.matchMedia('(max-width: 600px)');

// the buttons the menu stands in for, in the order they're listed
const ITEMS = [
  { id: 'add-open', label: () => 'Add inspiration', icon: '<path d="M10 4v12M4 10h12"/>', accent: true },
  { id: 'find-open', label: () => 'Search keyword', icon: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M13 13l4.5 4.5"/>' },
  {
    id: 'cal-toggle',
    label: () => 'Calendar',
    note: () => { const n = Number(document.getElementById('cal-streak')?.textContent || 0); return n ? `${n}-day streak` : ''; },
    icon: '<rect x="3.5" y="4.5" width="13" height="12" rx="2"/><path d="M3.5 8.5h13M7 3v3M13 3v3"/>',
  },
  {
    id: 'mod-open',
    label: () => 'Comments',
    note: () => (document.getElementById('mod-open')?.textContent.match(/\d+/) || [''])[0],
    badge: true,
    icon: '<path d="M4 5.5h12v8H9l-3.5 3v-3H4z"/>',
  },
];
const available = () => ITEMS.filter((it) => { const o = document.getElementById(it.id); return o && !o.hidden; });

function render() {
  menu.innerHTML = available().map((it) => {
    const note = it.note?.() || '';
    return `<button type="button" role="menuitem" class="menu-row${it.accent ? ' accent' : ''}" data-for="${it.id}">
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${it.icon}</svg>
      <span class="menu-label">${it.label()}</span>
      ${note ? `<span class="menu-note${it.badge ? ' badge' : ''}">${note}</span>` : ''}
    </button>`;
  }).join('');
}
function updateDot() {
  // a dot on the burger when visitor comments are waiting
  const waiting = /\d/.test(document.getElementById('mod-open')?.textContent || '') && !document.getElementById('mod-open')?.hidden;
  btn.classList.toggle('has-dot', waiting);
}
function setOpen(open) {
  if (open) render();
  menu.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
  btn.classList.toggle('open', open);
  document.body.classList.toggle('menu-open', open);
}

btn.addEventListener('click', (e) => { e.stopPropagation(); setOpen(menu.hidden); });
menu.addEventListener('click', (e) => {
  const row = e.target.closest('.menu-row');
  if (!row) return;
  setOpen(false);
  // press the real button once the menu has gone, so whatever it opens lines up under the top bar
  setTimeout(() => document.getElementById(row.dataset.for)?.click(), 0);
});
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !e.target.closest('#menu, #menu-btn')) setOpen(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setOpen(false); btn.focus(); } });
phone.addEventListener('change', () => setOpen(false));

// keep the dot (and an open menu) in step with the buttons it mirrors
const watch = new MutationObserver(() => { updateDot(); if (!menu.hidden) render(); });
for (const it of ITEMS) {
  const o = document.getElementById(it.id);
  if (o) watch.observe(o, { attributes: true, attributeFilter: ['hidden'], childList: true, subtree: true, characterData: true });
}
updateDot();
