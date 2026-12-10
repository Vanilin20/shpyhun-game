const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const net = require('node:net');
const path = require('node:path');
const { createInterface } = require('node:readline');
const { test } = require('node:test');
const { setTimeout: wait } = require('node:timers/promises');

async function freePort() {
  const socket = net.createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  const closed = once(socket, 'close');
  socket.close();
  await closed;
  return port;
}

async function firstEvent(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  assert.ok(response.ok);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      assert.ok(!done, 'SSE має надіслати початковий стан');
      buffer += decoder.decode(value, { stream: true });
      const event = buffer.match(/^data: (.+)\n\n/m);
      if (event) return JSON.parse(event[1]);
    }
  } finally {
    await reader.cancel();
  }
}

test('Керування ведучого в Рольовому', { timeout: 120_000 }, async t => {
  const port = await freePort();
  const base = 'http://127.0.0.1:' + port;
  let server;
  const stop = async () => {
    if (!server) return;
    const closed = once(server, 'close');
    server.kill();
    await closed;
    server = null;
  };
  t.after(stop);
  const start = async () => {
    const child = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
      env: { ...process.env, PORT: String(port) },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    server = child;
    child.once('close', () => { if (server === child) server = null; });
    const output = createInterface({ input: child.stdout });
    for await (const line of output) {
      if (line.includes('http://localhost:' + port)) return;
    }
    assert.fail('Сервер не запустився на окремому порту');
  };
  const request = async (url, options) => {
    const response = await fetch(base + url, { signal: AbortSignal.timeout(5000), ...options });
    assert.ok(response.ok);
    return response.json();
  };
  const post = body => request('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  await start();

  const { room, key, id, token } = await post({ action: 'create', name: 'Ведучий' });
  const host = { token };
  const tv = { key };
  const players = [{ id, token }];
  const act = async (action, who = host, fields) => {
    const result = await post({ room, action, ...who, ...fields });
    assert.ok(!result.error, action + ': ' + result.error);
    return result;
  };
  const query = who => String(new URLSearchParams({ room, t: who.token || '', key: who.key || '' }));
  const state = (who = host) => request('/state?' + query(who));
  for (let i = 1; i < 6; i++) players.push(await act('join', {}, { name: 'Гравець ' + i }));
  const seats = new Map(players.map(player => [player.id, { token: player.token }]));
  const done = v => act('rpDone', seats.get(v.order[v.idx]), { idx: v.idx, turnId: v.turnId });
  const back = (v, who = host) => act('qback', who, { turnId: v.turnId });
  const timer = v => [v.paused, v.endsAt, v.pausedLeft];
  const remaining = v => v.endsAt - v.now;

  await act('settings', host, { settings: { mode: 'roleplay' } });
  const joined = await Promise.all(players.map(state));
  assert.ok(joined[0].amHost && !joined[1].amHost && (await state(tv)).amHost);
  await act('start');
  const intro = await state();
  await act('pause');
  assert.deepEqual(timer(await state()), timer(intro), 'поза дозволеними фазами таймер іде далі');
  await act('next');
  for (const player of players) await act('ready', player);
  for (const player of players) {
    const v = await state();
    await act('name', seats.get(v.order[v.idx]), { text: 'Персонаж ' + player.id });
  }
  await act('next');
  const first = await state();
  assert.equal(first.phase, 'rpScene');
  assert.equal(first.stage, 'talk');
  assert.ok(first.turnId);
  const views = await Promise.all(players.map(state));
  const spy = players[views.findIndex(v => v.me.isSpy)];
  const victim = players.find(player => player.id !== spy.id);

  for (const action of ['pause', 'resume', 'plus', 'qback']) {
    for (const who of [players[1], { key: 'wrong' }, {}]) {
      const result = await post({ room, action, ...who, turnId: first.turnId });
      assert.match(result.error || '', /лише ведучий/);
    }
  }
  assert.deepEqual(timer(await state()), timer(first));

  await act('plus', tv);
  const extended = await state();
  assert.ok(Math.abs(extended.endsAt - first.endsAt - 60_000) < 50);
  await Promise.all([act('pause'), act('pause', tv)]);
  const paused = await state();
  assert.ok(paused.paused && paused.endsAt === 0 && paused.pausedLeft > 0);
  await act('plus');
  assert.equal((await state()).pausedLeft, paused.pausedLeft + 60);
  for (let i = 0; i < 10; i++) await act('plus', tv);
  const saved = await state();
  assert.equal(saved.pausedLeft, 600);

  await stop();
  await start();
  assert.ok((await state()).noRoom);
  assert.ok((await act('restore', {}, { snap: saved.snap })).ok);
  const restored = await state();
  assert.deepEqual(timer(restored), timer(saved));
  assert.equal(restored.turnId, saved.turnId);
  assert.deepEqual(restored.order, saved.order);
  const screen = await firstEvent(base + '/events?' + query(tv));
  assert.ok(screen.amHost && !screen.me && !screen.rp.plan && !screen.rp.killers);
  assert.deepEqual(timer(screen), timer(saved));
  assert.equal((await state(spy)).me.location, null);

  await Promise.all([act('resume'), act('resume', tv)]);
  const running = await state();
  assert.ok(!running.paused && remaining(running) > 599_000 && remaining(running) <= 600_000);
  await act('resume', tv);
  assert.equal((await state()).endsAt, running.endsAt, 'повторне продовження не пересуває дедлайн');
  await act('plus', tv);
  assert.ok(remaining(await state()) <= 600_000, 'ліміт діє і з активним таймером');
  await back(first);
  assert.equal((await state()).turnId, first.turnId, 'з першого мовця назад перейти неможливо');

  let v = await state();
  let sceneBackChecked = false;
  for (let step = 0; v.phase === 'rpScene' && step < 40; step++) {
    if (v.stage === 'after') {
      const after = v.rp.scene.after;
      assert.equal(v.turnId, undefined);
      await act('pause', tv);
      await back(first);
      const waiting = await state();
      assert.ok(waiting.stage === 'after' && waiting.paused, 'уточнення має паузу, але без переходу назад');
      await wait(after.wait + 50);
      await act('rpAsked', after.by ? seats.get(after.by) : host, { scene: v.rp.scene.i });
    } else {
      if (v.idx === 1 && !sceneBackChecked) {
        const scene = v.rp.scene.i;
        await act('pause');
        await back(v, tv);
        v = await state();
        assert.ok(v.idx === 0 && v.rp.scene.i === scene && !v.paused);
        assert.ok(remaining(v) > 89_000 && remaining(v) <= 90_000, 'попередній мовець отримує повний час');
        sceneBackChecked = true;
      }
      await done(v);
    }
    v = await state();
  }
  assert.equal(v.phase, 'rpDiscuss');
  await act('plus', tv);
  assert.ok(Math.abs((await state()).endsAt - v.endsAt - 60_000) < 50);
  await act('pause', tv);
  await back(first);
  assert.ok((await state()).paused);
  await act('next', tv);
  v = await state();
  assert.ok(v.phase === 'vote' && !v.paused && v.endsAt > v.now, 'Далі працює на паузі');
  await back(first);
  assert.equal((await state()).phase, 'vote', 'Назад не перетинає голосування');
  for (const player of players) {
    await act('vote', player, { target: player.id === victim.id ? spy.id : victim.id });
  }
  assert.equal((await state()).phase, 'voteResult');
  await act('next', tv);
  await act('skip', spy);

  const extraFirst = await state();
  assert.equal(extraFirst.phase, 'rpExtra');
  await act('pause', tv);
  const extraPaused = await state();
  await act('plus', tv);
  assert.equal((await state()).pausedLeft, extraPaused.pausedLeft + 60);
  await done(extraFirst);
  const extraSecond = await state();
  assert.ok(extraSecond.idx === 1 && !extraSecond.paused, 'мова закінчується вручну навіть на паузі');
  await done(extraSecond);
  const extraThird = await state();
  await act('qback', tv);
  await back(extraSecond, tv);
  assert.equal((await state()).turnId, extraThird.turnId, 'Назад вимагає ідентифікатор поточного ходу');
  await Promise.all([back(extraThird, tv), back(extraThird)]);
  const replay = await state();
  assert.equal(replay.phase, 'rpExtra');
  assert.equal(replay.idx, 1, 'два однакові запити повертають лише на один хід');
  assert.equal(replay.voteNo, extraThird.voteNo);
  assert.deepEqual(replay.order, extraThird.order);
  assert.equal((await state(spy)).me.location, null);
  assert.notEqual(replay.turnId, extraSecond.turnId);
  assert.ok(remaining(replay) > 74_000 && remaining(replay) <= 75_000);
  await done(extraSecond);
  await act('next', tv, { turnId: extraSecond.turnId });
  assert.equal((await state()).turnId, replay.turnId, 'старі дії не завершують повторно відкритий хід');
  await done(replay);
  const beforeLeave = await state();
  assert.equal(beforeLeave.idx, 2);
  const leaving = beforeLeave.order.slice(0, 2).find(id => id !== spy.id);
  await act('leave', seats.get(leaving));
  const afterLeave = await state();
  assert.equal(afterLeave.order[afterLeave.idx], beforeLeave.order[beforeLeave.idx]);
  assert.equal(afterLeave.endsAt, beforeLeave.endsAt);
  assert.notEqual(afterLeave.turnId, beforeLeave.turnId);
  await back(beforeLeave, tv);
  assert.equal((await state()).idx, 1, 'запізніле Назад не працює зі зміненою чергою');
});
