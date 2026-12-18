import test from 'node:test';
import assert from 'node:assert/strict';
import {windowsCodexResolver,missingCodex} from './codex-runtime.mjs';
import {codexCatalog} from './codex-catalog.mjs';

const app='C:\\Program Files\\WindowsApps\\OpenAI.Codex_1_x64__id';
const bin='\\app\\resources\\codex.exe';
const prefix='C:\\含 空格\\npm';
const cfg={Path:';"'+prefix+'";.;;relative;\\\\REMOTE\\share'};
function machine(arch='x64'){
  const files=new Set(),probes=[];
  return {files,probes,locate:windowsCodexResolver({arch,exists:async name=>{probes.push(name);return files.has(name);}})};
}
test('missing CLI does not try a Store or registry fallback, even after a removed installation',async()=>{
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
