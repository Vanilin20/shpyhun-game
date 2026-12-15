// Запуск усіх тестів: node tests/run.js  (або npm test). Сервер піднімається сам на порту 3999.
// Тести в alone самі керують сервером або працюють у пам'яті без порту (audit, common-client).
const { spawn, spawnSync } = require('child_process');
const path = require('path'), root = path.join(__dirname, '..');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env = { ...process.env, PORT: '3999' };
const withServer = ['three-spies', 'controls', 'doubletap', 'flow', 'leave', 'rounds', 'two-spies', 'no-repeat', 'settings', 'redirect', 'memory', 'roleplay', 'roleplay-multi', 'roleplay-remote', 'to-screen'], alone = ['restore', 'roleplay-controls', 'audit', 'common-client'];
let bad = 0;
function run(name) {
  const r = spawnSync('node', [path.join(__dirname, name + '.js')], { cwd: root, env, encoding: 'utf8', timeout: 280000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const fails = out.split('\n').filter(l => l.startsWith('FAIL'));
  const ok = r.status === 0 && !fails.length;
  console.log((ok ? '✓ ' : '✗ ') + name + (ok ? '' : '\n' + (fails.join('\n') || out.slice(-400))));
  if (!ok) bad++;
}
(async () => {
  const srv = spawn('node', ['server.js'], { cwd: root, env, stdio: 'ignore' });
  await wait(800);
  withServer.forEach(run);
  srv.kill(); await wait(500);
  alone.forEach(run);
  console.log(bad ? `\nПровалено: ${bad}` : '\nУсі тести пройдені');
  process.exit(bad ? 1 : 0);
})();
