// Роутер, навигация, командная палитра, карточки сценариев, всплывающие термины, тема.
import { DATA } from './data.js';
import { NAV, GLOSSARY, CATEGORIES } from './content.js';
import { esc, fmt, $, $$, reducedMotion, PALETTE } from './lib.js';
import { viewOverview, viewData, viewDsl, viewGlossary, CPT_TOTAL } from './views-a.js';
import { viewModel, viewCpt, viewSft, viewDpo } from './views-b.js';
import { viewEval, viewProd, probeCard } from './views-c.js';

const ROUTES = { '': viewOverview, data: viewData, dsl: viewDsl, model: viewModel, cpt: viewCpt, sft: viewSft, dpo: viewDpo, eval: viewEval, prod: viewProd, glossary: viewGlossary };
const TITLES = Object.fromEntries(NAV.flatMap((g) => g.items).map((i) => [i.id, i.title]));
TITLES.glossary = 'Словарь терминов';

const viewEl = $('#view');
const probeDlg = $('#probe-dialog');
let current = null;

/* ---------- light-dismiss fallback for dialogs without closedby (Safari) ---------- */
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, d) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  for (const d of $$('dialog[closedby="any"]')) {
    let pressedOutside = false;
    d.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, d); });
    d.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, d)) d.close(); });
  }
}

/* ---------- navigation rail ---------- */
function navHtml() {
  return NAV.map((g) => `<p class="grp">${esc(g.grp)}</p><ol>${g.items.map((i) => `<li><a href="#/${i.id}" data-v="${i.id}"><span class="idx">${i.idx}</span><span>${esc(i.title)}</span><span class="sub">${esc(i.sub)}</span></a></li>`).join('')}</ol>`).join('')
    + `<p class="grp">Справка</p><ol><li><a href="#/glossary" data-v="glossary"><span class="idx">Аа</span><span>Словарь терминов</span></a></li></ol>`;
}
$('#rail-nav').innerHTML = navHtml();
$('#drawer-nav').innerHTML = navHtml();
$('#drawer-nav').addEventListener('click', (e) => { if (e.target.closest('a')) $('#drawer').close(); });
$('#open-drawer').addEventListener('click', () => $('#drawer').showModal());

function markNav(v) {
  $$('.rail-nav a').forEach((a) => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

/* ---------- router ---------- */
function parse() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [v = '', sub = ''] = h.split('/');
  return { view: v in ROUTES ? v : '', sub };
}

function render(view) {
  const { html, mount } = ROUTES[view]();
  viewEl.innerHTML = html;
  mount(viewEl);
  markNav(view);
  document.title = (view ? `${TITLES[view]} · ` : '') + 'Атлас «Цифрового Димы»';
}

function handleSub(view, sub, fresh) {
  if (view === 'eval' && sub && DATA.probes.some((p) => p.id === sub)) { openProbe(sub); return; }
  if (probeDlg.open) probeDlg.close();
  if (sub) {
    const el = document.getElementById(`sec-${sub}`);
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' }));
  } else if (fresh) {
    window.scrollTo(0, 0);
  }
}

function route() {
  const { view, sub } = parse();
  if (view === current) { handleSub(view, sub, false); return; }
  const first = current === null;
  const update = () => { render(view); current = view; handleSub(view, sub, true); };
  const focusHead = () => { if (!first && !(view === 'eval' && sub)) viewEl.querySelector('h1')?.focus({ preventScroll: true }); };
  if (!first && document.startViewTransition && !reducedMotion()) {
    document.startViewTransition(update).finished.finally(focusHead);
  } else { update(); focusHead(); }
}
addEventListener('hashchange', route);

/* ---------- probe dialog ---------- */
function openProbe(id) {
  const html = probeCard(id);
  if (!html) return;
  $('#probe-body').innerHTML = html;
  probeDlg.scrollTop = 0;
  if (!probeDlg.open) probeDlg.showModal();
  $$('#probe-body [data-go]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/eval/${b.dataset.go}`; }));
}
probeDlg.addEventListener('close', () => {
  const { view, sub } = parse();
  if (view === 'eval' && sub) history.replaceState(null, '', '#/eval');
});
probeDlg.addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, summary')) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const b = $$('#probe-body [data-go]')[e.key === 'ArrowLeft' ? 0 : 1];
    if (b) { e.preventDefault(); b.click(); }
  }
});

/* ---------- command palette ---------- */
const palDlg = $('#palette'), palIn = $('#palette-input'), palList = $('#palette-list');
const SECTIONS = [
  ['data/hygiene', 'Анти-копипаста: 20 из 25', 'данные'], ['data/leak', 'Zero-leakage сплит', 'данные'], ['data/quarters', 'График 18 кварталов', 'данные'],
  ['dsl/sim', 'Песочница Action-DSL', 'протокол'], ['dsl/palette', 'Палитра 44 медиа', 'протокол'],
  ['model/base', 'Выбор базы: TRAIN == INFER', 'модель'], ['model/lora', 'LoRA и калькулятор rsLoRA', 'модель'], ['model/vram', 'Раскладка видеопамяти', 'модель'], ['model/context', 'Окно 4096 vs 8192', 'модель'], ['model/export', 'GGUF и vLLM', 'модель'],
  ['cpt/curve', 'Живая кривая loss', 'CPT'], ['cpt/data', 'Состав корпуса и packing', 'CPT'],
  ['sft/mask', 'Инспектор маски loss', 'SFT'], ['sft/mix', 'Корзины и веса', 'SFT'],
  ['dpo/duel', 'Chosen против rejected', 'DPO'], ['dpo/math', 'Математика DPO-loss', 'DPO'], ['dpo/ortho', 'Деконфаундинг орфографии', 'DPO'],
  ['eval/baseline', 'Step-0 и ворота', 'оценка'], ['eval/probes', '20 сценариев', 'оценка'],
  ['prod/flow', 'Путь сообщения через Bridge', 'прод'], ['prod/review', 'Хроника ревью', 'прод'],
];
const INDEX = [
  ...NAV.flatMap((g) => g.items).map((i) => ({ k: 'раздел', t: i.title, s: i.sub, h: `#/${i.id}` })),
  { k: 'раздел', t: 'Словарь терминов', s: 'все определения', h: '#/glossary' },
  ...SECTIONS.map(([h, t, s]) => ({ k: 'блок', t, s, h: `#/${h}` })),
  ...DATA.probes.map((p) => ({ k: 'сценарий', t: p.title, s: `${CATEGORIES[p.category]?.ru} · ${fmt(p.judge.weighted, 2)}/5 · ${p.id}`, h: `#/eval/${p.id}` })),
  ...PALETTE.map((p) => ({ k: p.kind === 'gif' ? 'гифка' : 'стикер', t: p.tag, s: p.description_ru, h: '#/dsl/palette', slug: p.slug })),
  ...Object.entries(GLOSSARY).map(([k, [t, d]]) => ({ k: 'термин', t, s: d, h: '#/glossary', term: k })),
];
let palItems = [], palSel = 0;
function palRender() {
  const q = palIn.value.trim().toLowerCase();
  palItems = (q ? INDEX.filter((x) => (x.t + ' ' + x.s + ' ' + x.k).toLowerCase().includes(q)) : INDEX.filter((x) => x.k === 'раздел' || x.k === 'блок')).slice(0, 60);
  palSel = 0;
  palList.innerHTML = palItems.length
    ? palItems.map((x, i) => `<li role="option" id="po-${i}" aria-selected="${i === 0}" data-i="${i}"><span class="pk">${esc(x.k)}</span><span class="pt">${esc(x.t)}</span><span class="ps">${esc(x.s.length > 110 ? x.s.slice(0, 110) + '…' : x.s)}</span></li>`).join('')
    : '<li class="palette-empty" role="option" aria-disabled="true">Ничего не нашлось</li>';
  palIn.setAttribute('aria-activedescendant', palItems.length ? 'po-0' : '');
}
function palMove(d) {
  if (!palItems.length) return;
  palSel = (palSel + d + palItems.length) % palItems.length;
  $$('li', palList).forEach((li, i) => li.setAttribute('aria-selected', i === palSel));
  palIn.setAttribute('aria-activedescendant', `po-${palSel}`);
  $(`#po-${palSel}`)?.scrollIntoView({ block: 'nearest' });
}
function palGo(i) {
  const x = palItems[i]; if (!x) return;
  palDlg.close();
  if (location.hash === x.h) route(); else location.hash = x.h;
  if (x.slug || x.term) setTimeout(() => {
    const el = document.getElementById(x.slug ? `pal-${x.slug}` : `g-${x.term}`);
    if (el) { el.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); el.animate?.([{ background: 'var(--ochre-soft)' }, { background: 'transparent' }], { duration: 1600 }); }
  }, 450);
}
function openPalette() { if (palDlg.open) return; palIn.value = ''; palRender(); palDlg.showModal(); palIn.focus(); }
palIn.addEventListener('input', palRender);
palIn.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); palMove(1); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); palMove(-1); }
  else if (e.key === 'Enter') { e.preventDefault(); palGo(palSel); }
});
palList.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (li) palGo(+li.dataset.i); });
$('#open-palette').addEventListener('click', openPalette);
$('#open-palette-m').addEventListener('click', openPalette);
addEventListener('keydown', (e) => {
  const typing = e.target.matches?.('input, textarea, select, [contenteditable]');
  if ((e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); openPalette(); }
  else if (e.key === '/' && !typing && !document.querySelector('dialog[open]')) { e.preventDefault(); openPalette(); }
});

/* ---------- term popovers ---------- */
const pop = $('#term-pop');
const hasPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
let popScrollY = 0;
document.addEventListener('click', (e) => {
  const b = e.target.closest('.term');
  if (!b) return;
  const g = GLOSSARY[b.dataset.term];
  if (!g) return;
  pop.innerHTML = `<h4>${esc(g[0])}</h4><p>${esc(g[1])}</p><p class="small" style="margin-top:.5rem"><a href="#/glossary">весь словарь →</a></p>`;
  if (hasPopover) { try { pop.hidePopover(); } catch {} pop.showPopover(); } else pop.style.display = 'block';
  popScrollY = scrollY;
  const r = b.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
  let left = Math.min(innerWidth - pw - 12, Math.max(12, r.left + r.width / 2 - pw / 2));
  let top = r.bottom + 10; if (top + ph > innerHeight - 12) top = Math.max(12, r.top - ph - 10);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
});
if (!hasPopover) document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.term, #term-pop')) pop.style.display = 'none'; });
addEventListener('scroll', () => { if (hasPopover && Math.abs(scrollY - popScrollY) > 80 && pop.matches(':popover-open')) pop.hidePopover(); }, { passive: true });

/* ---------- theme ---------- */
const themeBtn = $('#theme-toggle');
function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  const dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  themeBtn.setAttribute('aria-pressed', dark);
  $('.theme-label', themeBtn).textContent = dark ? 'Дневная смена' : 'Ночная смена';
}
let savedTheme = null;
try { savedTheme = localStorage.getItem('atlas-theme'); } catch {}
applyTheme(savedTheme);
themeBtn.addEventListener('click', () => {
  const dark = themeBtn.getAttribute('aria-pressed') === 'true';
  const t = dark ? 'light' : 'dark';
  try { localStorage.setItem('atlas-theme', t); } catch {}
  applyTheme(t);
});

/* ---------- live chip & colophon ---------- */
const last = DATA.cpt.at(-1);
$('#live-chip').innerHTML = `<span class="live-dot" aria-hidden="true"></span><b>CPT</b> шаг ${last.step}/${CPT_TOTAL} · loss ${fmt(last.loss, 3)}<br>срез ${esc(last.t.slice(0, 16).replace('T', ' '))} UTC`;
$('#colophon-meta').textContent = `Источники: TRAINING_LOG, ARCHITECTURE, train_dima_31b.yaml, dima_eval_suite.json v1.2.0, dataset_stats, dpo_stats, step0_baseline_judge, train_metrics.jsonl · ${DATA.probes.length} сценариев · ${PALETTE.length} медиа · ${DATA.cpt.length} точек кривой`;

route();
