import {mountStudioFrame,mountFrameHelp} from './help-center.js';
import {installUiLanguage,selectUiLanguage,uiLanguage} from './ui-language.js';
import {liveGallery} from './live-gallery.js';
import {visualTemplate} from './presentation-options.js';
import {hasApprovedAudio,sameVoiceContext,voiceCandidates} from './audio-review.js';
import {pagePolling,taskView} from './task-progress.js';

const $=id=>document.getElementById(id),content=$('content');
const id=location.hash.slice(1),route='/api/agent/views/'+id;
let ended=null,ui='zh',view=null,project=null,jobs=[],tasks=[],serverTime,manual=null,gallery=null,lastKey='';
const t=(zh,en)=>ui==='zh'?zh:en;
const names=()=>({templates:t('选模板','Templates'),portrait:t('定妆','Portrait'),voice:t('配音','Voice'),video:t('成片','Video')});
const asset=a=>typeof a==='string'&&/^a-[0-9a-f]{16,64}\.(png|jpe?g|webp|wav|mp3|m4a|ogg)$/i.test(a)?'/assets/'+a:null;
const audioSrc=a=>typeof a==='string'&&/^a-[0-9a-f]{16}\.(wav|mp3|m4a)$/u.test(a)?'/assets/'+a:null;
const media=(j,file)=>file?.startsWith?.('/media/'+j.id+'/')&&/^\/media\/j-[0-9a-f]{16}\/[\w-]+\.(mp4|png|webp|wav)$/i.test(file)?file:null;
function chosenVideo(j){
 if(!j)return null;
 const path=j.kind==='full'&&!j.partial&&j.studioAdopted;
 if(typeof path==='string'&&path.startsWith('/studio-media/'+j.projectId+'/'+j.id+'/')&&
    /^\/studio-media\/p-[a-f0-9]{24}\/j-[a-f0-9]{16}\/v-[a-f0-9]{16}\/final\.mp4$/.test(path))return path;
 return media(j,j.output)&&/\/final(?:-r\d{2,3})?\.mp4$/u.test(j.output)?j.output:null;
}
function liveTracks(d,scenes){
 const batch=d.voiceBatch;
 const job=batch?.id&&jobs.find(j=>j.kind==='voice-batch'&&j.id===batch.id);
 const received=new Set(Array.isArray(batch?.received)?batch.received:[]);
 return scenes.map((s,i)=>{
   const index=String(i+1).padStart(2,'0'),slot=batch?.slots?.[index],track=job?.tracks?.[index];
   const current=v=>sameVoiceContext(s,v)&&(!v.ref||v.ref===d.voiceRef);
   const candidates=voiceCandidates(s).filter(current);
   // The agent saves a batch receipt before any tracks exist. Only its bound
   // slot is meaningful; never infer a match from a job's segment number alone.
   if(track?.asset&&slot?.key&&slot.key===s.manuscriptKey&&slot.ref===d.voiceRef&&current(slot)&&
      !received.has(track.asset))candidates.push({...track,created:job.created});
   const pending=s.voicePending;
   if(current(pending)){
     const single=jobs.find(j=>j.id===pending.id&&j.kind==='voice'&&j.status==='done');
     if(single)candidates.push(single);
   }
   const sources=new Map(),adopted=audioSrc(s.audio);
   if(adopted)sources.set(adopted,hasApprovedAudio(s)?t('已采用的配音','Adopted audio'):t('当前配音 · 待复核','Current audio · needs review'));
   // Newest first, with draft insertion order as the fallback for old records.
   candidates.reverse().sort((a,b)=>(Date.parse(b.created)||0)-(Date.parse(a.created)||0));
   let n=0;
   for(const candidate of candidates){
     const src=audioSrc(candidate.asset);
     if(!src||sources.has(src))continue;
     sources.set(src,++n===1?t('最新候选 · 未采用','Latest candidate · not adopted'):
       t('候选 '+n+' · 未采用','Candidate '+n+' · not adopted'));
   }
   return {index,text:s.text,sources:[...sources]};
 });
}
function liveVideos(scenes){
 const playing=content.querySelector('video')?.getAttribute('src');
 const clips=[];
 for(const job of jobs){
   if(job.status!=='done'||!['test','full'].includes(job.kind))continue;
   const kind=job.kind==='test'?'single':job.partial?'partial':'full',src=chosenVideo(job);
   if(!src||clips.some(c=>c.src===src))continue;
   const count=clips.filter(c=>c.kind===kind).length;
   if(count>=(kind==='full'?2:1)&&src!==playing)continue;
   let label;
   if(kind==='full'){
     label=count>1?t('更早的完整成片','Older full video'):
       count?t('上一版完整成片','Previous full video'):t('最新完整成片','Latest full video');
   }else if(count)label=t('先前的片段预览','Earlier segment preview');
   else if(kind==='partial')label=t('选段预览','Selected segments preview');
   else{
     const scene=scenes.findIndex(s=>s.timelineTake?.id===job.id)+1;
     label=scene?t('第 '+scene+' 段预览','Segment '+scene+' preview'):t('单段预览','Single segment preview');
   }
   clips.push({src,kind,label});
 }
 return clips;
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
 const anchor=latest('anchor'),clips=liveVideos(scenes),tracks=liveTracks(d,scenes);
 const portrait=asset(d.anchor)||asset(anchor?.asset)||media(anchor,anchor?.output);
 const ready={templates:!!view.graphicStyle,portrait:!!portrait,voice:tracks.some(v=>v.sources.length),video:!!clips.length};
 const active=tasks.find(task=>task.status==='running')||tasks[0]||jobs.find(j=>j.status==='running')?.progress;
 const stage=ready.video?'video':ready.voice?'voice':ready.portrait||project?'portrait':'templates';
 return {d,portrait,tracks,clips,ready,stage,active};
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
function progress(m,offline=false){
 const {d,active,clips}=m,bar=$('progress');
 const task=active&&taskView({...active,observedAt:serverTime},serverTime,offline);
 projectLinks();
 $('project').textContent=d.title||t('为新作品挑选风格','Choose a look for your video');
 const last=jobs[0],warn=!active&&['error','review','paused'].includes(last?.status);
 $('status').classList.toggle('warn',warn);
 $('status').textContent=task?task.label:warn?t('最新任务需要检查','Review latest job'):
   clips.some(c=>c.kind==='full')?t('已有成片，可以播放','Video available to play'):project?t('查看项目素材','Review project media'):
   view.graphicStyle?t('已记录偏好，等待助手读取','Preference recorded for your agent'):t('等待关联项目','Waiting for a project');
 bar.hidden=!active;
 if(Number.isFinite(task?.percent))bar.value=task.percent;else bar.removeAttribute('value');
 $('eta').textContent=task?[task.count,task.percent===null?'':task.percent+'%',task.sampling,task.time,task.remaining].filter(Boolean).join(' · '):'';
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
function showVideos(clips){
 if(!content.querySelector('video')){
   reset();
   displayAsset('video',clips[0].src,clips[0].label);
   content.firstChild.prepend(element('div','video-choices'));
 }
 const video=content.querySelector('video'),choices=content.querySelector('.video-choices');
 const show=clip=>{
   if(video.getAttribute('src')!==clip.src)video.src=clip.src;
   video.setAttribute('aria-label',clip.label);
   const link=content.querySelector('a');
   link.href=clip.src;link.textContent=t('打开原文件 ↗','Open original ↗');
   content.querySelector('.note').textContent=clip.label+(clip.kind==='full'?'':t(' · 非完整成片',' · not the full video'));
   for(const btn of choices.children)btn.setAttribute('aria-pressed',String(btn.dataset.src===clip.src));
 };
 choices.hidden=clips.length<2;
 choices.replaceChildren(...clips.map(clip=>{
   const btn=element('button','',clip.label);
   btn.type='button';btn.dataset.src=clip.src;btn.onclick=()=>show(clip);
   return btn;
 }));
 show(clips.find(c=>c.src===video.getAttribute('src'))||clips[0]);
}
function stopPlayer(el){
 el.pause();el.removeAttribute('src');el.load();
}
function showTracks(tracks){
 if(!content.querySelector('.track'))reset();
 while(content.children.length>tracks.length){
   content.lastChild.querySelectorAll('audio').forEach(stopPlayer);
   content.lastChild.remove();
 }
 for(const [i,row] of tracks.entries()){
   let card=content.children[i];
   if(!card){
     card=element('div','track');
     card.append(element('b','',row.index),element('span',''),element('div','track-players'));
     content.append(card);
   }
   card.querySelector('span').textContent=row.text;
   const area=card.lastChild;
   const players=new Map([...area.querySelectorAll('audio')].map(a=>[a.getAttribute('src'),a]));
   for(const [src,audio] of players){
     if(!row.sources.some(([path])=>path===src)){stopPlayer(audio);audio.parentElement.remove();}
   }
   if(!row.sources.length){
     area.replaceChildren(element('div','note',t('尚无配音','No audio yet')));
     continue;
   }
   if(!players.size)area.replaceChildren();
   // Reuse the exact media nodes when a new batch adds a candidate.
   for(const [n,[src,label]] of row.sources.entries()){
     let audio=players.get(src);
     if(!audio){
       audio=element('audio','');
       audio.controls=true;audio.preload='none';audio.src=src;
       audio.onplay=()=>{for(const other of content.querySelectorAll('audio'))if(other!==audio)other.pause();};
       const box=element('div','track-option');
       box.append(element('div','note'),audio);
     }
     audio.setAttribute('aria-label',row.index+' · '+label);
     const box=audio.parentElement;
     box.firstChild.textContent=label;
     if(area.children[n]!==box)area.insertBefore(box,area.children[n]||null);
   }
 }
}
function reset(){
 gallery?.destroy();gallery=null;
 content.querySelectorAll('video,audio').forEach(stopPlayer);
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
 const key=JSON.stringify([tab,ui,tab==='portrait'?[m.portrait,m.d.anchorApproved]:tab==='voice'?m.tracks:tab==='video'?m.clips:null]);
 if(key===lastKey){gallery?.sync(view.graphicStyle);return;}
 if(tab==='voice'&&m.tracks.length)showTracks(m.tracks);
 else if(tab==='video'&&m.clips.length)showVideos(m.clips);
 else{
   reset();
   if(tab==='templates'){
     gallery=liveGallery(content,{ui,selected:view.graphicStyle,async onChoose(graphicStyle){
       const chosen=await request(route+'/select',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({graphicStyle})});
       if(view){view.graphicStyle=chosen.graphicStyle;view.selectionRevision=chosen.selectionRevision;progress(model());}
       return true;
     }});
   }else if(tab==='portrait'){
     if(m.portrait)displayAsset('img',m.portrait,m.d.anchorApproved?t('已采用的定妆照','Selected portrait'):t('定妆预览','Portrait preview'));
     else empty(t('定妆照就绪后，会在这里展示。','Your portrait will appear here when ready.'));
   }else if(tab==='voice')empty(t('片段配音将在这里出现。','Segment audio will appear here.'));
   else empty(t('成片就绪后，可在此播放。','Play the finished video here when ready.'));
 }
 lastKey=key;
}
function unavailable(){
 chrome();
 $('info').textContent=$('eta').textContent=$('project').textContent='';
 $('progress').hidden=true;
 $('stages').replaceChildren();
 $('status').textContent=ended==='session'?t('展示已结束，请让助手重新打开。','View expired. Ask the agent to reopen it.'):t('项目已不可用。','Project unavailable.');
}
async function poll(_hidden,canRender){
 try{
   if(!/^v-[a-f0-9]{32}$/.test(id))throw Object.assign(Error('Invalid ID'),{status:404,path:route});
   const fresh=await request(route,{headers:{'X-Studio-View':'live'}});
   // Keep the agent's connection alive, without downloading a project in
   // the background. Do not consume focus changes until they can be shown.
   if(!canRender())return;
   const pid=fresh.projectId;
   let data;
   if(pid){
     data=await Promise.all([request('/api/projects/'+pid),request('/api/jobs?project='+pid),request('/api/progress?projectId='+pid)]);
     if(data[0]?.id!==pid||data[0].trashedAt)throw Object.assign(Error('Project unavailable'),{status:404});
     if(!canRender())return;
     // A series of retries can push the last full cut off the first job page.
     const page=data[1];
     if(page.total>page.items.length&&!page.items.some(j=>j.projectId===pid&&j.kind==='full'&&!j.partial&&j.status==='done'&&chosenVideo(j))){
       const full=await request('/api/jobs?project='+pid+'&view=full');
       page.items.push(...full.items);
     }
   }
   if(!canRender())return;
   if(!view)selectUiLanguage(fresh.ui,{remember:false});
   if(!view||view.focusRevision!==fresh.focusRevision)manual=null;
   if(view&&fresh.selectionRevision<view.selectionRevision){
     fresh.graphicStyle=view.graphicStyle;fresh.selectionRevision=view.selectionRevision;
   }
   view=fresh;project=data?.[0]||null;
   jobs=[...(data?.[1].items||[]),...(data?.[1].tracked||[])].filter(j=>j.projectId===pid);
   tasks=(data?.[2].tasks||[]).filter(task=>task.projectId===pid);
   serverTime=data?.[2].serverTime??Date.now();
   $('message').textContent='';draw();
 }catch(e){
   if(e.status!==404&&!canRender())return;
   if(e.status===404){
     reset();view=null;project=null;ended=e.path===route?'session':'project';unavailable();
   }
   if(view)progress(model(),true);
   $('status').classList.add('warn');
   $('message').textContent=ended?'':t('暂时无法更新，正在重连…','Unable to refresh. Reconnecting…');
   if(ended)return false;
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
window.addEventListener('hashchange',()=>location.reload());
pagePolling({run:poll,immediate:true,delay:hidden=>hidden?15000:2500});
