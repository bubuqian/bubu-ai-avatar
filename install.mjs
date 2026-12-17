// Windows agent-first installer. No shell evaluation, package downloads or browser.
import {spawnSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {isAbsolute,join,delimiter} from 'node:path';
import {fileURLToPath} from 'node:url';

const self=fileURLToPath(import.meta.url), root=fileURLToPath(new URL('.',import.meta.url));
const args=process.argv.slice(2);
let language='zh',target='',url='',approved=false;
const tr=(zh,en)=>language==='en'?en:zh;
const usage='node install.mjs [--check | auto --yes | codex --yes | claude --yes | cli --yes | mcp --yes] [--language zh|en] [--comfy-url http://127.0.0.1:8188]';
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
    }else if(key==='--comfy-url'){
      const match=/^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})\/?$/iu.exec(args[++i]);
      if(!match||!Number(match[2])||Number(match[2])>65535)invalid();
      url='http://'+match[1].toLowerCase()+':'+Number(match[2]);
    }else if(key==='--yes')approved=true;
    else if(!target&&['--check','auto','cli','codex','claude','mcp'].includes(key))target=key;
    else invalid();
  }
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
    let detail='';
    if(file==='agent.mjs')try{detail=JSON.parse(result.stdout).error||'';}catch{}
    throw Error(file+' '+argv[0]+': '+(detail||result.error?.code||tr('检查失败，请检查配置或执行首次向导。','Failed. Check configuration or use the setup wizard.')));
  }
  if(!parseJson)return;
  try{return JSON.parse(result.stdout);}catch{throw Error(file+tr(' 未返回有效 JSON。',' did not return valid JSON.'));}
}
const state={gpuTest:'not-run'};
async function main(){
  if(args.length===1&&args[0]==='--help')return write({usage,help:'默认只检查。auto 接入当前助手，无法判断时仅用 CLI。MCP 可选。 / Read-only by default. auto uses the current agent or falls back to CLI. MCP is optional. See INSTALL.md'});
  parse();
  if(!independentNode())return;
  const {checkCli,checkMcp,currentAgent,provisionSkill}=await import('./connect-agent.mjs');
  const config=join(root,'avatar-studio.local.json');
  const installed=existsSync(config);
  let saved;
  if(installed)try{saved=JSON.parse(readFileSync(config,'utf8'));}catch{throw Error(tr('本机配置损坏，未覆盖。','Invalid local configuration. Not overwritten.'));}
  if(!args.includes('--language')&&saved?.uiLanguage==='en')language='en';
  const setup=(option,endpoint)=>run('setup-windows.mjs',[option,
    ...existsSync(join(root,'setup-language.mjs'))?['-Language',language]:[],
    ...endpoint?['-ComfyUrl',endpoint]:[]],option==='-CheckOnly');
  state.config=installed?'existing':'missing';
  const probe=setup('-CheckOnly',url);
  const api=probe.comfy, endpoints=api.reachable.map(x=>x.url);
  const ambiguous=!api.chosen&&endpoints.length>1&&!api.requested;
  state.comfy={selected:api.chosen?.url||null,reachable:endpoints,ambiguous};
  state.readiness=probe.readiness?.rows??null;
  state.node=process.execPath;
  state.agent=currentAgent();
  if(target==='auto')target=state.agent.target;
  if(target==='mcp'){
    state.mcp=await checkMcp();
    if(!state.mcp.ok)throw Error(tr('本机 MCP 工具检查失败。仍可选择 Skill + CLI。','Local MCP check failed. Skill + CLI remains an option.'));
  }else{
    state.cli=checkCli();
    if(!state.cli.ok)throw Error(tr('本机 CLI 自检失败。请核对程序包和 Node.js。','Local CLI check failed. Check the package and Node.js.'));
  }
  if(!approved)return write({ok:true,...state,mode:'check',note:tr('只检查，未启动、保存或接入。','Inspection only. No server start, configuration or connection.')});
  if(ambiguous)throw Error(tr('发现多个 ComfyUI，请用 --comfy-url 指定。','Multiple ComfyUI servers found. Specify --comfy-url.'));
  if(installed&&url&&url!==saved.variables?.AVATAR_COMFY_URL)
    throw Error(tr('已有配置不会被覆盖。请用首次配置向导修改地址，再重试。','Existing configuration preserved. Change the address in the setup wizard first.'));
  const invoke=cmd=>run('agent.mjs',[cmd,JSON.stringify({ui:language})]);
  const before=invoke('doctor'); // refuses another installation on the same port
  if(typeof before.running!=='boolean')throw Error(tr('无法核实布布 AI 数字人实例。','Cannot verify this installation.'));
  if(!installed&&before.running){
    if(url)throw Error(tr('应用运行时无法通过接入命令切换地址。','Cannot switch servers during a live connection.'));
    state.config='running-without-save';
  }else if(!installed){
    setup('-SaveDetected',url||api.chosen?.url);
    if(!existsSync(config))throw Error(tr('未保存配置。','Configuration was not saved.'));
    state.config='created';
  }
  state.target=target;
  state.start=invoke('start');
  const after=invoke('doctor');
  if(state.start.running!==true||after.running!==true)throw Error(tr('无法确认布布 AI 数字人已启动。','Could not confirm that Bubu AI Avatar is running.'));
  state.connection={running:after.running,queueReady:after.queueReady,next:after.next};
  if(target==='codex'||target==='claude'){
    state.skill=await provisionSkill({target,approved,language});
    state.next=tr('可在当前对话直接读随包 Skill。新对话试试：“用 Bubu AI Avatar 帮我做一条数字人视频。”','Use the bundled Skill in this chat. In a new chat, try “Use Bubu AI Avatar to make a presenter video.”');
  }else if(target==='mcp'){
    state.clientConfig=run('connect-agent.mjs',['--config']);
    state.next=tr('请手动合并 clientConfig，未改写客户端。','Merge clientConfig manually. No client settings changed.');
  }else state.next=tr('使用随包 skills/avatar-studio/SKILL.md 和 node agent.mjs，无需注册 MCP。','Use the bundled skills/avatar-studio/SKILL.md and node agent.mjs. No MCP registration required.');
  write({ok:true,...state,note:tr('已连接本机的布布 AI 数字人，尚未验证客户端加载或模型出片。','Connected to Bubu AI Avatar locally. Client registration and generation not tested.')});
}
try{await main();}catch(error){
  write({ok:false,...state,error:error.message});process.exitCode=error.exit||1;
}
