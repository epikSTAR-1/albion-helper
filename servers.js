// How alive each game server is right now: kills per minute (official kill feed) and what is sold a day (public market data).
// The kill feed answers only to programs, not to web pages, so the app window asks for it on the page's behalf.

/** Reads one of a few allowed public addresses through the app window: {type, body: base64}. */
const hostAsks = new Map();
let hostAskId = 0;
function hostGet(url) {
  if (!HOST) return Promise.reject(Error('Ці дані доступні тільки у вікні Albion Helper'));
  return new Promise((ok, fail) => {
    const id = ++hostAskId, timer = setTimeout(() => { hostAsks.delete(id); fail(Error('Немає відповіді')) }, 25e3);
    hostAsks.set(id, r => { clearTimeout(timer); hostAsks.delete(id); r.ok ? ok(r) : fail(Error('Немає відповіді')) });
    toHost('get:' + JSON.stringify({ id, url }));
  });
}
const onHostAnswer = r => hostAsks.get(r.id)?.(r);
const hostJson = async url => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((await hostGet(url)).body), x => x.charCodeAt(0))));

const KILL_FEED = { europe: 'gameinfo-ams', west: 'gameinfo', east: 'gameinfo-sgp' };
// everyday goods everyone trades: enough to compare worlds
const POPULAR = ['T4_LEATHER', 'T5_LEATHER', 'T4_CLOTH', 'T5_CLOTH', 'T4_METALBAR', 'T5_METALBAR', 'T4_PLANKS', 'T5_PLANKS', 'T4_RUNE', 'T5_RUNE', 'T4_BAG', 'T6_POTION_HEAL', 'T7_MEAL_OMELETTE'];
let resS = [], sortS = { k: 'trade', d: -1 };

async function killsPerMinute(region) {
  const list = await hostJson(`https://${KILL_FEED[region]}.albiononline.com/api/gameinfo/events?limit=51&offset=0`);
  const t = list.map(e => Date.parse(e.TimeStamp)).filter(Boolean).sort((a, b) => a - b);
  // the feed is published with a delay, so only its own times count; one that stands still for an hour means the server is down
  if (t.length < 2 || Date.now() - t.at(-1) > 36e5) return 0;
  return (t.length - 1) / Math.max(0.2, (t.at(-1) - t[0]) / 60e3);
}
async function tradePerDay(region) {
  const base = API.replace(REGION, region) + '/history/';
  const rows = digestHistory(await get(base + POPULAR.join(',') + `.json?locations=${cityList}&qualities=1&time-scale=24`));
  return Object.values(rows).reduce((s, q) => s + (q[1]?.all?.sum || 0), 0) / 7;
}
async function runServers() {
  say('Питаю, що зараз на серверах…');
  const quiet = p => p.catch(() => null);
  const [rows, steam] = await Promise.all([
    Promise.all(Object.keys(REGIONS).map(async r => {
      const [kills, trade] = await Promise.all([quiet(killsPerMinute(r)), quiet(tradePerDay(r))]);
      return { id: r, name: REGIONS[r], kills, trade };
    })),
    quiet(hostJson('https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=761890'))
  ]);
  if (rows.every(r => r.kills == null && r.trade == null)) throw Error('Жоден сервер не відповів, спробуй за хвилину.');
  const top = k => Math.max(...rows.map(r => r[k] || 0));
  resS = rows.map(r => ({ ...r, killShare: r.kills == null ? null : r.kills / (top('kills') || 1) * 100, tradeShare: r.trade == null ? null : r.trade / (top('trade') || 1) * 100 }));
  const n = steam?.response?.player_count;
  $('srvSum').innerHTML = n ? `<div class="sum"><div class="t">Зараз у грі через Steam, усі сервери разом</div><b>${fmt(n)}</b></div>` : '';
  renderS();
  return HOST ? 'Готово.' : 'Вбивства й Steam видно тільки у вікні Albion Helper.';
}
const COLS_S = [['name', 'Сервер', 'l'], ['kills', 'Вбивств за хвилину'], ['killShare', 'Бої, % від найжвавішого'], ['trade', 'Торгівля, срібла на день'], ['tradeShare', 'Торгівля, % від найжвавішого']];
function renderS() {
  const pct = v => v == null ? '<td class="dim">—</td>' : `<td class="${v > 99 ? 'good' : ''}">${Math.round(v)}</td>`;
  $('rowsS').innerHTML = sorted(resS, sortS).map(d => `<tr><td class="l"><b>${d.name}</b>${d.id === REGION ? '<br><span class="tag good">твій сервер</span>' : ''}</td>
    <td>${d.kills == null ? '—' : d.kills.toFixed(d.kills < 10 ? 1 : 0)}</td>${pct(d.killShare)}<td>${fmt(d.trade)}</td>${pct(d.tradeShare)}</tr>`).join('');
  markSort('headS', sortS);
}
const initServers = () => head('headS', COLS_S, sortS, renderS);