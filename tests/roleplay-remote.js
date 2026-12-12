// Рольовий «на відстані — текстом»: перемикач лише в ведучого, розповідь сцени текстом доходить усім,
// в усному режимі поля немає. Екрани телефона й великого екрана рендеримо з public/rp.js у vm.
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = 'http://127.0.0.1:' + (process.env.PORT || 3999);
const views = {}; const TOK = {}; let hostV = null; let KEY = '', ROOM = '';
const post = b => new Promise((ok, no) => {
  const d = JSON.stringify({ key: KEY, room: ROOM, token: TOK[b.id], ...b });
  const r = http.request(BASE + '/api', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } }, res => {
    let s = ''; res.on('data', c => s += c); res.on('end', () => ok(JSON.parse(s)));
  }); r.on('error', no); r.end(d);
});
function sse(q, cb) {
  http.get(BASE + '/events?' + q, res => {
    let buf = '';
    res.on('data', c => { buf += c; let i; while ((i = buf.indexOf('\n\n')) >= 0) { const ev = buf.slice(0, i); buf = buf.slice(i + 2); const m = ev.match(/^data: (.*)$/m); if (m) { const o = JSON.parse(m[1]); if (o.phase || o.noRoom) cb(o); } } });
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const next = async (ph, stg) => { await wait(950); return post({ action: 'next', ph, stg }); };
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok:', m); };

// клієнтські екрани без браузера
const noop = () => {};
const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : stub, apply: () => stub, construct: () => stub });
const ctx = { console, setTimeout, clearTimeout, setInterval: noop, clearInterval: noop, addEventListener: noop, removeEventListener: noop, document: stub,
  localStorage: { getItem: () => null, setItem: noop }, navigator: {}, matchMedia: () => ({ matches: false, addEventListener: noop }), location: { search: '', href: '' },
  Intl, Audio: stub, requestAnimationFrame: noop, performance: { now: () => 0 } };
ctx.window = ctx; vm.createContext(ctx);
for (const f of ['common.js', 'rp.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8') + '\n;globalThis.__RP = typeof RP === "undefined" ? null : RP;', ctx, { filename: f });
const phone = v => ctx.__RP.phone(v, v.me), tv = v => ctx.__RP.tv(v);

(async () => {
  { const r = await post({ action: 'create', seen: [] }); ROOM = r.room; KEY = r.key; }
  sse('room=' + ROOM + '&key=' + KEY, v => hostV = v);
  const ids = [];
  for (const n of ['Іван', 'Оля', 'Петро', 'Марта']) { const r = await post({ action: 'join', name: n }); ids.push(r.id); TOK[r.id] = r.token; sse('room=' + ROOM + '&t=' + r.token, v => views[r.id] = v); }
  await post({ action: 'settings', settings: { mode: 'roleplay' } });
  await wait(200);

  // не-ведучий не перемикає
  const r1 = await post({ action: 'settings', id: ids[0], key: undefined, settings: { remote: true } });
  await wait(150);
  assert(/лише ведучий/.test(r1.error || '') && hostV.settings.remote === false, 'не-ведучий не може перемкнути «Як граємо»');
  const lobbyHtml = ctx.__RP.lobby(views[ids[0]], views[ids[0]].me, '');
  assert(/Як граємо/.test(lobbyHtml) && !/data-remote=/.test(lobbyHtml), 'гравець бачить перемикач, але неактивний');

  // усний режим: поля немає, текст ігнорується
  await post({ action: 'start' }); await wait(200);
  await next('rpIntro'); await wait(150);
  for (const id of ids) await post({ action: 'ready', id });
  await wait(150);
  for (let i = 0; i < 4; i++) { await post({ action: 'name', id: hostV.order[hostV.idx], text: 'Персонаж ' + i }); await wait(60); }
  await wait(100);
  await next('namesReveal'); await wait(200);
  assert(hostV.phase === 'rpScene' && hostV.stage === 'talk', 'усний режим: перша сцена');
  { const cur = hostV.order[hostV.idx];
    assert(!/id="rptxt"/.test(phone(views[cur])) && /Я закінчив/.test(phone(views[cur])), 'в усному режимі поля для розповіді немає');
    await post({ action: 'rpText', id: cur, text: 'Не мало б пройти', turnId: hostV.turnId }); await wait(120);
    assert(hostV.rp.scene.text === '' && hostV.order[hostV.idx] === cur, 'в усному режимі текст розповіді не приймається'); }
  await post({ action: 'lobby' }); await wait(150);

  // ведучий вмикає «на відстані»
  await post({ action: 'settings', settings: { remote: true } }); await wait(150);
  assert(hostV.settings.remote === true && ids.every(id => views[id].settings.remote === true), 'ведучий увімкнув «на відстані — текстом» у рольовому');
  { const h = ctx.__RP.lobby(hostV, hostV.me, '');
    assert(/data-remote="1"/.test(h) && /Discord чи Telegram/.test(h), 'у ведучого перемикач активний, з приміткою про голос'); }

  await post({ action: 'start' }); await wait(200);
  await next('rpIntro'); await wait(150);
  for (const id of ids) await post({ action: 'ready', id });
  await wait(150);
  for (let i = 0; i < 4; i++) { await post({ action: 'name', id: hostV.order[hostV.idx], text: 'Персонаж ' + i }); await wait(60); }
  await wait(100);
  await next('namesReveal'); await wait(200);
  assert(hostV.phase === 'rpScene' && hostV.stage === 'talk', 'на відстані: перша сцена');
  const cur = hostV.order[hostV.idx], other = ids.find(id => id !== cur), endsAt = hostV.endsAt;
  assert(/id="rptxt"/.test(phone(views[cur])) && !/Я закінчив/.test(phone(views[cur])), 'мовець бачить поле для розповіді');
  assert(!/id="rptxt"/.test(phone(views[other])) && /пише розповідь…/.test(phone(views[other])) && /пише розповідь…/.test(tv(hostV)), 'інші й великий екран бачать «пише…»');
  await post({ action: 'rpText', id: other, text: 'Чужа розповідь', turnId: hostV.turnId }); await wait(120);
  assert(hostV.rp.scene.text === '', 'чужий текст не приймається');
  const story = 'Я прийшов зранку.\nНа столі <b>лежав</b> лист. ' + 'Довга розповідь. '.repeat(30);
  await post({ action: 'rpText', id: cur, text: story, turnId: hostV.turnId }); await wait(150);
  assert(ids.every(id => views[id].rp.scene.text === story.trim()) && hostV.rp.scene.text === story.trim(), 'текст розповіді приходить усім, повністю');
  assert(hostV.order[hostV.idx] === cur && hostV.endsAt !== endsAt, 'після тексту — час прочитати, хід ще не перейшов');
  assert(phone(views[other]).includes('На столі &lt;b&gt;лежав&lt;/b&gt;') && tv(hostV).includes('На столі &lt;b&gt;лежав&lt;/b&gt;'), 'текст видно на телефоні й великому екрані (екранований)');
  await post({ action: 'rpText', id: cur, text: 'Друга спроба', turnId: hostV.turnId }); await wait(100);
  assert(hostV.rp.scene.text === story.trim(), 'повторно розповідь не переписується');

  // обговорення: стрічка чату на великому екрані
  let guard = 0;
  while (hostV.phase === 'rpScene' && guard++ < 40) {
    if (hostV.stage === 'talk') await post({ action: 'rpDone', id: hostV.order[hostV.idx], idx: hostV.idx });
    else { await wait(5200); await post({ action: 'rpAsked', id: hostV.rp.scene.after.by || ids[0], scene: hostV.rp.scene.i }); }
    await wait(120);
  }
  assert(hostV.phase === 'rpDiscuss', 'після сцен — обговорення');
  await post({ action: 'chat', id: ids[1], text: 'Підозрюю кухаря' }); await wait(150);
  assert(/r-tv-chat/.test(tv(hostV)) && tv(hostV).includes('Підозрюю кухаря'), 'на великому екрані — стрічка чату');
  await post({ action: 'lobby' });
  process.exit();
})().catch(e => { console.log('FAIL:', e.message); process.exit(1); });
