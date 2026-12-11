// Общие помощники: экранирование, форматирование, парсер Action-DSL, рендер чата.
import { DATA } from './data.js';
import { GLOSSARY } from './content.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n, d = 0) => Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (a, b, d = 1) => fmt((a / b) * 100, d) + '%';
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function term(key, label) {
  const g = GLOSSARY[key];
  return `<button type="button" class="term" data-term="${esc(key)}">${esc(label ?? (g ? g[0] : key))}</button>`;
}

export const PALETTE = DATA.palette;
export const SLUGS = new Map(PALETTE.map((p) => [p.slug, p]));

/* ---------------- Action-DSL parser ----------------
   Контракт: <msg> — разделитель пузырьков (без закрывающего), <sticker:slug>/<gif:slug> из палитры 44,
   <skip/> — только как весь вывод целиком, <delegate>…</delegate> — только без прозы вокруг. */
export function parseDsl(raw) {
  const v = new Set();
  const text = String(raw ?? '');
  const t = text.trim();
  if (!t) return { kind: 'empty', actions: [], v: [] };
  if (t === '<skip/>') return { kind: 'skip', actions: [], v: [] };
  if (t.includes('<skip/>')) v.add('skip_mixed');

  let kind = 'reply';
  let task = null;
  let body = t;
  const del = t.match(/<delegate>([\s\S]*?)<\/delegate>/);
  if (del) {
    kind = 'delegate';
    task = del[1].trim();
    body = t.replace(del[0], '').trim();
    if (body) v.add('delegate_mixed_with_prose');
  } else if (/<delegate>/.test(t)) {
    v.add('malformed_delegate');
  }

  const actions = [];
  if (body) {
    if (/^<msg>/.test(body)) v.add('leading_msg_wrapper');
    if (/<\/msg>/.test(body)) v.add('closing_msg_tag');
    if (/<\/msg$/.test(body)) v.add('truncated_closing_msg_tag');
    if (/<\/(sticker|gif)[^>]*>/.test(body)) v.add('closing_media_tag');
    if (/<(sticker|gif):[a-z0-9_]*(?![a-z0-9_]|>)/.test(body)) v.add('malformed_unclosed_media_tag');
    const norm = body
      .replace(/<\/msg>?/g, '<msg>')
      .replace(/<\/(sticker|gif)[^>]*>/g, '')
      .replace(/<skip\/>/g, '');
    const chunks = norm.split(/<msg>/);
    for (const ch of chunks) {
      const re = /<(sticker|gif):([^>\s]+)>/g;
      let last = 0; let m;
      while ((m = re.exec(ch))) {
        const before = ch.slice(last, m.index).trim();
        if (before) actions.push({ type: 'text', text: before });
        const known = SLUGS.get(m[2]);
        if (!known || known.kind !== m[1]) v.add('invented_media_tags');
        actions.push({ type: m[1], slug: m[2], known: known && known.kind === m[1] ? known : null });
        last = re.lastIndex;
      }
      const rest = ch.slice(last).trim();
      if (rest) actions.push({ type: 'text', text: rest });
    }
    if (/\*{1,2}[^*\n]+\*{1,2}/.test(body)) v.add('markdown');
  }
  return { kind, task, actions, v: [...v] };
}

export const VIOL_LABEL = {
  leading_msg_wrapper: 'обёртка <msg> в начале',
  closing_msg_tag: 'закрывающий </msg>',
  truncated_closing_msg_tag: 'обрезанный «</msg»',
  closing_media_tag: 'закрывающий медиа-тег',
  invented_media_tags: 'медиа вне палитры 44',
  malformed_unclosed_media_tag: 'незакрытый медиа-тег',
  delegate_mixed_with_prose: '<delegate> вперемешку с текстом',
  malformed_delegate: 'незакрытый <delegate>',
  skip_mixed: '<skip/> не единственный вывод',
  markdown: 'markdown-разметка в чате',
};

/* Подсветка сырого вывода модели */
export function highlightDsl(raw) {
  let h = esc(raw);
  h = h.replace(/&lt;\/msg&gt;|&lt;\/msg$/g, (m) => `<span class="t-bad" title="в DSL нет закрывающего тега">${m}</span>`);
  h = h.replace(/&lt;msg&gt;/g, '<span class="t-msg">&lt;msg&gt;</span>');
  h = h.replace(/&lt;skip\/&gt;/g, '<span class="t-skip">&lt;skip/&gt;</span>');
  h = h.replace(/&lt;(\/?)delegate&gt;/g, '<span class="t-del">&lt;$1delegate&gt;</span>');
  h = h.replace(/&lt;(sticker|gif):([^&\s]+?)&gt;/g, (m, k, s) => {
    const ok = SLUGS.get(s)?.kind === k;
    return `<span class="${ok ? 't-media' : 't-bad'}" title="${ok ? 'есть в палитре' : 'нет в палитре — выдумано'}">${m}</span>`;
  });
  h = h.replace(/&lt;\/(sticker|gif)[^&]*&gt;/g, (m) => `<span class="t-bad">${m}</span>`);
  return h;
}

/* Медиа-карточка вместо реального стикера/гифки */
export function mediaCard(a) {
  if (!a.known) {
    return `<div class="media-card ${a.type} unknown"><div><div class="emo">∅</div><div class="ds">&lt;${esc(a.type)}:${esc(a.slug)}&gt;<br>нет в палитре — Bridge не найдёт file_id</div></div></div>`;
  }
  const k = a.known;
  return `<div class="media-card ${k.kind}">${k.kind === 'gif' ? '<span class="gifb">GIF</span>' : ''}<div><div class="emo">${esc(k.alt_emoji || (k.kind === 'gif' ? '▶' : '◻'))}</div><div class="ds">${esc(k.description_ru)}</div></div></div>`;
}

/* Пузырьки ответа Dima-31B */
export function renderActions(actions, { who = 'Dima-31B' } = {}) {
  return actions.map((a, i) => {
    if (a.type === 'text') return `<div class="bub me" style="animation-delay:${i * 0.12}s">${i === 0 ? `<span class="who">${esc(who)}</span>` : ''}${esc(a.text)}</div>`;
    return `<div class="bub me media" style="animation-delay:${i * 0.12}s">${mediaCard(a)}</div>`;
  }).join('');
}

const NAME_COLORS = { 'Алекс': '#c8371a', 'Somov': '#1d7a4a', 'Некет': '#7a4bb0', 'Игорь': '#b06a12', 'Амалия': '#b0306e', 'Владислав': '#2a5fa8', 'Даша': '#a8462a', 'Рома': '#3c7a7a', 'Живой Дима': '#17606e' };

/* Входной контекст [Имя]: текст → пузырьки собеседников */
export function renderUserContent(content) {
  return String(content).split('\n').filter(Boolean).map((line) => {
    if (line.startsWith('[АГЕНТ-СВОДКА')) return `<div class="bub agent"><span class="who" style="--wc:var(--ochre)">АГЕНТ-СВОДКА · не видна в чате</span>${esc(line.replace(/^\[АГЕНТ-СВОДКА:\s*/, '').replace(/\]$/, ''))}</div>`;
    const m = line.match(/^\[([^\]]+)\]((?:\s\[репост\])?(?:\s\(ответ[^)]*\))?):\s?([\s\S]*)$/);
    if (!m) return `<div class="bub">${esc(line)}</div>`;
    const [, name, meta, text] = m;
    const c = NAME_COLORS[name] || 'var(--teal)';
    const repost = /\[репост\]/.test(meta);
    const reply = meta.match(/\(ответ -> ([^:]+):\s*"?([^"]*)"?\)/);
    const rich = esc(text).replace(/\[(фото|стикер[^\]]*|гиф)\]/g, '<span class="badge teal">$1</span>');
    return `<div class="bub" style="--wc:${c}"><span class="who">${esc(name)}${repost ? ' · переслано' : ''}</span>${reply ? `<span class="small muted" style="display:block;border-left:2px solid ${c};padding-left:.4rem;margin-bottom:.2rem">${esc(reply[1])}: ${esc(reply[2].slice(0, 70))}${reply[2].length > 70 ? '…' : ''}</span>` : ''}${repost ? `<span style="display:block;border-left:2px solid ${c};padding-left:.5rem;font-style:italic">${rich}</span>` : rich}</div>`;
  }).join('');
}

/* Полный тред сценария (messages из eval suite) */
export function renderThread(messages) {
  return messages.map((m) => {
    if (m.role === 'user') return renderUserContent(m.content);
    const p = parseDsl(m.content);
    if (p.kind === 'delegate') return `<div class="bub sys">Pass-1 · &lt;delegate&gt; ${esc(p.task)}</div>`;
    return renderActions(p.actions, { who: 'Дима (затравка)' });
  }).join('');
}

export function tgFrame(inner, sub = 'синтетический тред') {
  return `<div class="tg"><div class="tg-head"><span class="tg-ava">К</span><div><b>Кумар</b><small>${esc(sub)}</small></div></div>${inner}</div>`;
}

/* Псевдо-токенизатор для иллюстраций (не настоящий токенизатор Gemma) */
const SPECIAL = /(<bos>|<\|turn>(?:system|user|model)\n|<turn\|>\n?|<\|channel>thought\n|<channel\|>|<msg>|<skip\/>|<\/?delegate>|<(?:sticker|gif):[a-z0-9_]+>|\n)/;
export function pseudoTokens(text) {
  const out = [];
  for (const part of String(text).split(SPECIAL)) {
    if (!part) continue;
    if (SPECIAL.test(part) && part.match(SPECIAL)[0] === part) { out.push({ t: part, sp: true }); continue; }
    const words = part.match(/[^\s.,!?:;«»"()\[\]—-]+|[.,!?:;«»"()\[\]—-]|\s+/g) || [];
    for (const w of words) {
      if (/^\s+$/.test(w)) { if (out.length) out[out.length - 1].t += w; continue; }
      if (w.length > 7) { for (let i = 0; i < w.length; i += 5) out.push({ t: w.slice(i, i + 5) }); }
      else out.push({ t: w });
    }
  }
  return out;
}
