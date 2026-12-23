// Trip planning extras: there-and-back routes, silver per hour, the shopping checklist,
// and saved trips — what the plan promised against what the trade journal says really came in.

// royal cities stand in a ring; the other two are two rides away
const RING = ['Fort Sterling', 'Lymhurst', 'Bridgewatch', 'Martlock', 'Thetford'];
const hops = (a, b) => { const d = Math.abs(RING.indexOf(a) - RING.indexOf(b)); return Math.min(d, RING.length - d) };
const taxOf = c => c.prem ? 0.04 : 0.08;

/** Best carts for every pair of cities; with c.roundTrip the return leg is bought for what is left plus instant sales. */
function buildRoutes(deals, c) {
  const groups = new Map();
  for (const d of deals) {
    const k = d.A + '|' + d.B;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(d);
  }
  const routes = [];
  for (const [k, list] of groups) {
    const [A, B] = k.split('|');
    if (c.planFrom && A !== c.planFrom || c.planTo && B !== c.planTo) continue;
    const there = fillCart(list, c);
    if (!there.cart.length) continue;
    let back = null;
    if (c.roundTrip) {
      const cash = c.lim - there.spend + there.cart.reduce((s, x) => s + (x.how === 'fs' ? x.qty * x.sell * (1 - taxOf(c)) : 0), 0);
      back = fillCart(groups.get(B + '|' + A) || [], { ...c, lim: cash });
      if (!back.cart.length) back = null;
    }
    const exp = there.exp + (back?.exp || 0), hours = hops(A, B) * (c.legMin || 0) * (c.roundTrip ? 2 : 1) / 60;
    routes.push({
      A, B, round: !!c.roundTrip, there, back, exp, hours, perHour: hours ? exp / hours : null, tax: taxOf(c),
      cart: [...there.cart.map(x => ({ ...x, leg: 0 })), ...(back?.cart || []).map(x => ({ ...x, leg: 1 }))]
    });
  }
  const by = c.planSort === 'hour' && routes.every(r => r.perHour) ? 'perHour' : 'exp';
  routes.sort((a, b) => b[by] - a[by]);
  if (!c.roundTrip || c.planFrom || c.planTo) return routes.slice(0, 15);
  // the same loop started from the other end is the same trip: keep the better start
  const seen = new Set();
  return routes.filter(r => { const k = [r.A, r.B].sort().join('|'); return !seen.has(k) && seen.add(k) }).slice(0, 15);
}
const routeTxt = r => r.A + (r.round ? ' ⇄ ' : ' → ') + r.B;

// ---------- the plan survives a restart of the app, with its ticks ----------
// amounts seen on the market are Number objects that carry their source (withSrc)
const packPlan = p => JSON.stringify(p, (k, v) => v instanceof Number ? { $n: +v, feed: v.feed } : v);
const unpackPlan = s => JSON.parse(s, (k, v) => v && typeof v === 'object' && '$n' in v ? Object.assign(new Number(v.$n), { feed: v.feed }) : v);
let planTime = 0, planAt = 0; // when it was made, which route is shown
const PLAN_KEEPS = 12 * 36e5;
function savePlan() {
  try { localStorage.setItem(rkey('ao_plan'), packPlan({ t: planTime, at: planAt, routes: routesP })) }
  catch { /* storage full: the plan just won't survive a restart */ }
}
function restorePlan() {
  try {
    const p = unpackPlan(localStorage.getItem(rkey('ao_plan')) || 'null');
    if (!p?.routes?.length || Date.now() - p.t > PLAN_KEEPS) return;
    const late = (Date.now() - p.t) / 36e5;
    for (const r of p.routes) for (const x of r.cart) x.costAge += late;
    routesP = p.routes; planTime = p.t; planAt = p.at || 0;
    fillRoutes();
  } catch { localStorage.removeItem(rkey('ao_plan')) }
}
function fillRoutes() {
  $('planRoute').innerHTML = routesP.map((r, i) => `<option value="${i}">${routeTxt(r)} · +${fmt(r.exp)} срібла${r.perHour ? ` · ≈ ${fmt(r.perHour)} за годину` : ''} · товарів: ${r.cart.length}</option>`).join('') || '<option>немає вигідних маршрутів</option>';
  if (routesP.length) $('planRoute').value = planAt;
  showRoute(planAt);
}
function showRoute(i) {
  const r = routesP[i];
  planAt = i;
  resP = r ? r.cart : [];
  $('planTools').hidden = !r;
  $('planMade').textContent = r ? 'складено о ' + new Date(planTime).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' }) : '';
  renderP(); planTiles();
}
function planTiles() {
  const r = routesP[planAt];
  if (!r) { $('planSum').innerHTML = ''; return }
  const left = r.cart.filter(x => !x.done), kg = Math.max(r.there.kg, r.back?.kg || 0);
  const tiles = [
    ['Маршрут', routeTxt(r)],
    r.back ? ['Витратиш туди · назад', `${fmt(r.there.spend)} · ${fmt(r.back.spend)}`] : ['Витратиш', fmt(r.there.spend)],
    ['Вага', kg ? fmt(kg) + ' кг' : '—'],
    ['Прибуток', `<span class="good">+${fmt(r.exp)}</span>`],
    ...(r.perHour ? [['За годину в дорозі', '≈ ' + fmt(r.perHour)]] : []),
    [`Куплено ${r.cart.length - left.length} з ${r.cart.length}`, left.length ? 'лишилось ' + fmt(left.reduce((s, x) => s + x.spend, 0)) : '<span class="good">усе куплено</span>']
  ];
  $('planSum').innerHTML = tiles.map(([t, v]) => `<div class="sum"><div class="t">${t}</div><b>${v}</b></div>`).join('');
}
/** Rows of the plan: a round trip gets a heading per leg. */
function planRows(row) {
  const r = routesP[planAt], legs = [0, 1].map(l => sorted(resP.filter(x => x.leg === l), sortP));
  if (!r?.round) return legs[0].map(row).join('');
  const title = (n, a, b, cart) => `<tr class="leg"><td class="l" colspan="${COLS_P.length}">${n}: ${a} → ${b}${cart ? ` · +${fmt(cart.exp)} срібла` : ' · нічого вигідного, їдеш порожнім'}</td></tr>`;
  return title('Туди', r.A, r.B, r.there) + legs[0].map(row).join('') + title('Назад', r.B, r.A, r.back) + legs[1].map(row).join('');
}

// ---------- saved trips ----------
let TRIPS = [], resR = [], sortR = { k: 't', d: -1 };
const saveTrips = () => localStorage.setItem(rkey('ao_trips'), JSON.stringify(TRIPS));

function saveTrip() {
  const r = routesP[planAt];
  if (!r) return;
  const ticked = r.cart.filter(x => x.done), list = ticked.length ? ticked : r.cart;
  const sum = f => list.reduce((s, x) => s + f(x), 0);
  TRIPS.push({
    t: Date.now(), A: r.A, B: r.B, round: r.round, tax: r.tax, spend: sum(x => x.spend), exp: sum(x => x.exp),
    items: list.map(x => ({ id: x.id, name: x.name, to: x.B, how: x.how, qty: x.qty, sell: x.sell })), fast: null, done: null
  });
  saveTrips();
  say(`Рейс збережено (товарів: ${list.length}). Підсумок буде на вкладці «Мої рейси».`);
}
/**
 * Fits the journal's sales to trips: the oldest trip takes a sale of its item in its city first.
 * Only sell orders reach the journal (by mail); instant sales give no mail, so the player types that sum.
 */
function matchTrips() {
  const sales = (window.JOURNAL || []).filter(j => j.Kind === 'sold').map(j => ({ ...j, t: Date.parse(j.Time), left: j.Amount })).sort((a, b) => a.t - b.t);
  return [...TRIPS].sort((a, b) => a.t - b.t).map(trip => {
    let sold = 0, got = 0, want = 0;
    for (const it of trip.items) {
      if (it.how !== 'so') continue;
      want += it.qty;
      let need = it.qty;
      for (const s of sales) {
        if (!need) break;
        if (!s.left || s.Item !== it.id || s.City !== it.to || s.t < trip.t || (trip.done && s.t > trip.done.t)) continue;
        const n = Math.min(need, s.left);
        s.left -= n; need -= n; sold += n;
        got += n * s.Total / s.Amount * (1 - trip.tax - SETUP);
      }
    }
    const fastPlan = trip.items.reduce((s, it) => s + (it.how === 'fs' ? it.qty * it.sell * (1 - trip.tax) : 0), 0);
    const real = trip.done ? trip.done.real : null;
    return { trip, t: trip.t, name: routeTxt(trip), spend: trip.spend, exp: trip.exp, want, sold, got, fast: trip.fast, fastPlan, real, share: real == null || !trip.exp ? null : real / trip.exp * 100 };
  });
}
async function runTrips() {
  await loadScript('journal');
  resR = matchTrips();
  renderR();
  if (!TRIPS.length) return 'Збережених рейсів ще немає.';
  return `Рейсів: ${TRIPS.length}, завершено: ${TRIPS.filter(t => t.done).length}.`;
}
const COLS_R = [['t', 'Коли', 'l'], ['name', 'Рейс', 'l'], ['spend', 'Витрачено'], ['exp', 'Обіцяно'], ['got', 'Продано ордерами'], ['fast', 'Продано одразу'], ['real', 'Вийшло'], ['share', 'Справдилось %'], ['act', '']];
function renderR() {
  $('rowsR').innerHTML = sorted(resR, sortR).map(d => {
    const i = TRIPS.indexOf(d.trip), done = !!d.trip.done;
    const list = d.trip.items.map(x => `${x.name} × ${fmt(x.qty)}`).join('\n').replace(/"/g, '&quot;');
    const input = (key, v, hint) => `<input type="number" min="0" data-trip="${i}" data-key="${key}" value="${v ?? ''}" placeholder="${hint}" style="width:120px" ${done ? 'disabled' : ''}>`;
    return `<tr>
      <td class="l dim">${new Date(d.t).toLocaleString(DATE_LOCALE, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
      <td class="l" title="${list}" style="cursor:help"><b>${d.name}</b><br><span class="tag">товарів: ${d.trip.items.length}</span></td>
      <td>${input('spend', Math.round(d.spend), '')}</td>
      <td>+${fmt(d.exp)}</td>
      <td>${d.want ? `${fmt(d.got)}<br><span class="tag">${fmt(d.sold)} з ${fmt(d.want)} шт</span>` : '<span class="dim">—</span>'}</td>
      <td>${d.fastPlan ? input('fast', d.fast, '≈ ' + fmt(d.fastPlan)) : '<span class="dim">—</span>'}</td>
      <td class="${d.real == null ? 'dim' : d.real >= 0 ? 'good' : 'bad'}"><b>${d.real == null ? 'ще триває' : (d.real > 0 ? '+' : '') + fmt(d.real)}</b></td>
      <td class="${d.share == null ? 'dim' : d.share >= 80 ? 'good' : d.share >= 50 ? 'warn' : 'bad'}">${d.share == null ? '—' : Math.round(d.share)}</td>
      <td>${done ? '' : `<button class="sec" data-end="${i}" title="Порахувати підсумок. Що не продалося досі, вважається непроданим.">Завершити</button> `}<button class="sec" data-share="${i}" title="Картинка з маршрутом і прибутком, щоб показати друзям">Поділитися</button> <button class="sec" data-drop="${i}" title="Видалити рейс">✕</button></td></tr>`;
  }).join('');
  markSort('headR', sortR);
  const done = resR.filter(d => d.real != null), exp = done.reduce((s, d) => s + d.exp, 0), real = done.reduce((s, d) => s + d.real, 0);
  $('tripSum').innerHTML = done.length ? [
    ['Завершено рейсів', done.length], ['Обіцяно', '+' + fmt(exp)],
    ['Вийшло', `<span class="${real >= 0 ? 'good' : 'bad'}">${real > 0 ? '+' : ''}${fmt(real)}</span>`],
    ['Справдилось', exp ? Math.round(real / exp * 100) + ' %' : '—'], ['У середньому за рейс', fmt(real / done.length)]
  ].map(([t, v]) => `<div class="sum"><div class="t">${t}</div><b>${v}</b></div>`).join('') : '';
}
function endTrip(i) {
  const d = resR.find(x => x.trip === TRIPS[i]);
  if (d.fastPlan && d.fast == null) return say('Впиши, скільки срібла отримав за продане одразу: гра не шле про це листів.', 1);
  d.trip.done = { t: Date.now(), real: d.got + (d.fast || 0) - d.spend };
  saveTrips(); resR = matchTrips(); renderR();
  say(`Рейс завершено: обіцяно ${fmt(d.exp)}, вийшло ${fmt(d.trip.done.real)}.`);
}

function initTrips() {
  TRIPS = JSON.parse(localStorage.getItem(rkey('ao_trips')) || '[]');
  head('headR', COLS_R, sortR, renderR);
  resR = matchTrips(); renderR();
  restorePlan();
  $('planRoute').onchange = () => { showRoute(+$('planRoute').value); savePlan() };
  $('planSave').onclick = saveTrip;
  $('rowsP').onchange = e => {
    const i = e.target.dataset.done;
    if (i == null) return;
    resP[+i].done = e.target.checked;
    e.target.closest('tr').classList.toggle('done', e.target.checked);
    planTiles(); savePlan();
  };
  $('rowsR').onchange = e => {
    const { trip, key } = e.target.dataset;
    if (trip == null) return;
    TRIPS[trip][key] = e.target.value === '' ? (key === 'spend' ? TRIPS[trip].spend : null) : Math.max(0, +e.target.value || 0);
    saveTrips(); resR = matchTrips(); renderR();
  };
  $('rowsR').onclick = e => {
    const { end, drop, share } = e.target.dataset;
    if (share != null) openShare(shareOfTrip(resR.find(d => d.trip === TRIPS[+share])));
    if (end != null) endTrip(+end);
    if (drop != null && confirm('Видалити цей рейс зі списку?')) { TRIPS.splice(+drop, 1); saveTrips(); resR = matchTrips(); renderR() }
  };
}
