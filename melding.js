// Artifact Foundry: 50 fragments turn into one random artifact of the chosen class. Is the gamble worth it at today's prices?
// Pools and equal odds come from the game's own MELD_* loot tables (gamedata.js), the same for every tier.
const MELD_FRAGMENTS = 50, MELD_CLASS = { WARRIOR: 'Воїн', MAGE: 'Маг', HUNTER: 'Мисливець', ALL: 'Будь-який' };
const meldPool = (kind, cls) => cls === 'ALL' ? Object.values(MELD[kind]).flat() : MELD[kind][cls];

/** Chance that n melds together bring back at least their cost. */
function winChance(values, cost, n) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (n === 1) return values.filter(v => v >= cost).length / values.length;
  if (n > 60) {
    const sd = Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / values.length / n), z = sd ? (mean - cost) / sd : mean >= cost ? 9 : -9;
    return 1 / (1 + Math.exp(-1.702 * z)); // logistic curve, within 1 % of the normal one
  }
  const RUNS = 3000;
  let seed = 7, won = 0; // fixed seed: the same prices always give the same answer
  const pick = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return values[Math.floor(seed / 4294967296 * values.length)] };
  for (let r = 0; r < RUNS; r++) { let sum = 0; for (let i = 0; i < n; i++) sum += pick(); if (sum >= n * cost) won++ }
  return won / RUNS;
}

let resM = [], sortM = { k: 'exp', d: -1 };
async function runMeld(c) {
  if (!c.mlTiers.length || !c.mlKinds.length) throw Error('Оберіть тір і вид уламків');
  const names = await items(), tax = taxOf(c), fresh = d => ageH(d) <= c.maxAge;
  const frags = [4, 5, 6, 7, 8].flatMap(t => Object.keys(MELD).map(k => `T${t}_${k}`));
  const arts = c.mlTiers.flatMap(t => c.mlKinds.flatMap(k => meldPool(k, 'ALL').map(a => `T${t}_ARTEFACT_${a}`)));
  const P = await priceBook([...frags, ...arts], CITIES, '&qualities=1', note(c,'Ціни уламків і артефактів'), 0, 2);
  const hist = digestHistory(await fetchAll('history', arts, '.json?locations=' + cityList + '&qualities=1&time-scale=24', note(c,'Обсяги продажів'), 1, 2));

  // a fragment is bought, or transmuted at the same foundry from cheaper ones
  const memo = {};
  const fragment = id => {
    if (id in memo) return memo[id];
    let best = cheapest(P[id]?.[1], CITIES, fresh);
    for (const [amt, silver, mats] of recipesOf(id)) {
      const parts = mats.map(([m, n]) => ({ m, n, f: frags.includes(m) ? fragment(m) : null }));
      if (parts.some(x => !x.f)) continue;
      const p = (silver + parts.reduce((s, x) => s + x.n * x.f.p, 0)) / amt;
      if (!best || p < best.p) best = { p, city: parts[0].f.city, age: parts[0].f.age, from: parts[0].m };
    }
    return memo[id] = best;
  };
  // no fresh price: the weekly average of the city that sells it most; never sold at all: nothing
  const usual = id => {
    const best = CITIES.map(city => ({ city, ...hist[id]?.[1]?.[city] })).filter(x => x.day > 0 && x.avg).sort((a, b) => b.day - a.day)[0];
    return best && { city: best.city, vol: best.day, best: best.avg * (1 - tax - SETUP), how: 'so' };
  };
  const res = [];
  for (const t of c.mlTiers) for (const kind of c.mlKinds) {
    const id = `T${t}_${kind}`, f = fragment(id);
    if (!f) continue;
    const cost = f.p * MELD_FRAGMENTS;
    for (const cls of Object.keys(MELD_CLASS)) {
      // an artifact without any sales counts as nothing, so the average is never too rosy
      const list = meldPool(kind, cls).map(a => {
        const aid = `T${t}_ARTEFACT_${a}`, s = bestSale(P[aid]?.[1], hist[aid]?.[1], CITIES, tax, fresh) || usual(aid);
        return { name: names[aid] || aid, net: !s ? 0 : s.vol == null ? s.fs ?? 0 : s.best, city: s?.city, vol: s?.vol ?? 0, age: s?.age, capped: s?.how === 'so' && s.capped };
      }).sort((a, b) => b.net - a.net);
      const sold = list.filter(x => x.net > 0);
      if (!sold.length) continue;
      const values = list.map(x => x.net), avg = values.reduce((a, b) => a + b, 0) / values.length, profit = avg - cost, roi = profit / cost * 100;
      const vol = list.map(x => x.vol).sort((a, b) => a - b)[Math.floor(list.length / 2)];
      const qty = Math.max(1, Math.floor(Math.min(c.lim / cost, list.length * vol * 0.25)));
      const ages = sold.map(x => x.age ?? c.maxAge).sort((a, b) => a - b);
      res.push(rate({ id, name: names[id] || id, tier: t + '.0', cls: MELD_CLASS[cls], cost, from: f.from && (names[f.from] || f.from), each: f.p, buyCity: f.city, avg, profit, roi, one: winChance(values, cost, 1), many: winChance(values, cost, qty), list, none: list.length - sold.length, top: list[0], vol, qty, exp: qty * profit },
        { ages: [f.age, ages[Math.floor(ages.length / 2)]], vol, sell: null, buy: null, capped: sold.filter(x => x.capped).length > sold.length / 2, roi, waits: true }));
    }
  }
  const { rows, hidden } = trusted(res, c.minTrust);
  resM = rows; renderM();
  return `Вигідних варіантів: ${rows.filter(d => d.profit > 0).length} з ${res.length}.` + hiddenTxt(hidden);
}
const COLS_M = [['name', 'Уламки', 'l'], ['tier', 'Тір'], ['cls', 'Клас', 'l'], ['exp', 'Прибуток'], ['cost', 'Одна спроба коштує'], ['avg', 'У середньому отримаєш'], ['profit', 'Прибуток за спробу'], ['roi', 'Прибуток %'], ['one', 'Шанс окупити одну'], ['top', 'Найдорожчий', 'l'], ['vol', 'Продажів/день'], ['trust', 'Надійність'], ['qty', 'Спроб'], ['many', 'Шанс бути в плюсі']];
function renderM() {
  const pct = v => `${Math.round(v * 100)} %`, cls = v => v >= 0.7 ? 'good' : v >= 0.45 ? 'warn' : 'bad';
  $('rowsM').innerHTML = sorted(resM, sortM).map(d => `<tr>
    ${nameCell(d)}<td>${d.tier}</td><td class="l" style="white-space:nowrap">${d.cls}<br><span class="tag">артефактів: ${d.list.length}</span></td><td class="${goodBad(d.exp)}"><b>${plus(d.exp)}</b></td>
    <td>${fmt(d.cost)}<br><span class="tag">${d.from ? `переробити з ${d.from}` : `${d.buyCity}, по ${fmt(d.each)}`}</span></td>
    <td title="${d.list.map(x => `${x.name}: ${x.net ? `${fmt(x.net)} (${x.city})` : 'немає ні ціни, ні продажів'}`).join('\n').replace(/"/g, '&quot;')}" style="cursor:help">${fmt(d.avg)}<br><span class="tag ${d.none ? 'warn' : ''}">${d.none ? `без ціни: ${d.none}` : 'наведи — усі артефакти'}</span></td>
    <td class="${goodBad(d.profit)}">${plus(d.profit)}</td><td class="${d.roi > 0 ? roiCls(d.roi) : 'bad'}">${Math.round(d.roi)}</td><td class="${cls(d.one)}">${pct(d.one)}</td>
    <td class="l">${d.top.name}<br><span class="tag">${fmt(d.top.net)} · ${d.top.city}</span></td>
    <td class="${d.vol < 3 ? 'warn' : ''}">${volTxt(d.vol)}</td>${trustCell(d)}<td>${fmt(d.qty)}</td><td class="${cls(d.many)}">${pct(d.many)}</td></tr>`).join('');
  markSort('headM', sortM);
}
function initMeld() { head('headM', COLS_M, sortM, renderM) }
