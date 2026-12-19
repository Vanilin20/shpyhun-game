// ===== Шпигун — спільне для телефона і великого екрана =====
const $ = s => document.querySelector(s);
// приклади в полях імені: щоразу інший (гравець — ім'я чи прізвисько; персонаж — без натяку на місце)
const EG = {
  player: ['Шрек', 'Осел', 'Кіт у чоботях', 'Гомер Сімпсон', 'Губка Боб', 'Патрік', 'Скрудж Макдак', 'Мікі Маус', 'Вінні Пух', 'Карлсон', 'Тоторо', 'Стіч',
    'Пумба', 'Тимон', 'Олаф', 'Пікачу', 'Соник', 'Маріо', 'Луїджі', 'Лара Крофт', 'Геральт', 'Кратос', 'Стів з Майнкрафт', 'Кріпер',
    'Нео', 'Морфеус', 'Термінатор', 'Джеймс Бонд', 'Індіана Джонс', 'Шерлок', 'Ватсон', 'Йода', 'Дарт Вейдер', 'Гендальф', 'Голлум', 'Фродо',
    'Джокер', 'Бетмен', 'Людина-павук', 'Халк', 'Локі', 'Грут', 'Дедпул', 'Форест Гамп', 'Рокі Бальбоа', 'Капітан Джек', 'Дора', 'Мінйон Боб'],
  char: ['Нео', 'Джокер', 'Шерлок', 'Ватсон', 'Пікачу', 'Соник', 'Геральт', 'Дедпул', 'Халк', 'Локі', 'Форест Гамп', 'Джеймс Бонд', 'Мікі Маус',
    'Гомер Сімпсон', 'Тоторо', 'Стіч', 'Маріо', 'Кратос', 'Морфеус', 'Голлум', 'Мінйон Боб', 'Рокі Бальбоа'],
};
EG.name = EG.char;
let egLast = '';
const egName = kind => { const l = EG[kind] || EG.player; let v; do { v = l[Math.floor(Math.random() * l.length)]; } while (v === egLast); egLast = v; return 'Напр.: ' + v; };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
// пам'ять пристрою: які локації тут уже грали (сервер не дасть їх, поки є нові для всіх присутніх)
const Seen = {
  list() {
    let a = store.get('spy_seen');
    if (!Array.isArray(a)) {   // перенос зі старого формату «тема|локація»
      a = (store.get('spy_used') || []).filter(x => typeof x === 'string').map(x => x.slice(x.indexOf('|') + 1));
      store.set('spy_seen', a); store.set('spy_used', null);
    }
    return a;
  },
  add(loc) {
    if (!loc || Seen.last === loc) return;
    Seen.last = loc;
    store.set('spy_seen', Seen.list().filter(x => x !== loc).concat(loc).slice(-1500));
    // просимо браузер не чистити сховище самому (Firefox на це показує запит — його не чіпаємо)
    try { if (navigator.storage && navigator.storage.persist && !/firefox/i.test(navigator.userAgent)) navigator.storage.persist(); } catch (e) {}
  },
};
function normalizeRoomCode(value) {
  return (value || '').toUpperCase()
    .replace(/[АВЕКМНОРСТХІ]/g, c => 'ABEKMHOPCTXI'['АВЕКМНОРСТХІ'.indexOf(c)])
    .replace(/[^A-Z]/g, '').slice(0, 4);
}
const isLocalHost =/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// сторінка з локального сервера (localhost чи адреса у Wi-Fi з QR) працює з цим самим сервером;
// віддалений бекенд — лише для опублікованого фронтенду
const isLanHost = /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|[^.]+\.local)$/i.test(location.hostname);
const API = isLocalHost || isLanHost ? '' : 'https://shpyhun-game.onrender.com';

// ---------- газетні дрібниці ----------
// літери, вирізані з різних газет (як у листі з викупом)
const RL = ['ink', 'clip', 'kraft', 'red', 'tan', 'lined'];
function ransom(text, size = 34, cls = '') {
  let k = 0;
  return `<span class="ransom ${cls}" aria-label="${esc(text)}" style="--fs:${size}px">${[...String(text)].map((ch, i) => {
    if (ch === ' ') return '<span class="rl-gap"></span>';
    const v = RL[(i * 7 + text.length * 3) % RL.length], r = [-5, 3, -2, 6, -3, 2, -6, 4, -1, 5][(i * 3 + k++) % 10];
    return `<span class="rl ${v}" aria-hidden="true" style="--r:${r}deg;--i:${i}">${esc(ch)}</span>`;
  }).join('')}</span>`;
}
// ---------- стартовий екран Класики: «Червона шпальта» (власна графіка, без картинок Рольового) ----------
const SHP_TEXT = [
  'Усі бачать тему й локацію. Шпигун знає лише тему. Кожен по черзі питає про місце й слухає відповідь.',
  'На голосуванні вирішіть, хто міг не знати місця. Якщо шпигун назве локацію, він може перемогти.',
  'Імена по колу. Кожен вигадує персонажа з натяком на локацію й бачить імена тих, хто вже назвався.',
  'Намалюй локацію. Чий малюнок підозрілий? Потім усі малюнки з’являться на великому екрані.',
  'Кожен пише одне слово про локацію. Слова на стіл. Далі голосування за плакатом.',
  'Скануйте QR або введіть код у грі. За столом від трьох до дванадцяти гравців.',
  'Як граємо поруч — уголос. На відстані — пишемо питання, відповіді й пояснення.',
  'Три емодзі. Кожен описує локацію трьома емодзі. Потім усі з’являються на екрані.',
  'Предмети. Обери предмет і поясни, як він пов’язаний з локацією. Стеж за часом.',
];
// декоративні колонки газетного тексту: from — з якого абзацу починати, cols × rows абзаців
const shpCols = (from, cols, rows = 4) => `<div class="shp-cols">${Array.from({ length: cols }, (_, c) =>
  `<div>${Array.from({ length: rows }, (_, r) => `<p>${SHP_TEXT[(from + c * 2 + r) % SHP_TEXT.length]}</p>`).join('')}</div>`).join('')}</div>`;
// Газетний відбиток поза аркушем, спільний для телефона й ТВ.
function mountClassicImpression() {
  document.body.insertAdjacentHTML('afterbegin', `<div class="classic-impression" aria-hidden="true">
    <div class="shp-press shp-press-left"><strong>Вечірній випуск</strong>${shpCols(0, 3, 7)}</div>
    <div class="shp-press shp-press-right"><strong>Хроніка голосування</strong>${shpCols(4, 4, 7)}</div>
  </div>`);
}
// фон-відбиток і колаж із заголовком; tabs — вкладки режимів, controls — картка з полями
function shpHome(tabs, controls) {
  const scrap = (cls, title, from, cols) => `<div class="shp-scrap ${cls}"><div class="shp-print"><strong>${title}</strong>${shpCols(from, cols)}</div></div>`;
  const tones = [...'ШПИГУН'].map((ch, i) => `<span class="shp-letter shp-tone-${i}">${ch}</span>`).join('');
  return `<div class="shp">
    <svg class="shp-defs" width="0" height="0" aria-hidden="true"><defs><filter id="shpRoughen" x="-7%" y="-7%" width="114%" height="114%">
      <feTurbulence type="fractalNoise" baseFrequency=".14" numOctaves="2" seed="21" result="fiber"/>
      <feDisplacementMap in="SourceGraphic" in2="fiber" scale="2.6" xChannelSelector="R" yChannelSelector="G"/></filter></defs></svg>
    <div class="shp-impression" aria-hidden="true">
      <div class="shp-press shp-press-left"><strong>Вечірній випуск</strong>${shpCols(0, 3)}</div>
      <div class="shp-press shp-press-right"><strong>Хроніка голосування</strong>${shpCols(4, 4)}</div>
    </div>
    <div class="shp-edition">
      ${tabs}
      <div class="shp-layout">
        <section class="shp-hero" aria-labelledby="shpBrand">
          <div class="shp-collage" aria-hidden="true">${scrap('shp-n1', 'Розшукується', 0, 3)}${scrap('shp-n2', 'Допит', 4, 2)}${scrap('shp-n3', 'Остання колонка', 6, 3)}${scrap('shp-n4', 'Термінова депеша', 2, 2)}</div>
          <div class="shp-brand">
            <h1 id="shpBrand" aria-label="Вечірній Шпигун"><span class="shp-evening" aria-hidden="true">Вечірній</span><span class="shp-letters" aria-hidden="true">${tones}</span></h1>
            <p class="shp-premise">Серед вас — шпигун.<br>Він знає лише тему. Ви — ще й місце.</p>
          </div>
        </section>
        <div class="shp-controls">${controls}</div>
      </div>
    </div>
  </div>`;
}
// клаптики старих газет по краях сторінки
function scraps() {
  if (document.querySelector('.scraps')) return;
  const d = document.createElement('div'); d.className = 'scraps'; d.setAttribute('aria-hidden', 'true');
  d.innerHTML = `<i class="sc grid" style="top:16vh;left:-62px;--r:-8deg"></i>
    <i class="sc cols" style="top:42vh;right:-60px;--r:10deg"></i>
    <i class="sc kraft" style="top:74vh;left:-44px;--r:-9deg"><b>СЕНСАЦ</b><small>БІРЖОВІ ВІДОМОСТІ · КУРС ПІДОЗР</small></i>
    <i class="sc dots" style="top:88vh;right:-24px;--r:7deg"></i><i class="fold"></i>`;
  document.body.prepend(d);
}
document.addEventListener('DOMContentLoaded', scraps);
const ICON = {
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>',
  role: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="M7 10h6M7 14h10"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/></svg>',
  link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h11a3 3 0 0 1 3 3v11H7a3 3 0 0 1-3-3z"/><path d="M8 9h6M8 13h6"/></svg>',
  sound: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 10l4 4M21 10l-4 4"/></svg>',
  door: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4H6v16h8"/><path d="M11 12h10M18 9l3 3-3 3"/></svg>',
  send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2-6z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  fill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11l7-7 7 7-7 7z"/><path d="M20 15c0 2-1 3-1.5 3S17 17 17 15c0-1 1.5-3 1.5-3S20 14 20 15z"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  rl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v6h6"/><path d="M4.5 10A8 8 0 1 1 6 17"/></svg>',
  rr: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4v6h-6"/><path d="M19.5 10A8 8 0 1 0 18 17"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>',
  hand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-4a1.5 1.5 0 0 1 2.6-1.5L8 13"/></svg>',
  pen: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16z"/><path d="M14 7l3 3"/></svg>',
};

// колір аватара з імені
function hueOf(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.codePointAt(0)) % 360; return h; }
// ім'я в грі: після раунду імен — ім'я персонажа, до того — справжнє
const dn = p => (p && (p.char || p.name)) || '?';
// літера в аватарі — завжди від справжнього імені, щоб гравця впізнавали й після вибору персонажа
const initial = p => ([...String((p && p.name) || '?').trim()][0] || '?').toUpperCase();
function av(p, cls = '') {
  const n = (p && p.name) || '?';
  return `<span class="av ${cls}" style="--h:${hueOf(n)}">${esc(initial(p))}</span>`;
}

// У Рольовому лобі хеш порожнього game дорівнює 7.
const lobbySilhouette = (p, index) => p.sil || ((index + 7) % 6) + 1;
function classicPortrait(st, p) {
  const index = st.players.findIndex(player => player.id === p.id);
  if (index < 0) return `<span>${esc(initial(p))}</span>`;
  const sil = lobbySilhouette(p, index);
  return `<img src="/rp/sil-${sil}.webp" alt="">`;
}
function syncLobbySilhouettes(root, players) {
  const silhouettes = new Map(players.map((p, i) => [p.id, lobbySilhouette(p, i)]));
  root.querySelectorAll('[data-lobby-player]').forEach(card => {
    const sil = silhouettes.get(card.dataset.lobbyPlayer);
    if (!sil) return;
    const image = card.querySelector('.lobby-portrait img');
    if (image) {
      const src = `/rp/sil-${sil}.webp`;
      if (image.getAttribute('src') !== src) image.src = src;
    } else {
      const portrait = card.querySelector('.r-pola .ph');
      const current = portrait && [...portrait.classList].find(c => /^s[1-6]$/.test(c));
      if (current && current !== `s${sil}`) portrait.classList.replace(current, `s${sil}`);
    }
    const button = card.querySelector('[data-lobby-sil]');
    if (button) button.dataset.lobbySil = sil % 6 + 1;
  });
}
// силуети на картках гравців у лобі Класики автор лишив (правило про public/rp/ — про рольове оформлення, не про силуети)
const lobbyPortrait = sil => `<span class="lobby-portrait" aria-hidden="true"><img src="/rp/sil-${sil}.webp" alt=""></span>`;

// ---------- зв'язок із сервером: SSE, а якщо проксі його гальмує — опитування ----------
function Live({ room, token = '', key = '', onState, onNoRoom }) {
  let es = null, poll = null, lastAct = 0, got = false, startedAt = Date.now(), dead = false, restoring = false, tries = 0;
  let lastNow = 0, pollSeq = 0, pollApplied = 0, lastView = null, imageRestore = null;
  const qs = `room=${encodeURIComponent(room)}&t=${encodeURIComponent(token)}&key=${encodeURIComponent(key)}`;
  const CODE = String(room).toUpperCase(), SK = 'spy_snap_' + CODE;
  const lost = on => document.body.classList.toggle('reconnecting', on);
  const handle = v => {
    if (dead) return;                                   // відповідь для вже закритої кімнати
    if (v.code && v.code !== CODE) return;              // чужа кімната
    // запізніла відповідь: стан, старіший за вже показаний, не приймаємо (сервер — один годинник;
    // різкий стрибок назад більш ніж на 30 с — уже інший запуск сервера, його приймаємо)
    if (!v.noRoom && v.now && v.now < lastNow && lastNow - v.now < 30000) return;
    got = true; lastAct = Date.now(); lost(false);
    if (v.noRoom) return noRoom();
    if (v.now) lastNow = v.now;
    if (v.snap) { try { localStorage.setItem(SK, v.snap); } catch (e) {} delete v.snap; }
    tries = 0;
    // сервер перезапускався: повертаємо свою вже здану роботу (малюнок чи сцену) без дій гравця
    lastView = v;
    const imageKey = JSON.stringify([v.game, v.phase, v.slot, v.voteNo]);
    if (v.needImg && token && imageRestore?.key !== imageKey) {
      const kind = { drawing: 'draw', drawReveal: 'draw', scene: 'scene', sceneReveal: 'scene' }[v.phase];
      const keep = kind && keptImages(CODE)[kind];
      const job = imageRestore = { key: imageKey, pending: !!keep && !v.me?.mine };
      if (job.pending) postApi({ action: 'restoreImg', room: CODE, token, keep }).then(async () => {
        if (dead || imageRestore !== job) return;
        job.pending = false;
        const applied = await pollOnce();
        if (!applied && !dead && lastView && imageRestore === job) onState(lastView, false);
      });
    }
    onState(v, imageRestore?.key === imageKey && imageRestore.pending);
  };
  // кімнати нема: якщо є знімок — сервер, мабуть, перезапустився; відновлюємо
  function noRoom() {
    lastNow = 0;   // після відновлення кімнати стан приходить від нового запуску сервера
    lastView = imageRestore = null;
    let snap = null; try { snap = localStorage.getItem(SK); } catch (e) {}
    if (!snap || tries >= 4) { try { localStorage.removeItem(SK); } catch (e) {} stop(); onNoRoom && onNoRoom(); return; }
    if (restoring) return;
    restoring = true; tries++; lost(true);
    if (es) { es.close(); es = null; }
    postApi({ action: 'restore', room, snap }).then(r => {
      restoring = false;
      if (r && r.noRoom) { tries = 99; return noRoom(); }
      setTimeout(() => { if (!dead && !poll) open(); }, r && r.ok ? 0 : 3000);
    });
  }
  // запити опитування можуть повернутися не по черзі: застосовуємо лише новіший за вже застосований
  const pollOnce = () => {
    const n = ++pollSeq;
    return fetch(API + '/state?' + qs, { cache: 'no-store' }).then(r => r.json()).then(v => {
      if (n < pollApplied) return true;
      pollApplied = n;
      handle(v);
      return true;
    }).catch(() => false);
  };
  function startPoll() { if (es) { es.close(); es = null; } if (!poll) { poll = setInterval(pollOnce, 1500); pollOnce(); } }
  function open() {
    if (dead) return;
    es = new EventSource(API + '/events?' + qs);
    es.onmessage = e => handle(JSON.parse(e.data));
    es.addEventListener('ping', () => { lastAct = Date.now(); lost(false); });
  }
  const watchdog = setInterval(() => {
    if (dead) return;
    if (got && Date.now() - lastAct > 20000) lost(true);
    if (poll) return;
    if ((!got && Date.now() - startedAt > 6000) || (got && Date.now() - lastAct > 40000)) startPoll();
  }, 2000);
  // Render присипляє сервер, якщо до нього довго ніхто не звертається — легенько «будимо»
  const keepAwake = setInterval(() => fetch(API + '/exists?room=' + encodeURIComponent(room), { cache: 'no-store' }).catch(() => {}), 4 * 60e3);
  function stop() { dead = true; lost(false); if (es) es.close(); if (poll) clearInterval(poll); clearInterval(watchdog); clearInterval(keepAwake); }
  open();
  return { stop, refresh: () => { if (poll) pollOnce(); }, forget: () => { try { localStorage.removeItem(SK); } catch (e) {} } };
}

// зашифровані сервером копії зданих робіт гравця в цій кімнаті: { draw, scene }
const keptImages = code => { try { return JSON.parse(localStorage.getItem('spy_img_' + String(code).toUpperCase())) || {}; } catch (e) { return {}; } };
async function postApi(body) {
  try {
    const r = await fetch(API + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const out = await r.json();
    // сервер прийняв малюнок чи сцену — зберігаємо копію, щоб повернути її після перезапуску сервера
    if (out && out.keep && body.room) {
      const code = String(body.room).toUpperCase();
      try { localStorage.setItem('spy_img_' + code, JSON.stringify({ ...keptImages(code), [body.action === 'scene' ? 'scene' : 'draw']: out.keep })); } catch (e) {}
      delete out.keep;
    }
    return out;
  } catch (e) { return { error: "Немає зв'язку з сервером. Перевір інтернет." }; }
}

// Сервер 0,9 с після «Далі» не приймає наступне «Далі» (захист від подвійного тапу). Нова кнопка,
// що з'явилась на новому екрані, на цей час вимкнена — щоб дотик не зникав мовчки.
let lastNextAt = 0;
function coolNext(button) {
  const left = 950 - (Date.now() - lastNextAt);
  button.disabled = left > 0;
  if (left > 0) setTimeout(() => { if (button.isConnected) coolNext(button); }, left);
}
// Сервер може проігнорувати «Далі», не змінивши екрана.
async function runButtonAction(button, send, action, extra) {
  if (button.disabled) return;
  button.disabled = true;
  const started = Date.now();
  if (action === 'next') lastNextAt = started;
  try {
    let result = await send(action, extra);
    if (action === 'next' && result && result.wait > 0) {   // зарано: повтор із тим самим етапом і ходом, чужий хід сервер не завершить
      await new Promise(resolve => setTimeout(resolve, Math.min(900, result.wait) + 40));
      result = await send(action, extra);
    }
    if (action === 'next') lastNextAt = Date.now();
    if (result && !result.error) {
      const cooldown = action === 'next' ? 900 : 700;
      await new Promise(resolve => setTimeout(resolve, Math.max(0, cooldown - (Date.now() - started))));
    }
  } finally {
    button.disabled = false;
  }
}
function bindHostButtons(root, state, send) {
  root.querySelectorAll('[data-host]').forEach(button => {
    const action = button.dataset.host;
    // «Далі» несе етап, підетап і хід, які бачив ведучий: сервер не завершить ними наступний хід
    const extra = action === 'next' ? { ph: state.phase, stg: state.stage || '', ...(state.turnId ? { turnId: state.turnId, idx: state.idx } : {}) } : {};
    button.onclick = () => runButtonAction(button, send, action, extra);
    if (action === 'next') coolNext(button);
  });
}

// ---------- таймер-кільце ----------
const Timer = (() => {
  let total = 0, lastEnds = 0, off = 0, ends = 0, lastSec = -1, upDone = false, pausedLeft = null;
  function set(st) {
    off = st.now - Date.now();
    pausedLeft = st.paused ? (st.pausedLeft || 0) * 1000 : null;
    // фаза змінилась, коли старий таймер майже добіг кінця — значить, час вийшов
    if (st.endsAt !== lastEnds) { if (!st.paused && lastSec >= 0 && lastSec <= 1 && !upDone) Sound.timeUp(); upDone = false; lastEnds = st.endsAt; lastSec = -1; ends = st.endsAt; total = st.endsAt ? Math.max(1, st.endsAt - st.now) : 0; }
  }
  function left({ showPaused = false } = {}) {
    if (showPaused && pausedLeft != null) return pausedLeft;
    return ends ? Math.max(0, ends - Date.now() - off) : null;
  }
  function html() { return `<div class="ring" id="ring" role="timer" hidden><svg viewBox="0 0 46 46"><circle class="bg" cx="23" cy="23" r="20"/><circle class="fg" cx="23" cy="23" r="20" stroke-dasharray="125.66" stroke-dashoffset="0"/></svg><span></span><small>час</small></div>`; }
  function tick() {
    const el = $('#ring'); if (!el) return;
    const l = left();
    el.hidden = l == null;
    if (l == null) return;
    const s = Math.ceil(l / 1000);
    if (s !== lastSec) {
      if (s > 0 && s <= 3 && lastSec > s) Sound.tick();
      if (s === 0 && lastSec > 0 && !upDone) { upDone = true; Sound.timeUp(); }
      lastSec = s;
    }
    el.querySelector('span').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    el.querySelector('.fg').style.strokeDashoffset = 125.66 * (1 - (total ? l / total : 0));
    el.classList.toggle('low', s <= 10);
  }
  setInterval(tick, 250);
  return { set, html, tick, left };
})();

// ---------- QR ----------
function qrSvg(text, { margin = 16, title } = {}) {
  try {
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin, title, scalable: true });
  } catch (e) { return ''; }
}

const REASON = {
  caught: 'Усіх шпигунів вигнали, а локацію вони не назвали',
  wrong: 'Шпигун назвав неправильну локацію',
  guessed: 'Шпигун вгадав локацію!',
  fewLeft: 'Мирних лишилося не більше, ніж шпигунів',
};
const PHASE_NAME = {
  roles: 'Досьє', names: 'Імена', namesReveal: 'Імена', questions: 'Допит', drawing: 'Малювання', drawReveal: 'Галерея',
  items: 'Предмети', itemsDone: 'Предмети', emoji: 'Емодзі', emojiReveal: 'Емодзі', review: 'Газета · Відгук', reviewReveal: 'Газета · Відгуки', horoscope: 'Газета · Гороскоп', horoscopeReveal: 'Газета · Гороскоп', ads: 'Газета · Оголошення', adsReveal: 'Газета · Оголошення', headline: 'Газета · Заголовок', headlineReveal: 'Газета · Заголовок', vote: 'Голосування', voteResult: 'Вирок', guess: 'Шанс шпигуна', verdict: 'Здогадка',
  words: 'Одне слово', wordsReveal: 'Слова', end: 'Справу закрито',
  scene: 'Сцена', sceneReveal: 'Сцени',
  rpIntro: 'Зачин', rpScene: 'Сцена', rpExtra: 'Додатковий раунд', rpDiscuss: 'Обговорення',
};
// додаткові раунди (ключі налаштувань)
const ROUND_NAME = { drawing: 'Малювання', items: 'Предмети', scene: 'Сцена', emoji: 'Емодзі', press: 'Газета' };
// час на етапи, який ведучий може змінити
const TIME_NAME = [['nameTurn', "Ім'я персонажа"], ['question', 'Одне питання'], ['drawing', 'Малювання'], ['explain', 'Пояснення предмета'], ['scene', 'Сцена'], ['emoji', 'Емодзі'],
  ['press', 'Газета'], ['vote', 'Голосування'], ['words', 'Одне слово'], ['guess', 'Шанс шпигуна']];
const fmtSec = n => n >= 60 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : `${n} с`;
const afterVotes = n => n === 1 ? 'після одного голосування' : `після ${n === 2 ? 'двох' : n === 3 ? 'трьох' : n} голосувань`;
const rot = i => `--rot:${[-2.2, 1.6, -1, 2.4, -1.8, 1.1, -2.6, 1.9][i % 8]}deg`;

// ---------- спільні блоки ----------
const R = {
  P(st, id) { return st.players.find(p => p.id === id) || { name: '?', char: '' }; },
  alive(st) { return st.players.filter(p => p.alive); },
  candidates(st) { return R.alive(st).filter(p => !p.left && (!st.cands || st.cands.includes(p.id))); },
  voters(st) {
    const candidates = R.candidates(st);
    return R.alive(st).filter(p => !p.left && candidates.some(c => c.id !== p.id));
  },
  // у додаткових раундах після голосування показуємо, що сталося (хто вибув)
  phaseTag(st, text) { return `<div class="phase-tag"><span>${esc(text || PHASE_NAME[st.phase] || '')}</span></div>${st.notice && ['drawing', 'items', 'scene', 'emoji', 'review', 'horoscope', 'ads', 'headline'].includes(st.phase) ? `<div class="banner">${esc(st.notice)}</div>` : ''}`; },

  names(st) {
    return `<div class="cards">${st.players.map((p, i) => `
      <div class="card" style="animation-delay:${i * .1}s"><div class="paper" style="${rot(i)}">
        <div class="who">${av(p)}${esc(p.name)}</div><div class="big">${esc(p.char)}</div></div></div>`).join('')}</div>`;
  },
  words(st, field = 'words', cls = '') {
    return `<div class="cards">${R.alive(st).map((p, i) => `
      <div class="card" style="animation-delay:${i * .12}s"><div class="paper" style="${rot(i)}">
        <div class="who">${av(p)}${esc(p.char || p.name)}</div>${cls === 'emo' ? `<div class="emo-row">${((st[field] || {})[p.id] || '').split(' ').filter(Boolean).map(e => `<span>${esc(e)}</span>`).join('') || '—'}</div>` : `<div class="big">${esc((st[field] || {})[p.id] || '—')}</div>`}</div></div>`).join('')}</div>`;
  },
  // кнопки керування ведучого в допиті/поясненні предметів: пауза, +хвилина, повтор ходу, назад
  hostCtl(st) {
    const q = st.phase === 'questions';
    return `<div class="hostctl">${st.paused ? '<button class="btn small" data-host="resume">▶ Далі</button>' : '<button class="btn small" data-host="pause">⏸ Пауза</button>'}<button class="btn small" data-host="plus">+1 хв</button>${q ? '<button class="btn small" data-host="qrepeat" aria-label="Повторити хід">↺ Хід</button><button class="btn small" data-host="qback" aria-label="Попередній хід">← Назад</button>' : ''}</div>`;
  },
  pauseBanner(st) {
    if (!st.paused) return '';
    const l = st.pausedLeft || 0;
    return `<div class="paper pausebar"><b>⏸ Пауза</b> · залишилось ${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}</div>`;
  },
  // записки раундів «відгук / гороскоп / оголошення / заголовок»: картки + голосування за найкращий (не свій)
  fav(st, kind, interactive = false) {
    const src = (kind === 'review' ? st.reviews : st.texts) || {}, m = st.me || {};
    const won = st.stage === 'won', win = st.favWin || [], cnt = st.favCount || {};
    const ps = st.players.filter(p => src[p.id] && !p.left);
    const body = (p, i) => {
      const e = src[p.id], by = `<div class="by">${kind === 'headline' ? 'Від нашого кореспондента: ' : '— '}${esc(dn(p))}</div>`;
      if (kind === 'review') return `<div class="who">${av(p)}<b>${esc(dn(p))}</b></div><div class="stars">${'★'.repeat(e.s)}<i>${'★'.repeat(5 - e.s)}</i></div><p>«${esc(e.t)}»</p>`;
      if (kind === 'horoscope') return `<div class="hs">✦ Гороскоп ✦</div><p>${esc(e)}</p>${by}`;
      if (kind === 'ads') return `<div class="ad-head">★ Оголошення ★</div><p>${esc(e)}</p>${by}`;
      return `<h3 class="hl">${esc(e)}</h3>${by}`;
    };
    const need = st.favNeed != null ? st.favNeed : R.alive(st).length;
    const noWinner = (st.favGone || []).length ? 'Переможець вийшов' : Object.keys(cnt).length ? 'Голоси розійшлися — шпальта сьогодні порожня.' : 'Голосів не було.';
    const gone = (st.favGone || []).length ? ' Один із переможців вийшов.' : '';
    const status = won ? (win.length ? `<p class="muted center">Редакція обрала — на першу шпальту! +1 до рахунку.${gone}</p>` : `<p class="muted center">${noWinner}</p>`)
      : `<p class="muted center">${interactive && m.alive ? (m.favPick ? 'Голос враховано — можна змінити.' : 'Тапни найкращий запис (не свій).') : 'Читаємо й голосуємо за найкращий.'} Переможець отримає +1 до рахунку. Проголосували: ${(st.done || []).length} / ${need}</p>`;
    return `${status}<div class="fav kind-${kind}">${ps.map((p, i) => `
      <div class="paper fv ${win.includes(p.id) ? 'win' : ''} ${m.favPick === p.id ? 'picked' : ''} ${interactive && !won && m.alive && p.id !== m.id ? 'tap' : ''}" style="${rot(i)};animation-delay:${i * .12}s" ${interactive && !won && m.alive && p.id !== m.id ? `data-fav="${p.id}"` : ''}>
        ${body(p, i)}${won ? `<span class="fcount">${cnt[p.id] || 0} ♥</span>` : ''}${win.includes(p.id) ? '<span class="stamp fstamp">На першу шпальту</span>' : ''}</div>`).join('')}</div>`;
  },
  // хід партії: етапи, поточний підсвічено (для великого екрана)
  progress(st) {
    const slots = st.slots || [], pre = st.pre == null ? 1 : st.pre, late = st.lateIdx == null ? -1 : st.lateIdx;
    const base = late >= 0 ? slots.slice(0, late) : slots;
    const steps = [['Ролі'], ['Імена'], ...base.slice(0, pre).map(k => [ROUND_NAME[k] || k]), ['Допит'], ...base.slice(pre).map(k => [ROUND_NAME[k] || k]), ['Голосування'], ['Одне слово'], ['Голосування']];
    const multi = (st.spies || 1) > 1, noLate = (st.settings || {}).rounds === 0;   // «Жодної»: перед третім голосуванням нічого
    if (multi) steps.push(...(noLate ? [] : [[late >= 0 ? ROUND_NAME[slots[late]] || 'Раунд' : 'Раунд']]), ['Голосування']);
    const ph = st.phase, vn = st.voteNo || 1, iQ = 2 + pre, iV1 = 3 + base.length;
    let cur = -1;
    if (ph === 'roles') cur = 0;
    else if (ph === 'names' || ph === 'namesReveal') cur = 1;
    else if (ph === 'questions') cur = iQ;
    else if (['vote', 'voteResult', 'guess', 'verdict'].includes(ph)) cur = vn === 1 ? iV1 : vn === 2 ? iV1 + 2 : iV1 + (noLate ? 3 : 4);
    else if (ph === 'words' || ph === 'wordsReveal') cur = vn >= 3 ? iV1 + 3 : iV1 + 1;
    else if (ph === 'end') cur = steps.length;
    else if (st.slot != null) cur = st.slot === late ? iV1 + 3 : st.slot < pre ? 2 + st.slot : iQ + 1 + (st.slot - pre);
    return `<ol class="progress">${steps.map(([t], i) => `<li class="${i < cur ? 'past' : i === cur ? 'cur' : ''}">${esc(t)}</li>`).join('')}</ol>`;
  },
  gallery(st, field = 'drawings') {
    return `<div class="gallery">${R.alive(st).map((p, i) => {
      const img = st[field] && st[field][p.id];
      return `<div class="polaroid" style="${rot(i)};animation-delay:${i * .15}s" ${img ? `data-zoom="${i}"` : ''}>
        ${img ? `<img src="${img}" alt="Малюнок: ${esc(p.char || p.name)}">` : '<div class="none">не здано</div>'}
        <div class="cap">${av(p)}${esc(p.char || p.name)}</div></div>`;
    }).join('')}</div>`;
  },
  bindZoom(root) {
    root.querySelectorAll('[data-zoom]').forEach(el => el.onclick = () => {
      const src = el.querySelector('img').src;
      const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${src}" alt="">`;
      z.onclick = () => z.remove(); document.body.appendChild(z);
    });
  },
  items(st, { pickable = false, current = -1 } = {}) {
    return `<div class="items">${st.items.map((it, i) => {
      const owner = it.by ? R.P(st, it.by) : null;
      const tag = pickable && !it.by ? 'button' : 'div';
      return `<${tag} class="item ${it.by ? 'taken' : ''} ${i === current ? 'now' : ''} ${pickable && it.by ? 'dead' : ''}" style="animation-delay:${i * .04}s"
        ${tag === 'button' ? `data-pick="${i}"` : ''}>
        <span class="e">${it.e}</span><span>${esc(it.n)}</span>
        ${owner ? `<span class="by">${av(owner)}${esc(owner.char || owner.name)}</span>` : ''}
        ${it.txt ? `<span class="txt">«${esc(it.txt)}»</span>` : ''}</${tag}>`;
    }).join('')}</div>`;
  },
  duel(st, meId) {
    const a = R.P(st, st.order[st.idx]), b = st.target ? R.P(st, st.target) : null;
    const nameOf = p => p.id === meId ? 'Ти' : esc(dn(p));
    return `<div class="duel">
      <div class="who">${av(a, 'lg')}${nameOf(a)}</div>
      <div class="arrow">${b ? '→' : '…'}</div>
      <div class="who">${b ? `${av(b, 'lg')}${nameOf(b)}` : '<span class="av lg q">?</span><small>обирає</small>'}</div></div>`;
  },
  order(st) {
    return `<div class="order">${st.order.map((id, i) => `<span class="${i === st.idx ? 'cur' : i < st.idx ? 'past' : ''}">${esc(dn(R.P(st, id)))}</span>`).join('')}</div>`;
  },
  bars(st, { hideZero = false, round } = {}) {
    const r = round || st.res || { counts: {} };
    const max = Math.max(1, ...Object.values(r.counts));
    const outs = r.outs || [];
    const players = st.players.filter(p => (p.alive || outs.includes(p.id) || (round && p.id in r.counts)) && (!hideZero || r.counts[p.id] > 0));
    if (hideZero && !players.length) return '';
    return `<div class="bars">${players.map(p => {
      const c = r.counts[p.id] || 0;
      return `<div class="bar ${outs.includes(p.id) ? 'out' : ''}">${av(p)}<div class="bcol"><span class="bn">${esc(dn(p))}</span><div class="track"><div class="fill" style="--w:${c / max * 100}%"></div></div></div><b>${c}</b></div>`;
    }).join('')}</div>`;
  },
  // голосування, що вигонить двох (перше при трьох шпигунах)
  needNote(st) { return st.need > 1 ? `<div class="banner">Перше голосування вигонить <b>двох</b>: вибувають двоє з найбільшою кількістю голосів.</div>` : ''; },
  autoExpulsion(st, cls = 'deck-line') {
    return (st.res?.auto || []).map(id => `<p class="${cls} auto-expulsion">Суперник вийшов — ${esc(dn(R.P(st, id)))} вигнано без голосування</p>`).join('');
  },
  // результат голосування: один або кілька вигнаних
  outs(st, small) {
    const r = st.res || {}, outs = (r.outs || []).map(id => R.P(st, id)).filter(Boolean), m = st.me;
    if (!outs.length) return `<h1 class="headline">${ransom('Нікого', small ? 32 : 56)}<span>не вигнали</span></h1>`;
    const names = outs.map(o => esc(dn(o))).join(' і ');
    const title = m && outs.some(o => o.id === m.id) ? (outs.length > 1 ? `Тебе вигнали разом із ${outs.filter(o => o.id !== m.id).map(o => esc(dn(o))).join('')}` : 'Тебе вигнали') : `Вигнали: ${names}`;
    return `<div class="outs">${outs.map(o => R.poster(st, o, { stamp: 'Вигнано' })).join('')}</div><h1 class="headline">${title}</h1>`;
  },
  doneDots(st, ids) {
    const done = new Set(st.done || []);
    return `<div class="dots">${ids.map(id => { const p = R.P(st, id); return `<span title="${esc(dn(p))}">${av(p, done.has(id) ? 'on' : '')}</span>`; }).join('')}</div>`;
  },
  // налаштування ведучого в лобі (іншим — лише показ)
  settings(st) {
    const s = st.settings, ed = st.amHost;
    const rounds = s.rounds == null ? 2 : s.rounds;
    const chip = (k, label) => `<button class="opt-chip tgl ${s[k] !== false ? 'on' : ''}" ${ed && rounds !== 0 ? `data-set="${k}"` : 'disabled'} aria-pressed="${s[k] !== false}">${label}</button>`;
    const pick = (attr, cur, opts) => opts.map(([v, l]) => `<button class="opt-chip ${cur === v ? 'on' : ''}" ${ed ? `data-${attr}="${v}"` : 'disabled'} aria-pressed="${cur === v}">${l}</button>`).join('');
    const times = st.times || {}, own = s.times || {};
    const n = st.players.filter(p => p.online).length;
    const roundCounts = [[0, 'Жодної'], [1, 'Одна'], [2, 'Дві'], [3, 'Три']];
    const spyCounts = [[0, 'Авто'], [1, 'Один'], [2, 'Два'], [3, 'Три']];
    const formats = [[0, 'Поруч — уголос'], [1, 'На відстані — текстом']];
    const paces = [[0.67, 'Швидко'], [1, 'Звичайно'], [1.5, 'Повільно']];
    const groups = Object.entries(ROUND_NAME), enabled = groups.filter(([k]) => s[k] !== false).length;
    const spies = s.spies || 0, remote = s.remote ? 1 : 0, manual = Object.keys(own).length > 0;
    const label = (options, value) => (options.find(([v]) => v === value) || [])[1] || '';
    const group = (title, value, content) => `<details class="setting-group" data-setting-group="${title}">
      <summary><span>${title}</span><small>${value}</small></summary><div class="setting-body">${content}</div></details>`;
    const timeList = `<div class="tlist">${TIME_NAME.map(([k, l]) => `<div class="trow ${own[k] ? 'own' : ''}"><span>${l}</span>
      ${ed ? `<button class="tstep" data-time="${k}" data-d="-1" aria-label="Менше: ${l}">−</button>` : ''}<b>${fmtSec(times[k] || 0)}</b>${ed ? `<button class="tstep" data-time="${k}" data-d="1" aria-label="Більше: ${l}">+</button>` : ''}</div>`).join('')}</div>`;
    const timeSummary = manual ? 'налаштовано вручну' : 'за темпом';
    return `<div class="settings lobby-settings">
      ${group('Рубрики номера', `${enabled} / ${groups.length} увімкнено`,
        `<div class="chips${rounds === 0 ? ' rounds-disabled' : ''}">${groups.map(([k, l]) => chip(k, l)).join('')}</div>`)}
      ${group('Рубрик за партію', label(roundCounts, rounds),
        `<div class="chips">${pick('rounds', rounds, roundCounts)}</div>
        <p class="fine">${rounds === 0 ? 'Лише імена, допит і голосування.' : rounds === 1 ? 'Одна рубрика — перед голосуванням.' : `Перша — після імен, ${rounds === 2 ? 'друга' : 'решта'} — перед голосуванням.`} Рубрики обираються випадково з увімкнених.</p>`)}
      ${group('Шпигунів', spies ? `${label(spyCounts, spies)} · зараз ${st.spies || 1}` : `Авто · ${st.spies || 1}`,
        `<div class="chips">${pick('spies', spies, spyCounts)}</div>
        <p class="fine">Авто: один, від 7 гравців — два, від 9 — три. Шпигунів завжди менше, ніж мирних${n ? `: зараз можна до ${Math.max(1, Math.floor((n - 1) / 2))}` : ''}.</p>`)}
      ${group('Як граємо', label(formats, remote),
        `<div class="chips">${pick('remote', remote, formats)}</div>
        ${s.remote ? '<p class="fine">Питання, відповіді й пояснення до предметів пишуться в грі, а для розмов є чат. Голос — за бажанням у Discord чи Telegram.</p>' : ''}`)}
      ${group('Темп', manual ? 'Вручну' : label(paces, s.pace),
        `<div class="chips">${pick('pace', manual ? -1 : s.pace, paces)}</div>
        ${manual ? '<p class="fine">Вибір темпу скине ручний час.</p>' : ''}`)}
      ${group('Час на кожен етап', timeSummary, timeList)}
      </div>`;
  },
  openSettings(root) {
    return [...root.querySelectorAll('details[data-setting-group][open]')].map(el => el.dataset.settingGroup);
  },
  restoreSettings(root, open) {
    root.querySelectorAll('details[data-setting-group]').forEach(el => { el.open = open.includes(el.dataset.settingGroup); });
  },
  bindSettings(root, st, send) {
    const s = st.settings;
    root.querySelectorAll('[data-set]').forEach(b => b.onclick = () => send('settings', { settings: { [b.dataset.set]: s[b.dataset.set] === false } }));
    root.querySelectorAll('[data-remote]').forEach(b => b.onclick = () => send('settings', { settings: { remote: b.dataset.remote === '1' } }));
    root.querySelectorAll('[data-pace]').forEach(b => b.onclick = () => send('settings', { settings: { pace: +b.dataset.pace } }));
    root.querySelectorAll('[data-rounds]').forEach(b => b.onclick = () => send('settings', { settings: { rounds: +b.dataset.rounds } }));
    root.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => send('settings', { settings: { mode: b.dataset.mode } }));
    root.querySelectorAll('[data-spies]').forEach(b => b.onclick = () => send('settings', { settings: { spies: +b.dataset.spies } }));
    root.querySelectorAll('[data-time]').forEach(b => b.onclick = () => {
      const k = b.dataset.time, cur = (st.times || {})[k] || 60, step = cur > 60 || (cur === 60 && +b.dataset.d > 0) ? 15 : 5;
      send('settings', { settings: { times: { [k]: Math.max(10, Math.min(600, cur + step * +b.dataset.d)) } } });
    });
    root.querySelectorAll('[data-reset]').forEach(b => b.onclick = () => { if (confirm('Скинути рахунок усім?')) send('resetScore'); });
  },
  // імена по колу: хто вже назвався, хто зараз
  namelist(st) {
    const named = st.named || {};
    return `<div class="namelist">${st.order.map((id, i) => { const p = R.P(st, id), n = named[id];
      return `<div class="nrow ${i === st.idx ? 'cur' : ''} ${n ? 'done' : ''}">${av(p)}<span class="pn">${esc(p.name)}</span>
        <span class="cn">${n ? esc(n) : i === st.idx ? 'вигадує…' : '·  ·  ·'}</span></div>`; }).join('')}</div>`;
  },
  // архів номерів: історія партій кімнати
  // питання й відповідь текстом (режим «на відстані»)
  qa(st, noWait = false) {
    const q = st.qa || {}, cur = st.order[st.idx];
    if (!q.q) return '';
    return `<div class="qa"><div class="bub q"><span class="who">${esc(dn(R.P(st, cur)))} питає</span>${esc(q.q)}</div>
      ${q.a ? `<div class="bub a"><span class="who">${esc(dn(R.P(st, st.target)))} відповідає</span>${esc(q.a)}</div>` : noWait ? '' : `<div class="bub a wait"><span class="who">${esc(dn(R.P(st, st.target)))}</span>пише відповідь…</div>`}</div>`;
  },
  // таблиця очок між партіями
  scores(st) {
    const ps = st.players.slice().sort((a, b) => b.score - a.score);
    if (!ps.some(p => p.score)) return '';
    const g = (st.end && st.end.gain) || {}, bon = (st.end && st.end.bonus) || [];
    const why = { sleuth: 1, front: 1 };
    const groups = Object.keys(why).map(k => [k, bon.filter(b => b.why === k)]).filter(([, l]) => l.length);
    const notes = groups.length ? `<div class="bonus">${groups.map(([k, l]) => `<span><b>+1 ${k === 'sleuth' ? 'детектив' : 'перша шпальта'}</b> — ${l.map(b => esc(R.P(st, b.id).name)).join(', ')}</span>`).join('')}</div>` : '';
    return `<div class="scores"><div class="sec-head"><span>Таблиця рахунку</span>${st.amHost ? '<button class="linkbtn" data-reset>скинути</button>' : ''}</div>${ps.map((p, i) => `
      <div class="srow" style="--i:${i}">${i === 0 && p.score > (ps[1] ? ps[1].score : 0) ? '<span class="rk">♛</span>' : `<span class="rk">${i + 1}</span>`}
        <span class="nm">${esc(p.name)}</span><span class="lead"></span>${g[p.id] ? `<span class="gain">+${g[p.id]}</span>` : ''}<b>${p.score}</b></div>`).join('')}${notes}</div>`;
  },
  // історія голосувань у кінці партії
  votes(st) {
    const e = st.end, log = (e && e.votes) || [];
    if (!log.length) return '';
    const who = id => esc(dn(R.P(st, id)));
    const spy = st.rp ? 'убивця' : 'шпигун';
    const nobody = st.rp ? 'Нікого не арештували' : 'Нікого не вигнали';
    return `<div class="votelog">${log.map((r, i) => `
      <div class="chron"><h3 class="chron-h">Хроніка голосування <span>№ ${r.no}${r.revote ? ' · переголосування' : ''}</span></h3>
        <div class="vgrid">${Object.entries(Object.entries(r.votes).reduce((a, [v, t]) => ((a[t] = a[t] || []).push(v), a), {})).sort((a, b) => b[1].length - a[1].length).map(([t, vs]) =>
          `<div class="vline"><b class="${e.spyIds.includes(t) ? 'hit' : ''}">${who(t)}</b><span class="vn">${vs.length}</span><span class="vby">${vs.map(who).join(', ')}</span></div>`).join('')}</div>
        <div class="vout">${(r.outs || []).length ? (r.outs.length > 1 ? 'Вибули: ' : 'Вибув: ') + r.outs.map(o => `<b>${who(o)}</b>${e.spyIds.includes(o) ? ` — <span class="hit">${spy}</span>` : ' — мирний'}`).join('; ') : nobody}</div></div>`).join('')}</div>`;
  },
  history(st, title = 'Архів номерів') {
    const h = st.history || [];
    if (!h.length) return `<details class="archive"><summary><span>${esc(title)} · 0</span><small>порожньо</small></summary><p class="muted center" style="padding:10px">Тут з'являться завершені партії цієї кімнати.</p></details>`;
    const team = games => {
      if (games.every(g => g.rp)) return games.some(g => g.spies.length > 1) ? 'убивці' : 'убивця';
      return games.some(g => g.rp) ? 'шпигуни / убивці' : 'шпигуни';
    };
    const label = team(h);
    // статистика перемог: загалом і за кількістю гравців (за останні ${h.length} партій)
    const spyW = h.filter(g => g.winner === 'spy').length, pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
    const buckets = [[3, 4], [5, 6], [7, 8], [9, 12]].map(([a, b]) => { const g = h.filter(x => x.players >= a && x.players <= b); return { a, b, n: g.length, label: team(g), spy: g.filter(x => x.winner === 'spy').length }; }).filter(x => x.n);
    const stats = `<div class="arch-stats"><div class="as-bar"><span class="as-town" style="flex:${h.length - spyW || .001}">мирні ${pct(h.length - spyW, h.length)}%</span><span class="as-spy" style="flex:${spyW || .001}">${label} ${pct(spyW, h.length)}%</span></div>
      <div class="as-rows">${buckets.map(x => `<span><b>${x.a}–${x.b} гр.</b> мирні ${x.n - x.spy} · ${x.label} ${x.spy}</span>`).join('')}</div></div>`;
    return `<details class="archive"><summary><span>${esc(title)} · ${h.length}</span><small>мирні ${h.length - spyW} : ${spyW} ${label}</small></summary>
      ${stats}<div class="arch-list">${h.map((g, i) => {
        const multiple = g.spies.length > 1;
        const role = g.rp ? (multiple ? 'убивці' : 'убивця') : (multiple ? 'шпигуни' : 'шпигун');
        return `<div class="arch-row ${g.winner === 'spy' ? 'spy' : ''}" style="--i:${i}">
        <span class="arch-n">№ ${g.n}</span>
        <span class="arch-main"><b>${esc(g.loc)}</b><small>${esc(g.theme)} · ${g.players} гравців</small></span>
        <span class="arch-who"><small>${role}</small><b>${g.spies.map(esc).join(', ')}</b></span>
        <span class="arch-res ${g.winner === 'spy' ? 'hit' : ''}">${g.winner === 'spy' ? role + (multiple ? ' втекли' : ' утік') : 'викрито'}${g.guess ? `<small>«${esc(g.guess)}»</small>` : ''}</span>
      </div>`;
      }).join('')}</div></details>`;
  },
  // плакат «Розшукується» (голосування)
  poster(st, p, { tag = 'div', sel = false, attr = '', stamp = '', i = 0 } = {}) {
    return `<${tag} class="wanted ${sel ? 'sel' : ''}" ${attr} style="${rot(i)};--i:${i}">
      <span class="w-top">Розшукується</span>
      <span class="w-photo">${classicPortrait(st, p)}</span>
      <span class="w-name">${esc(dn(p))}</span>
      ${p.char && p.char !== p.name ? `<span class="w-real">він же ${esc(p.name)}</span>` : '<span class="w-real">&nbsp;</span>'}
      ${stamp ? `<span class="stamp w-stamp">${stamp}</span>` : ''}</${tag}>`;
  },
  // фінал: перша шпальта газети
  front(st, meId) {
    const e = st.end, spyWon = e.winner === 'spy', spies = e.spyIds.map(id => R.P(st, id)), multi = spies.length > 1;
    const me = meId && st.me, iWon = me ? (me.isSpy ? spyWon : !spyWon) : null;
    const reason = e.reason === 'survived' ? `${multi ? 'Хтось зі шпигунів' : 'Шпигун'} вцілів ${afterVotes(st.voteNo || 2)}` : REASON[e.reason] || '';
    const [w1, w2] = spyWon ? (multi ? ['Шпигуни', 'втекли!'] : ['Шпигун', 'утік!']) : (multi ? ['Шпигунів', 'викрито!'] : ['Шпигуна', 'викрито!']);
    const by = e.guessBy ? esc(dn(R.P(st, e.guessBy))) : '';
    // усі здогадки партії; пропущений пізніше шанс не стирає попередніх спроб
    const log = e.guesses || [];
    const guessLine = g => `${multi ? `${esc(dn(R.P(st, g.by)))}: ` : ''}«${esc(g.text)}» <i>— мирні: так ${g.yes}, ні ${g.no}</i>`;
    const facts = [
      [multi ? 'Шпигуни' : 'Шпигун', spies.map(x => `<b>${esc(x.char || x.name)}</b>${x.char ? ` <i>(${esc(x.name)})</i>` : ''}`).join(', ')],
      ['Локація', `<b>${esc(e.location)}</b>`],
      ['Тема', esc(st.theme)],
      log.length ? [log.length > 1 ? 'Здогадки' : 'Здогадка', log.map(guessLine).join('<br>')]
        : ['Здогадка', e.guess ? `${by && multi ? `${by}: ` : ''}«${esc(e.guess)}»${e.tally ? ` <i>— мирні: так ${e.tally.yes}, ні ${e.tally.no}</i>` : ''}` : '<i>не називав</i>'],
    ];
    return `<article class="front ${spyWon ? 'spywon' : ''}">
      <div class="front-mast"><span class="fm-strip"><span>Спецвипуск</span><span>Вихід ${esc(st.code)}</span></span>
        <span class="fm-title">Вечірній Шпигун</span><span class="fm-rule">❦ Справу закрито ❦</span></div>
      <div class="np-bar"><span>Спецвипуск</span><span>❦ Вихід ${esc(st.code)} ❦</span><span>Справу закрито</span></div>
      <div class="flashrow"><span class="flash ${iWon === false ? 'lose' : ''}">${iWon == null ? 'Блискавка!' : iWon ? 'Ти переміг!' : 'Цього разу — поразка'}</span><span class="hatch"></span></div>
      <h1 class="front-h"><span>${w1}</span>${ransom(w2, 36)}</h1>
      <p class="deck">${esc(reason)}</p>
      <div class="front-body">
        <div class="figs">${spies.map(x => `<figure class="fig"><div class="photo">${classicPortrait(st, x)}</div>
          <span class="stamp">${spyWon ? 'На волі' : 'Викрито'}</span><figcaption>Фото редакції</figcaption></figure>`).join('')}</div>
        <section class="brief"><h3 class="brief-h"><span>Зведення редакції</span></h3><dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl></section>
      </div></article>`;
  },
};

function confetti() {
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#2a2117', '#eadbb0', '#c49a5e', '#8f2f1f', '#e8d5a4', '#b8935e'];
  box.innerHTML = Array.from({ length: 90 }, () =>
    `<i style="left:${Math.random() * 100}%;width:${8 + Math.random() * 14}px;height:${10 + Math.random() * 18}px;background:${colors[Math.floor(Math.random() * colors.length)]};--sx:${(Math.random() - .5) * 160}px;animation-duration:${2.6 + Math.random() * 2.6}s;animation-delay:${Math.random() * .9}s"></i>`).join('');
  document.body.appendChild(box); setTimeout(() => box.remove(), 6000);
}
function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 2200); }
// ---------- звуки (Web Audio, без файлів): друкарська машинка, папір, печатка, друкарня ----------
// Усе зведено в діапазон 300–5000 Гц — нижче динамік телефона просто не відтворює.
const Sound = (() => {
  let ctx = null, master = null, on = store.get('spy_sound') !== false, nbuf = null, lastKey = 0;
  // iPhone: без цього Web Audio мовчить, коли увімкнено беззвучний режим
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  function make() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      // компресор + загальна гучність: на телефоні тихі звуки інакше губляться
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = .003; comp.release.value = .15;
      master = ctx.createGain(); master.gain.value = 1.12; master.connect(comp); comp.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }
  // Android/iOS дозволяють звук лише після жесту — ловимо перший дотик і «відкриваємо» контекст у ньому
  function unlock() {
    make(); if (!ctx) return;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    try { const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination); src.start(0); } catch (e) {}
  }
  for (const ev of ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown']) addEventListener(ev, unlock, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && ctx && ctx.state !== 'running') ctx.resume().catch(() => {}); });
  function ready() {
    if (!on) return false;
    make(); if (!ctx) return false;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return true;
  }
  // тони: [частота, коли, тривалість, форма, гучність, частота в кінці]
  function play(notes) {
    if (!ready()) return;
    const t = ctx.currentTime + .02;
    for (const [f, at, dur, type = 'sine', vol = .5, f2] of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t + at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + at + dur);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + .008); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      o.connect(g); g.connect(master); o.start(t + at); o.stop(t + at + dur + .05);
    }
    Sound.played = (Sound.played || 0) + 1;
  }
  // шум: [коли, тривалість, гучність, частота фільтра, тип фільтра, добротність]
  function noise(parts) {
    if (!ready()) return;
    if (!nbuf) { nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = nbuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const t = ctx.currentTime + .02;
    for (const [at, dur, vol, f, type = 'bandpass', q = 1] of parts) {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = nbuf; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + Math.min(.01, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
      s.connect(fl); fl.connect(g); g.connect(master); s.start(t + at, Math.random() * .5); s.stop(t + at + dur + .05);
    }
    Sound.played = (Sound.played || 0) + 1;
  }
  const Sound = {
    get on() { return on; },
    // чи реально звучить (для підказки користувачу)
    get running() { return !!ctx && ctx.state === 'running'; },
    toggle() { on = !on; store.set('spy_sound', on); unlock(); if (on) this.test(); return on; },
    test() { this.turn(); setTimeout(() => this.stamp(), 450); },
    // твоя черга: дзвіночок друкарської машинки
    turn() { noise([[0, .08, .5, 2200, 'bandpass', 1]]); play([[2093, .04, .9, 'sine', .6], [4186, .04, .5, 'sine', .18], [2637, .3, .5, 'sine', .25]]); },
    // час вийшов: дзвінок будильника
    timeUp() { const n = []; for (let i = 0; i < 8; i++) n.push([i % 2 ? 1760 : 1480, i * .07, .06, 'square', .18]); n.push([1480, .6, .35, 'square', .18]); play(n); },
    tick() { noise([[0, .025, .6, 3600, 'bandpass', 2]]); play([[1800, 0, .035, 'square', .14]]); },        // останні секунди
    reveal() { this.paper(); play([[784, .12, .4, 'triangle', .35], [1175, .22, .6, 'triangle', .3], [1568, .34, .7, 'sine', .25]]); },      // розкриття
    chat() { noise([[0, .04, .4, 2600, 'bandpass', 2]]); play([[1320, 0, .08, 'sine', .3], [1760, .08, .12, 'sine', .25]]); },
    // шелест сторінки
    paper() { noise([[0, .14, .55, 3800, 'bandpass', .5], [.06, .2, .45, 2400, 'bandpass', .4], [.18, .14, .35, 5000, 'bandpass', .6]]); },
    // удар печатки: глухий «бух» + клац
    stamp() { noise([[0, .12, .9, 420, 'lowpass', .8], [0, .04, .6, 1800, 'bandpass', 1]]); play([[520, 0, .14, 'triangle', .7, 160]]); },
    // клавіша друкарської машинки
    key() { const n = performance.now(); if (n - lastKey < 35) return; lastKey = n; noise([[0, .03, .55, 3000 + Math.random() * 900, 'bandpass', 1.4]]); play([[900, 0, .03, 'square', .12]]); },
    // друкарський верстат: ритмічні удари + шелест, наприкінці печатка
    press() { const p = []; for (let i = 0; i < 5; i++) p.push([i * .16, .09, .8, 480, 'lowpass', .8], [i * .16 + .05, .06, .4, 3200, 'bandpass', .8]); noise(p); this.paper(); setTimeout(() => this.stamp(), 900); },
  };
  // друк у полях — клацання машинки
  addEventListener('input', e => { if (e.target.matches && e.target.matches('input:not([type]), input[type=text], textarea') && e.inputType !== 'deleteContentBackward') Sound.key(); }, true);
  return Sound;
})();

function buzz(ms = 60) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} }
