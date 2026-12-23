// Line charts: item price history (the small line icon next to any item name) and the capital graph.
// Colors belong to the place, never to its rank; the set is checked for color blindness on the panel background.
const PLACE_COLOR = {
  'Martlock': '#338ced', 'Lymhurst': '#e76624', 'Bridgewatch': '#00a888', 'Fort Sterling': '#d28e05', 'Thetford': '#e24d8b',
  'Caerleon': '#0aac23', 'Brecilien': '#9887ef', 'Black Market': '#eb6263'
};
const DAY = 864e5;
const dayTxt = t => new Date(t).toLocaleDateString(DATE_LOCALE, { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const short = v => Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : Math.abs(v) >= 1e4 ? +(v / 1e3).toFixed(1) + 'K' : fmt(v);

function niceTicks(lo, hi, n = 5) {
  const raw = (hi - lo) / n || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(k => k * mag).find(s => s >= raw);
  const out = [];
  for (let v = Math.floor(lo / step) * step; v < hi + step * 0.999; v += step) out.push(v);
  return out;
}

/**
 * Draws into el. series: [{name, color, pts: [{t, v, note}]}] with t = UTC day start.
 * The pointer (or ←/→ keys) snaps to a day and lists every series on it.
 */
function lineChart(el, series, { height = 300, cap = null } = {}) {
  el.textContent = '';
  const days = [...new Set(series.flatMap(s => s.pts.map(p => p.t)))].sort((a, b) => a - b);
  if (!days.length) return;
  const W = Math.max(320, el.clientWidth), H = height, L = 58, R = 16, T = 12, B = 26;
  const vals = series.flatMap(s => s.pts.map(p => cap ? Math.min(p.v, cap) : p.v));
  const min = Math.min(...vals), max = Math.max(...vals), pad = (max - min) * 0.06 || max * 0.05 || 1;
  const ticks = niceTicks(Math.max(0, min - pad), max + pad), y0 = ticks[0], y1 = ticks.at(-1);
  const t0 = days[0], t1 = days.at(-1);
  const X = t => t1 === t0 ? L + (W - L - R) / 2 : L + (t - t0) / (t1 - t0) * (W - L - R);
  const Y = v => T + (y1 - Math.min(v, y1)) / (y1 - y0) * (H - T - B);

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return svg.appendChild(n);
  };
  for (const [k, v] of Object.entries({ width: W, height: H, tabindex: 0, role: 'img', class: 'chart' })) svg.setAttribute(k, v);
  for (const v of ticks) {
    add('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), stroke: '#2e333c' });
    add('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end' }, short(v));
  }
  const every = Math.max(1, Math.ceil(days.length / ((W - L - R) / 64)));
  days.forEach((t, i) => {
    // the last day is always named; skip a neighbour that would touch it
    if (i === days.length - 1 || (i % every === 0 && days.length - 1 - i >= every * 0.7)) add('text', { x: X(t), y: H - 8, 'text-anchor': 'middle' }, dayTxt(t));
  });
  for (const s of series) {
    if (s.pts.length > 1) add('polyline', { points: s.pts.map(p => X(p.t).toFixed(1) + ',' + Y(p.v).toFixed(1)).join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    const e = s.pts.at(-1);
    if (e) add('circle', { cx: X(e.t), cy: Y(e.v), r: 4.5, fill: s.color, stroke: '#1c1f25', 'stroke-width': 2 });
  }

  const hair = add('line', { y1: T, y2: H - B, stroke: '#6b7280', visibility: 'hidden' });
  const dots = series.map(s => add('circle', { r: 4.5, fill: s.color, stroke: '#1c1f25', 'stroke-width': 2, visibility: 'hidden' }));
  const tip = document.createElement('div');
  tip.className = 'charttip';
  tip.hidden = true;
  let at = -1;
  const row = (cls, ...kids) => { const n = document.createElement('div'); n.className = cls; n.append(...kids); return n };
  const span = (cls, text) => { const n = document.createElement('span'); n.className = cls; n.textContent = text; return n };
  function show(i) {
    at = Math.max(0, Math.min(days.length - 1, i));
    const t = days[at], x = X(t);
    hair.setAttribute('x1', x); hair.setAttribute('x2', x); hair.setAttribute('visibility', 'visible');
    const lines = [];
    series.forEach((s, k) => {
      const p = s.pts.find(q => q.t === t);
      dots[k].setAttribute('visibility', p ? 'visible' : 'hidden');
      if (!p) return;
      dots[k].setAttribute('cx', x); dots[k].setAttribute('cy', Y(p.v));
      const key = span('key', ''); key.style.background = s.color;
      const b = document.createElement('b'); b.textContent = fmt(p.v);
      lines.push([p.v, row('r', key, b, span('dim', s.name), ...(p.note ? [span('dim', p.note)] : []))]);
    });
    tip.replaceChildren(row('d', dayTxt(t)), ...lines.sort((a, b) => b[0] - a[0]).map(l => l[1]));
    tip.hidden = false;
    const w = tip.offsetWidth;
    tip.style.left = (x + w + 24 > W ? x - w - 12 : x + 12) + 'px';
  }
  function hide() { tip.hidden = true; for (const n of [hair, ...dots]) n.setAttribute('visibility', 'hidden') }
  svg.addEventListener('pointermove', e => {
    const x = e.clientX - svg.getBoundingClientRect().left;
    let best = 0;
    days.forEach((t, i) => { if (Math.abs(X(t) - x) < Math.abs(X(days[best]) - x)) best = i });
    show(best);
  });
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('focus', () => { if (svg.matches(':focus-visible')) show(days.length - 1) });
  svg.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) { show(at + step); e.preventDefault() }
  });
  const box = document.createElement('div');
  box.className = 'chartbox';
  box.append(svg, tip);
  el.append(box);
}

// ---------- item price history window ----------
const PRICE_PLACES = Object.keys(PLACE_COLOR);
const chartBtn = (id, q) => `<button class="ch" data-chart="${id}" data-q="${q || 1}" title="Графік ціни за 4 тижні"><svg viewBox="0 0 14 12"><path d="M1 10 5 5l3 3 5-7"/></svg></button>`;
const chart = { id: null, name: '', q: 1, rows: [], on: null };

async function openChart(id, q) {
  const names = await items();
  Object.assign(chart, { id, q: +q || 1, name: names[id] || id, rows: [] });
  // royal cities by default; for the Black Market tab — the pair that matters there
  chart.on = new Set(tab === 'bm' ? ['Caerleon', 'Black Market'] : CITIES);
  $('chartName').textContent = chart.name;
  $('chartId').textContent = id;
  $('chartQ').value = chart.q;
  $('chartWin').hidden = false;
  $('chartClose').focus();
  await loadChart();
}
async function loadChart() {
  const { id, q } = chart;
  $('chartMsg').textContent = 'Завантажую історію цін…';
  $('chartPlot').textContent = $('chartRows').textContent = $('weekPlot').textContent = $('weekMsg').textContent = '';
  try {
    const url = `${API}/history/${encodeURIComponent(id)}.json?locations=${PRICE_PLACES.map(encodeURIComponent).join(',')}&qualities=${q}&time-scale=24`;
    const rows = await get(url);
    if (chart.id !== id || chart.q !== q) return; // another item was opened meanwhile
    chart.rows = rows;
    drawChart();
    drawWeek();
  } catch (e) { $('chartMsg').textContent = 'Помилка: ' + e.message }
}
function drawChart() {
  const since = Date.now() - (+$('chartDays').value + 1) * DAY;
  const all = PRICE_PLACES.map(name => {
    const data = (chart.rows.find(r => r.location === name)?.data || []).filter(d => d.item_count > 0 && Date.parse(d.timestamp + 'Z') > since);
    return { name, color: PLACE_COLOR[name], data, pts: data.map(d => ({ t: Math.floor(Date.parse(d.timestamp + 'Z') / DAY) * DAY, v: d.avg_price, note: fmt(d.item_count) + ' шт' })).sort((a, b) => a.t - b.t) };
  });
  const shown = all.filter(s => s.pts.length && chart.on.has(s.name));
  // one crazy sale must not flatten the whole graph
  const mid = median(shown.flatMap(s => s.pts.map(p => p.v))), cap = mid ? mid * 2.5 : null;
  const cut = cap && shown.some(s => s.pts.some(p => p.v > cap));
  $('chartMsg').textContent = !all.some(s => s.pts.length) ? 'За цей час ніхто не продавав цю річ такої якості.'
    : !shown.length ? 'Обери хоча б одне місто нижче.'
    : cut ? 'Поодинокі продажі за дуже високою ціною обрізано по верхньому краю.' : '';
  lineChart($('chartPlot'), shown, { height: 300, cap });
  $('chartRows').innerHTML = all.map(s => {
    const n = s.data.reduce((a, d) => a + d.item_count, 0), avg = n ? s.data.reduce((a, d) => a + d.avg_price * d.item_count, 0) / n : null;
    const { tr: trend } = trendOf(s.data), v = s.pts.map(p => p.v);
    return `<tr><td class="l"><label><input type="checkbox" data-place="${s.name}" ${chart.on.has(s.name) ? 'checked' : ''} ${v.length ? '' : 'disabled'}><i class="key" style="background:${s.color}"></i>${s.name}</label></td>
      <td>${v.length ? fmt(v.at(-1)) : '—'}</td><td>${fmt(avg)}</td><td class="dim">${v.length ? fmt(Math.min(...v)) + ' – ' + fmt(Math.max(...v)) : '—'}</td>
      <td>${n ? volTxt(n / +$('chartDays').value) : '—'}</td>
      <td class="${trend == null ? 'dim' : trend >= 3 ? 'good' : trend <= -3 ? 'bad' : 'dim'}">${trend == null ? '—' : (trend > 0 ? '+' : '') + trend.toFixed(1)}</td></tr>`;
  }).join('');
}
function initChart() {
  $('chartQ').innerHTML = Object.entries(QUAL).map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
  const close = () => { $('chartWin').hidden = true; chart.id = null };
  $('chartClose').onclick = close;
  $('chartWin').onclick = e => { if (e.target === $('chartWin')) close() };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close() });
  document.addEventListener('click', e => { const b = e.target.closest?.('[data-chart]'); if (b) openChart(b.dataset.chart, b.dataset.q) });
  $('chartQ').onchange = () => { chart.q = +$('chartQ').value; loadChart() };
  $('chartDays').onchange = drawChart;
  $('chartRows').onchange = e => { const p = e.target.dataset.place; if (p) { chart.on[e.target.checked ? 'add' : 'delete'](p); drawChart(); drawWeek() } };
  let wait = 0;
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (chart.id) drawChart(); if (tab === 'capital') drawCapital() }, 150) });
}
