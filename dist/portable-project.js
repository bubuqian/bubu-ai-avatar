import {setText,uiLanguage} from './ui-language.js';
import {PROJECT_ID} from './project-types.js';
import {trackRequest} from './studio-shell.js';
import {adoptAudio,hasApprovedAudio,keepVoiceCandidate,voiceContext} from './audio-review.js';

const messages={
  export:['打包完整项目','Pack project'],
  import:['导入项目包','Import project package'],
  checking:['正在核对项目和素材…','Checking project and assets…'],
  importing:['正在导入并验证完整性…','Importing and verifying integrity…'],
  importNote:['仅导入可信来源的 .avstudio 项目包。将新建项目，原项目不变；请在生成前重新确认授权。','Only import trusted .avstudio packages. This creates a new project. Confirm usage rights again before generation.'],
  integrity:['校验通过后将打开新项目。','The new project opens after verification.'],
  download:['下载项目包','Download package'],
  prepared:['{size} MB · 已保存草稿和素材 · {clips} 段已选视频','{size} MB · Saved draft and assets · {clips} selected clips'],
  final:['含最近完成的整片，可能早于本次编辑。','Includes the latest finished video, which may predate edits.'],
  noFinal:['没有已完成整片。','No completed full video.'],
  noOriginal:['部分演示文稿仅有页面和文字，未保存原始文档。','Some decks include pages and text but not the original document.'],
  privacy:['内含敏感素材，未加密。只限私密迁移；不含模型、任务历史或其他候选视频。下载链接 3 分钟内有效。','Contains private media. Not encrypted. For private transfers only. Models, task history and alternate videos are excluded. Link valid for 3 minutes.'],
  started:['已请求下载，请在浏览器下载列表核对是否完成。','Download requested. Check the browser’s downloads list for completion.'],
  library:['随包迁入的视频与音轨','Videos and audio from the package'],
  movie:['查看迁入整片','View imported full video'],
  preview:['已采用片段','Selected take'],
  raw:['人物原片','Presenter footage'],
  audio:['对齐音轨','Aligned audio'],
  scene:['第 {n} 段','Scene {n}'],
  reuse:['复用匹配的口播','Reuse matching takes'],
  note:['此处保留导出时的视频。复用仅对台词、人物、动作及已验收音轨仍匹配的片段生效。','These clips are from the export. Reuse is limited to unchanged scripts, presenters, performances and approved audio.'],
  apply:['请确认已核对这 {n} 段人物原片和音轨。将复用口播，优先保留已验收原音轨；需保留尾帧时长时采用随包的对齐音轨。其他片段不变。','Confirm you reviewed the {n} matching takes and audio tracks. Reuse keeps the approved source audio when possible and uses the aligned track when needed for tail timing. Other scenes are unchanged.'],
  done:['已为 {n} 个匹配片段切换为复用口播。','{n} matching scenes now reuse imported takes.'],
  noMatch:['没有可以直接复用的匹配片段。','No eligible matching scenes.'],
  busy:['正在处理任务，请稍后重试。','A task is in progress. Try again later.'],
  stale:['项目有新变化，或正在生成。请等保存完成后再打包。','The project changed or is generating. Wait for it to finish saving, then pack again.'],
  size:['包大小、素材数量或文稿超过限制（项目包上限 12 GB）。','Package, asset count or draft exceeds limits (12 GB maximum package).'],
  missing:['素材或原始文件缺失，请先恢复素材。','A referenced source is missing. Restore the media first.'],
  expired:['下载链接已失效，请重新打包。','Download expired. Prepare a new package.'],
  disk:['磁盘空间不足，未创建项目。','Not enough disk space. No project created.'],
  invalid:['格式不受支持或素材不完整，请使用兼容版本重新打包。','Unsupported format or incomplete media. Repack in a compatible version.'],
  corrupt:['项目包校验失败，未创建项目。请重新复制完整文件。','Integrity check failed. No project created. Copy the complete file again.'],
  network:['无法完成传输，请检查本地服务和磁盘。','Transfer failed. Check the server and disk.']
};
const tr=(key,args={})=>messages[key][uiLanguage()==='en'?1:0].replace(/\{(\w+)\}/gu,(_,k)=>String(args[k]??''));
const el=(tag,key,cls='')=>{
  const node=document.createElement(tag);
  if(key)setText(node,()=>tr(key));if(cls)node.className=cls;
  if(tag==='button')node.type='button';
  return node;
};
const status=()=>{
  const node=el('p',null,'quiet project-action-status');
  node.setAttribute('role','status');return node;
};
const report=(node,error)=>{
  node.classList.add('error');
  const code=Object.hasOwn(messages,error.code)?error.code:'network';setText(node,()=>tr(code));
};
const fault=code=>Object.assign(Error(code),{code});
async function send(path,file){
  const end=trackRequest(path,{file});let ok=false;
  try{
    const resp=await fetch(path,{method:'POST',...(file?{body:file,headers:{'Content-Type':'application/octet-stream'}}:{})});
    const reply=await resp.json();
    if(!resp.ok)throw fault(reply.portableCode);
    ok=true;return reply;
  }finally{end(ok);}
}

const video=v=>typeof v==='string'&&/^a-[a-f0-9]{16}\.(?:mp4|webm|mov)$/u.test(v);
const wave=v=>typeof v==='string'&&/^a-[a-f0-9]{16}\.wav$/u.test(v);
function equal(a,b){return JSON.stringify(a)===JSON.stringify(b);}
export function canReusePortable(draft,clip){
  const s=draft?.scenes?.[clip?.index],basis=clip?.basis;
  if(!s||!basis?.scene||s.layout==='board'||!video(clip.raw)||!wave(clip.audio)||
    !hasApprovedAudio(s)||s.avatar||s.videoSource==='reuse'||s.voicePending)return false;
  if(s.captionTrack?.audio===s.audio&&(!Number.isFinite(clip.seconds)||s.captionTrack.durationMs>Math.round(clip.seconds*1000)))return false;
  for(const k of ['mode','stage','anchor','motionRef','tailAnchor'])if(!equal(basis[k],draft[k]))return false;
  if((basis.nativeAspect??'4:3')!==(draft.nativeAspect??'4:3'))return false;
  for(const k of ['text','audio','avatar','language','motion','directionMode','actionPlan','performancePlan','videoSource']){
    if(!equal(basis.scene[k],s[k]))return false;
  }
  return true;
}
export function applyPortableTake(draft,clip){
  if(!canReusePortable(draft,clip))return false;
  const scene=draft.scenes[clip.index],original={...scene.audioApproval,source:'upload'};
  const track=clip.useOriginalAudio===true?original:
    {asset:clip.audio,...voiceContext(scene),source:'upload',seconds:clip.seconds};
  keepVoiceCandidate(scene,original);
  keepVoiceCandidate(scene,track);
  if(scene.captionTrack?.audio===scene.audio)scene.captionTrack.audio=track.asset;
  Object.assign(scene,{avatar:clip.raw,videoSource:'reuse',voiceSelected:track.asset});
  Object.assign(scene,adoptAudio(scene,track));
  delete scene.timelineTake;
  return true;
}
function renderArchive({getDraft,locked,onApply,projectsUI},host){
  const media=projectsUI.record.draft.portableMedia;
  if(!media||!Array.isArray(media.clips)||!media.clips.length&&!video(media.final))return;
  const box=el('details',null,'project-action-status');
  box.append(el('summary','library'),el('p','note','quiet'));
  function link(row,key,id){
    const a=el('a',key);a.href='/assets/'+id;a.target='_blank';a.rel='noopener';row.append(a);
  }
  if(video(media.final))link(box,'movie',media.final);
  const clips=media.clips.slice(0,30).filter(c=>c&&Number.isInteger(c.index)&&c.index>=0&&c.index<30&&video(c.video));
  for(const c of clips){
    const row=el('div',null,'row');
    row.append(setText(el('strong'),()=>tr('scene',{n:c.index+1})));
    link(row,'preview',c.video);if(video(c.raw))link(row,'raw',c.raw);if(wave(c.audio))link(row,'audio',c.audio);
    box.append(row);
  }
  if(getDraft&&onApply&&clips.some(c=>c.basis&&c.raw)){
    const apply=el('button','reuse','secondary'),note=status();
    apply.onclick=()=>{
      const draft=getDraft();
      if(locked?.())return report(note,fault('busy'));
      const match=clips.filter(c=>canReusePortable(draft,c)),n=match.length;
      if(!n)return report(note,fault('noMatch'));
      if(!confirm(tr('apply',{n})))return;
      const backup=structuredClone(draft);
      for(const c of match)applyPortableTake(draft,c);
      onApply(backup);note.classList.remove('error');setText(note,()=>tr('done',{n}));
    };
    box.append(apply,note);
  }
  host.append(box);
}
function installImport(host){
  const input=el('input'),btn=el('button','import','secondary'),note=status();
  input.type='file';input.accept='.avstudio';input.hidden=true;input.id='portable-import-file';btn.id='portable-import';
  btn.onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];input.value='';
    if(!file||btn.disabled)return;
    if(!file.name.toLowerCase().endsWith('.avstudio'))return report(note,fault('invalid'));
    if(!file.size||file.size>12*1024**3)return report(note,fault('size'));
    if(!confirm(tr('importNote')))return;
    btn.disabled=true;note.classList.remove('error');setText(note,()=>tr('importing')+' '+tr('integrity'));
    try{
      const result=await send('/api/portable/import',file);
      if(!PROJECT_ID.test(result.id))throw fault('invalid');
      location.assign('/?project='+encodeURIComponent(result.id));
    }catch(e){report(note,e);}finally{btn.disabled=false;}
  };
  host.append(btn,input,note);
}
export function mountPortable(opts){
  const {projectsUI,locked}=opts;
  if(!projectsUI.record){
    const host=opts.importHost||document.getElementById('project-import')?.closest('.project-tools');
    if(host)installImport(host);
    return;
  }
  const context=document.getElementById('project-context'),host=opts.exportHost||context?.querySelector('.row');
  if(!host)return;
  const panel=context||host;
  const btn=el('button','export','text-button'),out=el('div',null,'project-action-status');
  btn.id='portable-export';host.append(btn);panel.append(out);
  btn.onclick=async()=>{
    const note=status();out.replaceChildren(note);
    if(locked?.())return report(note,fault('busy'));
    btn.disabled=true;setText(note,()=>tr('checking'));
    try{
      try{await projectsUI.flush();}catch{throw fault('stale');}
      const {id,rev}=projectsUI.record;
      const p=await send('/api/portable/'+id+'/prepare?rev='+rev);
      if(!/^[0-9a-f]{40}$/u.test(p.token))throw fault('invalid');
      const size=(p.size/1048576).toFixed(1);
      setText(note,()=>[tr('prepared',{size,clips:p.clipCount}),tr(p.includesFinal?'final':'noFinal'),
        p.missingOriginals?tr('noOriginal'):'',tr('privacy')].filter(Boolean).join(' '));
      const a=el('a','download');
      a.href='/api/portable/download/'+p.token;
      a.download='avatar-'+id.slice(2,10)+'.avstudio';
      a.onclick=event=>{
        if(projectsUI.record.rev!==rev||locked?.()){
          event.preventDefault();return report(note,fault('stale'));
        }
        setTimeout(()=>{a.remove();setText(note,()=>tr('started'));},0);
      };
      out.append(a);
    }catch(e){report(note,e);}finally{btn.disabled=false;}
  };
  renderArchive(opts,panel);
}
