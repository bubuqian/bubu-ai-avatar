import {uiLanguage} from './ui-language.js';
import {RELEASE_VERSION} from './guide.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const version=v=>typeof v==='string'&&/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]{1,40})?$/u.test(v)?'v'+v:'—';
const path='/api/studio/service';
const issueText={
  streaming:['有未结束的媒体传输。请关闭或移出预览，等下载完成后刷新状态。','A media transfer is active. Close the preview or leave it, wait for downloads to finish and refresh status.'],
  foreign:['此端口已切换到其他工作目录。请关闭旧页面，从原工作目录重新打开工作室。','This port now belongs to another workspace. Close this tab and reopen Studio from the original folder.'],
  busy:['请等当前任务或保存完成后再试。','Let the current job or save finish, then retry.'],
  queued:['请先在「运行中心」检查、完成或取消排队的任务。','Review, finish or cancel pending jobs in Operations first.'],
  broken:['无法核实队列，请先在「运行中心」检查。','Could not verify the queue. Review Operations first.'],
  closing:['正在关闭，不再接受新请求。','Studio is shutting down.'],
  comfyBusy:['ComfyUI 队列有任务，稍后再试。不会中断共享队列。','ComfyUI is busy. Try later; the shared queue will not be interrupted.'],
  queueUnknown:['暂时无法核验 ComfyUI 队列，请检查连接并重试。','Cannot verify the ComfyUI queue. Check the connection and retry.'],
  manual:['请先确认空闲，关闭启动窗口后重新运行 Start-Bubu-AI-Avatar.bat。','When idle, close the launch window and run Start-Bubu-AI-Avatar.bat again.'],
  forbidden:['服务可能已重启。刷新状态再试。','Studio may have restarted. Refresh status and try again.'],
  save:['未能确认保存。请先检查项目状态，没有关闭服务。','Save not confirmed. Check the project. Studio was not closed.'],
  offline:['无法连接工作室。检查启动窗口或双击 Start-Bubu-AI-Avatar.bat，再刷新状态。','Studio is unreachable. Check the launcher or run Start-Bubu-AI-Avatar.bat, then refresh status.']
};
function node(tag,text='',cls=''){
  const el=document.createElement(tag);
  if(text)el.textContent=text;
  if(cls)el.className=cls;
  return el;
}
function button(id,label,click,css='secondary'){
  const el=node('button',label,css);
  el.type='button';el.id='service-'+id;el.onclick=click;
  return el;
}
const failed=issue=>Object.assign(Error(),{issue});
async function request(action,token,instance){
  const response=await fetch(path,{method:action?'POST':'GET',redirect:'error',cache:'no-store',
    signal:AbortSignal.timeout(action==='motion'?120000:action?18000:4000),
    ...(action?{headers:{'Content-Type':'application/json','X-Bubu-Service':token,'X-Bubu-Instance':instance},
      body:JSON.stringify({action,confirm:action})}:{})});
  const result=await response.json();
  if(!response.ok)throw failed(result.issue);
  if(!action&&!result.token)throw failed('offline');
  return result;
}
// Construct the copyable report from a fixed list, not from raw API responses.
// Never include the process nonce, IDs, names, paths, addresses or error text.
export function safeReport(info,backend){
  return {product:'Bubu AI Avatar',page:version(RELEASE_VERSION),running:version(info?.version),
    installed:version(info?.disk),node:version(info?.node),studio:!info?'unreachable':info.broken?'queue-error':
      info.busy?'busy':info.pendingCount?'pending':'idle',
    comfy:['busy','idle','offline'].includes(backend)?backend:'unknown',
    motion:!info?'unknown':info.studioMotionVerified?'verified':info.studioMotion?'detected':'unavailable'};
}
export function mountService({flush,locked,health,entry,serviceVersion,serviceInstance,imageSetup}){
  const css=node('link');css.rel='stylesheet';css.href='/service-center.css';document.head.append(css);
  const dialog=node('dialog');dialog.id='studio-service';
  dialog.setAttribute('aria-labelledby','service-heading');
  const heading=node('h2'),head=node('div','','section-head'),rows=node('div','','service-rows');
  const message=node('p','','quiet'),actions=node('div','','service-actions'),hint=node('p','','quiet');
  heading.id='service-heading';message.setAttribute('role','status');
  const close=button('close','',()=>dialog.close(),'text-button');
  head.append(heading,close);
  dialog.append(head,rows,hint,actions,message);document.body.append(dialog);
  entry.tabIndex=0;entry.setAttribute('role','button');entry.setAttribute('aria-haspopup','dialog');
  let info=null,offline=false,loading=false,testing='',blocked=false,changed=serviceVersion!==RELEASE_VERSION;
  let previous=serviceVersion,needsRefresh=false,foreign=false;
  function label(){
    entry.title=tr('工作室状态 · 检测、重启与关闭','Studio status · Check, restart or stop');
    entry.setAttribute('aria-label',entry.title);
    entry.dataset.service=changed?tr('版本有变','Version changed'):'';
    heading.textContent=tr('工作室状态','Studio status');
    close.textContent=tr('关闭面板','Close panel');
  }
  function tell(text='',error=false){
    message.textContent=text;message.className=error?'error':'quiet';
  }
  function row(name,value,warning=false){
    const item=node('div');
    item.append(node('span',name),node('strong',value,warning?'service-warning':''));
    rows.append(item);
  }
  function paint(){
    label();rows.replaceChildren();actions.replaceChildren();
    const backend=health(),ready=info&&!offline;
    const unavailable=!ready||Boolean(info?.reason)||backend==='busy';
    row(tr('工作室服务','Studio service'),!ready?tr('未连接','Unreachable'):
      info.broken?tr('队列异常','Queue error'):info.busy?tr('正在处理','Busy'):tr('已连接','Connected'),!ready||info?.broken);
    row(tr('网页 / 服务 / 安装版本','Page / Service / Installed'),
      [RELEASE_VERSION,info?.version,info?.disk].map(version).join('  /  '),changed);
    row('ComfyUI',!ready?tr('状态未知','Unknown'):backend==='idle'?tr('已连接 · 空闲','Online · Idle'):
      backend==='busy'?tr('已连接 · 忙碌','Online · Busy'):backend==='offline'?tr('未连接','Offline'):tr('检查中','Checking'),backend==='offline');
    if(ready){
      row(tr('待处理的队列任务','Pending queue entries'),String(info.pendingCount??'—'));
      row(tr('动效浏览器','Motion browser'),info.studioMotionVerified?tr('已实测可启动','Launch verified'):
        testing==='failed'?tr('未通过检测','Check failed'):info.studioMotion?tr('已发现 · 未实测','Detected · Untested'):
          tr('未就绪','Unavailable'),testing==='failed'||!info.studioMotion);
    }
    const reasons=[];
    if(!ready)reasons.push(tr(...(foreign?issueText.foreign:issueText.offline)));
    else{
      if(info.disk&&info.disk!==info.version)reasons.push(tr('安装文件与服务版本不同，请重启工作室。','Installed files differ from the running service. Restart Studio.'));
      else if(RELEASE_VERSION!==info.version||needsRefresh)reasons.push(tr('请保存各标签页后刷新网页。','Save your tabs and reload the page.'));
      if(info.reason)reasons.push(tr(...issueText[info.reason]));
      if(backend==='busy')reasons.push(tr(...issueText.comfyBusy));
      if(!info.managed||!info.disk)reasons.push(tr(...issueText.manual));
      if(backend==='offline')reasons.push(tr('生成数字人前请启动原有 ComfyUI，仍可编辑项目。','Start your existing ComfyUI for avatar generation. Editing remains available.'));
      reasons.push(tr('检测动效仅验证浏览器启动，结果可缓存 5 分钟。重启或停止仅影响本工作室，不关闭 ComfyUI。','Motion check verifies browser launch only; results may be cached for 5 minutes. Restart and stop affect only Studio, never ComfyUI.'));
    }
    hint.textContent=reasons.join(' ');
    const motion=button('motion',tr('检测动效','Check motion'),()=>run('motion'));
    const restart=button('restart',tr('重启工作室','Restart Studio'),()=>run('restart'),'primary');
    const stop=button('stop',tr('停止工作室','Stop Studio'),()=>run('stop'),'project-danger');
    restart.disabled=unavailable||!info?.managed||!info?.disk;
    stop.disabled=unavailable;motion.disabled=!ready||info?.busy;
    actions.append(button('refresh',tr('刷新状态','Refresh status'),()=>run('refresh')),motion,
      button('copy',tr('复制脱敏诊断','Copy safe report'),()=>run('copy')),restart,stop);
    if(imageSetup)motion.after(button('image',tr('配置 H3 Image','Set up H3 Image'),()=>imageSetup()));
    if(ready&&info.disk===info.version&&(needsRefresh||info.version!==RELEASE_VERSION)){
      actions.prepend(button('reload',tr('保存并刷新网页','Save and reload'),()=>run('reload'),'primary'));
    }
  }
  async function read(){
    const next=await request();
    if(!serviceInstance||serviceInstance!==next.instance){
      foreign=true;info=null;offline=true;throw failed('foreign');
    }
    foreign=false;info=next;offline=false;
    changed=info.version!==RELEASE_VERSION||Boolean(info.disk&&info.disk!==info.version);
    if(info.version!==previous){testing='';previous=info.version;}
  }
  async function waitForRestart(token){
    for(let n=0;n<50;n++){
      await new Promise(r=>setTimeout(r,400));
      try{await read();if(info.token!==token)return;}catch(e){if(e.issue==='foreign')throw e;}
    }
    throw failed('offline');
  }
  async function run(action){
    if(loading)return;
    loading=true;actions.inert=true;
    const stopping=['stop','restart'].includes(action);
    try{
      if(action==='reload'){
        await read();
        if(locked())throw failed('busy');
        try{await flush();}catch{throw failed('save');}
        if(locked())throw failed('busy');
        location.reload();return;
      }
      if(action==='copy'){
        const safe=JSON.stringify(safeReport(info,health()),null,2);
        try{
          await navigator.clipboard.writeText(safe);
          tell(tr('已复制版本和状态。不含项目、路径、令牌或原始日志。','Copied versions and status only. No projects, paths, tokens or logs.'));
        }catch{tell(safe);}
        return;
      }
      if(stopping){
        if(locked())throw failed('busy');
        const text=action==='stop'?tr('停止工作室？','Stop Studio?'):tr('重启工作室？','Restart Studio?');
        if(!confirm(text+'\n'+tr('请先保存其他标签页的修改，停止预览并等待下载完成。不会停止 ComfyUI。','Save changes in other tabs, stop previews and wait for downloads. ComfyUI will not be stopped.')))return;
        blocked=true;close.disabled=true;
        const before=info.token;
        await read();
        if(before!==info.token)throw failed('forbidden');
        try{await flush();}catch{throw failed('save');}
        if(locked())throw failed('busy');
      }
      tell(action==='motion'?tr('正在验证动效浏览器…','Checking motion browser…'):
        action==='restart'?tr('正在重启工作室…','Restarting Studio…'):tr('正在检查…','Checking…'));
      if(action==='refresh'){await read();tell();return;}
      const token=info.token;
      const result=await request(action,token,serviceInstance);
      if(action==='motion'){
        await read();
        testing=result.verified?'ok':'failed';
        tell(result.verified?tr('动效浏览器可启动。','Motion browser verified.'):
          tr('请在首次配置中检查动效组件和浏览器路径。','Check motion components and browser paths in Setup.'),!result.verified);
      }else if(result.accepted==='stop'){
        info=null;offline=true;
        tell(tr('已接受停止请求。下次请双击 Start-Bubu-AI-Avatar.bat。','Stop requested. Run Start-Bubu-AI-Avatar.bat next time.'));
      }else if(result.accepted==='restart'){
        await waitForRestart(token);needsRefresh=true;
        tell(tr('已重启，请刷新网页载入新版本。','Studio restarted. Reload the page to load the new version.'));
      }
    }catch(e){
      if(e.issue==='foreign'){info=null;offline=true;foreign=true;}
      if(!e.issue||e.issue==='offline'){info=null;offline=true;}
      tell(tr(...(issueText[e.issue]||issueText.offline)),true);
    }finally{
      loading=false;blocked=false;close.disabled=false;actions.inert=false;paint();
    }
  }
  entry.onclick=()=>{if(!dialog.open)dialog.showModal();if(!loading)void run('refresh');};
  entry.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();entry.click();}};
  dialog.addEventListener('cancel',e=>{if(blocked)e.preventDefault();});
  document.addEventListener('avatar-ui-language',()=>{label();if(dialog.open&&!loading){paint();tell();}});
  label();
}
