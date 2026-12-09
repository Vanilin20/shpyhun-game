// Збирає ігрові сценарії з docs/roleplay/pool/*.md у roleplay-data.js (його читає сервер).
// Запуск: node docs/roleplay/build.js
// Хто говорить у кожній сцені, скрипт визначає з опису сцени й реплік ведучого.
// Якщо визначити не вдалося однозначно, сцени задано вручну в SPEAKERS нижче.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const { THEMES } = require(path.join(ROOT, 'data.js'));
const POOL = path.join(__dirname, 'pool');

// Сцени, де мовців задано вручну: номери ролей з таблиці (з нуля), по сценах.
const SPEAKERS = {
  '5-01': [[0], [1], [2], [3], [4]],
  '6-03': [[0], [1, 2], [3], [4], [5]],
  '9-02': [[0, 1], [2, 3], [4], [5, 6, 7], [8]],
  '9-03': [[0, 1, 2], [3, 4, 5], [6], [7, 8]],
  '10-01': [[0, 1], [2, 3, 4], [5], [6, 7, 8], [9]],
  '11-03': [[0, 1, 2], [3, 4, 5], [6], [7], [8, 9, 10]],
  '12-01': [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9, 10, 11]],
  '12-02': [[0, 1], [2, 3], [4, 5, 6], [7], [8, 9, 10], [11]],
};
// як ведучий звертається до ролі інакше, ніж вона названа
const ALIAS = { 'судмедексперт': ['лікар', 'доктор', 'судмедексперт'] };

const words = s => s.toLowerCase().replace(/[«»"“”*.,:;!?()—–]/g, ' ').split(/\s+/).filter(w => w.length >= 4);
const common = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };
const unq = s => s.trim().replace(/^\*«?|»?\*$/g, '').replace(/^«|»$/g, '').trim();

// які ролі згадано в тексті (найдовший спільний початок слова з назвою ролі)
function mentioned(text, keys) {
  const hit = new Set();
  for (const w of words(text)) {
    let best = 0, who = [];
    keys.forEach((ks, i) => {
      for (const k of ks) {
        const c = common(w, k), need = Math.max(4, Math.min(k.length, w.length) - 3);
        if (c < need) continue;
        if (c > best) { best = c; who = [i]; } else if (c === best && !who.includes(i)) who.push(i);
      }
    });
    who.forEach(i => hit.add(i));
  }
  return [...hit].sort((a, b) => a - b);
}
// хто ставить уточнення: перше слово репліки — звертання
function asker(text, keys) {
  const w = words(text)[0] || '';
  let best = 0, who = [];
  keys.forEach((ks, i) => { for (const k of ks) { const c = common(w, k); if (c < 4) continue; if (c > best) { best = c; who = [i]; } else if (c === best && !who.includes(i)) who.push(i); } });
  return who.length === 1 ? who[0] : null;
}

const out = [], problems = [];
for (const f of fs.readdirSync(POOL).filter(f => f.endsWith('.md')).sort()) {
  const text = fs.readFileSync(path.join(POOL, f), 'utf8');
  for (const sc of text.split(/\n(?=## \d+-\d+ · )/).filter(p => /^## \d+-\d+ · /.test(p))) {
    const head = sc.match(/^## (\d+-\d+) · «(.+?)»/);
    const id = head[1], title = head[2], players = +id.split('-')[0];
    const field = name => { const m = sc.match(new RegExp(`- \\*\\*${name}:\\*\\* (.+)`)); return m ? m[1].trim() : ''; };
    const theme = field('Тема'), location = field('Локація'), intro = unq(field('Зачин'));
    const killers = (field('Ролі злочинців') || field('Роль злочинця')).split(/,\s*/).filter(Boolean);
    const roles = [...sc.matchAll(/^\| ([^|]+?) \| [^|]+ \|$/gm)].map(m => m[1].trim()).filter(r => r !== 'Роль' && !/^-+$/.test(r));
    const keys = roles.map(r => ALIAS[r.toLowerCase()] || [r.toLowerCase().split(/\s+/)[0]]);
    const bad = msg => problems.push(`${id}: ${msg}`);
    if (!THEMES[theme] || !THEMES[theme].includes(location)) bad('тема чи локація не з класики');
    if (roles.length !== players) bad('кількість ролей');
    if (!killers.length || killers.some(k => !roles.includes(k))) bad('роль злочинця');
    if (killers.length !== (players >= 9 ? 3 : players >= 7 ? 2 : 1)) bad('кількість злочинців');

    const dossier = {};
    for (const r of roles) {
      const h = killers.includes(r) ? `**${r} — легенда злочинця.**` : `**${r}.**`;
      const line = sc.split('\n').find(l => l.startsWith(h));
      if (!line) bad(`немає досьє «${r}»`); else dossier[r] = line.slice(h.length).trim();
    }

    const game = (sc.split('### Хід гри')[1] || '');
    const [scenesPart, rest] = game.split(/\n\*\*Голосування\.?\*\*/);
    const host = s => { const m = s.match(/^Ведучий: (.+)$/m); return m ? unq(m[1]) : ''; };
    const after = s => { const m = s.match(/^Після [^:]*: (.+)$/m); return m ? unq(m[1]) : ''; };
    const blocks = scenesPart.split(/\n(?=\*\*\d+ · )/).slice(1);
    const manual = SPEAKERS[id];
    const scenes = blocks.map((b, i) => {
      const t = b.match(/^\*\*\d+ · (.+?)\.?\*\*/)[1];
      const lines = b.split('\n').filter(l => !/^Після/.test(l)).join(' ');
      const who = manual ? manual[i] : mentioned(lines, keys);
      const a = after(b);
      return { title: t, host: host(b), speakers: (who || []).map(k => roles[k]), after: a ? { text: a, by: (k => (k == null ? null : roles[k]))(asker(a, keys)) } : null };
    });
    const all = scenes.flatMap(s => s.speakers);
    if (all.length !== roles.length || roles.some(r => all.filter(x => x === r).length !== 1)) bad('мовці в сценах не збігаються з ролями — допиши в SPEAKERS');
    // додаткові раунди: перед другим голосуванням, а з кількома вбивцями — ще й перед третім
    const extras = [...(rest || '').matchAll(/\*\*Додатковий раунд[^·*]*· (.+?)\.\*\*[\s\S]*?^Ведучий: (.+)$/gm)].map(m => ({ title: m[1], host: unq(m[2]) }));
    if (extras.length !== (killers.length > 1 ? 2 : 1)) bad('кількість додаткових раундів');
    const plan = ((rest || '').match(/^\*\*Як було задумано\.\*\* (.+)$/m) || [])[1] || '';
    if (!plan) bad('немає «Як було задумано»');
    out.push({ id, title, players, theme, location, intro, killers, roles, dossier, scenes, extras, plan });
  }
}

if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
const body = `// Згенеровано з docs/roleplay/pool/*.md скриптом docs/roleplay/build.js. Не редагуй вручну.\nmodule.exports = ${JSON.stringify(out, null, 1)};\n`;
fs.writeFileSync(path.join(ROOT, 'roleplay-data.js'), body);
const by = {};
for (const s of out) by[s.players] = (by[s.players] || 0) + 1;
console.log(`Сценаріїв: ${out.length} (${Object.entries(by).map(([n, c]) => `${n} гр.: ${c}`).join(', ')}). Уточнень без автора: ${out.flatMap(s => s.scenes).filter(s => s.after && !s.after.by).length}.`);
