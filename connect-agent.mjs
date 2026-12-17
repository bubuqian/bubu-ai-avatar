// User-scoped opt-in connector. No client configuration edits or client launches.
import {spawn} from 'node:child_process';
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
function clientInfo(id,env){
  const custom=id==='codex'?env.CODEX_HOME:env.CLAUDE_CONFIG_DIR;
  const base=custom||join(env.USERPROFILE||homedir(),'.'+id);
  const found=(env.PATH||'').split(delimiter).map(p=>p.replace(/^"|"$/gu,'')).filter(localPath)
    .some(dir=>['.exe','.cmd','.bat',''].some(suffix=>usable(join(dir,id+suffix))));
  return {id,name:id==='codex'?'Codex':'Claude Code',found,profile:localPath(base)?resolve(base):null,
    configured:localPath(base)&&usable(base,true)};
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

// Called after the command-line installer validates consent and the MCP catalogue.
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
  log(t('使用方式（可选，直接回车跳过；以后可双击 Connect-Agent.bat）：',
    'How would you like to work? Press Enter to skip. Reopen via Connect-Agent.bat anytime.'));
  log(t('  1  使用网页版（查看启动方法）','  1  Web interface (show launch instructions)'));
  const clients=['codex','claude'].map(id=>clientInfo(id,env));
  for(const [i,client] of clients.entries()){
    const status=client.found?t('找到命令','on PATH'):client.configured?t('有配置目录','profile found'):t('未检测到，可稍后安装客户端','not detected; client can be installed later');
    log('  '+(i+2)+'  '+client.name+' Skill · '+status);
  }
  log(t('  4  其他 Agent · 查看 CLI 命令及 MCP 配置','  4  Other agent · CLI command and MCP settings'));
  log(t('  5  仅测试 MCP 连接（不启动生成）','  5  Test the MCP connection only (no generation)'));
  const pick=(await ask(t('选择 [1–5 / 回车跳过]：','Choose [1–5 / Enter to skip]: '))).trim();
  if(pick==='1')return log(t('双击 Start-Bubu-AI-Avatar.bat。点击左上角作者签名，可查看介绍和本地教程（如已提供）。',
    'Double-click Start-Bubu-AI-Avatar.bat. Click the signature at top left for credits and the local tutorial, if available.'));
  if(!/^[2-5]$/u.test(pick))return log(t('已跳过。','Skipped.'));
  if(pick==='4'){
    log(t('本机 PowerShell 示例：','Local PowerShell example:'));
    log(command(dir)+' help');
    log(t('MCP stdio 示例；仅供手动合并到受信任的客户端，不要覆盖现有配置：',
      'Example MCP stdio configuration. Merge into a trusted client manually; do not overwrite your existing settings:'));
    log(JSON.stringify(mcpConfig(dir),null,2));
    log(t('已接入的助手可按你的指令访问本机项目、导入素材和执行任务。','A connected agent can access projects, import media and run jobs at your request.'));
  }
  const result=await checkMcp(dir);
  if(!result.ok)return log(t('MCP 连接测试失败，请核对程序包和 Node.js。未安装 Skill。','MCP connection test failed. Check the package and Node.js. No Skill installed.')+' ['+result.error+']');
  log(t('本地 MCP 握手成功，可见工具数量：','Local MCP handshake passed. Tools found: ')+result.tools.length);
  log(t('这不代表客户端已连接或模型已就绪。','This does not verify client registration or model readiness.'));
  if(pick==='5')return;
  if(pick!=='4'){
    const installed=await installSkill({client:clients[Number(pick)-2],dir,t,ask,log});
    if(installed!==true)return;
  }
  log(t('需要时，可在本机 PowerShell 启动布布 AI 数字人而不打开网页：','If needed, start Bubu AI Avatar without opening the web interface in local PowerShell:'));
  log(command(dir)+' start');
  log(command(dir)+' doctor');
  log(t('连接后可以这样问：“检查布布 AI 数字人，帮我选制作模板，先不要生成。”',
    'Once connected, try: “Check Bubu AI Avatar and suggest a template. Do not render anything yet.”'));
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
