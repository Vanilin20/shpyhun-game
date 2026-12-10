// ===== Рольовий режим: екрани телефона й великого екрана (стиль — mockups/roleplay.html) =====
// Сценарії різні: 4–12 гравців, сцени для одного й для групи, уточнення після сцени не завжди,
// свій текст додаткового раунду. Тому все будується з даних сценарію (st.rp), а не з шаблону.
const RP = (() => {
  const A = '/rp/';
  const TXT = {
    idTown: "Серед вас убивця. Він не пам'ятає, де це сталося. Не видай йому місце.",
    idTownN: k => `Серед вас ${k === 2 ? 'двоє' : 'троє'} вбивць. Вони не пам'ятають, де це сталося. Не видай їм місце.`,
    idKiller: "Ти не пам'ятаєш, де це сталося. Слухай натяки й не видай себе.",
    dosTown: 'Говори про місце так, щоб свої зрозуміли, а вбивця ні.',
    dosTownN: 'Говори про місце так, щоб свої зрозуміли, а вбивці ні.',
    dosKiller: 'Твоє завдання — вгадати місце.',
    listen: 'Слухайте, хто справді знає місце.',
    noteTown: 'Хто говорить так, наче не знає місця?',
    noteKiller: 'Що ти вже зрозумів про місце?',
    vote: 'Шукай того, хто не знав місця.',
  };
  const REASON = {
    caught: 'Убивцю заарештовано, а місце він не назвав.',
    wrong: 'Убивця назвав не те місце.',
    guessed: 'Убивця вгадав місце.',
    survived: 'Убивця вцілів після обох арештів.',
    fewLeft: 'Мирних лишилося надто мало.',
  };
  // коли вбивць кілька (як шпигунів у класиці: з 7 гравців двоє, з 9 — троє)
  const REASON_N = {
    caught: 'Усіх убивць заарештовано, а місце вони не назвали.',
    wrong: 'Убивці так і не згадали місце.',
    guessed: 'Один із убивць згадав місце.',
    survived: 'Хтось із убивць вцілів після трьох арештів.',
    fewLeft: 'Мирних лишилося надто мало.',
  };
  const many = s => (s.spies || 1) > 1;
  const reasonOf = (s, r) => ((many(s) ? REASON_N : REASON)[r] || '');
  // спільники вбивці: ролі (й імена, коли вже назвались)
  const partnersOf = m => ((m.rp && m.rp.partners) || []).map(x => x.role + (x.name ? ` (${x.name})` : '')).join(', ');

  // ---------- дрібні будівельні блоки ----------
  const SAME = { 'А': 'A', 'В': 'B', 'Е': 'E', 'К': 'K', 'М': 'M', 'Н': 'H', 'О': 'O', 'Р': 'P', 'С': 'C', 'Т': 'T', 'Х': 'X', 'І': 'I' };
  const STY = [{ bg: `url(${A}red-paper.webp) center/400%`, c: '#fff4ea' }, { bg: `url(${A}black-paper.webp) center/400%`, c: '#f3efe8' },
    { bg: 'linear-gradient(#f2ede4,#ddd6ca)', c: '#141414' }, { bg: 'linear-gradient(#f2ede4,#ddd6ca)', c: '#c4211b' }];
  const hash = t => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  function rnd(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function ransom(text, h = 34, style = '') {
    const r = rnd(hash(text)); let last = -1;
    const words = String(text).toUpperCase().split(' ').map(w => `<span class="w">${[...w].map(ch => {
      const rot = `transform:rotate(${(r() * 10 - 5).toFixed(1)}deg) translateY(${(r() * 4 - 2).toFixed(1)}px)`;
      if (SAME[ch]) return `<img src="${A}tile-${SAME[ch]}.webp" alt="" style="${rot}">`;
      let i; do { i = Math.floor(r() * STY.length); } while (i === last); last = i;
      return `<span class="t" style="background:${STY[i].bg};color:${STY[i].c};${rot}">${esc(ch)}</span>`;
    }).join('')}</span>`);
    return `<div class="r-ransom" role="heading" aria-label="${esc(text)}" style="--h:${h}px;${style}">${words.join('<span class="sp"></span>')}</div>`;
  }
  // буквиця-вирізка + текст; ▓▓▓▓ → пляма крові; порожній рядок → новий абзац
  function rich(t) { return esc(t).replace(/▓{2,}/g, '<span class="r-blot" aria-label="пляма"></span>').replace(/\n{2,}/g, '<br><br>').replace(/\n/g, '<br>'); }
  function dropcap(t) {
    const v = String(t || '').trim(); if (!v) return '';
    const ch = [...v][0], L = SAME[ch.toUpperCase()];
    const ini = L ? `<span class="r-ini"><img src="${A}tile-${L}.webp" alt="${esc(ch)}"></span>` : `<span class="r-ini t">${esc(ch)}</span>`;
    return ini + rich(v.slice(ch.length));
  }
  const dymo = (t, cls = '', st = '') => `<span class="r-dymo ${cls}" style="${st}">${esc(t)}</span>`;
  const paper = (kind, inner, { r = 0, label = '', st = '' } = {}) => `<div class="r-paper ${kind}" style="--r:${r}deg;${st}">${label ? dymo(label, 'blk', 'top:-10px;left:18px') : ''}${inner}</div>`;
  const btn = (label, attrs = '') => `<div class="r-btnw"><button class="r-btn" ${attrs}><span>${esc(label)}</span></button></div>`;
  const quote = t => { const s = String(t || '').trim(); return /^[«"]/.test(s) ? s : `«${s}»`; };

  // гравці: силует за місцем у списку й номером партії, підпис — ім'я персонажа
  // у фазі імен сервер ще не розсилає персонажів — беремо їх зі списку тих, хто вже назвався
  const Pl = (st, id) => { const p = st.players.find(x => x.id === id) || { id, name: '?', char: '' }; return st.named && st.named[id] && !p.char ? { ...p, char: st.named[id] } : p; };
  const silOf = (st, id) => { const i = st.players.findIndex(p => p.id === id), p = st.players[i]; return p && p.sil ? p.sil : ((Math.max(0, i) + hash(st.game || '')) % 6) + 1; };
  const roleOf = (st, id) => (st.rp && st.rp.roleOf[id]) || '';
  function pola(st, id, { w = 120, h = 96, r = 0, pin = true, meId = '', extra = '', off = false } = {}) {
    const p = Pl(st, id), you = meId && id === meId;
    const nm = (p.char || p.name) + (you ? ' (ти)' : '');
    return `<div class="r-pola ${off ? 'off' : ''}" style="--r:${r}deg;width:${w ? w + 'px' : 'auto'};${h ? `--h:${h}px` : ''}"><div class="ph s${silOf(st, id)}" data-n="${esc(p.char ? p.name : '№ ' + (st.players.findIndex(x => x.id === id) + 1))}"></div><div class="nm">${esc(nm)}</div></div>${pin ? `<img class="r-pin" src="${A}pin.webp" alt="" style="left:${w ? Math.round(w / 2 - 14) + 'px' : 'calc(50% - 14px)'};top:-14px">` : ''}${extra}`;
  }
  const tilt = i => [-4, 5, 3, -3, -5, 4, 2, -2][i % 8];
  const clock = () => '<span class="r-clock" data-clock></span>';

  // ---------- телефон ----------
  let step = { game: '', dossier: false };          // посвідчення → досьє (крок лише на телефоні)
  let afterAt = { k: '', t: 0 };
  function lockAfter(s) {
    const scene = s.rp.scene;
    const k = `${s.game}:${scene.i}`;
    const t = Date.now() + scene.after.wait;
    afterAt = { k, t: afterAt.k === k ? Math.min(afterAt.t, t) : t };
  }
  async function runAction(button, send, action, extra) {
    if (button.disabled) return;
    button.dataset.pending = '';
    try {
      await runButtonAction(button, send, action, extra);
    } finally {
      delete button.dataset.pending;
      if (button.dataset.lobbyEligible === 'false') button.disabled = true;
      tickClock();
    }
  }
  const isSpeaking = s => s.phase === 'rpExtra' || (s.phase === 'rpScene' && s.stage === 'talk');
  function runTurnAction(button, send, s, action) {
    const extra = {};
    if (isSpeaking(s)) {
      if (!s.turnId) return;
      extra.turnId = s.turnId;
    }
    if (action === 'next') Object.assign(extra, { ph: s.phase, stg: s.stage || '' });
    if (action === 'rpDone') extra.idx = s.idx;
    return runAction(button, send, action, extra);
  }
  function bindTvActions(root, s, send) {
    root.querySelectorAll('[data-host]').forEach(button => {
      button.onclick = () => runTurnAction(button, send, s, button.dataset.host);
    });
  }
  const chatButton = () => '<button type="button" class="r-chat-tab" data-rp-chat aria-label="Чат кімнати"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg><span id="rpChatBadge" class="r-badge" hidden></span></button>';
  const soundLinks = () => `<div class="r-llinks"><button class="r-ticket" id="soundBtn">Звук: ${Sound.on ? 'увімкнено' : 'вимкнено'}</button>${Sound.on ? '<button class="r-ticket" id="soundTest">Перевірити звук</button>' : ''}</div>`;
  function bindSound(root, onToggle) {
    const button = root.querySelector('#soundBtn'), test = root.querySelector('#soundTest');
    if (button) button.onclick = () => { Sound.toggle(); onToggle(); };
    if (test) test.onclick = () => {
      Sound.test();
      setTimeout(() => toast(Sound.running ? 'Має бути чути. Перевір гучність і беззвучний режим' : 'Браузер заблокував звук — торкнись екрана ще раз'), 150);
    };
  }
  const leaveLink = () => '<button class="r-ticket r-ticket-exit" id="leaveBtn">Вийти з кімнати</button>';
  const notice = s => s.notice ? `<div class="r-notice" role="status">${esc(s.notice)}</div>` : '';
  const dossierCover = content => `<div class="r-private"><button type="button" class="r-cover"><strong>Цілком таємно</strong><span>Натисни й тримай</span></button><div class="r-secret">${content}</div></div>`;
  function bindCovers(root, hold) {
    root.querySelectorAll('.r-private').forEach(card => {
      const button = card.querySelector('.r-cover');
      hold(card);
      button.onkeydown = e => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (!card.classList.contains('open')) Sound.paper();
        card.classList.add('open');
      };
      button.onkeyup = e => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        card.classList.remove('open');
      };
      button.onblur = () => card.classList.remove('open');
    });
  }
  const closeCovers = () => document.querySelectorAll('.r-private.open').forEach(card => card.classList.remove('open'));
  addEventListener('blur', closeCovers);
  document.addEventListener('visibilitychange', () => { if (document.hidden) closeCovers(); });                    // коли кнопка «Питання поставлено» оживе

  const pausedLabel = paused => paused ? '<span class="r-paused-label">Пауза</span>' : '';
  function hud(left, right = '', { rec = false, tools = true, paused = false } = {}) {
    return `<div class="r-hud"><span class="r-hud-title">${rec ? '<span class="r-rec"></span>' : ''}<b>${left}</b></span><span class="r-tools">${clock()}${tools ? '<button class="r-tool" data-rp="dossier">Досьє</button>' : ''}</span><span class="r-hud-detail">${right}${pausedLabel(paused)}</span>${chatButton()}</div>`;
  }
  function timerControls(s, attr, dock = false) {
    if (!s.amHost) return '';
    const unavailable = isSpeaking(s) && !s.turnId ? ' disabled' : '';
    const button = (action, label) => `<button type="button" class="r-ticket r-timer-button" ${attr}="${action}"${unavailable}>${label}</button>`;
    const toggle = s.paused ? button('resume', 'Продовжити') : button('pause', 'Пауза');
    return `<div class="r-timer-controls${dock ? ' r-timer-dock' : ''}" role="group" aria-label="Керування ходом">
      ${toggle}${button('plus', '+1 хв')}${isSpeaking(s) && s.idx > 0 ? button('qback', 'Назад') : ''}
    </div>`;
  }
  const foot = (inner, nonote) => `<div class="r-foot ${nonote ? 'nonote' : ''}">${inner}${soundLinks()}</div>`;
  const hostSkip = (s, label = 'Далі без них →', wait = false) => s.amHost ? `<button class="r-link" data-rp="next" ${wait ? 'data-wait disabled' : ''}><span>${label}</span></button>` : '';
  const out = m => m.alive ? '' : `<div class="r-center">${dymo('тебе заарештовано — слухай далі', 'blk', '--r:1deg')}</div>`;
  const doneOf = (s, ids) => { const d = new Set(s.done || []); return `${ids.filter(id => d.has(id)).length} / ${ids.length}`; };

  function idCard(s, m) {
    const killer = m.isSpy;
    return `<div class="r-card notes" style="width:calc(100% + 4px);margin-left:-2px"><div class="r-lbl">Посвідчення</div><div class="r-in">
      <div style="display:flex;gap:12px;align-items:flex-start">
        <div class="r-pola" style="--r:-4deg;width:80px;padding:5px 5px 18px;flex:none"><div class="ph blank" style="--h:84px"><img src="${A}fingerprint.webp" alt="" style="width:52px;position:absolute;left:10px;top:6px;opacity:.85"></div><div class="nm" style="font-size:14px;bottom:0">твій відбиток</div></div>
        <dl class="r-dl" style="margin:0;flex:1;min-width:0"><dt>Тема</dt><dd>${esc(s.theme)}</dd><dt>Локація</dt><dd>${killer ? '<span class="r-blot" aria-label="не пам\'ятаєш"></span>' : esc(m.location)}</dd><dt>Роль</dt><dd>${esc(m.rp.role)}</dd></dl>
      </div>
      ${killer && partnersOf(m) ? `<div class="r-remind" style="margin-right:64px">Твої спільники: <b>${esc(partnersOf(m))}</b>. Вони теж не пам'ятають місця.</div>` : ''}
      <div class="r-remind" style="margin-right:64px">${killer ? TXT.idKiller : many(s) ? TXT.idTownN(s.spies) : TXT.idTown}</div></div></div>`;
  }
  function dossierCard(m, s) {
    const pt = m.isSpy && partnersOf(m);
    return `<div class="r-card evidence" style="width:calc(100% + 4px);margin-left:-2px;--s:.52"><div class="r-lbl">${m.isSpy ? 'Легенда' : 'Досьє'}</div>
      <div class="r-in r-prose">${rich(m.rp.text)}${pt ? `<div class="r-remind">Спільники: <b>${esc(pt)}</b></div>` : ''}<div class="r-remind" style="margin-right:74px">${m.isSpy ? TXT.dosKiller : s && many(s) ? TXT.dosTownN : TXT.dosTown}</div></div></div>`;
  }

  function phone(s, m) {
    const rp = s.rp, cur = s.order ? s.order[s.idx] : null, n = s.players.length;
    const caseL = `Справа «${esc(rp.title)}»`;
    switch (s.phase) {
      case 'rpIntro':
        return `${hud(caseL, `${n} гравців`, { tools: false })}${ransom('Зачин', 34, 'margin-top:8px')}
          ${paper('tack', `<div class="r-typed" style="font-size:17px">${dropcap(rp.intro)}</div>`, { r: -1.2, label: 'для всіх', st: 'margin-top:14px' })}
          <div class="r-grow"><img class="r-abs" src="${A}chalk.webp" alt="" style="right:-10px;top:0;width:200px;opacity:.22;transform:rotate(-12deg)"></div>
          ${foot(`<div class="r-hint" style="margin:0 0 14px">Прочитайте вголос, щоб чули всі.</div>${s.amHost ? btn('Роздати посвідчення', 'data-rp="next"') : '<div class="r-mono">Ведучий роздасть посвідчення.</div>'}${leaveLink()}`, true)}`;
      case 'roles': {
        if (step.game !== s.game) step = { game: s.game, dossier: false };
        if (m.mine) return `${hud(caseL, '')}${dossierCover(idCard(s, m))}<div class="r-grow"></div>
          ${foot(`<div class="r-mono">Прочитали: ${doneOf(s, s.players.map(p => p.id))}. Чекаємо інших…</div>${hostSkip(s)}${leaveLink()}`)}`;
        if (!step.dossier) return `${hud(caseL, `${n} гравців`, { tools: false })}${dossierCover(idCard(s, m))}
          <div class="r-grow"><img class="r-abs" src="${A}boots-chalk.webp" alt="" style="left:10px;top:6px;width:70px;opacity:.18;transform:rotate(-20deg)"><img class="r-abs" src="${A}stamp.webp" alt="" style="right:6px;top:-16px;width:78px;transform:rotate(14deg)"></div>
          ${foot(`<div class="r-mono">Тримай телефон так, щоб ніхто не бачив.</div>${btn("Запам'ятав", 'data-rp="dossier-step"')}${leaveLink()}`)}`;
        return `${hud('Досьє', '', { tools: false })}${dossierCover(dossierCard(m, s))}<div class="r-grow"></div>
          ${foot(btn('Готовий', 'data-rp="ready"') + leaveLink())}`;
      }
      case 'names': {
        const head = hud(`Імена · ${Math.min(s.idx + 1, s.order.length)} / ${s.order.length}`, '');
        if (cur === m.id) return `${head}${ransom('Хто ти?', 34, 'margin-top:8px')}
          ${paper('tack', `<div class="r-narr">Ти — <b>${esc(m.rp.role)}</b>. Як звати твого персонажа?</div>`, { r: -1, st: 'margin-top:10px' })}
          <input class="r-input" id="txt" maxlength="40" placeholder="${esc(egName('name'))}" autocomplete="off">
          ${btn('Готово', 'id="send"')}${nameQueue(s, m)}${foot('')}`;
        return `${head}${ransom('Імена', 30, 'margin-top:8px')}${nameQueue(s, m)}${foot(hostSkip(s, 'Наступний хід →'))}`;
      }
      case 'namesReveal':
        return `${hud(caseL, '')}${ransom('Хто тут зібрався', 28, 'margin-top:6px')}${wall(s, m, { roles: true })}${foot(s.amHost ? btn('До першої сцени', 'data-rp="next"') : '')}`;
      case 'rpScene': {
        const sc = rp.scene, after = s.stage === 'after' && sc.after, mine = cur === m.id && !after;
        const nextR = !after && sc.group ? s.order.slice(s.idx + 1).map(id => roleOf(s, id)).filter(Boolean) : [];
        const speaker = after ? null : `<div class="r-sp"><div class="r-pw">${pola(s, cur, { w: mine ? 96 : 130, h: mine ? 66 : 108, r: mine ? 4 : -5, meId: m.id })}</div>
            <div style="min-width:0">${dymo(mine ? 'твій хід' : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, cur))}</div>${nextR.length ? `<div class="r-next">далі: ${nextR.map(esc).join(', ')}</div>` : ''}</div></div>`;
        const host = paper('tack', `<div class="r-narr">${esc(quote(sc.host))}</div>`, { r: after ? -1 : 1, label: 'ведучий', st: `margin-top:${after ? 14 : 4}px` });
        let tail = '';
        if (after) {
          lockAfter(s);
          const me = !sc.after.by || sc.after.by === m.id;
          tail = `<div style="position:relative;margin:2px 6px 0">${paper('crumple', `<div class="r-narr" style="color:#5b120e">${esc(quote(sc.after.text))}</div>`, { r: 2, st: 'width:88%;margin-left:auto' }).replace('<div class="r-narr"', `${dymo('уточнення', '', 'top:-6px;left:14px;--r:-3deg')}<div class="r-narr"`)}</div>
            <div class="r-grow"></div>${foot(me ? `<div class="r-mono">Спершу постав питання.</div>${btn('Питання поставлено', 'data-rp="asked" data-wait disabled')}`
              : `<div class="r-hint">${sc.after.by ? `${esc(roleOf(s, sc.after.by))} ставить питання.` : 'Уточнення.'} Слухайте відповідь.</div>${hostSkip(s, 'Далі →', true)}`)}`;
        } else tail = `<div class="r-grow"><img class="r-abs" src="${A}chalk.webp" alt="" style="right:-70px;top:0;width:220px;opacity:.3;transform:rotate(30deg)"></div>
            ${foot(mine ? `<div class="r-mono">Розкажи, а тоді натисни.</div>${btn('Я закінчив', 'data-rp="done"')}` : `<div class="r-hint" style="margin-right:150px">${TXT.listen}</div>${hostSkip(s, 'Далі →')}`)}`;
        return `${hud(`Сцена ${sc.i + 1}/${rp.nScenes}`, esc(sc.title), { rec: true, paused: s.paused })}${timerControls(s, 'data-rp')}${out(m)}${speaker || ''}${host}${tail}`;
      }
      case 'rpExtra': {
        const mine = cur === m.id;
        return `${hud('Додатковий раунд', `${s.idx + 1} / ${s.order.length}`, { rec: true, paused: s.paused })}${timerControls(s, 'data-rp')}${notice(s)}
          <div class="r-sp"><div class="r-pw">${pola(s, cur, { w: mine ? 96 : 130, h: mine ? 66 : 108, r: -4, meId: m.id })}</div><div style="min-width:0">${dymo(mine ? 'твій хід' : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, cur))}</div></div></div>
          ${paper('tack', `<div class="r-narr">${esc(quote(rp.extra.host))}</div>`, { r: 1, label: 'ведучий', st: 'margin-top:4px' })}
          <div class="r-grow"></div>${out(m)}
          ${foot(mine ? btn('Я закінчив', 'data-rp="done"') : `<div class="r-hint" style="margin-right:150px">${TXT.listen}</div>${hostSkip(s, 'Далі →')}`)}`;
      }
      case 'rpDiscuss':
        return `${hud('Перед арештом', 'усі разом', { rec: true, paused: s.paused })}${timerControls(s, 'data-rp')}${ransom('Обговорення', 30, 'margin-top:6px')}
          <div class="r-center" style="margin-top:6px"><div class="r-clockbig"><span data-clock></span></div></div>
          ${paper('kraft', `<div class="r-narr">«Коротко, всі разом: кого ви підозрюєте і чому? Потім — арешт.»</div>`, { r: -1.2, label: 'ведучий', st: 'margin-top:6px' })}
          <div class="r-grow"><img class="r-abs" src="${A}magnifier-hand.webp" alt="" style="right:-30px;top:-14px;width:120px;transform:rotate(-14deg);filter:drop-shadow(6px 10px 10px #000a)"></div>
          ${foot(`<div class="r-hint" style="margin:0 120px 12px 0">${TXT.vote}</div>${s.amHost ? btn('До голосування', 'data-rp="next"') : ''}`)}`;
      case 'vote': {
        const head = hud('Арешт', `голосів: ${doneOf(s, s.players.filter(p => p.alive).map(p => p.id))}`);
        if (!m.alive) return `${head}${notice(s)}${out(m)}${ransom('Арешт', 34, 'margin-top:8px')}<div class="r-hint r-center">Інші голосують…</div>${foot(hostSkip(s))}`;
        const cands = s.players.filter(p => p.alive && p.id !== m.id && (!s.cands || s.cands.includes(p.id)));
        return `${head}${notice(s)}${ransom('Кого арештувати?', 27, 'margin-top:4px')}
          <div class="r-hint r-center" style="margin-top:-4px">${TXT.vote}${s.need > 1 ? ' Цього разу арештують двох, за кого найбільше голосів.' : ''}</div>
          <div class="r-wall" style="--c:${cands.length > 4 ? 3 : 2}">${cands.map((p, i) => `<button class="r-pw" data-vote="${p.id}" aria-pressed="${m.vote === p.id}">${pola(s, p.id, { w: 0, h: 0, r: tilt(i) })}${m.vote === p.id ? `<img class="r-cross" src="${A}crosshair.webp" alt="твій голос">` : ''}<span class="r-dymo blk r-role">${esc(roleOf(s, p.id))}</span></button>`).join('')}</div>
          ${foot(`<div class="r-mono">${m.vote ? `Твій голос: ${esc(Pl(s, m.vote).char || Pl(s, m.vote).name)}. Можна змінити.` : 'Торкнись фото того, кого арештувати.'}</div>${hostSkip(s)}`)}`;
      }
      case 'voteResult': {
        const r = s.res || {}, outs = r.outs || [];
        const counts = Object.entries(r.counts || {}).filter(([, c]) => c).sort((a, b) => b[1] - a[1]);
        return `${hud('Арешт', '')}${ransom(outs.length ? 'Арештовано' : 'Нікого', 32, 'margin-top:6px')}
          <div style="display:flex;justify-content:center;gap:16px;margin-top:10px">${outs.map((id, i) => `<div class="r-pw">${pola(s, id, { w: 150, h: 120, r: tilt(i), meId: m.id })}<img class="r-abs" src="${A}stamp.webp" alt="" style="right:-40px;top:-22px;width:84px;transform:rotate(12deg)"></div>`).join('')}</div>
          <div class="r-center" style="margin-top:12px">${outs.map(id => dymo(roleOf(s, id), 'blk')).join(' ')}</div>
          ${paper('crumple', `<div class="r-narr" style="font-size:16px">${counts.length ? counts.map(([id, c]) => `${esc(Pl(s, id).char || Pl(s, id).name)} — ${c}`).join('<br>') : 'Голосів не було.'}</div>`, { r: -1.5, label: 'голоси', st: 'margin-top:14px;width:70%' })}
          <div class="r-grow"></div>${foot(`<div class="r-hint" style="margin-bottom:14px">Хто це насправді — стане відомо далі.</div>${s.amHost ? btn('Далі', 'data-rp="next"') : ''}`)}`;
      }
      case 'guess':
        if (m.canGuess) return `${hud('Шанс убивці', '')}${ransom('Твій шанс', 34, 'margin-top:8px')}
          ${paper('tack', `<div class="r-narr">Назви місце, де це сталося. Вгадаєш — перемога${many(s) ? ' для всіх убивць' : ''}. Помилишся — ${m.partnerIn ? 'вибуваєш ти, а напарник грає далі' : 'програш'}.${m.alive ? ' Можна не ризикувати й грати далі.' : ''}</div>`, { r: -1, st: 'margin-top:10px' })}
          <input class="r-input" id="txt" maxlength="60" placeholder="Місце…" autocomplete="off">
          ${btn('Ризикнути', 'id="send"')}<button class="r-link" data-rp="skip">Не ризикувати</button>${foot('')}`;
        if (m.isSpy) return `${hud('Шанс убивці', '')}<div class="r-grow"></div><div class="r-hint r-center">${m.guessed ? `Твоя здогадка: «${esc(m.guessed)}».` : 'Чекаємо…'}</div>${foot('')}`;
        return `${hud('Шанс убивці', '')}${out(m)}${ransom('Тиша', 40, 'margin-top:40px')}<div class="r-hint r-center" style="margin-top:12px">${many(s) ? 'Убивці вирішують' : 'Убивця вирішує'}, чи називати місце…</div><div class="r-grow"></div>${foot(hostSkip(s))}`;
      case 'verdict':
        if (m.isSpy) return `${hud('Здогадка', '')}<div class="r-grow"></div><div class="r-hint r-center">${s.guessBy === m.id ? 'Ти сказав' : 'Напарник сказав'} «${esc(s.guess)}». Мирні вирішують…</div>${foot('')}`;
        if (m.verdict !== null) return `${hud('Здогадка', '')}<div class="r-grow"></div><div class="r-hint r-center">Твоє рішення: ${m.verdict ? 'зарахувати' : 'не зараховувати'}. Чекаємо інших…</div>${foot('')}`;
        return `${hud('Здогадка', '')}${ransom('Убивця каже', 30, 'margin-top:8px')}
          ${paper('tack', `<div class="r-narr" style="font-size:24px;text-align:center">«${esc(s.guess)}»</div><div class="r-remind">Правильне місце: ${esc(m.location)}</div>`, { r: -1, st: 'margin-top:12px' })}
          <div class="r-hint r-center" style="margin-top:6px">Чесно: це те саме місце?</div><div class="r-grow"></div>
          ${foot(`<div class="r-btns2">${btn('Так', 'data-verdict="1"')}${btn('Ні', 'data-verdict="0"')}</div>`)}`;
      case 'end': {
        const e = s.end, spyWon = e.winner === 'spy', iWon = m.isSpy ? spyWon : !spyWon, ks = e.spyIds, mk = ks.length > 1;
        const guess = endGuess(s, e);
        return `${hud(esc(e.location), 'справу закрито', { tools: false })}${ransom('Справу закрито', 28, 'margin-top:2px')}
          <div class="r-center">${dymo(endTag(spyWon, mk), spyWon ? 'blk' : '', '--r:-1deg')} ${dymo(iWon ? 'ти переміг' : 'поразка', iWon ? '' : 'blk', '--r:2deg')}</div>
          ${paper('tall', `<div class="r-typed">${dropcap(rp.plan)}</div><div class="r-remind" style="margin-top:8px">${guess}${['wrong', 'guessed'].includes(e.reason) ? '' : ' ' + esc(reasonOf(s, e.reason))}</div>`, { r: -1, label: 'як було задумано', st: 'margin-top:8px' })}
          ${mk ? `<div style="position:relative;margin-top:4px">${dymo('убивці', '', '--r:-3deg')}<div class="r-wall" style="--c:${ks.length};margin-top:6px">${ks.map((id, i) => `<div class="r-pw">${pola(s, id, { w: 0, h: 64, r: tilt(i), pin: false, meId: m.id })}<span class="r-dymo blk r-role">${esc(roleOf(s, id))}</span></div>`).join('')}</div>
            <img class="r-abs r-sticker" src="${A}det-squint.webp" alt="" style="right:-14px;top:-40px;width:96px;transform:rotate(7deg);z-index:13"></div>`
          : `<div style="position:relative;min-height:150px;margin-top:4px"><div class="r-pw" style="display:inline-block">${pola(s, ks[0], { w: 118, h: 74, r: -6, pin: false, meId: m.id, extra: `<img src="${A}handprint.webp" alt="" style="position:absolute;left:70px;top:4px;width:50px;transform:rotate(20deg);opacity:.9;z-index:6">` })}</div>
            <div style="margin-top:10px;max-width:calc(100% - 140px)">${dymo('убивця', '', '--r:-3deg')}<div class="r-who" style="font-size:22px">${esc(roleOf(s, ks[0]))}</div></div>
            <img class="r-abs r-sticker" src="${A}det-squint.webp" alt="" style="right:-10px;top:-6px;width:140px;transform:rotate(7deg);z-index:13"></div>`}
          <div class="r-grow"></div>
          ${records(s)}
          ${foot((s.amHost ? `${btn('Нова справа', 'data-rp="start"')}<button class="r-ticket" data-rp="lobby">У лобі</button>` : `<div class="r-mono">Нову справу почне ${esc(Pl(s, s.hostId).name)}.</div>`) + leaveLink())}`;
      }
    }
    return `${hud(caseL, '')}<div class="r-hint">Чекаємо…</div>`;
  }
  // імена по колу: хто вже назвався
  function nameQueue(s, m) {
    const named = s.named || {};
    return `<ol class="r-name-queue" aria-label="Черга імен">${s.order.map((id, i) => {
      const p = Pl(s, id), active = i === s.idx, name = named[id];
      const role = (!m || name) ? roleOf(s, id) : '';
      return `<li class="r-name-row${name ? ' named' : ''}" ${active ? 'aria-current="step"' : ''}>
        <span class="r-name-number" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
        <div class="r-name-entry">
          <div class="r-name-meta"><b class="r-name-player">${esc(p.name)}</b>${id === m?.id ? '<span class="r-name-self">Ти</span>' : ''}${role ? `<span class="r-name-role">${esc(role)}</span>` : ''}</div>
          <span class="r-name-status">${name ? esc(name) : active ? 'Вигадує…' : 'У черзі'}</span>
        </div>
      </li>`;
    }).join('')}</ol>`;
  }
  function wall(s, m, { roles = false, cols } = {}) {
    const ps = s.players.filter(p => !p.left);
    return `<div class="r-wall" style="--c:${cols || (ps.length > 6 ? 3 : 2)}">${ps.map((p, i) => `<div class="r-pw">${pola(s, p.id, { w: 0, h: 84, r: tilt(i), meId: m && m.id, off: !p.alive })}${roles ? `<span class="r-dymo blk r-role">${esc(roleOf(s, p.id))}</span>` : ''}</div>`).join('')}</div>`;
  }

  // ---------- великий екран ----------
  const tvPage = (header, body, actions = '') => `<div class="r-tv-page">${header}<div class="r-tv-scroll" tabindex="0">${body}</div>${actions ? `<div class="r-tv-footer">${actions}</div>` : ''}</div>`;
  function tv(s) {
    const rp = s.rp, cur = s.order ? s.order[s.idx] : null, n = s.players.length;
    const H = (l, r, rec) => `<div class="r-hud"><span>${rec ? '<span class="r-rec"></span>' : ''}<b>Справа «${esc(rp.title)}»</b> · тема: ${esc(s.theme)}</span><span class="r-tools"><span>${r || l}</span>${pausedLabel(s.paused)}${clock()}</span></div>`;
    const act = (label, a = 'next') => s.amHost ? `<div class="r-actions">${btn(label, `data-host="${a}"`)}</div>` : '';
    const skip = (label = 'Далі без них →', wait = false) => s.amHost ? `<div class="r-actions"><button class="r-link" data-host="next" ${wait ? 'data-wait disabled' : ''}><span>${label}</span></button></div>` : '';
    const introSide = `<div style="position:absolute;right:20px;top:86px;width:330px">${paper('grid', `<div class="r-typed" style="font-size:15px">${dropcap(cut(rp.intro, 230))}</div>`, { r: 4 }).replace('<div class="r-typed"', `${dymo('зачин', 'blk', 'top:-10px;right:14px')}<div class="r-typed"`)}</div>`;
    const ids = s.players.filter(p => !p.left).map(p => p.id), done = new Set(s.done || []);
    const tvWall = (opt = {}) => { const list = opt.only || ids; return `<div class="r-wall" style="--c:${Math.min(6, Math.max(4, Math.ceil(list.length / 2)))};${opt.st || ''}">${list.map((id, i) => `<div class="r-pw ${opt.mark ? (done.has(id) ? 'r-done' : 'r-wait') : ''}">${pola(s, id, { w: 0, h: ids.length > 8 ? 110 : 140, r: tilt(i), off: !Pl(s, id).alive })}${opt.roles ? `<span class="r-dymo blk r-role">${esc(roleOf(s, id))}</span>` : ''}${opt.mark && done.has(id) ? `<img class="r-ok" src="${A}stamp.webp" alt="готово">` : ''}${opt.cross && opt.cross.includes(id) ? `<img class="r-cross" src="${A}crosshair.webp" alt="">` : ''}</div>`).join('')}</div>`; };
    switch (s.phase) {
      case 'rpIntro':
        return `${H('Зачин')}${ransom('Зачин', 64, 'position:absolute;left:0;right:0;top:70px')}
          ${paper('tack', `<div class="r-typed" style="font-size:25px">${dropcap(rp.intro)}</div>`, { r: -1, label: 'для всіх', st: 'position:absolute;left:190px;top:170px;width:900px' })}
          <img class="r-abs" src="${A}chalk.webp" alt="" style="right:40px;bottom:20px;width:260px;opacity:.22;transform:rotate(-12deg)">
          <div class="r-abs r-hint" style="left:200px;bottom:60px">Прочитайте вголос, щоб чули всі.</div>${act('Роздати посвідчення')}`;
      case 'roles':
        return `${H('Посвідчення', `прочитали ${[...done].length} / ${n}`)}${ransom('Посвідчення', 60, 'position:absolute;left:0;right:0;top:66px')}
          <div class="r-abs r-hint" style="left:0;right:0;top:150px;text-align:center">Прочитайте посвідчення й досьє на телефонах. Не показуйте сусідам.</div>${tvWall({ mark: true, st: 'top:230px' })}${skip()}`;
      case 'names':
        return tvPage(H('Імена', `${Math.min(s.idx + 1, s.order.length)} / ${s.order.length}`),
          `${ransom('Хто ви сьогодні?', 56)}${nameQueue(s)}`,
          s.amHost ? '<button class="r-ticket" data-host="next">Наступний хід →</button>' : '');
      case 'namesReveal':
        return `${H('Імена')}${ransom('Хто тут зібрався', 56, 'position:absolute;left:0;right:0;top:66px')}${tvWall({ roles: true, st: 'top:190px' })}${act('До першої сцени')}`;
      case 'rpScene': case 'rpExtra': {
        const extra = s.phase === 'rpExtra', sc = extra ? null : rp.scene, after = !extra && s.stage === 'after' && sc.after;
        const title = extra ? 'Додатковий раунд' : `Сцена ${sc.i + 1}/${rp.nScenes} · ${sc.title}`;
        if (after) lockAfter(s);
        if (extra) return tvPage(H(title, title, true), `${notice(s)}<div class="r-tv-columns r-tv-extra">
          <div>${pola(s, cur, { w: 230, h: 155, r: -3 })}<div class="r-who">${esc(roleOf(s, cur))}</div></div>
          <div>${paper('tack', `<div class="r-narr">${esc(quote(rp.extra.host))}</div>`, { label: 'ведучий' })}<p class="r-hint">${TXT.listen}</p></div>
          </div>`, timerControls(s, 'data-host') + (s.amHost ? btn('Далі →', 'data-host="next"') : ''));
        const nextR = !extra && !after && sc.group ? s.order.slice(s.idx + 1).map(id => roleOf(s, id)) : [];
        const who = after ? (sc.after.by || null) : cur;
        return `<img class="r-abs" src="${A}chalk.webp" alt="" style="left:500px;top:360px;width:520px;opacity:.22;transform:rotate(-12deg)">
          ${H(title, title, true)}
          ${who ? `<div class="r-abs" style="left:50px;top:96px;z-index:12">${pola(s, who, { w: 250, h: 200, r: -5 })}</div>
          <div class="r-abs" style="left:56px;top:440px;z-index:12;width:330px">${dymo(after ? 'ставить уточнення' : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, who))}</div>${nextR.length ? `<div class="r-next" style="font-size:15px">далі: ${nextR.map(esc).join(', ')}</div>` : ''}</div>` : ''}
          ${paper('tack', `<div class="r-narr">${esc(quote(sc.host))}</div>`, { r: 1, label: 'ведучий', st: 'position:absolute;left:350px;top:90px;width:520px' })}
          ${after ? paper('crumple', `<div class="r-narr" style="color:#5b120e">${esc(quote(sc.after.text))}</div>`, { r: 2, st: 'position:absolute;left:430px;top:380px;width:440px' }).replace('<div class="r-narr"', `${dymo('уточнення', '', 'top:-6px;left:14px;--r:-3deg')}<div class="r-narr"`) : `<div class="r-abs r-hint" style="left:380px;top:470px">${TXT.listen}</div>`}
          ${introSide}<img class="r-abs" src="${A}stamp.webp" alt="" style="right:40px;bottom:120px;width:130px;transform:rotate(12deg)">
          ${timerControls(s, 'data-host', true)}${skip('Далі →', !!after)}`;
      }
      case 'rpDiscuss':
        return `${H('Перед арештом', 'усі разом', true)}${ransom('Обговорення', 60, 'position:absolute;left:0;right:0;top:66px')}
          <div class="r-abs" style="left:110px;top:200px;transform:scale(1.5);transform-origin:0 0"><div class="r-clockbig"><span data-clock></span></div></div>
          ${paper('kraft', '<div class="r-narr">«Коротко, всі разом: кого ви підозрюєте і чому? Потім — арешт.»</div>', { r: -1.2, label: 'ведучий', st: 'position:absolute;left:420px;top:190px;width:480px' })}
          <div class="r-abs r-hint" style="left:440px;top:470px">${TXT.vote}</div>
          <img class="r-abs" src="${A}magnifier-hand.webp" alt="" style="right:60px;top:200px;width:220px;transform:rotate(-14deg)">${timerControls(s, 'data-host', true)}${act('До голосування')}`;
      case 'vote': {
        const candidates = s.players.filter(p => p.alive && (!s.cands || s.cands.includes(p.id))).map(p => p.id);
        return tvPage(H('Арешт', `голосів: ${doneOf(s, s.players.filter(p => p.alive).map(p => p.id))}`),
          `${ransom('Кого арештувати?', 46)}${notice(s)}${tvWall({ mark: true, roles: true, only: candidates })}
          <p class="r-hint">${TXT.vote}${s.need > 1 ? ' Цього разу арештують двох.' : ''} Голосуйте на телефонах.</p>`,
          s.amHost ? btn('Далі без них →', 'data-host="next"') : '');
      }
      case 'voteResult': {
        const outs = (s.res && s.res.outs) || [];
        return tvPage(H('Арешт'),
          `${ransom(outs.length ? 'Арештовано' : 'Нікого не арештували', 46)}
          <div class="r-tv-columns r-tv-tally">${tvWall({ roles: true, cross: outs })}
            ${s.res?.counts ? `<section class="r-record"><h2>Голоси</h2>${R.bars(s)}</section>` : ''}
          </div><p class="r-hint">Хто це насправді — стане відомо далі.</p>`,
          s.amHost ? btn('Далі', 'data-host="next"') : '');
      }
      case 'guess':
        return `${H('Шанс убивці')}${ransom('Тиша в залі', 70, 'position:absolute;left:0;right:0;top:220px')}<div class="r-abs r-hint" style="left:0;right:0;top:340px;text-align:center">${many(s) ? 'Кожен із убивць може назвати місце. Хтось вгадає — вони перемогли. Хто помилиться — вибуває.' : 'Убивця може назвати місце. Вгадає — перемога. Помилиться — програш.'}</div>${skip()}`;
      case 'verdict':
        return `${H('Здогадка')}${ransom('Убивця каже', 56, 'position:absolute;left:0;right:0;top:120px')}
          ${paper('tack', `<div class="r-narr" style="font-size:40px;text-align:center">«${esc(s.guess)}»</div>`, { r: -1, st: 'position:absolute;left:340px;top:230px;width:600px' })}
          <div class="r-abs r-hint" style="left:0;right:0;top:470px;text-align:center">Мирні вирішують на телефонах, чи це те саме місце.</div>`;
      case 'end': {
        const e = s.end, spyWon = e.winner === 'spy', ks = e.spyIds, mk = ks.length > 1;
        const guess = endGuess(s, e);
        const pictures = ks.map((id, i) => `<div class="r-pw">${pola(s, id, { w: 0, h: mk ? 80 : 154, r: tilt(i), pin: false })}<span class="r-dymo blk r-role">${esc(roleOf(s, id))}</span></div>`).join('');
        return tvPage(H('Справу закрито'),
          `${ransom('Справу закрито', 46)}<div class="r-tv-columns r-tv-final">
          <div><p>${dymo(endTag(spyWon, mk), spyWon ? 'blk' : '')}</p><div class="r-wall" style="--c:${mk ? 2 : 1}">${pictures}</div></div>
          <div>${paper('tall', `<h2>Локація: ${esc(e.location)}</h2><div class="r-typed">${dropcap(rp.plan)}</div><div class="r-remind">${guess}${['wrong', 'guessed'].includes(e.reason) ? '' : ' ' + esc(reasonOf(s, e.reason))}</div>`, { label: 'як було задумано' })}
          ${records(s)}</div></div>`,
          s.amHost ? `<button class="r-ticket" data-host="lobby">У лобі</button>${btn('Нова справа', 'data-host="start"')}` : '');
      }
    }
    return H('');
  }
  const endTag = (spyWon, mk) => (mk ? (spyWon ? 'убивці втекли' : 'убивць викрито') : (spyWon ? 'убивця втік' : 'убивцю викрито'));
  // остання здогадка й хто її назвав (якщо вбивць кілька)
  function endGuess(s, e) {
    if (!e.guess) return many(s) ? 'Убивці місце не називали.' : 'Убивця місце не називав.';
    const by = e.guessBy && many(s) ? ` (${esc(roleOf(s, e.guessBy))})` : '';
    return `Здогадка вбивці${by}: «${esc(e.guess)}». ${e.reason === 'guessed' ? 'Вгадав.' : 'Не вгадав.'}`;
  }
  const cut = (t, n) => { const v = String(t || ''); return v.length > n ? v.slice(0, v.lastIndexOf(' ', n)) + '…' : v; };

  // ---------- після вставки в DOM: папірці, картки, підгонка ролей ----------
  const SVG = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="r-stamp"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="9" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.05" result="m"/><feComposite in="SourceGraphic" in2="m" operator="in" result="c"/><feTurbulence type="fractalNoise" baseFrequency=".05" seed="2" result="w"/><feDisplacementMap in="c" in2="w" scale="2.2"/></filter>
    <filter id="r-ink"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="1.3"/></filter>
    <filter id="r-blood"><feTurbulence type="fractalNoise" baseFrequency=".045" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="12"/></filter></svg>`;
  const PK = { tack: { sl: [120, 80, 70, 80], pad: [92, 58, 52, 58] }, tall: { sl: [90, 70, 80, 70], pad: [64, 80, 62, 74] },
    kraft: { sl: [90, 70, 180, 80], pad: [74, 52, 62, 104] }, grid: { sl: [230, 110, 70, 70], pad: [96, 150, 60, 84] }, crumple: { sl: [100, 60, 70, 60], pad: [70, 52, 46, 72] } };
  const IMG = {};
  const loadImg = url => IMG[url] || (IMG[url] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; }));
  const urlOf = el => getComputedStyle(el).getPropertyValue('--img').trim().replace(/^url\(["']?|["']?\)$/g, '');
  function slice(g, img, sl, W, H, s) {
    const [t, r, b, l] = sl, iw = img.width, ih = img.height;
    const sx = [0, l, iw - r, iw], sy = [0, t, ih - b, ih], dx = [0, l * s, W - r * s, W], dy = [0, t * s, H - b * s, H];
    for (let i = 0; i < 3; i++) for (let q = 0; q < 3; q++) g.drawImage(img, sx[i], sy[q], sx[i + 1] - sx[i], sy[q + 1] - sy[q], dx[i] - .6, dy[q] - .6, dx[i + 1] - dx[i] + 1.2, dy[q + 1] - dy[q] + 1.2);
  }
  function canvas(W, H) { const d = 2, c = document.createElement('canvas'); c.width = W * d; c.height = H * d; c.style.width = W + 'px'; c.style.height = H + 'px'; c.getContext('2d').scale(d, d); return c; }
  async function drawPaper(el) {
    const k = Object.keys(PK).find(c => el.classList.contains(c)), P = PK[k], img = await loadImg(urlOf(el));
    if (!el.isConnected) return;
    if (!img) { el.classList.add('ready', 'r-paper-fallback'); return; }
    const W = el.offsetWidth;
    if (!W) return;
    const s = W / img.width;
    el.style.padding = P.pad.map(v => Math.round(v * s) + 'px').join(' ');
    el.style.minHeight = Math.ceil((P.sl[0] + P.sl[2]) * s + 4) + 'px';
    const H = el.offsetHeight;
    const old = el.querySelector(':scope>canvas');
    if (old?.width === W * 2 && old.height === H * 2) return;
    const c = canvas(W, H);
    slice(c.getContext('2d'), img, P.sl, W, H, s);
    old?.remove();
    el.prepend(c);
    el.classList.add('ready');
  }
  const watchedPapers = new Set();
  const paperObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
    entries.forEach(({ target }) => drawPaper(target));
  });
  async function drawCard(card) {
    const img = await loadImg(urlOf(card));
    if (!img || !card.isConnected) return card.classList.add('ready');
    const s = parseFloat(getComputedStyle(card).getPropertyValue('--s')) || .6, W = card.offsetWidth, H = card.offsetHeight;
    const c = canvas(W, H); Object.assign(c.style, { left: -card.clientLeft + 'px', top: -card.clientTop + 'px', zIndex: 0 });
    slice(c.getContext('2d'), img, [95, 230, 200, 40], W, H, s);
    card.querySelectorAll(':scope>canvas').forEach(x => x.remove()); card.prepend(c); card.classList.add('ready');
  }
  function fitWho(root) {
    root.querySelectorAll('.r-who').forEach(w => {
      const box = w.closest('.r-sp') || w.parentElement; let f = parseFloat(getComputedStyle(w).fontSize);
      const tw = () => { const r = document.createRange(); r.selectNodeContents(w); return r.getBoundingClientRect().right; };
      const lim = () => box.getBoundingClientRect().right - 6;
      while (tw() > lim() && f > 15) { f -= 1; w.style.fontSize = f + 'px'; }
    });
  }
  function mount(root) {
    if (!document.getElementById('r-svg')) { const d = document.createElement('div'); d.id = 'r-svg'; d.innerHTML = SVG; document.body.append(d); }
    for (const el of watchedPapers) {
      if (!el.isConnected) { paperObserver.unobserve(el); watchedPapers.delete(el); }
    }
    root.querySelectorAll('.r-paper').forEach(el => {
      if (!paperObserver) return drawPaper(el);
      if (!watchedPapers.has(el)) { watchedPapers.add(el); paperObserver.observe(el); }
    });
    const go = () => { root.querySelectorAll('.r-card').forEach(drawCard); fitWho(root); };
    document.fonts && document.fonts.status !== 'loaded' ? document.fonts.ready.then(go) : go();
    tickClock();
  }
  // годинник у шапці й на обговоренні; кнопка уточнення оживає за кілька секунд
  function tickClock() {
    const l = Timer.left({ showPaused: true });
    document.querySelectorAll('[data-clock]').forEach(el => {
      if (l == null) { el.textContent = ''; return; }
      const s = Math.ceil(l / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; el.classList.toggle('low', s <= 10);
    });
    const left = afterAt.t - Date.now();
    document.querySelectorAll('[data-wait]').forEach(b => {
      b.disabled = left > 0 || 'pending' in b.dataset;
      const sp = b.querySelector('span'); if (!sp) return;
      if (!b.dataset.label) b.dataset.label = sp.textContent;
      sp.textContent = left > 0 ? `${b.dataset.label} · ${Math.ceil(left / 1000)}` : b.dataset.label;
    });
  }
  setInterval(tickClock, 250);

  // ---------- записничок (бачить лише власник; живе на телефоні до кінця партії) ----------
  function note(s, m, show) {
    let el = document.getElementById('rpNote');
    if (!el) {
      el = document.createElement('div'); el.id = 'rpNote';
      el.innerHTML = `<div class="nt" role="button" tabindex="0" aria-label="Мої нотатки"><span></span></div><div class="r-pencil"></div>
        <div class="nb"><div class="ttl"><span>мої нотатки</span><button type="button">згорнути ↓</button></div><textarea aria-label="Мої нотатки"></textarea></div>`;
      document.body.append(el);
      const opener = el.querySelector('.nt');
      opener.onclick = () => { el.classList.add('open'); el.querySelector('textarea').focus(); };
      opener.onkeydown = e => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        opener.click();
      };
      el.querySelector('.ttl button').onclick = () => { el.classList.remove('open'); opener.focus(); };
      el.querySelector('textarea').oninput = e => { store.set('rp_notes', { game: el.dataset.game, text: e.target.value }); peek(el); };
    }
    el.hidden = !show;
    if (!show) { el.classList.remove('open'); return; }
    if (el.dataset.game !== s.game) {
      el.dataset.game = s.game;
      const saved = store.get('rp_notes');
      el.querySelector('textarea').value = saved && saved.game === s.game ? saved.text : '';
      el.classList.remove('open');
    }
    el.querySelector('textarea').placeholder = m.isSpy ? TXT.noteKiller : TXT.noteTown;
    peek(el);
  }
  const peek = el => { const t = el.querySelector('textarea').value.trim().split('\n').pop(); el.querySelector('.nt span').textContent = t || 'нотатки…'; };

  // досьє ще раз (кнопка «досьє» в шапці)
  function showDossier(s, m, leave, hold, opener) {
    const o = document.createElement('div');
    o.className = 'r-ov';
    o.setAttribute('role', 'dialog');
    o.setAttribute('aria-label', 'Досьє');
    o.innerHTML = `<div class="rpv">${dossierCover(idCard(s, m))}${dossierCover(dossierCard(m, s))}${btn('Сховати', 'data-x')}<button class="r-ticket r-ticket-exit" data-leave>Вийти з гри</button></div>`;
    $('#main').append(o);
    mount(o);
    bindCovers(o, hold);
    o.querySelector('.r-cover').focus();
    const close = () => { o.remove(); opener.focus(); };
    o.querySelector('[data-x]').onclick = close;
    o.querySelector('[data-leave]').onclick = () => { close(); leave(); };
    o.onclick = e => { if (e.target === o) close(); };
    o.onkeydown = e => { if (e.key === 'Escape') close(); };
  }

  // ---------- лобі: перемикач режимів ----------
  // стартовий екран рольового режиму (макет «1 · Меню»): ті самі id полів, що й у класичному
  function home(name, msg) {
    return `${homeTabs('roleplay')}
      ${ransom('ШПИГУН', 52, 'margin-top:6px')}
      <div class="r-center" style="margin-top:-6px">${dymo('рольова справа', 'blk', '--r:1.5deg')}</div>
      ${paper('tack', `<div class="r-typed">${dropcap("Серед вас убивця. Він знає тему, але не пам'ятає місця.")}</div>
        <div class="r-remind" style="border:0;padding:0">Ви знаєте місце: розкажіть свою історію так, щоб свої зрозуміли, а він ні.</div>
        <p class="r-small">Для компанії 4–12 людей. Кожен отримує роль і досьє, ведучий читає сцени. Від 7 гравців убивць двоє, від 9 — троє.</p>`, { r: -1.5 })}
      ${msg ? `<div class="r-center">${dymo(msg, '', '--r:-1deg')}</div>` : ''}
      <div class="r-grow r-homeart"><img class="r-abs r-sticker" src="${A}det-hamster.webp" alt="" style="left:-6px;bottom:-6px;width:172px;transform:rotate(-7deg);z-index:2"><img class="r-abs r-sticker" src="${A}det-doodle.webp" alt="" style="right:-8px;bottom:-2px;width:190px;transform:rotate(6deg);z-index:3"></div>
      <div class="r-foot nonote r-homeform">
        <label class="r-field"><span>Твоє ім'я</span><input type="text" id="nameIn" class="r-input" maxlength="16" placeholder="${esc(egName('player'))}" value="${esc(name)}" autocomplete="off"></label>
        ${btn('Відкрити справу', 'id="createBtn"')}
        <div class="r-or">або увійди за кодом</div>
        <div class="r-joinrow"><input type="text" class="r-input r-code" id="codeIn" maxlength="4" placeholder="КОД" autocomplete="off" autocapitalize="characters" aria-label="Код кімнати"><button class="r-join" id="joinBtn">Увійти</button></div>
        <section class="myrooms r-myrooms" id="myrooms" hidden></section>
        <a class="r-link" href="/screen">Є ноутбук чи ТВ? Великий екран →</a>
      </div>`;
  }
  function startOk(s) { return s.settings.mode !== 'roleplay' || (s.players.filter(p => p.online).length >= (s.rpRange || [4])[0] && s.players.length <= (s.rpRange || [0, 12])[1]); }
  // лобі рольового режиму: код справи, QR, підозрювані на стіні, кнопка ведучого
  const scoreKey = s => s.players.some(p => p.score) ? JSON.stringify(s.players.map(p => [p.id, p.name, p.score])) : '';
  function scoreRecord(s) {
    const scores = R.scores(s);
    return scores ? `<details class="r-record"><summary>Рахунок</summary>${scores}</details>` : '';
  }
  function records(s, lobby = false) {
    const scores = scoreRecord(s), votes = R.votes(s);
    return `<div class="r-records">
      ${lobby ? `<div data-r-lobby-scores="${esc(scoreKey(s))}">${scores}</div>` : scores}
      ${votes ? `<details class="r-record"><summary>Розбір голосів</summary>${votes}</details>` : ''}
      <div class="r-record r-record-archive">${R.history(s, 'Архів справ')}</div>
    </div>`;
  }
  function lobbySettings(s) {
    const paces = [[0.67, 'Швидко'], [1, 'Звичайно'], [1.5, 'Повільно']];
    const pace = paces.find(([value]) => value === s.settings.pace) || paces[1];
    return `<details class="r-record r-lobby-setting">
      <summary><span>Темп</span><small class="r-pace-current">${pace[1]}</small></summary>
      <div class="r-pace">${paces.map(([value, label]) => `<button class="r-ticket" aria-pressed="${pace[0] === value}" ${s.amHost ? `data-pace="${value}"` : 'disabled'}>${label}</button>`).join('')}</div>
    </details>
    <details class="r-record r-lobby-setting"><summary>Правила гри</summary>
      <p>Мирні знають тему й локацію, а «злочинець» (шпигун) знає лише тему.</p>
      <p>Режим для 4–12 гравців. Кожен сценарій написаний під точну кількість гравців.</p>
      <p>Убивць стільки ж, скільки шпигунів у класиці: на 4–6 гравців один, на 7–8 двоє, на 9–12 троє.</p>
      <p><b>Хід партії:</b> зачин → посвідчення й досьє → імена → сцени сценарію (гравців кличуть на розповідь) → обговорення → голосування → шанс убивць назвати локацію → додатковий раунд → наступне голосування → «як було задумано».</p>
    </details>`;
  }
  function lobbyColumns(s, m) {
    if (m) return 2;
    const n = s.players.length;
    return n === 7 || n === 8 ? 4 : Math.min(6, Math.max(2, n));
  }
  const onlineCount = s => s.players.filter(p => p.online).length;
  function lobbyCard(s, p, i, m) {
    const self = p.id === m?.id, host = p.id === s.hostId;
    return `<div class="r-pw r-arrival${p.online ? '' : ' r-offl'}" style="--arrival:${Math.min(i, 5) * 24}ms"
        data-lobby-player="${p.id}" data-lobby-name="${esc(p.name)}">
      ${pola(s, p.id, { w: 0, h: m ? 76 : 66, r: tilt(i) / 2 })}
      <span class="r-offline" ${p.online ? 'hidden' : ''}>Поза мережею</span>
      ${self || host ? `<div class="r-lobby-badges">${self ? '<span>Ти</span>' : ''}${host ? '<span>Ведучий</span>' : ''}</div>` : ''}
      ${self ? `<button class="r-ticket r-silbtn" data-lobby-sil="${silOf(s, p.id) % 6 + 1}" aria-label="Змінити силует">↻ інший силует</button>` : ''}
      ${s.amHost && !host && !self ? `<button class="r-kick" data-kick="${p.id}" aria-label="Прибрати ${esc(p.name)}">×</button>` : ''}
      </div>`;
  }
  function lobbyRoster(s, m) {
    const n = s.players.length, min = (s.rpRange || [4])[0];
    return `<div class="r-lhead"><h2>Підозрювані <strong data-r-lobby-count>${n} / ${s.maxPlayers}</strong></h2>
      <span>У мережі: <b data-r-lobby-online>${onlineCount(s)}</b> · мінімум&nbsp;${min}</span></div>
      <div class="r-wall r-lobby-wall" style="--c:${lobbyColumns(s, m)}">${s.players.map((p, i) => lobbyCard(s, p, i, m)).join('')}</div>
      <p class="r-hint" data-r-lobby-empty ${n ? 'hidden' : ''}>Поки нікого… Чекаємо перших.</p>`;
  }
  function updateLobby(root, s, m) {
    const wall = root.querySelector('.r-lobby-wall');
    const key = JSON.stringify(s.players.map(p => [p.id, p.name, p.online]));
    let rebind = false;
    if (key !== wall.dataset.rosterKey) {
      wall.dataset.rosterKey = key;
      const cards = new Map([...wall.children].map(card => [card.dataset.lobbyPlayer, card]));
      const ids = new Set(s.players.map(p => p.id));
      for (const [id, card] of cards) if (!ids.has(id)) card.remove();
      const template = document.createElement('template');
      let cursor = wall.firstElementChild;
      s.players.forEach((p, i) => {
        const previous = cards.get(p.id);
        let card = previous;
        if (!card || card.dataset.lobbyName !== p.name) {
          template.innerHTML = lobbyCard(s, p, i, m);
          card = template.content.firstElementChild;
          if (previous) {
            card.classList.remove('r-arrival');
            previous.replaceWith(card);
            if (cursor === previous) cursor = card;
          }
          rebind = true;
        }
        card.classList.toggle('r-offl', !p.online);
        card.querySelector('.r-offline').hidden = p.online;
        card.querySelector('.r-pola .ph').dataset.n = `№ ${i + 1}`;
        if (card !== cursor) wall.insertBefore(card, cursor);
        cursor = card.nextElementSibling;
      });
      wall.style.setProperty('--c', lobbyColumns(s, m));
      root.querySelector('[data-r-lobby-count]').textContent = `${s.players.length} / ${s.maxPlayers}`;
      root.querySelector('[data-r-lobby-online]').textContent = onlineCount(s);
      root.querySelector('[data-r-lobby-empty]').hidden = s.players.length > 0;
      const start = root.querySelector('[data-lobby-eligible]');
      if (start) {
        const eligible = startOk(s);
        start.dataset.lobbyEligible = eligible;
        if (!('pending' in start.dataset) || !eligible) start.disabled = !eligible;
        start.firstElementChild.textContent = `Відкрити справу · ${onlineCount(s)}`;
      }
      const host = root.querySelector('[data-r-lobby-waiting]');
      if (host) host.textContent = Pl(s, s.hostId).name;
    }
    syncLobbySilhouettes(root, s.players);
    const scores = root.querySelector('[data-r-lobby-scores]');
    const currentScores = scoreKey(s);
    if (scores.dataset.rLobbyScores !== currentScores) {
      const open = scores.firstElementChild?.open;
      scores.dataset.rLobbyScores = currentScores;
      scores.innerHTML = scoreRecord(s);
      if (open && scores.firstElementChild) scores.firstElementChild.open = true;
      rebind = true;
    }
    return rebind;
  }
  function rpTabs(s) {
    return `<div class="home-tabs r-ltabs" role="tablist"><button role="tab" aria-selected="false" ${s.amHost ? 'data-mode="classic"' : 'disabled'}>Класика</button><button class="on" role="tab" aria-selected="true" ${s.amHost ? '' : 'disabled'}>Рольовий</button></div>`;
  }
  function lobbyStart(s, attr) {
    const online = s.players.filter(p => p.online).length;
    return s.amHost ? btn(`Відкрити справу · ${online}`, `${attr}="start" data-lobby-eligible="${startOk(s)}" ${startOk(s) ? '' : 'disabled'}`) : '';
  }
  function lobbyInvite(link, actions = '') {
    const qr = qrSvg(link, { margin: 24, title: 'QR для входу в кімнату' });
    return `<section class="r-lobby-qr" aria-label="Запрошення">${paper('tack', `<div class="r-invite-layout">
      <div class="r-lqr">${qr}</div>
      <div class="r-invite-copy">
        <p class="r-invite-caption"><strong>Скануйте, щоб увійти</strong><span>Або введіть код справи в грі.</span></p>
        ${actions}
      </div>
    </div>`)}</section>`;
  }
  function lobby(s, m, link) {
    const actions = '<div class="r-lrow"><button class="r-ticket" id="shareBtn">Поділитися</button><button class="r-ticket" id="copyBtn">Скопіювати</button></div>';
    return `<div class="r-lobby-header">${rpTabs(s)}${chatButton()}</div>
      ${notice(s)}
      <div class="r-center r-case-label">${dymo('код справи', 'blk', '--r:-1.5deg')}</div>
      <div class="r-lobby-code">${ransom(s.code, 54, 'margin-top:-2px')}</div>
      ${lobbyInvite(link, actions)}
      ${lobbyRoster(s, m)}
      ${lobbySettings(s)}
      ${foot(`${records(s, true)}
        <div class="r-lobby-start">${lobbyStart(s, 'data-rp') || `<div class="r-hint r-center">Чекаємо, поки <b data-r-lobby-waiting>${esc(Pl(s, s.hostId).name)}</b> відкриє справу.</div>`}</div>
        <div class="r-center"><a class="r-ticket r-screen-link" href="/screen?r=${encodeURIComponent(s.code)}">Великий екран →</a></div>
        <div class="r-llinks"><button class="r-ticket" id="homeBtn">Мої кімнати</button>${leaveLink()}</div>`, true)}`;
  }
  function tvLobby(s, link, extra = '') {
    return tvPage(rpTabs(s), `${notice(s)}<div class="r-tv-columns r-tv-lobby">
      <div class="r-tv-lobby-invite"><div class="r-center">${dymo('код справи', 'blk')}</div><div class="r-lobby-code">${ransom(s.code, 54)}</div>
        ${lobbyInvite(link, extra)}
        ${lobbySettings(s)}
      </div>
      <div>${ransom('Збір підозрюваних', 42)}${lobbyRoster(s)}${records(s, true)}</div>
      </div>`, soundLinks() + lobbyStart(s, 'data-host'));
  }
  // перемикач режимів на стартовому екрані (і в газеті, і в справі)
  function homeTabs(mode) {
    return `<div class="home-tabs" role="tablist">${[['classic', 'Класика'], ['roleplay', 'Рольовий']].map(([k, l]) => `<button role="tab" data-home="${k}" class="${mode === k ? 'on' : ''}" aria-selected="${mode === k}">${l}</button>`).join('')}</div>`;
  }
  function lobbyTabs(s) {
    const rp = s.settings.mode === 'roleplay', ed = s.amHost, [a, b] = s.rpRange || [4, 12], n = s.players.length;
    return `<div class="mode-tabs" role="tablist">${[['classic', 'Класика'], ['roleplay', 'Рольовий']].map(([k, l]) => `<button role="tab" class="opt-chip ${s.settings.mode === k || (!s.settings.mode && k === 'classic') ? 'on' : ''}" ${ed ? `data-mode="${k}"` : 'disabled'} aria-selected="${(s.settings.mode || 'classic') === k}">${l}</button>`).join('')}</div>
      ${rp ? `<p class="fine">Рольовий: серед вас убивця (з 7 гравців двоє, з 9 — троє) — він знає тему, але не пам'ятає місця. Кожен отримує роль і досьє, ведучий читає сцени. Сценарій під вашу кількість гравців: від ${a} до ${b}${n && (n < a || n > b) ? ` — <b class="acc">зараз ${n}</b>` : ''}.</p>` : ''}`;
  }

  function tvConfetti(stage) {
    if (!matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'r-tv-scraps';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = Array.from({ length: 22 }, () => {
      const inset = 7 + Math.random() * 15;
      const size = 6 + Math.random() * 7;
      const duration = 2800 + Math.random() * 950;
      const delay = Math.random() * 650;
      const drift = Math.random() * 10 - 5;
      return `<i style="--x:${inset}px;--size:${size}px;--duration:${duration}ms;--delay:${delay}ms;--drift:${drift}px"></i>`;
    }).join('');
    stage.prepend(layer);
    setTimeout(() => layer.remove(), 4500);
  }

  return { phone, tv, mount, note, showDossier, bindCovers, runAction, runTurnAction, bindTvActions, bindSound, lobbyTabs, home, homeTabs, lobby, tvLobby, updateLobby, tvConfetti,
    stepOf: s => step.game === s.game && step.dossier, nextStep: s => { step = { game: s.game, dossier: true }; }, startOk };
})();
