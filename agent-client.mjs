import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {open,lstat,mkdir,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,resolve,extname,isAbsolute} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {PROFILE,sha} from './profile.mjs';
import {HTML_ANIMATION_MAX_BYTES} from './animation-html.mjs';
const home=fileURLToPath(new URL('.',import.meta.url));
const root=resolve(process.env.AVATAR_STUDIO_DATA||join(home,'local-data'));
const port=Number(process.env.AVATAR_STUDIO_PORT||8193);
export function localMediaPath(path){
  return typeof path==='string'&&isAbsolute(path)&&!/^[/\\]{2}/.test(path)&&!path.slice(2).includes(':')&&
    !path.includes('\0')&&(process.platform!=='win32'||/^[a-z]:[/\\]/iu.test(path));
}
export function client(lang='en'){
 const tr=(zh,en)=>lang==='zh'?zh:en;
 if(!Number.isInteger(port)||port<1||port>65535)throw Error(tr('端口无效','Invalid port'));
 const base='http://127.0.0.1:'+port;
 async function request(path,body,headers={},timeout=240000){
   if(body?.projectId)headers={...headers,'X-Avatar-Progress-Project':body.projectId};
   let res,result;
   try{
     res=await fetch(base+path,{method:body===undefined?'GET':'POST',body:Buffer.isBuffer(body)?body:JSON.stringify(body),
       redirect:'error',signal:AbortSignal.timeout(timeout),headers:{'content-type':'application/json','connection':'close',...headers}});
     result=await res.json();
   }catch(e){
     if(body===undefined&&!res)throw e;
     const uncertain=body===undefined?'':tr(' 未确认是否提交，请先查询任务，勿直接重试。',' Submission uncertain. Inspect the project before retrying.');
     throw Object.assign(Error((res?'HTTP '+res.status+': ': '')+tr('响应中断或无效。','Invalid or interrupted response.')+uncertain),{http:res?.status});
   }
   if(!res.ok)throw Object.assign(Error(result.error||'HTTP '+res.status),{errorId:result.errorId,http:res.status});
   return result;
 }
 const api=(route,...args)=>['director/preview','director/submit'].includes(route)?request('/api/'+route,args[0],{},1200000):request('/api/'+route,...args);
 let studioView=0,nativeVersion=0,serverVersion=null,visualTemplates=0,themePackaging=0,backdrops=0,deskRig=0,talkFormats=0,portraitDraft=0,graphics=0,portraitFraming=0,nativePortrait=0,bodyExtension=0;
 async function identity(){
   nativeVersion=0;
   visualTemplates=0;
   themePackaging=0;
   backdrops=0;
   deskRig=0;
   talkFormats=0;
   portraitDraft=0;
   studioView=graphics=portraitFraming=nativePortrait=bodyExtension=0;
   serverVersion=null;
   let info;
   try{info=await api('agent/identity',undefined,{},2400)}
   catch(e){if(e.cause?.code==='ECONNREFUSED')return false;}
   if(info?.protocol!==1||typeof info.instance!=='string'||typeof info.profile!=='string')
     throw Object.assign(Error(tr('无法验证当前端口，未发送素材。','Cannot verify this port. No files sent.')),{errorId:'unverified-port'});
   if(info.instance!==sha(home+'\n'+root)||info.profile!==PROFILE.id)
     throw Object.assign(Error(tr('当前服务来自另一套安装或数据目录。请核对原目录。','Another workspace is using this port. Use its installation directory.')),{errorId:'other-workspace'});
   nativeVersion=info.nativeDirector||0;
   visualTemplates=info.visualTemplates===1?1:0;
   themePackaging=info.themePackaging===1?1:0;
   backdrops=info.backdrops===1?1:0;
   deskRig=backdrops===1&&info.deskRig===1?1:0;
   talkFormats=info.talkFormats===1?1:0;
   portraitDraft=info.portraitDraft===1?1:0;
   graphics=info.graphics===1?1:0;
   portraitFraming=info.portraitFraming===1?1:0;
   studioView=info.studioView===1?1:0;
   nativePortrait=info.nativePortrait===1?1:0;
   bodyExtension=info.bodyExtension===1?1:0;
   serverVersion=typeof info.releaseVersion==='string'?info.releaseVersion:null;
   return true;
 }
 async function start(input={}){
   if(await identity())return {running:true,reused:true};
   const update=process.env.BUBU_SETUP_HANDOFF==='1'?null:await (await import('./updates.mjs')).startupCheck(input);
   if(update?.status==='available'){
     const {available:v,updateId,bytes}=update;
     const size=(bytes/1048576).toFixed(1)+' MB';
     return {running:false,next:'confirm-update',update,
       question:tr('有正式版 '+v+'（'+size+'）。现在从 GitHub 下载并更新程序再启动，还是先用当前版？项目和模型不变。',
         'Stable '+v+' ('+size+') is available on GitHub. Update before starting or use the current app? Projects and models stay in place.'),
       choices:['install','later'].map(updateChoice=>({command:'start',input:{ui:lang,updateChoice,updateId}}))};
   }
   const setup=existsSync(join(home,'setup-windows.mjs'))&&process.platform==='win32';
   const args=setup?['setup-windows.mjs','--launch-no-browser']:['server.mjs'];
   const child=spawn(process.execPath,args,{cwd:home,windowsHide:true,detached:true,stdio:'ignore',
     env:{...process.env,AVATAR_STUDIO_DATA:root,BUBU_AGENT_LAUNCH:'1'}});
   let err;child.on('error',e=>{err=e});child.unref();
   for(let n=0;n<80;n++){
     await wait(250);
     if(await identity())return {running:true,reused:false,pid:child.pid,serverVersion,...(update?{update}:{})};
     if(err||child.exitCode!==null)break;
   }
   throw Error(tr('启动失败，请检查首次配置与服务端口。','Startup failed. Check first-run setup and port availability.'));
 }
 async function upload(path,deck,html=false,sourceOnly=false){
   if(!localMediaPath(path))throw Error(tr('请用本地绝对路径','Use an absolute local file path.'));
   const ext=extname(path).toLowerCase().replace(/^\.jpeg$/,'.jpg');
   const max=deck?48:['.mp4','.webm','.mov'].includes(ext)?512:192;
   const allowed=html?['.html','.htm']:deck?['.ppt','.pptx','.pdf','.html','.htm']:['.jpg','.png','.webp','.wav','.mp3','.m4a','.mp4','.mov','.webm'];
   if(!allowed.includes(ext))throw Error(tr('素材格式不支持','Unsupported file extension'));
   const failed=()=>Error(tr('无法读取本机素材，请检查文件路径和权限。','Cannot read the local asset. Check its path and permissions.'));
   const handle=await open(path,'r').catch(()=>{throw failed()});
   try{
     const stat=await handle.stat();
     if(!stat.isFile()||!stat.size||stat.size>(html?HTML_ANIMATION_MAX_BYTES:max*1024*1024))throw Error(tr('请检查素材大小','Check file size'));
     const bytes=await handle.readFile().catch(()=>{throw failed()});
     if(html){
       let source;
       try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
       catch{throw Error(tr('HTML 动画须为 UTF-8。','HTML animations must use UTF-8.'));}
       return sourceOnly?source:await api('animations/html',{html:source});
     }
     return await api(deck?'presentation/'+deck+'/file':'assets',bytes,{'content-type':'application/octet-stream',
       ...(deck?{'x-avatar-deck-ext':ext,'x-avatar-deck-name':encodeURIComponent('presentation'+ext)}:{'x-avatar-ext':ext})});
   }finally{await handle.close()}
 }
 async function saveSrt(jobId,srt){
   const dir=join(root,'agent-exports');
   try{
     if(!/^j-[0-9a-f]{16}$/u.test(jobId)||typeof srt!=='string'||!srt.trim())throw Error();
     await mkdir(dir,{recursive:true});
     const info=await lstat(dir);
     if(!info.isDirectory()||info.isSymbolicLink())throw Error();
     const file=join(dir,jobId+'-'+randomUUID()+'.srt');
     await writeFile(file,srt,{encoding:'utf8',flag:'wx'});
     return file;
   }catch{throw Error(tr('无法在本机导出字幕。','Could not write a local subtitle file.'));}
 }
 return {api,lang,base,root,identity,start,asset:async p=>(await upload(p)).asset,deck:(id,p)=>upload(p,id),
   html:p=>upload(p,null,true),readArt:p=>upload(p,null,true,true),nativeVersion:()=>nativeVersion,serverVersion:()=>serverVersion,
   visualTemplates:()=>visualTemplates,themePackaging:()=>themePackaging,backdrops:()=>backdrops,deskRig:()=>deskRig,saveSrt,
   studioView:()=>studioView,graphics:()=>graphics,portraitFraming:()=>portraitFraming,nativePortrait:()=>nativePortrait,bodyExtension:()=>bodyExtension,
   talkFormats:()=>talkFormats,portraitDraft:()=>portraitDraft,
   snapshot:id=>request('/media/'+id+'/project.json')};
}
