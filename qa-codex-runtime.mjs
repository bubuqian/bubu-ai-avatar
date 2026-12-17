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
  const pc={root:app,calls:0,files,probes};
  pc.locate=windowsCodexResolver({arch,exists:async name=>{probes.push(name);return files.has(name);},
    desktop:async()=>{pc.calls++;return pc.root;}});
  return pc;
}
test('desktop without PATH, concurrent probes, upgrade during service lifetime and installation after failure',async()=>{
  const pc=machine();
  pc.root='';assert.equal(await pc.locate({}),'');
  pc.root=app;pc.files.add(app+bin);
  assert.deepEqual(await Promise.all([pc.locate({}),pc.locate({})]),[app+bin,app+bin]);
  assert.equal(pc.calls,2);
  assert.equal(await pc.locate({}),app+bin);assert.equal(pc.calls,2);
  pc.files.clear();pc.root=app.replace('_1_','_2_');pc.files.add(pc.root+bin);
  assert.equal(await pc.locate({AVATAR_CODEX_BIN:app+bin}),pc.root+bin);
  assert.equal(pc.calls,3);
});
test('explicit executable, independent install and registered desktop, never GUI or script or current directory',async()=>{
  const pc=machine(),exe=prefix+'\\codex.exe',pin='D:\\pin\\codex.exe';
  for(const f of [exe,pin,app+bin,app+'\\app\\codex.exe'])pc.files.add(f);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:pin}),pin);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:'gone.exe'}),exe);
  assert.equal(await pc.locate({PATH:app+'\\app'}),app+bin);
  pc.files.delete(exe);
  assert.equal(await pc.locate({...cfg,AVATAR_CODEX_BIN:prefix+'\\codex.cmd'}),app+bin);
  assert(pc.probes.every(p=>/^[CD]:\\/u.test(p)&&!p.endsWith('.cmd')&&!p.endsWith('\\app\\codex.exe')));
});
test('npm shim resolves the native binary in nested and hoisted vendor layouts on both Windows architectures',async()=>{
  for(const [arch,cpu] of [['x64','x86_64'],['arm64','aarch64']]){
    for(const [pkg,dir] of [['codex','codex'],['codex-win32-'+arch,'bin'],['codex\\node_modules\\@openai\\codex-win32-'+arch,'codex']]){
      const pc=machine(arch),base=prefix+'\\node_modules\\@openai\\';
      pc.files.add(base+'codex\\package.json');
      const exe=base+pkg+'\\vendor\\'+cpu+'-pc-windows-msvc\\'+dir+'\\codex.exe';pc.files.add(exe);
      assert.equal(await pc.locate({APPDATA:'C:\\含 空格'}),exe);assert.equal(pc.calls,0);
    }
  }
});
test('missing binary, including uninstall between lookup and launch, is not reported as a login fault',async()=>{
  const missing=e=>e.uiId==='ai.cliMissing'&&!e.message.includes('secret');
  await assert.rejects(codexCatalog({resolveBin:async()=>{throw missingCodex();}}),missing);
  await assert.rejects(codexCatalog({resolveBin:async()=>'fixture',launch(){throw Object.assign(Error('secret'),{code:'ENOENT'});}}),missing);
});
