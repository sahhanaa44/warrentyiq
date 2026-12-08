/** Browser-side versions of the engines, used by the landing-page lab. Same algorithms as the Python service. */
export type Rule = { a: string[]; b: string[]; support: number; confidence: number; lift: number };
class N { item: string | null; count = 0; parent: N | null; children = new Map<string, N>(); link: N | null = null; constructor(i: string | null, p: N | null) { this.item = i; this.parent = p; } }
function build(tx: [string[], number][], minCount: number) {
  const freq = new Map<string, number>(); tx.forEach(([t, w]) => t.forEach(i => freq.set(i, (freq.get(i) || 0) + w))); [...freq].forEach(([k, v]) => v < minCount && freq.delete(k));
  const root = new N(null, null), header = new Map<string, N>();
  tx.forEach(([t, w]) => { let cur = root; [...new Set(t)].filter(i => freq.has(i)).sort((x, y) => freq.get(y)! - freq.get(x)! || x.localeCompare(y)).forEach(i => { let n = cur.children.get(i); if (!n) { n = new N(i, cur); cur.children.set(i, n); n.link = header.get(i) || null; header.set(i, n); } n.count += w; cur = n; }); });
  return { header, freq };
}
function mine(header: Map<string, N>, freq: Map<string, number>, minCount: number, suffix: string[], out: Map<string, number>, maxLen: number) {
  [...freq.keys()].sort((a, b) => freq.get(a)! - freq.get(b)! || a.localeCompare(b)).forEach(item => {
    const set = [...suffix, item]; out.set(set.sort().join("\u0001"), freq.get(item)!); if (set.length >= maxLen) return;
    const base: [string[], number][] = []; for (let n = header.get(item) || null; n; n = n.link) { const path: string[] = []; for (let p = n.parent; p && p.item !== null; p = p.parent) path.push(p.item); if (path.length) base.push([path, n.count]); }
    const c = build(base, minCount); if (c.freq.size) mine(c.header, c.freq, minCount, set, out, maxLen);
  });
}
export function fpGrowth(transactions: string[][], minSupport: number, minConfidence = 0.5, maxLen = 4) {
  const n = transactions.length, minCount = Math.max(1, Math.ceil(minSupport * n - 1e-9)), { header, freq } = build(transactions.map(t => [t, 1]), minCount), out = new Map<string, number>(); mine(header, freq, minCount, [], out, maxLen);
  const sets = [...out].map(([k, c]) => ({ items: k.split("\u0001"), count: c, support: c / n })).sort((a, b) => b.count - a.count || a.items.join().localeCompare(b.items.join()));
  const cnt = (s: string[]) => out.get([...s].sort().join("\u0001")) || 0, rules: Rule[] = [];
  sets.filter(s => s.items.length > 1).forEach(s => { const m = s.items.length; for (let mask = 1; mask < (1 << m) - 1; mask++) { const a = s.items.filter((_, i) => mask & (1 << i)), b = s.items.filter((_, i) => !(mask & (1 << i))), conf = s.count / cnt(a); if (conf >= minConfidence) rules.push({ a, b, support: s.support, confidence: conf, lift: conf / (cnt(b) / n) }); } });
  return { n, minCount, itemsets: sets, rules: rules.sort((x, y) => y.lift - x.lift || y.confidence - x.confidence) };
}
const STOP = new Set("the a an and or of on in at to is are was were it its this that with for from by be has have had after before since very".split(" "));
const tok = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
export function similarity(a: string, b: string, corpus: string[]) {
  const docs = [...corpus, a, b].map(tok), N = docs.length, df = new Map<string, number>(); docs.forEach(d => new Set(d).forEach(w => df.set(w, (df.get(w) || 0) + 1)));
  const vec = (d: string[]) => { const tf = new Map<string, number>(); d.forEach(w => tf.set(w, (tf.get(w) || 0) + 1)); const v = new Map<string, number>(); tf.forEach((c, w) => v.set(w, (1 + Math.log(c)) * (Math.log((1 + N) / (1 + df.get(w)!)) + 1))); return v; };
  const va = vec(tok(a)), vb = vec(tok(b)), norm = (v: Map<string, number>) => Math.sqrt([...v.values()].reduce((s, x) => s + x * x, 0)); let dot = 0; const shared: { w: string; x: number }[] = [];
  va.forEach((x, w) => { if (vb.has(w)) { dot += x * vb.get(w)!; shared.push({ w, x: x * vb.get(w)! }); } });
  return { score: dot / ((norm(va) * norm(vb)) || 1), words: shared.sort((p, q) => q.x - p.x).map(s => s.w) };
}
/** Same documented weights as the reliability service. */
export const reliability = (claimsPerUnit: number, critical: number, repeat: number, costShare: number, growth: number) =>
  Math.round(1000 * (1 - (0.4 * Math.min(claimsPerUnit / 2, 1) + 0.2 * critical + 0.15 * Math.min(repeat * 2, 1) + 0.15 * Math.min(costShare / 0.25, 1) + 0.1 * Math.min(Math.max(growth, 0), 1)))) / 10;
