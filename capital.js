// Capital: silver frozen in market orders + what the bank is worth + silver in the pocket, one snapshot per day.
// Everything stays in this Windows profile.
let CAPITAL = [], resN = [], sortN = { k: 't', d: -1 };
const dayKey = (t = Date.now()) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) };

/** Sell orders count as money after tax (the listing fee is already paid), buy orders as the silver locked in them. */
function ordersValue(tax) {
  let sell = 0, buy = 0, n = 0;
  for (const o of Object.values(window.ORDERS || {}).flat()) {
    if (Date.parse(o.Expires) < Date.now()) continue;
    n++;
    if (o.Buy) buy += o.Price * o.Amount; else sell += o.Price * o.Amount * (1 - tax);
  }
  return { sell, buy, n };
}
async function takeSnapshot(c, silent) {
  await loadScript('orders');
  await loadVaults();
  const o = ordersValue(taxOf(c));
  const bank = window.VAULTS?.length ? (await valueVault(c, '', silent)).rows.reduce((s, r) => s + r.total, 0) : 0;
  const t = dayKey(), cash = +localStorage.getItem(rkey('ao_cash')) || 0;
  const s = { t, sell: Math.round(o.sell), buy: Math.round(o.buy), bank: Math.round(bank), cash };
  CAPITAL = [...CAPITAL.filter(x => x.t !== t), s].sort((a, b) => a.t - b.t).slice(-730);
  localStorage.setItem(rkey('ao_capital'), JSON.stringify(CAPITAL));
  return s;
}
const capTotal = s => s.sell + s.buy + s.bank + s.cash;
async function runCapital(c) {
  if (!window.ORDERS && !window.VAULTS && !+$('cash').value) throw Error('Ще немає що рахувати: відкрий у грі банк і свої ордери на ринку або впиши срібло на руках.');
  const s = await takeSnapshot(c);
  drawCapital();
  return `Капітал: ≈ ${fmt(capTotal(s))} срібла.`;
}
const COLS_N = [['t', 'День', 'l'], ['total', 'Разом'], ['diff', 'Зміна за день'], ['bank', 'Склад'], ['sell', 'В ордерах на продаж'], ['buy', 'В ордерах на купівлю'], ['cash', 'Срібло на руках']];
function drawCapital() {
  resN = CAPITAL.map((s, i) => ({ ...s, total: capTotal(s), diff: i ? capTotal(s) - capTotal(CAPITAL[i - 1]) : null }));
  const now = resN.at(-1);
  $('capTiles').innerHTML = now ? [['Разом', `<span class="good">${fmt(now.total)}</span>`], ['Склад', fmt(now.bank)], ['В ордерах на продаж', fmt(now.sell)], ['В ордерах на купівлю', fmt(now.buy)], ['Срібло на руках', fmt(now.cash)]]
    .map(([t, v]) => `<div class="sum"><div class="t">${t}</div><b>${v}</b></div>`).join('') : '';
  $('capChart').parentElement.hidden = resN.length < 2;
  $('capSoon').hidden = resN.length !== 1;
  if (resN.length > 1) lineChart($('capChart'), [{ name: 'разом', color: '#338ced', pts: resN.map(s => ({ t: s.t, v: s.total })) }], { height: 260 });
  renderN();
}
function renderN() {
  $('rowsN').innerHTML = sorted(resN, sortN).map(d => `<tr><td class="l">${dayTxt(d.t)}</td><td><b>${fmt(d.total)}</b></td>
    <td class="${d.diff == null ? 'dim' : d.diff >= 0 ? 'good' : 'bad'}">${d.diff == null ? '—' : (d.diff > 0 ? '+' : '') + fmt(d.diff)}</td>
    <td>${fmt(d.bank)}</td><td>${fmt(d.sell)}</td><td>${fmt(d.buy)}</td><td>${fmt(d.cash)}</td></tr>`).join('');
  markSort('headN', sortN);
}
function initCapital() {
  CAPITAL = JSON.parse(localStorage.getItem(rkey('ao_capital')) || '[]');
  head('headN', COLS_N, sortN, renderN);
  $('cash').value = localStorage.getItem(rkey('ao_cash')) || '';
  $('cash').onchange = () => localStorage.setItem(rkey('ao_cash'), Math.max(0, +$('cash').value || 0));
  // the graph needs a point every day, so the app takes today's one itself, quietly
  const daily = () => {
    if (CAPITAL.at(-1)?.t === dayKey() || $('go').disabled || !(window.ORDERS || window.VAULTS)) return;
    takeSnapshot(cfg(), true).then(() => { if (tab === 'capital') drawCapital() }).catch(() => { });
  };
  setTimeout(daily, 60e3);
  setInterval(daily, 30 * 60e3);
}
