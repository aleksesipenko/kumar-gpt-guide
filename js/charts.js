// Ручные SVG-графики: 18 кварталов, живая кривая CPT, радар оценок, кривая DPO-loss.
import { esc, fmt, clamp } from './lib.js';

const NS = 'http://www.w3.org/2000/svg';

/* ======================= 18 кварталов ======================= */
export const Q_SERIES = {
  tone:   { label: 'Накал 1–10', color: 'var(--red)', get: (q) => q.tone, max: 10, unit: '' },
  polPct: { label: 'Доля политики, %', color: 'var(--violet)', get: (q) => q.polPct, max: 6, unit: '%' },
  len:    { label: 'Ср. длина хода', color: 'var(--teal)', get: (q) => q.len, max: 60, unit: ' симв.' },
  hits:   { label: 'Хиты ≥3 реакций', color: 'var(--green)', get: (q) => q.hits, max: 600, unit: '' },
};

export function quarterChart(host, quarters, { onSelect, active = new Set(['tone']), selected = 15 } = {}) {
  const W = 920, H = 360, L = 46, R = 18, T = 22, B = 56;
  const iw = W - L - R, ih = H - T - B;
  const n = quarters.length, bw = iw / n;
  const maxVol = Math.max(...quarters.map((q) => q.total));
  const y10 = (v) => T + ih - (v / 10) * ih;

  function draw() {
    let s = `<svg class="qchart" viewBox="0 0 ${W} ${H}" role="group" aria-label="Метрики 18 кварталов">`;
    // prime bands
    quarters.forEach((q, i) => { if (q.prime) s += `<rect x="${L + i * bw}" y="${T}" width="${bw}" height="${ih}" fill="var(--ochre-soft)"/>`; });
    // grid
    for (let g = 0; g <= 10; g += 2) s += `<line x1="${L}" x2="${W - R}" y1="${y10(g)}" y2="${y10(g)}" stroke="var(--rule-2)" stroke-width="1"/><text x="${L - 8}" y="${y10(g) + 4}" text-anchor="end" font-size="10">${g}</text>`;
    // volume bars (total + Dima)
    quarters.forEach((q, i) => {
      const h = (q.total / maxVol) * ih * 0.62, hd = (q.dima / maxVol) * ih * 0.62;
      const x = L + i * bw + bw * 0.18, w = bw * 0.64;
      s += `<rect x="${x}" y="${T + ih - h}" width="${w}" height="${h}" fill="var(--paper-3)" stroke="var(--rule)" stroke-width=".5"/>`;
      s += `<rect x="${x}" y="${T + ih - hd}" width="${w}" height="${hd}" fill="var(--ink)" opacity=".18"/>`;
    });
    // threshold
    if (active.has('tone')) s += `<line x1="${L}" x2="${W - R}" y1="${y10(7)}" y2="${y10(7)}" stroke="var(--red)" stroke-dasharray="5 4" stroke-width="1.4"/><text x="${W - R}" y="${y10(7) - 6}" text-anchor="end" font-size="10" style="fill:var(--red)">порог прайма 7,0</text>`;
    // series
    for (const k of Object.keys(Q_SERIES)) {
      if (!active.has(k)) continue;
      const S = Q_SERIES[k];
      const pts = quarters.map((q, i) => [L + i * bw + bw / 2, y10(clamp(S.get(q) / S.max, 0, 1) * 10)]);
      s += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${S.color}" stroke-width="${k === 'tone' ? 2.6 : 1.8}" stroke-linejoin="round" ${k === 'tone' ? '' : 'stroke-dasharray="1 0"'}/>`;
      pts.forEach((p, i) => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="${i === selected ? 5 : 3}" fill="${quarters[i].prime && k === 'tone' ? S.color : 'var(--paper)'}" stroke="${S.color}" stroke-width="1.8"/>`; });
    }
    // x labels + hit areas
    quarters.forEach((q, i) => {
      const x = L + i * bw;
      const [yr, qq] = q.q.split('-');
      s += `<text x="${x + bw / 2}" y="${H - B + 18}" text-anchor="middle" font-size="10" style="${i === selected ? 'fill:var(--ink);font-weight:600' : ''}">${qq}</text>`;
      if (qq === 'Q1' || i === 0) s += `<text x="${x + bw / 2}" y="${H - B + 34}" text-anchor="middle" font-size="10" style="fill:var(--ink-3)">${yr}</text>`;
      s += `<g class="qcol" data-i="${i}" tabindex="${i === selected ? 0 : -1}" role="button" aria-pressed="${i === selected}" aria-label="${q.q}: накал ${fmt(q.tone, 1)}, ${q.prime ? 'прайм' : 'спокойный'}"><rect class="qhit" x="${x}" y="${T}" width="${bw}" height="${ih + 40}" fill="transparent"/></g>`;
    });
    if (selected != null) s += `<rect x="${L + selected * bw + 1}" y="${T}" width="${bw - 2}" height="${ih}" fill="none" stroke="var(--ink)" stroke-width="1.5" pointer-events="none"/>`;
    s += `<text x="${L}" y="${T - 8}" font-size="10" style="fill:var(--ink-3)">шкала 0–10 · линии кроме «накала» нормированы к своему максимуму · столбики — объём чата и доля Димы</text>`;
    s += '</svg>';
    host.innerHTML = s;
    host.querySelectorAll('.qcol').forEach((g) => {
      g.addEventListener('click', () => select(+g.dataset.i, true));
      g.addEventListener('mouseenter', () => select(+g.dataset.i, false));
      g.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          select(clamp(selected + (e.key === 'ArrowRight' ? 1 : -1), 0, n - 1), true);
          host.querySelector(`.qcol[data-i="${selected}"]`)?.focus();
        }
      });
    });
  }
  function select(i, focus) { if (i === selected) return; selected = i; draw(); onSelect?.(quarters[i], i); if (focus) host.querySelector(`.qcol[data-i="${i}"]`)?.focus(); }
  draw();
  onSelect?.(quarters[selected], selected);
  return { redraw: draw, setActive(a) { active = a; draw(); } };
}

/* ======================= Живая кривая CPT ======================= */
export function cptCurve(host, rows, { totalSteps = 343, onPick, show = new Set(['loss', 'gn', 'lr']) } = {}) {
  const W = 920, H = 380, L = 50, R = 58, T = 24, B = 44;
  const iw = W - L - R, ih = H - T - B;
  const x = (s) => L + (s / totalSteps) * iw;
  const yL = (v) => T + ih - (v / 5.5) * ih;
  const gnMin = 0.8, gnMax = 4000;
  const yG = (v) => T + ih - ((Math.log10(clamp(v, gnMin, gnMax)) - Math.log10(gnMin)) / (Math.log10(gnMax) - Math.log10(gnMin))) * ih;
  const lrMax = 3e-5;
  const yR = (v) => T + ih - (v / lrMax) * ih * 0.28;
  let pick = rows.length - 1;

  function draw() {
    const last = rows[rows.length - 1];
    let s = `<svg class="curve" viewBox="0 0 ${W} ${H}" role="img" aria-label="Кривая loss CPT, шаги 1–${last.step} из ${totalSteps}">`;
    // future zone
    s += `<rect x="${x(last.step)}" y="${T}" width="${x(totalSteps) - x(last.step)}" height="${ih}" fill="url(#hatch)"/>`;
    s += `<defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="var(--rule-2)" stroke-width="2"/></pattern></defs>`;
    s += `<text x="${(x(last.step) + x(totalSteps)) / 2}" y="${T + 18}" text-anchor="middle" font-size="11" style="fill:var(--ink-3)">впереди ~${totalSteps - last.step} шагов</text>`;
    // grid loss
    for (let g = 0; g <= 5; g++) s += `<line x1="${L}" x2="${W - R}" y1="${yL(g)}" y2="${yL(g)}" stroke="var(--rule-2)"/><text x="${L - 8}" y="${yL(g) + 4}" text-anchor="end" font-size="10">${g}</text>`;
    s += `<text x="${L - 34}" y="${T - 8}" font-size="10" style="fill:var(--red)">loss</text>`;
    if (show.has('gn')) {
      for (const g of [1, 10, 100, 1000]) s += `<text x="${W - R + 8}" y="${yG(g) + 4}" font-size="10" style="fill:var(--teal)">${g}</text>`;
      s += `<text x="${W - 2}" y="${T - 8}" text-anchor="end" font-size="10" style="fill:var(--teal)">grad_norm, лог</text>`;
    }
    // x ticks
    for (let st = 0; st <= totalSteps; st += 50) s += `<line x1="${x(st)}" x2="${x(st)}" y1="${T + ih}" y2="${T + ih + 5}" stroke="var(--ink-3)"/><text x="${x(st)}" y="${T + ih + 18}" text-anchor="middle" font-size="10">${st}</text>`;
    s += `<text x="${W - R}" y="${H - 6}" text-anchor="end" font-size="10" style="fill:var(--ink-3)">шаг (batch 16 последовательностей)</text>`;
    // warmup band
    s += `<rect x="${x(0)}" y="${T}" width="${x(28) - x(0)}" height="${ih}" fill="var(--teal-soft)"/><text x="${x(14)}" y="${T + ih - 8}" text-anchor="middle" font-size="9" style="fill:var(--teal)">warmup</text>`;
    // lr area
    if (show.has('lr')) {
      const pts = rows.map((r) => `${x(r.step)},${yR(r.lr)}`);
      s += `<polygon points="${x(rows[0].step)},${yR(0)} ${pts.join(' ')} ${x(last.step)},${yR(0)}" fill="var(--ochre-soft)" stroke="var(--ochre)" stroke-width="1"/>`;
      s += `<text x="${x(30)}" y="${yR(3e-5) - 6}" font-size="9" style="fill:var(--ochre)">lr пик 3e-5</text>`;
    }
    if (show.has('gn')) s += `<polyline points="${rows.map((r) => `${x(r.step)},${yG(r.gn)}`).join(' ')}" fill="none" stroke="var(--teal)" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    if (show.has('loss')) {
      s += `<polyline points="${rows.map((r) => `${x(r.step)},${yL(r.loss)}`).join(' ')}" fill="none" stroke="var(--red)" stroke-width="2.8" stroke-linejoin="round"/>`;
      rows.forEach((r) => { s += `<circle cx="${x(r.step)}" cy="${yL(r.loss)}" r="2.6" fill="var(--paper)" stroke="var(--red)" stroke-width="1.5"/>`; });
    }
    const p = rows[pick];
    s += `<line x1="${x(p.step)}" x2="${x(p.step)}" y1="${T}" y2="${T + ih}" stroke="var(--ink)" stroke-width="1"/>`;
    s += `<circle cx="${x(p.step)}" cy="${yL(p.loss)}" r="6" fill="var(--red)" stroke="var(--paper)" stroke-width="2"/>`;
    if (show.has('gn')) s += `<circle cx="${x(p.step)}" cy="${yG(p.gn)}" r="4.5" fill="var(--teal)" stroke="var(--paper)" stroke-width="2"/>`;
    s += `<rect class="hit" x="${L}" y="${T}" width="${iw}" height="${ih}" fill="transparent"/>`;
    s += '</svg>';
    host.innerHTML = s;
    const svg = host.querySelector('svg');
    const onMove = (e) => {
      const r = svg.getBoundingClientRect();
      const sx = ((e.clientX - r.left) / r.width) * W;
      const step = ((sx - L) / iw) * totalSteps;
      let best = 0, bd = Infinity;
      rows.forEach((row, i) => { const d = Math.abs(row.step - step); if (d < bd) { bd = d; best = i; } });
      if (best !== pick) setPick(best);
    };
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerdown', onMove);
  }
  function setPick(i) { pick = clamp(i, 0, rows.length - 1); draw(); onPick?.(rows[pick], pick); }
  draw();
  onPick?.(rows[pick], pick);
  return { setPick, setShow(s) { show = s; draw(); }, get pick() { return pick; } };
}

/* ======================= Радар 5 осей ======================= */
export function radar(axes, layers, { size = 400, max = 5 } = {}) {
  const c = size / 2, r = size / 2 - 80;
  const ang = (i) => -Math.PI / 2 + (i / axes.length) * Math.PI * 2;
  const pt = (i, v) => [c + Math.cos(ang(i)) * (v / max) * r, c + Math.sin(ang(i)) * (v / max) * r];
  let s = `<svg class="radar" viewBox="0 0 ${size} ${size}" role="img" aria-label="Радар оценок по пяти осям">`;
  for (let g = 1; g <= max; g++) s += `<polygon points="${axes.map((_, i) => pt(i, g).join(',')).join(' ')}" fill="none" stroke="var(--rule)" stroke-width="${g === max ? 1.4 : .8}"/>`;
  axes.forEach((a, i) => {
    const [x2, y2] = pt(i, max);
    s += `<line x1="${c}" y1="${c}" x2="${x2}" y2="${y2}" stroke="var(--rule)"/>`;
    const [lx, ly] = pt(i, max + 1.2);
    s += `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="11" style="fill:var(--ink);font-weight:600">${esc(a.label)}</text><text x="${lx}" y="${ly + 13}" text-anchor="middle" font-size="9">${esc(a.sub)}</text>`;
  });
  for (let g = 1; g <= max; g++) { const [tx, ty] = pt(0, g); s += `<text x="${tx + 4}" y="${ty + 3}" font-size="8" style="fill:var(--ink-3)">${g}</text>`; }
  for (const L of layers) {
    s += `<polygon points="${L.values.map((v, i) => pt(i, v).join(',')).join(' ')}" fill="${L.fill}" stroke="${L.stroke}" stroke-width="${L.w || 2}" ${L.dash ? `stroke-dasharray="${L.dash}"` : ''} style="transition: all .4s"/>`;
    if (L.dots) L.values.forEach((v, i) => { const [px, py] = pt(i, v); s += `<circle cx="${px}" cy="${py}" r="3.5" fill="${L.stroke}"/><text x="${px}" y="${py - 7}" text-anchor="middle" font-size="9" style="fill:${L.stroke};font-weight:600">${fmt(v, 2)}</text>`; });
  }
  return s + '</svg>';
}

/* ======================= DPO: −log σ(βΔ) ======================= */
export function dpoPlot({ beta, delta }) {
  const W = 520, H = 240, L = 40, R = 14, T = 16, B = 34;
  const iw = W - L - R, ih = H - T - B;
  const xmin = -40, xmax = 40, ymax = 4;
  const x = (d) => L + ((d - xmin) / (xmax - xmin)) * iw;
  const y = (v) => T + ih - (Math.min(v, ymax) / ymax) * ih;
  const f = (d) => Math.log1p(Math.exp(-beta * d));
  let pts = [];
  for (let d = xmin; d <= xmax; d += 0.5) pts.push(`${x(d)},${y(f(d))}`);
  let s = `<svg class="lossplot" viewBox="0 0 ${W} ${H}" role="img" aria-label="Кривая DPO-loss">`;
  for (let g = 0; g <= ymax; g++) s += `<line x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}" stroke="var(--rule-2)"/><text x="${L - 6}" y="${y(g) + 4}" text-anchor="end" font-size="10">${g}</text>`;
  for (let d = -40; d <= 40; d += 20) s += `<text x="${x(d)}" y="${H - 14}" text-anchor="middle" font-size="10">${d > 0 ? '+' : ''}${d}</text>`;
  s += `<line x1="${x(0)}" x2="${x(0)}" y1="${T}" y2="${T + ih}" stroke="var(--ink-3)" stroke-dasharray="3 3"/>`;
  s += `<text x="${L + 4}" y="${T + ih - 6}" font-size="9" style="fill:var(--red)">модель предпочитает rejected</text><text x="${W - R - 4}" y="${T + ih - 6}" text-anchor="end" font-size="9" style="fill:var(--teal)">предпочитает chosen</text>`;
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="var(--red)" stroke-width="2.6"/>`;
  s += `<circle cx="${x(delta)}" cy="${y(f(delta))}" r="7" fill="var(--red)" stroke="var(--paper)" stroke-width="2"/>`;
  s += `<text x="${W / 2}" y="${H - 1}" text-anchor="middle" font-size="9" style="fill:var(--ink-3)">Δ = [log π(chosen) − log π_ref(chosen)] − [log π(rejected) − log π_ref(rejected)]</text>`;
  return s + '</svg>';
}
export const dpoLoss = (beta, delta) => Math.log1p(Math.exp(-beta * delta));
export { NS };
