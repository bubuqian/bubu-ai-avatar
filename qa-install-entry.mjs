// Exercise the real installer/connector, but never run setup, clients, servers or downloads.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,cp,mkdir,mkdtemp,readFile,readdir,rm,stat,symlink,utimes,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join} from 'node:path';
import test from 'node:test';
import {detectPoppler} from './setup-pdf.mjs';

test('PDF detection reuses verified tools and ignores an unusable configured binary',()=>{
  const fixtures={'ok/pdfinfo.exe':'pdfinfo version 24.1','ok/pdftoppm.exe':'pdftoppm version 24.1',
    'bad/pdftotext.exe':'v24.1','bad/pdfinfo.exe':'pdftotext version 24.1'};
  const probe=()=>detectPoppler({AVATAR_PDFINFO:'bad/pdfinfo.exe'},{
    exists:path=>path in fixtures,absolute:path=>path,
    queryPath:exe=>['bad/'+exe,'ok/'+exe],packagePaths:(_,exe)=>['winget/'+exe],
    info:(path,flags)=>{assert.deepEqual(flags,['-v']);return fixtures[path];}
  });
  const partial=probe();
  assert.equal(partial.canRender,true);assert.equal(partial.canExtractText,false);
  assert.equal(partial.ready,false);assert.deepEqual(partial.missing,['pdftotext']);
  assert.equal(partial.paths.AVATAR_PDFINFO,'ok/pdfinfo.exe');
  fixtures['winget/pdftotext.exe']='pdftotext version 26.0';
  assert.equal(probe().ready,true);
});

const nodeExe=process.platform==='win32'&&/WindowsApps.+OpenAI[.]Codex/iu.test(process.execPath)?
  join(process.env.LOCALAPPDATA,'Programs','nodejs','node.exe'):process.execPath;
const trace=String.raw`
  import {appendFileSync} from 'node:fs';
  const log=new URL('../calls.log',import.meta.url);
  const record=value=>appendFileSync(log,value+'\n');
`;
const agent=(portConflict,missingRunning,broken)=>trace+`
  import {readFileSync} from 'node:fs';
  import {createInterface} from 'node:readline';
  const action=process.argv[2];
  record(action);
  if(action===${JSON.stringify(broken)})process.exit(3);
  if(action==='help'){
    const commands=['guide','capabilities','doctor','start','create','render'].map(n=>({name:'avatar_'+n}));
    console.log(JSON.stringify({commands}));
  }else if(action==='doctor'&&${portConflict}){
    console.log(JSON.stringify({ok:false,error:'Another workspace is using this port.',errorId:'other-workspace'}));
    process.exitCode=1;
  }else if(action==='start'||action==='doctor'){
    const running=process.env.TEST_LIVE==='1'||readFileSync(log,'utf8').split('\\n').includes('start');
    const phase=action==='start'?'start':running?'after':'before';
    console.log(JSON.stringify(phase===${JSON.stringify(missingRunning)}?{ok:true}:{running,clientVersion:'test',serverVersion:running?'previous':null}));
  }else if(action==='mcp'){
    for await(const line of createInterface({input:process.stdin})){
      const m=JSON.parse(line);
      if(m.method==='notifications/initialized')continue;
      if(!['initialize','tools/list'].includes(m.method))process.exit(3);
      const result=m.method==='initialize'?{protocolVersion:m.params.protocolVersion,capabilities:{tools:{}}}:{tools:[{name:'avatar_guide'}]};
      console.log(JSON.stringify({jsonrpc:'2.0',id:m.id,result}));
    }
  }else process.exit(2);
`;
const setup=reachable=>trace+`
  import {writeFile} from 'node:fs/promises';
  const mode=process.argv.find(arg=>['-CheckOnly','-SaveDetected'].includes(arg));
  if(process.argv.some(arg=>/^-IncludeH3Image$/iu.test(arg)))process.exit(3);
  record(mode);
  if(mode==='-CheckOnly'){
    const comfy={chosen:null,requested:'',reachable:${JSON.stringify(reachable)}};
    console.log(JSON.stringify({version:1,comfy,readiness:{rows:[]},gpuTest:'not-run',pdf:{ready:false,missing:['pdftotext']}}));
  }else if(mode==='-SaveDetected'){
    await writeFile(new URL('avatar-studio.local.json',import.meta.url),JSON.stringify({version:1,variables:{}}));
    console.log('Local configuration saved.');
  }else process.exit(2);
`;

async function fixture(t,{reachable=[],portConflict=false,missingRunning=null,env={},broken=null}={}){
  const parent=tmpdir(),root=await mkdtemp(join(parent,'avatar-install-'));
  t.after(async()=>{
    assert.equal(dirname(root),parent);assert.match(basename(root),/^avatar-install-\w+$/u);
    await rm(root,{recursive:true,maxRetries:3});
  });
  const dir=join(root,"布布 AI 数字人 $& it's"),profile=join(root,'visitor'),log=join(root,'calls.log');
  const source=join(dir,'skills','avatar-studio'),local=join(root,'local app data');
  const pointer=join(local,'Bubu-AI-Avatar','app.json');
  const sandbox={...env,USERPROFILE:profile,LOCALAPPDATA:local};
  await mkdir(profile);await mkdir(local);
  for(const subdir of ['agents','references','scripts'])await mkdir(join(source,subdir),{recursive:true});
  for(const name of ['install.mjs','connect-agent.mjs','app-location.mjs','skills/avatar-studio/SKILL.md',
    'skills/avatar-studio/references/production.md','skills/avatar-studio/scripts/locate.mjs']){
    await copyFile(join(import.meta.dirname,name),join(dir,name));
  }
  for(const name of ['studio.cmd','INSTALL.md'])await writeFile(join(dir,name),'fixture');
  await writeFile(join(source,'agents','openai.yaml'),'interface: {}\n');
  await writeFile(join(dir,'agent.mjs'),agent(portConflict,missingRunning,broken));
  await writeFile(join(dir,'setup-windows.mjs'),setup(reachable));
  const initial=await readdir(dir,{recursive:true});
  const unchanged=async()=>{
    assert.deepEqual(await readdir(profile),[]);
    assert.deepEqual(await readdir(local),[]);
    assert.deepEqual(await readdir(dir,{recursive:true}),initial);
  };
  // Copy only the Skill into a simulated client. Never run from the application folder.
  const importSkill=async()=>{
    const skill=join(root,'another agent','avatar-studio');
    await cp(source,skill,{recursive:true});
    return (status,...args)=>{
      const result=spawnSync(nodeExe,[join(skill,'scripts','locate.mjs'),...args],{
        cwd:profile,env:sandbox,encoding:'utf8',windowsHide:true,timeout:8000});
      assert.ifError(result.error);
      assert.equal(result.status,status,result.stderr+result.stdout);
      const json=JSON.parse(result.stdout);
      assert.equal(json.ok,status===0);
      return json;
    };
  };
  const run=async(status,...args)=>{
    await writeFile(log,'');
    const result=spawnSync(nodeExe,['install.mjs',...args],{cwd:dir,env:sandbox,
      encoding:'utf8',windowsHide:true,timeout:20000});
    assert.ifError(result.error);
    assert.equal(result.status,status,result.stderr+result.stdout);
    assert.doesNotMatch(result.stdout,/h3[-_ ]?image|optionalImage|imageSetup/iu);
    const json=JSON.parse(result.stdout);
    assert.equal(json.ok,status===0);
    if(status)assert.ok(json.error);
    const calls=(await readFile(log,'utf8')).trim().split('\n').filter(Boolean);
    return {json,calls};
  };
  return {dir,profile,local,pointer,importSkill,run,unchanged,config:join(dir,'avatar-studio.local.json')};
}

for(const language of ['zh','en']){
  test(language+' check returns the offline CLI commands without MCP, saving or starting',async t=>{
    const {run,unchanged}=await fixture(t);
    const {json,calls}=await run(0,'--check','--language',language);
    assert.equal(json.language,language);assert.equal(json.cli.ok,true);
    assert(json.cli.commands.includes('guide'));assert(!json.mcp);
    assert.deepEqual(json.agent,{target:'cli',reason:'unknown'});
    assert.equal(json.mode,'check');assert.equal(json.gpuTest,'not-run');
    assert.ok(!json.firstVideo);
    assert.equal(/\p{Script=Han}/u.test(json.note),language==='zh');
    assert.deepEqual(json.comfy,{selected:null,reachable:[],ambiguous:false});
    assert.deepEqual(calls,['help','doctor','-CheckOnly']);
    assert.deepEqual(json.actions,['save-config','start']);
    const [pdf]=json.recommendations;
    assert.equal(pdf.component,'pdf');assert.equal(pdf.requiresConsent,true);assert.equal(pdf.blocking,false);
    assert.deepEqual(pdf.missing,['pdftotext']);assert.equal(/\p{Script=Han}/u.test(pdf.message),language==='zh');
    assert(!json.actions.includes('pdf'));
    await unchanged();
  });
  test(language+' successful connection includes a simple manual and agent handoff',async t=>{
    const {run}=await fixture(t);
    const {json}=await run(0,'portable','--yes','--language',language);
    const {manual,materials,prompt}=json.firstVideo;
    assert.match(json.next,language==='zh'?/当前对话/u:/this chat/u);
    assert.doesNotMatch(json.next,/新开|新对话|new chat|fresh chat/iu);
    assert.match(manual,/Start-Bubu-AI-Avatar\.bat/u);
    assert.match(manual,language==='zh'?/项目库.*新建项目/u:/Projects.*New project/u);
    assert.match(materials,/4–15/u);
    assert.match(materials,language==='zh'?/正面半身照.*自拍视频或录音/u:/front-facing.*selfie video or audio clip/u);
    assert.equal(prompt,language==='zh'?'用 Bubu AI Avatar 帮我做一条数字人视频。':'Use Bubu AI Avatar to help me make a presenter video.');
    assert.doesNotMatch([manual,materials,prompt,json.note,json.next].join('\n'),/MCP|CLI|PowerShell|doctor|reg\.exe|Codex/u);
    assert.equal(json.gpuTest,'not-run');
    assert.equal(json.clientLoad,'not-tested');
  });
  test(language+' installation without --yes cannot write or start',async t=>{
    const {run,unchanged}=await fixture(t);
    for(const target of ['codex','auto','portable']){
      const {json,calls}=await run(2,target,'--language',language);
      assert.equal(json.language,language);assert.deepEqual(calls,[]);
    }
    await unchanged();
  });
}

function assertInstalled(calls,probe='help'){
  assert.deepEqual(calls.filter(c=>c==='mcp'||c==='help'),[probe]);
  assert.deepEqual(calls.filter(c=>c.startsWith('-')),['-CheckOnly','-SaveDetected']);
  assert(calls.includes('doctor')&&calls.indexOf('doctor')<calls.indexOf('-SaveDetected'));
  assert(calls.indexOf('start')>calls.indexOf('-SaveDetected'));
  assert(calls.lastIndexOf('doctor')>calls.indexOf('start'));
}

for(const [target,env] of [['codex',{CODEX_THREAD_ID:'thread-test'}],['claude',{CLAUDECODE:'1'}]]){
  test('auto installs only for the active '+target+' session even with broken MCP',async t=>{
    const {profile,run,unchanged}=await fixture(t,{env,broken:'mcp'});
    const dest=join(profile,'.'+target,'skills','avatar-studio');
    const check=await run(0,'--check');
    assert.deepEqual(check.json.agent,{target,reason:'session',skillPath:dest,skillStatus:'missing'});
    assert(!JSON.stringify(check.json).includes('thread-test'));
    await unchanged();
    const {json,calls}=await run(0,'auto','--yes');
    assertInstalled(calls);assert.equal(json.target,target);
    assert.equal(json.skill,'installed');assert(!json.mcp);
    assert.deepEqual(await readdir(profile),['.'+target]);
    assert.match(await readFile(join(dest,'SKILL.md'),'utf8'),/agent\.mjs/u);
  });
}
for(const [reason,env] of [
  ['unknown',{CODEX_HOME:'unused',CLAUDE_CONFIG_DIR:'unused',CLAUDECODE:'0'}],
  ['ambiguous',{CODEX_SESSION_ID:'nested',CLAUDECODE:'1'}],
  ['invalid-profile',{CODEX_THREAD_ID:'session',CODEX_HOME:'relative'}]
]){
  test('auto uses the CLI without writing a Skill: '+reason,async t=>{
    const {profile,run}=await fixture(t,{env,broken:'mcp'});
    const {json,calls}=await run(0,'auto','--yes');
    assertInstalled(calls);assert.deepEqual(json.agent,{target:'cli',reason});
    assert.equal(json.target,'cli');assert(!json.skill);assert(!json.mcp);
    assert.deepEqual(await readdir(profile),[]);
  });
}
test('explicit CLI overrides session detection; explicit broken MCP fails before writes',async t=>{
  const {profile,run,unchanged}=await fixture(t,{env:{CODEX_THREAD_ID:'test'},broken:'mcp'});
  const bad=await run(1,'mcp','--yes');
  assert.equal(bad.json.mcp.ok,false);
  assert.deepEqual(bad.calls,['mcp']);
  await unchanged();
  const {json,calls}=await run(0,'cli','--yes');
  assertInstalled(calls);assert.equal(json.target,'cli');
  assert.deepEqual(await readdir(profile),[]);
});
test('a broken CLI blocks setup before any configuration or client write',async t=>{
  const {run,unchanged}=await fixture(t,{broken:'help'});
  const {json,calls}=await run(1,'auto','--yes');
  assert.deepEqual(calls,['help']);assert.equal(json.cli.ok,false);
  await unchanged();
});

test('Codex installs for this user once, and protects local edits',async t=>{
  const {dir,profile,config,run}=await fixture(t);
  const args=['codex','--yes','--language','en'];
  const {json,calls}=await run(0,...args);
  assert.equal(json.language,'en');assertInstalled(calls);
  assert.equal(json.start.running,true);assert.equal(json.connection.running,true);
  assert.equal(json.config,'created');assert.equal(json.skill,'installed');
  assert.deepEqual(JSON.parse(await readFile(config,'utf8')),{version:1,variables:{}});
  const dest=join(profile,'.codex','skills','avatar-studio');
  const skill=join(dest,'SKILL.md'),metadata=join(dest,'agents','openai.yaml');
  const body=await readFile(skill,'utf8');
  assert(body.includes(join(dir,'agent.mjs').replaceAll("'","''")));
  assert(!body.includes('@@STUDIO_CLI@@'));
  assert.equal(await readFile(metadata,'utf8'),'interface: {}\n');
  const past=new Date('2001-01-01T00:00:00Z');
  for(const file of [config,skill,metadata])await utimes(file,past,past);
  const again=await run(0,...args);
  assert.equal(again.json.config,'existing');assert.equal(again.json.skill,'unchanged');
  assert(!again.calls.includes('-SaveDetected'));
  for(const file of [config,skill,metadata])assert.equal((await stat(file)).mtimeMs,past.getTime());
  await writeFile(skill,'local edits');
  const conflict=await run(1,...args);
  assert.equal(conflict.json.language,'en');
  assert.match(conflict.json.error,/not overwritten/iu);
  assert.deepEqual(conflict.calls,['help','doctor']);
  assert.equal(await readFile(skill,'utf8'),'local edits');
  assert.equal((await stat(config)).mtimeMs,past.getTime());
});

test('CLI-only installation saves configuration but does not install a Skill',async t=>{
  const {profile,local,config,run}=await fixture(t);
  const {calls}=await run(0,'cli','--yes');
  assertInstalled(calls);
  assert.deepEqual(JSON.parse(await readFile(config,'utf8')),{version:1,variables:{}});
  assert.deepEqual(await readdir(profile),[]);
  assert.deepEqual(await readdir(local),[]);
});

const portableCheck=['--check','--for','portable'],portableConnect=['portable','--yes'];
const savedFolder=directory=>({version:1,app:'bubu-ai-avatar',directory});
test('detached Skill discovers the app only after approval, without client changes or rewriting the pointer',async t=>{
  const {run,dir,profile,pointer,importSkill,unchanged}=await fixture(t,{env:{CODEX_THREAD_ID:'wrapper'}});
  const locate=await importSkill();
  assert.equal(locate(1).status,'missing');
  assert.equal(locate(1,'--app','relative').status,'invalid-arguments');
  assert.equal(locate(1,'--app',profile).status,'incomplete');
  const explicit=locate(0,'--app',dir);
  assert.equal(explicit.source,'explicit');assert.equal(explicit.directory,dir);
  const check=await run(0,...portableCheck,'--language','zh');
  assert.deepEqual(check.calls,['help','doctor','-CheckOnly']);
  assert.deepEqual(check.json.agent,{target:'portable',reason:'explicit'});
  assert.deepEqual(check.json.location,{path:pointer,status:'missing'});
  assert.deepEqual(check.json.actions,['save-config','start','remember-location']);
  await unchanged();

  const first=await run(0,...portableConnect,'--language','en');
  assertInstalled(first.calls);
  assert.equal(first.json.stage,'connected');assert.equal(first.json.target,'portable');
  assert.equal(first.json.location.status,'saved');
  assert.equal(first.json.clientLoad,'not-tested');assert.equal(first.json.gpuTest,'not-run');
  assert(!first.json.skill&&!first.json.mcp);
  assert.deepEqual(JSON.parse(await readFile(pointer,'utf8')),savedFolder(dir));
  const found=locate(0);
  assert.equal(found.source,'remembered');assert.equal(found.directory,dir);
  assert.equal(found.entry,join(dir,'agent.mjs'));
  const past=new Date('2001-01-01T00:00:00Z');
  await utimes(pointer,past,past);
  assert.deepEqual((await run(0,...portableCheck)).json.actions,['start']);
  const again=await run(0,...portableConnect);
  assert.equal(again.json.location.status,'unchanged');
  assert(!again.calls.includes('-SaveDetected'));
  assert.equal((await stat(pointer)).mtimeMs,past.getTime());
  assert.deepEqual(await readdir(dirname(pointer)),['app.json']);
  assert.deepEqual(await readdir(profile),[]);
});

test('portable rejects ambiguous approval and replacement flags before invoking the app',async t=>{
  const {run,unchanged}=await fixture(t);
  for(const args of [['--for','portable'],[...portableCheck,'--yes'],['--check','--replace-location'],
    ['--check','--for','cli','--replace-location'],['workbuddy','--yes','--replace-location'],
    [...portableConnect,'--replace-location','--replace-location']]){
    assert.deepEqual((await run(2,...args)).calls,[]);
  }
  await unchanged();
});

for(const status of ['stale','conflict']){
  test('portable protects a '+status+' location until a separately approved switch, preserving a backup',async t=>{
    const {run,dir,pointer,profile,importSkill}=await fixture(t,{env:{TEST_LIVE:'1'}});
    const prior=join(dirname(dir),'previous copy'),old=JSON.stringify(savedFolder(prior));
    if(status==='conflict')await cp(dir,prior,{recursive:true});
    await mkdir(dirname(pointer));
    await writeFile(pointer,old);
    const locate=await importSkill();
    if(status==='conflict')assert.equal(locate(0).directory,prior);
    else assert.equal(locate(1).status,'stale');
    for(const args of [portableCheck,portableConnect]){
      const blocked=await run(1,...args);
      assert.equal(blocked.json.stage,'location');
      assert.equal(blocked.json.location.status,status);
      assert.deepEqual(blocked.calls,['help','doctor']);
    }
    const check=await run(0,...portableCheck,'--replace-location');
    assert.deepEqual(check.json.actions,['replace-location']);
    assert.equal(check.json.location.directory,prior);
    assert.equal(await readFile(pointer,'utf8'),old);
    assert.deepEqual(await readdir(dirname(pointer)),['app.json']);
    const moved=await run(0,...portableConnect,'--replace-location');
    assert.deepEqual(moved.calls,['help','doctor','-CheckOnly','doctor']);
    const {backup}=moved.json.location;
    assert.equal(moved.json.location.status,'replaced');
    assert.equal(dirname(backup),dirname(pointer));assert.match(backup,/\.bak$/u);
    assert.equal(await readFile(backup,'utf8'),old);
    assert.deepEqual(JSON.parse(await readFile(pointer,'utf8')),savedFolder(dir));
    assert.equal(locate(0).directory,dir);
    assert.deepEqual(await readdir(profile),[]);
  });
}

for(const type of ['malformed','linked']){
  test('portable never replaces a '+type+' location record, even with --replace-location',async t=>{
    const {dir,run,pointer,importSkill}=await fixture(t);
    const linked=type==='linked',folder=linked?join(dirname(dir),'not the target'):dirname(pointer);
    const original=linked?JSON.stringify(savedFolder(dir)):'{broken json';
    await mkdir(folder);
    await writeFile(join(folder,'app.json'),original);
    if(linked)await symlink(folder,dirname(pointer),process.platform==='win32'?'junction':'dir');
    assert.equal((await importSkill())(1).status,'invalid');
    for(const args of [portableCheck,portableConnect]){
      const blocked=await run(1,...args,'--replace-location');
      assert.equal(blocked.json.location.status,'invalid');
      assert.deepEqual(blocked.calls,['help','doctor']);
    }
    assert.equal(await readFile(pointer,'utf8'),original);
    assert.deepEqual(await readdir(folder),['app.json']);
  });
}

test('portable records no location until the started service has passed verification',async t=>{
  const {run,local,profile}=await fixture(t,{missingRunning:'after'});
  const failed=await run(1,...portableConnect);
  assert(failed.calls.includes('start'));
  assert.deepEqual(await readdir(local),[]);
  assert.deepEqual(await readdir(profile),[]);
});

test('multiple unselected ComfyUI instances block automatic setup',async t=>{
  const reachable=[{url:'http://127.0.0.1:8188'},{url:'http://127.0.0.1:8000'}];
  const {run,unchanged}=await fixture(t,{reachable});
  const {json,calls}=await run(1,'codex','--yes','--language','zh');
  assert.equal(json.comfy.ambiguous,true);assert.match(json.error,/--comfy-url/u);
  assert(calls.includes('-CheckOnly'));
  assert(!calls.includes('-SaveDetected')&&!calls.includes('start'));
  await unchanged();
});

test('doctor rejects another workspace on this port before any write or start',async t=>{
  const {run,unchanged}=await fixture(t,{portConflict:true});
  for(const args of [portableCheck,portableConnect]){
    const blocked=await run(1,...args,'--replace-location');
    assert.equal(blocked.json.errorId,'other-workspace');
    assert.deepEqual(blocked.calls,['help','doctor']);
  }
  const check=await run(1,'--check','--for','workbuddy');
  assert.equal(check.json.errorId,'other-workspace');
  assert.equal(check.json.stage,'workspace');
  assert.match(check.json.next,/原来/u);
  assert.deepEqual(check.calls,['help','doctor']);
  const {json,calls}=await run(1,'codex','--yes','--language','en');
  assert.match(json.error,/Another workspace is using this port/u);
  assert(calls.includes('doctor'));
  assert(!calls.includes('-SaveDetected')&&!calls.includes('start'));
  await unchanged();
});

test('partial extraction is not an installation, even when a CLI is present',async t=>{
  const {dir,run}=await fixture(t);
  await writeFile(join(dir,'studio.cmd'),'');
  const check=await run(1,'--check','--for','workbuddy');
  assert.equal(check.json.stage,'source');
  assert.deepEqual(check.json.source.missing,['studio.cmd']);
  assert.deepEqual(check.calls,[]);
});
test('WorkBuddy requires an explicit opt-in, never guesses from an enclosing Codex process',async t=>{
  const {profile,run,unchanged}=await fixture(t,{env:{CODEX_THREAD_ID:'wrapper'}});
  const dest=join(profile,'.workbuddy','skills','avatar-studio');
  for(const args of [['--for','workbuddy'],['workbuddy'],['auto','--yes','--for','workbuddy'],['--check','--for','unknown'],['--check','--for','workbuddy','--yes']]){
    assert.deepEqual((await run(2,...args)).calls,[]);
  }
  const check=await run(0,'--check','--for','workbuddy');
  assert.deepEqual(check.json.agent,{target:'workbuddy',reason:'explicit',skillPath:dest,skillStatus:'missing'});
  assert.deepEqual(check.json.actions,['save-config','start','write-skill']);
  await unchanged();
  const first=await run(0,'workbuddy','--yes');
  assertInstalled(first.calls);
  assert.equal(first.json.skill,'installed');
  assert.equal(first.json.agent.skillStatus,'installed');
  assert.equal(first.json.actions,undefined);
  assert.equal(first.json.clientLoad,'not-tested');
  assert.equal(first.json.gpuTest,'not-run');
  assert.deepEqual(await readdir(profile),['.workbuddy']);
  assert.deepEqual(await readdir(dest),['SKILL.md']);
  const again=await run(0,'--check','--for','workbuddy','--language','en');
  assert.equal(again.json.agent.skillStatus,'unchanged');
  assert.deepEqual(again.json.actions,['start']);
  assert.equal((await run(0,'workbuddy','--yes')).json.skill,'unchanged');
});
test('reuse live service with no config save or restart, and flag an outdated server',async t=>{
  const {run,unchanged}=await fixture(t,{env:{TEST_LIVE:'1'}});
  const check=await run(0,'--check','--for','cli');
  assert.deepEqual(check.json.actions,[]);
  const {json,calls}=await run(0,'cli','--yes','--language','en');
  assert.equal(json.start.reused,true);
  assert.match(json.warning,/version/iu);
  assert.deepEqual(calls,['help','doctor','-CheckOnly','doctor']);
  await unchanged();
});

for(const phase of ['before','start','after']){
  test('missing running flag blocks installation: '+phase,async t=>{
    const {profile,run,unchanged}=await fixture(t,{missingRunning:phase});
    const {calls}=await run(1,'codex','--yes','--language','en');
    assert(calls.includes('doctor'));
    if(phase==='before'){
      assert(!calls.includes('-SaveDetected')&&!calls.includes('start'));
      await unchanged();
    }else{
      assert(calls.includes('start'));
      if(phase==='after')assert(calls.lastIndexOf('doctor')>calls.indexOf('start'));
      assert.deepEqual(await readdir(profile),[]);
    }
  });
}

test('Claude targets only its user Skill directory',async t=>{
  const {profile,run}=await fixture(t);
  const {json,calls}=await run(0,'claude','--yes','--language','zh');
  assertInstalled(calls);assert.equal(json.skill,'installed');
  assert.deepEqual(await readdir(profile),['.claude']);
  const body=await readFile(join(profile,'.claude','skills','avatar-studio','SKILL.md'),'utf8');
  assert(body.includes('agent.mjs'));assert(!body.includes('@@STUDIO_CLI@@'));
});

test('MCP returns a manual registration snippet without client changes',async t=>{
  const {dir,profile,run}=await fixture(t);
  const {json,calls}=await run(0,'mcp','--yes','--language','en');
  assertInstalled(calls,'mcp');
  const target=json.clientConfig.mcpServers['avatar-studio'];
  assert.equal(target.command,json.node);
  assert.deepEqual(target.args,[join(dir,'agent.mjs'),'mcp']);
  assert.deepEqual(await readdir(profile),[]);
});
