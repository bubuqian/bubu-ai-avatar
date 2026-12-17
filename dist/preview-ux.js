import {bindAttr,setText,uiLanguage} from './ui-language.js';
import {releasePlayback,sceneNumber} from './scene-workspace.js';
import {compareTakes} from './production-tools.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const live=(zh,en)=>()=>tr(zh,en);
const tag=(name,cls,caption)=>{
  const node=document.createElement(name);
  if(cls)node.className=cls;
  if(caption)setText(node,caption);
  return node;
};
const caption=(node,fn)=>{
  bindAttr(node,'title',fn);
  bindAttr(node,'aria-label',fn);
};
const glyphs={
  play:'M7 4l12 8-12 8Z',
  next:'M9 5l7 7-7 7',
  prev:'M15 5l-7 7 7 7',
  ahead:'M5 5l10 7-10 7ZM19 5v14',
  back:'M19 5L9 12l10 7ZM5 5v14',
  expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
  repeat:'M16 2l3 3-3 3M19 5H7a4 4 0 00-4 4v2m5 11-3-3 3-3m-3 3h12a4 4 0 004-4v-2',
  playlist:'M3 5h16M3 11h9M3 17h7m5-6 6 5-6 5Z',
  film:'M3 5h18v14H3ZM7 5v14M17 5v14M3 10h4M3 14h4m10-4h4m-4 4h4'
};
function glyph(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',glyphs[key]);svg.append(path);return svg;
}
function control(key,label,fn,icon='',iconOnly=false){
  const node=tag('button','pv-btn',iconOnly?null:label);
  node.type='button';node.dataset.pv=key;node.onclick=fn;
  if(icon)node.prepend(glyph(icon));
  if(iconOnly)caption(node,label);
  return node;
}
const imageAsset=/^a-[a-f0-9]{16}\.(?:png|jpg|webp)$/u;
const clipAsset=/^a-[a-f0-9]{16}\.(?:mp4|mov|webm)$/u;
const file=(asset,pattern)=>typeof asset==='string'&&pattern.test(asset)?'/assets/'+asset:'';
const fps=24;

// Derive only URLs already owned by this timeline entry. Never use job.output:
// that is a stitched movie, not necessarily the result of this scene.
export function previewSources(data,scene,{job,row,old=false}={}){
  const portrait=file(data.anchor,imageAsset)||file(data.anchorCandidate,imageAsset);
  const approved=Boolean(data.anchorApproved&&file(data.anchor,imageAsset));
  const options=(row?.attempts||[]).filter(a=>a.usable!==false&&a.output);
  const candidate=options.find(a=>a.n===row.selected)||options.at(-1);
  const selected=Boolean(candidate&&candidate.n===row.selected);
  const board=data.mode==='lecture'&&scene.layout==='board';
  const direct=scene.videoSource==='new'?'':file(scene.avatar,clipAsset);
  let raw=board?'':file(candidate?.rawAsset,clipAsset);
  if(!raw&&!board&&row?.rerunnable&&/^j-[a-f0-9]{16}$/u.test(job?.id)&&/^\d\d$/u.test(row.id)&&
      Number.isSafeInteger(candidate?.n)&&candidate.n>0&&candidate.n<100){
    const suffix=candidate.n===1?'':'-a'+String(candidate.n).padStart(2,'0');
    raw='/media/'+job.id+'/scene-'+row.id+suffix+'-raw.mp4';
  }
  if(!raw&&!board)raw=direct;
  const composite=candidate?.output||'';
  return {portrait,approved,raw,board,composite,options,selected,old,
    candidate:candidate?.n,jobStatus:job?.status,row};
}

export function targetFrame(seconds,duration,direction){
  if(!(duration>0)||!Number.isFinite(duration))return 0;
  const last=Math.max(0,Math.round(duration*fps)-1);
  // Nudge inside the desired frame, avoiding the previous frame at a decoder boundary.
  const frame=Math.min(last,Math.floor(seconds*fps+.0001));
  return Math.max(0,Math.min(last,frame+direction))/fps+.0001;
}

export function mountPreviewUX({host,getData,getIndex,takeState,onSelect,active=()=>true,locked=()=>false}){
  const card=tag('section','pv-card'),head=tag('div','pv-head'),title=tag('h2','',live('片段预览','Scene preview'));
  const number=tag('span','pv-number'),compare=tag('div','pv-compare');
  const tabs=tag('div','pv-tabs'),screen=tag('div','pv-screen'),stage=tag('div','pv-stage');
  const status=tag('p','pv-status'),footer=tag('div','pv-footer'),transport=tag('div','pv-tools');
  const notice=tag('span','pv-notice'),nav=tag('div','pv-nav'),error=tag('p','pv-error');
  bindAttr(card,'aria-label',live('片段预览','Scene preview'));
  tabs.setAttribute('role','group');bindAttr(tabs,'aria-label',live('预览内容','Preview source'));
  status.setAttribute('role','status');error.setAttribute('role','status');
  head.append(title,number,compare);
  screen.append(stage,notice);
  footer.append(nav,transport);card.append(head,tabs,screen,status,footer,error);host.replaceChildren(card);

  let data,scene,index,source,mode='',view='',media=null,rate=1,loop=false,sequence=null;
  let compareKey='',pinned=false;
  const modes=new Map();
  for(const [id,zh,en] of [['portrait','定妆照','Portrait'],['raw','人物原片','Footage'],['composite','合成效果','Composite']]){
    const tab=control(id,live(zh,en),()=>{pinned=true;mode=id;refresh();});
    modes.set(id,tab);tabs.append(tab);
  }
  function go(delta){
    const next=index+delta;
    if(locked()||!data?.scenes[next])return;
    onSelect(next);refresh();
  }
  const previous=control('prev',live('上一片段','Previous scene'),()=>go(-1),'prev',true);
  const next=control('next',live('下一片段','Next scene'),()=>go(1),'next',true);
  const count=tag('span','pv-count');nav.append(previous,count,next);
  const speed=tag('select','pv-speed');
  caption(speed,live('播放速度','Playback speed'));
  for(const value of [.5,1,1.5,2]){
    const option=tag('option','',value+'×');option.value=String(value);speed.append(option);
  }
  speed.value='1';speed.onchange=()=>{rate=Number(speed.value);if(media)media.playbackRate=rate;};
  function step(direction){
    if(!media?.readyState)return;
    media.pause();media.currentTime=targetFrame(media.currentTime,media.duration,direction);
  }
  const back=control('frame-prev',live('上一帧','Previous frame'),()=>step(-1),'back',true);
  const ahead=control('frame-next',live('下一帧','Next frame'),()=>step(1),'ahead',true);
  const repeat=control('loop',live('循环本段','Loop this scene'),()=>{
    loop=!loop;if(media)media.loop=loop;tools();
  },'repeat',true);
  const nearby=control('nearby',()=>sequence?tr('停止连播','Stop'):tr('前后连播','Play adjacent'),()=>{
    if(sequence){reset();refresh();return;}
    const clips=adjacent();
    if(clips.length<2)return;
    sequence={clips,at:0};startVideo(clips[0].url);
  },'playlist');
  bindAttr(nearby,'title',()=>sequence?tr('返回当前片段','Return to selected scene'):
    tr('依次播放相邻、已采用且未过期的成片，不切换编辑位置','Play adjacent, selected, up-to-date composites without changing the editor'));
  const full=control('expand',live('切换全屏','Toggle fullscreen'),async()=>{
    try{
      if(document.fullscreenElement===screen)await document.exitFullscreen();
      else await screen.requestFullscreen();
    }catch{feedback('当前浏览器不支持全屏。','Fullscreen is unavailable.');}
  },'expand',true);
  full.hidden=!screen.requestFullscreen;transport.append(speed,back,ahead,repeat,nearby,full);
  function feedback(zh='',en=''){error.hidden=!zh;setText(error,live(zh,en));}
  function message(zh,en){setText(status,live(zh,en));}
  function adjacent(){
    const clips=[];
    if(!source?.composite||source.old||!source.selected)return clips;
    for(let i=index-1;i<=index+1;i++){
      const s=data.scenes[i];if(!s)continue;
      const item=i===index?source:previewSources(data,s,takeState(s));
      if(item.selected&&!item.old&&item.composite)clips.push({index:i,url:item.composite,scene:s});
    }
    return clips;
  }
  function tools(){
    const ready=Boolean(media?.readyState&&Number.isFinite(media.duration));
    const video=mode!=='portrait'&&Boolean(source[mode]);
    previous.disabled=locked()||index<=0;next.disabled=locked()||index+1>=data.scenes.length;
    back.disabled=ahead.disabled=!ready;repeat.disabled=!video||!!sequence;
    speed.disabled=!video;full.disabled=!source[mode];
    for(const control of [speed,back,ahead,repeat])control.hidden=mode==='portrait';
    nearby.hidden=mode!=='composite';nearby.disabled=!sequence&&adjacent().length<2;
    repeat.setAttribute('aria-pressed',String(loop&&!sequence));
    nearby.setAttribute('aria-pressed',String(Boolean(sequence)));
    setText(nearby,()=>sequence?tr('停止连播','Stop'):tr('前后连播','Play adjacent'));
    notice.hidden=!sequence;
    if(sequence){
      const n=sceneNumber(sequence.clips[sequence.at].index);
      setText(notice,live('正在连播 · '+n,'Playing · '+n));
    }else setText(notice,'');
  }
  function disposeMedia(){
    if(media){media.onended=media.onerror=media.onloadedmetadata=null;media=null;}
    releasePlayback(stage);stage.replaceChildren();
  }
  function reset(){
    sequence=null;view='';feedback();disposeMedia();
  }
  function unavailable(){
    const retry=control('retry',live('重新加载','Reload'),()=>{reset();refresh();});
    disposeMedia();sequence=null;
    const wrap=tag('div','pv-empty');wrap.append(tag('span','',live('素材无法读取，请检查原文件或浏览器格式支持。','Cannot open this media. Check the original file or format.')),retry);
    stage.append(wrap);tools();
  }
  function describe(){
    if(mode==='portrait'){
      if(!source.portrait)message('尚未添加定妆照。可在「人物与素材」中选择。','Choose a portrait in the presenter settings.');
      else if(!source.approved)message('待验收定妆照，仅用于预览。','Portrait awaiting approval. Preview only.');
      else message('当前已验收定妆照。','Current approved portrait.');
      return;
    }
    if(mode==='raw'&&source.board){message('这是纯图解片段，不需要人物原片。','This graphic-only scene has no presenter footage.');return;}
    if(!source[mode]){
      if(source.jobStatus==='running')message('片段正在生成，完成后可播放。','Rendering. Playback will be available when ready.');
      else if(mode==='raw')message('暂无人物原片。请生成或选择复用的口播视频。','Generate a take or choose a presenter clip to reuse.');
      else message('尚无合成结果，生成后可在这里查看。','No composite yet. A rendered scene will appear here.');
      return;
    }
    if(source.old){message('已修改 · 正在查看修改前的版本。','Edited · This preview shows the earlier version.');return;}
    if(!source.selected&&source.composite){message('候选待验收，不会自动采用。','Candidate awaiting review. Not selected automatically.');return;}
    if(mode==='raw')message('人物素材，不含本次后期叠层。','Source footage without this edit’s overlays.');
    else setText(status,live('已采用 · 候选 '+source.candidate,'Selected · Take '+source.candidate));
  }
  function validQueue(){
    if(!sequence)return true;
    const clips=adjacent();
    return clips.length===sequence.clips.length&&clips.every((c,i)=>c.url===sequence.clips[i].url&&c.scene===sequence.clips[i].scene);
  }
  function startVideo(url){
    disposeMedia();feedback();
    const player=tag('video');
    media=player;player.playsInline=true;player.controls=true;
    player.preload='none';player.loop=loop&&!sequence;player.defaultPlaybackRate=rate;
    const idx=sequence?.clips[sequence.at].index??index;
    bindAttr(player,'aria-label',()=>tr('片段 ','Scene ')+sceneNumber(idx));
    player.onloadedmetadata=()=>{player.playbackRate=rate;tools();};
    player.onerror=()=>{if(media===player)unavailable();};
    player.onended=()=>{
      if(!sequence||media!==player)return;
      if(!validQueue()||sequence.at+1===sequence.clips.length){reset();refresh();return;}
      sequence.at++;startVideo(sequence.clips[sequence.at].url);
    };
    player.src=url;stage.append(player);tools();
    void player.play().catch(e=>{
      if(media===player&&e.name==='NotAllowedError')feedback('请点播放器播放。','Press play in the player.');
    });
  }
  function draw(){
    reset();view=mode+':'+source[mode];
    if(source[mode]&&mode==='portrait'){
      const img=tag('img');bindAttr(img,'alt',live('当前定妆照','Current portrait'));
      img.onerror=()=>{if(stage.contains(img))unavailable();};img.src=source.portrait;stage.append(img);return;
    }
    if(source[mode]){
      // A clearly labelled placeholder, never a fabricated preview of an unseen frame.
      const play=control('play',mode==='raw'?live('播放原片','Play footage'):live('播放合成片','Play composite'),()=>startVideo(source[mode]),'play');
      stage.append(play);return;
    }
    const empty=tag('div','pv-empty');
    empty.append(glyph('film'),tag('span','',mode==='portrait'?live('尚未定妆','No portrait'):
      mode==='raw'?live('无人物原片','No source footage'):live('等待合成','Not rendered')));
    stage.append(empty);
  }
  function refresh(){
    const project=getData(),i=getIndex(),s=project?.scenes?.[i];
    if(!active()||!s){suspend();return;}
    const changed=project!==data||s!==scene||index!==i;
    if(changed){reset();pinned=false;}
    scene=s;index=i;data=project;source=previewSources(data,s,takeState(s));card.hidden=false;
    if(!pinned)mode=source.composite?'composite':source.raw?'raw':'portrait';
    if(view!==mode+':'+source[mode]||!validQueue())draw();
    number.textContent=sceneNumber(index);
    count.textContent=sceneNumber(index)+' / '+sceneNumber(data.scenes.length-1);
    for(const [key,node] of modes)node.setAttribute('aria-pressed',String(key===mode));
    const compareId=JSON.stringify([index,source.row?.id,source.row?.selected,source.options.map(v=>[v.n,v.output])]);
    if(compareKey!==compareId){
      compareKey=compareId;compare.replaceChildren();
      if(source.options.length>1){
        // Single-scene jobs always number their take 01. In this editor the
        // header should show the actual scene selected on the timeline.
        const b=compareTakes({...source.row,id:sceneNumber(index),attempts:source.options});
        b.addEventListener('click',()=>media?.pause());b.dataset.pv='compare';
        compare.append(b);
      }
    }
    describe();tools();
    status.classList.toggle('pv-warning',Boolean(mode!=='portrait'&&source[mode]&&source.old));
  }
  function suspend(){
    reset();data=null;scene=null;source=null;compareKey='';compare.replaceChildren();card.hidden=true;
  }
  card.hidden=true;
  return {refresh,suspend};
}

