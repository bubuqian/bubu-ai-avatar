// User-scoped opt-in connector. No client configuration edits or client launches.
import {spawn,spawnSync} from 'node:child_process';
import {statSync} from 'node:fs';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {dirname,isAbsolute,join,resolve} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {fileURLToPath} from 'node:url';

const root=import.meta.dirname;
const packageName='avatar-studio';
const clientNames={codex:'Codex',claude:'Claude Code',workbuddy:'WorkBuddy'};
const header=t=>t('布布 AI 数字人  ·  作者 @bubuqian','Bubu AI Avatar  ·  by @bubuqian')+'  ·  https://github.com/bubuqian';
const copy=lang=>(zh,en)=>lang==='en'?en:zh;
const shellQuote=value=>"'"+value.replaceAll("'","''")+"'";
const localPath=value=>Boolean(value&&isAbsolute(value)&&!/^[/\\]{2}/u.test(value)&&
  (process.platform!=='win32'||/^[a-z]:[/\\]/iu.test(value)));
const usable=(value,dir=false)=>{
  try{return dir?statSync(value).isDirectory():statSync(value).isFile();}catch{return false;}
};
const fileState=async path=>{
  try{return await lstat(path);}catch(error){if(error.code==='ENOENT')return null;throw error;}
};
function profilePath(id,env){
  if(!Object.hasOwn(clientNames,id))return null;
  const custom=id==='codex'?env.CODEX_HOME:id==='claude'?env.CLAUDE_CONFIG_DIR:null;
  const home=env.USERPROFILE||(id==='workbuddy'?null:homedir());
  const base=custom||(home&&join(home,'.'+id));
  return localPath(base)?resolve(base):null;
}
// Share the same brief hand-off across the setup wizard, connector and JSON installer.
export function firstVideo(language='zh'){
  const t=copy(language);
  return {
    manual:t('双击安装目录里的 Start-Bubu-AI-Avatar.bat，在「项目库」点「新建项目」。',
      'Double-click Start-Bubu-AI-Avatar.bat in the app folder. In Projects, choose New project.'),
    materials:t('开始新片先提供正面半身照或指定已有数字人。需要新音色时，再准备一段 4–15 秒的自拍视频或录音，只录你本人清晰说话。',
      'Start a new video with a front-facing, waist-up photo or select a saved presenter. For a new voice, prepare a 4–15 second selfie video or audio clip with only your clear speech.'),
    prompt:t('用 Bubu AI Avatar 帮我做一条数字人视频。','Use Bubu AI Avatar to help me make a presenter video.')
  };
}
export function showFirstVideo(language,log=console.log){
  const t=copy(language),{manual,materials,prompt}=firstVideo(language);
  log(manual);
  log(t('已接入助手？在当前对话中说：“','Using a connected agent? In this chat, say: “')+prompt+'”');
  log(materials);
}
function launchInfo(dir){
  const file=join(dir,'agent.mjs');
  return {command:process.execPath,args:[file,'mcp']};
}
function command(dir){
  return '& '+shellQuote(process.execPath)+' '+shellQuote(join(dir,'agent.mjs'));
}
function mcpConfig(dir){
  return {mcpServers:{[packageName]:launchInfo(dir)}};
}

// A profile or executable proves installation, not who called us. Never infer
// a destination from PATH, saved configuration, a process name or the model.
export function currentAgent(env=process.env){
  const codex=Boolean(env.CODEX_THREAD_ID?.trim()||env.CODEX_SESSION_ID?.trim());
  const claude=env.CLAUDECODE==='1';
  if(codex===claude)return {target:'cli',reason:codex?'ambiguous':'unknown'};
  const target=codex?'codex':'claude';
  const profile=profilePath(target,env);
  if(!profile)return {target:'cli',reason:'invalid-profile'};
  return {target,reason:'session',skillPath:join(profile,'skills',packageName)};
}

// Exercise the same offline CLI entry point the installed Skill will use.
// Do not launch the server, scan projects or start an MCP subprocess.
export function checkCli(dir=root){
  const result=spawnSync(process.execPath,[join(dir,'agent.mjs'),'help'],{
    cwd:dir,windowsHide:true,encoding:'utf8',timeout:12000,maxBuffer:4*1024*1024});
  if(result.status!==0)return {ok:false,error:result.error?.code||'launch'};
  try{
    const names=JSON.parse(result.stdout).commands.map(t=>t.name);
    if(!names.every(n=>typeof n==='string'&&/^avatar_[a-z0-9_]+$/u.test(n)))throw Error();
    const commands=names.map(n=>n.slice(7));
    if(!['guide','capabilities','doctor','start','create','render'].every(n=>commands.includes(n)))
      return {ok:false,error:'incomplete'};
    return {ok:true,commands};
  }catch{return {ok:false,error:'format'};}
}

// Only read the tool catalogue. Never call an advertised tool here.
export function checkMcp(dir=root,timeout=12000){
  const launch=launchInfo(dir);
  return new Promise(resolveCheck=>{
    const child=spawn(launch.command,launch.args,{cwd:dir,windowsHide:true,stdio:['pipe','pipe','ignore']});
    let pending='',finished=false,initialized=false;
    const timer=setTimeout(()=>finish('timeout'),timeout);
    function finish(error,tools=[]){
      if(finished)return;
      finished=true;clearTimeout(timer);
      child.stdin.end();
      if(child.exitCode===null&&!child.killed)child.kill();
      resolveCheck({ok:!error,error,tools});
    }
    const send=payload=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...payload})+'\n');
    child.on('error',()=>finish('launch'));
    child.on('close',()=>finish('closed'));
    child.stdin.on('error',()=>finish('closed'));
    child.stdout.setEncoding('utf8');
    child.stdout.on('data',chunk=>{
      pending+=chunk;
      if(pending.length>2*1024*1024)return finish('format');
      const lines=pending.split('\n');pending=lines.pop();
      for(const line of lines){
        if(finished||!line.trim())continue;
        let msg;
        try{msg=JSON.parse(line);}catch{return finish('format');}
        if(msg?.jsonrpc!=='2.0'||msg.error)return finish('protocol');
        if(msg.id===1&&!initialized){
          if(!msg.result?.capabilities?.tools||!msg.result?.protocolVersion)return finish('protocol');
          initialized=true;
          send({method:'notifications/initialized'});
          send({id:2,method:'tools/list',params:{}});
        }else if(msg.id===2&&initialized){
          const list=msg.result?.tools;
          if(!Array.isArray(list))return finish('format');
          const tools=list.map(t=>t?.name).filter(name=>typeof name==='string'&&/^avatar_[a-z0-9_-]+$/iu.test(name));
          return finish(tools.length?null:'empty',tools);
        }
      }
    });
    send({id:1,method:'initialize',params:{protocolVersion:'2025-06-18',capabilities:{},
      clientInfo:{name:'avatar-studio-connect',version:'1.0'}}});
  });
}

// Check ancestors in order: never inspect descendants through a link or junction.
// The write path repeats this after consent before exclusively creating the Skill.
async function regularParents(dest,create=false){
  const parents=[];
  for(let path=dirname(dest);path!==dirname(path);path=dirname(path))parents.unshift(path);
  for(const path of parents){
    const state=await fileState(path);
    if(state){if(state.isSymbolicLink()||!state.isDirectory())return false;}
    else if(create)await mkdir(path);
    else break;
  }
  return true;
}

async function skillPlan({target,dir,env}){
  const profile=profilePath(target,env);
  const path=profile&&join(profile,'skills',packageName);
  const invalid={path,status:'invalid'};
  if(!path)return invalid;
  try{
    const source=join(dir,'skills',packageName),cli=command(dir);
    const body=await readFile(join(source,'SKILL.md'),'utf8');
    if(/[\r\n\x60]/u.test(cli)||!usable(join(dir,'agent.mjs')))return invalid;
    // The client-specific fallback remains a pinned single-file guide. The
    // GitHub Skill itself is portable; never edit or rewrite an imported copy.
    const start=body.indexOf('<!-- portable-entry -->'),end=body.indexOf('<!-- /portable-entry -->');
    if(start<0||end<=start)return invalid;
    const workflow=await readFile(join(source,'references','production.md'),'utf8');
    if(!workflow.trim())return invalid;
    const pinned=[
      'Use this approved local CLI prefix. For setup, read INSTALL.md in the app folder. Do not reinstall the Skill.',
      '请用下方本机 CLI 前缀。配置时读应用目录的 INSTALL.md，不重复安装 Skill。无需为当前助手再配置模型或 MCP。',
      '', '```powershell', cli+' help --language en', '```', '',
      'Use existing MCP only when requested or necessary. Never resubmit a pending task via another transport.',
      '如需改用已有 MCP，不重复提交任务。', '',workflow
    ].join('\n');
    const files=[['SKILL.md',body.slice(0,start)+pinned+body.slice(end+'<!-- /portable-entry -->'.length)]];
    if(target!=='workbuddy'){
      const metadata=join('agents','openai.yaml');
      files.unshift([metadata,await readFile(join(source,metadata),'utf8')]);
    }
    if(!await regularParents(path))return invalid;
    const dest=await fileState(path);
    if(!dest)return {path,status:'missing',files};
    if(dest.isSymbolicLink()||!dest.isDirectory())return invalid;
    const conflict={path,status:'conflict'};
    if(target!=='workbuddy'){
      const agents=await fileState(join(path,'agents'));
      if(!agents)return conflict;
      if(agents.isSymbolicLink()||!agents.isDirectory())return invalid;
    }
    for(const [name,expected] of files){
      const file=join(path,name),state=await fileState(file);
      if(!state)return conflict;
      if(state.isSymbolicLink()||!state.isFile())return invalid;
      if(state.size>Buffer.byteLength(expected)*2||
        (await readFile(file,'utf8')).replaceAll('\r\n','\n')!==expected.replaceAll('\r\n','\n'))return conflict;
    }
    return {path,status:'unchanged'};
  }catch{return invalid;}
}

// Read-only preflight. Never expose either the template or existing user content.
export async function inspectSkill({target,dir=root,env=process.env}){
  const {path,status}=await skillPlan({target,dir,env});
  return {path,status};
}

async function installSkill({target,env,dir,t,ask,log}){
  const {path:dest,status,files}=await skillPlan({target,dir,env});
  if(!dest)return void log(t('配置目录必须是本机绝对路径。未安装。','The profile must use an absolute local path. Nothing installed.'));
  if(status==='invalid')return void log(t('未安装。请检查程序包、路径权限和目录类型，不支持链接目录或文件。',
    'Not installed. Check the package, permissions and directory types. Linked folders or files are not supported.'));
  log(clientNames[target]+' · '+dest);
  if(status==='unchanged')return 'unchanged';
  if(status==='conflict'){
    log(t('目标已存在，未覆盖。如要更换，请先自行备份并移走该目录。','Destination already exists and was not overwritten. Back up and move it first to replace it.'));
    return;
  }
  log(t('仅为当前用户写入本项目的 Skill。不会修改客户端配置、登录账户或提交任务。',
    'Write this project’s Skill for the current user only. No client configuration changes, sign-in, or jobs.'));
  const answer=await ask(t('确认安装？[是/y，默认否] ','Install? [y/N] '));
  if(!/^(是|yes|y)$/iu.test(answer.trim()))return void log(t('已跳过。','Skipped.'));
  if(!await regularParents(dest,true))return void log(t('安装路径不是普通目录，未继续。','The destination is not a regular directory. Stopped.'));
  // Exclusive creation also protects against two installers racing after confirmation.
  await mkdir(dest);
  if(target!=='workbuddy')await mkdir(join(dest,'agents'));
  for(const [name,content] of files)await writeFile(join(dest,name),content,{flag:'wx'});
  return 'installed';
}

// Called after the command-line installer validates consent and the CLI.
export async function provisionSkill({target,approved,language='zh',dir=root,env=process.env}){
  if(approved!==true||!Object.hasOwn(clientNames,target))throw Error('Skill installation not authorized / 未指定已批准的客户端');
  const messages=[];
  const result=await installSkill({target,env,dir,t:copy(language),ask:async()=>'yes',log:line=>messages.push(line)});
  if(!result)throw Error(messages.at(-1));
  return result;
}

export async function connectAgent({language='zh',rl,log=console.log,dir=root,env=process.env}){
  const t=copy(language),ask=text=>rl.question(text);
  log('\n'+header(t));
  const current=currentAgent(env);
  let pick;
  if(current.target!=='cli'){
    pick=current.target==='codex'?'2':'3';
    log(t('当前助手：','Current agent: ')+clientNames[current.target]+' · Skill + CLI');
  }else{
    log(t('可选接入方式（回车跳过，稍后可双击 Connect-Agent.bat）：',
      'Optional connections. Press Enter to skip or reopen Connect-Agent.bat later.'));
    log(t('  1  使用网页版（查看启动方法）','  1  Web interface (show launch instructions)'));
    // Only examine a client folder after the user actually chooses it.
    log('  2  Codex Skill + CLI');
    log('  3  Claude Code Skill + CLI');
    log(t('  4  其他 Agent · 随包 Skill + CLI，不修改客户端','  4  Other agent · bundled Skill + CLI, no client changes'));
    log(t('  5  高级选项 · MCP 自检和配置示例','  5  Advanced · MCP test and example configuration'));
    log('  6  WorkBuddy Skill + CLI');
    log(t('  7  通用 Skill · 仅记住应用目录（推荐已导入 Skill 的用户）','  7  Portable Skill · remember app folder only (recommended after import)'));
    pick=(await ask(t('选择 [1–7 / 回车跳过]：','Choose [1–7 / Enter to skip]: '))).trim();
  }
  if(pick==='1')return showFirstVideo(language,log);
  if(!/^[2-7]$/u.test(pick)){
    log(t('已跳过助手接入。','Skipped agent connection.'));
    return showFirstVideo(language,log);
  }
  if(pick==='7'){
    const {inspectLocation,rememberLocation}=await import('./app-location.mjs');
    const expected=await inspectLocation(dir,env);
    if(expected.status==='invalid')return log(t('目录记录无法验证，未更改。','Location record cannot be verified. Nothing changed.'));
    log(t('本机应用目录：','App folder: ')+dir);
    log(t('当前用户的路径记录：','User location record: ')+expected.path);
    if(expected.status==='unchanged'){
      log(t('已经记住该目录，无需更改。','Already remembered. Nothing to change.'));
      return showFirstVideo(language,log);
    }
    const replace=expected.status!=='missing';
    if(replace)log(t('原目录：','Previous folder: ')+expected.directory);
    log(t('只保存应用目录，不安装 Skill、不启动服务。','Remember the folder only. No Skill installation or service start.'));
    const question=replace?t('备份原记录并切换到新目录？','Back up the old record and switch folders?'):t('记住该目录？','Remember this folder?');
    if(!/^(是|yes|y)$/iu.test((await ask(question+' [y/N] ')).trim()))return log(t('已跳过。','Skipped.'));
    const result=await rememberLocation({dir,env,expected,approved:true,replace,language});
    if(result.backup)log(t('原记录备份：','Previous record backed up at: ')+result.backup);
    log(t('已记住应用目录。','App folder remembered.'));
    return showFirstVideo(language,log);
  }
  if(pick==='5'){
    const result=await checkMcp(dir);
    if(!result.ok)return log(t('MCP 连接测试失败，可继续使用 CLI。','MCP test failed. You can still use the CLI.')+' ['+result.error+']');
    log(t('本地 MCP 握手成功，可见工具数量：','Local MCP handshake passed. Tools found: ')+result.tools.length);
    log(t('这不代表客户端已连接或模型已就绪。','This does not verify client registration or model readiness.'));
    log(t('MCP stdio 示例；仅供手动合并到受信任的客户端，不要覆盖现有配置：',
      'Example MCP stdio configuration. Merge into a trusted client manually; do not overwrite your existing settings:'));
    log(JSON.stringify(mcpConfig(dir),null,2));
    return log(t('已接入的助手可按你的指令访问本机项目、导入素材和执行任务。','A connected agent can access projects, import media and run jobs at your request.'));
  }
  const result=checkCli(dir);
  if(!result.ok)return log(t('CLI 自检失败，请核对程序包和 Node.js。未安装 Skill。','CLI check failed. Check the package and Node.js. No Skill installed.')+' ['+result.error+']');
  if(pick==='4'){
    const {manual,materials,prompt}=firstVideo(language);
    log(manual);
    log(t('也可把这条消息发给能操作本机的助手：','Or tell an agent with local access:'));
    const guide=join(dir,'skills',packageName,'SKILL.md');
    log(t('请先读「'+guide+'」。','First read “'+guide+'”. ')+prompt);
    return log(materials);
  }
  const target={'2':'codex','3':'claude','6':'workbuddy'}[pick];
  const installed=await installSkill({target,env,dir,t,ask,log});
  if(!installed)return;
  if(installed==='unchanged')log(t('已安装相同的 Skill，无需重复安装。','The same Skill is already installed.'));
  else log(t('已写入 Skill。移动安装目录后需要重新连接。','Skill written. Reconnect if you move the installation folder.'));
  log(t('安装完成不代表客户端已加载。如未识别，请重新打开助手。','Installed files do not confirm the client has loaded the Skill. If needed, reopen your agent.'));
  showFirstVideo(language,log);
}

async function main(){
  const args=process.argv.slice(2),index=args.indexOf('--language');
  let lang=process.env.AVATAR_SETUP_LANGUAGE;
  if(!lang)try{lang=JSON.parse(await readFile(join(root,'avatar-studio.local.json'),'utf8')).uiLanguage;}catch{}
  if(index!==-1)lang=args.splice(index,2)[1];
  if(index!==-1&&!['zh','en'].includes(lang)||args.length>1||args.length&& !['--config','--check'].includes(args[0])){
    console.error('Usage / 用法: node connect-agent.mjs [--language zh|en] [--check|--config]');process.exitCode=2;return;
  }
  if(args[0]==='--config'){console.log(JSON.stringify(mcpConfig(root),null,2));return;}
  if(args[0]==='--check'){
    const result=await checkMcp();
    console.log(JSON.stringify(result));if(!result.ok)process.exitCode=1;return;
  }
  if(!process.stdin.isTTY){
    console.error(copy(lang)('请在终端中运行，或指定 --check 或 --config。','Run in a terminal or use --check or --config.'));process.exitCode=2;return;
  }
  const rl=createInterface({input:process.stdin,output:process.stdout});
  try{
    if(!['zh','en'].includes(lang))lang=(await rl.question('1 中文 / 2 English [1]: ')).trim()==='2'?'en':'zh';
    await connectAgent({language:lang,rl});
  }catch(error){
    console.error(copy(lang)('未能完成连接。请检查目录权限、安装文件和已存在的 Skill。','Connection failed. Check permissions, package files and existing Skills.')+' ['+(error.code||'error')+']');
    process.exitCode=1;
  }finally{rl.close();}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
