// User-scoped opt-in connector. No client configuration edits or client launches.
import {spawn,spawnSync} from 'node:child_process';
import {statSync} from 'node:fs';
import {lstat,mkdir,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {delimiter,isAbsolute,join,resolve} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {fileURLToPath} from 'node:url';

const root=import.meta.dirname;
const packageName='avatar-studio';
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
  const custom=id==='codex'?env.CODEX_HOME:env.CLAUDE_CONFIG_DIR;
  const base=custom||join(env.USERPROFILE||homedir(),'.'+id);
  return localPath(base)?resolve(base):null;
}
function clientInfo(id,env){
  const profile=profilePath(id,env);
  const found=(env.PATH||'').split(delimiter).map(p=>p.replace(/^"|"$/gu,'')).filter(localPath)
    .some(dir=>['.exe','.cmd','.bat',''].some(suffix=>usable(join(dir,id+suffix))));
  return {id,name:id==='codex'?'Codex':'Claude Code',found,profile,configured:!!profile&&usable(profile,true)};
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

async function installSkill({client,dir,t,ask,log,reuse=false}){
  if(!client.profile)return log(t('配置目录必须是本机绝对路径。未安装。','The profile must use an absolute local path. Nothing installed.'));
  const base=client.profile,skills=join(base,'skills'),dest=join(skills,packageName);
  const source=join(dir,'skills',packageName);
  // Keep copied instructions narrowly scoped. Do not copy user data or bundled scripts.
  const [body,metadata]=await Promise.all([readFile(join(source,'SKILL.md'),'utf8'),readFile(join(source,'agents','openai.yaml'))]);
  const cli=command(dir);
  if(!body.includes('@@STUDIO_CLI@@')||/[\r\n\x60]/u.test(cli)||!usable(join(dir,'agent.mjs'))){
    return log(t('安装目录或 Skill 模板不可用。请核对完整程序包及目录名。','Check the package, Skill template, and installation folder name.'));
  }
  log(t('仅为当前用户安装本项目的 Skill：','Install only this project’s Skill for the current user:'));
  log(dest);
  log('PowerShell: '+cli+' help');
  const filled=body.replaceAll('@@STUDIO_CLI@@',()=>cli);
  if(await fileState(dest)){
    if(reuse){
      const dirs=[base,skills,dest,join(dest,'agents')];
      const files=[join(dest,'SKILL.md'),join(dest,'agents','openai.yaml')];
      const states=await Promise.all([...dirs,...files].map(fileState));
      if(states.every((s,i)=>s&&!s.isSymbolicLink()&&(i<dirs.length?s.isDirectory():s.isFile()))&&
        states.at(-2).size===Buffer.byteLength(filled)&&states.at(-1).size===metadata.length&&
        await readFile(files[0],'utf8')===filled&&(await readFile(files[1])).equals(metadata))return 'unchanged';
    }
    log(t('目标已存在，未覆盖。如要更换，请先自行备份并移走该目录。','Destination already exists and was not overwritten. Back up and move it first to replace it.'));
    return;
  }
  log(t('安装后该助手可读取使用说明。不会修改客户端配置、登录账户或提交任务。','The assistant can read the instructions. No client configuration changes, sign-in, or jobs.'));
  const answer=await ask(t('确认安装？[是/y，默认否] ','Install? [y/N] '));
  if(!/^(是|yes|y)$/iu.test(answer.trim()))return log(t('已跳过。','Skipped.'));
  for(const path of [base,skills]){
    const state=await fileState(path);
    if(state&&(!state.isDirectory()||state.isSymbolicLink())){
      return log(t('安装路径不是普通目录，未继续。','The destination is not a regular directory. Stopped.'));
    }
    if(!state)await mkdir(path,{recursive:path===base});
  }
  // Exclusive creation also protects against two installers racing after confirmation.
  await mkdir(dest);
  await mkdir(join(dest,'agents'));
  await writeFile(join(dest,'agents','openai.yaml'),metadata,{flag:'wx'});
  await writeFile(join(dest,'SKILL.md'),filled,{flag:'wx'});
  log(t('已安装。请重新打开客户端或新建对话。移动安装目录后需要重新连接。','Installed. Reopen the client or start a new chat. Reconnect if you move the installation folder.'));
  return true;
}

// Called after the command-line installer validates consent and the CLI.
export async function provisionSkill({target,approved,language='zh',dir=root,env=process.env}){
  if(approved!==true||!['codex','claude'].includes(target))throw Error('Skill installation not authorized / 未指定已批准的客户端');
  const messages=[];
  const result=await installSkill({client:clientInfo(target,env),dir,t:copy(language),ask:async()=>'yes',
    log:line=>messages.push(line),reuse:true});
  if(!result)throw Error(messages.at(-1));
  return result===true?'installed':result;
}

export async function connectAgent({language='zh',rl,log=console.log,dir=root,env=process.env}){
  const t=copy(language),ask=text=>rl.question(text);
  log('\n'+header(t));
  const current=currentAgent(env);
  let pick;
  if(current.target!=='cli'){
    pick=current.target==='codex'?'2':'3';
    log(t('当前助手：','Current agent: ')+clientInfo(current.target,env).name+' · Skill + CLI');
  }else{
    log(t('可选接入方式（回车跳过，稍后可双击 Connect-Agent.bat）：',
      'Optional connections. Press Enter to skip or reopen Connect-Agent.bat later.'));
    log(t('  1  使用网页版（查看启动方法）','  1  Web interface (show launch instructions)'));
    for(const [i,id] of ['codex','claude'].entries()){
      const client=clientInfo(id,env);
      const status=client.found?t('找到命令','on PATH'):client.configured?t('有配置目录','profile found'):t('未检测到，可稍后安装客户端','not detected; client can be installed later');
      log('  '+(i+2)+'  '+client.name+' Skill + CLI · '+status);
    }
    log(t('  4  其他 Agent · 随包 Skill + CLI，不修改客户端','  4  Other agent · bundled Skill + CLI, no client changes'));
    log(t('  5  高级选项 · MCP 自检和配置示例','  5  Advanced · MCP test and example configuration'));
    pick=(await ask(t('选择 [1–5 / 回车跳过]：','Choose [1–5 / Enter to skip]: '))).trim();
  }
  if(pick==='1')return log(t('双击 Start-Bubu-AI-Avatar.bat。点击左上角作者签名，可查看介绍和本地教程（如已提供）。',
    'Double-click Start-Bubu-AI-Avatar.bat. Click the signature at top left for credits and the local tutorial, if available.'));
  if(!/^[2-5]$/u.test(pick))return log(t('已跳过。','Skipped.'));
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
    log(t('把这条消息发给能执行本机命令的 Agent：','Send this to an agent that can run local commands:'));
    const guide=join(dir,'skills',packageName,'SKILL.md');
    log(t('请读 '+guide+'，用 Bubu AI Avatar 帮我规划一条数字人视频，先不生成。',
      'Read '+guide+' and use Bubu AI Avatar to plan a presenter video. Do not render yet.'));
    log(t('本机 PowerShell 示例：','Local PowerShell example:'));
    return log(command(dir)+' help');
  }
  const installed=await installSkill({client:clientInfo(pick==='2'?'codex':'claude',env),dir,t,ask,log,reuse:true});
  if(!installed)return;
  if(installed==='unchanged')log(t('已安装相同的 Skill，无需重复安装。','The same Skill is already installed.'));
  log(t('试试说：“用 Bubu AI Avatar 帮我做一条数字人视频，先给我看分镜。”',
    'Try: “Use Bubu AI Avatar to make a presenter video. Show me the storyboard first.”'));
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
