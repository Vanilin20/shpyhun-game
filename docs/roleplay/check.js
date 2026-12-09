// Формальна перевірка сценаріїв рольового режиму за docs/roleplay/format.md.
// Запуск: node docs/roleplay/check.js docs/roleplay/examples/*.md
// Ловить лише формальні помилки. Зміст (рольові вставки, питання про інших,
// конкретика, що палить місце) перевіряється вручну з прикладом і format.md.
const fs = require('fs');
const path = require('path');

const dataSrc = fs.readFileSync(path.join(__dirname, '..', '..', 'data.js'), 'utf8');
const THEMES = eval('(' + dataSrc.match(/const THEMES = (\{[\s\S]*?\n\});/)[1] + ')');

const BLOT = '▓▓▓▓';
const sentences = (s) => (s.match(/[.!?…]+(?=\s|$|»|\*)/g) || []).length;
// Корені слів назви локації (перші 5 літер слів від 4 літер), щоб ловити й відмінки.
const stems = (loc) => loc.toLowerCase().split(/[\s'’-]+/).filter((w) => w.length >= 4).map((w) => w.slice(0, Math.min(5, w.length - 1)));

let problems = 0;
const err = (file, id, msg) => { problems++; console.log(`✗ ${path.basename(file)} ${id}: ${msg}`); };

for (const file of process.argv.slice(2)) {
  const text = fs.readFileSync(file, 'utf8');
  const parts = text.split(/\n(?=## \d+-\d+ · )/).filter((p) => /^## \d+-\d+ · /.test(p));
  if (!parts.length) err(file, '-', 'немає жодного сценарію (заголовок «## N-NN · «Назва»»)');

  for (const sc of parts) {
    const id = sc.match(/^## (\d+-\d+)/)[1];
    const players = Number(id.split('-')[0]);
    const field = (name) => { const m = sc.match(new RegExp(`- \\*\\*${name}:\\*\\* (.+)`)); return m ? m[1].trim() : null; };

    const theme = field('Тема'), loc = field('Локація'), zachin = field('Зачин');
    const killerField = field('Ролі злочинців') || field('Роль злочинця');
    const killers = killerField ? killerField.split(/,\s*/) : [];
    // кількість убивць як шпигунів у класиці: 1, з 7 гравців 2, з 9 гравців 3
    const need = players >= 9 ? 3 : players >= 7 ? 2 : 1;
    for (const [n, v] of [['Тема', theme], ['Локація', loc], ['Зачин', zachin], [need > 1 ? 'Ролі злочинців' : 'Роль злочинця', killerField]]) if (!v) err(file, id, `немає поля «${n}»`);
    if (killerField && killers.length !== need) err(file, id, `злочинців ${killers.length}, а на ${players} гравців треба ${need}`);
    if (need > 1 && !field('Ролі злочинців')) err(file, id, 'поле має називатися «Ролі злочинців»');
    if (theme && !THEMES[theme]) err(file, id, `тема «${theme}» не з класики (data.js)`);
    if (theme && loc && THEMES[theme] && !THEMES[theme].includes(loc)) err(file, id, `локація «${loc}» не з теми «${theme}» у data.js`);

    // Ролі з таблиці
    const roles = [...sc.matchAll(/^\| ([^|]+?) \| [^|]+ \|$/gm)].map((m) => m[1].trim()).filter((r) => r !== 'Роль' && !/^-+$/.test(r));
    if (roles.length !== players) err(file, id, `ролей у таблиці ${roles.length}, а гравців ${players}`);
    for (const k of killers) if (!roles.includes(k)) err(file, id, `роль злочинця «${k}» немає в таблиці ролей`);

    // Досьє й легенда
    for (const role of roles) {
      const isKiller = killers.includes(role);
      const head = isKiller ? `**${role} — легенда злочинця.**` : `**${role}.**`;
      const line = sc.split('\n').find((l) => l.startsWith(head));
      if (!line) { err(file, id, `немає ${isKiller ? 'легенди' : 'досьє'} для ролі «${role}»`); continue; }
      const body = line.slice(head.length);
      const blots = body.split(BLOT).length - 1;
      const n = sentences(body);
      if (n > 6) err(file, id, `«${role}»: ${n} речень (максимум 6)`);
      if (isKiller && blots) err(file, id, `легенда «${role}» має плями (не можна)`);
      if (!isKiller && (blots < 1 || blots > 3)) err(file, id, `досьє «${role}»: плям ${blots} (треба 1–3)`);
    }

    // Обов'язкові частини
    for (const part of ['Хід гри', 'Голосування', 'Додатковий раунд', 'Як було задумано']) if (!sc.includes(part)) err(file, id, `немає частини «${part}»`);
    // скільки голосувань: з одним убивцею 2, з кількома 3; перед кожним повторним — свій додатковий раунд
    const extras = (sc.match(/^\*\*Додатковий раунд[^·*]*· /gm) || []).length;
    if (extras !== (need > 1 ? 2 : 1)) err(file, id, `додаткових раундів ${extras}, а треба ${need > 1 ? 2 : 1}`);

    // Назва локації не має траплятися там, що бачить злочинець або ведучий
    if (loc) {
      const st = stems(loc);
      const legend = sc.split('\n').filter((l) => killers.some((k) => l.startsWith(`**${k} — легенда злочинця.**`))).join(' ');
      const host = sc.split('\n').filter((l) => l.startsWith('Ведучий:') || l.startsWith('Після')).join(' ');
      const title = sc.split('\n')[0];
      for (const [where, t] of [['назві', title], ['зачині', zachin || ''], ['легенді', legend], ['репліках ведучого', host]]) {
        const low = t.toLowerCase();
        const hit = st.find((s) => low.includes(s));
        if (hit) err(file, id, `у ${where} є слово, схоже на локацію «${loc}» («${hit}…»)`);
      }
    }
  }
}

console.log(problems ? `\nЗнайдено проблем: ${problems}` : 'Усе гаразд: формальних проблем не знайдено.');
process.exit(problems ? 1 : 0);
