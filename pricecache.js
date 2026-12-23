// Public prices and sales history, remembered per item: every tab, filter and restart reuses what is already loaded
// and only the missing items are downloaded. Fresher in-game prices are still laid over on every search (applyLive).
// Uses the page helpers (API, REGION, batches, fetchApi, applyLive, say, prog) at call time only.

const KEEP = { prices: 30 * 60e3, history: 6 * 36e5 }; // prices change all the time, sales history once a day
const PRICE_CITIES = ['Martlock', 'Lymhurst', 'Bridgewatch', 'Fort Sterling', 'Thetford', 'Caerleon', 'Brecilien', 'Black Market'];
const LOADED = new Map(); // key -> { t, places, rows }

// ---------- disk (IndexedDB); without it everything still works, only until the window is closed ----------
let diskOpen = null;
const disk = () => diskOpen ??= new Promise(done => {
  try {
    const ask = indexedDB.open('ao_prices', 1);
    ask.onupgradeneeded = () => ask.result.createObjectStore('items').createIndex('t', 't');
    ask.onsuccess = () => {
      const old = ask.result.transaction('items', 'readwrite').objectStore('items').index('t').openCursor(IDBKeyRange.upperBound(Date.now() - KEEP.history));
      old.onsuccess = () => { const c = old.result; if (c) { c.delete(); c.continue() } };
      done(ask.result);
    };
    ask.onerror = ask.onblocked = () => done(null);
  } catch { done(null) }
});
/** One transaction; work(store) queues the requests. Never throws: the disk is only a convenience. */
async function onDisk(mode, work) {
  const db = await disk();
  if (db) await new Promise(done => {
    try { const tx = db.transaction('items', mode); tx.oncomplete = tx.onerror = tx.onabort = done; work(tx.objectStore('items')) } catch { done() }
  });
}
function forgetPrices() { LOADED.clear(); return onDisk('readwrite', s => s.clear()) }

// ---------- lookup ----------
const priceKey = (kind, id, q) => [REGION, kind, id, q].join('|');
const usable = (rec, kind, places) => rec && Date.now() - rec.t < KEEP[kind] && places.every(p => rec.places.includes(p));
/** Data for all qualities also answers a question about one quality. */
function remembered(kind, id, q, places) {
  for (const scope of q === 'all' ? ['all'] : [q, 'all']) { const rec = LOADED.get(priceKey(kind, id, scope)); if (usable(rec, kind, places)) return rec }
  return null;
}
async function readBack(kind, ids, q) {
  const keys = ids.flatMap(id => (q === 'all' ? ['all'] : [q, 'all']).map(s => priceKey(kind, id, s))).filter(k => !LOADED.has(k));
  if (keys.length) await onDisk('readonly', s => { for (const k of keys) { const r = s.get(k); r.onsuccess = () => { if (r.result && !LOADED.has(k)) LOADED.set(k, r.result) } } });
}
function remember(kind, ids, q, places, rows, t) {
  const by = new Map(ids.map(id => [id, []])), fresh = [];
  for (const r of rows) by.get(r.item_id)?.push(r);
  for (const [id, own] of by) {
    const key = priceKey(kind, id, q), old = LOADED.get(key), rec = { t, places, rows: own };
    if (usable(old, kind, [])) { // keep other cities loaded earlier
      const more = old.places.filter(p => !places.includes(p));
      if (more.length) { rec.t = Math.min(t, old.t); rec.places = [...places, ...more]; rec.rows = [...own, ...old.rows.filter(r => more.includes(r.city ?? r.location))] }
    }
    LOADED.set(key, rec); fresh.push([key, rec]);
  }
  return onDisk('readwrite', s => { for (const [key, rec] of fresh) s.put(rec, key) });
}

/** Rows of the public API for the items; suffix is the query (locations, qualities, time-scale). No label = quiet background work. */
async function fetchAll(kind, ids, suffix, label, from, total) {
  const background = label?.background, query = new URLSearchParams(suffix.slice(suffix.indexOf('?'))), places = query.get('locations').split(','), q = query.get('qualities') || 'all';
  await readBack(kind, ids, q);
  const missing = ids.filter(id => !remembered(kind, id, q, places));
  if (missing.length) {
    // prices are loaded for every city at once, so the next tab does not ask again
    const ask = kind === 'prices' ? [...new Set([...PRICE_CITIES, ...places])] : places;
    const base = API + '/' + kind + '/', tail = suffix.replace(/locations=[^&]*/, 'locations=' + ask.map(encodeURIComponent).join(',')), parts = batches(missing, base, tail);
    for (let i = 0; i < parts.length; i++) {
      if (background) { await yieldTo(label); parts[i] = parts[i].filter(id => !remembered(kind, id, q, places)); if (!parts[i].length) continue }
      else if (label) { say(`${label}: пакет ${i + 1} з ${parts.length}…`); prog(from + i / parts.length, total) }
      await remember(kind, parts[i], q, ask, await fetchApi(base + parts[i].map(encodeURIComponent).join(',') + tail), Date.now());
    }
  }
  if (background) await yieldTo(label);
  const want = new Set(places), out = [];
  for (const id of new Set(ids)) for (const r of remembered(kind, id, q, places)?.rows ?? []) if (want.has(r.city ?? r.location) && (q === 'all' || String(r.quality) === q)) out.push({ ...r });
  return kind === 'prices' ? applyLive(out, ids, q === 'all' ? null : q) : out;
}
