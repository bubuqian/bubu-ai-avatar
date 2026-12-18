import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {visualTemplate} from './dist/presentation-options.js';
import {ProjectError} from './project-store.mjs';

const viewKey=/^v-[a-f0-9]{32}$/;
const lifetime=8*3600_000;
const expired=()=>new ProjectError('展示已结束，请让助手重新打开。 / View expired. Ask the agent to reopen it.',404);
const invalid=()=>new ProjectError('制作现场参数无效。 / Invalid studio view request.',400);

// One temporary rendezvous per conversation, never a project edit or approval.
export function createStudioViews(checkProject,now=Date.now){
 const sessions=new Map();
 function get(id){
   const row=sessions.get(id);
   if(!row||now()-row.touched>=lifetime){sessions.delete(id);throw expired();}
   row.touched=now();
   return row;
 }
 function status(row){
   const {viewId,projectId,focus,focusRevision,ui,graphicStyle,selectionRevision,lastVisit}=row;
   return {viewId,projectId,focus,focusRevision,ui,graphicStyle,selectionRevision,
     seen:lastVisit!=null,connected:lastVisit!=null&&now()-lastVisit<35000};
 }
 async function update(input){
   if(!input||typeof input!=='object'||Array.isArray(input))throw invalid();
   const {viewId,projectId,focus,ui,open}=input;
   if((viewId!==undefined&&(typeof viewId!=='string'||!viewKey.test(viewId)))||(projectId!==undefined&&(typeof projectId!=='string'||!/^p-[a-f0-9]{24}$/.test(projectId)))||
      (focus!==undefined&&!['auto','templates','portrait','voice','video'].includes(focus))||
      (ui!==undefined&&!['zh','en'].includes(ui))||(open!==undefined&&typeof open!=='boolean'))throw invalid();
   if(projectId)await checkProject(projectId);
   let row;
   if(viewId)row=get(viewId);
   else{
     for(const [key,value] of sessions)if(now()-value.touched>=lifetime)sessions.delete(key);
     if(sessions.size>=64){
       const oldest=[...sessions.values()].sort((a,b)=>a.touched-b.touched)[0];
       if(now()-oldest.touched<35000)throw new ProjectError('展示页过多 / Too many active views',429);
       sessions.delete(oldest.viewId);
     }
     row={viewId:'v-'+randomBytes(16).toString('hex'),projectId:null,focus:'auto',focusRevision:0,
          graphicStyle:null,selectionRevision:0,touched:now(),ui:ui||'en'};
     sessions.set(row.viewId,row);
   }
   if(projectId){
     if(row.projectId&&row.projectId!==projectId)throw new ProjectError('请为新项目另开制作现场。 / Open a new view for this project.',409);
     row.projectId=projectId;
   }
   if(focus){row.focus=focus;row.focusRevision++;}
   const launch=open===true&&!row.launchRequested&&row.lastVisit==null;
   if(launch)row.launchRequested=true;
   return {...status(row),launch};
 }
 return {update,
   visit(id,fromPage=false){
     const row=get(id);
     if(fromPage)row.lastVisit=now();
     return status(row);
   },
   choose(id,selection){
     const row=get(id);
     if(!selection||!visualTemplate(selection.graphicStyle))throw invalid();
     row.graphicStyle=selection.graphicStyle;
     row.selectionRevision++;
     return status(row);
   }};
}

function launchBrowser(url){
 const program=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':'xdg-open';
 return new Promise(resolve=>{
   const child=spawn(program,[url],{windowsHide:true,stdio:'ignore',detached:true});
   child.once('error',()=>resolve(false));
   child.once('spawn',()=>{child.unref();resolve(true);});
 });
}
export async function showStudio(ctx,input,launcher=launchBrowser){
 if(!ctx.studioView())throw Error('请更新并重启工作室，或继续在对话中查看。 / Restart the updated studio or continue in chat.');
 const {launch,...result}=await ctx.api('agent/views',input);
 if(typeof result.viewId!=='string'||!viewKey.test(result.viewId)||!/^http:\/\/127\.0\.0\.1:\d+$/.test(ctx.base))throw invalid();
 const url=ctx.base+'/live#'+result.viewId;
 const launchRequested=input.open===true&&launch===true?await launcher(url).catch(()=>false):false;
 return {...result,url,launchRequested};
}
