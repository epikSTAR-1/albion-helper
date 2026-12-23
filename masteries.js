// Crafting masteries (Destiny Board). Albion Helper reads them from the game at login (destiny.js -> window.DESTINY);
// without the game they can be typed in Settings -> «Мастерки». Both are levels per board node, so one formula serves both:
// exact bonuses of every node come from the game's achievements.xml (destiny_nodes.js).
const MASTERY_KEY = 'ao_nodes';
let MANUAL = JSON.parse(localStorage.getItem(MASTERY_KEY) || 'null') || {};
const DCACHE = {};
const masteryLevels = () => window.DESTINY || MANUAL;
const boardNodes = () => typeof DESTINY_NODES === 'undefined' || !DESTINY_NODES ? {} : DESTINY_NODES;
const forgetMasteries = () => { for (const k in DCACHE) delete DCACHE[k] };

let NODE_RULES = null;
// focus efficiency and quality points of an item
function specOf(id) {
  if (DCACHE[id]) return DCACHE[id];
  NODE_RULES ??= Object.fromEntries(Object.entries(boardNodes()).map(([i, [, bs]]) => [i, bs.map(([kind, bonus, min, max, re]) => ({ kind, bonus, min, max, re: new RegExp(re) }))]));
  const base = id.replace(/@\d$/, ''), tier = +(id.match(/^T(\d)/) || [0, 0])[1];
  let fce = 0, q = 0;
  for (const [i, level] of Object.entries(masteryLevels())) {
    if (!level) continue;
    for (const r of NODE_RULES[i] || []) {
      if (tier < r.min || tier > r.max || !r.re.test(base)) continue;
      if (r.kind === 'f') fce += level * r.bonus * 100; else q += level * r.bonus;
    }
  }
  return DCACHE[id] = { fce, q };
}

const GROUP_UA = {
  SWORDS: 'Мечі', AXES: 'Сокири', MACES: 'Булави', HAMMERS: 'Молоти', KNUCKLES: 'Рукавиці', CROSSBOWS: 'Арбалети', BOWS: 'Луки', SPEARS: 'Списи',
  DAGGERS: 'Кинджали', QUARTERSTAFFS: 'Бойові посохи', NATURESTAFFS: 'Посохи природи', FIRESTAFFS: 'Вогняні посохи', HOLYSTAFFS: 'Святі посохи',
  ARCANESTAFFS: 'Таємні посохи', FROSTSTAFFS: 'Морозні посохи', CURSEDSTAFFS: 'Прокляті посохи', SHAPESHIFTER: 'Посохи перевертня',
  SHIELDS: 'Щити', BOOKS: 'Книги', TORCHES: 'Факели', BAG: 'Сумки', CAPE: 'Плащі',
  PLATE_HEADS: 'Латні шоломи', PLATE_ARMORS: 'Латна броня', PLATE_SHOES: 'Латні чоботи',
  LEATHER_HEADS: 'Шкіряні капюшони', LEATHER_ARMORS: 'Шкіряні куртки', LEATHER_SHOES: 'Шкіряні чоботи',
  CLOTH_HEADS: 'Тканинні капюшони', CLOTH_ARMORS: 'Мантії', CLOTH_SHOES: 'Сандалі',
  REFINE_ORE: 'Злитки', REFINE_WOOD: 'Дошки', REFINE_FIBER: 'Тканина', REFINE_HIDE: 'Шкіра', REFINE_ROCK: 'Блоки',
  ALCHEMIST: 'Зілля', COOK: 'Їжа', TOOLS: 'Інструменти збирачів', TOOL_SIEGEHAMMER: 'Облогові знаряддя', TOOL_TRACKING: 'Вистежування'
};
const ownRule = bs => bs.find(b => b[0] === 'f' && b[1] >= 2.5); // the big bonus: this node belongs to one particular item
let BASE_IDS = null;
function idsOf(rule) {
  BASE_IDS ??= [...new Set(Object.keys(RECIPES).map(id => id.replace(/@\d$/, '')))].sort();
  const re = new RegExp(rule[4]);
  return BASE_IDS.filter(id => +id[1] >= rule[2] && +id[1] <= rule[3] && re.test(id));
}
// board nodes as {name, master: node of the whole line, items: [{node, ids, label}]}
let GROUPS = null;
function masteryGroups() {
  if (GROUPS) return GROUPS;
  const map = new Map(); let line = '';
  for (const [node, [raw, bs]] of Object.entries(boardNodes())) {
    const name = raw.replace(/^(CRAFT|FARM)_/, ''), own = ownRule(bs);
    if (!own) line = name;
    const key = /^REFINE_/.test(name) ? name.replace(/_T\d$/, '') : /^TOOL_(AXE|FISHINGROD|HAMMER|KNIFE|PICK|SICKLE)/.test(name) ? 'TOOLS' : line;
    if (!map.has(key)) map.set(key, { name: GROUP_UA[key] || key, master: null, items: [] });
    const g = map.get(key);
    if (!own) { g.master = node; continue }
    const ids = idsOf(own); if (!ids.length) continue;
    const kind = /^COOK_(.)(.*)/.exec(name); // one cooking node covers a whole kind of dishes
    g.items.push({ node, ids, label: /^REFINE_/.test(name) ? name.slice(-2) : kind ? kind[1] + kind[2].toLowerCase() : null });
  }
  return GROUPS = [...map.values()];
}

// up to 1.1 levels were typed in the crafting table, per item kind
function importOldMasteries() {
  const old = JSON.parse(localStorage.getItem('ao_specs') || 'null');
  if (!old || localStorage.getItem(MASTERY_KEY)) return;
  const itemKey = id => id.replace(/^T\d_/, '').replace(/_LEVEL\d$/, '');
  for (const g of masteryGroups()) for (const it of g.items) {
    const id = it.ids[0], level = old.items[itemKey(id)], line = old.trees[RECIPES[id][5]];
    if (level) MANUAL[it.node] = level;
    if (line && g.master) MANUAL[g.master] = line;
  }
  localStorage.setItem(MASTERY_KEY, JSON.stringify(MANUAL));
  localStorage.removeItem('ao_specs');
}

async function renderMasteries() {
  const auto = !!window.DESTINY, L = masteryLevels(), names = await items().catch(() => ({}));
  $('mastNote').textContent = auto
    ? `Прочитано з гри: ${window.DESTINY_T || ''}. Вписувати нічого не треба: рівні оновлюються щоразу, коли заходиш у гру.`
    : 'Зайди в гру, поки програма працює, і мастерки прочитаються самі. Або впиши рівні з дошки долі вручну.';
  const plain = id => (names[id] || id).replace(/^(\w+'s|Minor|Major) /, '');
  const cell = (node, max) => auto ? `<b class="${L[node] ? '' : 'dim'}">${L[node] || 0}</b>`
    : `<input type="number" data-node="${node}" data-max="${max}" value="${L[node] || ''}" placeholder="0" min="0" max="${max}">`;
  // shown next to the line: its mastery; lines without one show their best item
  const shown = g => +(g.master ? L[g.master] : Math.max(...g.items.map(x => L[x.node] || 0))) || 0;
  const opened = new Set([...document.querySelectorAll('#mastList details[open]')].map(d => d.dataset.g));
  $('mastList').innerHTML = masteryGroups().map(g => [g, shown(g)]).sort((a, b) => b[1] - a[1]).map(([g, level]) => {
    return `<details data-g="${g.name}" ${opened.has(g.name) ? 'open' : ''}><summary><span>${g.name}</span><b class="${level ? 'good' : 'dim'}">${level}</b></summary>
      ${g.master ? `<div><span>Уся гілка</span>${cell(g.master, 100)}</div>` : ''}
      ${g.items.map(x => `<div><span title="${x.ids.slice(0, 12).map(plain).filter((n, i, a) => a.indexOf(n) === i).join(', ').replace(/"/g, '&quot;')}">${x.label || plain(x.ids[0])}</span>${cell(x.node, 120)}</div>`).join('')}</details>`;
  }).join('');
}

function showSettingsPage(page) {
  for (const b of $('setPages').children) b.classList.toggle('on', b.dataset.page === page);
  $('setMain').hidden = page !== 'main'; $('setMast').hidden = page !== 'mast';
  if (page === 'mast') renderMasteries();
}

function initMasteries() {
  importOldMasteries();
  $('setPages').onclick = e => { const b = e.target.closest('[data-page]'); if (b) showSettingsPage(b.dataset.page) };
  $('mastList').addEventListener('change', e => {
    const i = e.target, node = i.dataset.node; if (!node) return;
    const level = Math.max(0, Math.min(+i.dataset.max, Math.round(+i.value) || 0));
    i.value = level || '';
    if (level) MANUAL[node] = level; else delete MANUAL[node];
    localStorage.setItem(MASTERY_KEY, JSON.stringify(MANUAL));
    forgetMasteries();
  });
}
