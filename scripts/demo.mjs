import { parseArgs } from 'node:util';
import { analyze, summary } from '../lib/trace.mjs';
import { configure, dir, load, retrieve, temporary, withServer } from './runtime.mjs';

const { values } = parseArgs({ options:{
  claim:{type:'string'}, answer:{type:'string',multiple:true}, input:{type:'string'},
  limit:{type:'string',default:'32'}, json:{type:'boolean'}
}});
const known = Object.create(null);
for (const a of values.answer ?? []) {
  const m = /^([a-z][a-z0-9_]*)=([01])$/.exec(a);
  if (!m || Object.hasOwn(known,m[1])) throw Error('Expected unique key=0 or key=1');
  known[m[1]] = Number(m[2]);
}
function show(p) {
  if (!values.claim && Object.keys(known).length) throw Error('Choose a --claim for these answers');
  const report = values.claim ? analyze(p, values.claim, known) : summary(p);
  if (values.json) return console.log(JSON.stringify(report,null,2));
  if (!values.claim) return console.table(report);
  console.log(p.claims[values.claim], report.verdict.toUpperCase());
  console.log('Supporting groups:', report.counts.join(' or '));
  if (report.plan.question) {
    const key = report.plan.question;
    const [question, left, right] = p.questions[key];
    console.log(question, '\n', key+'=0',left,'\n',key+'=1',right);
  }
  for (const w of report.examples) {
    console.log('\n' + JSON.stringify(w.choices), w.verdict);
    for (const t of w.paths) {
      console.log(' ',t.path.join(' → '),'→', t.issue ?? (t.stance + t.source + ' [' + t.group + ']'));
    }
  }
}
if (values.input) {
  if (!values.json) console.log('Unpinned local input. No Knolo receipt is claimed.');
  show(load(values.input));
} else {
  const limit = Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 64) throw Error('Limit must be 1–64');
  await temporary(async home => {
    const cfg = configure(home, dir);
    await withServer(home, cfg, async call => {
      const {desk} = await retrieve(call,limit);
      if (!desk.complete) {
        console.log(values.json ? JSON.stringify(desk) : 'ABSTAIN — ' + desk.reason);
        return;
      }
      show(desk.packet);
    });
  });
}
