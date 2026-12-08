// Старий домен Render переводить сторінки на новий сайт, а API не чіпає
const http = require('http');
const get = (path, host) => new Promise((ok, no) => {
  http.get({ host: '127.0.0.1', port: process.env.PORT || 3999, path, headers: { Host: host } }, r => { r.resume(); ok(r); }).on('error', no);
});
const check = (cond, msg) => console.log((cond ? 'PASS ' : 'FAIL ') + msg);
(async () => {
  const OLD = 'shpyhun-game.onrender.com', NEW = 'https://shpyhun.vechirniy.workers.dev';
  let r = await get('/', OLD);
  check(r.statusCode === 301 && r.headers.location === NEW + '/', 'головна на старому домені → 301 на новий');
  r = await get('/screen?room=ABCD', OLD);
  check(r.statusCode === 301 && r.headers.location === NEW + '/screen?room=ABCD', 'шлях і параметри зберігаються');
  r = await get('/exists?room=ZZZZ', OLD);
  check(r.statusCode === 200, '/exists на старому домені працює (пінгер і API)');
  r = await get('/state?room=ZZZZ', OLD);
  check(r.statusCode === 200, '/state на старому домені працює');
  r = await get('/', 'localhost:3999');
  check(r.statusCode === 200, 'локально сторінки віддаються як раніше');
})();
