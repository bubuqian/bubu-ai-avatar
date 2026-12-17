// Use a disposable simulated user only. No client, ComfyUI, GPU or app server.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {checkMcp,connectAgent} from './connect-agent.mjs';

const responder=[
  "import {createInterface} from 'node:readline';",
  "if(process.argv[2]!=='mcp')process.exit(2);",
  "for await(const line of createInterface({input:process.stdin})){",
  "const m=JSON.parse(line);if(m.method==='notifications/initialized')continue;",
  "if(!['initialize','tools/list'].includes(m.method))process.exit(3);",
  "const result=m.method==='initialize'?{protocolVersion:m.params.protocolVersion,capabilities:{tools:{}}}:{tools:[{name:'avatar_guide'}]};",
  "console.log(JSON.stringify({jsonrpc:'2.0',id:m.id,result}));}",
].join('\n');

async function fixture(){
  const dir=await mkdtemp(join(tmpdir(),"studio 测试 $& it's-"));
  const profile=join(dir,'visitor');
  const source=join(dir,'skills','avatar-studio');
  await mkdir(join(source,'agents'),{recursive:true});await mkdir(profile);
  await writeFile(join(source,'SKILL.md'),'Bubu AI Avatar\n@@STUDIO_CLI@@ help\n@@STUDIO_CLI@@ doctor\n');
  await writeFile(join(source,'agents','openai.yaml'),'interface: {}\n');
  await writeFile(join(dir,'agent.mjs'),responder);
  const env={USERPROFILE:profile,PATH:''};
  const run=async (language,...answers)=>{
    const messages=[];
    const rl={question:async q=>{
      messages.push(q);assert(answers.length,'unexpected question');
      const answer=answers.shift();return typeof answer==='function'?answer():answer;
    }};
    await connectAgent({language,dir,env,rl,log:line=>messages.push(line)});
    assert.equal(answers.length,0);return messages.join('\n');
  };
  return {dir,profile,run,env};
}
for(const language of ['zh','en']){
  test(language+' default, instructions, local probe and declined installation never write the profile',async()=>{
    const {run,profile}=await fixture();
    assert.match(await run(language,''),language==='en'?/Skipped/u:/已跳过/u);
    assert.match(await run(language,'1'),/Start-Bubu-AI-Avatar\.bat/u);
    const instructions=await run(language,'4');
    assert.match(instructions,/"mcpServers"/u);
    assert.match(instructions,/"avatar-studio"/u);
    assert(instructions.includes(language==='zh'?'布布 AI 数字人':'Bubu AI Avatar'));
    assert.match(await run(language,'5'),language==='en'?/Tools found: 1/u:/工具数量：1/u);
    const declined=await run(language,'2','');
    assert.match(declined,language==='en'?/Skipped/u:/已跳过/u);
    assert(!declined.includes(' doctor'));
    await run(language,'3','no');
    assert.deepEqual(await readdir(profile),[]);
  });
  test(language+' both clients: opt in, respect custom directories, quote spaces, do not overwrite',async()=>{
    const {run,profile,dir,env}=await fixture();
    for(const [key,name,id] of [['CODEX_HOME','codex test','2'],['CLAUDE_CONFIG_DIR','claude test','3']]){
      env[key]=join(profile,name);
      const dest=join(env[key],'skills','avatar-studio');
      const body=await run(language,id,async()=>{
        assert(!(await readdir(profile)).includes(name),'wrote before consent');return language==='en'?'yes':'是';
      });
      assert(body.includes(dest));assert.deepEqual((await readdir(dest)).sort(),['SKILL.md','agents']);
      const old=await readFile(join(dest,'SKILL.md'),'utf8');
      assert(!old.includes('@@STUDIO_CLI@@'));
      assert(old.includes(join(dir,'agent.mjs').replaceAll("'","''")));
      assert(old.includes(process.execPath.replaceAll("'","''")));
      assert.equal(await readFile(join(dest,'agents/openai.yaml'),'utf8'),'interface: {}\n');
      await writeFile(join(dest,'SKILL.md'),'local changes');
      assert.match(await run(language,id),language==='en'?/not overwritten/u:/未覆盖/u);
      assert.equal(await readFile(join(dest,'SKILL.md'),'utf8'),'local changes');
    }
  });
}
test('an invalid path, a client race, and invalid MCP do not modify an existing Skill',async()=>{
  const {dir,run,profile,env}=await fixture();
  env.CODEX_HOME='relative';assert.match(await run('en','2'),/absolute local path/u);
  delete env.CODEX_HOME;
  const dest=join(profile,'.codex','skills','avatar-studio');
  await assert.rejects(run('en','2',async()=>{
    await mkdir(dest,{recursive:true});await writeFile(join(dest,'SKILL.md'),'local work');return 'yes';
  }),e=>e.code==='EEXIST');
  assert.equal(await readFile(join(dest,'SKILL.md'),'utf8'),'local work');
  await writeFile(join(dir,'agent.mjs'),"process.stdout.write('not JSON\\n');");
  assert.match(await run('en','3'),/connection test failed/u);
  assert.deepEqual(await readdir(profile),['.codex']);
  await writeFile(join(dir,'agent.mjs'),"setInterval(()=>{},1000)");
  assert.equal((await checkMcp(dir,200)).error,'timeout');
});
test('standalone JSON modes work with no real client or saved credentials',async()=>{
  const {dir,profile}=await fixture();
  for(const name of ['Connect-Agent.bat','Find-Avatar-Node.bat','connect-agent.mjs']){
    await copyFile(join(import.meta.dirname,name),join(dir,name));
  }
  const windows=process.platform==='win32';
  const nodeExe=windows&&/WindowsApps.+OpenAI[.]Codex/iu.test(process.execPath)?
    join(process.env.LOCALAPPDATA,'Programs','nodejs','node.exe'):process.execPath;
  const run=(...args)=>{
    const cmd=windows?(process.env.ComSpec||'cmd.exe'):process.execPath;
    const launch=windows?['/d','/c','Connect-Agent.bat']:['connect-agent.mjs'];
    return spawnSync(cmd,[...launch,...args],{cwd:dir,encoding:'utf8',timeout:8000,windowsHide:true,
      env:{SystemRoot:process.env.SystemRoot||'',PATH:windows?join(process.env.SystemRoot,'System32'):'',
        AVATAR_NODE_EXE:nodeExe,USERPROFILE:profile,LOCALAPPDATA:profile}});
  };
  const config=run('--config','--language','en');assert.equal(config.status,0,config.stderr+config.stdout);
  const target=JSON.parse(config.stdout).mcpServers['avatar-studio'];
  assert.deepEqual(target.args,[join(dir,'agent.mjs'),'mcp']);
  const check=run('--check');assert.equal(check.status,0,check.stderr+check.stdout);
  assert.deepEqual(JSON.parse(check.stdout),{ok:true,error:null,tools:['avatar_guide']});
  assert.equal(run('--language','xx').status,2);
  assert.deepEqual(await readdir(profile),[]);
});

// Distribution setups use setup-language.mjs; the development launcher's
// Windows/WSL adapter is intentionally different and is not shipped.
if(process.platform==='win32'&&(await readdir(import.meta.dirname)).includes('setup-language.mjs')){
  test('interactive Windows setup offers agent connection only at the end, with isolated profiles',async()=>{
    const {dir,profile}=await fixture();
    for(const name of ['setup-windows.mjs','codex-runtime.mjs','setup-native.mjs','setup-readiness.mjs','setup-language.mjs',
      'motion-runtime-paths.mjs','motion-check.mjs','runtime-paths.mjs','model-manifest.json','native-model-sources.json',
      'browser-lifecycle.mjs','edge-owner.mjs',
      'COMFYUI-HANDOFF.md','COMFYUI-HANDOFF.en.md','connect-agent.mjs']){
      await copyFile(join(import.meta.dirname,name),join(dir,name));
    }
    // Empty answers decline every download and config change. Simulate clicking
    // "Test connection" only, and do not contact any actual workstation API.
    const tty=[
      "import readline from 'node:readline/promises';",
      "import {syncBuiltinESMExports} from 'node:module';",
      "Object.defineProperty(process.stdin,'isTTY',{value:true});",
      "readline.createInterface=()=>({question:async q=>q.includes('1–5')?'5':'',close:()=>{}});",
      "syncBuiltinESMExports();",
      "globalThis.fetch=async()=>{throw Error('offline fixture')};",
    ].join('\n');
    for(const language of ['zh','en']){
      const testRun=spawnSync(process.execPath,[
        '--import','data:text/javascript,'+encodeURIComponent(tty),'setup-windows.mjs','-Language',language,'-ComfyUrl','http://127.0.0.1:1'
      ],{cwd:dir,encoding:'utf8',windowsHide:true,timeout:20000,env:{
        USERPROFILE:profile,LOCALAPPDATA:profile,SystemRoot:process.env.SystemRoot,PATH:join(process.env.SystemRoot,'System32')
      }});
      assert.equal(testRun.status,0,testRun.stderr);
      assert.match(testRun.stdout,language==='en'?/Tools found: 1/u:/工具数量：1/u);
      assert.equal((await readdir(dir)).includes('avatar-studio.local.json'),false);
      assert.deepEqual(await readdir(profile),[]);
    }
  });
}
