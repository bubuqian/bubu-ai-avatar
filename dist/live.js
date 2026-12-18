import {mountStudioFrame,mountFrameHelp} from './help-center.js';
import {installUiLanguage,selectUiLanguage,uiLanguage} from './ui-language.js';
import {liveGallery} from './live-gallery.js';
import {visualTemplate} from './presentation-options.js';
import {progressLabel} from './progress-label.js';

const $=id=>document.getElementById(id),content=$('content');
const id=location.hash.slice(1),route='/api/agent/views/'+id;
let ended=null,ui='zh',view=null,project=null,jobs=[],tasks=[],manual=null,gallery=null,lastKey='',timer,busy=false;
const t=(zh,en)=>ui==='zh'?zh:en;
const names=()=>({templates:t('选模板','Templates'),portrait:t('定妆','Portrait'),voice:t('配音','Voice'),video:t('成片','Video')});
const asset=a=>typeof a==='string'&&/^a-[0-9a-f]{16,64}\.(png|jpe?g|webp|wav|mp3|m4a|ogg)$/i.test(a)?'/assets/'+a:null;
const media=(j,file)=>file?.startsWith?.('/media/'+j.id+'/')&&/^\/media\/j-[0-9a-f]{16}\/[\w-]+\.(mp4|png|webp|wav)$/i.test(file)?file:null;
function chosenVideo(j){
 if(!j)return null;
 const path=j.studioAdopted;
 if(typeof path==='string'&&path.startsWith('/studio-media/'+j.projectId+'/'+j.id+'/')&&
    /^\/studio-media\/p-[a-f0-9]{24}\/j-[a-f0-9]{16}\/v-[a-f0-9]{16}\/final\.mp4$/.test(path))return path;
 return media(j,j.output);
}
function element(tag,cls,text){
 const el=document.createElement(tag);el.className=cls;
 if(text!=null)el.textContent=text;
 return el;
}
async function request(path,options={}){
 const res=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(8500),...options});
 if(!res.ok)throw Object.assign(Error('HTTP '+res.status),{status:res.status,path});
 return res.json();
}
function model(){
 const d=project?.draft||{},scenes=d.scenes||[];
 const latest=kind=>jobs.find(j=>j.kind===kind&&j.status==='done');
 const anchor=latest('anchor'),voiceBatch=latest('voice-batch');
 const final=jobs.find(j=>j.kind==='full'&&!j.partial&&j.status==='done'&&chosenVideo(j));
 const sample=jobs.find(j=>(j.kind==='test'||j.partial)&&j.status==='done'&&media(j,j.output));
 const clip=final||sample;
 const portrait=asset(d.anchor)||asset(anchor?.asset)||media(anchor,anchor?.output);
 const tracks=scenes.map((s,i)=>{
   const candidate=s.voiceDrafts?.find(v=>v.asset===s.audio)||s.voiceDrafts?.at(-1);
   const src=asset(s.audio)||asset(candidate?.asset)||asset(voiceBatch?.tracks?.[String(i+1).padStart(2,'0')]?.asset);
   return {src,text:s.text,index:i+1,adopted:!!s.audio&&src===asset(s.audio)};
 });
 const ready={templates:!!view.graphicStyle,portrait:!!portrait,voice:tracks.some(v=>v.src),video:!!clip};
 const active=tasks.find(task=>task.status==='running')||tasks[0]||jobs.find(j=>j.status==='running')?.progress;
 const stage=ready.video?'video':ready.voice?'voice':ready.portrait||project?'portrait':'templates';
 return {d,portrait,tracks,clip,ready,stage,active,isSample:!!clip&&!final};
}
function projectLinks(){
 $('library').hidden=!project;
 $('editor').href=project?'/?project='+project.id:'/';
 $('editor').textContent=project?t('打开项目 ↗','Open project ↗'):t('项目库 ↗','Projects ↗');
}
function chrome(){
 const label=t('制作现场','Live studio');
 document.title=label+' · Bubu AI Avatar';
 $('library').textContent=t('项目库','Projects');
 projectLinks();
 $('caption').textContent=label;
 $('intro').textContent=t('Agent 协作','With your agent');
 $('progress').setAttribute('aria-label',t('当前制作进度','Production progress'));
 $('policy').textContent=t('此页仅用于查看和回传模板偏好。预览不代表确认生成，关闭页面不会中止任务。','Viewing and sharing a theme preference only. Previewing is not approval. Closing this page does not cancel jobs.');
 $('stages').setAttribute('aria-label',label);
 $('stages').replaceChildren(...Object.entries(names()).map(([key,name])=>{
   const btn=element('button','ux-step',name);btn.type='button';btn.dataset.tab=key;
   btn.onclick=()=>{manual=key;draw();};
   return btn;
 }));
}
function progress(m){
 const {d,active,clip,isSample}=m,bar=$('progress');
 projectLinks();
 $('project').textContent=d.title||t('为新作品挑选风格','Choose a look for your video');
 const last=jobs[0],warn=!active&&['error','review','paused'].includes(last?.status);
 $('status').classList.toggle('warn',warn);
 $('status').textContent=active?progressLabel(active,ui):warn?t('最新任务需要检查','Review latest job'):
   clip&&!isSample?t('已有成片，可以播放','Video available to play'):project?t('查看项目素材','Review project media'):
   view.graphicStyle?t('已记录偏好，等待助手读取','Preference recorded for your agent'):t('等待关联项目','Waiting for a project');
 bar.hidden=!active;
 if(Number.isFinite(active?.percent))bar.value=active.percent;else bar.removeAttribute('value');
 const eta=active?.etaSeconds;
 $('eta').textContent=Number.isFinite(eta)&&eta>0?t('预计还需 '+Math.ceil(eta)+' 秒','About '+Math.ceil(eta)+'s left'):'';
 const style=visualTemplate(d.graphicStyle),picked=visualTemplate(view.graphicStyle);
 $('info').textContent=[
   project&&t(m.tracks.length+' 个片段',m.tracks.length+' segments'),
   style&&t('项目模板：','Project: ')+style[ui],
   picked&&t('我的选择：','My choice: ')+picked[ui],
   !project&&t('选中一个模板后，回到对话告诉助手「选好了」。','Pick a theme, then tell your agent “selected”.')
 ].filter(Boolean).join('  ·  ');
}
function empty(text){content.append(element('div','empty',text));}
function displayAsset(tag,src,label){
 const box=element('div','asset'),item=element(tag,'');
 if(tag==='video'){item.controls=true;item.playsInline=true;item.preload='metadata';}else item.alt=label;
 item.src=src;
 const tools=element('div','player-tools'),link=element('a','',t('打开原文件 ↗','Open original ↗'));
 link.href=src;link.target='_blank';link.rel='noopener';
 tools.append(element('span','note',label),link);
 box.append(item,tools);content.append(box);
}
function reset(){
 gallery?.destroy();gallery=null;
 for(const el of content.querySelectorAll('video,audio')){el.pause();el.removeAttribute('src');el.load();}
 content.replaceChildren();lastKey='';
}
function draw(){
 if(!view)return;
 const m=model(),tab=manual||(view.focus==='auto'?m.stage:view.focus);
 progress(m);
 for(const btn of $('stages').children){
   btn.setAttribute('aria-current',String(tab===btn.dataset.tab));
   btn.classList.toggle('ready',!!m.ready[btn.dataset.tab]);
 }
 const key=JSON.stringify([tab,ui,tab==='portrait'?[m.portrait,m.d.anchorApproved]:tab==='voice'?m.tracks:tab==='video'?chosenVideo(m.clip):null]);
 if(key===lastKey){gallery?.sync(view.graphicStyle);return;}
 reset();lastKey=key;
 if(tab==='templates'){
   gallery=liveGallery(content,{ui,selected:view.graphicStyle,async onChoose(graphicStyle){
     const chosen=await request(route+'/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({graphicStyle})});
     if(view){view.graphicStyle=chosen.graphicStyle;view.selectionRevision=chosen.selectionRevision;progress(model());}
     return true;
   }});
 }else if(tab==='portrait'){
   if(m.portrait)displayAsset('img',m.portrait,m.d.anchorApproved?t('已采用的定妆照','Selected portrait'):t('定妆预览','Portrait preview'));
   else empty(t('定妆照就绪后，会在这里展示。','Your portrait will appear here when ready.'));
 }else if(tab==='voice'){
   if(!m.tracks.length)empty(t('片段配音将在这里出现。','Segment audio will appear here.'));
   for(const row of m.tracks){
     const card=element('div','track');
     card.append(element('b','',String(row.index).padStart(2,'0')),element('span','',row.text));
     if(row.src){
       const area=element('div',''),audio=element('audio','');
       audio.controls=true;audio.preload='none';audio.src=row.src;
       audio.onplay=()=>{for(const other of content.querySelectorAll('audio'))if(other!==audio)other.pause();};
       area.append(element('div','note',row.adopted?t('已选音轨','Selected track'):t('试听候选','Preview candidate')),audio);
       card.append(area);
     }else card.append(element('div','note',t('尚无配音','No audio yet')));
     content.append(card);
   }
 }else if(m.clip){
   displayAsset('video',chosenVideo(m.clip),m.isSample?t('单段预览 · 非完整成片','Segment preview · not the full video'):t('最近完成的成片','Latest completed video'));
 }else empty(t('成片就绪后，可在此播放。','Play the finished video here when ready.'));
}
function unavailable(){
 chrome();
 $('info').textContent=$('eta').textContent=$('project').textContent='';
 $('progress').hidden=true;
 $('stages').replaceChildren();
 $('status').textContent=ended==='session'?t('展示已结束，请让助手重新打开。','View expired. Ask the agent to reopen it.'):t('项目已不可用。','Project unavailable.');
}
async function poll(){
 if(busy||ended)return;
 busy=true;clearTimeout(timer);
 let stop=false;
 try{
   if(!/^v-[a-f0-9]{32}$/.test(id))throw Object.assign(Error('Invalid ID'),{status:404,path:route});
   const fresh=await request(route,{headers:{'X-Studio-View':'live'}});
   const pid=fresh.projectId;
   let data;
   if(pid){
     data=await Promise.all([request('/api/projects/'+pid),request('/api/jobs?project='+pid),request('/api/progress?projectId='+pid)]);
     if(data[0]?.id!==pid||data[0].trashedAt)throw Object.assign(Error('Project unavailable'),{status:404});
   }
   if(!view)selectUiLanguage(fresh.ui,{remember:false});
   if(!view||view.focusRevision!==fresh.focusRevision)manual=null;
   if(view&&fresh.selectionRevision<view.selectionRevision){
     fresh.graphicStyle=view.graphicStyle;fresh.selectionRevision=view.selectionRevision;
   }
   view=fresh;project=data?.[0]||null;
   jobs=[...(data?.[1].items||[]),...(data?.[1].tracked||[])].filter(j=>j.projectId===pid);
   tasks=(data?.[2].tasks||[]).filter(task=>task.projectId===pid);
   $('message').textContent='';draw();
 }catch(e){
   if(e.status===404){
     stop=true;reset();view=null;project=null;ended=e.path===route?'session':'project';unavailable();
   }
   $('status').classList.add('warn');
   $('message').textContent=stop?'':t('暂时无法更新，正在重连…','Unable to refresh. Reconnecting…');
 }finally{
   busy=false;
   if(!stop)timer=setTimeout(poll,document.hidden?15000:2500);
 }
}
mountStudioFrame();
mountFrameHelp({request},()=> 'live');
document.addEventListener('avatar-ui-language',()=>{
 ui=uiLanguage();
 if(ended)return unavailable();
 chrome();draw();
});
installUiLanguage();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll();});
window.addEventListener('hashchange',()=>location.reload());
poll();
