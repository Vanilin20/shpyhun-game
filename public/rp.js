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
    read: 'Читайте, хто справді знає місце.',
    chat: 'Розмова — у чаті.',
    vote: 'Шукай того, хто не знав місця.',
  };
  const REASON = {
    caught: 'Убивцю заарештовано, а місце він не назвав.',
    wrong: 'Убивця назвав не те місце.',
    guessed: 'Убивця вгадав місце.',
    fewLeft: 'Мирних лишилося надто мало.',
  };
  // коли вбивць кілька (як шпигунів у класиці: з 7 гравців двоє, з 9 — троє)
  const REASON_N = {
    caught: 'Усіх убивць заарештовано, а місце вони не назвали.',
    wrong: 'Убивці так і не згадали місце.',
    guessed: 'Один із убивць згадав місце.',
    fewLeft: 'Мирних лишилося надто мало.',
  };
  const many = s => (s.spies || 1) > 1;
  const reasonOf = (s, r) => r === 'survived'
    ? `${many(s) ? 'Хтось із убивць' : 'Убивця'} вцілів ${afterVotes(s.voteNo || 2)}.`
    : (many(s) ? REASON_N : REASON)[r] || '';
  const hostName = s => s.hostId ? Pl(s, s.hostId).name : 'ведучий на великому екрані';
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
  const paper = (kind, inner, { r = 0, label = '', labelTop = -10, st = '' } = {}) => `<div class="r-paper ${kind}" style="--r:${r}deg;${st}">${label ? dymo(label, 'blk', `top:${labelTop}px;left:18px`) : ''}${inner}</div>`;
  const btn = (label, attrs = '') => `<div class="r-btnw"><button class="r-btn" ${attrs}><span>${esc(label)}</span></button></div>`;
  const quote = t => { const s = String(t || '').trim(); return /^[«"]/.test(s) ? s : `«${s}»`; };

  // Силует спільний для лобі й партії, підпис — ім'я персонажа.
  // у фазі імен сервер ще не розсилає персонажів — беремо їх зі списку тих, хто вже назвався
  const Pl = (st, id) => { const p = st.players.find(x => x.id === id) || { id, name: '?', char: '' }; return st.named && st.named[id] && !p.char ? { ...p, char: st.named[id] } : p; };
  const silOf = (st, id) => { const i = st.players.findIndex(p => p.id === id); return lobbySilhouette(Pl(st, id), Math.max(0, i)); };
  const roleOf = (st, id) => (st.rp && st.rp.roleOf[id]) || '';
  function pola(st, id, { w = 120, h = 96, r = 0, pin = false, meId = '', extra = '', off = false } = {}) {
    const p = Pl(st, id), you = meId && id === meId;
    const nm = (p.char || p.name) + (you ? ' (ти)' : '');
    return `<div class="r-pola ${off ? 'off' : ''}" style="--r:${r}deg;width:${w ? w + 'px' : 'auto'};${h ? `--h:${h}px` : ''}"><div class="ph s${silOf(st, id)}" data-n="${esc(p.char ? p.name : '№ ' + (st.players.findIndex(x => x.id === id) + 1))}"></div><div class="nm">${esc(nm)}</div></div>${pin ? `<img class="r-pin" src="${A}pin.webp" alt="" style="left:${w ? Math.round(w / 2 - 14) + 'px' : 'calc(50% - 14px)'};top:-14px">` : ''}${extra}`;
  }
  const tilt = i => [-4, 5, 3, -3, -5, 4, 2, -2][i % 8];
  const clock = () => '<span class="r-clock" data-clock></span>';
  const arrestedPhotos = s => s.rp.arrested?.length ? `<div class="r-arrested-photos" aria-label="Щойно заарештовані">
    ${s.rp.arrested.map((id, i) => `<div class="r-pw">${pola(s, id, { w: 0, h: 82, r: tilt(i), pin: false })}</div>`).join('')}</div>` : '';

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
  // гра на відстані: розповіді сцен пишуться в грі, розмови — у чаті
  const remote = s => !!(s.settings && s.settings.remote);
  const storyPaper = (text, st = '') => paper('kraft r8-story-slip', `<div class="r-narr r-story">${esc(text)}</div>`, { r: -1, label: 'розповідь', st: `margin-top:16px;${st}` });
  // стрічка чату для великого екрана (обговорення й додатковий раунд на відстані)
  const chatFeed = (s, n = 8) => {
    const list = (s.chat || []).slice(-n);
    return `<section class="r-record r-tv-chat" aria-label="Чат"><h2>Чат</h2>${list.length
      ? `<ol>${list.map(c => `<li><b>${esc(c.who)}</b> ${esc(c.text)}</li>`).join('')}</ol>`
      : '<p class="r-hint">Поки тихо. Пишіть у чаті на телефонах.</p>'}</section>`;
  };
  const chatKey = s => remote(s) && ['rpDiscuss', 'rpExtra'].includes(s.phase) ? (s.chat || []).slice(-1)[0]?.i || 0 : 0;
  const isSpeaking = s => s.phase === 'rpExtra' || (s.phase === 'rpScene' && s.stage === 'talk');
  function runTurnAction(button, send, s, action) {
    const extra = {};
    if (isSpeaking(s) && !s.turnId) return;
    if (s.turnId) extra.turnId = s.turnId;
    if (action === 'next') {
      Object.assign(extra, { ph: s.phase, stg: s.stage || '' });
      if (s.turnId) extra.idx = s.idx;
    }
    if (action === 'rpDone') extra.idx = s.idx;
    return runAction(button, send, action, extra);
  }
  function bindTvActions(root, s, send) {
    root.querySelectorAll('[data-host]').forEach(button => {
      button.onclick = () => runTurnAction(button, send, s, button.dataset.host);
      if (button.dataset.host === 'next' && !('wait' in button.dataset)) coolNext(button);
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
  // посилання внизу сторінки, як у Класиці: великий екран, звук, мої кімнати, вихід (без меню «Дії»)
  const pageLinks = (s, lobby = false) => `<nav class="r-pagelinks" aria-label="Кімната">
    ${lobby ? `<a class="r-plink" href="/screen?r=${encodeURIComponent(s.code)}">Великий екран →</a>` : ''}
    <div class="r-plinks"><button class="r-plink" id="soundBtn">${Sound.on ? ICON.sound + 'Звук увімкнено' : ICON.mute + 'Звук вимкнено'}</button>${Sound.on ? '<button class="r-plink" id="soundTest">Перевірити звук</button>' : ''}
    ${lobby ? '<button class="r-plink" id="homeBtn">☰ Мої кімнати</button>' : ''}<button class="r-plink" id="leaveBtn">${ICON.door}Вийти з кімнати</button></div>
  </nav>`;
  const notice = s => s.notice ? `<div class="r-notice" role="status">${esc(s.notice)}</div>` : '';
  const dossierCover = content => `<div class="r-private"><button type="button" class="r-cover"><img src="${A}fingerprint.webp" alt=""><strong>Цілком таємно</strong><span>Натисни й тримай</span></button><div class="r-secret">${content}</div></div>`;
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
  const foot = inner => inner ? `<div class="r-foot">${inner}</div>` : '';
  const hostSkip = (s, label = 'Далі без них →', wait = false) => s.amHost ? btn(label, `data-rp="next"${wait ? ' data-wait disabled' : ''}`) : '';
  const phoneControls = (s, action) => s.amHost || action ? foot(`<div class="r-turn-actions">${timerControls(s, 'data-rp')}${action}</div>`) : '';
  const out = m => m.alive ? '' : `<div class="r-center r8-status">${dymo('тебе заарештовано — слухай далі', 'blk', '--r:1deg')}</div>`;
  const doneOf = (s, ids) => { const d = new Set(s.done || []); return `${ids.filter(id => d.has(id)).length} / ${ids.length}`; };
  const presentIds = s => s.players.filter(p => !p.left).map(p => p.id);
  const voteProgress = s => doneOf(s, R.voters(s).map(p => p.id));
  const voteRounds = r => r.first && r.revote ? [['Перший тур', r.first], ['Переголосування', r.revote]] : [['Голоси', r]];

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

  // екран гри на телефоні: сторінка фази + посилання внизу
  const phone = (s, m) => phoneBody(s, m) + pageLinks(s);
  function phoneBody(s, m) {
    const rp = s.rp, cur = s.order ? s.order[s.idx] : null, ids = presentIds(s), n = ids.length;
    const caseL = `Справа «${esc(rp.title)}»`;
    switch (s.phase) {
      case 'rpIntro':
        return `${hud(caseL, `${n} гравців`, { tools: false })}${ransom('Зачин', 34, 'margin-top:8px')}
          ${paper('tack', `<div class="r-typed" style="font-size:17px">${dropcap(rp.intro)}</div>`, { r: -1.2, label: 'для всіх', st: 'margin-top:14px' })}
          ${foot(`<div class="r-hint" style="margin:0 0 14px">${remote(s) ? 'Прочитайте зачин.' : 'Прочитайте вголос, щоб чули всі.'}</div>${s.amHost ? btn('Роздати посвідчення', 'data-rp="next"') : '<div class="r-mono">Ведучий роздасть посвідчення.</div>'}`)}`;
      case 'roles': {
        if (step.game !== s.game) step = { game: s.game, dossier: false };
        if (m.mine) return `${hud(caseL, '')}${dossierCover(idCard(s, m))}<div class="r-grow"></div>
          ${foot(`<div class="r-mono">Прочитали: <span data-rp-ready-count>${doneOf(s, ids)}</span>. Чекаємо інших…</div>${hostSkip(s)}`)}`;
        if (!step.dossier) return `${hud(caseL, `${n} гравців`, { tools: false })}${dossierCover(idCard(s, m))}
          ${foot(`<div class="r-mono">Тримай телефон так, щоб ніхто не бачив.</div>${btn("Запам'ятав", 'data-rp="dossier-step"')}`)}`;
        return `${hud('Досьє', '', { tools: false })}${dossierCover(dossierCard(m, s))}<div class="r-grow"></div>
          ${foot(btn('Готовий', 'data-rp="ready"'))}`;
      }
      case 'names': {
        const head = hud(`Імена · ${Math.min(s.idx + 1, s.order.length)} / ${s.order.length}`, '');
        if (cur === m.id) return `${head}${ransom('Імена', 34, 'margin-top:8px')}
          ${paper('tack', '<div class="r-narr">Як звати твого персонажа?</div>', { r: -1, st: 'margin-top:10px' })}
          <div class="r-hint r-name-tip">Вигадай ім’я, що пасує до теми «${esc(s.theme)}».</div>
          <input class="r-input" id="txt" maxlength="${s.maxLen.name}" placeholder="${esc(egName('name'))}" autocomplete="off">
          ${btn('Готово', 'id="send"')}${nameQueue(s, m)}${foot('')}`;
        return `${head}${ransom('Імена', 30, 'margin-top:8px')}${nameQueue(s, m)}${foot(hostSkip(s, 'Наступний хід →'))}`;
      }
      case 'namesReveal':
        return `${hud(caseL, '')}${ransom('Хто тут зібрався', 28, 'margin-top:6px')}${wall(s, m, { roles: true })}${foot(s.amHost ? btn('До першої сцени', 'data-rp="next"') : '')}`;
      case 'rpScene': {
        const sc = rp.scene, after = s.stage === 'after' && sc.after, mine = cur === m.id && !after;
        const nextR = !after && sc.group ? s.order.slice(s.idx + 1).map(id => roleOf(s, id)).filter(Boolean) : [];
        const speaker = after ? null : `<div class="r-sp"><div class="r-pw">${pola(s, cur, { w: mine ? 96 : 130, h: mine ? 66 : 108, r: mine ? 4 : -5, meId: m.id })}</div>
            <div style="min-width:0">${dymo(mine ? 'твій хід' : remote(s) ? (sc.text ? 'читаємо' : 'зараз пише') : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, cur))}</div>${nextR.length ? `<div class="r-next">далі: ${nextR.map(esc).join(', ')}</div>` : ''}</div></div>`;
        const host = paper('tack', `<div class="r-narr">${esc(quote(sc.host))}</div>`, { r: after ? -1 : 1, label: 'ведучий', labelTop: 4, st: `margin-top:${after ? 14 : 4}px` });
        let tail;
        if (after) {
          lockAfter(s);
          const me = !sc.after.by || sc.after.by === m.id;
          tail = `<div style="position:relative;margin:2px 6px 0">${paper('crumple', `<div class="r-narr" style="color:#5b120e">${esc(quote(sc.after.text))}</div>`, { r: 2, st: 'width:88%;margin-left:auto' }).replace('<div class="r-narr"', `${dymo('уточнення', '', 'top:-6px;left:14px;--r:-3deg')}<div class="r-narr"`)}</div>
            <div class="r-hint">${me ? `Спершу постав питання${remote(s) ? ' в чаті' : ''}.` : `${sc.after.by ? `${esc(roleOf(s, sc.after.by))} ставить питання.` : 'Уточнення.'} ${remote(s) ? 'Відповідь — у чаті.' : 'Слухайте відповідь.'}`}</div>
            ${phoneControls(s, me ? btn('Питання поставлено', 'data-rp="asked" data-wait disabled') : hostSkip(s, 'Далі →', true))}`;
        } else if (remote(s)) {
          const max = s.maxLen.rpText;
          if (mine && !sc.text) tail = `<textarea class="r-input r-story-input" id="rptxt" maxlength="${max}" rows="6" placeholder="Напиши розповідь…" aria-label="Твоя розповідь" aria-describedby="rpTextLimit"></textarea>
            <div class="r-hint" id="rpTextLimit">До ${max} символів. Потім натисни «Готово».</div>
            ${phoneControls(s, btn('Готово', 'id="rpsend"'))}`;
          else tail = `${sc.text ? storyPaper(sc.text) : ''}<div class="r-hint">${sc.text ? (mine ? 'Усі читають…' : TXT.read) : `${esc(roleOf(s, cur))} пише розповідь…`}</div>
            ${phoneControls(s, hostSkip(s, 'Далі →'))}`;
        } else tail = `<div class="r-hint">${mine ? 'Розкажи, а тоді натисни.' : TXT.listen}</div>
            ${phoneControls(s, mine ? btn('Я закінчив', 'data-rp="done"') : hostSkip(s, 'Далі →'))}`;
        return `${hud(`Сцена ${sc.i + 1}/${rp.nScenes}`, '', { rec: true, paused: s.paused })}${out(m)}${speaker || ''}${host}${tail}`;
      }
      case 'rpExtra': {
        const mine = cur === m.id;
        return `${hud('Додатковий раунд', `${s.idx + 1} / ${s.order.length}`, { rec: true, paused: s.paused })}${notice(s)}
          <div class="r-sp"><div class="r-pw">${pola(s, cur, { w: mine ? 96 : 130, h: mine ? 66 : 108, r: -4, meId: m.id })}</div><div style="min-width:0">${dymo(mine ? 'твій хід' : remote(s) ? 'зараз пише' : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, cur))}</div></div></div>
          ${paper('tack', `<div class="r-narr">${esc(quote(rp.extra.host))}</div>`, { r: 1, label: 'ведучий', labelTop: 4, st: 'margin-top:4px' })}
          ${out(m)}${remote(s) ? `<div class="r-hint">${mine ? 'Напиши в чаті, а тоді натисни.' : TXT.chat}</div>` : mine ? '' : `<div class="r-hint">${TXT.listen}</div>`}
          ${phoneControls(s, mine ? btn('Я закінчив', 'data-rp="done"') : hostSkip(s, 'Далі →'))}`;
      }
      case 'rpDiscuss':
        return `${hud('Перед арештом', 'усі разом', { rec: true, paused: s.paused })}${ransom('Обговорення', 30, 'margin-top:6px')}
          <div class="r-discuss-clock"><div class="r-clockbig"><span data-clock></span></div></div>
          ${discussPrompt()}
          <div class="r-hint r-center">${remote(s) ? `${TXT.chat} ` : ''}${TXT.vote}</div>
          ${s.amHost ? phoneControls(s, btn('До голосування', 'data-rp="next"')) : ''}`;
      case 'vote': {
        const head = hud('Арешт', `голосів: ${voteProgress(s)}`);
        const cands = R.candidates(s).filter(p => p.id !== m.id);
        if (!m.alive || !cands.length) return `${head}${notice(s)}<section class="r8-witness">${ransom('Арешт', 34, 'margin-top:8px')}<img class="r8-witness-mark" src="${A}fingerprint.webp" alt="">${out(m)}<div class="r-hint r-center">Голосують інші…</div></section>${foot(hostSkip(s))}`;
        return `${head}${notice(s)}${ransom('Кого арештувати?', 27, 'margin-top:4px')}
          <div class="r-hint r-center" style="margin-top:-4px">${TXT.vote}${s.need > 1 ? ' Цього разу арештують двох, за кого найбільше голосів.' : ''}</div>
          <div class="r-mono r-center">${m.vote ? `Твій голос: ${esc(dn(Pl(s, m.vote)))}. Можна змінити.` : 'Торкнись фото того, кого арештувати.'}</div>
          <div class="r-wall r-vote-wall">${cands.map((p, i) => `<button class="r-pw" data-vote="${p.id}" aria-pressed="${m.vote === p.id}">${pola(s, p.id, { w: 0, h: 0, r: tilt(i) })}${m.vote === p.id ? `<img class="r-cross" src="${A}crosshair.webp" alt="твій голос">` : ''}<span class="r-dymo blk r-role">${esc(roleOf(s, p.id))}</span></button>`).join('')}</div>
          ${foot(hostSkip(s))}`;
      }
      case 'voteResult': {
        const r = s.res || {}, outs = r.outs || [];
        const votes = voteRounds(r).map(([title, round]) => {
          const counts = Object.entries(round.counts || {}).filter(([, c]) => c).sort((a, b) => b[1] - a[1]);
          const lines = counts.map(([id, c]) => `<span class="r8-line"><span class="r8-who">${esc(dn(Pl(s, id)))}</span> <span class="r8-n">— ${c}</span></span>`).join('');
          return paper('crumple', `<div class="r-narr" style="font-size:16px">${lines || 'Голосів не було.'}</div>`, { r: -1.5, label: title, st: 'margin-top:14px;width:70%' });
        }).join('');
        return `${hud('Арешт', '')}${ransom(outs.length ? 'Арештовано' : 'Нікого', 32, 'margin-top:6px')}${R.autoExpulsion(s, 'r-hint r-center')}<section class="r8-arrest-docket${outs.length ? ' r8-with-portraits' : ''}">${outs.length ? `<div class="r8-arrest-portraits">${outs.map((id, i) => `<div class="r-pw">${pola(s, id, { w: 150, h: 120, r: tilt(i), meId: m.id })}</div>`).join('')}
          <div class="r-center" style="margin-top:12px">${outs.map(id => dymo(roleOf(s, id), 'blk')).join(' ')}</div></div>` : ''}<div class="r-arrest-votes">${votes}</div></section>
          ${foot(`<div class="r-hint" style="margin-bottom:14px">Хто це насправді — стане відомо далі.</div>${s.amHost ? btn('Далі', 'data-rp="next"') : ''}`)}`;
      }
      case 'guess':
        if (m.canGuess) return `${hud('Шанс убивці', '')}${ransom('Твій шанс', 34, 'margin-top:8px')}${arrestedPhotos(s)}
          ${paper('tack', `<div class="r-narr">Назви місце, де це сталося. Вгадаєш — перемога${many(s) ? ' для всіх убивць' : ''}. Помилишся — ${m.partnerIn ? 'вибуваєш' : 'програш'}. Можна не ризикувати.</div>`, { r: -1, st: 'margin-top:10px' })}
          <input class="r-input" id="txt" maxlength="${s.maxLen.guess}" placeholder="Місце…" autocomplete="off">
          ${btn('Ризикнути', 'id="send"')}<button class="r-link" data-rp="skip">Не ризикувати</button>${foot('')}`;
        if (m.isSpy) return `${hud('Шанс убивці', '')}${arrestedPhotos(s)}<div class="r-hint r-center">${m.guessed ? `Твоя здогадка: «${esc(m.guessed)}».` : m.skipped ? 'Твоє рішення: не ризикувати.' : 'Чекаємо…'}</div>`;
        return `${hud('Шанс убивці', '')}${out(m)}${ransom('Тиша', 40, 'margin-top:12px')}${arrestedPhotos(s)}<div class="r-hint r-center">${many(s) ? 'Убивці вирішують' : 'Убивця вирішує'}, чи називати місце…</div>${foot(hostSkip(s))}`;
      case 'verdict': {
        const author = esc(dn(Pl(s, s.guessBy)));
        if (m.isSpy) return `${hud('Здогадка', '')}<div class="r-grow"></div><div class="r-hint r-center">${s.guessBy === m.id ? 'Твоя здогадка' : author}: «${esc(s.guess)}». Мирні вирішують…</div>${foot('')}`;
        if (m.verdict != null) return `${hud('Здогадка', '')}<div class="r-grow"></div><div class="r-hint r-center">${author}: «${esc(s.guess)}». Твоє рішення: ${m.verdict ? 'зарахувати' : 'не зараховувати'}. Чекаємо інших…</div>${foot('')}`;
        return `${hud('Здогадка', '')}${ransom('Убивця каже', 30, 'margin-top:8px')}
          ${paper('tack', `<div class="r-narr" style="font-size:24px;text-align:center">${author}: «${esc(s.guess)}»</div><div class="r-remind">Правильне місце: ${esc(m.location)}</div>`, { r: -1, st: 'margin-top:12px' })}
          <div class="r-hint r-center" style="margin-top:6px">Чесно: це те саме місце?</div><div class="r-grow"></div>
          ${foot(`<div class="r-btns2">${btn('Так', 'data-verdict="1"')}${btn('Ні', 'data-verdict="0"')}</div>`)}`;
      }
      case 'end': {
        const e = s.end, spyWon = e.winner === 'spy', iWon = m.isSpy ? spyWon : !spyWon, ks = e.spyIds, mk = ks.length > 1;
        return `${hud(esc(e.location), '', { tools: false })}${ransom('Справу закрито', 28, 'margin-top:2px')}
          <section class="r8-final-hero${mk ? ' many' : ''}"><div class="r-center">${dymo(endTag(spyWon, mk), spyWon ? 'blk' : '', '--r:-1deg')} ${dymo(iWon ? 'ти переміг' : 'поразка', iWon ? '' : 'blk', '--r:2deg')}</div><div class="r-final-line"><div>${dymo(mk ? 'убивці' : 'убивця', '', '--r:-3deg')}
            <div class="r-wall" style="--c:${ks.length}">${finalPhotos(s, m.id)}</div></div>
            </div></section>
          ${paper('tall', `<div class="r-typed">${dropcap(rp.plan)}</div><div class="r-remind">${endExplanation(s, e)}</div>`, { r: -1, label: 'як було задумано', st: 'margin-top:8px' })}
          ${records(s)}
          ${foot(s.amHost ? `${btn('Нова справа', 'data-rp="start"')}<button class="r-ticket" data-rp="lobby">У лобі</button>` : `<div class="r-mono">${s.screenHost ? 'Веде екран. Чекаємо на нову справу.' : `Нову справу почне ${esc(hostName(s))}.`}</div>`)}`;
      }
    }
    return `${hud(caseL, '')}<div class="r-hint">Чекаємо…</div>`;
  }
  // імена по колу: хто вже назвався
  function nameQueue(s, m) {
    const named = s.named || {};
    return `<ol class="r-name-queue" aria-label="Черга імен">${s.order.map((id, i) => {
      const p = Pl(s, id), active = i === s.idx, name = named[id];
      const role = name ? roleOf(s, id) : '';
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
  const tvHomeLink = '<a class="r-ticket r-tv-home-link" href="/"><span class="r-arr" aria-hidden="true">←</span>На головну</a>';
  const tvPage = (header, body, actions = '') => `<div class="r-tv-page">${header}<div class="r-tv-scroll" tabindex="0">${body}</div>${actions ? `<div class="r-tv-footer">${actions}</div>` : ''}</div>`;
  const discussText = 'Коротко, всі разом: кого ви підозрюєте і чому? Потім — арешт.';
  const discussPrompt = () => paper('kraft', `<div class="r-narr">«${discussText}»</div>`, { label: 'ведучий' });
  function tv(s) {
    const rp = s.rp, cur = s.order ? s.order[s.idx] : null;
    const H = (l, r, rec) => `<div class="r-hud"><span>${rec ? '<span class="r-rec"></span>' : ''}<b>Справа «${esc(rp.title)}»</b> · тема: ${esc(s.theme)}</span><span class="r-tools"><span>${r || l}</span>${pausedLabel(s.paused)}${clock()}</span>${tvHomeLink}</div>`;
    const skip = (label = 'Далі без них →', wait = false) => s.amHost ? `<div class="r-actions">${btn(label, `data-host="next"${wait ? ' data-wait disabled' : ''}`)}</div>` : '';
    const ids = presentIds(s), done = new Set(s.done || []);
    const tvWall = ({ only = ids, height = only.length > 8 ? 68 : 98, mark = false, roles = false, cross = [] } = {}) => {
      const columns = Math.min(6, Math.max(4, Math.ceil(only.length / 2)));
      return `<div class="r-wall r-tv-roster" style="--c:${columns}">${only.map((id, i) => `<div class="r-pw">
        ${pola(s, id, { w: 0, h: height, r: tilt(i), off: !Pl(s, id).alive })}
        ${roles ? `<span class="r-dymo blk r-role">${esc(roleOf(s, id))}</span>` : ''}
        ${mark && done.has(id) ? `<img class="r-ok" src="${A}stamp.webp" alt="готово">` : ''}
        ${cross.includes(id) ? `<img class="r-cross" src="${A}crosshair.webp" alt="">` : ''}
      </div>`).join('')}</div>`;
    };
    switch (s.phase) {
      case 'rpIntro':
        return tvPage(H('Зачин'), `${ransom('Зачин', 60)}
          <div class="r-tv-intro">${paper('tack', `<div class="r-typed">${dropcap(rp.intro)}</div>`, { r: -1, label: 'для всіх' })}
          <p class="r-hint r-center">${remote(s) ? 'Прочитайте зачин.' : 'Прочитайте вголос, щоб чули всі.'}</p></div>`,
          s.amHost ? btn('Роздати посвідчення', 'data-host="next"') : '');
      case 'roles':
        return tvPage(H('Посвідчення', `прочитали ${doneOf(s, ids)}`), `${ransom('Посвідчення', 56)}
          <p class="r-hint r-tv-tip">Прочитайте посвідчення й досьє на телефонах. Не показуйте сусідам.</p>${tvWall({ mark: true })}`,
          s.amHost ? btn('Далі без них →', 'data-host="next"') : '');
      case 'names':
        return tvPage(H('Імена', `${Math.min(s.idx + 1, s.order.length)} / ${s.order.length}`),
          `${ransom('Імена', 56)}${nameQueue(s)}`,
          s.amHost ? btn('Наступний хід →', 'data-host="next"') : '');
      case 'namesReveal':
        return tvPage(H('Імена'), `${ransom('Хто тут зібрався', 56)}${tvWall({ roles: true })}`,
          s.amHost ? btn('До першої сцени', 'data-host="next"') : '');
      case 'rpScene': case 'rpExtra': {
        const extra = s.phase === 'rpExtra', sc = extra ? null : rp.scene, after = !extra && s.stage === 'after' && sc.after;
        const title = extra ? 'Додатковий раунд' : `Сцена ${sc.i + 1}/${rp.nScenes} · ${sc.title}`;
        if (after) lockAfter(s);
        if (extra) return tvPage(H(title, title, true), `${notice(s)}<div class="r-tv-columns r-tv-extra">
          <div>${pola(s, cur, { w: 230, h: 155, r: -3 })}<div class="r-who">${esc(roleOf(s, cur))}</div></div>
          <div>${paper('tack', `<div class="r-narr">${esc(quote(rp.extra.host))}</div>`, { label: 'ведучий' })}${remote(s) ? chatFeed(s, 5) : `<p class="r-hint">${TXT.listen}</p>`}</div>
          </div>`, timerControls(s, 'data-host') + (s.amHost ? btn('Далі →', 'data-host="next"') : ''));
        const nextR = !extra && !after && sc.group ? s.order.slice(s.idx + 1).map(id => roleOf(s, id)) : [];
        const who = after ? (sc.after.by || null) : cur;
        return `<img class="r-abs" src="${A}chalk.webp" alt="" style="left:500px;top:360px;width:520px;opacity:.22;transform:rotate(-12deg)">
          ${H(title, title, true)}
          ${who ? `<div class="r-abs r-turn-portrait" style="left:50px;top:96px;z-index:12">${pola(s, who, { w: 250, h: 200, r: -5 })}</div>
          <div class="r-abs r-turn-who" style="left:56px;top:440px;z-index:12;width:330px">${dymo(after ? 'ставить уточнення' : remote(s) ? (sc.text ? 'читаємо' : 'зараз пише') : 'зараз говорить')}<div class="r-who">${esc(roleOf(s, who))}</div>${nextR.length ? `<div class="r-next" style="font-size:15px">далі: ${nextR.map(esc).join(', ')}</div>` : ''}</div>` : ''}
 ${remote(s) && !after ? (sc.text.length > 600
            // довга розповідь: репліка ведучого рядком над текстом, уся площа — під розповідь
            ? `<div class="r-abs r-tv-story has-text r-tv-long"><section class="r-record r-tv-storybox"><p class="r-tv-hostline">${dymo('ведучий', 'blk')} ${esc(quote(sc.host))}</p><h2>Розповідь</h2><div class="r-story" data-turn="${esc(s.turnId || '')}">${esc(sc.text)}</div></section></div>`
            : `<div class="r-abs r-tv-story${sc.text ? ' has-text' : ''}">${paper('tack r8-story-slip', `<div class="r-narr">${esc(quote(sc.host))}</div>`, { r: 1, label: 'ведучий', labelTop: 4 })}
             ${sc.text ? `<section class="r-record r-tv-storybox"><h2>Розповідь</h2><div class="r-story" data-turn="${esc(s.turnId || '')}">${esc(sc.text)}</div></section>` : `<p class="r-hint">${esc(roleOf(s, cur))} пише розповідь…</p>`}</div>`)
          : paper('tack', `<div class="r-narr">${esc(quote(sc.host))}</div>`, { r: 1, label: 'ведучий', labelTop: 4, st: 'position:absolute;left:350px;top:90px;width:520px' })}
          ${remote(s) && !after ? '' : after ? paper('crumple', `<div class="r-narr" style="color:#5b120e">${esc(quote(sc.after.text))}</div>`, { r: 2, st: 'position:absolute;left:430px;top:380px;width:440px' }).replace('<div class="r-narr"', `${dymo('уточнення', '', 'top:-6px;left:14px;--r:-3deg')}<div class="r-narr"`) : `<div class="r-abs r-hint" style="left:380px;top:470px">${TXT.listen}</div>`}
          <img class="r-abs" src="${A}stamp.webp" alt="" style="right:40px;bottom:120px;width:130px;transform:rotate(12deg)">
          ${timerControls(s, 'data-host', true)}${skip('Далі →', !!after)}`;
      }
      case 'rpDiscuss':
        return tvPage(H('Перед арештом', 'усі разом', true), `<div class="r-tv-discuss">
          <div>${ransom('Обговорення', 38)}<p class="r-hint r-center">${TXT.vote}</p></div>
          <div class="r-clockbig"><span data-clock></span></div>
          <div class="r-record">${dymo('ведучий', 'blk')}<p class="r-hint">«${discussText}»</p></div></div>
          ${remote(s) ? chatFeed(s, 6) : ''}${tvWall({ roles: true, height: remote(s) ? 44 : 58, only: ids.filter(id => Pl(s, id).alive) })}`,
          timerControls(s, 'data-host') + (s.amHost ? btn('До голосування', 'data-host="next"') : ''));
      case 'vote': {
        const candidates = R.candidates(s).map(p => p.id);
        return tvPage(H('Арешт', `голосів: ${voteProgress(s)}`),
          `${ransom('Кого арештувати?', 46)}${notice(s)}
          <p class="r-hint r-tv-tip">${TXT.vote}${s.need > 1 ? ' Цього разу арештують двох.' : ''} Голосуйте на телефонах.</p>
          ${tvWall({ mark: true, roles: true, only: candidates })}`,
          s.amHost ? btn('Далі без них →', 'data-host="next"') : '');
      }
      case 'voteResult': {
        const r = s.res || {}, outs = r.outs || [];
        const votes = r.counts ? voteRounds(r).map(([title, round]) => `<h2>${title}</h2>${r.first && r.revote ? R.bars(s, { round, hideZero: true }) || '<p>Голосів не було.</p>' : R.bars(s)}`).join('') : '';
        return tvPage(H('Арешт'),
          `${ransom(outs.length ? 'Арештовано' : 'Нікого не арештували', 46)}
          ${R.autoExpulsion(s, 'r-hint r-tv-tip')}
          <p class="r-hint r-tv-tip">Хто це насправді — стане відомо далі.</p>
          <div class="r-tv-columns r-tv-tally">${tvWall({ roles: true, cross: outs, height: 56 })}
            ${votes ? `<section class="r-record">${votes}</section>` : ''}
          </div>`,
          s.amHost ? btn('Далі', 'data-host="next"') : '');
      }
      case 'guess':
        return tvPage(H('Шанс убивці'), `${ransom('Тиша в залі', 64)}
          <div class="r-tv-guess">${arrestedPhotos(s)}<div class="r-clockbig"><span data-clock></span></div></div>
          <p class="r-hint r-tv-tip">${many(s) ? 'Кожен із убивць може назвати місце. Хтось вгадає — вони перемогли. Хто помилиться — вибуває.' : 'Убивця може назвати місце. Вгадає — перемога. Помилиться — програш.'}</p>`,
          s.amHost ? btn('Далі без них →', 'data-host="next"') : '');
      case 'verdict':
        return `${H('Здогадка')}${ransom('Убивця каже', 56, 'position:absolute;left:0;right:0;top:120px')}
          ${paper('tack', `<div class="r-narr" style="font-size:40px;text-align:center">${esc(dn(Pl(s, s.guessBy)))}: «${esc(s.guess)}»</div>`, { r: -1, st: 'position:absolute;left:340px;top:230px;width:600px' })}
          <div class="r-abs r-hint" style="left:0;right:0;top:470px;text-align:center">Мирні вирішують на телефонах, чи це те саме місце.</div>`;
      case 'end': {
        const e = s.end, spyWon = e.winner === 'spy', ks = e.spyIds, mk = ks.length > 1;
        return tvPage(H('Фінал'),
          `${ransom('Справу закрито', 46)}<div class="r-tv-columns r-tv-final">
          <div><p>${dymo(endTag(spyWon, mk), spyWon ? 'blk' : '')}</p>${records(s)}<div class="r-wall" style="--c:${ks.length}">${finalPhotos(s)}</div></div>
          <div>${paper('tall', `<h2>Локація: ${esc(e.location)}</h2><div class="r-typed">${dropcap(rp.plan)}</div><div class="r-remind">${endExplanation(s, e)}</div>`, { label: 'як було задумано' })}</div></div>`,
          s.amHost ? `<button class="r-ticket" data-host="lobby">У лобі</button>${btn('Нова справа', 'data-host="start"')}` : '');
      }
    }
    return H('');
  }
  const endTag = (spyWon, mk) => (mk ? (spyWon ? 'убивці втекли' : 'убивць викрито') : (spyWon ? 'убивця втік' : 'убивцю викрито'));
  function endExplanation(s, e) {
    const reason = esc(reasonOf(s, e.reason));
    if (e.guesses?.length) {
      const lines = e.guesses.map(g => `${many(s) ? `${esc(roleOf(s, g.by))}: ` : ''}«${esc(g.text)}» — ${g.ok ? 'зараховано' : 'не зараховано'} (за: ${esc(g.yes)}, проти: ${esc(g.no)}).`);
      return [reason, ...lines].filter(Boolean).join('<br>');
    }
    if (!e.guess) return reason || (many(s) ? 'Убивці місце не називали.' : 'Убивця місце не називав.');
    const by = e.guessBy && many(s) ? ` (${esc(roleOf(s, e.guessBy))})` : '';
    const result = e.reason === 'guessed' ? 'Вгадав.' : 'Не вгадав.';
    return `Здогадка вбивці${by}: «${esc(e.guess)}». ${result}${['wrong', 'guessed'].includes(e.reason) ? '' : ' ' + reason}`;
  }
  const finalPhotos = (s, meId) => s.end.spyIds.map((id, i) => `<div class="r-pw">
    ${pola(s, id, { w: 0, h: 74, r: tilt(i), pin: false, meId })}<span class="r-dymo blk r-role">${esc(roleOf(s, id))}</span></div>`).join('');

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
  // розповідь на великому екрані: спершу зменшуємо шрифт, а якщо й так не влазить — повільно прокручуємо
  const storyObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => entries.forEach(e => fitStoryEl(e.target)));
  let storyRoll = { turn: '', pos: 0 };
  function fitStoryEl(el) {
    if (!el.isConnected) return storyObserver && storyObserver.unobserve(el);
    // лише зменшуємо: розмір паперу залежить від тексту; дуже довгий текст — дрібніше
    const min = el.textContent.length > 1200 ? 16 : 19;
    let f = parseFloat(el.style.fontSize) || 25;
    while (el.scrollHeight > el.clientHeight + 1 && f > min) { f -= 1; el.style.fontSize = f + 'px'; }
    if (el.scrollHeight <= el.clientHeight + 1 || el.dataset.roll) return;
    el.dataset.roll = '1';
    // прокрутка встигає показати весь текст до кінця ходу: швидкість — від залишку часу, не повільніше 20 px/с
    const TICK = 50, END = 4000;
    // перемальовування (хтось вийшов, пауза) не повертає текст на початок
    // позиція прив'язана до ходу: новий хід, навіть з таким самим текстом, починається зверху
    const turn = el.dataset.turn || el.textContent, same = storyRoll.turn === turn;
    let hold = same ? 0 : 20, atEnd = false, pos = same ? storyRoll.pos : 0;
    if (!same) storyRoll = { turn, pos: 0 };
    el.scrollTop = pos;
    const roll = setInterval(() => {
      if (!el.isConnected) return clearInterval(roll);
      const left = Timer.left();
      if (left == null && Timer.left({ showPaused: true }) != null) return;   // пауза: стоїмо разом із таймером
      if (hold > 0) { hold--; return; }
      if (atEnd) { atEnd = false; hold = 40; pos = 0; el.scrollTop = 0; storyRoll.pos = 0; return; }
      const rest = el.scrollHeight - el.clientHeight - pos;
      const ticks = left == null ? Infinity : Math.max(1, (left - END) / TICK);
      pos += Math.max(1, rest / ticks);
      el.scrollTop = pos; storyRoll.pos = pos;
      if (pos >= el.scrollHeight - el.clientHeight - 1) { atEnd = true; hold = 80; }
    }, TICK);
  }
  function fitStory(root) {
    root.querySelectorAll('.r-tv-story .r-story').forEach(el => { fitStoryEl(el); if (storyObserver) storyObserver.observe(el); });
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
    const go = () => { root.querySelectorAll('.r-card').forEach(drawCard); fitWho(root); fitStory(root); };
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
      el.innerHTML = `<button type="button" class="nt" aria-label="Мої нотатки"><span></span></button>
        <div class="nb"><div class="ttl"><span>мої нотатки</span><button type="button">згорнути ↓</button></div><textarea aria-label="Мої нотатки"></textarea></div>`;
      $('#main').after(el);
      const opener = el.querySelector('.nt');
      opener.onclick = () => { el.classList.add('open'); el.querySelector('textarea').focus(); };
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
    if (s.phase === 'end' && el.dataset.phase !== 'end') el.classList.remove('open');
    el.dataset.phase = s.phase;
    el.querySelector('textarea').placeholder = 'Що ти вже зрозумів про місце?';
    peek(el);
  }
  // згорнуті нотатки не показують тексту: його міг би прочитати сусід
  const peek = el => { el.querySelector('.nt span').textContent = 'нотатки…'; };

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
    const close = () => {
      o.remove();
      const button = opener.isConnected ? opener : $('#main [data-rp="dossier"]');
      button?.focus({ preventScroll: true });
    };
    o.querySelector('[data-x]').onclick = close;
    o.querySelector('[data-leave]').onclick = () => { close(); leave(); };
    o.onclick = e => { if (e.target === o) close(); };
    o.onkeydown = e => { if (e.key === 'Escape') close(); };
  }

  // ---------- лобі: перемикач режимів ----------
  // стартовий екран рольового режиму (макет «5 · Обкладинка» + кнопка й поле коду «Ж · крейда на асфальті»): ті самі id полів, що й у класичному
  const RULES = [
    ['fingerprint', 'Хто що знає', 'Мирні знають тему й місце, убивця — лише тему. 4–6 гравців — один убивця, 7–8 — двоє, 9–12 — троє.'],
    ['stamp', 'Посвідчення', 'Кожен отримує роль і таємне досьє. Тримай телефон так, щоб ніхто не бачив.'],
    ['magnifier-hand', 'Сцени', 'Ведучий кличе на розповідь. Говори так, щоб свої впізнали місце, а убивця — ні.'],
    ['handprint', 'Арешт', 'Обговорення й голосування. Після арешту кожен убивця може назвати місце: вгадав — його команда перемогла, помилився — вибуває. Далі додатковий раунд або фінал «як було задумано».'],
  ];
  const FLOW = 'Зачин → посвідчення → імена → сцени → обговорення → голосування → шанс убивці → додатковий раунд → «як було задумано»';
  const rulesCards = (head = true) => `<section class="r-rules" aria-label="Правила справи">
      ${head ? '<div class="r-rules-kicker">Правила справи</div><h2 class="r-rules-title">Як грати</h2>' : ''}
      <ol class="r-rules-list">${RULES.map(([ic, t, x], i) => `<li class="r-rule"><img class="r-rule-ic-${ic}" src="${A}${ic}.webp" alt=""><div><b>${i + 1} · ${t}</b><p>${x}</p></div></li>`).join('')}</ol>
      <p class="r-rules-flow">${FLOW}</p>
    </section>`;
  const rulesText = () => RULES.map(([, t, x], i) => `<p><b>${i + 1} · ${t}.</b> ${x}</p>`).join('') + `<p><b>Хід партії:</b> ${FLOW}.</p>`;
  const homeDetectives = () => `<div class="r-dets" aria-hidden="true"><img class="r-dets-lens" src="${A}magnifier-hand.webp" alt=""><img class="r-dets-a" src="${A}det-hamster.webp" alt=""><img class="r-dets-b" src="${A}det-doodle.webp" alt=""></div>`;
  const homeHook = () => `<p class="r-hook">Серед вас убивця.<br>Він знає тему, але не пам'ятає місця.</p>`;
  const homeMsg = msg => msg ? `<div class="r-center r-home-msg">${dymo(msg, '', '--r:-1deg')}</div>` : '';
  // кнопка «крейда на асфальті»: контур тіла, сліди черевиків, напис крейдою (рядки через \n)
  const chalkBtn = (label, attrs = '') => `<button class="r-chalk" ${attrs}><img class="r-chalk-body" src="${A}chalk.webp" alt=""><img class="r-chalk-boots" src="${A}boots-chalk.webp" alt=""><span>${esc(label).replace(/\n/g, '<br>')}</span></button>`;
  const codeRow = (button, label) => `<div class="r-chalkrow"><label class="r-chalk-field"><span>Код</span><input type="text" id="codeIn" maxlength="4" placeholder="_ _ _ _" autocomplete="off" autocapitalize="characters" aria-label="Код кімнати"></label><button class="r-chalk-go" id="${button}">${label}</button></div>`;
  const nameField = name => `<input type="text" id="nameIn" class="r-hname" maxlength="16" placeholder="${esc(egName('player'))}" aria-label="Твоє ім'я" value="${esc(name)}" autocomplete="off">`;
  const tvLink = '<a class="r-tvlink" href="/screen">Є ноутбук чи ТВ? Великий екран →</a>';
  // вкладки Класика/Рольовий сторінка ставить над екраном сама (спільні для обох стартів)
  function home(name, msg) {
    return `<div class="r-hcover">
        ${ransom('ШПИГУН', 46)}
        <div class="r-center r-hcover-plate">${dymo('рольова справа', '', '--r:-1deg')}</div>
        ${homeDetectives()}
        ${homeHook()}
      </div>
      ${homeMsg(msg)}
      <div class="r-foot nonote r-homeform">
        ${nameField(name)}
        ${chalkBtn('Відкрити\nсправу', 'id="createBtn"')}
        ${codeRow('joinBtn', 'Увійти')}
        ${tvLink}
      </div>
      <section class="myrooms r-myrooms" id="myrooms" hidden></section>
      ${rulesCards()}`;
  }
  // вхід за посиланням у рольову кімнату: бланк справи з кодом, ім'я крейдою і кнопка «Увійти»
  function join(code, name, msg) {
    return `${ransom('ШПИГУН', 46, 'margin-top:4px')}
      <div class="r-center" style="margin-top:-6px">${dymo('виклик у справу', 'blk', '--r:1.5deg')}</div>
      ${paper('kraft', `<div class="r-join-card"><span class="r-join-label">Код справи</span>${ransom(code, 50)}
        <img class="r-join-print" src="${A}fingerprint.webp" alt=""></div>`, { r: -1.2 })}
      ${homeMsg(msg)}
      <div class="r-foot nonote r-homeform r-joinform">
        ${nameField(name)}
        ${chalkBtn('Увійти', 'id="joinBtn"')}
        <button class="r-link" id="otherBtn">Інша кімната</button>
      </div>`;
  }
  // старт рольового на ноутбуці й великому екрані (макет 8): обкладинка ліворуч, поля й правила праворуч
  const homeCase = size => `<div class="r-tv-home-case r-hcover">${ransom('ШПИГУН', size)}
        <div class="r-center r-hcover-plate">${dymo('рольова справа', '', '--r:-1deg')}</div>
        ${homeDetectives()}
        ${homeHook()}
      </div>`;
  function wideHome(name, msg) {
    return tvPage('', `<div class="r-tv-home">
      ${homeCase(58)}
      <div class="r-tv-home-form">${homeMsg(msg)}${nameField(name)}${chalkBtn('Створити справу', 'id="createBtn"')}${codeRow('joinBtn', 'Увійти')}${tvLink}
        <section class="myrooms r-myrooms" id="myrooms" hidden></section>
        ${rulesCards(false)}
      </div>
    </div>`);
  }
  // сцена 1280×720 під вкладками: масштаб так, щоб вміст не заходив під вкладки й не виходив за низ
  function fitStart(stage) {
    if (!stage) return;
    const tabs = document.querySelector('.r8-home-tabs');
    const below = tabs ? tabs.getBoundingClientRect().bottom + 6 : 0;
    // реальна висота вмісту в одиницях сцени: повідомлення про помилку чи список кімнат можуть подовжити форму
    const now = stage.getBoundingClientRect(), k0 = now.width / 1280 || 1;
    let top = 92, bottom = 700;
    stage.querySelectorAll('.r-tv-home-case, .r-tv-home-form').forEach(el => {
      const r = el.getBoundingClientRect();
      top = Math.min(top, (r.top - now.top) / k0);
      bottom = Math.max(bottom, (r.bottom - now.top) / k0);
    });
    const H = bottom + 20;
    const k = Math.min(innerWidth / 1280, innerHeight / (H - top + 92), Math.max(0, innerHeight - below) / (H - top));
    stage.style.setProperty('--k', k);
    // верх вмісту — під вкладками, низ — не нижче краю вікна
    stage.style.top = Math.max(below + (360 - top) * k, Math.min(innerHeight / 2, innerHeight - (H - 360) * k)) + 'px';
  }
  // великий екран на вузькому вікні (телефон): звичайна одноколонкова розкладка, як старт телефона
  function screenHome(msg) {
    return `<div class="r-hcover">
        ${ransom('ШПИГУН', 46)}
        <div class="r-center r-hcover-plate">${dymo('рольова справа', '', '--r:-1deg')}</div>
        ${homeDetectives()}
        ${homeHook()}
      </div>
      ${ransom('Великий екран', 30)}
      <p class="r-hint r-center">Тут уся компанія бачить справу: QR для входу, сцени, підозрюваних і розв'язку. Грають усі з телефонів.</p>
      ${homeMsg(msg)}
      <div class="r-foot nonote r-homeform">
        ${chalkBtn('Нова справа —\nведучий цей екран', 'id="newBtn"')}
        ${codeRow('showBtn', 'Показати')}
        <a class="r-tvlink" href="/">← На головну</a>
      </div>
      ${rulesCards()}`;
  }
  // стартовий екран великого екрана в рольовому режимі: та сама обкладинка, у дві колонки
  function tvHome(msg) {
    return tvPage('', `<div class="r-tv-home">
      ${homeCase(58)}
      <div class="r-tv-home-form">
        ${ransom('Великий екран', 34)}
        <p class="r-hint r-center">Тут уся компанія бачить справу: QR для входу, сцени, підозрюваних і розв'язку. Грають усі з телефонів.</p>
        ${homeMsg(msg)}
        ${chalkBtn('Нова справа —\nведучий цей екран', 'id="newBtn"')}
        ${codeRow('showBtn', 'Показати')}
        <a class="r-tvlink" href="/">← На головну</a>
        ${rulesCards(false)}
      </div>
    </div>`);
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
    const formats = [[0, 'Поруч — уголос'], [1, 'На відстані — текстом']];
    const pace = paces.find(([value]) => value === s.settings.pace) || paces[1];
    const times = [['rpIntro', 'Зачин'], ['rpRoles', 'Посвідчення і досьє'], ['nameTurn', 'Ім’я персонажа'],
      ['rpTalk', 'Окрема розповідь'], ['rpGroupTalk', 'Групова сцена (на мовця)'], ['rpAfter', 'Уточнення'],
      ['rpDiscuss', 'Обговорення'], ['vote', 'Голосування'], ['guess', 'Шанс убивці'],
      ['verdict', 'Оцінка здогадки'], ['rpExtra', 'Додатковий раунд (на мовця)']];
    return `<details class="r-record r-lobby-setting" data-setting-group="Темп">
      <summary><span>Темп</span><small class="r-pace-current">${pace[1]}</small></summary>
      <div class="r-pace">${paces.map(([value, label]) => `<button class="r-ticket" aria-pressed="${pace[0] === value}" ${s.amHost ? `data-pace="${value}"` : 'disabled'}>${label}</button>`).join('')}</div>
    </details>
    <details class="r-record r-lobby-setting">
      <summary><span>Як граємо</span><small class="r-pace-current">${formats[remote(s) ? 1 : 0][1]}</small></summary>
      <div class="r-pace">${formats.map(([value, label]) => `<button class="r-ticket" aria-pressed="${(remote(s) ? 1 : 0) === value}" ${s.amHost ? `data-remote="${value}"` : 'disabled'}>${label}</button>`).join('')}</div>
      ${remote(s) ? '<p class="r-hint r-format-note">Розповіді в сценах пишуться в грі, а для розмов є чат. Голос — за бажанням у Discord чи Telegram.</p>' : ''}
    </details>
    ${s.rpTimes ? `<details class="r-record r-lobby-setting" data-setting-group="Час на кожен етап"><summary>Час на кожен етап</summary>
      <dl class="r-stage-times">${times.map(([key, label]) => `<div><dt>${label}</dt><dd>${fmtSec(s.rpTimes[key])}</dd></div>`).join('')}</dl>
    </details>` : ''}
    <details class="r-record r-lobby-setting r-lobby-rules" data-setting-group="Правила гри"><summary>Правила гри</summary>
      ${rulesText()}
    </details>`;
  }
  function lobbyColumns(s, m) {
    if (m) return 2;
    return Math.min(6, Math.max(2, Math.ceil(s.players.length / 2)));
  }
  const onlineCount = s => s.players.filter(p => p.online).length;
  function lobbyCard(s, p, i, m) {
    const self = p.id === m?.id, host = p.id === s.hostId;
    return `<div class="r-pw r-arrival${p.online ? '' : ' r-offl'}" style="--arrival:${Math.min(i, 5) * 24}ms"
        data-lobby-player="${p.id}" data-lobby-name="${esc(p.name)}">
      ${pola(s, p.id, { w: 0, h: m ? 76 : 98, r: tilt(i) / 2, pin: true })}
      <span class="r-offline" ${p.online ? 'hidden' : ''}>Поза мережею</span>
      ${self || host ? `<div class="r-lobby-badges"><span>${self && host ? 'Ти · ведучий' : self ? 'Ти' : 'Ведучий'}</span></div>` : ''}
      ${self ? `<button class="r-kick r-change-sil" data-lobby-sil="${silOf(s, p.id) % 6 + 1}" aria-label="Змінити силует" title="Інший силует">↻</button>` : ''}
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
    const hostLabel = root.querySelector('[data-r-evid-host]'), host = s.players.find(p => p.id === s.hostId);
    if (hostLabel && host && hostLabel.textContent !== host.name) hostLabel.textContent = host.name;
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
      if (host) host.textContent = hostName(s);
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
  // «Код справи»: чорний зім'ятий папір, код крейдою; QR у пакеті для речових доказів
  const inviteActions = '<div class="r-lrow r-evid-btns"><button class="r-chalk-go" id="shareBtn">Поділитися</button><button class="r-chalk-go" id="copyBtn">Скопіювати</button></div>';
  function lobbyInvite(s, link, actions = inviteActions) {
    const qr = qrSvg(link, { margin: 24, title: 'QR для входу в кімнату' });
    const host = s.hostId && s.players.find(p => p.id === s.hostId);
    return `<section class="r-lobby-qr r-evid" aria-label="Запрошення">
      <div class="r-evid-head">Код справи</div>
      <div class="r-evid-code" role="heading" aria-label="Код справи ${esc(s.code)}">${esc(s.code)}</div>
      <div class="r-evid-body">
        <div class="r-evid-bag"><i class="r-evid-zip" aria-hidden="true"></i>
          <div class="r-evid-tag" aria-hidden="true"><b>Речовий доказ</b><span>Справа №<i>${esc(s.code)}</i></span>${host ? `<span>Ведучий:<i data-r-evid-host>${esc(host.name)}</i></span>` : ''}</div>
          <div class="r-evid-note"><div class="r-lqr">${qr}</div></div>
        </div>
        <div class="r-evid-copy">
          <p class="r-evid-cap"><strong>Скануйте, щоб увійти</strong><span>Або введіть код справи в грі.</span>${s.screenHost ? '<span>Веде екран.</span>' : ''}</p>
          ${actions}
        </div>
      </div>
    </section>`;
  }
  function lobby(s, m, link) {
    return `<div class="r-lobby-header">${rpTabs(s)}${chatButton()}</div>
      ${notice(s)}
      ${lobbyInvite(s, link)}
      ${lobbyRoster(s, m)}
      <div class="r-lobby-start">${lobbyStart(s, 'data-rp') || `<div class="r-hint r-center">${s.screenHost ? 'Чекаємо на відкриття справи.' : `Чекаємо, поки <b data-r-lobby-waiting>${esc(hostName(s))}</b> відкриє справу.`}</div>`}</div>
      ${lobbySettings(s)}
      ${foot(records(s, true))}
      ${pageLinks(s, true)}`;
  }
  function tvLobby(s, link, extra = '') {
    return tvPage(`<div class="r-tv-head">${rpTabs(s)}${tvHomeLink}</div>`, `${notice(s)}<div class="r-tv-columns r-tv-lobby">
      <div class="r-tv-lobby-invite">${lobbyInvite(s, link, extra || inviteActions)}</div>
      <div>${ransom('Збір підозрюваних', 42)}${lobbyRoster(s)}<div class="r-tv-lobby-more">${lobbySettings(s)}${records(s, true)}</div></div>
      </div>`, soundLinks() + lobbyStart(s, 'data-host'));
  }
  // перемикач режимів на стартовому екрані (і в газеті, і в справі)
  function homeTabs(mode) {
    return `<div class="home-tabs r8-home-tabs" role="tablist">${[['classic', 'Класика'], ['roleplay', 'Рольовий']].map(([k, l]) => `<button role="tab" data-home="${k}" class="${mode === k ? 'on' : ''}" aria-selected="${mode === k}">${l}</button>`).join('')}</div>`;
  }
  function lobbyTabs(s) {
    const rp = s.settings.mode === 'roleplay', ed = s.amHost, [a, b] = s.rpRange || [4, 12], n = s.players.length;
    return `<div class="mode-tabs" role="tablist">${[['classic', 'Класика'], ['roleplay', 'Рольовий']].map(([k, l]) => `<button role="tab" class="opt-chip ${s.settings.mode === k || (!s.settings.mode && k === 'classic') ? 'on' : ''}" ${ed ? `data-mode="${k}"` : 'disabled'} aria-selected="${(s.settings.mode || 'classic') === k}">${l}</button>`).join('')}</div>
      ${rp ? `<p class="fine">Рольовий: серед вас убивця (з 7 гравців двоє, з 9 — троє) — він знає тему, але не пам'ятає місця. Кожен отримує роль і досьє, ведучий читає сцени. Сценарій під вашу кількість гравців: від ${a} до ${b}${n && (n < a || n > b) ? ` — <b class="acc">зараз ${n}</b>` : ''}.</p>` : ''}`;
  }

  function tvConfetti(stage) {
    if (!stage || !matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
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

  return { phone, tv, chatKey, mount, note, showDossier, bindCovers, runAction, runTurnAction, bindTvActions, bindSound, lobbyTabs, home, join, tvHome, screenHome, wideHome, fitStart, homeTabs, lobby, tvLobby, updateLobby, tvConfetti,
    stepOf: s => step.game === s.game && step.dossier, nextStep: s => { step = { game: s.game, dossier: true }; }, startOk };
})();
