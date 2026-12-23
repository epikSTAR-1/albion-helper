// Right after the start the app works out every tab in the background, so the tabs open with results already there.
// The player always comes first: the background work waits while a search is running and never touches a tab
// the player has searched himself. The trip plan is left alone (it keeps the ticks), it reuses the prices of «Перевезення».

const PRELOAD = ['trade', 'craft', 'refine', 'enchant', 'bm', 'cheap', 'meld', 'farm', 'vault', 'orders'];
const preloadOn = () => localStorage.getItem('ao_preload') !== 'off';

/** Progress label of a search: text for the player's own search, a marker for the background one. */
const note = (c, text) => c.background ? { background: c.tab } : text;
/** Lets the player's search go first; stops when he has searched this tab himself meanwhile. */
async function yieldTo(label) {
  while ($('go').disabled) await sleep(300);
  if (RAN[label.background] != null || !preloadOn()) throw Error('not needed');
}

async function startPreload() {
  const list = [...new Set([...PRELOAD.filter(t => t === tab), ...PRELOAD])], line = $('preload');
  for (let i = 0; i < list.length && preloadOn(); i++) {
    const t = list[i];
    while ($('go').disabled) await sleep(300);
    if (RAN[t] != null) continue;
    line.hidden = false; line.textContent = `Завантажую ціни: вкладка ${i + 1} з ${list.length}`;
    const c = { ...cfg(), tab: t, background: true };
    try { const msg = await RUN[t](c); if (RAN[t] == null) searched(c, [msg]); if (tab === t) showStatus(t) }
    catch { /* nothing to show for this tab yet (no bank, no orders, no filters): the player sees why when he searches */ }
  }
  line.hidden = true;
}

function initPreload() {
  $('sPreload').checked = preloadOn();
  $('sPreload').onchange = () => { localStorage.setItem('ao_preload', $('sPreload').checked ? 'on' : 'off'); say('Збережено.') };
  if (preloadOn()) setTimeout(startPreload, 1500);
}
