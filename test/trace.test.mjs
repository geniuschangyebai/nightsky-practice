import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, summary, validate } from '../lib/trace.mjs';
import { assemble, cards } from '../lib/packet.mjs';
import p from '../case/harbor.json' with { type:'json' };

const copy = () => structuredClone(p);
const chunks = [...cards(p).values()];

test('same six bylines, one, three or an interval, depending on claim', () => {
  const rows = summary(p);
  assert.deepEqual(rows.slice(0,3).map(r => [r.reports, r.counts, r.verdict]),
    [[6,[1],'short'],[6,[3],'meets'],[6,[1,2,3],'ask']]);
});
test('the sixth byline inherits the photo, not the bike count', () => {
  assert.deepEqual(analyze(p,'departure',{cropper:1}).examples[0].paths.at(-1),
    {path:['f','e','d','c','b'],source:'crop',group:'pier',stance:'+'});
  assert.deepEqual(analyze(p,'bicycles').examples[0].paths.at(-1).path, ['f','b','a']);
});
test('a disputed flag stays disputed despite two supporting groups', () => {
  const {verdict, min, examples} = analyze(p,'flag');
  assert.equal(verdict,'disputed');
  assert.equal(min,2);
  assert.deepEqual(examples[0].oppose,['deck']);
});
test('a loop and an uncredited assertion cannot create witnesses', () => {
  const t = analyze(p,'ticket');
  assert.deepEqual(t.examples[0].paths.map(r => r.issue),['cycle','cycle','cycle','unattributed']);
  assert.equal(t.verdict,'unresolved');
  assert.equal(t.max,0);
});
test('two reports use opposite sides of one credit decision', () => {
  const t = analyze(p,'kayak');
  assert.deepEqual(t.counts,[2]);
  assert.equal(t.worlds,2);
  assert.equal(t.plan.cost,0);
  for (const byline of [0,1])
    assert.equal(analyze(p,'kayak',{byline}).verdict,'meets');
});
test('one call can end the check, a replay forces a second call', () => {
  assert.deepEqual(analyze(p,'bell').plan, {question:'credit',cost:2,branches:[
    {question:'tape',cost:1,branches:[{verdict:'short',cost:0},{verdict:'meets',cost:0}]},
    {verdict:'meets',cost:0}]});
  assert.equal(analyze(p,'bell',{credit:1}).verdict,'meets');
  assert.equal(analyze(p,'bell',{credit:0}).plan.question,'tape');
});
test('raising the threshold changes the decision without changing the origin graph', () => {
  const q = copy();
  q.threshold=4;
  assert.equal(analyze(q,'bicycles').verdict,'short');
  assert.deepEqual(analyze(q,'bicycles').counts,[3]);
});
test('a missing report in an input claim is unresolved even with enough other groups', () => {
  const q = copy();
  q.reports[1].links.bicycles='=missing';
  assert.equal(analyze(q,'bicycles').min,3);
  assert.equal(analyze(q,'bicycles').verdict,'unresolved');
  q.reports[1].links.bicycles='=b';
  assert.equal(analyze(q,'bicycles').verdict,'unresolved');
});
test('unsupported claim receives no implicit assent', () => {
  const q = copy();
  q.claims.vessel='The vessel was painted green.';
  assert.equal(analyze(q,'vessel').verdict,'unresolved');
});
test('duplication and ordering do not change the source count', () => {
  const q = copy();
  q.reports.reverse();
  for (let i=0;i<80;i++) q.reports.push({...q.reports[0],id:'copy'+i});
  assert.deepEqual(summary(q).map(r => [r.counts,r.verdict]),summary(p).map(r => [r.counts,r.verdict]));
});
test('every partial retrieval abstains, even with a quorum in view', () => {
  for(let mask=0; mask < 127; mask++) {
    const subset = chunks.filter((_,i) => (mask >> i) & 1);
    const got = assemble(subset);
    assert.equal(got.complete,false);
    assert.equal(got.packet,undefined);
  }
  assert.deepEqual(assemble([...chunks].reverse()).packet,p);
});
test('reject repeated or conflicting evidence objects', () => {
  assert.throws(() => assemble(chunks.concat(chunks[0])));
  assert.throws(() => assemble(chunks.concat(chunks[1])));
  const edited = [...chunks];
  edited[1]=edited[1].replace('dozen bikes', 'dozen scooters');
  assert.throws(() => assemble(edited),/diverge/);
  assert.throws(() => assemble(['unattributed text\n'+chunks[0],...chunks.slice(1)]),/diverge/);
});
test('schema errors are different from an unresolved lead', () => {
  for (const edit of [
    q=>q.reports[0].links.ticket='+fiction',
    q=>q.reports[0].links.madeup='?',
    q=>q.reports[1].id='a',
    q=>q.reports[1].id='index',
    q=>q.reports[1].id='nul',
    q=>q.reports[1].text='Intro\nRecord\n{}',
    q=>q.reports[1].id='../bad',
    q=>q.questions.credit=['why','a','a'],
    q=>q.origins.mic=[null,'bad'],
    q=>q.reports[1].links.flag=['unknown','+mic','?'],
    q=>q.threshold=1.5,
    q=>q.questions=Object.fromEntries(Array.from({length:9},(_,i)=>['k'+i,['Q','a','b']]))
  ]) {
    const q=copy(); edit(q);
    assert.throws(() => validate(q));
  }
  assert.throws(() => analyze(p,'ticket',{byline:3}));
  assert.throws(() => analyze(p,'ticket',{bad:1}));
});
