// Produce a portable file that runs without file:// fetches or external assets.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { load, root } from './runtime.mjs';
import { summary } from '../lib/trace.mjs';
import { pathToFileURL } from 'node:url';

const read = path => readFileSync(join(root,path),'utf8').replaceAll('\r\n','\n');
export function render() {
  const sample = load(join(root,'case/harbor.json'));
  const proof = {};
  assert.deepEqual(summary(sample),load(join(root,'pack/findings.json')));
  for (const label of ['full','partial']) {
    const bundle = load(join(root,'pack',label+'.receipt.json'));
    const records = load(join(root,'pack/sources.json'))[label];
    assert.deepEqual(records.map(({id,...hit}) => hit),bundle.receipt.returned);
    const verify = load(join(root,'pack',label+'.verify.txt'));
    const cite = load(join(root,'pack',label+'.cite.txt'));
    assert.equal(verify.receiptId,bundle.receipt.receiptId);
    assert.equal(cite.pack.byteSha256,bundle.pack.byteSha256);
    proof[label] = {records,verify,cite};
  }
  const data = JSON.stringify({sample,proof}).replaceAll('<','\\u003c');
  const engine = read('lib/trace.mjs').replace(/^export /gm,'');
  return read('view/paper.html')
    .replace('/*INSERT_CSS*/',()=>read('view/paper.css'))
    .replace('// INSERT_DATA',()=> 'const {sample,proof}=' + data + ';')
    .replace('// INSERT_ENGINE',()=>engine)
    .replace('// INSERT_DESK',()=>read('view/desk.js'));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = join(root,'index.html');
  if (process.argv.includes('--check')) {
    if (read('index.html') !== render()) throw Error('Viewer stale. Run npm run viewer.');
    console.log('Offline viewer agrees with the source, findings and both receipt exports.');
  } else {
    writeFileSync(target,render());
  }
}
