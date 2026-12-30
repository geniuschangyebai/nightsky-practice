import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { load, save, run, root, temporary, compile, configure, withServer, retrieve, dir } from './runtime.mjs';
import { summary } from '../lib/trace.mjs';

await temporary(async home => {
  const source = load(join(root,'case/harbor.json'));
  const {image, policy, pin} = compile(home, source);
  const dest = join(home, 'release');
  mkdirSync(dest);
  writeFileSync(join(dest,'files.v5'), image);
  save(join(dest,'pin.json'), pin);
  save(join(dest,'policy.json'), policy);
  const config = configure(home, dest);
  const files = ['files.v5','policy.json','pin.json','findings.json','sources.json'];
  const mapping = {};
  await withServer(home, config, async call => {
    const verified = await call('knolo_verify', {imageId:'desk'});
    assert.equal(verified.results[0].valid, true);
    for (const [name, limit] of [['partial',3],['full',32]]) {
      const { result, desk, sources } = await retrieve(call, limit);
      mapping[name] = sources;
      console.log(name, result.hits.length, desk.complete ? 'roster complete' : desk.reason);
      assert.equal(desk.complete, name === 'full');
      if (desk.complete) {
        assert.deepEqual(desk.packet, source);
        save(join(dest,'findings.json'), summary(desk.packet));
      }
      const receipt = result.hits[0].receiptId;
      const bundle = join(dest,name+'.receipt.json');
      run(home,'cli','receipt','export',receipt,'--config',config,'--redact','--out',bundle);
      files.push(name+'.receipt.json');
      for (const mode of ['verify','cite']) {
        const text = run(home,'cli','receipt',mode,bundle,'--pack',join(dest,'files.v5'));
        const file = name+'.'+mode+'.txt';
        writeFileSync(join(dest,file),text.replaceAll('\r\n','\n'));
        files.push(file);
      }
    }
  });
  save(join(dest,'sources.json'),mapping);
  mkdirSync(dir, {recursive:true});
  for (const file of files) copyFileSync(join(dest,file), join(dir,file));
  console.log(pin);
});
