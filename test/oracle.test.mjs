// Independent cross-check. Propagate known labels downstream in simultaneous
// rounds, instead of walking upstream paths. Cycles never acquire a label.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/trace.mjs';

const ids = ['a','b','c'];
const draft = {
  format:'bylines/1', title:'A small desk', scope:'Synthetic.', threshold:2,
  policy:'Two groups, no gaps or objections.', claims:{count:'The total is ten.'},
  origins:{x:['image','Photo'],y:['image','Same photo'],z:['notes','Notebook']},
  questions:Object.fromEntries(ids.map(k => [k,['Which ' + k + '?','A','B']]))
};
function desk(edges) {
  return {...draft, reports:edges.map((edge,i) => ({
    id:ids[i], name:ids[i], text:'Item ' + i, links:{count:edge}
  }))};
}
function propagate(edges) {
  let marks = edges.map(e => /^[+-]/.test(e) ? e[0] + draft.origins[e.slice(1)][0] : null);
  for (let n=0;n<ids.length;n++) {
    marks = marks.map((m,i) => m || marks[ids.indexOf(edges[i].slice(1))] || null);
  }
  const groups = new Set(marks.filter(s => s?.startsWith('+'))).size;
  const verdict = marks.some(s => s?.startsWith('-')) ? 'disputed' : marks.includes(null)
    ? 'unresolved' : groups < 2 ? 'short' : 'meets';
  return [groups, verdict];
}
const edges = ['+x','+y','+z','-x','?','=a','=b','=c','=missing'];
test('all 729 three-outlet graphs agree with forward propagation', () => {
  for (const a of edges) for (const b of edges) for (const c of edges) {
    const graph = [a,b,c];
    const t = analyze(desk(graph),'count');
    assert.deepEqual([t.min,t.verdict], propagate(graph), graph.join(' '));
  }
});

// A cost-k tree exists iff some first answer splits it into two trees
// affordable with budget k-1. Check bounded feasibility separately.
function feasible(rows, depth) {
  if (new Set(rows.map(r => r.result)).size === 1) return true;
  if (!depth) return false;
  return ids.some(id => [0,1].every(bit => {
    const subset = rows.filter(r => r[id] === bit);
    return subset.length && feasible(subset,depth-1);
  }));
}
function follow(plan, row) {
  return plan.question ? follow(plan.branches[row[plan.question]], row) : plan.verdict;
}
test('243 conditional desks, all replies, attainable counts and minimal call budgets', () => {
  const variants = [
    ['+x','+z'], ['=a','+y'], ['=c','-x'], ['?','+x'], ['=b','+z'],
    ['+x','=b'], ['+y','+z'], ['+z','+x'], ['=c','+x']
  ];
  for (const left of variants) for (const mid of variants) for (const last of variants.slice(0,3)) {
    const choices = [left,mid,last];
    const data = desk(choices.map((pair,i) => [ids[i],...pair]));
    const got = analyze(data,'count');
    const rows = [];
    for (const a of [0,1]) for (const b of [0,1]) for (const c of [0,1]) {
      const selected = [left[a],mid[b],last[c]];
      const [count,result] = propagate(selected);
      const row = {a,b,c,count,result};
      assert.equal(follow(got.plan,row),result);
      rows.push(row);
    }
    assert.deepEqual(got.counts,[...new Set(rows.map(r => r.count))].sort());
    assert.equal(got.plan.cost,[0,1,2,3].find(budget => feasible(rows,budget)));
  }
});
test('question order is chosen for worst-case workload, even with a late-sorting key', () => {
  // c decides which baseline group we have. a can supply image or b
  // can supply notes. Each contributes its alternative via a copy of c.
  const data = desk([['a','=c','+x'],['b','=c','+z'],['c','+x','+z']]);
  const { plan } = analyze(data,'count');
  assert.equal(plan.cost,2);
  assert.equal(plan.question,'c');
  assert.deepEqual(plan.branches.map(x => x.question),['b','a']);
});
