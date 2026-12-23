// Orders: is it worth moving a beaten order? Every new price costs the 2.5 % listing fee again, so often waiting is better.

/**
 * @param d row of the orders table (Buy, Price, Amount, best, status, left in hours, city)
 * @param f {tax, avg, vol, ahead: cheaper units in front (null = unknown), sellMin, other: {city, net} best sale elsewhere}
 * @returns [text, css class]
 */
function orderAdvice(d, f) {
  if (d.left <= 0) return ['термін вийшов, забери його на ринку', 'warn'];
  if (!d.status) return ['', 'dim'];
  const dead = f.vol != null && f.vol < 0.3, fee = p => Math.ceil(p * d.Amount * SETUP);
  if (d.Buy) {
    if (d.status === 1) return dead ? ['тут цього майже не продають, чекати можна довго', 'warn'] : ['чекай', 'good'];
    const p = d.best + 1;
    if (f.sellMin && f.sellMin <= p * (1 + SETUP)) return [`купи одразу по ${fmt(f.sellMin)}: дешевше, ніж піднімати`, 'good'];
    if (f.avg && p * (1 + SETUP) > f.avg) return [`не піднімай: вийде дорожче за звичайну ціну (${fmt(f.avg)})`, 'warn'];
    return [`підніми до ${fmt(p)}, збір ${fmt(fee(p))}`, ''];
  }
  const p = d.status === 2 ? d.best - 1 : d.Price, here = p * (1 - f.tax - SETUP);
  // the fee of the current order is already paid, so carrying the goods away must beat even a cheaper relisting
  if (f.other && f.other.net > here * 1.15 && (f.other.net - here) * d.Amount >= 2000) return [`забери й продай у ${f.other.city}: +${fmt((f.other.net - here) * d.Amount)}`, 'good'];
  if (dead) return ['тут цього майже не купують', 'warn'];
  if (d.status === 1) return f.avg && d.Price < f.avg * 0.85 ? [`віддаєш дешево: звичайна ціна ${fmt(f.avg)}`, 'warn'] : ['чекай', 'good'];
  if (f.ahead != null && f.vol && f.ahead / f.vol < 0.5 && f.ahead / f.vol * 24 < d.left) return [`почекай: перед тобою лише ${fmt(f.ahead)} шт, їх розкуплять приблизно за ${ageTxt(f.ahead / f.vol * 24)}`, 'good'];
  if (f.avg && f.vol >= 1 && d.best < f.avg * 0.8) return [`почекай: конкурент продає набагато дешевше за звичайну ціну (${fmt(f.avg)}), його швидко розкуплять`, 'good'];
  return [`перестав на ${fmt(p)}: збір ${fmt(fee(p))}, отримаєш на ${fmt((d.Price - p) * (1 - f.tax) * d.Amount + fee(p))} менше`, ''];
}

// ---------- weekdays: when is this item usually dearer ----------
const WEEKDAYS = ['понеділок', 'вівторок', 'середа', 'четвер', 'п\'ятниця', 'субота', 'неділя'], WEEK_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
/**
 * Every day's price against the average of the seven days around it, so a slow rise or fall of the price does not matter.
 * @param places list of [{t, p, n}] (day start, average price, units sold), one per city
 * @returns null when there are too few sales, else {days: [{v: typical % off, up: share of weeks above the average, n}], best, worst, clear}
 */
function weekStats(places) {
  const got = WEEKDAYS.map(() => []);
  for (const list of places) {
    const at = new Map(list.map(x => [x.t, x]));
    for (const x of list) {
      const near = [-3, -2, -1, 0, 1, 2, 3].map(k => at.get(x.t + k * DAY)).filter(Boolean);
      if (near.length < 5) continue;
      const mean = near.reduce((s, y) => s + y.p, 0) / near.length;
      got[(new Date(x.t).getUTCDay() + 6) % 7].push((x.p / mean - 1) * 100);
    }
  }
  if (got.some(g => g.length < 6)) return null;
  const days = got.map(g => ({ v: median(g), up: g.filter(x => x > 0).length / g.length, n: g.length }));
  const best = days.reduce((b, d, i) => d.v > days[b].v ? i : b, 0), worst = days.reduce((b, d, i) => d.v < days[b].v ? i : b, 0);
  return { days, best, worst, clear: days[best].v - days[worst].v >= 2 && days[best].up >= 0.6 && days[worst].up <= 0.4 };
}
/** Seven bars around zero; the number stands on every bar, so no axis is needed. */
function weekBars(el, days) {
  const W = 560, H = 150, mid = 72, w = 44, gap = W / 7, top = Math.max(1, ...days.map(d => Math.abs(d.v))), k = 44 / top;
  const bar = (d, i) => {
    const x = i * gap + (gap - w) / 2, h = Math.max(1, Math.abs(d.v) * k), up = d.v >= 0, y = up ? mid - h : mid, r = Math.min(4, h);
    const path = up ? `M${x} ${mid}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${mid}z` : `M${x} ${mid}V${mid + h - r}q0 ${r} ${r} ${r}h${w - 2 * r}q${r} 0 ${r} ${-r}V${mid}z`;
    return `<g><title>Дорожче за звичайне у ${Math.round(d.up * 100)} % тижнів</title><rect x="${i * gap}" y="0" width="${gap}" height="${H}" fill="transparent"/><path d="${path}" fill="${up ? '#338ced' : '#e76624'}"/>
      <text x="${x + w / 2}" y="${up ? y - 6 : mid + h + 14}" text-anchor="middle" style="fill:#e8e5de">${(d.v > 0 ? '+' : '') + d.v.toFixed(1)}%</text><text x="${x + w / 2}" y="${H - 4}" text-anchor="middle">${tr(WEEK_SHORT[i])}</text></g>`;
  };
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%" role="img">${days.map(bar).join('')}<line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="#6b7280"/></svg>`;
}
/** Draws the weekday part of the price window for the cities ticked there. */
async function drawWeek() {
  const { id, q, on } = chart, day = x => new Date(Date.now() - x * DAY).toISOString().slice(0, 10);
  const msg = $('weekMsg'), plot = $('weekPlot');
  plot.textContent = ''; msg.textContent = 'Рахую дні тижня…';
  try {
    const rows = await get(`${API}/history/${encodeURIComponent(id)}.json?locations=${PRICE_PLACES.map(encodeURIComponent).join(',')}&qualities=${q}&time-scale=24&date=${day(90)}&end_date=${day(0)}`);
    if (chart.id !== id || chart.q !== q) return;
    const s = weekStats(rows.filter(r => on.has(r.location)).map(r => (r.data || []).filter(d => d.item_count > 0).map(d => ({ t: Math.floor(Date.parse(d.timestamp + 'Z') / DAY) * DAY, p: d.avg_price, n: d.item_count }))));
    if (!s) { msg.textContent = 'Замало продажів, щоб побачити різницю між днями тижня.'; return }
    weekBars(plot, s.days);
    msg.textContent = s.clear ? `Зазвичай найдорожче: ${WEEKDAYS[s.best]} · найдешевше: ${WEEKDAYS[s.worst]}` : 'День тижня на ціну майже не впливає, продавай коли зручно.';
  } catch (e) { msg.textContent = 'Помилка: ' + e.message }
}