// A byline is a reporting path. Only a terminal observation can contribute a group.
const keys = Object.keys;
const entries = Object.entries;
const unique = items => [...new Set(items)].sort();
const id = /^[a-z][a-z0-9_]{0,35}$/;
const safe = key => typeof key === 'string' && id.test(key) && !Object.hasOwn(Object.prototype, key);
const sentence = s => typeof s === 'string' && !!s.trim() && !/[\u0000-\u001f]/.test(s);
const reserved = /^(index|nul|aux|con|prn|lpt[1-9]|com[1-9])$/;
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
function need(ok, message) {
  if (!ok) throw new Error(message);
}
function table(obj, max, name) {
  need(record(obj) && keys(obj).length <= max && keys(obj).every(safe), 'Invalid ' + name);
}

export function validate(p) {
  need(p?.format === 'bylines/1', 'Expected bylines/1');
  need([p.title, p.policy, p.scope].every(sentence), 'Missing packet description');
  need(Number.isSafeInteger(p.threshold) && p.threshold >= 1, 'Invalid threshold');
  table(p.claims, 32, 'claim table');
  need(keys(p.claims).length && Object.values(p.claims).every(sentence), 'Missing claims');
  table(p.questions, 8, 'question table (at most eight binary questions)');
  for (const labels of Object.values(p.questions)) {
    need(Array.isArray(labels) && labels.length === 3 && labels.every(sentence) &&
      labels[1] !== labels[2], 'Invalid question or answers');
  }
  table(p.origins, 256, 'observations');
  for (const item of Object.values(p.origins)) {
    need(Array.isArray(item) && item.length === 2 && safe(item[0]) && sentence(item[1]), 'Invalid origin');
  }
  need(Array.isArray(p.reports) && p.reports.length >= 1 && p.reports.length <= 128, 'Expected 1–128 reports');
  const ids = new Set();
  for (const report of p.reports) {
    need(record(report) && safe(report.id) && !reserved.test(report.id) && !ids.has(report.id) &&
      [report.name, report.text].every(sentence), 'Invalid or duplicate report');
    ids.add(report.id);
    table(report.links, 32, 'links');
    for (const [claim, edge] of entries(report.links)) {
      need(Object.hasOwn(p.claims, claim), 'Unknown claim ' + claim);
      if (Array.isArray(edge)) {
        need(edge.length === 3 && typeof edge[0] === 'string' && Object.hasOwn(p.questions, edge[0]), 'Invalid conditional');
      }
      for (const e of Array.isArray(edge) ? edge.slice(1) : [edge]) {
        if (e === '?') continue;
        need(typeof e === 'string' && /^[=+-]/.test(e) && safe(e.slice(1)), 'Invalid source link');
        if (e[0] !== '=') need(Object.hasOwn(p.origins, e.slice(1)), 'Unknown origin ' + e.slice(1));
      }
    }
  }
  return p;
}

// References carry the stance of their upstream observation for THIS claim only.
function trace(origin, claim, reports, groups, choices) {
  const path = [], seen = new Set();
  for (let cursor = origin; ; ) {
    path.push(cursor);
    if (seen.has(cursor)) return { path, issue: 'cycle' };
    seen.add(cursor);
    const link = reports.get(cursor)?.links[claim];
    if (!link) return { path, issue: 'missing reference' };
    const edge = Array.isArray(link) ? link[1 + choices[link[0]]] : link;
    if (edge === '?') return { path, issue: 'unattributed' };
    if (edge[0] === '=') { cursor = edge.slice(1); continue; }
    const source = edge.slice(1);
    return { path, source, group: groups[source][0], stance: edge[0] };
  }
}

function evaluate(p, claim, reports, choices) {
  const paths = p.reports.filter(r => Object.hasOwn(r.links, claim))
    .map(r => trace(r.id, claim, reports, p.origins, choices));
  const collect = sign => unique(paths.filter(t => t.stance === sign).map(t => t.group));
  const support = collect('+'), oppose = collect('-');
  let verdict = 'short';
  if (oppose.length) verdict = 'disputed';
  else if (paths.length === 0 || paths.some(t => t.issue)) verdict = 'unresolved';
  else if (support.length >= p.threshold) verdict = 'meets';
  return { choices, paths, support, oppose, verdict };
}

// Find the adaptive decision tree with the smallest worst-case number of calls.
// A single answer restricts every edge sharing its question, even across outlets.
function plan(worlds, free, memo) {
  const verdict = worlds[0].verdict;
  if (worlds.every(w => w.verdict === verdict)) return { verdict, cost: 0 };
  const signature = worlds.map(w => w.index).join(',');
  if (memo.has(signature)) return memo.get(signature);
  let best;
  for (const q of free) {
    const rest = free.filter(k => k !== q);
    const branches = [0, 1].map(x => plan(worlds.filter(w => w.choices[q] === x), rest, memo));
    const cost = 1 + Math.max(...branches.map(b => b.cost));
    if (!best || cost < best.cost) best = { question: q, cost, branches };
  }
  memo.set(signature, best);
  return best;
}

export function analyze(input, claim, given = {}) {
  const p = validate(input);
  need(typeof claim === 'string' && Object.hasOwn(p.claims, claim), 'Unknown claim');
  table(given, 8, 'answers');
  for (const [q, v] of entries(given)) {
    need(Object.hasOwn(p.questions, q) && (v === 0 || v === 1), 'Unknown question or invalid answer');
  }
  const reports = new Map(p.reports.map(row => [row.id, row]));
  const used = unique(p.reports.map(r => r.links[claim]).filter(Array.isArray).map(e => e[0]));
  const free = used.filter(k => !Object.hasOwn(given, k));
  const worlds = Array.from({length: 2 ** free.length}, (_, index) => {
    const choices = { ...given };
    free.forEach((k, bit) => { choices[k] = (index >> bit) & 1; });
    return { index, ...evaluate(p, claim, reports, choices) };
  });
  const counts = worlds.map(w => w.support.length);
  const next = plan(worlds, free, new Map());
  // A single row per attainable support count and decision, with an explicit witness.
  const examples = worlds.filter((w, i) => worlds.findIndex(u =>
    w.support.length === u.support.length && w.verdict === u.verdict) === i);
  return { claim, reports: worlds[0].paths.length, worlds: worlds.length,
    min: Math.min(...counts), max: Math.max(...counts),
    counts: [...new Set(counts)].sort((a,b) => a-b),
    verdict: next.verdict ?? 'ask', plan: next, examples, used };
}

export function summary(p) {
  return keys(p.claims).map(key => {
    const { claim, reports, worlds, counts, verdict, plan } = analyze(p, key);
    return { claim, reports, worlds, counts, verdict, calls: plan.cost, first: plan.question ?? null };
  });
}
