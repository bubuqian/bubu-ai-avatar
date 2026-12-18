import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cp,mkdtemp,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

assert.equal(process.platform,'win32','Run setup verification on Windows');
const dir=await mkdtemp(join(tmpdir(),'avatar-bilingual-setup-'));
const source=import.meta.dirname;
const baselineFiles=(await readdir(source)).filter(name=>/^(?:(?:Setup|Start)-(?:Bubu-AI-Avatar|Avatar-Studio)\.bat|Find-Avatar-Node\.bat|.*\.(?:mjs|txt|json|md))$/u.test(name)&&
  !/^(?:avatar-studio\.local|qa-)/u.test(name));
await Promise.all(baselineFiles.map(name=>cp(join(source,name),join(dir,name))));
await cp(join(source,'dist'),join(dir,'dist'),{recursive:true});
await cp(join(source,'vendor'),join(dir,'vendor'),{recursive:true});
await cp(join(source,'setup-console'),join(dir,'setup-console'),{recursive:true});

// Never write the live data directory or probe a user's custom Python environment.
const isolated=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^AVATAR_|^(?:PATH|LOCALAPPDATA)$/iu.test(key)));
const nodeExe=/WindowsApps.+OpenAI[.]Codex/iu.test(process.execPath)?
  join(process.env.LOCALAPPDATA,'Programs','nodejs','node.exe'):process.execPath;
function run(args,overrides={},launcher='Setup-Bubu-AI-Avatar.bat'){
  const proc=spawnSync(process.env.ComSpec||'cmd.exe',['/d','/c','call',launcher,...args],{
    cwd:dir,env:{...isolated,AVATAR_NODE_EXE:nodeExe,PATH:join(process.env.SystemRoot,'System32'),LOCALAPPDATA:dir,...overrides},encoding:'utf8',timeout:50000,windowsHide:true,
  });
  assert.ifError(proc.error);
  return {code:proc.status,output:proc.stdout.trim(),error:proc.stderr.trim()};
}
const report=(pick,env,launcher)=>{
  const r=run(['-CheckOnly',...pick,'-ComfyUrl','http://127.0.0.1:1'],env,launcher);
  assert.equal(r.code,0,r.error||r.output);
  const body=JSON.parse(r.output);
  assert.equal(body.gpuTest,'not-run');
  assert(!Object.hasOwn(body,'codexExe'));
  assert(!body.readiness.rows.some(r=>r.id==='ai'));
  assert.equal(body.readiness.rows.find(row=>row.id==='tailVideo').status,'blocked');
  assert.equal(body.readiness.rows.find(row=>row.id==='node').status,'available');
  assert.equal(body.motion.registryPinsValid,true);
  return body;
};
const launch=run(['--check'],{},'Start-Bubu-AI-Avatar.bat');
assert.equal(launch.code,0,launch.error||launch.output);
assert.match(launch.output,/^v\d+\.\d+\.\d+ - /u);
assert.deepEqual(launch,run(['--check'],{},'Start-Avatar-Studio.bat'));
assert.equal(report(['-Language','en'],{},'Setup-Avatar-Studio.bat').language,'en');
const custom=join(dir,'data-override');
// Simulate an online backend, no installed nodes, and a benign Node warning
// on the probe's stderr. This fixture never opens a listener or calls a server.
const mockProbe=String.raw`
  import fs from 'node:fs';
  import {syncBuiltinESMExports} from 'node:module';
  const trace=entry=>fs.appendFileSync(process.env.SETUP_PROBE_LOG,entry+'\n');
  const stat=fs.statSync;
  fs.statSync=(path,...args)=>{
    if(String(path).endsWith('.safetensors'))trace(String(path).replaceAll('\\','/'));
    return stat(path,...args);
  };
  syncBuiltinESMExports();
  // Simulate a headless browser process that leaves a live cleanup timer.
  if(process.argv[1]?.endsWith('setup-windows.mjs'))setInterval(()=>{},60000);
  globalThis.fetch=async url=>{
    const path=new URL(url).pathname;
    trace(path);
    return Response.json(path==='/system_stats'?{system:{comfyui_version:'fixture'}}:{});
  };
  if(process.argv[1]?.endsWith('setup-comfy-check.mjs'))console.error('fixture warning');
`;
const mockEnv=name=>({
  AVATAR_MATTE_COMFY_ROOT:dir,SETUP_PROBE_LOG:join(dir,name+'.log'),
  NODE_OPTIONS:'--import=data:text/javascript,'+encodeURIComponent(mockProbe)
});
const noisy=report(['-Language','en'],mockEnv('standard'));
assert.equal(noisy.comfy.chosen?.version,'fixture');
const imagePaths=JSON.parse(await readFile(join(dir,'model-manifest.json'),'utf8')).artifacts
  .filter(item=>item.optional==='h3-image').map(item=>item.path);
assert.equal(imagePaths.length,3);
function assertStandard(...items){
  const output=JSON.stringify(items);
  assert.doesNotMatch(output,/h3[-_ ]?image|optionalImage|imageSetup|按需配置 0|Optional setup 0/iu);
  for(const path of imagePaths)assert.ok(!output.includes(path),path);
}
const standardLog=await readFile(join(dir,'standard.log'),'utf8');
assert.match(standardLog,/MiniMaxH3AudioConditioningT8/u);
assert.match(standardLog,/diffusion_models\/fasth3_omniref/u);
assertStandard(noisy,standardLog);
assert.deepEqual(Object.keys(noisy.comfy.graphs||{}).sort(),['motion','tailVideo','video']);
assert.ok(noisy.modelFiles.every(item=>!imagePaths.includes(item.path)));
assert.ok(noisy.modelFiles.some(item=>item.path.includes('fasth3_omniref')));
assert.ok(noisy.modelFiles.some(item=>item.path.includes('qwen3vl_32b_minimax_h3_nvfp4_awq')));
assert.ok(noisy.readiness.rows.every(r=>!['image','sceneAnchor','background'].includes(r.id)));
assert.equal(noisy.comfy.graphs.tailVideo.status,'incomplete');
assert.equal(noisy.comfy.graphs.motion.status,'incomplete');
assert(!JSON.stringify(noisy).includes('fixture warning'));
const optedIn=report(['-Language','zh','-IncludeH3Image'],mockEnv('extra'));
const extraLog=await readFile(join(dir,'extra.log'),'utf8');
assert.match(extraLog,/MiniMaxH3ImageConditioning/u);
for(const path of imagePaths)assert.ok(extraLog.includes(path),path);
assert.equal(optedIn.comfy.includeH3Image,true);
assert.equal(Object.keys(optedIn.comfy.graphs).length,6);
assert.deepEqual(optedIn.modelFiles.filter(item=>item.optional==='h3-image').map(item=>item.path),imagePaths);
assert.equal(optedIn.readiness.counts.optional,3);
// A generic executable that accepts -v cannot satisfy a Poppler tool check.
const renderOnly=report(['-Language','en'],{AVATAR_STUDIO_DATA:custom,AVATAR_PDFINFO:nodeExe,AVATAR_PDFTOPPM:nodeExe});
assert.equal(renderOnly.dataDirectory,custom);
assert.equal(renderOnly.reportDirectory,join(custom,'setup'));
assert.equal(renderOnly.pdf.canRender,false);
assert.deepEqual(renderOnly.pdf.missing,['pdfinfo','pdftoppm','pdftotext']);
assert.equal(renderOnly.pdf.canExtractText,false);
assert.equal(renderOnly.pdf.ready,false);
assert(!(await readdir(dir)).includes('data-override'));
for(const lang of ['zh','en']){
  assert.equal(report(['-Language',lang]).language,lang);
  assert(!((await readdir(dir)).some(name=>['local-data','avatar-studio.local.json','avatar-node.path'].includes(name))));
}
for(const lang of ['en','zh']){
  const invalid=run(['-Language',lang,'-CheckOnly','-ComfyUrl','https://example.invalid']);
  assert.deepEqual(invalid,run(['-Language',lang,'-CheckOnly','-ComfyUrl','https://example.invalid'],{},'Setup-Avatar-Studio.bat'));
  assert.notEqual(invalid.code,0);
  assert.match(invalid.error,lang==='en'?/local HTTP address/u:/本机 HTTP 地址/u);
  const r=run(['-SaveDetected','-Language',lang,'-ComfyUrl','http://127.0.0.1:1']);
  assert.equal(r.code,0,r.error);
  assert.match(r.output,lang==='en'?/Local startup configuration saved/u:/已保存本机启动配置/u);
  const cfg=JSON.parse(await readFile(join(dir,'avatar-studio.local.json'),'utf8'));
  const results=JSON.parse(await readFile(join(dir,'local-data','setup','Setup-Report.json'),'utf8'));
  const summary=await readFile(join(dir,'local-data','setup','Setup-Readiness.txt'),'utf8');
  assert.match(summary,lang==='en'?/No GPU generation was run/u:/本次未执行 GPU 生成/u);
  assert.match(summary,lang==='en'?/\[Blocked\] FastH3 first\/last frames/u:/\[需处理\] FastH3 首尾帧/u);
  assert(!r.output.replaceAll('\r','').includes(summary.trim()));
  assert.match(r.output,/Start-Bubu-AI-Avatar\.bat/u);
  assert.match(r.output,/4–15/u);
  assert.match(r.output,lang==='en'?/Before making your first video/u:/首次制作前还需/u);
  assert.match(r.output,lang==='en'?/Use Bubu AI Avatar to help me make a presenter video\./u:/用 Bubu AI Avatar 帮我做一条数字人视频。/u);
  assert.doesNotMatch(r.output,/reg\.exe|Codex CLI|Microsoft Store|python-runtime-/u);
  assert.equal(results.readiness.rows.find(row=>row.id==='voice').status,'blocked');
  const guide=await readFile(join(dir,'local-data','setup','COMFYUI-TO-CODEX.md'),'utf8');
  assertStandard(r.output,r.error,cfg,results,summary,guide);
  assert.match(guide,lang==='en'?/Scope: standard setup/u:/范围：常规安装/u);
  assert.equal(cfg.uiLanguage,lang);
  assert.equal(results.language,lang);
  assert.equal(report([]).language,lang);
  assert.match(guide,lang==='en'?/## Setup results/u:/## 本次检测摘要/u);
}
const extra=run(['-SaveDetected','-Language','en','-IncludeH3Image','-ComfyUrl','http://127.0.0.1:1']);
assert.equal(extra.code,0,extra.error);
const extraGuide=await readFile(join(dir,'local-data','setup','COMFYUI-TO-CODEX.md'),'utf8');
assert.match(extraGuide,/does not authorize downloads/u);
for(const path of imagePaths)assert.ok(extraGuide.includes('[Optional H3 Image] comfy/'+path));
assertStandard(report([])); // opt-in cannot persist across setup runs
console.log('Both setup languages, read-only checks, localized validation, saved UI defaults, and both handoff reports passed.');
