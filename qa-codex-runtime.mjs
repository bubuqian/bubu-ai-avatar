import test from 'node:test';
import assert from 'node:assert/strict';
import {windowsCodexResolver,missingCodex} from './codex-runtime.mjs';
import {codexCatalog} from './codex-catalog.mjs';

const app='C:\\Program Files\\WindowsApps\\OpenAI.Codex_1_x64__id';
const bin='\\app\\resources\\codex.exe';
const prefix='C:\\含 空格\\npm';
const cfg={Path:';"'+prefix+'";.;;relative;\\\\REMOTE\\share'};
function machine(arch='x64',lookupDesktop){
  const files=new Set(),probes=[];
  return {files,probes,locate:windowsCodexResolver({arch,lookupDesktop,exists:async name=>{probes.push(name);return files.has(name);}})};
}
test('resolver without an installed desktop lookup only checks configured CLI, PATH and npm',async()=>{
  const pc=machine();
  const pin=app+bin;
  pc.files.add(pin);
  assert.equal(await pc.locate({}),'');
  assert.deepEqual(pc.probes,[]);
  assert.equal(await pc.locate({AVATAR_CODEX_BIN:pin}),pin);
  pc.files.clear();
  assert.equal(await pc.locate({AVATAR_CODEX_BIN:pin}),'');
  pc.files.add(pin);
  assert.equal(await pc.locate({PATH:app+'\\app'}),pin);
});
const installed='C:\\Program Files\\WindowsApps\\OpenAI.Codex_1.2.3.4_x64__2p2nqsd0c76g0';
test('desktop lookup is lazy and last: configured CLI, PATH and npm take priority',async()=>{
  let calls=0;
  const pc=machine('x64',async()=>{calls++;return installed;});
  const cli=prefix+'\\codex.exe',npm=prefix+'\\node_modules\\@openai\\codex';
  const native=npm+'\\vendor\\x86_64-pc-windows-msvc\\bin\\codex.exe';
  for(const name of [cli,npm+'\\package.json',native,installed+bin])pc.files.add(name);
  assert.equal(await pc.locate({AVATAR_CODEX_BIN:cli}),cli);
  assert.equal(await pc.locate(cfg),cli);
  pc.files.delete(cli);
  assert.equal(await pc.locate(cfg),native);
  assert.equal(calls,0);
  pc.files.delete(native);
  assert.equal(await pc.locate(cfg),installed+bin);
  pc.files.add(cli);
  assert.equal(await pc.locate(cfg),cli);
  assert.equal(calls,1);
});
test('a GUI-started server with no CLI on PATH picks only the bundled CLI and rediscovers it after update',async()=>{
  let calls=0,root=installed;
  const pc=machine('x64',async()=>{calls++;return root;});
  pc.files.add(root+bin);
  const both=await Promise.all([pc.locate({}),pc.locate({})]);
  assert.deepEqual(both,[root+bin,root+bin]);
  assert.equal(await pc.locate({}),root+bin);
  assert.equal(calls,1);
  pc.files.clear();
  root='D:\\WindowsApps\\OpenAI.Codex_2.3.4.5_arm64__2p2nqsd0c76g0';
  pc.files.add(root+bin);
  assert.equal(await pc.locate({}),root+bin);
  assert.equal(calls,2);
  pc.files.clear();
  pc.files.add(root+'\\app\\Codex.exe');
  assert.equal(await pc.locate({}),'');
  assert(pc.probes.every(p=>p.endsWith(bin)));
});
test('desktop lookup ignores unavailable Appx, unrelated publishers, malformed roots and script paths',async()=>{
  for(const root of ['',null,installed.replace('2p2nqsd0c76g0','other'),installed.replace('C:\\','\\\\server\\'),
    installed.replace('Program Files','Downloads'),installed+'\\..',installed+'\n'+installed,installed+'\\fake.cmd']){
    const pc=machine('x64',async()=>root);
    assert.equal(await pc.locate({}),'');
    assert.deepEqual(pc.probes,[]);
  }
  const pc=machine('x64',async()=>{throw Error('unavailable');});
  assert.equal(await pc.locate({}),'');
});
test('prefer pinned CLI over PATH, never launch GUI, script or current directory',async()=>{
  const pc=machine(),exe=prefix+'\\codex.exe',pin='D:\\pin\\codex.exe';
  for(const f of [exe,pin,app+bin,app+'\\app\\codex.exe'])pc.files.add(f);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:pin}),pin);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:'gone.exe'}),exe);
  pc.files.delete(exe);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:prefix+'\\codex.cmd'}),'');
  assert(pc.probes.every(p=>/^[CD]:\\/u.test(p)&&!p.endsWith('.cmd')&&!p.endsWith('\\app\\codex.exe')));
});
test('npm shim resolves the native binary in nested and hoisted vendor layouts on both Windows architectures',async()=>{
  for(const [arch,cpu] of [['x64','x86_64'],['arm64','aarch64']]){
    for(const [pkg,dir] of [['codex','codex'],['codex-win32-'+arch,'bin'],['codex\\node_modules\\@openai\\codex-win32-'+arch,'codex']]){
      const pc=machine(arch),base=prefix+'\\node_modules\\@openai\\';
      pc.files.add(base+'codex\\package.json');
      const exe=base+pkg+'\\vendor\\'+cpu+'-pc-windows-msvc\\'+dir+'\\codex.exe';pc.files.add(exe);
      assert.equal(await pc.locate({APPDATA:'C:\\含 空格'}),exe);
    }
  }
});
test('missing binary, including uninstall between lookup and launch, is not reported as a login fault',async()=>{
  const missing=e=>e.uiId==='ai.cliMissing'&&!e.message.includes('secret');
  await assert.rejects(codexCatalog({resolveBin:async()=>{throw missingCodex();}}),missing);
  await assert.rejects(codexCatalog({resolveBin:async()=>'fixture',launch(){throw Object.assign(Error('secret'),{code:'ENOENT'});}}),missing);
});
