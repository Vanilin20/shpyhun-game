// public/common.js у пам'яті з тестовим оточенням браузера: адреса API, запізнілі відповіді, повернення зданих робіт.
// Без порту й без мережі. Запуск: node tests/common-client.js   (COMMON_FILE=<шлях> — інша версія файла)
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const file = process.env.COMMON_FILE ? path.resolve(process.env.COMMON_FILE) : path.join(__dirname, '..', 'public', 'common.js');
const source = fs.readFileSync(file, 'utf8');
let fails = 0;
const check = (name, ok) => { console.log((ok ? 'ok: ' : 'FAIL: ') + name); if (!ok) fails++; };
const tick = () => new Promise(r => setImmediate(r));

function load(hostname, { fetchImpl } = {}) {
  const ls = new Map(), sources = [], posts = [];
  const el = { classList: { toggle() {} } };
  class ES { constructor(url) { this.url = url; sources.push(this); } addEventListener() {} close() { this.closed = true; } }
  const env = {
    location: { hostname }, navigator: { userAgent: 'test' }, console,
    document: { querySelector: () => null, addEventListener() {}, body: el, createElement: () => ({ setAttribute() {} }) },
    localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) },
    addEventListener() {}, setInterval: () => 0, clearInterval() {}, setTimeout: fn => setImmediate(fn),
    EventSource: ES, performance: { now: () => 0 },
    fetch: fetchImpl || (async (url, opt) => { posts.push(JSON.parse((opt && opt.body) || '{}')); return { json: async () => ({}) }; }),
  };
  const ctx = vm.createContext(env);
  vm.runInContext(source + '\n;globalThis.__t = { API, Live, postApi };', ctx);
  return { t: ctx.__t, ls, sources, posts };
}

(async () => {
  // A13: сторінка з локального сервера (адреса у Wi-Fi з QR) працює з ним самим
  check('A13: localhost → цей самий сервер', load('localhost').t.API === '');
  check('A13: адреса у Wi-Fi → цей самий сервер', load('192.168.1.23').t.API === '' && load('10.0.0.5').t.API === '');
  check('A13: опублікований фронтенд → віддалений бекенд', /^https:/.test(load('shpyhun.vechirniy.workers.dev').t.API));

  // A15: запізніла відповідь і відповідь закритої/чужої кімнати не застосовуються
  {
    const { t, sources } = load('localhost');
    const got = [];
    const live = t.Live({ room: 'ABCD', token: 'x', onState: v => got.push(v.now) });
    const es = sources[0];
    es.onmessage({ data: JSON.stringify({ code: 'ABCD', phase: 'lobby', now: 20 }) });
    es.onmessage({ data: JSON.stringify({ code: 'ABCD', phase: 'lobby', now: 10 }) });
    es.onmessage({ data: JSON.stringify({ code: 'WXYZ', phase: 'lobby', now: 30 }) });
    live.stop();
    es.onmessage({ data: JSON.stringify({ code: 'ABCD', phase: 'lobby', now: 40 }) });
    check('A15: приймається лише новіший стан своєї відкритої кімнати', got.join() === '20');
  }

  // Рішення 5: копія зданого малюнка зберігається й повертається після перезапуску сервера без дій гравця
  {
    const posts = [];
    const env = load('localhost', { fetchImpl: async (url, opt) => {
      const b = JSON.parse(opt.body); posts.push(b);
      return { json: async () => (b.action === 'draw' ? { keep: 'SEALED' } : {}) };
    } });
    const r = await env.t.postApi({ action: 'draw', room: 'ABCD', token: 'x', img: 'data:image/png;base64,AA' });
    check('Рішення 5: копія не потрапляє в результат для екрана', !('keep' in r));
    const live = env.t.Live({ room: 'ABCD', token: 'x', onState() {} });
    const st = { code: 'ABCD', phase: 'drawing', game: 'g1', now: 50, needImg: true };
    env.sources[0].onmessage({ data: JSON.stringify(st) });
    env.sources[0].onmessage({ data: JSON.stringify({ ...st, now: 60 }) });
    await tick();
    const back = posts.filter(b => b.action === 'restoreImg');
    check('Рішення 5: телефон сам повертає свою роботу один раз', back.length === 1 && back[0].keep === 'SEALED' && back[0].token === 'x');
    live.stop();
  }
  console.log(fails ? `Провалено: ${fails}` : 'Усе гаразд');
  process.exit(fails ? 1 : 0);
})();
