// Use a disposable simulated user only. No client, ComfyUI, GPU or app server.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFile,mkdir,mkdtemp,readFile,readdir,stat,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {checkCli,checkMcp,connectAgent,currentAgent,inspectSkill,provisionSkill} from './connect-agent.mjs';

const responder=[
  "import {createInterface} from 'node:readline';",
  "if(process.argv[2]==='help'){console.log(JSON.stringify({commands:['guide','capabilities','doctor','start','create','render'].map(n=>({name:'avatar_'+n}))}));process.exit(0)}",
  "if(process.argv[2]!=='mcp')process.exit(2);",
  "for await(const line of createInterface({input:process.stdin})){",
  "const m=JSON.parse(line);if(m.method==='notifications/initialized')continue;",
  "if(!['initialize','tools/list'].includes(m.method))process.exit(3);",
  "const result=m.method==='initialize'?{protocolVersion:m.params.protocolVersion,capabilities:{tools:{}}}:{tools:[{name:'avatar_guide'}]};",
  "console.log(JSON.stringify({jsonrpc:'2.0',id:m.id,result}));}",
].join('\n');

function assertFirstVideo(output,language){
  assert.match(output,/Start-Bubu-AI-Avatar\.bat/u);
  assert.match(output,language==='zh'?/项目库.*新建项目/u:/Projects.*New project/u);
  assert.match(output,/4–15/u);
  assert.match(output,language==='zh'?/正面半身照.*自拍视频或录音/u:/front-facing.*selfie video or audio clip/u);
  assert.ok(output.includes(language==='zh'?'用 Bubu AI Avatar 帮我做一条数字人视频。':'Use Bubu AI Avatar to help me make a presenter video.'));
  assert.doesNotMatch(output,/PowerShell:|on PATH|profile found|未检测到，可稍后安装客户端/u);
}

async function fixture(){
  const dir=await mkdtemp(join(tmpdir(),"studio 测试 $& it's-"));
  const profile=join(dir,'visitor');
  const source=join(dir,'skills','avatar-studio');
  await mkdir(join(source,'agents'),{recursive:true});await mkdir(profile);
  await mkdir(join(source,'references'));
  await writeFile(join(source,'SKILL.md'),'Bubu AI Avatar\n<!-- portable-entry -->\nportable\n<!-- /portable-entry -->');
  await writeFile(join(source,'references','production.md'),'Test workflow');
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
  test(language+' portable menu saves only the path after approval, then locates this app from another directory',async()=>{
    const {dir,profile,run,env}=await fixture();
    env.LOCALAPPDATA=profile;
    for(const name of ['studio.cmd','install.mjs','setup-windows.mjs','connect-agent.mjs','INSTALL.md'])
      await writeFile(join(dir,name),'fixture');
    const record=join(profile,'Bubu-AI-Avatar','app.json');
    assert((await run(language,'7','')).includes(record));
    assert.deepEqual(await readdir(profile),[]);
    assertFirstVideo(await run(language,'7','yes'),language);
    assert.equal(JSON.parse(await readFile(record,'utf8')).directory,dir);
    const before=(await stat(record,{bigint:true})).mtimeNs;
    assertFirstVideo(await run(language,'7'),language);
    assert.equal((await stat(record,{bigint:true})).mtimeNs,before);
    assert.deepEqual(await readdir(profile),['Bubu-AI-Avatar']);
    const locator=join(import.meta.dirname,'skills','avatar-studio','scripts','locate.mjs');
    const result=spawnSync(process.execPath,[locator],{cwd:profile,env,encoding:'utf8',windowsHide:true});
    assert.equal(result.status,0,result.stderr+result.stdout);
    const found=JSON.parse(result.stdout);
    assert.equal(found.source,'remembered');
    assert.equal(found.entry,join(dir,'agent.mjs'));
  });
  test(language+' default, instructions, local probe and declined installation never write the profile',async()=>{
    const {run,profile}=await fixture();
    assert.match(await run(language,''),language==='en'?/Skipped/u:/已跳过/u);
    assertFirstVideo(await run(language,'1'),language);
    const instructions=await run(language,'4');
    assertFirstVideo(instructions,language);
    assert.doesNotMatch(instructions,/mcpServers/u);
    assert.match(instructions,/SKILL\.md/u);
    assert(instructions.includes(language==='zh'?'布布 AI 数字人':'Bubu AI Avatar'));
    const advanced=await run(language,'5');
    assert.match(advanced,language==='en'?/Tools found: 1/u:/工具数量：1/u);
    assert.match(advanced,/"mcpServers"/u);
    assert.match(advanced,/"avatar-studio"/u);
    const declined=await run(language,'2','');
    assert.match(declined,language==='en'?/Skipped/u:/已跳过/u);
    assert(!declined.includes(' doctor'));
    await run(language,'3','no');
    assert.deepEqual(await readdir(profile),[]);
  });
  test(language+' current session goes directly to consent, not a client picker',async()=>{
    const {run,profile,env}=await fixture();
    const target=language==='zh'?'codex':'claude';
    Object.assign(env,language==='zh'?{CODEX_SESSION_ID:'test'}:{CLAUDECODE:'1'});
    const declined=await run(language,'');
    assert(!declined.includes('1–7'));assert.deepEqual(await readdir(profile),[]);
    const result=await run(language,'y');
    assertFirstVideo(result,language);
    assert(!result.includes('1–7')&&!result.includes('MCP'));
    assert.deepEqual(await readdir(profile),['.'+target]);
    const unchanged=await run(language);
    assert.match(unchanged,language==='zh'?/无需重复安装/u:/already installed/u);
  });
  test(language+' WorkBuddy option 6 requires consent, installs one file, and separates writing from loading',async()=>{
    const {dir,run,profile,env}=await fixture();
    env.CLAUDE_CONFIG_DIR=join(profile,'other-client');
    const dest=join(profile,'.workbuddy','skills','avatar-studio');
    const declined=await run(language,'6','');
    assert.match(declined,/6  WorkBuddy Skill \+ CLI/u);
    assert(declined.includes(dest));
    assert.doesNotMatch(declined,/试试说|Try:/u);
    assert.deepEqual(await readdir(profile),[]);
    const body=await run(language,'6',async()=>{
      assert.deepEqual(await readdir(profile),[]);return language==='zh'?'是':'yes';
    });
    assert.deepEqual(await readdir(profile),['.workbuddy']);
    assert.deepEqual(await readdir(dest),['SKILL.md']);
    assert((await readFile(join(dest,'SKILL.md'),'utf8')).includes(join(dir,'agent.mjs').replaceAll("'","''")));
    assert.match(body,language==='zh'?/不代表客户端已加载/u:/do not confirm the client has loaded/u);
    assert.match(body,language==='zh'?/当前对话/u:/this chat/iu);
    assert.doesNotMatch(body,/新开|新对话|new chat|fresh chat/iu);
    assertFirstVideo(body,language);
    assert.deepEqual(currentAgent(env),{target:'cli',reason:'unknown'});
    assert.match(await run(language,'6'),language==='zh'?/无需重复安装/u:/already installed/u);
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
for(const target of ['codex','claude','workbuddy']){
  test(target+' preflight is read-only, recognizes identical files, and preserves conflicts',async()=>{
    const {dir,profile,env}=await fixture();
    const path=join(profile,'.'+target,'skills','avatar-studio'),file=join(path,'SKILL.md');
    const options={target,dir,env,approved:true,language:'en'};
    assert.deepEqual(await inspectSkill(options),{path,status:'missing'});
    await assert.rejects(provisionSkill({...options,approved:false}),/not authorized/u);
    assert.deepEqual(await readdir(profile),[]);
    assert.equal(await provisionSkill(options),'installed');
    const crlf=(await readFile(file,'utf8')).replaceAll('\n','\r\n');
    await writeFile(file,crlf);
    const modified=(await stat(file,{bigint:true})).mtimeNs;
    assert.deepEqual(await inspectSkill(options),{path,status:'unchanged'});
    assert.equal(await provisionSkill(options),'unchanged');
    assert.equal((await stat(file,{bigint:true})).mtimeNs,modified);
    assert.equal(await readFile(file,'utf8'),crlf);
    await writeFile(file,'Private user instructions');
    assert.deepEqual(await inspectSkill(options),{path,status:'conflict'});
    await assert.rejects(provisionSkill(options),/not overwritten/u);
    assert.equal(await readFile(file,'utf8'),'Private user instructions');
  });
}
test('invalid targets, non-directories and junctions never lead to writes or a success message',async()=>{
  const {dir,profile,env,run}=await fixture();
  const options={dir,env,approved:true,language:'en'};
  assert.deepEqual(await inspectSkill({...options,target:'other'}),{path:null,status:'invalid'});
  assert.deepEqual(await inspectSkill({...options,target:'workbuddy',env:{}}),{path:null,status:'invalid'});
  const base=join(profile,'.workbuddy'),path=join(base,'skills','avatar-studio');
  const other=join(dir,'unrelated');await mkdir(other);
  await symlink(other,base,process.platform==='win32'?'junction':'dir');
  assert.deepEqual(await inspectSkill({...options,target:'workbuddy'}),{path,status:'invalid'});
  await assert.rejects(provisionSkill({...options,target:'workbuddy'}),/Not installed/u);
  const result=await run('en','6');
  assert.match(result,/Not installed/u);assert.doesNotMatch(result,/Try:/u);
  assert.deepEqual(await readdir(other),[]);
  const claude=join(profile,'.claude');await writeFile(claude,'not a directory');
  assert.deepEqual(await inspectSkill({...options,target:'claude'}),
    {path:join(claude,'skills','avatar-studio'),status:'invalid'});
  await assert.rejects(provisionSkill({...options,target:'claude'}),/Not installed/u);
  assert.equal(await readFile(claude,'utf8'),'not a directory');
});
test('an invalid path, a client race, and invalid CLI do not modify an existing Skill',async()=>{
  const {dir,run,profile,env}=await fixture();
  env.CODEX_HOME='relative';assert.match(await run('en','2'),/absolute local path/u);
  delete env.CODEX_HOME;
  const dest=join(profile,'.codex','skills','avatar-studio');
  await assert.rejects(run('en','2',async()=>{
    await mkdir(dest,{recursive:true});await writeFile(join(dest,'SKILL.md'),'local work');return 'yes';
  }),e=>e.code==='EEXIST');
  assert.equal(await readFile(join(dest,'SKILL.md'),'utf8'),'local work');
  await writeFile(join(dir,'agent.mjs'),"process.stdout.write('not JSON\\n');");
  assert.match(await run('en','3'),/CLI check failed/u);
  assert.match(await run('en','5'),/MCP test failed/u);
  assert.deepEqual(await readdir(profile),['.codex']);
  await writeFile(join(dir,'agent.mjs'),"setInterval(()=>{},1000)");
  assert.equal((await checkMcp(dir,200)).error,'timeout');
});
test('real CLI and optional MCP report equivalent tools',async()=>{
  const cli=checkCli(),mcp=await checkMcp();
  assert(cli.ok&&mcp.ok);
  assert.deepEqual(cli.commands.map(c=>'avatar_'+c).sort(),mcp.tools.sort());
});
test('the installed Skill routes a new topic from outside the app directory without another AI or MCP',async()=>{
  const {profile}=await fixture();
  const env={USERPROFILE:profile,CODEX_THREAD_ID:'local-fixture',CLAUDE_CONFIG_DIR:join(profile,'unrelated')};
  const {target,skillPath}=currentAgent(env);
  assert.equal(target,'codex');
  assert.equal(await provisionSkill({target,env,approved:true}),'installed');
  const instructions=await readFile(join(skillPath,'SKILL.md'),'utf8');
  const entry=join(import.meta.dirname,'agent.mjs');
  assert(!instructions.includes('@@STUDIO_CLI@@'));
  const quote=s=>"'"+s.replaceAll("'","''")+"'";
  assert(instructions.includes('& '+quote(process.execPath)+' '+quote(entry)+' help'));
  const result=spawnSync(process.execPath,[entry,'guide','-'],{
    cwd:profile,windowsHide:true,encoding:'utf8',timeout:12000,
    input:JSON.stringify({material:'none',goal:'explain',topic:'电影院的爆米花价格',ui:'zh',graphicStyle:'folio-v2'})});
  assert.equal(result.status,0,result.stderr);
  const plan=JSON.parse(result.stdout);
  assert.equal(plan.type,'explainer');assert.equal(plan.graphicStyle,'folio-v2');
  assert.equal(plan.director.author,'agent');assert.equal(plan.director.requiresExtraLLM,false);
  assert.deepEqual(await readdir(profile),['.codex']);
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

// Exercise the edition shipped to the user, or all three source variants in development.
if(process.platform==='win32'){
  const app=import.meta.dirname;
  const packaged=(await readdir(app)).includes('setup-language.mjs');
  for(const edition of packaged?['package']:['local','Clean','Share']){
  test(edition+': Windows setup checks the active installation before offering changes',async()=>{
    const {dir,profile}=await fixture();
    const local=edition==='local';
    const files=(source,...names)=>Promise.all(names.map(name=>copyFile(join(source,name),join(dir,name))));
    // No Codex runtime module, Store package or configured CLI required.
    await files(app,'motion-check.mjs','browser-lifecycle.mjs','edge-owner.mjs','connect-agent.mjs','agent-client.mjs','setup-pdf.mjs');
    await files(local||packaged?app:join(app,'release',edition),'setup-windows.mjs',
      ...local?[]:['motion-runtime-paths.mjs','setup-language.mjs']);
    await files(local||packaged?app:join(app,'release','windows'),'model-manifest.json','COMFYUI-HANDOFF.md',
      ...local?[]:['setup-native.mjs','setup-readiness.mjs','runtime-paths.mjs','native-model-sources.json','COMFYUI-HANDOFF.en.md']);
    // Keep the real client.identity() branch but isolate it from the model catalogue.
    await writeFile(join(dir,'profile.mjs'),"export const PROFILE={id:'fixture'},sha=()=> 'current';");
    await writeFile(join(dir,'animation-html.mjs'),"export const HTML_ANIMATION_MAX_BYTES=1;");
    // Empty answers decline every download and config change. Simulate clicking
    // "Test connection" only, and do not contact any actual workstation API.
    const tty=[
      "import readline from 'node:readline/promises';",
      "import {syncBuiltinESMExports} from 'node:module';",
      "Object.defineProperty(process.stdin,'isTTY',{value:true});",
      "readline.createInterface=()=>({question:async q=>q.includes('Connect-Agent.bat')&&process.env.INSTANCE==='current'?'y':q.includes('1–7')?'5':'',close:()=>{}});",
      "syncBuiltinESMExports();",
      "globalThis.fetch=async url=>{",
      "if(url!=='http://127.0.0.1:8193/api/agent/identity')throw Error('offline fixture');",
      "if(process.env.INSTANCE==='offline')throw Error('offline',{cause:{code:'ECONNREFUSED'}});",
      "return Response.json({protocol:1,instance:process.env.INSTANCE,profile:'fixture'});};",
    ].join('\n');
    const run=(language,instance,...args)=>spawnSync(process.execPath,[
        '--import','data:text/javascript,'+encodeURIComponent(tty),'setup-windows.mjs',...args,'-ComfyUrl','http://127.0.0.1:1'
      ],{cwd:dir,encoding:'utf8',windowsHide:true,timeout:20000,env:{
        AVATAR_SETUP_LANGUAGE:language,INSTANCE:instance,
        USERPROFILE:profile,LOCALAPPDATA:profile,SystemRoot:process.env.SystemRoot,PATH:join(process.env.SystemRoot,'System32')
      }});
    for(const language of ['zh','en']){
      const other=run(language,'another-copy');
      assert.equal(other.status,1,other.stdout+other.stderr);
      assert.match(other.stderr,/8193/u);
      assert.match(other.stderr,language==='en'?/original installation folder/u:/原安装目录/u);
      assert.equal(other.stdout,'');
    }
    const check=run('en','another-copy','-CheckOnly');
    assert.equal(check.status,0,check.stderr);
    const result=JSON.parse(check.stdout);
    assert.equal(result.gpuTest,'not-run');
    assert(!('codexExe' in result));
    assert.doesNotMatch(check.stdout,/Codex CLI|reg\.exe/u);
    assert(!(await readdir(dir)).some(name=>['avatar-studio.local.json','avatar-node.path','local-data'].includes(name)));
    for(const language of ['zh','en']){
      const testRun=run(language,language==='zh'?'offline':'current');
      assert.equal(testRun.status,0,testRun.stderr);
      if(local||language==='zh'){
        assertFirstVideo(testRun.stdout,language);
        assert.doesNotMatch(testRun.stdout,/Codex|MCP|CLI|1–7/u);
      }else assert.match(testRun.stdout,/Tools found: 1/u);
      assert.equal((await readdir(dir)).includes('avatar-studio.local.json'),false);
      assert.deepEqual(await readdir(profile),[]);
    }
    const pin=join(dir,'custom','intentionally-unavailable.exe');
    const config=join(dir,'avatar-studio.local.json');
    await writeFile(config,JSON.stringify({version:1,variables:{AVATAR_CODEX_BIN:pin}}));
    const save=run('en','offline','-SaveDetected');
    assert.equal(save.status,0,save.stderr);
    assertFirstVideo(save.stdout,'en');
    assert.equal(JSON.parse(await readFile(config,'utf8')).variables.AVATAR_CODEX_BIN,pin);
    assert.doesNotMatch(save.stdout,/Codex CLI|intentionally-unavailable|reg\.exe|Microsoft Store/u);
  });
  }
}
