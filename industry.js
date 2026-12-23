// Making things instead of carrying them: salads and own bank for crafting, refining, enchanting, island farming.
// Game numbers live in gamedata.js; prices, sorting and table helpers come from the page.

// ---------- recipes ----------
/** Every way to make an item: [amount, silver, [[material, count, returnable]], focus]. The game lists some alternatives, e.g. a faction heart instead of one raw resource. */
const recipesOf = id => { const r = RECIPES[id]; return r ? [[r[0], r[1], r[2], r[4]], ...(r[8] || [])] : [] };
/** What the station takes for one craft: item value x 0.1125 nutrition, priced per 100. */
const stationFee = (id, amt, per100) => RECIPES[id][7] * amt * 0.1125 * per100 / 100;
const ALT_TAG = '<br><span class="tag good" title="У цієї речі кілька рецептів, тут узято найдешевший за сьогоднішніми цінами">дешевший рецепт</span>';

// ---------- shared price helpers ----------
/** id -> quality -> city -> price row */
async function priceBook(ids, places, suffix, label, from, total) {
  const P = {};
  for (const p of await fetchAll('prices', ids, `.json?locations=${places.map(encodeURIComponent).join(',')}${suffix}`, label, from, total)) ((P[p.item_id] ??= {})[p.quality] ??= {})[p.city] = p;
  return P;
}
/** Cheapest fresh seller among the places. */
function cheapest(rows, places, fresh) {
  let best = null;
  for (const city of places) {
    const r = rows?.[city];
    if (r?.sell_price_min && fresh(r.sell_price_min_date) && (!best || r.sell_price_min < best.p)) best = { p: r.sell_price_min, city, age: ageH(r.sell_price_min_date), sl: r.sl };
  }
  return best;
}
/** Net silver for one piece in a city: at once (fs) or by a sell order (so, never above the weekly average +5 %). */
function saleOf(r, avg, tax, fresh) {
  if (!r) return null;
  const o = {};
  if (r.buy_price_max && fresh(r.buy_price_max_date)) { o.fs = r.buy_price_max * (1 - tax); o.fsAge = ageH(r.buy_price_max_date) }
  if (r.sell_price_min && fresh(r.sell_price_min_date)) {
    let p = r.sell_price_min - 1;
    if (avg && p > avg * 1.05) { p = avg * 1.05; o.capped = true }
    o.so = p * (1 - tax - SETUP); o.soAge = ageH(r.sell_price_min_date);
  }
  o.best = Math.max(o.fs ?? -Infinity, o.so ?? -Infinity);
  if (!isFinite(o.best)) return null;
  o.how = o.fs === o.best ? 'fs' : 'so';
  o.price = o.how === 'fs' ? o.fs / (1 - tax) : o.so / (1 - tax - SETUP);
  o.age = o.how === 'fs' ? o.fsAge : o.soAge;
  return o;
}
function bestSale(rows, H, places, tax, fresh) {
  let best = null;
  for (const city of places) {
    const s = saleOf(rows?.[city], H?.[city]?.avg, tax, fresh);
    if (s && (!best || s.best > best.best)) best = { city, vol: H?.[city]?.day, avg: H?.[city]?.avg, ...s };
  }
  return best;
}
const plus = v => (v > 0 ? '+' : '') + fmt(v);
const goodBad = v => v == null ? 'dim' : v > 0 ? 'good' : 'bad';
const roiCls = v => v > 150 ? 'bad' : v > 60 ? 'warn' : 'good';
const howTxt = h => h === 'fs' ? 'продати одразу' : 'ордер на продажу';

// ---------- crafting: salad ----------
/** Seconds to craft one piece of gear; null for things without quality. */
function craftSec(id) {
  const m = id.match(/^T(\d)_(HEAD|SHOES|OFF|CAPEITEM|CAPE|ARMOR|BAG|MAIN|2H)(_|@|$)/);
  return m ? CRAFT_SEC[+m[1] + enchOf(id)] * CRAFT_SLOT[m[2]] : null;
}
/**
 * The salad that adds most silver to this batch, its price included.
 * @param valueWith (bonus points) => expected net silver for one piece
 */
function bestSalad(id, qty, price, base, valueWith) {
  const sec = craftSec(id);
  if (!sec || !qty) return null;
  const each = Math.max(1, Math.floor(SALAD_SEC / sec)); // the salad's own speed bonus is left out: a small safety margin
  let best = null;
  for (const [sid, points] of SALADS) {
    const m = price(sid);
    if (!m) continue;
    const n = Math.ceil(qty / each), gain = qty * (valueWith(points) - base) - n * m.p;
    if (!best || gain > best.gain) best = { id: sid, points, n, each, gain, p: m.p, city: m.city };
  }
  return best;
}

// ---------- crafting from the own bank ----------
/** Everything in all banks (or one): id -> {n, where: {city: n}}. Only normal quality matters for materials. */
function bankStock(only) {
  const S = {};
  for (const v of window.VAULTS || []) {
    const loc = locName(v);
    if (only && loc !== only) continue;
    for (const ct of v.VaultContainer || []) for (const it of ct.Items || []) {
      const id = IDX[it.I];
      if (!id || !it.Q) continue;
      const s = S[id] ??= { n: 0, where: {} };
      s.n += it.Q; s.where[loc] = (s.where[loc] || 0) + it.Q;
    }
  }
  return S;
}
/** What must still be bought for qty pieces, with returned resources reused. need: [{id, name, each, p, city}] */
function missingFor(need, qty, stock) {
  let cost = 0;
  const list = [];
  for (const m of need) {
    const lack = Math.ceil(m.each * qty - 1e-6) - (stock[m.id]?.n || 0);
    if (lack > 0) { cost += lack * m.p; list.push({ ...m, lack }) }
  }
  return { cost, list };
}
/** The largest batch whose shopping fits the budget. */
function batchFor(need, max, stock, lim, other) {
  let lo = 0, hi = max;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (missingFor(need, mid, stock).cost + mid * other <= lim) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// ---------- tab: refining ----------
const REFINED = /^T[4-8]_(PLANKS|METALBAR|CLOTH|LEATHER|STONEBLOCK)/;
const DAY_FOCUS = 10000;
const RAW = /_(ORE|FIBER|ROCK|HIDE|WOOD)/;
const returnOf = (city, home, focus) => { const b = REFINE_BASE + (home === city ? REFINE_BONUS : 0) + (focus ? REFINE_FOCUS : 0); return b / (1 + b) };
let resF = [], sortF = { k: 'exp', d: -1 };
async function runRefine(c) {
  if (!c.craftTiers.length || !c.craftEnchs.length) throw Error('Оберіть тір і зачарування');
  const names = await items(), tax = taxOf(c), fresh = d => ageH(d) <= c.maxAge;
  const prods = Object.keys(RECIPES).filter(id => REFINED.test(id) && names[id] && c.craftTiers.includes(id[1]) && c.craftEnchs.includes(String(enchOf(id))));
  if (!prods.length) throw Error('Немає рецептів під ці фільтри');
  const ids = [...new Set(prods.flatMap(id => [id, ...recipesOf(id).flatMap(v => v[2].map(r => r[0]))]))];
  const P = await priceBook(ids, CITIES, '&qualities=1', note(c,'Ціни сировини й рафінату'), 0, 2);
  const hist = digestHistory(await fetchAll('history', ids, '.json?locations=' + cityList + '&qualities=1&time-scale=24', note(c,'Обсяги продажів'), 1, 2));
  const res = [];
  for (const id of prods) {
    const H = hist[id]?.[1], s = bestSale(P[id]?.[1], H, CITIES, tax, fresh), home = REFINE_CITY[RECIPES[id][2][0][0].match(RAW)[1]], at = c.rfCity || home;
    if (!s || s.vol == null) continue;
    const plain = returnOf(at, home, false), used = returnOf(at, home, c.rfFocus);
    let v = null;
    recipesOf(id).forEach(([amt, silver, mats, baseFocus], alt) => {
      const parts = mats.map(([m, n]) => ({ m, n, b: cheapest(P[m]?.[1], CITIES, fresh) }));
      if (parts.some(x => !x.b)) return;
      const all = parts.reduce((sum, x) => sum + x.n * x.b.p, 0), fee = stationFee(id, amt, c.fee) + silver, costAt = ret => (all * (1 - ret) + fee) / amt;
      if (!v || costAt(used) < v.costAt(used)) v = { amt, alt, parts, all, fee, costAt, baseFocus };
    });
    if (!v) continue;
    const { amt, fee, costAt } = v, main = v.parts.find(x => RAW.test(x.m)), raw = main.m, n = main.n, r = main.b, rest = v.all - n * r.p;
    const sp = specOf(id), focus = v.baseFocus * 0.5 ** (sp.fce / 1e4) / amt;
    const spf = focus > 0 ? (costAt(plain) - costAt(returnOf(at, home, true))) / focus : null;
    const cost = costAt(used), profit = s.best - cost, roi = profit / cost * 100;
    // the same raw material, if it is already yours: refine it or sell it as it is?
    const rawSale = bestSale(P[raw]?.[1], hist[raw]?.[1], CITIES, tax, fresh);
    const perRaw = (s.best * amt - rest * (1 - used) - fee) / (n * (1 - used));
    const qty = Math.max(0, Math.floor(Math.min(c.lim / cost, Math.max(1, s.vol * 0.25), c.rfFocus && focus > 0 ? DAY_FOCUS / focus : Infinity)));
    if (qty < 1 || roi < c.rfRoi) continue;
    res.push(rate({
      id, name: names[id], tier: tierOf(id), at, ret: used, bonus: home === at, alt: v.alt, cost, profit, roi, focus, spf, spec: sp,
      buy: [...v.parts.map(x => `${x.n}× ${names[x.m] || x.m} — ${x.b.city}, по ${fmt(x.b.p)}`), `податок станції ≈ ${fmt(fee)} за крафт`].join('\n'),
      from: [...new Set(v.parts.map(x => x.b.city))].join(', '), city: s.city, how: s.how, net: s.best, sellAt: s.price, vol: s.vol, qty, exp: qty * profit,
      perRaw, rawNet: rawSale?.best ?? null, rawCity: rawSale?.city, rawDiff: rawSale ? (perRaw / rawSale.best - 1) * 100 : null
    }, { ages: [...v.parts.map(x => x.b.age), s.age], vol: s.vol, sell: s.avg ? s.price / s.avg : null, buy: hist[raw]?.[1]?.[r.city]?.avg ? r.p / hist[raw][1][r.city].avg : null, capped: s.how === 'so' && s.capped, roi, waits: s.how === 'so' }));
  }
  const { rows, hidden } = trusted(res, c.minTrust);
  resF = rows; renderF();
  const win = rows.filter(d => d.profit > 0).length;
  return `Готово: ${win} вигідних з ${prods.length} видів рафінату.` + hiddenTxt(hidden);
}
const COLS_F = [['name', 'Предмет', 'l'], ['tier', 'Тір'], ['exp', 'Прибуток'], ['at', 'Рафінувати в', 'l'], ['from', 'Купувати в', 'l'], ['cost', 'Собівартість/шт'], ['city', 'Продати в', 'l'], ['net', 'Отримаєш за шт'], ['profit', 'Прибуток/шт'], ['roi', 'Прибуток %'],
  ['spf', 'Срібла за 1 фокус'], ['rawDiff', 'Якщо сировина вже твоя', 'l'], ['vol', 'Продажів/день'], ['trust', 'Надійність'], ['qty', 'Рафінувати шт']];
function renderF() {
  $('rowsF').innerHTML = sorted(resF, sortF).map(d => `<tr>
    ${nameCell(d)}<td>${d.tier}</td><td class="${goodBad(d.exp)}"><b>${plus(d.exp)}</b></td>
    <td class="l">${d.at}<br><span class="tag ${d.bonus ? 'good' : ''}">повернення ${(d.ret * 100).toFixed(1)} %</span></td>
    <td class="l" title="${d.buy.replace(/"/g, '&quot;')}" style="cursor:help">${d.from}<br><span class="tag">наведи — що і почім</span>${d.alt ? ALT_TAG : ''}</td>
    <td>${fmt(d.cost)}</td><td class="l">${d.city}</td><td>${fmt(d.net)}<br><span class="tag">${howTxt(d.how)}</span></td>
    <td class="${goodBad(d.profit)}">${plus(d.profit)}</td><td class="${d.roi > 0 ? roiCls(d.roi) : 'bad'}">${Math.round(d.roi)}</td>
    <td class="${d.spf > 0 ? 'good' : 'dim'}">${d.spf == null ? '—' : d.spf.toFixed(1)}<br><span class="tag">фокусу на шт: ${fmt(d.focus)}</span></td>
    <td class="l ${d.rawDiff == null ? 'dim' : d.rawDiff > 3 ? 'good' : 'warn'}">${d.rawDiff == null ? '—' : `${d.rawDiff > 3 ? 'рафінуй' : 'продай сировиною'}<br><span class="tag" title="Скільки приносить одна одиниця сировини: якщо рафінувати й якщо продати як є (${d.rawCity})">${fmt(d.perRaw)} проти ${fmt(d.rawNet)} за шт</span>`}</td>
    <td class="${d.vol < 3 ? 'warn' : ''}">${volTxt(d.vol)}</td>${trustCell(d)}<td>${fmt(d.qty)}</td></tr>`).join('');
  markSort('headF', sortF);
}

// ---------- tab: enchanting ----------
let resE = [], sortE = { k: 'exp', d: -1 };
async function runEnchant(c) {
  if (!c.enTiers.length || !c.enTo.length || !c.enKinds.length) throw Error('Оберіть тір, зачарування і тип речей');
  const names = await items(), tax = taxOf(c), fresh = d => ageH(d) <= c.maxAge;
  const slotOf = id => id.match(/^T\d_(HEAD|SHOES|OFF|CAPEITEM|CAPE|ARMOR|BAG|MAIN|2H)(_|$)/)?.[1];
  const bases = Object.keys(names).filter(id => c.enTiers.includes(id[1]) && /^T[4-8]_/.test(id) && !id.includes('@') && slotOf(id) && names[id + '@1'] && !SKIP.test(id) && !/_BP$/.test(id) && c.enKinds.some(k => KINDS[k].re.test(id)));
  if (!bases.length) throw Error('Немає предметів під ці фільтри');
  const top = Math.max(...c.enTo.map(Number)), lv = (id, e) => e ? id + '@' + e : id;
  const ids = bases.flatMap(id => [...Array(top + 1).keys()].map(e => lv(id, e)));
  const sellAt = c.enSell === 'bm' ? [BM] : c.enSell === 'royal' ? CITIES : [...CITIES, BM];
  const stones = c.enTiers.flatMap(t => ENCHANT_STONES.map(s => `T${t}_${s}`));
  const S = await priceBook(stones, CITIES, '&qualities=1', note(c,'Ціни рун, душ і реліктів'), 0, 3);
  const P = await priceBook(ids, [...new Set([...CITIES, ...sellAt])], '', note(c,`Ціни (${ids.length} речей)`), 1, 3);
  // where to shop: everything in one city (no detour for the runes), in the chosen city, or wherever it is cheapest
  const shops = (c.enBuy === 'any' ? [CITIES] : (CITIES.includes(c.enBuy) ? [c.enBuy] : CITIES).map(city => [city]))
    .map(places => ({ places, stone: Object.fromEntries(stones.map(s => [s, cheapest(S[s]?.[1], places, fresh)])) }));

  const shopIn = ({ places, stone }, base, q, from, to) => {
    const b = cheapest(P[lv(base, from)]?.[q], places, fresh);
    if (!b) return null;
    const n = ENCHANT_COUNT[slotOf(base)], mats = [];
    for (let e = from; e < to; e++) {
      const id = `T${base[1]}_${ENCHANT_STONES[e]}`, m = stone[id];
      if (!m) return null;
      mats.push({ id, n, ...m });
    }
    const stoneCost = mats.reduce((s, m) => s + m.n * m.p, 0);
    return { b, mats, stoneCost, cost: b.p + stoneCost };
  };
  const build = (base, q, from, to, hist) => {
    const buy = shops.map(s => shopIn(s, base, q, from, to)).filter(Boolean).sort((x, y) => x.cost - y.cost)[0], id = lv(base, to);
    if (!buy || buy.cost > c.lim) return null;
    const { b, mats, stoneCost, cost } = buy;
    const s = bestSale(P[id]?.[q], hist?.[id]?.[q], sellAt.filter(x => x !== BM), tax, fresh), bm = sellAt.includes(BM) ? P[id]?.[q]?.[BM] : null;
    // the Black Market only buys at once
    const black = bm?.buy_price_max && fresh(bm.buy_price_max_date) ? { city: BM, best: bm.buy_price_max * (1 - tax), price: bm.buy_price_max, how: 'fs', age: ageH(bm.buy_price_max_date), vol: hist?.[id]?.[q]?.[BM]?.day, avg: hist?.[id]?.[q]?.[BM]?.avg } : null;
    const sale = black && (!s || black.best > s.best) ? black : s;
    if (!sale) return null;
    const profit = sale.best - cost;
    // the finished item can simply be on sale for less than it takes to make it
    const ready = cheapest(P[id]?.[q], CITIES, fresh);
    return { id, base, q: +q, from, to, b, mats, stoneCost, cost, sale, profit, roi: profit / cost * 100, ready: ready && ready.p < cost ? ready : null };
  };
  const all = hist => {
    const out = [];
    for (const base of bases) for (const q of ['1', '2', '3', '4', '5']) for (const to of c.enTo.map(Number)) {
      // of all starting levels the cheapest way to the same item is enough
      let best = null;
      for (let from = 0; from < to; from++) { const d = build(base, q, from, to, hist); if (d && (!best || d.cost < best.cost)) best = d }
      if (best && best.profit > 0 && best.roi >= c.enRoi) out.push(best);
    }
    return out;
  };
  const cand = all(null).sort((a, b) => b.profit - a.profit), hot = new Set(cand.map(d => d.id).filter((id, i, a) => a.indexOf(id) === i).slice(0, 900)); // bait prices lead this list, the real deals come after them
  const hist = hot.size ? digestHistory(await fetchAll('history', [...hot], `.json?locations=${sellAt.map(encodeURIComponent).join(',')}&time-scale=24`, note(c,'Обсяги продажів'), 2, 3)) : {};
  const res = all(hist).filter(d => hot.has(d.id)).map(d => {
    const { sale } = d, qty = Math.max(1, Math.floor(Math.min(c.lim / d.cost, (sale.vol ?? 0) * 0.25)));
    return rate({ ...d, name: names[d.id] || d.id, tier: tierOf(d.id), city: sale.city, buyCity: d.b.city, net: sale.best, vol: sale.vol, qty, exp: qty * d.profit },
      { ages: [d.b.age, sale.age, ...d.mats.map(m => m.age)], vol: sale.vol, sell: sale.avg ? sale.price / sale.avg : null, buy: null, capped: sale.how === 'so' && sale.capped, roi: d.roi, waits: sale.how === 'so' });
  });
  const { rows, hidden } = trusted(res, c.minTrust);
  resE = rows; renderE();
  return `Готово: ${rows.length} вигідних зачарувань серед ${bases.length} речей.` + hiddenTxt(hidden);
}
const STONE_NAME = { RUNE: 'руни', SOUL: 'душі', RELIC: 'релікти' };
const COLS_E = [['name', 'Предмет', 'l'], ['q', 'Якість', 'l'], ['from', 'Зачарувати', 'l'], ['exp', 'Прибуток'], ['buyCity', 'Купити річ', 'l'], ['stoneCost', 'Руни, душі, релікти'], ['cost', 'Витратиш'], ['city', 'Продати в', 'l'], ['net', 'Отримаєш'], ['profit', 'Прибуток/шт'], ['roi', 'Прибуток %'], ['vol', 'Продажів/день'], ['trust', 'Надійність'], ['qty', 'Робити шт']];
function renderE() {
  $('rowsE').innerHTML = sorted(resE, sortE).map(d => `<tr>
    ${nameCell(d)}<td class="l">${QUAL[d.q]}</td><td class="l"><b>.${d.from} → .${d.to}</b></td><td class="good"><b>${plus(d.exp)}</b></td>
    <td class="l">${d.buyCity}<br><span class="tag">по ${fmt(d.b.p)}</span></td>
    <td title="${d.mats.map(m => `${m.n}× ${NAMES[m.id] || m.id} — ${m.city}, по ${fmt(m.p)}`).join('\n').replace(/"/g, '&quot;')}" style="cursor:help">${fmt(d.stoneCost)}${d.mats.map(m => `<br><span class="tag">${m.n}× ${STONE_NAME[m.id.slice(3)]}, по ${fmt(m.p)}</span>${m.city === d.b.city ? '' : `<span class="tag warn"> · ${m.city}</span>`}`).join('')}</td>
    <td>${fmt(d.cost)}${d.ready ? `<br><span class="tag warn" title="Готову річ можна купити дешевше, ніж зачарувати самому">готова дешевша: ${fmt(d.ready.p)}</span>` : ''}</td>
    <td class="l">${d.city}${d.city === BM ? '<br><span class="tag bad">через червону зону</span>' : ''}</td><td>${fmt(d.net)}<br><span class="tag">${howTxt(d.sale.how)}</span></td>
    <td class="good">${plus(d.profit)}</td><td class="${roiCls(d.roi)}">${Math.round(d.roi)}</td>
    <td class="${d.vol == null || d.vol < 1 ? 'warn' : ''}">${volTxt(d.vol)}</td>${trustCell(d)}<td>${fmt(d.qty)}</td></tr>`).join('');
  markSort('headE', sortE);
}

// ---------- tab: island ----------
let resL = [], sortL = { k: 'day', d: -1 };
async function runFarm(c) {
  const names = await items(), tax = taxOf(c), fresh = d => ageH(d) <= Math.max(24, c.maxAge), twice = c.prem ? 2 : 1;
  const plants = Object.entries(PLANTS), animals = Object.entries(ANIMALS), crops = plants.map(([, p]) => p[0]), meats = [3, 4, 5, 6, 7, 8].map(t => `T${t}_MEAT`);
  const grown = id => id.replace(/_BABY$/, '_GROWN');
  const ids = [...new Set([...plants.flatMap(([s, p]) => [s, p[0]]), ...animals.flatMap(([b, a]) => [b, grown(b), ...(a[7] ? [a[7][0]] : [])]), ...meats])].filter(id => names[id]);
  const P = await priceBook(ids, CITIES, '&qualities=1', note(c,'Ціни врожаю, насіння й тварин'), 0, 2);
  const hist = digestHistory(await fetchAll('history', ids, '.json?locations=' + cityList + '&qualities=1&time-scale=24', note(c,'Обсяги продажів'), 1, 2));
  const buy = (id, npc) => { const m = cheapest(P[id]?.[1], CITIES, fresh); return npc && (!m || npc <= m.p) ? { p: npc, city: 'фермер на острові', age: 0 } : m };
  const sale = id => bestSale(P[id]?.[1], hist[id]?.[1], CITIES, tax, fresh);
  const bonusOf = list => c.farmCity && list.includes(c.farmCity) ? 1.1 : 1;
  const plots = Math.max(1, c.farmPlots || 1), res = [];
  // one row = one plot full of the same thing, visited once a day
  const add = (id, o) => {
    if (!o.s) return;
    const income = o.slots * o.out * o.s.best, spend = o.slots * o.cost, days = Math.max(1, Math.ceil(o.hours / 24 - 0.01)), day = (income - spend) / days * plots, made = o.slots * o.out * plots / days;
    res.push(rate({ id, name: names[id] || id, tier: tierOf(id), kind: o.kind, act: o.act, days, spend: spend * plots, income: income * plots, day, spf: o.spf, cities: o.cities, bonus: bonusOf(o.cities) > 1, city: o.s.city, how: o.s.how, vol: o.s.vol, made, note: o.note, once: o.once ? o.once * o.slots * plots : null },
      { ages: [o.s.age, ...(o.ages || [])], vol: o.s.vol, sell: o.s.avg ? o.s.price / o.s.avg : null, buy: null, capped: o.s.how === 'so' && o.s.capped, roi: 0, waits: o.s.how === 'so' }));
  };
  for (const [seed, [crop, npc, back, water, cities]] of plants) {
    const sd = buy(seed, npc);
    if (!sd) continue;
    // watering only brings more seeds back; spare ones are sold
    const seedSale = sale(seed)?.best ?? 0, seedCost = chance => chance <= 1 ? (1 - chance) * sd.p : -(chance - 1) * seedSale;
    add(crop, { kind: 'грядка', act: 'посадити й зібрати', slots: 9, hours: 22, out: PLANT_YIELD * twice * bonusOf(cities), cost: seedCost(back), s: sale(crop), cities, ages: [sd.age], spf: (seedCost(back) - seedCost(back + water)) / 1000, note: `${names[seed]} — ${sd.city}, по ${fmt(sd.p)}\nнасіння повертається з шансом ${Math.round(back * 100)} %, політе — ${Math.round((back + water) * 100)} %` });
  }
  const cheapFood = (list, each) => list.map(id => ({ id, m: cheapest(P[id]?.[1], CITIES, fresh) })).filter(x => x.m).map(x => ({ ...x, per: x.m.p / each })).sort((a, b) => a.per - b.per)[0];
  const veg = cheapFood(crops, PLANT_FOOD), meat = cheapFood(meats, MEAT_FOOD);
  const feed = (need, kind, fav) => {
    const f = fav ? cheapest(P[fav]?.[1], CITIES, fresh) : null, any = kind === 'meat' ? meat : veg;
    const own = f ? { id: fav, per: f.p / (PLANT_FOOD * 2), m: f, n: need / (PLANT_FOOD * 2) } : null, other = any ? { ...any, n: need / (kind === 'meat' ? MEAT_FOOD : PLANT_FOOD) } : null;
    const b = own && (!other || own.per <= other.per) ? own : other;
    return b && { cost: need * b.per, age: b.m.age, txt: `корм: ${Math.ceil(b.n)}× ${names[b.id]} — ${b.m.city}, по ${fmt(b.m.p)}` };
  };
  for (const [baby, [npc, hours, back, care, food, kind, fav, product, meatN, cities]] of animals) {
    const big = grown(baby), field = npc || baby.includes('GIANTSTAG'), slots = field ? 9 : 4, b = buy(baby, npc), f = feed(food, kind, fav); // horses, oxen, livestock and stags stand on a pasture, wild beasts in a kennel
    if (b && f && names[big]) {
      const babyCost = chance => (1 - Math.min(1, chance)) * b.p, note = `${names[baby]} — ${b.city}, по ${fmt(b.p)}\n${f.txt}\nдитинча повертається з шансом ${Math.round(back * 100)} %, доглянуте — ${Math.round((back + care) * 100)} %`;
      const base = { kind: field ? 'пасовище' : 'вольєр', slots, hours: hours / twice, cost: babyCost(back) + f.cost, cities: [], ages: [b.age, f.age], spf: (babyCost(back) - babyCost(back + care)) / 1000, note };
      add(big, { ...base, act: 'виростити й продати', out: 1, s: sale(big) });
      if (meatN) add(`T${baby[1]}_MEAT`, { ...base, act: 'виростити на м\'ясо', out: meatN, s: sale(`T${baby[1]}_MEAT`) });
    }
    if (product) {
      const [pid, n, every, need] = product, pf = feed(need, kind, fav), own = cheapest(P[big]?.[1], CITIES, fresh);
      if (pf) add(pid, { kind: 'пасовище', act: 'тримати й збирати', slots, hours: every, out: n * twice * bonusOf(cities), cost: pf.cost, s: sale(pid), cities, ages: [pf.age], spf: null, once: own?.p, note: `${names[big]}${own ? ` — ${own.city}, по ${fmt(own.p)}` : ''}\n${pf.txt}` });
    }
  }
  const { rows, hidden } = trusted(res, c.minTrust);
  resL = rows; renderL();
  const top = [...rows].sort((a, b) => b.day - a.day)[0];
  return (top ? `Найвигідніше: ${top.name} — ${fmt(top.day)} срібла на день.` : 'Свіжих цін замало — збільш «Ціни не старші».') + hiddenTxt(hidden);
}
const COLS_L = [['name', 'Що отримаєш', 'l'], ['day', 'Срібла на день'], ['kind', 'Ділянка', 'l'], ['act', 'Що робити', 'l'], ['days', 'Днів'], ['spend', 'Витрати за цикл'], ['income', 'Виручка за цикл'], ['made', 'Штук на день'], ['city', 'Продати в', 'l'], ['vol', 'Продажів/день'], ['cities', '+10 % у містах', 'l'], ['spf', 'Срібла за 1 фокус'], ['trust', 'Надійність']];
function renderL() {
  $('rowsL').innerHTML = sorted(resL, sortL).map(d => `<tr>
    ${nameCell(d)}<td class="${goodBad(d.day)}"><b>${plus(d.day)}</b></td><td class="l">${d.kind}</td><td class="l" title="${d.note.replace(/"/g, '&quot;')}" style="cursor:help">${d.act}<br><span class="tag">наведи — що купити</span></td><td>${d.days}</td>
    <td>${fmt(d.spend)}${d.once ? `<br><span class="tag" title="Дорослі тварини купуються один раз">+ ${fmt(d.once)} один раз</span>` : ''}</td><td>${fmt(d.income)}</td>
    <td class="${d.vol != null && d.made > d.vol * 0.25 ? 'warn' : ''}">${d.made < 10 ? d.made.toFixed(1) : fmt(d.made)}</td><td class="l">${d.city}<br><span class="tag">${howTxt(d.how)}</span></td>
    <td class="${d.vol == null || d.vol < 3 ? 'warn' : ''}">${volTxt(d.vol)}</td><td class="l ${d.bonus ? 'good' : 'dim'}">${d.cities.join(', ') || '—'}</td>
    <td class="${d.spf > 0 ? 'good' : 'dim'}">${d.spf == null ? '—' : d.spf.toFixed(1)}</td>${trustCell(d)}</tr>`).join('');
  markSort('headL', sortL);
}

function initIndustry() {
  head('headF', COLS_F, sortF, renderF);
  head('headE', COLS_E, sortE, renderE);
  head('headL', COLS_L, sortL, renderL);
}
