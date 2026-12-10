/* ------------------------------------------------------------------ *
 *  Explore by keyword (everyone).
 *  The Search button opens an almost full-screen sheet: a search box at
 *  the top, every keyword on the globe below it (bigger = on more
 *  panels). Choosing one, here or by clicking a keyword in a card,
 *  shows every panel that has it as a ruled grid. A panel opens from
 *  the grid; closing it comes back to the grid, and the card's
 *  Prev / Next step through the results.
 * ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);
const openBtn = $('find-open');
const sheet = $('find');
const input = $('find-input');
const listEl = $('find-list');
const titleEl = $('find-title');

const norm = (s) => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const entries = () => window.orbit?.state.entries || [];
const keywordsOf = (e) => (e.keywords || e.tags || []).map(norm);
const resolve = (p) => (!p ? '' : /^(https?:|data:|blob:)/.test(p) ? p : p.replace(/^\.?\//, ''));

let word = '';            // the keyword chosen ('' = showing all keywords)
let hits = [];            // entry indices with it, newest first
let reopen = false;       // a panel was opened from the results: come back to them when it closes

/* ---------- every keyword in use, with how many panels have it ---------- */
function counts() {
  const m = new Map();
  for (const e of entries()) for (const k of new Set(keywordsOf(e))) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
function distance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...cur) > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
function matches(q) {
  const all = counts();
  if (!q) return { list: all, fix: false };
  const ranked = [];
  for (const [k, n] of all) {
    let r = -1;
    if (k === q) r = 0;
    else if (k.startsWith(q)) r = 1;
    else if (k.split(/[\s-]/).some((p) => p.startsWith(q))) r = 2;
    else if (q.length >= 3 && k.includes(q)) r = 3;
    if (r >= 0) ranked.push([r, k, n]);
  }
  if (ranked.length) return { list: ranked.sort((a, b) => a[0] - b[0] || b[2] - a[2]).map(([, k, n]) => [k, n]), fix: false };
  const max = q.length > 6 ? 2 : 1;   // nothing as typed: the closest spellings
  const close = all.map(([k, n]) => [distance(q, k, max), k, n]).filter(([d]) => d <= max).sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  return { list: close.map(([, k, n]) => [k, n]), fix: true };
}

/* ---------- the keyword cloud ---------- */
let active = 0;
function renderKeywords() {
  const q = norm(input.value);
  const { list, fix } = matches(q);
  const total = counts().length;
  active = Math.min(active, Math.max(0, list.length - 1));
  titleEl.innerHTML = `<span class="find-word">Keywords on this globe</span><span>${q ? `${list.length} of ${total}` : total}</span>`;
  if (!list.length) {
    listEl.innerHTML = `<p class="find-empty">${q ? `No panels have “${esc(q)}” yet.` : 'No keywords on the globe yet.'}</p>`;
    return;
  }
  const most = Math.max(...list.map(([, n]) => n));
  listEl.innerHTML = `
    ${fix ? `<p class="find-label">Nothing matches “${esc(q)}”. Did you mean:</p>` : ''}
    <div class="find-chips" role="listbox" aria-label="Keywords">${list.map(([k, n], i) => `
      <button type="button" role="option" class="find-chip${i === active && q ? ' on' : ''}" data-k="${esc(k)}" aria-selected="${i === active && !!q}"
        style="--w:${most > 1 ? ((n - 1) / (most - 1)).toFixed(2) : 0}">${esc(k)}<span>${n}</span></button>`).join('')}
    </div>`;
}

/* ---------- the results: a ruled grid of panels ---------- */
function show(k) {
  k = norm(k);
  const list = entries().map((e, i) => (keywordsOf(e).includes(k) ? i : -1)).filter((i) => i >= 0).reverse();
  if (!list.length) return;
  word = k;
  hits = list;
  input.value = '';
  renderResults();
  sheet.querySelector('.find-body').scrollTop = 0;
}
function renderResults() {
  const es = entries();
  const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  titleEl.innerHTML = `
    <button type="button" class="find-back" id="find-back" aria-label="Back to all keywords">← All keywords</button>
    <span class="find-word">${esc(word)}</span><span>${hits.length} panel${hits.length === 1 ? '' : 's'}</span>`;
  listEl.innerHTML = `<ul class="find-grid">${hits.map((i) => {
    const e = es[i];
    const kind = e.embed ? 'Video link' : e.video ? 'Video' : '';
    return `<li>
      <button type="button" class="find-card" data-i="${i}">
        <span class="find-img"><img src="${esc(resolve(e.image))}" alt="" loading="lazy" />${kind ? `<em>${kind}</em>` : ''}</span>
        <span class="find-meta"><span>Day ${i + 1}</span><span>${esc(day(e.date))}</span></span>
        <b>${esc(e.title)}</b>
        <span class="find-tags">${keywordsOf(e).map((w) => `<i class="${w === word ? 'on' : ''}">${esc(w)}</i>`).join('')}</span>
      </button>
    </li>`;
  }).join('')}</ul>`;
}
function backToKeywords() {
  word = '';
  hits = [];
  renderKeywords();
  input.focus({ preventScroll: true });
}

/* ---------- open / close the sheet ---------- */
function openSheet(k = '') {
  sheet.hidden = false;
  document.body.classList.add('finding');
  openBtn.setAttribute('aria-expanded', 'true');
  if (!$('calendar')?.hidden) $('cal-toggle')?.click();
  input.value = '';
  active = 0;
  if (k) show(k);
  else { word = ''; renderKeywords(); setTimeout(() => input.focus({ preventScroll: true }), 30); }
}
function closeSheet({ keep = false } = {}) {
  sheet.hidden = true;
  document.body.classList.remove('finding');
  openBtn.setAttribute('aria-expanded', 'false');
  if (!keep) { word = ''; hits = []; reopen = false; }
}

openBtn.addEventListener('click', () => (sheet.hidden ? openSheet() : closeSheet()));
$('find-close').addEventListener('click', () => closeSheet());
sheet.addEventListener('pointerdown', (ev) => { if (ev.target === sheet) closeSheet(); });   // the thin margin around it
input.addEventListener('input', () => { active = 0; word = ''; renderKeywords(); });
input.addEventListener('keydown', (ev) => {
  ev.stopPropagation();                               // typing never drives the globe
  if (word) return;
  const chips = [...listEl.querySelectorAll('.find-chip')];
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowRight') { ev.preventDefault(); active = Math.min(active + 1, chips.length - 1); renderKeywords(); }
  else if (ev.key === 'ArrowUp' || ev.key === 'ArrowLeft') { ev.preventDefault(); active = Math.max(active - 1, 0); renderKeywords(); }
  else if (ev.key === 'Enter') { ev.preventDefault(); const c = chips[active]; if (c) show(c.dataset.k); }
});
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || sheet.hidden) return;
  if (word) backToKeywords(); else closeSheet();
});
sheet.addEventListener('click', (ev) => {
  const chip = ev.target.closest('.find-chip');
  if (chip) return show(chip.dataset.k);
  if (ev.target.closest('#find-back')) return backToKeywords();
  const card = ev.target.closest('.find-card');
  if (card) {
    reopen = true;
    closeSheet({ keep: true });
    window.orbit.openEntry(Number(card.dataset.i));
  }
});

/* closing a panel opened from the results brings the results back */
window.addEventListener('orbit:close', () => {
  if (!reopen || !word) return;
  setTimeout(() => {
    if (window.orbit.state.current >= 0) return;
    sheet.hidden = false;
    document.body.classList.add('finding');
    openBtn.setAttribute('aria-expanded', 'true');
    renderResults();
  }, 60);
});

/* the card's Prev / Next step through the results while a panel from them is open */
for (const [id, step] of [['prev', 1], ['next', -1]]) {           // results are newest first
  $(id)?.addEventListener('click', (ev) => {
    const cur = window.orbit?.state.current;
    const at = hits.indexOf(cur);
    if (!reopen || !word || at < 0 || hits.length < 2) return;
    ev.stopImmediatePropagation();
    window.orbit.openEntry(hits[(at + step + hits.length) % hits.length]);
  }, true);
}
window.addEventListener('orbit:open', () => setTimeout(() => {
  if (reopen && word && hits.indexOf(window.orbit.state.current) >= 0 && hits.length > 1) {
    $('prev').disabled = false;
    $('next').disabled = false;
  }
}, 0));

/* a keyword clicked in a card (keywords.js sends this): close the card, show the results */
window.addEventListener('orbit:find', (ev) => {
  reopen = false;
  if (window.orbit.state.current >= 0) $('close')?.click();
  setTimeout(() => openSheet(ev.detail.word), 80);
});
