import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { render } from '../scripts/render.mjs';
import { root, dir, digest, load } from '../scripts/runtime.mjs';
import { analyze, summary } from '../lib/trace.mjs';
import p from '../case/roundup.json' with {type:'json'};

test('second desk keeps an order separate from a payout', () => {
  assert.deepEqual(summary(p).map(x=>[x.claim,x.verdict]),[['order','meets'],['paid','ask']]);
  assert.equal(analyze(p,'paid',{check:0}).verdict,'short');
  assert.equal(analyze(p,'paid',{check:1}).verdict,'meets');
});
test('portable viewer is regenerated from these exact data and analysis sources', () => {
  const page = readFileSync(join(root,'index.html'),'utf8').replaceAll('\r\n','\n');
  assert.ok(page===render(), 'Run npm run viewer to rebuild index.html');
  const [script] = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.doesNotThrow(() => new Script(script[1]));
  assert.doesNotMatch(page,/<(?:script|img)\s+[^>]*src\s*=|<link\s+[^>]*href\s*=/i);
});
test('bundle IDs identify exactly which reports reached the reader', () => {
  const src = load(join(dir,'sources.json'));
  const pin = load(join(dir,'pin.json'));
  assert.equal(digest(readFileSync(join(dir,'files.v5'))),pin.sha256);
  assert.deepEqual(src.full.map(x=>x.id).sort(), ['a','b','c','d','e','f','index']);
  assert.deepEqual(src.partial,src.full.slice(0,3));
  assert.ok(!src.partial.some(x=>x.id==='index'));
  for (const label of ['partial','full']) {
    const bundle = readFileSync(join(dir,label+'.receipt.json'));
    const citation = load(join(dir,label+'.cite.txt'));
    assert.equal(citation.bundleSha256,'sha256-'+digest(bundle));
    assert.equal(citation.pack.stateRoot,pin.stateRoot);
    assert.equal(citation.pack.byteSha256,pin.sha256);
  }
});
