// Exercise the real installer/connector, but never run setup, clients, servers or downloads.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,readdir,rm,stat,utimes,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join} from 'node:path';
import test from 'node:test';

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
    console.log(JSON.stringify({ok:false,error:'Another workspace is using this port.'}));
    process.exitCode=1;
  }else if(action==='start'||action==='doctor'){
    const running=readFileSync(log,'utf8').split('\\n').includes('start');
    const phase=action==='start'?'start':running?'after':'before';
    console.log(JSON.stringify(phase===${JSON.stringify(missingRunning)}?{ok:true}:{running}));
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
    console.log(JSON.stringify({version:1,comfy,readiness:{rows:[]},gpuTest:'not-run'}));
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
  const source=join(dir,'skills','avatar-studio');
  await mkdir(join(source,'agents'),{recursive:true});await mkdir(profile);
  for(const name of ['install.mjs','connect-agent.mjs'])await copyFile(join(import.meta.dirname,name),join(dir,name));
  await writeFile(join(source,'SKILL.md'),'Bubu AI Avatar\n@@STUDIO_CLI@@ doctor\n');
  await writeFile(join(source,'agents','openai.yaml'),'interface: {}\n');
  await writeFile(join(dir,'agent.mjs'),agent(portConflict,missingRunning,broken));
  await writeFile(join(dir,'setup-windows.mjs'),setup(reachable));
  const initial=await readdir(dir,{recursive:true});
  const unchanged=async()=>{
    assert.deepEqual(await readdir(profile),[]);
    assert.deepEqual(await readdir(dir,{recursive:true}),initial);
  };
  const run=async(status,...args)=>{
    await writeFile(log,'');
    const result=spawnSync(nodeExe,['install.mjs',...args],{cwd:dir,env:{USERPROFILE:profile,...env},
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
  return {dir,profile,run,unchanged,config:join(dir,'avatar-studio.local.json')};
}

for(const language of ['zh','en']){
  test(language+' check returns the offline CLI commands without MCP, saving or starting',async t=>{
    const {run,unchanged}=await fixture(t);
    const {json,calls}=await run(0,'--check','--language',language);
    assert.equal(json.language,language);assert.equal(json.cli.ok,true);
    assert(json.cli.commands.includes('guide'));assert(!json.mcp);
    assert.deepEqual(json.agent,{target:'cli',reason:'unknown'});
    assert.equal(json.mode,'check');assert.equal(json.gpuTest,'not-run');
    assert.equal(/\p{Script=Han}/u.test(json.note),language==='zh');
    assert.deepEqual(json.comfy,{selected:null,reachable:[],ambiguous:false});
    assert.deepEqual(calls,['-CheckOnly','help']);
    await unchanged();
  });
  test(language+' installation without --yes cannot write or start',async t=>{
    const {run,unchanged}=await fixture(t);
    for(const target of ['codex','auto']){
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
    assert.deepEqual(check.json.agent,{target,reason:'session',skillPath:dest});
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
  assert.deepEqual(bad.calls,['-CheckOnly','mcp']);
  await unchanged();
  const {json,calls}=await run(0,'cli','--yes');
  assertInstalled(calls);assert.equal(json.target,'cli');
  assert.deepEqual(await readdir(profile),[]);
});
test('a broken CLI blocks setup before any configuration or client write',async t=>{
  const {run,unchanged}=await fixture(t,{broken:'help'});
  const {json,calls}=await run(1,'auto','--yes');
  assert.deepEqual(calls,['-CheckOnly','help']);assert.equal(json.cli.ok,false);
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
  assert.equal(await readFile(skill,'utf8'),'local edits');
  assert.equal((await stat(config)).mtimeMs,past.getTime());
});

test('CLI-only installation saves configuration but does not install a Skill',async t=>{
  const {profile,config,run}=await fixture(t);
  const {calls}=await run(0,'cli','--yes');
  assertInstalled(calls);
  assert.deepEqual(JSON.parse(await readFile(config,'utf8')),{version:1,variables:{}});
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
  const {json,calls}=await run(1,'codex','--yes','--language','en');
  assert.match(json.error,/Another workspace is using this port/u);
  assert(calls.includes('doctor'));
  assert(!calls.includes('-SaveDetected')&&!calls.includes('start'));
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
