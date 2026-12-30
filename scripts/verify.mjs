import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { summary } from '../lib/trace.mjs';
import { token } from '../lib/packet.mjs';
import { compile, configure, digest, dir, load, retrieve, root, run, temporary, withServer } from './runtime.mjs';

const pin = load(join(dir, 'pin.json'));
const source = load(join(root, 'case/harbor.json'));
const image = join(dir, 'files.v5');
const policy = load(join(dir, 'policy.json'));
const findings = load(join(dir, 'findings.json'));
assert.equal(digest(readFileSync(image)), pin.sha256);
await temporary(async home => {
  const cfg = configure(home, dir);
  await withServer(home, cfg, async call => {
    const state = (await call('knolo_verify', {imageId:'desk'})).results[0];
    assert.ok(state.valid && state.stateRoot === pin.stateRoot);
    for (const [name, limit] of [['partial', 3], ['full', 32]]) {
      const file = join(dir, name + '.receipt.json');
      const bundle = load(file);
      assert.equal(bundle.pack.byteSha256, pin.sha256);
      assert.equal(bundle.pack.stateRoot, pin.stateRoot);
      assert.equal(bundle.receipt.query, token);
      assert.equal(bundle.receipt.queryResult.plan.limit, limit);
      assert.deepEqual(bundle.policy, policy);
      assert.equal(bundle.redacted.caller, true);
      assert.ok(!('caller' in bundle.receipt));
      const check = mode => {
        const live = JSON.parse(run(home, 'cli', 'receipt', mode, file, '--pack', image));
        assert.deepEqual(live, load(join(dir,name+'.'+mode+'.txt')));
        return live;
      };
      const verified = check('verify'), citation = check('cite');
      assert.ok(verified.ok && verified.decision === 'allow');
      assert.equal(citation.bundleSha256, 'sha256-' + digest(readFileSync(file)));

      // Bind the displayed decision to what the host can actually read today.
      const { result, desk, sources } = await retrieve(call, limit);
      assert.deepEqual(sources, load(join(dir,'sources.json'))[name]);
      const returned = result.hits.map(({objectId,start,end}) => ({objectId,start,end}));
      assert.deepEqual(returned, bundle.receipt.returned);
      assert.equal(result.hits.length, name === 'full' ? 7 : 3);
      assert.ok(result.hits.every(h => h.stateRoot === pin.stateRoot &&
        h.resultRoot === bundle.receipt.queryResult.resultRoot));
      if (name === 'partial') {
        assert.ok(!desk.complete && !desk.packet);
        console.log('3 hits: verified, abstain (' + desk.reason + ')');
      } else {
        assert.ok(desk.complete);
        assert.deepEqual(desk.packet, source);
        assert.deepEqual(summary(desk.packet), findings);
        console.log('7 hits: verified, full roster, all six decisions reproduced');
      }
    }
  });
  if (process.argv.includes('--rebuild')) {
    const rebuilt = compile(home, source);
    assert.deepEqual(rebuilt.pin, pin);
    assert.deepEqual(rebuilt.image, readFileSync(image));
    assert.deepEqual(rebuilt.policy, policy);
    console.log('Rebuild: byte-identical V5 image and matching policy');
    await temporary(async other => {
      const edited = structuredClone(source);
      edited.reports[5].links.departure = '+rower';
      edited.reports[5].text = 'A rower confirmed 06:40. Bikes from Buoy, bells from Dock. Pooled kayak credit and unclear ticket credit.';
      const next = compile(other, edited);
      assert.notEqual(next.pin.sha256, pin.sha256);
      assert.notEqual(next.pin.stateRoot, pin.stateRoot);
      const altered = join(other,'files.v5');
      writeFileSync(altered, next.image);
      assert.throws(
        () => run(other,'cli','receipt','verify',join(dir,'full.receipt.json'),'--pack',altered),
        err => {
          const explanation = (err.stdout || '') + (err.stderr || '');
          if (!/(mismatch|does not match|different|wrong|expected)/i.test(explanation)) {
            throw Error('Expected a pack mismatch, got ' + explanation.slice(0,400));
          }
          return err.status > 0;
        }
      );
      assert.equal(summary(edited)[0].verdict,'meets');
      console.log('Source change: the rower would clear departure. The old receipt rejected the new pack.');
    }); 
  }
});
