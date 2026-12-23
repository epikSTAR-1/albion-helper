// How far a deal can be trusted: public prices are often old, bait listings and one-off sales look like huge profit.
// Every table that suggests buying something shows this score; the «Надійність» filter hides the weakest deals.
// Uses the page helpers (ageTxt, fmt) at call time only.

/**
 * @param f.ages   ages (hours) of every price the deal depends on
 * @param f.vol    sales per day where it is sold (null = unknown)
 * @param f.sell   selling price / average real sale price there (null = no average)
 * @param f.buy    buying price / average real sale price there (null = no average)
 * @param f.capped the cheapest seller asks far too much, the average was used instead
 * @param f.roi    profit in % of the cost
 * @param f.stock  units really seen on the market; f.want — units buyers are waiting for
 * @param f.waits  has to wait for a buyer (sell order) or a seller (buy order)
 */
function trustOf(f) {
  let score = 100;
  const why = [];
  const less = (n, text) => { score -= n; why.push('− ' + text) };
  const more = (n, text) => { score += n; why.push('+ ' + text) };

  const age = Math.max(0, ...f.ages.filter(x => x != null));
  const agePenalty = age > 12 ? 50 : age > 6 ? 35 : age > 3 ? 20 : age > 1 ? 10 : 0;
  if (agePenalty) less(agePenalty, `ціні вже ${ageTxt(age)}`);

  if (f.vol == null) less(45, 'невідомо, як часто це купують');
  else if (f.vol < 1) less(45, 'купують рідше, ніж раз на день');
  else if (f.vol < 20) less(f.vol < 5 ? 25 : 10, `купують лише ${f.vol.toFixed(1)} шт на день`);

  if (f.capped) less(10, 'найдешевший продавець завищив ціну, взято середню');
  else if (f.sell == null) less(15, 'немає середньої ціни для порівняння');
  else if (f.sell > 1.1) less(f.sell > 1.3 ? 30 : 12, `ціна продажу на ${Math.round(f.sell * 100 - 100)} % вища за середню`);
  if (f.buy != null && f.buy < 0.75) less(f.buy < 0.5 ? 30 : 12, `ціна купівлі на ${Math.round(100 - f.buy * 100)} % нижча за середню: може бути помилка або вже розкупили`);

  if (f.roi > 60) less(f.roi > 150 ? 30 : 10, `прибуток ${Math.round(f.roi)} % — підозріло багато`);
  if (f.waits) less(5, 'ордер треба чекати');
  if (+f.stock > 0) more(10, 'видно, скільки штук є на ринку');
  if (+f.want > 0) more(5, 'видно, скільки штук хочуть купити');

  return { score: Math.max(0, Math.min(100, score)), why };
}

const TRUST_OK = 50, TRUST_GOOD = 75;
/** Stores the result in the row (d.trust is sortable). */
function rate(d, facts) {
  const t = trustOf(facts);
  d.trust = t.score;
  d.trustWhy = t.why;
  return d;
}
const trustCell = d => {
  const [cls, word] = d.trust >= TRUST_GOOD ? ['good', 'надійна'] : d.trust >= TRUST_OK ? ['warn', 'середня'] : ['bad', 'ризик'];
  return `<td title="Надійність: ${d.trust} зі 100\n${d.trustWhy.join('\n') || '+ свіжі ціни, товар добре продається'}" style="cursor:help"><span class="pill ${cls}">${d.trust}</span><br><span class="tag ${cls}">${word}</span></td>`;
};

/** Keeps rows above the chosen level; tells how many different items were left out completely. */
function trusted(rows, min) {
  const kept = rows.filter(d => d.trust >= min), ids = new Set(kept.map(d => d.id));
  return { rows: kept, hidden: new Set(rows.filter(d => !ids.has(d.id)).map(d => d.id)).size };
}
const hiddenTxt = n => n ? ` Приховано ненадійних: ${n}.` : '';
