// A picture of a trip to show friends: route, spending, profit and (if wanted) the goods. Nothing about the player gets on it.
const SHARE_W = 1200, SHARE_H = 675, SHARE_LINK = 'github.com/epikSTAR-1/albion-helper';
let shareTrip = null;

/** The plan on screen or a saved trip in one shape: {title, tiles: [[label, value, color]], items: [{id, name, qty}]} */
function shareOfPlan(r) {
  return {
    title: routeTxt(r), items: [...r.cart].sort((a, b) => b.exp - a.exp),
    tiles: [['Витрати', fmt(r.cart.reduce((s, x) => s + x.spend, 0))], ['Очікуваний прибуток', '+' + fmt(r.exp), '#7fd38a'], ...(r.perHour ? [['За годину в дорозі', '≈ ' + fmt(r.perHour)]] : [['Товарів', String(r.cart.length)]])]
  };
}
function shareOfTrip(d) {
  const real = d.real != null;
  return {
    title: d.name, items: d.trip.items,
    tiles: [['Витрати', fmt(d.spend)], [real ? 'План обіцяв' : 'Очікуваний прибуток', '+' + fmt(d.exp), real ? null : '#7fd38a'], ...(real ? [['Вийшло насправді', (d.real > 0 ? '+' : '') + fmt(d.real), d.real >= 0 ? '#7fd38a' : '#ff8d7a']] : [['Товарів', String(d.trip.items.length)]])]
  };
}
async function icon(id) {
  try {
    const r = await hostGet(`${ICON}${encodeURIComponent(id)}.png?size=80`), img = new Image();
    await new Promise((ok, fail) => { img.onload = ok; img.onerror = fail; img.src = 'data:image/png;base64,' + r.body }); // decode() would wait for a visible window
    return img;
  } catch { return null }
}
async function drawShare() {
  const s = shareTrip, cv = $('shareCanvas'), g = cv.getContext('2d'), withItems = $('shareItems').checked;
  const items = withItems ? s.items.slice(0, 6) : [], icons = await Promise.all(items.map(x => icon(x.id)));
  if (s !== shareTrip) return;
  cv.width = SHARE_W; cv.height = SHARE_H;
  const font = (px, w = 400) => { g.font = `${w} ${px}px "Segoe UI",sans-serif` };
  // the largest size that still fits the width, then an ellipsis
  const text = (t, x, y, max, px, w, color, align = 'left') => {
    let size = px;
    font(size, w);
    while (g.measureText(t).width > max && size > px * 0.6) font(--size, w);
    while (g.measureText(t).width > max && t.length > 2) t = t.slice(0, -2) + '…';
    g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y);
  };
  const box = (x, y, w, h) => { g.beginPath(); g.roundRect(x, y, w, h, 16); g.fillStyle = '#1c1f25'; g.fill(); g.strokeStyle = '#2e333c'; g.lineWidth = 2; g.stroke() };
  g.fillStyle = '#14161a'; g.fillRect(0, 0, SHARE_W, SHARE_H);
  g.fillStyle = '#e0b058'; g.fillRect(0, 0, SHARE_W, 8);
  g.beginPath(); g.arc(72, 72, 26, 0, 7); g.fill();
  text('A', 72, 82, 60, 28, 700, '#2a1a05', 'center');
  text('Albion Helper', 114, 82, 500, 28, 700, '#e8e5de');
  text(tr(REGIONS[REGION]) + ' · ' + new Date().toLocaleDateString(DATE_LOCALE), SHARE_W - 48, 82, 420, 24, 400, '#9aa1ad', 'right');
  const mid = items.length ? (3 - Math.ceil(items.length / 2)) * 42 : 90; // a short list or none: everything moves to the middle
  text(s.title, 48, 176 + mid, SHARE_W - 96, 60, 700, '#f0c878');
  const w = (SHARE_W - 96 - 2 * 20) / 3;
  s.tiles.forEach(([label, value, color], i) => {
    const x = 48 + i * (w + 20), y = 212 + mid;
    box(x, y, w, 118);
    text(tr(label), x + 22, y + 40, w - 44, 22, 400, '#9aa1ad');
    text(value, x + 22, y + 90, w - 44, 42, 700, color || '#e8e5de');
  });
  items.forEach((x, i) => {
    const cw = (SHARE_W - 96 - 20) / 2, cx = 48 + (i % 2) * (cw + 20), cy = 352 + mid + Math.floor(i / 2) * 84;
    box(cx, cy, cw, 72);
    if (icons[i]) g.drawImage(icons[i], cx + 8, cy + 4, 64, 64);
    const left = icons[i] ? 84 : 22;
    text(x.name, cx + left, cy + 45, cw - left - 130, 24, 600, '#e8e5de');
    text('× ' + fmt(x.qty), cx + cw - 22, cy + 45, 104, 24, 700, '#f0c878', 'right');
  });
  const more = withItems ? s.items.length - items.length : 0;
  if (more > 0) text(tr(`і ще товарів: ${more}`), 48, 640, 500, 22, 400, '#9aa1ad');
  text(SHARE_LINK, SHARE_W - 48, 640, 640, 24, 600, '#e0b058', 'right');
}
const shareBlob = () => new Promise(r => $('shareCanvas').toBlob(r, 'image/png'));
async function openShare(what) {
  shareTrip = what;
  $('shareMsg').textContent = '';
  $('shareWin').hidden = false;
  $('shareClose').focus();
  await drawShare();
}
function initShare() {
  const close = () => { $('shareWin').hidden = true; shareTrip = null };
  $('shareClose').onclick = close;
  $('shareWin').onclick = e => { if (e.target === $('shareWin')) close() };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && shareTrip) close() });
  $('shareItems').onchange = drawShare;
  $('planShare').onclick = () => { const r = routesP[planAt]; if (r) openShare(shareOfPlan(r)) };
  $('shareCopy').onclick = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': shareBlob() })]);
      $('shareMsg').textContent = 'Скопійовано. Встав у чат: Ctrl+V.';
    } catch { $('shareMsg').textContent = 'Не вийшло скопіювати, збережи файл.' }
  };
  $('shareSave').onclick = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await shareBlob());
    a.download = 'albion-trip.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60e3);
  };
}