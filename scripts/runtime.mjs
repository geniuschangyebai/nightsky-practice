import { spawn, execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { cards, assemble, unpack, token } from '../lib/packet.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const dir = join(root, 'pack');
export const load = file => JSON.parse(readFileSync(file, 'utf8'));
export const save = (file, obj) => writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const exe = (pkg, bin) => join(root, 'node_modules', '@knolo', pkg, 'bin', bin + '.mjs');
const bin = { box:exe('box','knolo-box'), cli:exe('cli','knolo'), mcp:exe('mcp','knolo-mcp') };

export async function temporary(run) {
  const home = mkdtempSync(join(tmpdir(), 'bylines-'));
  try { return await run(home); }
  finally { rmSync(home, {recursive:true, force:true, maxRetries:3}); }
}
function options(home) {
  const env = {HOME:home, USERPROFILE:home, GROK_HOME:home, TEMP:home, TMP:home, TMPDIR:home};
  for (const s of ['SystemRoot','WINDIR','PATH','SystemDrive']) if (process.env[s]) env[s] = process.env[s];
  return {cwd:home, env, windowsHide:true};
}
export function run(home, name, ...args) {
  return execFileSync(process.execPath, [bin[name], ...args],
    {...options(home), encoding:'utf8', timeout:30000, stdio:'pipe', maxBuffer:4*1024*1024});
}

export function compile(home, packet) {
  const input = join(home, 'desk');
  const output = join(home, 'built');
  mkdirSync(input);
  for (const [file, content] of cards(packet)) writeFileSync(join(input, file), content, {flag:'wx'});
  const config = join(home, 'box.json');
  save(config, { grokHome:home, output, autoRebuild:false, agentId:'editor',
    scopes:{files:{roots:[input]}, skills:{roots:[]}, memory:{roots:[]}, transcripts:{roots:[]}} });
  run(home, 'box', 'build', '--config', config);
  const pins = load(join(output, 'pins.json'));
  assert.deepEqual(Object.keys(pins.scopes), ['files']);
  assert.deepEqual(pins.skipped, []);
  const {sha256, stateRoot} = pins.scopes.files;
  const pub = join(home, 'export');
  run(home, 'box', 'export', '--config', config, '--out', pub, '--license', 'Apache-2.0');
  const image = readFileSync(join(pub, 'files.v5'));
  assert.equal(digest(image), sha256);
  return { image, policy:load(join(output, 'policy.json')), pin:{sha256, stateRoot} };
}

export function configure(home, folder) {
  const pin = load(join(folder, 'pin.json'));
  const path = resolve(folder, 'files.v5');
  assert.equal(digest(readFileSync(path)), pin.sha256);
  const config = join(home, 'reader.json');
  const auditDir = join(home, 'audit');
  mkdirSync(auditDir, {recursive:true});
  save(config, {agentId:'editor', sessionId:'public-demo', maxHits:64, maxExcerptBytes:65536, auditDir,
    mounts:[{id:'desk', path, ...pin, policyPath:resolve(folder,'policy.json'), agents:['editor'], principal:'box:reader'}]});
  return config;
}

export async function withServer(home, config, fn) {
  const child = spawn(process.execPath, [bin.mcp, '--config', config], options(home));
  const lines = createInterface({input:child.stdout, crlfDelay:Infinity})[Symbol.asyncIterator]();
  let serial = 0, err = '';
  child.stderr.setEncoding('utf8').on('data', s => { err = (err+s).slice(-2000); });
  const done = new Promise(resolve => child.once('close', resolve));
  const timer = setTimeout(() => child.kill(), 30000);
  const send = msg => child.stdin.write(JSON.stringify({jsonrpc:'2.0', ...msg}) + '\n');
  async function rpc(method, params) {
    const id = ++serial;
    send({id, method, params});
    for (;;) {
      const {done, value} = await lines.next();
      if (done) throw Error('MCP closed before ' + method + ' ' + err);
      const msg = JSON.parse(value);
      if (msg.id === undefined) continue;
      assert.equal(msg.id, id);
      if (msg.error) throw Error(msg.error.message);
      return msg.result;
    }
  }
  try {
    await rpc('initialize', {protocolVersion:'2025-11-25', capabilities:{}, clientInfo:{name:'six-bylines',version:'1.0.0'}});
    send({method:'notifications/initialized'});
    return await fn(async (name, args = {}) => {
      const result = await rpc('tools/call', {name, arguments:args});
      if (result.isError) throw Error(result.content[0].text);
      return result.structuredContent ?? JSON.parse(result.content[0].text);
    });
  } finally {
    child.stdin.end();
    await done;
    clearTimeout(timer);
  }
}

export async function retrieve(call, limit) {
  const result = await call('knolo_search', {query:token, imageIds:['desk'], limit});
  const chunks = [];
  for (const hit of result.hits) {
    const {imageId, objectId, stateRoot} = hit;
    const row = await call('knolo_get', {imageId, objectId, stateRoot});
    assert.equal(row.objectId, objectId);
    assert.equal(row.stateRoot, stateRoot);
    chunks.push(row.content);
  }
  const desk = assemble(chunks);
  const sources = chunks.map((text, i) => {
    const record = unpack(text);
    const {objectId, start, end} = result.hits[i];
    assert.equal(start, 0);
    assert.equal(end, Buffer.byteLength(text));
    return {id:record.kind === 'index' ? 'index' : record.report.id, objectId, start, end};
  });
  return {result, desk, sources};
}
