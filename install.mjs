// Windows agent-first installer. No shell evaluation, package downloads or browser.
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {isAbsolute,join,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';

const self=fileURLToPath(import.meta.url), root=fileURLToPath(new URL('.',import.meta.url));
const args=process.argv.slice(2);
let language='zh',target='',url='',approved=false,checkFor='',replace=false;
const clients=['codex','claude','workbuddy'];
const tr=(zh,en)=>language==='en'?en:zh;
const usage='node install.mjs [--check [--for portable|codex|claude|workbuddy|cli] | portable --yes | auto --yes | codex --yes | claude --yes | workbuddy --yes | cli --yes | mcp --yes] [--replace-location (portable only)] [--language zh|en] [--comfy-url http://127.0.0.1:8188]';
const write=doc=>console.log(JSON.stringify({language,...doc},null,2));
function invalid(){throw Object.assign(Error(usage),{exit:2});}
function parse(){
  const seen=new Set();
  for(let i=0;i<args.length;i++){
    const key=args[i];
    if(seen.has(key))invalid();
    seen.add(key);
    if(key==='--language'){
      const value=args[++i]; if(!['zh','en'].includes(value))invalid(); language=value;
    }else if(key==='--for'){
      checkFor=args[++i];if(![...clients,'cli','portable'].includes(checkFor))invalid();
    }else if(key==='--replace-location'){
      replace=true;
    }else if(key==='--comfy-url'){
      const match=/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})\/?$/iu.exec(args[++i]);
      if(!match||!Number(match[2])||Number(match[2])>65535)invalid();
      url='http://'+match[1].toLowerCase()+':'+Number(match[2]);
    }else if(key==='--yes')approved=true;
    else if(!target&&['--check','portable','auto','cli',...clients,'mcp'].includes(key))target=key;
    else invalid();
  }
  if(checkFor&&target!=='--check')invalid();
  if(replace&&(checkFor||target)!=='portable')invalid();
  target||='--check';
  if(approved===(target==='--check'))invalid();
}
const good=(version,path)=>{
  const [major,minor]=version.split('.').map(Number);
  return (major>22||major===22&&minor>=19)&&!/WindowsApps.+OpenAI[.]Codex/i.test(path);
};
function independentNode(){
  if(good(process.versions.node,process.execPath))return true;
  const env=process.env;
  const paths=[env.AVATAR_NODE_EXE,...[env.ProgramW6432,env.ProgramFiles].filter(Boolean).map(p=>join(p,'nodejs','node.exe')),
    env.LOCALAPPDATA&&join(env.LOCALAPPDATA,'Programs','nodejs','node.exe'),
    env.LOCALAPPDATA&&join(env.LOCALAPPDATA,'Microsoft','WinGet','Links','node.exe'),
    ...(env.PATH||'').split(delimiter).filter(Boolean).map(p=>join(p,'node.exe'))];
  for(const path of new Set(paths)){
    if(!path||!isAbsolute(path)||/^[/\\]{2}/.test(path)||!good('22.19',path)||!existsSync(path))continue;
    const result=spawnSync(path,['-p','JSON.stringify([process.versions.node,process.execPath])'],{encoding:'utf8',timeout:4000,windowsHide:true});
    if(result.status!==0)continue;
    try{if(!good(...JSON.parse(result.stdout)))continue;}catch{continue;}
    const rerun=spawnSync(path,[self,...args],{stdio:'inherit',windowsHide:true});
    process.exitCode=rerun.status??1;return false;
  }
  throw Error(tr('需要独立 Node.js 22.19+。可运行 Setup-Bubu-AI-Avatar.bat。','Standalone Node.js 22.19+ required. Run Setup-Bubu-AI-Avatar.bat.'));
}
function run(file,argv,parseJson=true){
  const result=spawnSync(process.execPath,[join(root,file),...argv],{cwd:root,windowsHide:true,encoding:'utf8',timeout:180000,maxBuffer:4*1024*1024});
  if(result.status!==0){
    let detail;
    if(file==='agent.mjs')try{detail=JSON.parse(result.stdout);}catch{}
    const reason=detail?.error||result.error?.code||tr('检查失败，请检查配置或执行首次向导。','Failed. Check configuration or use the setup wizard.');
    throw Object.assign(Error(file+' '+argv[0]+': '+reason),{errorId:detail?.errorId});
  }
  if(!parseJson)return;
  try{return JSON.parse(result.stdout);}catch{throw Error(file+tr(' 未返回有效 JSON。',' did not return valid JSON.'));}
}
const state={gpuTest:'not-run',clientLoad:'not-tested'};
function verifySource(){
  state.stage='source';
  const required=['INSTALL.md','studio.cmd','install.mjs','agent.mjs','connect-agent.mjs','setup-windows.mjs','skills/avatar-studio/SKILL.md'];
  if((checkFor||target)==='portable')required.push('app-location.mjs','skills/avatar-studio/scripts/locate.mjs','skills/avatar-studio/references/production.md');
  const missing=required.filter(name=>{
    const item=statSync(join(root,name),{throwIfNoEntry:false});
    return !item?.isFile()||!item.size;
  });
  state.source={directory:root,missing};
  if(missing.length){
    state.next=tr('请找包含完整程序的原目录，或重新解压官方 ZIP 到空目录。','Locate the complete app folder or extract the official ZIP into a new folder.');
    throw Error(tr('安装文件缺失或为空，未执行接入。','Required files missing or empty. Connection not attempted.'));
  }
}
const invoke=cmd=>run('agent.mjs',[cmd,JSON.stringify({ui:language})]);
function workspace(){
  state.stage='workspace';
  try{
    const info=invoke('doctor');
    if(typeof info.running!=='boolean')throw Error(tr('无法核实应用实例。','Cannot verify this installation.'));
    const {running,queueReady,next,clientVersion,serverVersion}=info;
    state.connection={running,queueReady,next,clientVersion,serverVersion};
    if(running&&clientVersion&&clientVersion!==serverVersion)
      state.warning=tr('运行版本与文件版本不同或未知。请先核对 capabilities，不要自动重启。','Service version differs or is unknown. Check capabilities; do not restart automatically.');
    return state.connection;
  }catch(error){
    delete state.connection;
    state.next=error.errorId==='other-workspace'?
      tr('请回到原来启动应用的文件夹重新检查。不知道位置就询问用户，不要重复安装、换端口或停服务。',
        'Check again in the original app folder. Ask for its location if needed. Do not reinstall, switch ports or stop services.'):
      tr('请先核实本机服务状态和安装目录，不要重复安装或停止服务。','Verify the service and app folder before continuing. Do not reinstall or stop services.');
    throw error;
  }
}
async function main(){
  if(args.length===1&&args[0]==='--help')return write({usage,help:'已装通用 Skill：先 --check --for portable。经确认后 portable --yes 记住应用目录，不写客户端。 / For an imported Skill use --check --for portable. With consent portable --yes remembers this app without changing the client. See INSTALL.md'});
  parse();
  if(!independentNode())return;
  state.mode=approved?'connect':'check';
  verifySource();
  const {checkCli,checkMcp,currentAgent,inspectSkill,provisionSkill}=await import('./connect-agent.mjs');
  state.stage='config';
  const config=join(root,'avatar-studio.local.json');
  const installed=existsSync(config);
  let saved;
  if(installed)try{saved=JSON.parse(readFileSync(config,'utf8'));}catch{throw Error(tr('本机配置损坏，未覆盖。','Invalid local configuration. Not overwritten.'));}
  if(!args.includes('--language')&&saved?.uiLanguage==='en')language='en';
  const setup=(option,endpoint)=>run('setup-windows.mjs',[option,
    ...existsSync(join(root,'setup-language.mjs'))?['-Language',language]:[],
    ...endpoint?['-ComfyUrl',endpoint]:[]],option==='-CheckOnly');
  state.config=installed?'existing':'missing';
  state.node=process.execPath;
  const explicit=checkFor||(approved&&target!=='auto'?target:'');
  state.agent=explicit?{target:explicit,reason:'explicit'}:currentAgent();
  if(target==='auto')target=state.agent.target;
  if(approved)state.target=target;
  state.stage='tools';
  if(target==='mcp'){
    state.mcp=await checkMcp();
    if(!state.mcp.ok)throw Error(tr('本机 MCP 工具检查失败。仍可选择 Skill + CLI。','Local MCP check failed. Skill + CLI remains an option.'));
  }else{
    state.cli=checkCli();
    if(!state.cli.ok)throw Error(tr('本机 CLI 自检失败。请核对程序包和 Node.js。','Local CLI check failed. Check the package and Node.js.'));
  }
  const before=workspace();
  const portable=state.agent.target==='portable';
  let locationTools;
  if(portable){
    state.stage='location';
    locationTools=await import('./app-location.mjs');
    const location=state.location=await locationTools.inspectLocation(root);
    if(location.status==='invalid'){
      state.next=tr('请核对本机路径记录；可改用 --check --for cli，不保存目录。','Check the local record or use --check --for cli without remembering this folder.');
      throw Error(tr('无法验证应用位置记录，不会覆盖。','Cannot verify the saved app location. It will not be overwritten.'));
    }
    if(!replace&&['conflict','stale'].includes(location.status)){
      state.next=tr('先核实原目录。只有同意改用此目录时，才在预检和接入命令都加 --replace-location。','Verify the original folder first. Only after agreeing to switch, add --replace-location to both inspection and connection.');
      throw Error(tr('已记录的目录不同或已失效，未更改。','The saved folder differs or is no longer valid. Nothing changed.'));
    }
  }
  if(clients.includes(state.agent.target)){
    state.stage='skill-check';
    const skill=await inspectSkill({target:state.agent.target});
    state.agent.skillPath=skill.path;
    state.agent.skillStatus=skill.status;
    if(['invalid','conflict'].includes(skill.status)){
      state.next=tr('请核对已有 Skill 指向的应用。保留原文件；不写 Skill 时可改用 --check --for cli。','Check the existing Skill and app location. Keep existing files; use --check --for cli for a client-free check.');
      throw Error(skill.status==='conflict'?tr('已有同名 Skill 内容不同，未覆盖。','Existing Skill differs and was not overwritten.'):
        tr('无法安全使用这个 Skill 路径。','This Skill path cannot be used safely.'));
    }
  }
  state.stage='environment';
  const probe=setup('-CheckOnly',url);
  const api=probe.comfy, endpoints=api.reachable.map(x=>x.url);
  const ambiguous=!api.chosen&&endpoints.length>1&&!api.requested;
  state.comfy={selected:api.chosen?.url||null,reachable:endpoints,ambiguous};
  state.readiness=probe.readiness?.rows??null;
  // Separate optional, individually approved downloads from connection actions.
  if(probe.pdf?.ready===false){
    const distribution=existsSync(join(root,'setup-language.mjs'));
    state.recommendations=[{component:'pdf',requiresConsent:true,blocking:false,
      missing:probe.pdf.missing??[...(!probe.pdf.canRender?['pdfinfo','pdftoppm']:[]),...(!probe.pdf.canExtractText?['pdftotext']:[])],
      source:'WinGet: oschwartz10612.Poppler',
      message:tr('建议首次配置时单独询问是否安装 PDF 页面和文字工具。跳过不影响口播或基础 PPTX，旧版 PPT 转换按需配置。',
        'Offer PDF pages and text tools separately at first setup. Skipping is fine for presenter videos and basic PPTX. Legacy PPT conversion is on demand.'),
      afterApproval:distribution?['node','setup-windows.mjs','-InstallComponents','pdf','-ConfirmInstall','-Language',language]:
        ['winget','install','--id','oschwartz10612.Poppler','--exact','--source','winget','--no-upgrade']}];
  }
  if(ambiguous&&!before.running)throw Error(tr('发现多个 ComfyUI，请用 --comfy-url 指定。','Multiple ComfyUI servers found. Specify --comfy-url.'));
  if(installed&&url&&url!==saved.variables?.AVATAR_COMFY_URL)
    throw Error(tr('已有配置不会被覆盖。请用首次配置向导修改地址，再重试。','Existing configuration preserved. Change the address in the setup wizard first.'));
  if(!installed&&before.running){
    if(url)throw Error(tr('应用运行时无法通过接入命令切换地址。','Cannot switch servers during a live connection.'));
    state.config='running-without-save';
  }
  if(!approved){
    const actions=[...(!installed&&!before.running?['save-config']:[]),...(!before.running?['start']:[]),
      ...(state.agent.skillStatus==='missing'?['write-skill']:[])];
    if(portable&&state.location.status!=='unchanged')actions.push(state.location.status==='missing'?'remember-location':'replace-location');
    return write({ok:true,...state,stage:'checked',actions,note:tr('只读检查完毕。actions 是待批准的操作，未执行。尚未验证助手加载和出片。','Read-only check complete. No proposed actions performed. Skill loading and generation are untested.')});
  }
  if(!installed&&!before.running){
    state.stage='save-config';
    setup('-SaveDetected',url||api.chosen?.url);
    if(!existsSync(config))throw Error(tr('未保存配置。','Configuration was not saved.'));
    state.config='created';
  }
  state.stage='start';
  state.start=before.running?{running:true,reused:true}:invoke('start');
  const after=workspace();
  if(state.start.running!==true||after.running!==true)throw Error(tr('无法确认布布 AI 数字人已启动。','Could not confirm that Bubu AI Avatar is running.'));
  if(portable){
    state.stage='remember-location';
    state.location=await locationTools.rememberLocation({dir:root,expected:state.location,approved,replace,language});
    state.next=tr('在新对话中用通用 Skill 只读核对目录并调用 doctor。未安装或修改任何客户端 Skill。','In a new chat use the portable Skill to verify the folder and run doctor. No client Skill was installed or modified.');
  }else if(clients.includes(target)){
    state.stage='write-skill';
    state.skill=await provisionSkill({target,approved,language});
    state.agent.skillStatus=state.skill;
    state.next=tr('请在当前助手新对话中要求用 Bubu AI Avatar Skill 只读核实应用目录和连接，不生成。','In a fresh client chat, ask the Bubu AI Avatar Skill to check the app folder and connection without rendering.');
  }else if(target==='mcp'){
    state.stage='client-config';
    state.clientConfig=run('connect-agent.mjs',['--config']);
    state.next=tr('请手动合并 clientConfig，未改写客户端。','Merge clientConfig manually. No client settings changed.');
  }else state.next=tr('使用随包 skills/avatar-studio/SKILL.md 和 node agent.mjs，无需注册 MCP。','Use the bundled skills/avatar-studio/SKILL.md and node agent.mjs. No MCP registration required.');
  write({ok:true,...state,stage:'connected',note:tr('已连接本机应用，尚未验证客户端加载或模型出片。','Connected to Bubu AI Avatar locally. Client loading and generation not tested.')});
}
try{await main();}catch(error){
  write({ok:false,...state,error:error.message,errorId:error.errorId});process.exitCode=error.exit||1;
}
