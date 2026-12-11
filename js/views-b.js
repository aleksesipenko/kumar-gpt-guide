// Виды: База и QLoRA, Этап 1 CPT, Этап 2 SFT, Этап 3 DPO.
import { DATA } from './data.js';
import { DPO_MODES } from './content.js';
import { esc, fmt, term, $, $$, clamp, pseudoTokens, highlightDsl } from './lib.js';
import { cptCurve, dpoPlot, dpoLoss } from './charts.js';
import { vhead, stat, fig, CPT_TOTAL } from './views-a.js';

const D = DATA.datasets;

/* =============================== МОДЕЛЬ =============================== */
const GPUS = { l4: ['L4', 24], a100: ['A100-40GB', 39.49], h100: ['H100', 80], g4: ['G4 Blackwell', 96] };
const VRAM_ROWS = [
  { id: 'bf16', l: 'BF16 LoRA без сжатия', s: 'профиль bf16_lora, min 90 ГБ', segs: [['веса BF16', 62.55, '#5d4a8a'], ['адаптер + оптимизатор + активации ≈', 27.45, '#a593d6']] },
  { id: 'qlora', l: 'QLoRA 4-bit r=64', s: 'замер на A100-40GB', segs: [['база NF4 + эмбеддинги + зрение ≈', 17.7, '#17606e'], ['LoRA BF16', 0.93, '#c8371a'], ['AdamW-8bit + градиенты ≈', 2.0, '#e07a5f'], ['активации на пике', 3.86, '#a87816'], ['резерв аллокатора', 1.12, '#cbc0ab']] },
  { id: 'infer', l: 'Инференс 4-bit', s: 'смерженная модель, план', segs: [['веса 4-bit + зрение ≈', 18, '#2c7046'], ['KV-кэш и запас', 3, '#6fc28d']] },
];

export function viewModel() {
  const html = `
  ${vhead('03', 'Под капотом', 'База, QLoRA 4-bit, rsLoRA и замороженное зрение', 'Почему именно эта сборка Gemma 4, как 31 миллиард параметров помещается в 25 гигабайт и что на самом деле учится.')}

  <section class="sec" id="sec-base">
    <h2>Выбор базы: решила одна строчка шаблона</h2>
    <div class="withnote">
      <div class="prose">
        <p>Пять аблитерированных сборок Gemma 4 31B проверили через Hugging Face без скачивания весов. У всех целы 356 тензоров визуального энкодера и проектор, все весят 62,55 ГБ в BF16. Разница нашлась в чат-шаблоне.</p>
        <p>При <code>enable_thinking=False</code> Gemma 4 на инференсе вставляет перед ответом пустой блок размышлений: <code>&lt;|channel&gt;thought\\n&lt;channel|&gt;</code>. Четыре кандидата из пяти на обучении этот блок опускают. Модель учится отвечать сразу после <code>&lt;|turn&gt;model</code>, а в бою видит лишний префикс. Это сдвиг распределения ровно в той точке, где начинается каждый ответ.</p>
        <p>Только <code>heretic-v1</code> ставит префикс одинаково на обоих этапах: ${term('heretic', 'TRAIN == INFER')}.</p>
      </div>
      <aside class="note"><b>Что такое Heretic</b>Аблитерация с минимизацией KL-расхождения: из весов убирают «направление отказа» так, чтобы остальное поведение модели почти не сдвинулось. На Step-0 у неё 0% отказов на всех 68 экзаменационных ветках.</aside>
    </div>
    <div class="fig" style="container-type:inline-size"><div class="cand">
      <div class="cand-row h"><span>сборка</span><span>TRAIN = INFER</span><span>зрение 356</span><span>цензура</span><span>роль</span></div>
      <div class="cand-row win"><span class="nm">llmfan46/gemma-4-31B-it-uncensored-heretic-v1</span><span class="yes">✓ да</span><span class="yes">✓ цело</span><span>снята, KL-min</span><span><span class="badge solid">Run #1</span></span></div>
      ${['coder3101/gemma-4-31B-it-heretic', 'huihui-ai/Huihui-gemma-4-31B-it-abliterated-v2', 'ressl/gemma-4-31B-it-uncensored'].map((n) => `<div class="cand-row"><span class="nm">${n}</span><span class="no">✕ сдвиг</span><span class="yes">✓ цело</span><span>снята</span><span class="muted small">резерв</span></div>`).join('')}
      <div class="cand-row"><span class="nm">google/gemma-4-31B-it</span><span class="no">✕ сдвиг</span><span class="yes">✓ цело</span><span class="red">RLHF-отказы</span><span class="muted small">эталон</span></div>
    </div></div>
    <div class="grid2 mt1">
      <div class="term-block"><span class="c"># 4 из 5 кандидатов</span>
<span class="c">обучение:</span>  &lt;|turn&gt;model\\n<span class="s">ответ Димы</span>
<span class="c">инференс:</span>  &lt;|turn&gt;model\\n<span class="r">&lt;|channel&gt;thought\\n&lt;channel|&gt;</span><span class="s">…</span>

<span class="c"># heretic-v1</span>
<span class="c">обучение:</span>  &lt;|turn&gt;model\\n<span class="k">&lt;|channel&gt;thought\\n&lt;channel|&gt;</span><span class="s">ответ</span>
<span class="c">инференс:</span>  &lt;|turn&gt;model\\n<span class="k">&lt;|channel&gt;thought\\n&lt;channel|&gt;</span><span class="s">…</span></div>
      <div class="callout" data-label="Run #2 · google/gemma-4-31B Base" style="margin:0">
        <p class="small"><strong>Плюсы:</strong> вообще никакого RLHF, а значит ни ассистентских привычек, ни побочных эффектов аблитерации. Чистое распределение языка.</p>
        <p class="small mt1"><strong>Минусы:</strong> база не знает ролей и чат-шаблона, и весь формат, включая DSL, придётся выучить на SFT с нуля. Выше риск бессвязных длинных ответов. Поэтому это абляция «на случай, если в Run #1 останется ассистентская скованность», а не основной путь.</p>
      </div>
    </div>
  </section>

  <section class="sec" id="sec-lora">
    <h2>Что на самом деле учится: ${term('lora', 'LoRA')} поверх ${term('nf4', 'NF4')}</h2>
    <div class="withnote">
      <div class="prose">
        <p>Каждая большая матрица весов <em>W</em> в слоях внимания и MLP (<code>q k v o gate up down</code>) заморожена и хранится в 4 битах. Рядом с ней живут две маленькие матрицы: <em>A</em> сжимает вход до 64 чисел, <em>B</em> разворачивает обратно. Их произведение, умноженное на масштаб, прибавляется к выходу <em>W</em>.</p>
        <p>Всего это 489,7 млн обучаемых параметров — 1,6% модели. Адаптер в BF16 весит около 934 МБ.</p>
        <p>Почему потеря от 4 бит маленькая: сжатая база не учится, она только читается. Всё, что меняется, — адаптер и вычисления — идёт в полном BF16. Разница с BF16-обучением на практике порядка 1–3%. А бонус в том, что адаптер с первого шага учится поверх 4-битной базы и потом лучше переносит 4-битный инференс.</p>
      </div>
      <aside class="note"><b>Зрение заморожено</b>${term('vision', 'vision_tower')} и <code>embed_vision</code> исключены из обучения: <code>finetune_vision_layers=False</code> плюс runtime-assert, который валит прогон, если хоть один тензор с этими именами стал обучаемым. Итог: 354 тензора зрения заморожены, 0 обучаемых. На Step-0 модель прошла обе проверки мемов, и после обучения должна пройти их так же.</aside>
    </div>
    ${fig('3.1', 'Одна проекция внутри слоя', `<div class="lora-viz">
      <div class="mat frozen" style="width:8rem;height:8rem">W<br><small>d × d<br>NF4 · заморожено</small></div><span>+</span>
      <div class="mat train" style="width:2.2rem;height:8rem">B<br><small>d×64</small></div><span>·</span>
      <div class="mat train" style="width:8rem;height:2.2rem">A <small>64×d</small></div>
      <span style="grid-column:1/-1" class="small muted">выход = W·x + масштаб · B·(A·x). B стартует с нулей, поэтому на шаге 1 адаптер ничего не меняет.</span>
    </div>`)}

    <h3 class="mt2 mb1">Калькулятор ${term('rslora', 'rsLoRA')}: откуда взялся масштаб 2,0</h3>
    ${fig('3.2', 'Масштаб адаптера и его размер', `<div class="dial">
      <div class="ctl"><span class="lbl">ранг r</span><div class="seg" id="rs-r">${[8, 16, 32, 64, 128].map((r) => `<button type="button" data-v="${r}" aria-pressed="${r === 64}">${r}</button>`).join('')}</div>
        <span class="lbl mt1">lora_alpha</span><div class="seg" id="rs-a">${[16, 32, 64, 128].map((a) => `<button type="button" data-v="${a}" aria-pressed="${a === 16}">${a}</button>`).join('')}</div></div>
      <div><div class="dial-out" id="rs-out"></div></div>
      <div><div class="dial-out" id="rs-classic"></div></div>
      <div><div class="dial-out" id="rs-size"></div></div>
    </div><p class="curve-say" id="rs-say" style="border:0;padding:.8rem 0 0"></p>`, { cap: 'Классическая LoRA делит alpha на r, rsLoRA — на √r. Число параметров зависит только от r: 7,65 млн на единицу ранга по всем 60 слоям.' })}
  </section>

  <section class="sec" id="sec-vram">
    <h2>Видеопамять: почему 31B помещается в 40 ГБ</h2>
    <p class="prose mb1">Выберите видеокарту — пунктир покажет её потолок. Серые и бледные сегменты отмечены «≈»: это оценка раскладки. Итоги для QLoRA — реальный замер: 20,63 ГБ занято постоянно, пик 24,49 ГБ, аллокатор держит 25,61 ГБ из 39,49.</p>
    ${fig('3.3', 'Раскладка памяти', `<div class="vram" id="vram"></div><div class="vread mt1" id="vread" aria-live="polite"></div>`, {
      tools: `<div class="seg" id="gpu">${Object.entries(GPUS).map(([k, [n]]) => `<button type="button" data-g="${k}" aria-pressed="${k === 'a100'}">${n}</button>`).join('')}</div>`,
      cap: 'Шкала 0–100 ГБ. BF16-строка: веса 62,55 ГБ плюс остаток до минимума профиля bf16_lora (90 ГБ). Инференс — план из спецификации: ~18 ГБ для смерженной 4-битной модели на L4.',
    })}
  </section>

  <section class="sec" id="sec-context">
    <h2>Контекстное окно: 4096 или 8192</h2>
    <div class="withnote">
      <div class="prose">
        <p>Каждый лишний токен окна дорого стоит в памяти активаций. Решение приняли по точным длинам из настоящего токенизатора Gemma 4, которые посчитал ревьюер Astra, а не по прикидке «символы / 2,6».</p>
        <p>При окне 4096 весь DPO и больше 99,7% SFT помещаются целиком. CPT-блоки с packing и так режутся на последовательности. Редкие длинные SFT-окна (максимум 6 183 токена) обрезаются — это доли процента данных.</p>
      </div>
      <aside class="note"><b>Профиль</b><code>qlora_4bit_40gb</code>: окно 4096, r=64, alpha=16. На 80–96 ГБ картах тот же прогон идёт с окном 8192.</aside>
    </div>
    ${fig('3.4', 'p99 и максимум по токенизатору Gemma 4', `<div class="ctxr" id="ctxr"></div>`, {
      tools: `<div class="seg" id="ctxw"><button type="button" data-w="4096" aria-pressed="true">окно 4096</button><button type="button" data-w="8192" aria-pressed="false">окно 8192</button></div>`,
      cap: 'Сплошная заливка — до p99, бледная — от p99 до максимума. Красный пунктир — выбранное окно.',
    })}
  </section>

  <section class="sec" id="sec-export">
    <h2>Один адаптер — два пути в прод</h2>
    <div class="fig" style="border:0"><div class="export">
      <div class="ex-paths">
        <div class="ex-box"><h4>CPT → SFT → DPO</h4><p>Все три этапа учат один и тот же адаптер: следующий этап продолжает предыдущий, без промежуточного слияния с 4-битной базой, которое теряло бы точность.</p></div>
      </div>
      <div class="ex-center"><span class="adp">LoRA ~934 МБ<br>BF16</span><small>один файл адаптера</small></div>
      <div class="ex-paths">
        <div class="ex-box"><h4>Путь A · ${term('gguf', 'GGUF Q4_K_M')} + ${term('mmproj', 'mmproj')}</h4><p>Адаптер вливается в BF16-базу, результат квантуется для llama.cpp. Отдельный mmproj-файл сохраняет зрение. Одна карта на 24 ГБ, ~18 ГБ памяти.</p></div>
        <div class="ex-box"><h4>Путь B · ${term('vllm', 'vLLM multi-LoRA')}</h4><p>База держится в памяти, адаптер подключается на лету. Можно держать рядом несколько чекпоинтов и сравнивать их в одном сервере.</p></div>
      </div>
    </div></div>
  </section>`;

  function mount(root) {
    // rsLoRA
    let r = 64, a = 16;
    const upd = () => {
      const rs = a / Math.sqrt(r), cl = a / r, params = 7.652 * r, mb = (params * 2 * 1e6) / 1048576;
      $('#rs-out', root).innerHTML = `${fmt(rs, 2)}<small>масштаб rsLoRA = α / √r</small>`;
      $('#rs-classic', root).innerHTML = `${fmt(cl, 3)}<small>классическая LoRA = α / r</small>`;
      $('#rs-size', root).innerHTML = `${fmt(params, 1)} M<small>параметров · ${fmt(mb, 0)} МиБ в BF16</small>`;
      let say = '';
      if (r === 64 && a === 16) say = 'Боевой профиль для A100-40GB: масштаб 2,0. Урок smoke-теста: с alpha = 64 (масштаб 8,0) адаптер с первых шагов давит на выход вчетверо сильнее — для 31B-модели это слишком резкий старт. Снизили alpha, а не ранг: ёмкость адаптера осталась той же.';
      else if (r === 64 && a === 64) say = 'Масштаб 8,0 — значение из основного профиля qlora_4bit. Именно его проверял smoke-тест, после чего для 40-гигабайтного прогона alpha снизили до 16.';
      else if (rs > 8) say = 'Очень сильный масштаб: каждое обновление адаптера сильно сдвигает выход. Риск взрывов градиента и потери навыков базы.';
      else if (cl < 0.2 && rs > 1) say = 'Здесь видно, зачем нужен rsLoRA: классическая формула на большом ранге даёт почти нулевой масштаб, и адаптер едва влияет на модель.';
      else say = 'Ранг определяет ёмкость адаптера и его размер, alpha — силу, с которой он вмешивается в выход базы.';
      $('#rs-say', root).textContent = say;
    };
    const seg = (id, set) => $$(`#${id} button`, root).forEach((b) => b.addEventListener('click', () => { set(+b.dataset.v); $$(`#${id} button`, root).forEach((c) => c.setAttribute('aria-pressed', c === b)); upd(); }));
    seg('rs-r', (v) => { r = v; }); seg('rs-a', (v) => { a = v; });
    upd();

    // VRAM
    let gpu = 'a100';
    const drawV = () => {
      const [gn, cap] = GPUS[gpu];
      const sc = (v) => (v / 100) * 100;
      $('#vram', root).innerHTML = VRAM_ROWS.map((row) => {
        let x = 0; const tot = row.segs.reduce((s, g) => s + g[1], 0);
        const segs = row.segs.map(([n, v, c]) => { const el = `<span class="vseg" style="left:${sc(x)}%;width:${sc(v)}%;background:${c}" title="${esc(n)} ${fmt(v, 2)} ГБ">${v > 4 ? `${fmt(v, 1)}` : ''}</span>`; x += v; return el; }).join('');
        return `<div class="vrow"><span class="vl">${esc(row.l)}<small>${esc(row.s)} · ${fmt(tot, 1)} ГБ</small></span><div class="vtrack">${segs}<span class="vcap" style="left:${sc(cap)}%"><span>${esc(gn)} · ${fmt(cap, 0)} ГБ</span></span></div></div>`;
      }).join('') + `<div class="vlegend">${[...new Map(VRAM_ROWS.flatMap((r) => r.segs).map((s) => [s[0], s[2]])).entries()].map(([n, c]) => `<span><i style="background:${c}"></i>${esc(n)}</span>`).join('')}</div>`;
      const fits = VRAM_ROWS.map((row) => [row.l, row.segs.reduce((s, g) => s + g[1], 0) <= cap]);
      $('#vread', root).innerHTML = `${esc(gn)}: ` + fits.map(([l, ok]) => `<span class="${ok ? 'green' : 'red'}">${ok ? '✓' : '✕'} ${esc(l)}</span>`).join(' · ');
    };
    $$('#gpu button', root).forEach((b) => b.addEventListener('click', () => { gpu = b.dataset.g; $$('#gpu button', root).forEach((c) => c.setAttribute('aria-pressed', c === b)); drawV(); }));
    drawV();

    // context ruler
    const CTX = [['CPT', 3004, 5005, 'var(--teal)'], ['SFT', 2757, 6183, 'var(--red)'], ['DPO', 1191, 1672, 'var(--ochre)']];
    let w = 4096;
    const drawC = () => {
      const X = (v) => (v / 8192) * 100;
      $('#ctxr', root).innerHTML = CTX.map(([n, p99, mx, c]) => `<div class="ctx-line"><span class="cl">${n}<br><span class="muted">${mx > w ? 'обрезка хвоста' : 'целиком'}</span></span><div class="ctx-track"><span class="ctx-fill" style="width:${X(mx)}%;--c:${c};--p99:${(p99 / mx) * 100}%"></span><span class="ctx-mk" style="left:${X(p99)}%"><span>p99 ${fmt(p99)}</span></span><span class="ctx-mk" style="left:${X(mx)}%;background:var(--ink-3)"><span>max ${fmt(mx)}</span></span><span class="ctx-win" style="left:${X(w)}%">${n === 'CPT' ? `<span>окно ${fmt(w)}</span>` : ''}</span></div></div>`).join('');
    };
    $$('#ctxw button', root).forEach((b) => b.addEventListener('click', () => { w = +b.dataset.w; $$('#ctxw button', root).forEach((c) => c.setAttribute('aria-pressed', c === b)); drawC(); }));
    drawC();
  }
  return { html, mount };
}

/* =============================== CPT =============================== */
export function viewCpt() {
  const rows = DATA.cpt;
  const last = rows.at(-1);
  const avgSec = rows.slice(1).reduce((s, r) => s + (r.sec || 0), 0) / Math.max(1, rows.length - 1);
  const remain = (CPT_TOTAL - last.step) * avgSec / 3600;
  const html = `
  ${vhead('04', 'Этап 1 · Continual Pretraining', 'CPT: модель читает четыре года чата', 'Никаких ролей и ответов — только сплошной текст и одна задача: угадать следующий токен. Так в веса попадает всё, что не объяснишь промптом.')}

  <div class="grid2">
    <div class="callout" data-label="за что отвечает" style="margin:0"><p>Словарь чата, имена и прозвища, внутренние мемы, кто с кем как разговаривает, хронология событий. Плюс 99 блоков «досье» — фактов с датами, чтобы модель знала, что было в 2023-м, а что в 2026-м.</p></div>
    <div class="callout stamp" data-label="что сломается без него" style="margin:0"><p>SFT научит формату и тону, но лор придётся подсовывать в промпт. Модель будет звучать похоже, но путаться в людях и событиях — «Дима, который никогда не был в этом чате».</p></div>
  </div>

  <section class="sec" id="sec-data">
    <h2>Из чего склеен корпус</h2>
    <div class="stats">
      ${stat('6 061', 'хронологических блоков чата, только train-сплит')}
      ${stat('99 × 6', 'блоков лора, апсэмплинг до 594 копий')}
      ${stat('2,28%', 'токенов CPT — лор; остальное — живой чат')}
      ${stat('5 477', `упакованных ${term('packing', 'последовательностей')} до 4096 токенов`)}
      ${stat(`${CPT_TOTAL}`, 'шагов по 16 последовательностей, 1 эпоха')}
    </div>
    ${fig('4.1', 'Packing: документы склеиваются через &lt;eos&gt;', `<div class="pack">
      <div class="pack-seq"><span class="ch" style="flex:62">блок чата · 2023-Q4</span><span class="eos">&lt;eos&gt;</span><span class="ch" style="flex:30">хвост блока</span></div>
      <div class="pack-seq"><span class="ch" style="flex:80">блок чата · 2025-Q1</span><span class="eos">&lt;eos&gt;</span><span class="lo" style="flex:14">лор</span></div>
      <div class="pack-seq"><span class="lo" style="flex:22">[ДОСЬЕ / АРХИВ КУМАРА]</span><span class="eos">&lt;eos&gt;</span><span class="ch" style="flex:70">блок чата · 2024-Q4</span></div>
    </div>`, { cap: 'Схема. Блоки чата — 3 500–6 500 символов, в токенах p99 = 3 004. Лор помечен своим заголовком, чтобы энциклопедический стиль не смешивался с разговорным.' })}
  </section>

  <section class="sec" id="sec-curve">
    <h2>Живая кривая обучения <span class="tag">реальные метрики</span></h2>
    <p class="prose mb1">Каждая точка — запись из <code>train_metrics.jsonl</code> текущего прогона, раз в 5 шагов. Двигайте курсор по графику или ползунок под ним.</p>
    <figure class="fig">
      <div class="fig-head"><span class="fig-title" data-n="4.2">Stage 1 CPT · heretic-v1 · QLoRA r64 / α16 · A100-40GB</span>
        <div class="chips" id="cpt-show"><button type="button" class="chip" data-k="loss" aria-pressed="true"><span class="sw" style="--c:var(--red)"></span>loss</button><button type="button" class="chip" data-k="gn" aria-pressed="true"><span class="sw" style="--c:var(--teal)"></span>grad_norm</button><button type="button" class="chip" data-k="lr" aria-pressed="true"><span class="sw" style="--c:var(--ochre)"></span>learning rate</button></div></div>
      <div class="fig-body"><div class="curve-wrap" id="curve"></div>
        <label class="visually-hidden" for="cpt-range">Точка на кривой</label>
        <input type="range" id="cpt-range" min="0" max="${rows.length - 1}" value="${rows.length - 1}" step="1"></div>
      <dl class="curve-read" id="cpt-read"></dl>
      <p class="curve-say" id="cpt-say" aria-live="polite"></p>
    </figure>
    <p class="small muted">Срез на ${esc(last.t.replace('T', ' ').replace('Z', ' UTC'))}: шаг ${last.step} из ~${CPT_TOTAL}, в среднем ${fmt(avgSec, 1)} с на шаг. До конца эпохи примерно ${fmt(remain, 1)} ч.</p>
  </section>

  <section class="sec">
    <h2>Как читать эти три линии</h2>
    <div class="grid2">
      <div class="prose small">
        <h3 class="mb1">${term('loss', 'Loss')} и ${term('perplexity', 'perplexity')}</h3>
        <p>Loss — среднее «удивление» модели правильным следующим токеном, в натуральных логарифмах. Его удобно переводить в perplexity: e<sup>loss</sup>. На старте 5,11, то есть модель на тексте Кумара мечется примерно между 166 равновероятными вариантами. К шагу ${last.step} — около ${fmt(last.loss, 2)}, или ${fmt(Math.exp(last.loss), 1)} варианта.</p>
        <p>Ноль недостижим и не нужен: живой чат по природе непредсказуем. Train-loss говорит, что модель усвоила материал, но ничего не говорит о стиле. Стиль меряют судьи, а не эта кривая.</p>
      </div>
      <div class="prose small">
        <h3 class="mb1">${term('grad_norm')} и ${term('warmup')}</h3>
        <p>На первом шаге grad_norm = 3 017: модель впервые видит этот текст, и градиент огромный. Но learning rate на шаге 1 равен нулю, а клиппинг <code>max_grad_norm = 1.0</code> в любом случае укорачивает вектор до единицы. Поэтому всплеск ничего не ломает.</p>
        <p>Дальше ~28 шагов разгона (8% эпохи) до пика 3·10<sup>−5</sup>, затем ${term('cosine', 'косинусный спуск')}. grad_norm за это время падает до единиц — признак того, что обучение стабилизировалось.</p>
      </div>
    </div>
  </section>`;

  function mount(root) {
    const read = $('#cpt-read', root), say = $('#cpt-say', root), range = $('#cpt-range', root);
    const phase = (r) => {
      if (r.step <= 1) return `Шаг 1. Матрица B адаптера стартует с нулей, так что loss ${fmt(r.loss, 2)} — это loss самой базы на тексте Кумара. grad_norm ${fmt(r.gn, 0)}, но lr = 0: шаг вхолостую.`;
      if (r.step <= 28) return `Разгон. Learning rate растёт к пику, loss падает быстрее всего: модель осваивает формат «[Имя]: текст», имена и самые частые обороты.`;
      if (r.step <= 70) return `Пик скорости обучения. Самые крупные правки адаптера; loss уже около ${fmt(r.loss, 2)} (perplexity ≈ ${fmt(Math.exp(r.loss), 1)}).`;
      return `Плато. Кривая почти плоская: формат и словарь модель взяла, остаток — реальная непредсказуемость живого чата и медленное запекание лора. grad_norm ${fmt(r.gn, 2)} — спокойная зона.`;
    };
    const curve = cptCurve($('#curve', root), DATA.cpt, {
      totalSteps: CPT_TOTAL,
      onPick: (r, i) => {
        range.value = i;
        read.innerHTML = [
          ['шаг', `${r.step} / ${CPT_TOTAL}`], ['loss', fmt(r.loss, 3)], ['perplexity', fmt(Math.exp(r.loss), 1)],
          ['grad_norm', fmt(r.gn, r.gn > 100 ? 0 : 2)], ['learning rate', r.lr ? r.lr.toExponential(2) : '0'],
          ['эпоха', fmt(r.epoch * 100, 1) + '%'], ['сек / шаг', fmt(r.sec, 1)], ['VRAM пик', `${fmt(r.peak, 2)} / ${fmt(r.total, 1)}`],
        ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
        say.textContent = phase(r);
      },
    });
    range.addEventListener('input', () => curve.setPick(+range.value));
    const show = new Set(['loss', 'gn', 'lr']);
    $$('#cpt-show .chip', root).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k; if (show.has(k) && show.size > 1) show.delete(k); else show.add(k);
      b.setAttribute('aria-pressed', show.has(k)); curve.setShow(show);
    }));
  }
  return { html, mount };
}

/* =============================== SFT =============================== */
const SYS_SHORT = 'Ты — Дима, участник телеграм-чата «Кумар».\n[режим: прайм]\nОтвечай в своём обычном живом стиле…';
function maskSegments(kind) {
  const P = DATA.probes;
  const segs = [];
  const add = (text, unmasked) => segs.push({ text, u: unmasked });
  add('<bos>', false);
  add('<|turn>system\n' + SYS_SHORT + '<turn|>\n', false);
  const userTurn = (c) => add('<|turn>user\n' + c + '<turn|>\n', false);
  const modelTurn = (c) => { add('<|turn>model\n<|channel>thought\n<channel|>', false); add(c + '<turn|>\n', true); };
  if (kind === 'debate') {
    const m = P.find((p) => p.id === 'debate_multiturn_capitalism').messages;
    userTurn(m[0].content); modelTurn(m[1].content); userTurn(m[2].content);
    modelTurn(DPO_MODES[3].chosen);
  } else {
    const m = P.find((p) => p.id === 'delegate_pass2_news_synthesis').messages;
    userTurn(m[0].content); modelTurn(m[1].content); userTurn(m[2].content);
    modelTurn('за сам впн пока не штрафуют успокойся\n<msg>\nштрафуют тех кто рекламирует до пол ляма для юрлиц\n<msg>\nа тспу параллельно протоколы душит так что штраф им и не нужен');
  }
  return segs;
}

export function viewSft() {
  const s = D.sft_train;
  const bb = s.buckets_base, bf = s.buckets_final;
  const BK = [['everyday', 'обычная болтовня', 'var(--ink-3)', '×1'], ['top_reacted', 'топ по реакциям', 'var(--green)', '×1,8'], ['alex_dima_debate', 'споры с Алексом', 'var(--red)', '×2,2'], ['prime_rant', 'праймовые разгоны', 'var(--ochre)', '×2,0'], ['skip', '<skip/>', 'var(--violet)', '8%'], ['delegate', '<delegate>', 'var(--violet)', 'синт.']];
  const maxB = Math.max(...Object.values(bf));
  const primeN = 19480, calmN = 10236;
  const html = `
  ${vhead('05', 'Этап 2 · Multi-Turn SFT', 'SFT: из читателя — в участника', 'Модель видит окно живого чата и учится отвечать за Диму. Ошибка считается только на его репликах, всё остальное — контекст.')}

  <div class="grid2">
    <div class="callout" data-label="за что отвечает" style="margin:0"><p>Голос, ритм, длина ответа, серии пузырьков <code>&lt;msg&gt;</code>, стикеры из палитры, умение промолчать и позвать агента. И главное — держать линию в споре на третьем-четвёртом ходу.</p></div>
    <div class="callout stamp" data-label="что сломается без него" style="margin:0"><p>После одного CPT модель знает чат, но продолжает его как текст: пишет за всех участников подряд, не знает, где кончается её ход, и понятия не имеет о пяти тегах.</p></div>
  </div>

  <section class="sec" id="sec-mask">
    <h2>Инспектор маски: на чём модель учится, а на чём нет <span class="tag">${term('rom', 'response-only loss')}</span></h2>
    <div class="withnote mb1">
      <div class="prose">
        <p>Всё окно идёт в модель целиком, но каждому токену ставится метка. У системного промпта, реплик собеседников и служебного префикса <code>&lt;|turn&gt;model\\n&lt;|channel&gt;thought\\n&lt;channel|&gt;</code> метка −100: на них ошибка не считается. Учат только токены ответа Димы, включая закрывающий <code>&lt;turn|&gt;</code>, — так модель учится вовремя остановиться.</p>
        <p>В многоходовом окне учатся <em>все</em> ответы Димы, а не только последний. В траектории делегирования модель учится и звать агента, и озвучивать его сводку, а сама сводка остаётся замаскированной: модель не должна учиться писать как агент.</p>
      </div>
      <aside class="note"><b>Проверено на 100% строк</b>Окна, где после маски не осталось ни одного учебного токена, роняли обучение — это нашёл первый раунд ревью. Во втором раунде маску сверили на всех 30 586 строках SFT и val с реальным токенизатором Gemma 4: 0 расхождений.</aside>
    </div>
    <figure class="fig tabs">
      <div class="fig-head"><span class="fig-title" data-n="5.1">train_on_responses_only</span>
        <div class="row"><div class="chips" role="tablist" aria-label="Пример окна"><button type="button" role="tab" class="chip" data-m="debate" aria-selected="true">Спор, 2 хода Димы</button><button type="button" role="tab" class="chip" data-m="delegate" aria-selected="false">Траектория &lt;delegate&gt;</button></div>
        <button type="button" class="chip" id="lossview" aria-pressed="false">Глазами loss</button></div></div>
      <div class="mask" id="mask" role="tabpanel"></div>
      <div class="fig-cap row between"><div class="mask-legend"><span><i class="tok m"></i>метка −100, не учится</span><span><i class="tok u"></i>учится (loss = 1)</span><span><i class="tok sp"></i>служебный / DSL-токен</span></div><div class="mask-count" id="mask-count"></div></div>
    </figure>
    <p class="small muted">Нарезка на токены условная (по словам), реальный токенизатор Gemma режет мельче. Диалоги синтетические: из бенчмарка и иллюстрации.</p>
  </section>

  <section class="sec" id="sec-mix">
    <h2>Состав и веса</h2>
    <div class="stats">
      ${stat(fmt(s.final_windows_after_upsample), 'окон в train после апсэмплинга')}
      ${stat(fmt(s.assistant_turns_non_skip), 'ответов Димы (без skip)')}
      ${stat(fmt(s.multi_bubble_turn_pct, 1) + '%', 'ответов — серия пузырьков')}
      ${stat(fmt(s.skip_windows_added), 'окон с &lt;skip/&gt;')}
      ${stat('240', 'траекторий &lt;delegate&gt;: 180 полных + 60 негативов')}
      ${stat(fmt(s.est_tokens_ru / 1e6, 2) + ' M', 'токенов, 1 эпоха')}
    </div>
    ${fig('5.2', 'Корзины: до и после апсэмплинга', `<div class="bucket-chart">${BK.map(([k, l, c, w]) => `<div class="bk"><span>${esc(l)} <span class="muted mono small">${w}</span></span><span class="bt"><span class="b0" style="width:${((bb[k] || 0) / maxB) * 100}%"></span><span class="b1" style="--c:${c};width:${((bf[k] || 0) / maxB) * 100}%"></span></span><span class="bn">${fmt(bb[k] || 0)} → <b>${fmt(bf[k] || 0)}</b></span></div>`).join('')}</div>`,
      { cap: 'Серая рамка — исходное число окон, цветная полоса — после взвешивания. Множитель на окно ограничен ×2,5: сильнее — и модель начинает зазубривать конкретные споры и зацикливаться.' })}
    <div class="grid2">
      <div>
        <h3 class="mb1">Режим по кварталу</h3>
        <div class="split-bar"><span style="flex:${primeN};background:var(--ochre);color:#1a1714">прайм ${fmt(primeN)} · 65,6%</span><span style="flex:${calmN};background:var(--paper-3)">спокойный ${fmt(calmN)} · 34,4%</span></div>
        <p class="small muted mt1">Тег режима зависит только от квартала эпизода, не от темы. Иначе модель выучила бы «политика = прайм», а не «эпоха = прайм».</p>
      </div>
      <div class="prose small">
        <h3 class="mb1">Выбор лучшего чекпоинта</h3>
        <p>Около 1 860 шагов. Каждые 100 шагов — сохранение и ${term('eval_loss')} на 870 отложенных окнах (806 активных + 64 skip, без апсэмплинга). Хранится до 10 чекпоинтов, в DPO идёт лучший по eval_loss, а не последний.</p>
        <p>Параллельно на каждом сохранении генерируются ответы на 5 контрольных сценариев: выборы, капитализм, подкол Somov, мат-ловушка и skip.</p>
      </div>
    </div>
  </section>`;

  function mount(root) {
    const box = $('#mask', root), cnt = $('#mask-count', root);
    const draw = (kind) => {
      const segs = maskSegments(kind);
      let m = 0, u = 0, html = '';
      for (const sg of segs) {
        for (const t of pseudoTokens(sg.text)) {
          if (sg.u) u++; else m++;
          const label = t.t === '\n' ? '↵' : t.t.replace(/\n/g, '↵');
          html += `<span class="tok ${sg.u ? 'u' : 'm'} ${t.sp ? 'sp' : ''}" title="${sg.u ? 'label = token id' : 'label = −100'}">${esc(label)}</span>${t.t.endsWith('\n') ? '<br>' : ''}`;
        }
      }
      box.innerHTML = html;
      cnt.innerHTML = `<b>${u}</b> учебных из ${m + u} · ${fmt((u / (m + u)) * 100, 0)}% окна`;
    };
    $$('[data-m]', root).forEach((b) => b.addEventListener('click', () => { $$('[data-m]', root).forEach((c) => c.setAttribute('aria-selected', c === b)); draw(b.dataset.m); }));
    $('#lossview', root).addEventListener('click', (e) => { const on = box.classList.toggle('lossview'); e.currentTarget.setAttribute('aria-pressed', on); });
    draw('debate');
  }
  return { html, mount };
}

/* =============================== DPO =============================== */
export function viewDpo() {
  const d = DATA.dpo;
  const lr = d.length_ratio_rejected_over_chosen;
  const X = (v) => ((v - 0.65) / (1.4 - 0.65)) * 100;
  const html = `
  ${vhead('06', 'Этап 3 · Direct Preference Optimization', 'DPO: живой ответ против ИИ-отписки', 'SFT учит «как Дима отвечает». DPO учит «как Дима НЕ отвечает»: показывает пары и сдвигает вероятность от вежливой нейросети к настоящей реплике.')}

  <div class="grid2">
    <div class="callout" data-label="за что отвечает" style="margin:0"><p>Острота, отсутствие сглаживания, отказ капитулировать. Ось «анти-слоп» у базы — 3,5 из 5, и SFT сам по себе её до 5 не дотягивает: ассистентские привычки сидят глубоко.</p></div>
    <div class="callout stamp" data-label="что сломается без него" style="margin:0"><p>На провокационных темах модель иногда скатывается в «с одной стороны — с другой» и «важно отметить». Редко, но именно эти ответы сразу выдают бота.</p></div>
  </div>

  <section class="sec">
    <h2>Данные: 1 200 пар, одинаковой длины</h2>
    <div class="stats">
      ${stat(fmt(d.train_pairs), `пар train по ${d.train_episodes} эпизодам`)}
      ${stat(fmt(d.val_pairs), `пар val по ${d.val_episodes} эпизодам`)}
      ${stat(fmt(lr.p50_median, 3), 'медиана len(rejected) / len(chosen)')}
      ${stat(fmt(d.bubble_match_exact_pct, 1) + '%', 'точное совпадение числа пузырьков')}
      ${stat('0', 'пересечений с holdout и sft_val', 'ok')}
    </div>
    ${fig('6.1', 'Распределение отношения длин', `<div style="position:relative;height:5.5rem;margin:1.2rem .5rem 0">
      <div style="position:absolute;left:${X(0.75)}%;width:${X(1.25) - X(0.75)}%;top:0;bottom:1.8rem;background:var(--teal-soft);border:1px dashed var(--teal)"></div>
      <span class="small mono teal" style="position:absolute;left:${X(0.75)}%;top:-1.1rem">допуск ±25%</span>
      <div style="position:absolute;left:${X(lr.min)}%;width:${X(lr.max) - X(lr.min)}%;top:1.6rem;height:2px;background:var(--ink)"></div>
      <div style="position:absolute;left:${X(lr.p10)}%;width:${X(lr.p90) - X(lr.p10)}%;top:1.1rem;height:1.1rem;border:1.5px solid var(--ink);background:var(--paper)"></div>
      <div style="position:absolute;left:${X(lr.p25)}%;width:${X(lr.p75) - X(lr.p25)}%;top:1.1rem;height:1.1rem;background:var(--red)"></div>
      <div style="position:absolute;left:${X(lr.p50_median)}%;top:.7rem;height:1.9rem;width:3px;background:var(--ink)"></div>
      ${[['min', lr.min], ['p10', lr.p10], ['p50', lr.p50_median], ['p90', lr.p90], ['max', lr.max]].map(([k, v]) => `<span class="mono" style="position:absolute;left:${X(v)}%;top:3.1rem;translate:-50% 0;font-size:.62rem;text-align:center">${k}<br>${fmt(v, 3)}</span>`).join('')}
      <div style="position:absolute;left:${X(1)}%;top:0;bottom:1.8rem;border-left:1px solid var(--ink-3)"></div>
    </div>`, { cap: 'Если бы «плохие» ответы были систематически длиннее, модель выучила бы правило «короче = лучше», а не «живее = лучше». Длину выровняли, число пузырьков тоже (97,1% точно, 99,9% ±1).' })}
  </section>

  <section class="sec" id="sec-duel">
    <h2>Четыре типа провала, которые штрафует DPO</h2>
    <p class="prose mb1">Rejected-ответы генерировали субагенты строго по теме и по длине исходной реплики. Ниже — синтетические иллюстрации того же устройства; в реальных парах chosen — настоящие слова Димы.</p>
    <figure class="fig tabs">
      <div class="fig-head"><span class="fig-title" data-n="6.2">Chosen против rejected</span>
        <div class="chips" role="tablist" aria-label="Тип провала">${DPO_MODES.map((m, i) => `<button type="button" role="tab" class="chip" data-mode="${m.id}" aria-selected="${i === 0}">${m.id} · ${esc(m.name)}</button>`).join('')}</div></div>
      <div id="duel" role="tabpanel"></div>
    </figure>
  </section>

  <section class="sec" id="sec-math">
    <h2>Математика одной пары</h2>
    <div class="withnote">
      <div class="prose">
        <p>Для каждой пары считается, насколько текущая модель повысила вероятность chosen и понизила вероятность rejected <em>по сравнению с ${term('ref', 'референсом')}</em> — замороженной SFT-версией. Разница этих сдвигов — Δ. Loss равен −log σ(β·Δ): он большой, пока модель предпочитает rejected, и плавно уходит к нулю, когда предпочитает chosen.</p>
        <p>${term('beta', 'β = 0,1')} — длина поводка. Чтобы снизить loss, Δ должна стать довольно большой, а значит модель не может выиграть одним резким скачком. ${term('rpo', 'rpo_alpha = 0,1')} добавляет обычный SFT-loss на chosen: без него DPO иногда «побеждает», просто топя вероятность обоих ответов.</p>
      </div>
      <aside class="note"><b>Баг, пойманный на втором ревью</b>Если не загрузить замороженный адаптер "ref" явно, связка TRL + Unsloth тихо берёт в качестве референса голую базу. Тогда DPO тянет модель не от SFT-версии, а от необученной Heretic, и стиль после SFT начинает размываться. Теперь адаптер грузится безусловно.</aside>
    </div>
    ${fig('6.3', 'L = −log σ(β·Δ) + 0,1 · NLL(chosen)', `<div class="grid2" style="align-items:center">
      <div id="dpo-plot"></div>
      <div class="dial" style="grid-template-columns:1fr">
        <div class="ctl"><span class="lbl">β</span><div class="seg" id="dpo-b">${[0.05, 0.1, 0.5].map((b) => `<button type="button" data-v="${b}" aria-pressed="${b === 0.1}">${String(b).replace('.', ',')}</button>`).join('')}</div></div>
        <div class="ctl"><label for="dpo-d">Δ — сдвиг предпочтения</label><input type="range" id="dpo-d" min="-40" max="40" step="1" value="-5"></div>
        <div class="ctl"><label for="dpo-n">NLL(chosen) — насколько модель «удивлена» правильным ответом</label><input type="range" id="dpo-n" min="0.3" max="3" step="0.05" value="1.6"></div>
        <div class="sigmoid-read" id="dpo-read" aria-live="polite"></div>
      </div></div>`)}
  </section>

  <section class="sec" id="sec-ortho">
    <h2>Деконфаундинг орфографии <span class="tag">99,4% → 54,9%</span></h2>
    <div class="withnote">
      <div class="prose">
        <p>Первая версия rejected была написана «правильно»: заглавные буквы, точки, запятые. А Дима пишет строчными и без точек. Простейший классификатор по двум признакам — заглавная в начале и точка в конце — отличал rejected от chosen в 99,4% случаев.</p>
        <p>Для DPO это ловушка: модель выучила бы «пиши строчными — и будет хорошо», не трогая содержание. В 45% rejected поверхностную орфографию подогнали под стиль Димы, оставив сам ИИ-шный смысл. Тот же классификатор теперь угадывает в 54,9% — почти монетка. Различать пары можно только по сути.</p>
      </div>
      <aside class="note"><b>Конфаундер</b>Признак, который случайно совпадает с правильным ответом. Модели обожают такие короткие пути: выучить точку в конце проще, чем выучить характер.</aside>
    </div>
    ${fig('6.4', 'Что видит модель до и после', `<div class="row mb1"><div class="seg" id="ortho-t"><button type="button" data-v="0" aria-pressed="true">до полировки</button><button type="button" data-v="1" aria-pressed="false">после</button></div><span class="small mono" id="ortho-acc"></span></div>
      <div class="ortho-meter" aria-hidden="true"><span id="ortho-bar"></span><i></i></div><p class="small muted mt1 mb1">Точность классификатора по 2 признакам. Пунктир — 50%, уровень угадывания.</p>
      <div class="ortho"><div class="duel" style="grid-template-columns:1fr"><div class="ch"><h4>chosen</h4><div class="txt">${esc(DPO_MODES[2].chosen.replace(/\n<msg>\n/g, '\n'))}</div></div></div>
      <div class="duel" style="grid-template-columns:1fr"><div class="rj"><h4>rejected</h4><div class="txt" id="ortho-rj"></div></div></div></div>`)}
  </section>`;

  function mount(root) {
    const duel = $('#duel', root);
    const showMode = (id) => {
      const m = DPO_MODES.find((x) => x.id === id);
      const hl = (t) => highlightDsl(t);
      duel.innerHTML = `<div class="duel"><div class="ctxq"><span class="mono small muted">контекст · ${esc(m.why)}</span><div class="mt1">${esc(m.ctx)}</div></div>
        <div class="ch"><h4>chosen · голос Димы</h4><div class="txt dsl">${hl(m.chosen)}</div><p class="meta">${m.chosen.length} симв.</p></div>
        <div class="rj"><h4>rejected · режим ${m.id}: ${esc(m.name)}</h4><div class="txt dsl">${hl(m.rejected)}</div><p class="meta">${m.rejected.length} симв. · отношение ${fmt(m.rejected.length / m.chosen.length, 2)}</p></div></div>`;
      $$('[data-mode]', root).forEach((b) => b.setAttribute('aria-selected', b.dataset.mode === id));
    };
    $$('[data-mode]', root).forEach((b) => b.addEventListener('click', () => showMode(b.dataset.mode)));
    showMode('A');

    let beta = 0.1;
    const dR = $('#dpo-d', root), nR = $('#dpo-n', root);
    const upd = () => {
      const delta = +dR.value, nll = +nR.value;
      const l = dpoLoss(beta, delta), tot = l + 0.1 * nll;
      $('#dpo-plot', root).innerHTML = dpoPlot({ beta, delta });
      const p = 1 / (1 + Math.exp(-beta * delta));
      $('#dpo-read', root).innerHTML = `<span>σ(β·Δ) = <b>${fmt(p, 3)}</b> — «вероятность», что модель предпочтёт chosen</span><span>L<sub>DPO</sub> = <b>${fmt(l, 3)}</b></span><span>+ 0,1 · NLL = ${fmt(0.1 * nll, 3)}</span><span>итого L = <b class="red">${fmt(tot, 3)}</b></span><span class="muted">${delta < 0 ? 'Сейчас модель тянется к rejected — градиент большой.' : delta < 15 / beta / 10 ? 'Модель уже предпочитает chosen, но слабо — есть чему учиться.' : 'Пара почти выучена, loss маленький — градиент затухает.'}</span>`;
    };
    $$('#dpo-b button', root).forEach((b) => b.addEventListener('click', () => { beta = +b.dataset.v; $$('#dpo-b button', root).forEach((c) => c.setAttribute('aria-pressed', c === b)); upd(); }));
    dR.addEventListener('input', upd); nR.addEventListener('input', upd);
    upd();

    const REJ = ['Тут важно отметить несколько моментов.\nВо-первых, модели пока ошибаются в ссылках на нормы. Во-вторых, ответственность всё равно несёт юрист, так что полная замена маловероятна.', DPO_MODES[2].rejected.replace(/\n<msg>\n/g, '\n')];
    const setO = (v) => {
      $('#ortho-rj', root).textContent = REJ[v];
      $('#ortho-bar', root).style.width = (v ? 54.9 : 99.4) + '%';
      $('#ortho-acc', root).textContent = v ? 'классификатор: 54,9% — почти случайно' : 'классификатор: 99,4% — отличает по точкам и заглавным';
      $$('#ortho-t button', root).forEach((c) => c.setAttribute('aria-pressed', +c.dataset.v === v));
    };
    $$('#ortho-t button', root).forEach((b) => b.addEventListener('click', () => setO(+b.dataset.v)));
    setO(0);
  }
  return { html, mount };
}
