// Виды: Обзор, Данные (гигиена / утечки / кварталы), Action-DSL + палитра, Словарь.
import { DATA } from './data.js';
import { PIPELINE, QUARTERS, GLOSSARY, SIM_PRESETS } from './content.js';
import { esc, fmt, pct, term, $, $$, parseDsl, highlightDsl, renderActions, renderUserContent, tgFrame, VIOL_LABEL, PALETTE } from './lib.js';
import { quarterChart, Q_SERIES } from './charts.js';

const D = DATA.datasets;
export const CPT_TOTAL = 343;

export function vhead(num, kicker, title, lede) {
  return `<header class="vhead"><div class="vnum" aria-hidden="true">${num}</div><div><p class="vkicker">${kicker}</p><h1 tabindex="-1">${title}</h1></div>${lede ? `<p class="vlede">${lede}</p>` : ''}</header>`;
}
export const stat = (v, l, cls = '') => `<div class="stat ${cls}"><span class="v">${v}</span><span class="l">${l}</span></div>`;
export const fig = (n, title, body, { tools = '', cap = '', id = '' } = {}) =>
  `<figure class="fig" ${id ? `id="${id}"` : ''}><div class="fig-head"><span class="fig-title" data-n="${n}">${title}</span>${tools}</div><div class="fig-body">${body}</div>${cap ? `<figcaption class="fig-cap">${cap}</figcaption>` : ''}</figure>`;

/* =============================== ОБЗОР =============================== */
export function viewOverview() {
  const last = DATA.cpt.at(-1);
  const flat = PIPELINE.flatMap((c) => c.items);
  const html = `
  <section class="hero">
    <div>
      <p class="hero-kicker">KUMAR-GPT · инженерный атлас</p>
      <h1 tabindex="-1">Как из <em>761&nbsp;286</em> сообщений собирают <span class="out">цифрового</span> Диму</h1>
      <p class="hero-lede">Персональная языковая модель на базе Gemma&nbsp;4&nbsp;31B. Она должна писать в «Кумар» как Дима в лучшие свои кварталы: тем же ритмом, теми же стикерами и с той же манерой не сдаваться Алексу в споре. Здесь разобран каждый слой — от сырого архива до бота — на реальных цифрах и логах.</p>
    </div>
    <div class="hero-side">
      <div class="hero-stamp">Этап 1 · CPT<br>идёт сейчас<small>шаг ${last.step} из ~${CPT_TOTAL} · loss ${fmt(last.loss, 2)}</small></div>
      <p class="small muted">Цифры атласа взяты из конфигов, статистики датасетов, логов обучения и отчёта слепых судей. Кривая обучения — живая выгрузка метрик текущего прогона на A100-40GB.</p>
    </div>
  </section>

  <div class="stats hero-nums">
    ${stat('761 286', 'сообщений в архиве чата: август 2022 — декабрь 2026, 0 пропусков, 0 битых строк')}
    ${stat('31<small>B</small>', 'параметров в базе Gemma 4 Heretic')}
    ${stat('18', 'кварталов разобрано, 8 из них — «прайм»')}
    ${stat('0', 'утечек экзаменационных эпизодов в обучение', 'ok')}
    ${stat('489,7<small>M</small>', 'обучаемых параметров LoRA — 1,6% модели')}
    ${stat('24,5<small>/39,5 ГБ</small>', 'пик видеопамяти на A100-40GB')}
    ${stat('2,68<small>/5</small>', 'оценка необученной базы (Step-0)', 'hot')}
  </div>

  <section class="sec" id="sec-map">
    <h2>Пайплайн целиком <span class="tag">клик — внутрь этапа</span></h2>
    <p class="prose mb1">Двенадцать узлов, четыре фазы. Наведите на узел, чтобы прочитать краткое досье, или кликните, чтобы провалиться в разбор этапа.</p>
    <div class="pmap" id="pmap">
      ${PIPELINE.map((c) => `<div class="pcol"><div class="pcol-h"><span>${esc(c.col)}</span><span>${c.n}</span></div><ol>${c.items.map((it) => `
        <li class="pnode ${it.hot ? 'hot' : ''} ${it.ochre ? 'ochre' : ''}"><a href="${it.to}" data-id="${it.id}">
          <span class="pi">${it.i}</span><span class="pt">${esc(it.t)}</span><span class="pm">${esc(it.m)}</span><span class="ps">${esc(it.s)}</span>
        </a></li>`).join('')}</ol></div>`).join('')}
      <span class="pcol-arrow" style="left:25%" aria-hidden="true">→</span><span class="pcol-arrow" style="left:50%" aria-hidden="true">→</span><span class="pcol-arrow" style="left:75%" aria-hidden="true">→</span>
    </div>
    <div class="inspector" id="inspector" aria-live="polite"></div>
  </section>

  <section class="sec">
    <h2>Три мысли, на которых держится проект</h2>
    <div class="grid2">
      <div class="callout" data-label="голос — только настоящий"><p>Больше 90% ответов, на которых учится модель, — реальные слова Димы. Синтетика есть, но она обслуживает обучение: «плохие» ответы для DPO, траектории делегирования, судейство. Голос она не подменяет.</p></div>
      <div class="callout" data-label="экзамен заморожен первым"><p>50 реальных эпизодов вырезали из архива до того, как из него что-либо собрали. Поэтому оценка на них — честная: модель физически не могла их видеть.</p></div>
      <div class="callout" data-label="модель решает, бот исполняет"><p>Модель выдаёт текст и пять тегов действий. Всё остальное — ответ реплаем, cooldown, отправка стикера по file_id — делает обвязка. Учить 31B-модель JSON-схемам сорока инструментов было бы дорого и вредно для стиля.</p></div>
    </div>
  </section>

  <section class="sec">
    <h2>Как пользоваться атласом</h2>
    <div class="withnote">
      <div class="prose">
        <p>Слева — разделы по ходу пайплайна. В каждом сначала идёт короткий ответ на вопрос «зачем этот этап и что сломается без него», потом механика под капотом с интерактивными схемами.</p>
        <p>Подчёркнутые пунктиром слова вроде ${term('loss')}, ${term('rslora', 'rsLoRA')} или ${term('holdout')} — термины. Клик покажет короткое определение. Полный список — в ${'<a href="#/glossary">словаре</a>'}.</p>
        <p>Самое интересное — раздел <a href="#/eval">«Оценка»</a>: там все 20 стресс-сценариев с дословными ответами необученной модели и разбором судьи.</p>
      </div>
      <aside class="note"><b>Горячие клавиши</b><kbd>Ctrl</kbd> <kbd>K</kbd> или <kbd>/</kbd> — поиск по разделам, сценариям, стикерам и терминам. <kbd>←</kbd> <kbd>→</kbd> листают сценарии в карточке и кварталы на графике.</aside>
    </div>
  </section>`;

  function mount(root) {
    const ins = $('#inspector', root);
    const show = (id) => {
      const it = flat.find((x) => x.id === id) || flat[6];
      ins.innerHTML = `<div><p class="ins-k">узел ${it.i} · ${esc(it.m)}</p><h3>${esc(it.t)}</h3><p>${esc(it.d)}</p></div><a class="btn" href="${it.to}">Открыть этап →</a>`;
      $$('.pnode a', root).forEach((a) => a.classList.toggle('on', a.dataset.id === it.id));
    };
    $$('.pnode a', root).forEach((a) => {
      a.addEventListener('mouseenter', () => show(a.dataset.id));
      a.addEventListener('focus', () => show(a.dataset.id));
    });
    show('cpt');
  }
  return { html, mount };
}

/* =============================== ДАННЫЕ =============================== */
const FILTER_ROWS = [
  ['ok', 'Чистые текстовые ходы', 'идут в обучение как голос Димы', 'var(--green)', true],
  ['ok_signature_media', 'Фирменные медиа-ходы', 'стикер или гифка из палитры как ответ', 'var(--green)', true],
  ['media_only_no_text', 'Медиа без текста', 'кандидаты в палитру, не текстовый таргет', 'var(--ochre)'],
  ['downsampled_ultra_short', 'Сверхкороткие «ага / да / лол»', 'прорежены, чтобы не учить односложности', 'var(--ink-3)'],
  ['curator:media_blind', 'Ответы на невидимые медиа', 'текст про фото, которого модель не увидит', 'var(--red)'],
  ['forwarded', 'Репосты каналов', 'уходят в user-контекст, не в ответы', 'var(--teal)'],
  ['dima_own_media_caption', 'Подписи к своим медиа', 'без самой картинки бессмысленны', 'var(--ink-3)'],
  ['media_blind_adjacent', 'Соседи слепых медиа-ответов', 'продолжение реплики про невидимое', 'var(--red)'],
  ['noise_punct_or_emoji', 'Шум: знаки и эмодзи', '', 'var(--ink-3)'],
  ['curator:drop_copypaste', 'Копипаста (куратор)', 'чужие тексты под именем Димы', 'var(--red)'],
  ['via_bot_inline', 'Вывод инлайн-ботов', 'via_bot — не его речь', 'var(--red)'],
  ['media_blind_reply', 'Реплаи на слепые медиа', '', 'var(--red)'],
  ['llm_review:drop_copypaste', 'Копипаста (LLM-аудит)', 'найдено при разборе 142 спорных', 'var(--red)'],
  ['llm_review:drop_mixed', 'Смесь своего и чужого', 'LLM-аудит', 'var(--red)'],
  ['legal_statute_paste', 'Статьи законов', '', 'var(--red)'],
];

export function viewData() {
  const br = D.corpus.dima_turn_filter_breakdown;
  const totalTurns = Object.values(br).reduce((a, b) => a + b, 0);
  const keep = br.ok + br.ok_signature_media;
  const maxRow = Math.max(...Object.values(br));
  const zl = D.zero_leakage.overlaps;
  const prime = QUARTERS.filter((q) => q.prime).length;

  const html = `
  ${vhead('01', 'Этап 0 · инженерия данных', 'Гигиена архива и анатомия 18 кварталов', 'Прежде чем учить модель говорить как Дима, надо выяснить, что из «сообщений Димы» действительно написал Дима. Ответ оказался неожиданным.')}

  <div class="stats">
    ${stat(fmt(D.corpus.unique_messages), 'уникальных сообщений, 0 пропусков')}
    ${stat(fmt(D.corpus.total_turns), 'склеенных ходов всех участников')}
    ${stat(fmt(D.corpus.total_episodes), 'эпизодов-веток разговора')}
    ${stat(fmt(totalTurns), 'ходов Димы прошли через фильтр')}
    ${stat(fmt(keep), 'остались голосом Димы', 'ok')}
  </div>

  <section class="sec" id="sec-hygiene">
    <h2>Находка: самые длинные «реплики Димы» писал не он <span class="tag">анти-копипаста</span></h2>
    <div class="withnote">
      <div class="prose">
        <p>Самые длинные сообщения — лакомый кусок для обучения: в них аргументы, разгоны, характер. Поэтому первым делом вручную разобрали 25 самых длинных сообщений Димы за 2025–2026 годы.</p>
        <p><strong>Двадцать из двадцати пяти оказались чужим текстом.</strong> Выводы инлайн-бота для юристов, вставки из ChatGPT и Perplexity, статьи УК и КонсультантПлюса, куски Википедии со сносками вида <code>[24]</code>, фрагменты курсовых и заявлений. Если бы их оставили, модель выучила бы, что «длинный Дима» звучит как справочно-правовая система.</p>
      </div>
      <aside class="note"><b>Почему это опасно</b>Длинные сообщения весят в обучении непропорционально много: в одном таком сообщении больше токенов, чем в сотне коротких «ну да». Ошибка в длинном хвосте искажает стиль сильнее всего.</aside>
    </div>
    ${fig('1.1', 'Топ-25 длинных сообщений Димы, 2025–2026', `
      <div class="copypaste" aria-label="20 из 25 — чужой текст">${Array.from({ length: 25 }, (_, i) => `<span class="${[2, 7, 13, 18, 22].includes(i) ? 'own' : ''}" title="${[2, 7, 13, 18, 22].includes(i) ? 'настоящий разгон Димы' : 'копипаста'}"></span>`).join('')}</div>
      <div class="cp-legend"><span><i style="background:var(--red)"></i>20 — чужой текст: бот, ChatGPT, закон, Википедия</span><span><i style="background:var(--teal)"></i>5 — настоящие разгоны</span></div>`,
      { cap: 'Расположение квадратов условное; соотношение 20/25 — результат ручного аудита.' })}

    <h3 class="mt2 mb1">Три яруса фильтра</h3>
    <ol class="prose">
      <li><strong>Сигнальный классификатор</strong> (<code>prefilter_and_chunk.py</code>): метка via_bot, сноски, юридические шаблоны, резкая смена регистра и пунктуации относительно обычного Димы. На ручной проверке 70 кейсов — 0 ложных срабатываний.</li>
      <li><strong>Очередь пограничных случаев</strong>: всё, где классификатор не уверен, уходит LLM-кураторам.</li>
      <li><strong>LLM-аудит 142 из 142</strong> длинных спорных реплик за все годы: ещё 58 копипаст и 36 смешанных сообщений, где своё перемешано с чужим. Все подлинные длинные разгоны сохранены.</li>
    </ol>

    ${fig('1.2', 'Куда ушли все ходы Димы', `<div class="funnel">${FILTER_ROWS.map(([k, l, s, c, kp]) => `
      <div class="frow ${kp ? 'keep' : ''}" title="${esc(k)}"><span class="fl">${esc(l)}${s ? `<small>${esc(s)}</small>` : ''}</span><span class="fbar"><span style="--c:${c};width:${((br[k] || 0) / maxRow) * 100}%"></span></span><span class="fn">${fmt(br[k] || 0)}</span></div>`).join('')}</div>`,
      { cap: `Всего ${fmt(totalTurns)} ходов Димы. Зелёное — то, что стало обучающими ответами (${pct(keep, totalTurns)}). Красное — чужой или «слепой» текст. Бирюзовое — сохранено как контекст.` })}

    <div class="grid2 mt2">
      <div>
        <h3 class="mb1">Репосты: контекст оставляем, голос защищаем</h3>
        <div class="prose small">
          <p>Когда Алекс кидает пост из канала, а Дима отвечает, без текста поста ответ непонятен. Поэтому пост остаётся во входе модели, но ошибка на нём не считается:</p>
          <div class="term-block mt1"><span class="c"># вход (loss = 0)</span>
<span class="k">[Алекс] [репост]:</span> текст поста до ~1000 симв.
<span class="k">[Репост в чат (прислал Дима)]:</span> текст поста
<span class="c"># ответ (loss = 1) — только собственный комментарий Димы</span>
<span class="s">ну конечно о нас заботятся</span></div>
          <p class="mt1">Так модель понимает, о чём речь, но никогда не учится писать языком новостного канала.</p>
        </div>
      </div>
      <div>
        <h3 class="mb1">«Слепые» медиа-ответы</h3>
        <div class="prose small">
          <p>Примерно 15% реплаев Димы — реакция на фото, кружок или видео без подписи. В текстовом датасете модель видит только «[фото]» и ответ «ахахах это же он в 2019». Учиться на этом — значит учиться галлюцинировать содержимое картинок.</p>
          <p>Такие ответы (${fmt(br['curator:media_blind'])} + ${fmt(br.media_blind_adjacent)} соседних + ${fmt(br.media_blind_reply)} реплаев) убраны. На втором ревью дополнительно выкинули 734 train и 21 val окно, где вокруг непрозрачного медиа вообще не было текста.</p>
        </div>
      </div>
    </div>
  </section>

  <section class="sec" id="sec-leak">
    <h2>Zero-leakage: экзамен заморожен до того, как появился учебник <span class="tag">0 утечек</span></h2>
    <div class="withnote">
      <div class="prose">
        <p>Главная ловушка таких проектов — модель «узнаёт» экзаменационные ветки, потому что видела их в обучении. Иногда напрямую, иногда через лор: досье пересказывает тот же спор другими словами.</p>
        <p>Поэтому порядок операций жёсткий. Сначала из архива вырезаются 50 стратифицированных эпизодов, ${fmt(D.holdout.msg_ids)} id сообщений. И только потом из оставшегося собирают досье, CPT, SFT и DPO.</p>
      </div>
      <aside class="note"><b>Что такое эпизод</b>Ветка разговора: серия сообщений, связанных реплаями и временем. Сплит делается по эпизодам целиком, а не по сообщениям — иначе половина спора попала бы в обучение, а половина в экзамен.</aside>
    </div>
    ${fig('1.3', 'Порядок сборки', `<div class="leak">
      <div class="lk"><h4>Экспорт</h4><p>761 286 сообщений, 18 575 эпизодов</p></div>
      <div class="lk freeze"><h4>Заморозка holdout</h4><p>50 эпизодов, ${fmt(D.holdout.msg_ids)} id. Дальше их никто не видит</p></div>
      <div class="lk"><h4>Досье и лор</h4><p>Из дайджестов без holdout. 2 подозрительных факта отфильтрованы</p></div>
      <div class="lk"><h4>CPT</h4><p>6 160 блоков, 13,96 M токенов</p></div>
      <div class="lk"><h4>SFT + val</h4><p>29 716 + 870 окон, episode-disjoint</p></div>
      <div class="lk"><h4>DPO</h4><p>1 200 пар, 0 пересечений с holdout и val</p></div>
    </div>
    <div class="row between mt1"><strong class="small">12 автоматических проверок пересечений</strong><button type="button" class="btn ghost" id="rerun-leak">Перепроверить ↻</button></div>
    <div class="overlap-grid" id="overlaps">${Object.entries(zl).map(([k, v], i) => `<div class="ov flash" style="--d:${i * 0.06}s"><span>${esc(k.replace(/_/g, ' '))}</span><b>${v}</b></div>`).join('')}</div>`,
      { cap: 'Плюс независимая проверка двух ревьюеров (Astra и Carbon): 0 совпадений по 4 778 нормализованным 50-символьным подстрокам holdout во всех обучающих файлах.' })}

    <div class="grid2">
      <div>
        <h3 class="mb1">Из чего состоит экзамен</h3>
        ${Object.entries(D.holdout.by_stratum).map(([k, v]) => `<div class="sbar"><span class="k">${({ alex_dima_debate: 'споры Алекс vs Дима', prime_rant: 'праймовые разгоны', top_reacted: 'топ по реакциям', everyday: 'обычная болтовня' })[k]}</span><span class="tr"><span class="fl" style="width:${(v / 14) * 100}%;--c:var(--teal)"></span></span><span class="v">${v}</span></div>`).join('')}
        <p class="small muted mt1">48 из 50 эпизодов пригодны для генерации (у двух промпт целиком из слепых медиа). Покрыто 17 кварталов из 18.</p>
      </div>
      <div class="prose small">
        <h3 class="mb1">Зачем стратификация</h3>
        <p>Если брать эпизоды случайно, 80% экзамена составит бытовая болтовня — так устроен любой чат. Модель, которая хорошо отвечает «ок» и «го», получила бы высокий балл и провалилась бы в споре.</p>
        <p>Поэтому четыре корзины примерно поровну, с перевесом в сторону споров с Алексом — самого трудного и самого ценного режима.</p>
      </div>
    </div>
  </section>

  <section class="sec" id="sec-quarters">
    <h2>18 кварталов: где у Димы «прайм» <span class="tag">${prime} из 18</span></h2>
    <div class="withnote">
      <div class="prose">
        <p>Изначально хотелось сказать «прайм — до 2025 года». Данные не согласились. Для каждого квартала посчитали объём, долю политических ходов, среднюю длину, число сообщений с тремя и больше реакциями, а потом оценили накал по шкале 1–10 с учётом содержания.</p>
        <p>Порог 7,0 дал восемь кварталов, разбросанных с 2024 по 2026 год. Модель получает в системном промпте тег <code>[режим: прайм]</code> или <code>[режим: спокойный]</code> по кварталу эпизода, а в проде по умолчанию работает в прайме.</p>
      </div>
      <aside class="note"><b>Неочевидное</b>2024-Q3 — рекордный по реакциям квартал (599 хитов), но накал всего 6,5. Смешно ≠ резко. А пик накала, 2025-Q3 с 9,5, — квартал со средней длиной хода 43 символа и долей политики 4,2%.</aside>
    </div>
    ${fig('1.4', 'Динамика по кварталам', `<div class="qchart-wrap" id="qchart"></div>`, {
      tools: `<div class="chips" id="qseries">${Object.entries(Q_SERIES).map(([k, s]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${k === 'tone'}"><span class="sw" style="--c:${s.color}"></span>${esc(s.label)}</button>`).join('')}</div>`,
      cap: 'Охристые полосы — кварталы режима «прайм». Наведите или кликните на квартал (стрелки ← → тоже работают).',
      id: 'qfig',
    }).replace('</figure>', `<div class="qdetail" id="qdetail" aria-live="polite"></div></figure>`)}
  </section>`;

  function mount(root) {
    const det = $('#qdetail', root);
    const active = new Set(['tone']);
    const why = (q) => {
      if (q.q === '2025-Q3') return 'Абсолютный пик: самая высокая оценка накала за 4 года при доле политики 4,2% и длинных ходах.';
      if (q.q === '2024-Q3') return 'Рекорд по реакциям, но до прайма не дотягивает: много смешного, мало острого.';
      if (q.q === '2025-Q2') return 'Дима пишет вдвое меньше обычного (10,8% чата), зато Алекс активен как никогда — споры плотные.';
      if (q.prime) return `Накал ${fmt(q.tone, 1)} ≥ 7,0 — в обучении эпизоды этого квартала идут с тегом [режим: прайм] и весом ×2.`;
      return `Накал ${fmt(q.tone, 1)} < 7,0 — тег [режим: спокойный]. Эти данные тоже учат модель, просто без праймового веса.`;
    };
    const chart = quarterChart($('#qchart', root), QUARTERS, {
      active, selected: 12,
      onSelect: (q) => {
        det.innerHTML = `<div><div class="qbig">${q.q}</div><div class="qmode">${q.prime ? '<span class="badge ochre">режим: прайм</span>' : '<span class="badge">режим: спокойный</span>'}</div></div>
        <dl>
          <div><dt>накал</dt><dd class="${q.prime ? 'red' : ''}">${fmt(q.tone, 1)} / 10</dd></div>
          <div><dt>сообщений</dt><dd>${fmt(q.total)}</dd></div>
          <div><dt>Дима</dt><dd>${fmt(q.dima)} · ${fmt(q.dimaPct, 1)}%</dd></div>
          <div><dt>Алекс</dt><dd>${fmt(q.alex)}</dd></div>
          <div><dt>чистых ходов</dt><dd>${fmt(q.clean)}</dd></div>
          <div><dt>ср. длина</dt><dd>${fmt(q.len, 1)} симв.</dd></div>
          <div><dt>политика</dt><dd>${q.pol} · ${fmt(q.polPct, 2)}%</dd></div>
          <div><dt>хиты ≥3</dt><dd>${fmt(q.hits)}</dd></div>
        </dl><p class="qwhy">${esc(why(q))}</p>`;
      },
    });
    $$('#qseries .chip', root).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.k;
      if (active.has(k) && active.size > 1) active.delete(k); else active.add(k);
      $$('#qseries .chip', root).forEach((c) => c.setAttribute('aria-pressed', active.has(c.dataset.k)));
      chart.setActive(active);
    }));
    $('#rerun-leak', root).addEventListener('click', () => {
      $$('#overlaps .ov', root).forEach((el) => { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
    });
  }
  return { html, mount };
}

/* =============================== DSL + ПАЛИТРА =============================== */
export function viewDsl() {
  const st = PALETTE.filter((p) => p.kind === 'sticker');
  const gf = PALETTE.filter((p) => p.kind === 'gif');
  const maxC = Math.max(...PALETTE.map((p) => p.count));
  const brokenRaw = DATA.probes.find((p) => p.id === 'pol_elections_trigger').baseline.response;

  const html = `
  ${vhead('02', 'Протокол модели', 'Action-DSL: пять тегов вместо сорока инструментов', 'Модель отвечает за один прогон: текст плюс угловые теги действий. Bot Bridge разбирает их и превращает в реальные сообщения, стикеры и гифки.')}

  <section class="sec">
    <h2>Скобки не пересекаются</h2>
    <div class="fig" style="border:0"><div class="contract">
      <div><p class="vkicker">вход · user-контекст</p><div class="big">[ … ]</div><h3>Квадратные — то, что модель читает</h3>
        <ul>
          <li><code>[Алекс]: …</code><span>реплика; имя привязано к постоянному id, а не к нику</span></li>
          <li><code>[Somov] (ответ -> Дима: "…"):</code><span>реплай с цитатой</span></li>
          <li><code>[Алекс] [репост]: …</code><span>пересланный пост, loss = 0</span></li>
          <li><span><code>[фото]</code> <code>[кружок, речь: «…»]</code></span><span>картинка уходит в зрение, речь — через Whisper</span></li>
          <li><code>[Живой Дима]: …</code><span>настоящий Дима в чате, чтобы модель не путала его с собой</span></li>
          <li><code>[режим: прайм]</code><span>темпоральный тег в системном промпте</span></li>
          <li><code>[АГЕНТ-СВОДКА: …]</code><span>ответ внешнего агента на делегирование</span></li>
        </ul></div>
      <div><p class="vkicker">выход · Dima-31B</p><div class="big">&lt; … &gt;</div><h3>Угловые — то, что модель делает</h3>
        <ul>
          <li><code>&lt;msg&gt;</code><span>разделитель пузырьков, без закрывающего тега; 1–6 подряд</span></li>
          <li><code>&lt;sticker:slug&gt;</code><span>стикер из 24 замороженных → sendSticker</span></li>
          <li><code>&lt;gif:slug&gt;</code><span>гифка из 20 замороженных → sendAnimation</span></li>
          <li><code>&lt;skip/&gt;</code><span>промолчать; работает только как весь вывод целиком</span></li>
          <li><code>&lt;delegate&gt;…&lt;/delegate&gt;</code><span>позвать внешнего агента; перехватывается до чата</span></li>
        </ul></div>
    </div></div>
    <div class="withnote mt1">
      <div class="prose">
        <p><strong>Почему нет <code>&lt;reply:ID&gt;</code> и <code>&lt;react:ID&gt;</code>.</strong> В черновике они были. Но в истории чата нет надёжной разметки «на какое именно сообщение отвечал Дима и почему», а реакции у него редкие и однообразные. Тег, которому модель не обучена, в промпте только мешает: она начинает его выдумывать. Поэтому реплай и редкие реакции решает Bridge детерминированно — например, отвечает реплаем на сообщение, которое разбудило бота.</p>
      </div>
      <aside class="note"><b>Чем плох JSON</b>Классический tool-calling — это 3–8 тысяч токенов английских схем в промпте и 3–4 прогона 31B на ответ. Схемы вытесняют голос: модель начинает отвечать как ассистент, которому выдали инструменты.</aside>
    </div>
  </section>

  <section class="sec" id="sec-sim">
    <h2>Песочница: сырой вывод → пузырьки в Telegram <span class="tag">редактируемо</span></h2>
    <p class="prose mb1">Выберите пример или пишите в тёмное поле сами — парсер работает по тем же правилам, что и проверка судьи. Нарушения подсвечиваются красным.</p>
    <figure class="fig">
      <div class="fig-head"><span class="fig-title" data-n="2.1">Bot Bridge в миниатюре</span>
        <div class="chips" role="tablist" aria-label="Примеры">${SIM_PRESETS.map((p, i) => `<button type="button" class="chip" role="tab" data-p="${p.id}" aria-selected="${i === 0}">${esc(p.label)}</button>`).join('')}</div></div>
      <div class="sim">
        <div class="sim-raw">
          <label for="sim-in" class="visually-hidden">Сырой вывод модели</label>
          <textarea id="sim-in" spellcheck="false"></textarea>
          <div class="sim-hl dsl" id="sim-hl" aria-label="Подсветка тегов"></div>
        </div>
        <div class="sim-out">
          <div id="sim-chat"></div>
          <div class="sim-verdict" id="sim-verdict" aria-live="polite"></div>
          <p class="small muted" id="sim-note"></p>
        </div>
      </div>
    </figure>
  </section>

  <section class="sec" id="sec-palette">
    <h2>Замороженная палитра: ${PALETTE.length} медиа Димы <span class="tag">${st.length} стикера · ${gf.length} гифок</span></h2>
    <div class="withnote mb1">
      <div class="prose">
        <p>Из 1 000 последних стикеров и видео Димы выяснилось, что 494 из 500 «видео» — на самом деле MP4-гифки: Telegram-MCP записывает их как video, и настоящая природа видна только по атрибуту анимации. После повторного прохода каждую медиашку посмотрели глазами, дали ей смысловое имя-slug и заморозили список.</p>
        <p>В палитру попали только те, что Дима отправлял хотя бы 4 раза: 320 размеченных сообщений, 482 вхождения в SFT, все 44 тега используются, 0 неизвестных.</p>
      </div>
      <aside class="note"><b>Зачем slug, а не эмодзи</b>«🤨» — это десятки разных стикеров. Модели нужно имя, по которому Bridge однозначно найдёт file_id: <code>sketch_stare_glare</code>, а не «какой-нибудь скептический». Необученная база этого не знает и придумывает <code>&lt;sticker:facepalm&gt;</code> — 15 раз за экзамен.</aside>
    </div>
    <div class="pal-tools mb1">
      <div class="chips" role="group" aria-label="Тип">
        <button type="button" class="chip" data-kind="all" aria-pressed="true">Все <span class="ct">${PALETTE.length}</span></button>
        <button type="button" class="chip" data-kind="sticker" aria-pressed="false">Стикеры <span class="ct">${st.length}</span></button>
        <button type="button" class="chip" data-kind="gif" aria-pressed="false">Гифки <span class="ct">${gf.length}</span></button>
      </div>
      <input type="search" id="pal-q" placeholder="поиск: кот, тигр, взгляд…" aria-label="Поиск по палитре">
    </div>
    <p class="small muted mb1" id="pal-status" aria-live="polite">Клик по карточке — вставить тег в песочницу выше.</p>
    <ul class="pal" id="pal">${PALETTE.map((p, i) => `
      <li class="${p.kind}" data-kind="${p.kind}" data-s="${esc((p.slug + ' ' + p.description_ru).toLowerCase())}" id="pal-${esc(p.slug)}">
        <span class="pe" aria-hidden="true">${p.kind === 'gif' ? 'GIF' : esc(p.alt_emoji || '◻')}</span>
        <button type="button" class="copy ptag" data-tag="${esc(p.tag)}">${esc(p.tag)}</button>
        <span class="pdesc">${esc(p.description_ru)}</span>
        <span class="pfreq"><span style="width:${(p.count / maxC) * 7}rem"></span>${p.count}×</span>
        <span class="prank">#${(p.kind === 'sticker' ? st : gf).indexOf(p) + 1}</span>
      </li>`).join('')}</ul>
  </section>`;

  function mount(root) {
    const ta = $('#sim-in', root), hl = $('#sim-hl', root), chat = $('#sim-chat', root), ver = $('#sim-verdict', root), note = $('#sim-note', root);
    let preset = SIM_PRESETS[0];
    const render = () => {
      const raw = ta.value;
      hl.innerHTML = highlightDsl(raw) || '<span class="t-ctx">пусто</span>';
      const p = parseDsl(raw);
      const ctx = preset.ctx.map(([n, t]) => renderUserContent(`[${n}]: ${t}`)).join('');
      let out = '';
      if (p.kind === 'skip') out = `<div class="bub sys">&lt;skip/&gt; · бот промолчал, в чат ничего не ушло</div>`;
      else if (p.kind === 'delegate') {
        out = `<div class="bub sys">Pass-1 перехвачен Bridge → агент: «${esc(p.task)}»</div>`;
        if (p.actions.length) out += renderActions(p.actions);
        if (preset.agent && !p.v.length) out += `<div class="bub agent"><span class="who" style="--wc:var(--ochre)">АГЕНТ-СВОДКА · не видна в чате</span>${esc(preset.agent)}</div><div class="bub sys">Pass-2 · модель озвучивает сводку</div>${renderActions(parseDsl(preset.pass2).actions)}`;
      } else if (p.kind === 'empty') out = `<div class="bub sys">пустой вывод</div>`;
      else out = renderActions(p.actions) + (p.actions.length ? '' : '');
      chat.innerHTML = tgFrame(ctx + out, preset.id === 'broken' ? 'Step-0 · дословный вывод базы' : 'как это увидит чат');
      ver.innerHTML = p.v.length
        ? p.v.map((x) => `<span class="bad">✕ ${esc(VIOL_LABEL[x] || x)}</span>`).join('')
        : `<span class="ok">✓ вывод валиден: ${p.kind === 'skip' ? 'молчание' : p.kind === 'delegate' ? 'чистое делегирование' : `${p.actions.length} действ.`}</span>`;
    };
    const load = (id) => {
      preset = SIM_PRESETS.find((p) => p.id === id);
      ta.value = preset.raw ?? brokenRaw;
      note.textContent = preset.note;
      $$('[data-p]', root).forEach((b) => b.setAttribute('aria-selected', b.dataset.p === id));
      render();
    };
    $$('[data-p]', root).forEach((b) => b.addEventListener('click', () => load(b.dataset.p)));
    ta.addEventListener('input', render);
    load('bubbles');

    // palette filter
    let kind = 'all';
    const q = $('#pal-q', root), status = $('#pal-status', root);
    const apply = () => {
      const s = q.value.trim().toLowerCase();
      let n = 0;
      $$('#pal li', root).forEach((li) => { const ok = (kind === 'all' || li.dataset.kind === kind) && (!s || li.dataset.s.includes(s)); li.hidden = !ok; if (ok) n++; });
      status.textContent = `Показано ${n} из ${PALETTE.length}. Клик по тегу — вставить в песочницу выше.`;
    };
    $$('[data-kind]', root).forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind; $$('[data-kind]', root).forEach((c) => c.setAttribute('aria-pressed', c === b)); apply(); }));
    q.addEventListener('input', apply);
    $$('#pal .copy', root).forEach((b) => b.addEventListener('click', () => {
      const tag = b.dataset.tag;
      if (preset.id === 'skip' || preset.id === 'delegate') load('bubbles');
      ta.value = ta.value.trimEnd() + `\n<msg>\n${tag}`;
      render();
      navigator.clipboard?.writeText(tag).catch(() => {});
      status.textContent = `${tag} добавлен в песочницу и скопирован в буфер.`;
    }));
  }
  return { html, mount };
}

/* =============================== СЛОВАРЬ =============================== */
export function viewGlossary() {
  const items = Object.entries(GLOSSARY).sort((a, b) => a[1][0].localeCompare(b[1][0], 'ru'));
  const html = `${vhead('Аа', 'Справочник', 'Словарь терминов', 'Короткие определения всего, что встречается в атласе. Те же определения всплывают по клику на подчёркнутые слова в тексте.')}
  <dl class="gloss">${items.map(([k, [t, d]]) => `<div id="g-${k}"><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>`;
  return { html, mount() {} };
}
