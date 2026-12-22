// Interface language. The page is written in Ukrainian; for English every text node, title, placeholder,
// alert and status line is translated on the fly from window.EN (lang_en.js).
// Lookup key = text with every number and every Latin run (item names, cities, "ROI"...) replaced by {0},{1}...
// so "Готово: 270 угод у Lymhurst" and "Готово: 12 угод у Martlock" share one entry: "Готово: {0} угод у {1}".
(function () {
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'uk') localStorage.setItem('ao_lang', q);
  const LANG = window.LANG = localStorage.getItem('ao_lang') || 'en';
  const CYR = /[А-Яа-яІіЇїЄєҐґ]/;
  // numbers (with thousands separators, times, signs, %), Latin runs (names), quoted names «...»
  const TOKEN = /«[^»]*»|[+\-−]?\d+(?:[\s\u00a0\u202f.,:]\d+)*(?:\s?%)?|[A-Za-z][A-Za-z0-9'’@._\-]*(?:[ \u00a0][A-Za-z0-9'’@._\-]+)*/g;
  const miss = window.I18N_MISS = new Map();

  function norm(s) {
    const vals = [];
    const key = s.replace(TOKEN, m => { vals.push(m); return '{' + (vals.length - 1) + '}'; });
    return [key, vals];
  }
  // a «quoted» Ukrainian value (tab or button name) is translated too
  function fill(t, vals) {
    return t.replace(/\{(\d+)\}/g, (m, i) => { const v = vals[+i]; return v == null ? m : CYR.test(v) ? quoted(v) : v; });
  }
  function quoted(v) {
    const whole = look(v); if (whole != null) return whole;
    if (v[0] === '«') { const inner = look(v.slice(1, -1)); if (inner != null) return '«' + inner + '»'; }
    return v;
  }
  function look(s) {
    const D = window.EN || {};
    if (D[s] != null) return D[s];
    const [key, vals] = norm(s);
    if (D[key] != null) return fill(D[key], vals);
    return null;
  }
  // one piece of text: whole, then by " · " parts, then by sentences
  function seg(s) {
    if (!CYR.test(s)) return s;
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
    let r = look(core);
    if (r == null && core.includes(' · ')) r = core.split(' · ').map(seg).join(' · ');
    if (r == null) {
      // "Помилка: <message>": label and message separately
      const i = core.indexOf(': ');
      if (i > 0) { const head = look(core.slice(0, i + 1)); if (head != null) r = head + ' ' + seg(core.slice(i + 2)); }
    }
    if (r == null) {
      const parts = core.split(/(?<=[.!?…])\s+(?=[A-ZА-ЯІЇЄҐ0-9«🔔(])/u);
      if (parts.length > 1) r = parts.map(seg).join(' ');
    }
    if (r == null) {
      const [key] = norm(core);
      if (!miss.has(key)) miss.set(key, core);
      return s;
    }
    return lead + r + tail;
  }
  const tr = window.tr = t => (LANG !== 'en' || t == null || !CYR.test(String(t))) ? t : String(t).split('\n').map(seg).join('\n');

  if (LANG !== 'en') return;
  document.documentElement.lang = 'en';
  const ATTRS = ['title', 'placeholder', 'aria-label'];
  // write only when the text really changes, or the observer would wake itself up forever
  function attr(el, a) { const v = el.getAttribute(a); if (v && CYR.test(v)) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }
  function node(n) {
    if (n.nodeType === 3) {
      const p = n.parentNode;
      if (p && (p.nodeName === 'SCRIPT' || p.nodeName === 'STYLE')) return;
      if (CYR.test(n.nodeValue)) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
    } else if (n.nodeType === 1) {
      if (n.nodeName === 'SCRIPT' || n.nodeName === 'STYLE') return;
      for (const a of ATTRS) attr(n, a);
      for (let c = n.firstChild; c; c = c.nextSibling) node(c);
    }
  }
  new MutationObserver(list => {
    for (const m of list) {
      if (m.type === 'characterData') node(m.target);
      else if (m.type === 'attributes') attr(m.target, m.attributeName);
      else for (const n of m.addedNodes) node(n);
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  const al = window.alert.bind(window), cf = window.confirm.bind(window);
  window.alert = m => al(tr(m));
  window.confirm = m => cf(tr(m));
})();
