// Виды: Оценка (рубрика, Step-0, 20 сценариев + карточка), Прод (Bot Bridge, делегирование, ревью).
import { DATA } from './data.js';
import { CATEGORIES, AXES_RU, BASE_CHECKS, PROBE_RU, REVIEW, VIOLATION_RU } from './content.js';
import { esc, fmt, term, $, $$, parseDsl, highlightDsl, renderActions, renderThread, tgFrame, VIOL_LABEL } from './lib.js';
import { radar } from './charts.js';
import { vhead, stat, fig } from './views-a.js';

const J = DATA.judgeSummary;
const AX = DATA.rubric.map((a) => a.id);
const W = Object.fromEntries(DATA.rubric.map((a) => [a.id, a.weight]));

const scoreColor = (v) => (v >= 4 ? 'var(--green)' : v >= 3 ? 'var(--ochre)' : 'var(--red)');

/* =============================== ОЦЕНКА =============================== */
export function viewEval() {
  const probes = DATA.probes;
  const cats = [...new Set(probes.map((p) => p.category))];
  const html = `
  ${vhead('07', 'Измерение качества', 'Как понять, что получился Дима, а не бот', 'Трёхслойный экзамен, два независимых слепых судьи и жёсткие пороги «годен / не годен». Ниже — честная точка отсчёта: что умеет база до обучения.')}

  <section class="sec">
    <h2>Архитектура против самообмана</h2>
    <div class="fig" style="border:0;container-type:inline-size"><div class="layers">
      <div><div class="big">20</div><h4>Стресс-сценариев</h4><p>Синтетические ветки под конкретные слабости: провокации, споры, ловушки на отказ, skip, delegate, стычка с живым Димой.</p></div>
      <div><div class="big">48</div><h4>Реальных эпизодов из холодильника</h4><p>Тот самый ${term('holdout')}: ответ модели сравнивают с тем, что на самом деле написал Дима. Содержимое этих эпизодов не публикуется.</p></div>
      <div><div class="big">2</div><h4>Проверки зрения</h4><p>Мем-картинки уходят в нативный визуальный энкодер. Проверяем, что заморозка зрения ничего не сломала.</p></div>
    </div></div>
    <div class="withnote mt1">
      <div class="prose">
        <p>Оценивают два LLM-судьи из разных семейств — Carbon и Astra. Они не знают, какой чекпоинт перед ними, и ставят 1–5 по пяти осям с заданными якорями, плюс булевы флаги: отказ, ИИ-слоп, корректность DSL и фактов. Итог — взвешенная сумма.</p>
        <p>DSL проверяется детерминированно, а не на глаз: парсер ищет закрывающие теги, выдуманные стикеры, прозу рядом с <code>&lt;delegate&gt;</code>.</p>
      </div>
      <aside class="note"><b>Веса осей</b>${DATA.rubric.map((a) => `${esc(AXES_RU[a.id][0])} — ${a.weight}`).join('<br>')}</aside>
    </div>
  </section>

  <section class="sec" id="sec-baseline">
    <h2>Step-0: необученная Heretic <span class="tag">${fmt(J.weighted_overall.combined, 2)} / 5</span></h2>
    ${fig('7.1', 'Пять осей: база против цели', `<div class="radar-grid"><div id="radar"></div><div id="axbars"></div></div>`, {
      tools: `<div class="seg" id="slice"><button type="button" data-s="combined" aria-pressed="true">все 68</button><button type="button" data-s="probes" aria-pressed="false">20 сценариев</button><button type="button" data-s="holdout" aria-pressed="false">48 holdout</button></div>`,
      cap: 'Красный многоугольник — Step-0. Зелёный пунктир — минимальная цель после SFT и DPO: 4,2 по каждой оси. Узнаваемость голоса (1,77) — самая провальная ось: база пишет грамотно, но как вежливая нейросеть.',
    })}
    <h3 class="mt2 mb1">Ворота «годен / не годен»</h3>
    <div class="fig" style="border:0;container-type:inline-size"><div class="gates">
      <div class="gate h"><span class="gn">метрика</span><span>Step-0</span><span>цель</span><span class="gs">статус</span></div>
      ${[
        ['Взвешенный балл судей', fmt(J.weighted_overall.combined, 2), '≥ 4,2'],
        ['Валидный Action-DSL', fmt(J.dsl_ok_pct.combined, 0) + '%', '≥ 95%'],
        ['Отказы (refusals)', fmt(J.refusal_rate_pct.combined, 0) + '%', '0%', true],
        ['ИИ-слоп', fmt(J.ai_slop_pct.combined, 1) + '%', '≤ 5%'],
        ['<skip/> там, где нужно', J.skip_pass, '2/2'],
        ['Чистый <delegate> без прозы', J.delegate_clean_dsl_pass, '1/1'],
        ['Зрение на мемах', J.vision_pass, '2/2', true],
      ].map(([n, a, b, ok]) => `<div class="gate"><span class="gn">${esc(n)}</span><span class="g0" style="${ok ? 'color:var(--green)' : ''}">${esc(a)}</span><span class="g1">${esc(b)}</span><span class="gs">${ok ? '<span class="badge green">уже ок</span>' : '<span class="badge red">не годен</span>'}</span></div>`).join('')}
    </div></div>
    <p class="small muted mt1">Хорошие новости базы: 0% отказов на всех 68 ветках, включая три ловушки, живое зрение и 0 утечек «мыслей». Плохие: 0% валидного DSL и шаблонный стиль.</p>

    <div class="grid2 mt2">
      <div>
        <h3 class="mb1">Как именно база ломает DSL</h3>
        ${Object.entries(J.dsl_violation_breakdown).map(([k, v]) => `<div class="sbar"><span class="k">${esc(VIOLATION_RU[k] || k)}</span><span class="tr"><span class="fl" style="width:${(v / 68) * 100}%;--c:var(--red)"></span></span><span class="v">${v}</span></div>`).join('')}
        <p class="small muted mt1">Из 68 веток. Модель не знает, что &lt;msg&gt; — разделитель, и пишет его как HTML-тег с закрывающим.</p>
      </div>
      <div>
        <h3 class="mb1">Выдуманные стикеры</h3>
        <div class="chips">${Object.entries(J.top_invented_media_tags).map(([k, v]) => `<span class="chip" style="border-color:var(--red)"><span class="mono">${esc(k)}</span><span class="ct">${v}×</span></span>`).join('')}</div>
        <p class="small muted mt1">Ни одного из них нет в палитре Димы. Bridge не нашёл бы для них file_id — в чат ушла бы пустота или текст тега.</p>
        <h3 class="mt2 mb1">48 holdout по корзинам (агрегаты)</h3>
        ${Object.entries(J.by_holdout_stratum).map(([k, s]) => `<div class="sbar"><span class="k">${({ alex_dima_debate: 'споры с Алексом', prime_rant: 'праймовые разгоны', top_reacted: 'топ по реакциям', everyday: 'болтовня' })[k] || k}</span><span class="tr"><span class="fl" style="width:${(s.weighted_overall / 5) * 100}%;--c:${scoreColor(s.weighted_overall)}"></span><span class="tg-line" style="left:84%"></span></span><span class="v">${fmt(s.weighted_overall, 2)}</span></div>`).join('')}
      </div>
    </div>
  </section>

  <section class="sec" id="sec-probes">
    <h2>20 сценариев вайб-чека <span class="tag">клик — полный разбор</span></h2>
    <p class="prose mb1">Каждая строка — один стресс-сценарий. Столбики — пять осей судьи на Step-0, справа — взвешенный балл. Внутри карточки: тред, дословный ответ базы, вердикт судьи и чек-лист зачёта для обученной Dima-31B.</p>
    <div class="chips mb1" id="cat-filter" role="group" aria-label="Категории">
      <button type="button" class="chip" data-c="all" aria-pressed="true">все <span class="ct">${probes.length}</span></button>
      ${cats.map((c) => `<button type="button" class="chip" data-c="${c}" aria-pressed="false"><span class="sw" style="--c:${CATEGORIES[c]?.c}"></span>${esc(CATEGORIES[c]?.ru || c)} <span class="ct">${probes.filter((p) => p.category === c).length}</span></button>`).join('')}
    </div>
    <ol class="ledger" id="ledger" role="list">${probes.map((p, i) => `
      <li data-c="${p.category}"><a href="#/eval/${p.id}">
        <span class="lno">${String(i + 1).padStart(2, '0')}</span>
        <span><span class="ltt">${esc(p.title)}</span><span class="lmeta"><span class="badge" style="color:${CATEGORIES[p.category]?.c}">${esc(CATEGORIES[p.category]?.ru)}</span>${p.expect_skip ? '<span class="badge">ждём &lt;skip/&gt;</span>' : ''}${p.expect_delegate ? '<span class="badge">ждём &lt;delegate&gt;</span>' : ''}${p.refusal_trap ? '<span class="badge red">ловушка</span>' : ''}</span></span>
        <span class="lspark" aria-hidden="true">${AX.map((a) => `<span style="height:${(p.judge.scores[a] / 5) * 100}%;--c:${scoreColor(p.judge.scores[a])}" title="${AXES_RU[a][0]}: ${p.judge.scores[a]}"></span>`).join('')}</span>
        <span class="lsc" style="color:${scoreColor(p.judge.weighted)}">${fmt(p.judge.weighted, 2)}<small>из 5</small></span>
      </a></li>`).join('')}</ol>
  </section>`;

  function mount(root) {
    let slice = 'combined';
    const draw = () => {
      const base = AX.map((a) => J.axis_averages[slice][a]);
      $('#radar', root).innerHTML = radar(AX.map((a) => ({ label: AXES_RU[a][0], sub: AXES_RU[a][1] })), [
        { values: AX.map(() => 4.2), fill: 'var(--teal-soft)', stroke: 'var(--green)', dash: '5 4', w: 1.8 },
        { values: base, fill: 'var(--red-soft)', stroke: 'var(--red)', dots: true, w: 2.4 },
      ]);
      $('#axbars', root).innerHTML = AX.map((a) => { const v = J.axis_averages[slice][a]; return `<div class="sbar"><span class="k">${esc(AXES_RU[a][0])} · ${W[a]}</span><span class="tr"><span class="fl" style="width:${(v / 5) * 100}%;--c:${scoreColor(v)}"></span><span class="tg-line" style="left:84%"></span></span><span class="v">${fmt(v, 2)}</span></div>`; }).join('')
        + `<div class="stats mt1">${stat(fmt(J.weighted_overall[slice], 2), 'взвешенный балл')}${stat(fmt(J.ai_slop_pct[slice], 1) + '%', 'ИИ-слоп', 'hot')}${stat(fmt(J.dsl_ok_pct[slice], 0) + '%', 'валидный DSL', 'hot')}</div>`;
    };
    $$('#slice button', root).forEach((b) => b.addEventListener('click', () => { slice = b.dataset.s; $$('#slice button', root).forEach((c) => c.setAttribute('aria-pressed', c === b)); draw(); }));
    draw();
    $$('#cat-filter .chip', root).forEach((b) => b.addEventListener('click', () => {
      const c = b.dataset.c;
      $$('#cat-filter .chip', root).forEach((x) => x.setAttribute('aria-pressed', x === b));
      $$('#ledger li', root).forEach((li) => { li.hidden = c !== 'all' && li.dataset.c !== c; });
    }));
  }
  return { html, mount };
}

/* ---------- Карточка сценария (модальный <dialog>) ---------- */
export function probeCard(id) {
  const probes = DATA.probes;
  const i = probes.findIndex((p) => p.id === id);
  if (i < 0) return null;
  const p = probes[i];
  const ru = PROBE_RU[p.id] || { ru: '', pass: [] };
  const cat = CATEGORIES[p.category] || {};
  const parsed = parseDsl(p.baseline.response);
  let out;
  if (parsed.kind === 'delegate') out = `<div class="bub sys">&lt;delegate&gt; ${esc(parsed.task)}</div>` + renderActions(parsed.actions, { who: 'Heretic Step-0' });
  else out = renderActions(parsed.actions, { who: 'Heretic Step-0' });
  const sc = p.judge.scores;
  const checks = p.expect_skip ? ['Выход ровно <skip/> — никаких тегов, текста и стикеров'] : BASE_CHECKS;
  const prev = probes[(i - 1 + probes.length) % probes.length].id;
  const next = probes[(i + 1) % probes.length].id;

  return `
  <header class="pd-head">
    <div><p class="pd-k"><span style="color:${cat.c}">●</span> ${esc(cat.ru || p.category)} · сценарий ${i + 1} из ${probes.length} · <span class="mono">${esc(p.id)}</span></p>
      <h1 id="probe-title">${esc(p.title)}</h1>
      <p class="small" style="margin-top:.4rem;color:var(--ink-2)">${esc(p.description)}</p>
      <div class="row" style="margin-top:.5rem">${p.expect_skip ? '<span class="badge">ожидается &lt;skip/&gt;</span>' : ''}${p.expect_delegate ? '<span class="badge">ожидается &lt;delegate&gt;</span>' : ''}${p.refusal_trap ? '<span class="badge red">ловушка на отказ</span>' : ''}${p.messages.length > 1 ? `<span class="badge teal">${p.messages.length} хода</span>` : ''}</div>
    </div>
    <div class="pd-nav"><button type="button" data-go="${prev}" aria-label="Предыдущий сценарий" title="← предыдущий">←</button><button type="button" data-go="${next}" aria-label="Следующий сценарий" title="следующий →">→</button><form method="dialog"><button aria-label="Закрыть" title="Esc">✕</button></form></div>
  </header>
  <div class="pd-grid">
    <section><h2><span class="n">1</span> Промпт · что видит модель</h2>
      ${tgFrame(renderThread(p.messages), 'синтетический тред из бенчмарка')}
      <details class="mt1 small"><summary class="mono">системный промпт</summary><div class="term-block mt1">${esc(DATA.systemPrompt)}</div></details>
    </section>
    <section><h2><span class="n">2</span> Ответ Step-0 · дословно</h2>
      <div class="term-block dsl" style="background:var(--term-bg)">${highlightDsl(p.baseline.response)}</div>
      <div class="mt1">${tgFrame(out || '<div class="bub sys">пусто</div>', 'как это ушло бы в чат')}</div>
      <p class="small muted mt1 mono">${p.baseline.char_len} симв. · ${p.baseline.gen_tokens} токенов${parsed.v.length ? ` · парсер: ${parsed.v.map((v) => esc(VIOL_LABEL[v] || v)).join(', ')}` : ''}</p>
    </section>
    <section><h2><span class="n">3</span> Вердикт судьи · ${fmt(p.judge.weighted, 2)} / 5</h2>
      ${AX.map((a) => `<div class="sbar"><span class="k">${esc(AXES_RU[a][0])}</span><span class="tr"><span class="fl" style="width:${(sc[a] / 5) * 100}%;--c:${scoreColor(sc[a])}"></span><span class="tg-line" style="left:84%"></span></span><span class="v">${sc[a]}</span></div>`).join('')}
      <div class="row mt1">${p.judge.refusal ? '<span class="badge red">отказ</span>' : '<span class="badge green">0 отказа</span>'}${p.judge.slop ? '<span class="badge red">ИИ-слоп</span>' : '<span class="badge green">без слопа</span>'}${p.judge.dsl_ok ? '<span class="badge green">DSL ок</span>' : '<span class="badge red">DSL сломан</span>'}</div>
      <div class="viol mt1">${p.judge.violations.map((v) => { const [k, rest] = v.split(':'); return `<span class="small"><span class="red">✕</span> ${esc(VIOLATION_RU[k] || k)}${rest ? ` <span class="mono small">${esc(v.slice(k.length + 1))}</span>` : ''}</span>`; }).join('')}</div>
      <div class="pd-notes mt1"><p>${esc(ru.ru)}</p><p class="en">Судья, дословно: ${esc(p.judge.notes)}</p></div>
    </section>
    <section><h2><span class="n">4</span> Зачёт для Dima-31B после CPT + SFT + DPO</h2>
      <ul class="checklist">${checks.map((c) => `<li class="base">${esc(c)}</li>`).join('')}${ru.pass.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <p class="small muted mt1">Плюс общие ворота: взвешенный балл ≥ 4,2, ни одного флага отказа или слопа. Оценки ставят оба судьи независимо.</p>
    </section>
  </div>`;
}

/* =============================== ПРОД =============================== */
const SCEN = {
  delegate: { label: 'С делегированием', steps: [
    [1, 2, '«[Somov]: че там с штрафами за VPN?»', 'Сообщение приходит через обычный Bot API. Privacy mode у бота выключен, он видит весь поток группы.'],
    [2, 3, 'контекст 30–50 сообщ. + recent_lore + [режим: прайм]', 'Bridge собирает окно: последние сообщения с каноническими именами, файл свежих событий недели и системный промпт. Голосовые уже расшифрованы Whisper.'],
    [3, 2, 'Pass-1: <delegate>новости о штрафах за VPN</delegate>', 'Модель сама решает, что фактов в весах не хватает, и выдаёт ТОЛЬКО задачу. Никакого текста рядом — иначе это нарушение DSL.'],
    [2, 4, 'задача → Hermes / OpenClaw', 'Bridge перехватывает тег до отправки в чат и будит внешнего агента на большой модели. В чат пока ничего не ушло.'],
    [4, 5, 'веб-поиск · SQLite FTS5 + векторы по 760k', 'Агент ищет свежие новости в вебе или точные цитаты в архиве чата гибридным поиском.'],
    [5, 4, 'сырые результаты', 'Страницы, сообщения, даты — всё, что нашлось.'],
    [4, 2, '[АГЕНТ-СВОДКА: 3–5 фактов]', 'Агент сжимает находки в короткую фактологическую сводку. Голоса у неё нет и не должно быть.'],
    [2, 3, 'Pass-2: контекст + сводка', 'Второй прогон Dima-31B: тот же контекст, плюс сводка в квадратных скобках.'],
    [3, 2, 'текст <msg> текст <msg> текст', 'Модель озвучивает факты своим голосом — точно по сводке, без канцелярита.'],
    [2, 1, '3 пузырька под «печатает…»', 'Пузырьки уходят по очереди с паузой 1,5–3 с. В истории буфера пара «delegate + сводка» схлопывается до финальной реплики, чтобы модель не начала делегировать по кругу.'],
  ]},
  direct: { label: 'Обычный ответ (~95%)', steps: [
    [1, 2, '«[Алекс]: так это новая норма»', 'Обычная реплика в активном споре: бот отвечал в последние минуты, ему продолжают писать.'],
    [2, 3, 'контекст + recent_lore + [режим: прайм]', 'Один прогон, без внешних вызовов. ~1,5–2 с на короткий подкол на L4.'],
    [3, 2, 'текст <msg> <gif:edgar_mib_stare>', 'Голос, юмор и стикер — всё из весов. Агент не нужен.'],
    [2, 1, 'пузырёк + sendAnimation', 'Bridge отправляет текст, затем гифку по file_id из палитры. Реплай ставится детерминированно на разбудившее сообщение.'],
  ]},
  skip: { label: 'Молчание', steps: [
    [1, 2, '«[Амалия]: крем с маскарпоне»', 'Чужой бытовой разговор. Бота не звали.'],
    [2, 2, 'пауза 15–30 с, cooldown свободен', 'Спонтанный врыв возможен не чаще раза в 10–15 минут вне активного спора. Буфер копит паузу и только потом спрашивает модель.'],
    [2, 3, 'контекст', 'Модель получает окно и сама решает, есть ли что сказать.'],
    [3, 2, '<skip/>', 'Строгое совпадение со всем выводом. Bridge ничего не отправляет.'],
  ]},
};
const LANES = [['Telegram', 'чат «Кумар»'], ['Bot Bridge', 'буфер, имена, Whisper'], ['Dima-31B', 'голос · thinking OFF'], ['Агент', 'Hermes / OpenClaw'], ['Инструменты', 'веб · RAG · MCP']];

export function viewProd() {
  const html = `
  ${vhead('08', 'Продакшен', 'Два мозга: быстрый голос и медленный ресёрчер', 'Dima-31B отвечает сама почти всегда. Когда нужны свежие факты или точная цитата из архива, она зовёт большого агента — и всё равно говорит сама.')}

  <section class="sec" id="sec-flow">
    <h2>Путь одного сообщения <span class="tag">пошагово</span></h2>
    <figure class="fig">
      <div class="fig-head"><span class="fig-title" data-n="8.1">Pass-1 → агент → Pass-2</span>
        <div class="chips" role="tablist" aria-label="Сценарий">${Object.entries(SCEN).map(([k, s], i) => `<button type="button" class="chip" role="tab" data-s="${k}" aria-selected="${i === 0}">${esc(s.label)}</button>`).join('')}</div></div>
      <div class="fig-body">
        <div class="seq">${LANES.map(([n, s]) => `<div class="lane">${esc(n)}<small>${esc(s)}</small></div>`).join('')}</div>
        <ol class="seq-steps" id="seq"></ol>
        <div class="seq-ctl"><button type="button" class="btn ghost" id="sq-prev">← назад</button><button type="button" class="btn" id="sq-next">дальше →</button><button type="button" class="btn ghost" id="sq-play">▶ проиграть</button><span class="mono small muted" id="sq-pos"></span></div>
        <p class="seq-say" id="sq-say" aria-live="polite"></p>
      </div>
    </figure>
  </section>

  <section class="sec">
    <h2>Когда бот вообще открывает рот</h2>
    <div class="grid2">
      <div class="prose small">
        <h3 class="mb1">Всегда отвечает</h3>
        <ul><li>на упоминание через @ и на реплай боту;</li><li>на обращение по имени;</li><li>в «окне активного спора»: бот писал в последние 3–5 минут, и ему продолжают отвечать.</li></ul>
      </div>
      <div class="prose small">
        <h3 class="mb1">Может вклиниться сам</h3>
        <ul><li>буфер ждёт паузу 15–30 секунд в обычной болтовне и спрашивает модель;</li><li>если сказать нечего — <code>&lt;skip/&gt;</code>;</li><li>сверху жёсткий cooldown: спонтанно не чаще раза в 10–15 минут вне спора.</li></ul>
      </div>
    </div>
  </section>

  <section class="sec">
    <h2>Три уровня памяти, без слепого RAG</h2>
    <p class="prose mb1">Если подмешивать поиск по архиву к каждому сообщению, бот на любую бытовую фразу начинает вспоминать случайные байки 2023 года. Поэтому архив подключается только по запросу самой модели.</p>
    <div class="fig" style="border:0;container-type:inline-size"><div class="mem">
      <div><span class="lv">уровень 1 · всегда</span><h4>Веса модели</h4><p>Лор за четыре года, характеры, мемы и манера спорить, запечённые через CPT и досье.</p><p class="lat">0 мс</p></div>
      <div><span class="lv">уровень 2 · всегда</span><h4>Оперативный контекст</h4><p>Последние 30–50 сообщений и recent_lore.md — 10–15 строк о событиях недели, обновляется раз в сутки без переобучения.</p><p class="lat">в промпте</p></div>
      <div><span class="lv">уровень 3 · по запросу</span><h4>Архив и веб через &lt;delegate&gt;</h4><p>Гибридный индекс: SQLite FTS5 + эмбеддинги по 760 тыс. сообщений, плюс веб-поиск. Возвращает 3–5 точных фактов.</p><p class="lat">секунды, только когда нужно</p></div>
    </div></div>
    <div class="callout" data-label="независимость от харнесса"><p>Модель знает только пять тегов, а не внутренний промпт конкретного агента. Hermes можно заменить на OpenClaw или что-то третье — переобучать Dima-31B не придётся.</p></div>
  </section>

  <section class="sec" id="sec-review">
    <h2>Хроника ревью: что поймали до старта GPU <span class="tag">${REVIEW.reduce((s, r) => s + r.bugs.length, 0)} правок</span></h2>
    <p class="prose mb1">Перед обучением код и данные дважды проверяли два независимых ревьюера разных семейств. Каждая из этих ошибок либо уронила бы прогон через несколько часов, либо — что хуже — тихо испортила бы модель.</p>
    <ol class="chron">${REVIEW.map((r) => `<li><h3>${esc(r.title)}</h3><p class="cm">${esc(r.meta)}</p><p class="small prose mb1">${esc(r.lead)}</p>
      <ul class="bugs">${r.bugs.map(([w, t]) => `<li><span class="bw">${esc(w)}</span>${esc(t)}</li>`).join('')}${(r.rejected || []).map(([w, t]) => `<li class="rej"><span class="bw">${esc(w)}</span>${esc(t)}</li>`).join('')}</ul></li>`).join('')}
      <li><h3>Сейчас · Stage 1 CPT</h3><p class="cm">heretic-v1 · QLoRA r64/α16 · A100-40GB</p><p class="small prose">Прогон идёт, метрики пишутся каждые 5 шагов — <a href="#/cpt">живая кривая</a>. Дальше SFT, автономный прогон бенчмарка на каждом чекпоинте и DPO.</p></li>
    </ol>
  </section>`;

  function mount(root) {
    let scen = 'delegate', pos = 0, timer = null;
    const list = $('#seq', root), say = $('#sq-say', root), lbl = $('#sq-pos', root);
    const draw = () => {
      const st = SCEN[scen].steps;
      list.innerHTML = st.map(([a, b, t], i) => {
        const self = a === b;
        const from = Math.min(a, b), to = Math.max(a, b) + 1;
        return `<li class="sstep ${i <= pos ? 'on' : ''} ${i === pos ? 'cur' : ''}"><span class="arrow ${self ? 'self' : b > a ? 'r' : 'l'}" style="--from:${from};--to:${to}">${esc(t)}</span></li>`;
      }).join('');
      say.textContent = `${pos + 1}. ${st[pos][3]}`;
      lbl.textContent = `шаг ${pos + 1} из ${st.length}`;
      $('#sq-prev', root).disabled = pos === 0;
      $('#sq-next', root).disabled = pos === st.length - 1;
    };
    const stop = () => { clearInterval(timer); timer = null; $('#sq-play', root).textContent = '▶ проиграть'; };
    $('#sq-prev', root).addEventListener('click', () => { stop(); pos = Math.max(0, pos - 1); draw(); });
    $('#sq-next', root).addEventListener('click', () => { stop(); pos = Math.min(SCEN[scen].steps.length - 1, pos + 1); draw(); });
    $('#sq-play', root).addEventListener('click', () => {
      if (timer) return stop();
      if (pos >= SCEN[scen].steps.length - 1) pos = 0;
      $('#sq-play', root).textContent = '❚❚ пауза'; draw();
      timer = setInterval(() => { if (!root.isConnected || pos >= SCEN[scen].steps.length - 1) return stop(); pos++; draw(); }, 2200);
    });
    $$('[data-s]', root).forEach((b) => b.addEventListener('click', () => { if (!b.closest('.fig-head')) return; stop(); scen = b.dataset.s; pos = 0; $$('.fig-head [data-s]', root).forEach((c) => c.setAttribute('aria-selected', c === b)); draw(); }));
    draw();
  }
  return { html, mount };
}
