// Series are *recipes for new projects*, never references to mutable drafts.
// Keep only editorial preferences and a shelf ID. No host tracks, approvals,
// narration, topics, animations, page quotes, credentials or job IDs.
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {mkdir,readFile,readdir,rename,writeFile} from 'node:fs/promises';
import {hasProjectType,PROJECT_TYPES} from './dist/project-types.js';
import {anchorAspect,frameAspect,projectFrameTarget} from './dist/output-options.js';
import {PRESENTATION_MODES,offCenterAnchor,FOLIO_STYLE,visualTemplate} from './dist/presentation-options.js';
import {studioStyle} from './dist/studio-design.js';
import {ProjectError} from './project-store.mjs';
import {mediaSettings,inspectShowMedia} from './show-export.mjs';

const key=/^show-[0-9a-f]{24}$/u,person=/^person-[0-9a-f]{24}$/u;
const fail=code=>{
  const detail={
    changed:'栏目已更新或删除，请刷新。 / Show changed or removed. Reload it.',
    invalid:'请检查栏目设置。 / Check the show settings.',
    look:'请重新选择可用的数字人。 / Choose an available presenter.',
    center:'竖屏演示请选居中定妆。 / Select a centered look for stacked slides.'
  }[code];
  throw Object.assign(new ProjectError(detail,code==='changed'?409:400),{uiId:'shows.'+code});
};
const string=(value,max,required=false)=>{
  if(typeof value!=='string'||value.length>max||required&&!value.trim())fail('invalid');
  return value.replace(/[\x00-\x1f\x7f]/gu,' ').trim();
};
const one=(value,choices)=>choices.includes(value)?value:fail('invalid');
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
export function showSettings(raw,defaults){
  if(!object(raw)||!hasProjectType(raw.type)||typeof raw.type!=='string')fail('invalid');
  const type=raw.type,deck=type==='presentation',explainer=type==='explainer';
  const out={type,name:string(raw.name,60,true),language:one(raw.language??'zh',['zh','en']),
    caption:one(raw.caption??'classic',['off','classic','warm','contrast']),
    delivery:one(raw.delivery??'natural',['natural','steady']),presenterId:raw.presenterId??''};
  if(typeof out.presenterId!=='string'||out.presenterId&&!person.test(out.presenterId))fail('invalid');
  if(type==='free')out.mode=one(raw.mode??'talk',['talk','lecture']);
  if(type==='manuscript'||type==='free'&&out.mode==='talk')
    out.orientation=one(raw.orientation??defaults?.orientation??(raw.id?'landscape':'wide'),['wide','landscape','portrait']);
  if(deck){
    out.mode=one(raw.mode??'slides',Object.keys(PRESENTATION_MODES));
    if(out.mode==='side-by-side')out.presenterSide=one(raw.presenterSide??'left',['left','right']);
    if(out.mode==='studio')out.editorial=string(raw.editorial??'',300);
  }
  if(deck||explainer){
    // Reading a pre-theme series must not opt existing episodes into packaging.
    out.graphicStyle=raw.graphicStyle??defaults?.graphicStyle??FOLIO_STYLE;
    if(!visualTemplate(out.graphicStyle))fail('invalid');
    out.themeScope=one(raw.themeScope??defaults?.themeScope??'graphics',['show','graphics']);
    const n=raw.seconds??60;
    if(!Number.isInteger(n)||n<(deck?15:8)||n>(deck?300:180))fail('invalid');
    out.seconds=n;
    out.audience=string(raw.audience??'',deck?120:240);
    if(explainer||out.mode==='studio')out.style=string(raw.style??'',deck?240:500);
    if(explainer)out.director=one(raw.director??false,[true,false]);
  }
  const media=mediaSettings(raw.media);
  if(media)out.media=media;
  return out;
}

// For use by the CLI/MCP only. The existing create contract still requires
// independent explicit rights and portrait approval; never fetch a second model.
export function episodeInput(show,input){
  if(show.type!==input.type||input.mode!==undefined&&input.mode!==(show.mode??PROJECT_TYPES[show.type].mode)||
     input.orientation!==undefined&&input.orientation!==(show.orientation||(show.mode==='vertical'?'portrait':'landscape'))||
     show.presenterId&&(input.anchor||input.anchorAsset||input.voiceRef||input.presenterId&&input.presenterId!==show.presenterId))
    fail('invalid');
  return {language:show.language,captions:show.caption!=='off',
    ...(show.type==='explainer'||show.type==='presentation'?
      {graphicStyle:show.graphicStyle??FOLIO_STYLE,themeScope:show.themeScope??'graphics'}:{}),...input,
    ...(show.presenterId?{presenterId:show.presenterId}:{}),...(show.mode?{mode:show.mode}:{}),
    ...(show.orientation?{orientation:show.orientation}:{}),
    ...(show.presenterSide?{presenterSide:input.presenterSide??show.presenterSide}:{}),
    ...(show.mode==='studio'?{design:input.design??studioStyle(show.style).design}:{})};
}

// Apply a snapshot, not a live link. Only new episodes get these fields.
export function episodeDefaults(show,draft){
  draft.showDefaults={caption:show.caption==='off'?'classic':show.caption,delivery:show.delivery};
  if(show.type==='explainer'){
    draft.explainerDraft.director={enabled:!draft.explainer&&show.director,topic:'',style:show.style,
      seconds:show.seconds,audience:show.audience};
    if(draft.explainer&&show.style)draft.explainer.directorStyle=show.style;
  }
  if(show.type==='presentation'){
    Object.assign(draft.deckWork,{runtime:show.seconds,audience:show.audience});
    if(show.mode==='studio')draft.deckWork.studio={style:show.style,editorial:show.editorial};
  }
  return draft;
}
function blankEpisode(show,title,look,profile){
  const {type,language}=show;
  const draft={profile,title:string(title,60,true),mode:type==='free'?show.mode:PROJECT_TYPES[type].mode,
    consent:false,anchorApproved:false,voiceApproved:false,aiLabel:true,captions:show.caption!=='off',
    stage:'studio',tailAnchor:true,anchor:'',voiceRef:'',motionRef:'',
    scenes:[{text:'',language,layout:'host',motion:'steady',audio:'',avatar:'',broll:'',visual:{kind:'card',title:'',body:''}}]};
  if(type==='explainer'||type==='presentation'){
    draft.graphicStyle=show.graphicStyle;
    draft.themeScope=show.themeScope;
  }
  if(look)Object.assign(draft,{anchor:look.anchor,anchorApproved:true,anchorApprovedMethod:look.method,
    anchorApprovedShot:look.shot,anchorApprovedPosition:look.position,anchorTab:'existing',anchorSize:look.size,
    stage:look.stage,voiceRef:look.voiceRef||''});
  if(type==='manuscript')draft.manuscriptLanguage=language;
  if(draft.mode==='talk'&&['portrait','wide'].includes(show.orientation))draft.outputFormat=show.orientation;
  if(type==='presentation')draft.deckWork={mode:show.mode,language,pages:[],pageNotes:{},preview:null,
    ...(show.presenterSide?{presenterSide:show.presenterSide}:{})};
  if(type==='explainer')draft.explainerDraft={language,text:'',resources:''};
  const ratio=anchorAspect(...String(look?.size).split('×').map(Number));
  if(ratio&&ratio!=='4:3'){
    if(ratio!==frameAspect(projectFrameTarget(draft)))throw Error('栏目与定妆照画幅不匹配。 / Series and portrait framing do not match.');
    draft.nativeAspect=ratio;
  }
  return episodeDefaults(show,draft);
}
export function createShowShelf({root,shelf,projects,profile}){
  const dir=join(root,'shows'),filename=id=>join(dir,id+'.json');
  async function read(id,rev){
    if(typeof id!=='string'||!key.test(id))fail('invalid');
    let row;
    try{row=JSON.parse(await readFile(filename(id),'utf8'));}
    catch{fail('changed');}
    if(!object(row)||row.id!==id||row.v!==1||!Number.isSafeInteger(row.rev)||row.rev<1||
       rev!==undefined&&row.rev!==rev||typeof row.updated!=='string')fail('changed');
    return {id,v:1,rev:row.rev,updated:row.updated,...showSettings(row)};
  }
  async function getLook(show,verify){
    if(!show.presenterId)return null;
    const look=(await shelf({action:'list'})).looks.find(l=>l.id===show.presenterId&&!l.archived&&!l.missing);
    if(!look)fail('look');
    if(show.mode==='vertical'&&offCenterAnchor(look.position))fail('center');
    return verify?shelf({action:'select',id:look.id,rev:look.rev}):look;
  }
  async function act(body){
    if(!object(body))fail('invalid');
    const {action,id,rev}=body;
    if(action==='list'){
      const files=await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
      const shows=[];let damaged=0;
      for(const file of files){
        if(!file.endsWith('.json')||!key.test(file.slice(0,-5)))continue;
        try{shows.push(await read(file.slice(0,-5)));}catch{damaged++;}
      }
      return {shows:shows.sort((a,b)=>b.updated.localeCompare(a.updated)),damaged};
    }
    if(action==='add'&&(id!==undefined||rev!==undefined))fail('invalid');
    if(action!=='add'&&!Number.isSafeInteger(rev))fail('changed');
    const old=action==='add'?null:await read(id,rev);
    if(action==='read')return old;
    if(action==='episode'){
      const draft=blankEpisode(old,body.title,await getLook(old,true),profile);
      const project=await projects.create({type:old.type,draft});
      return {id:project.id};
    }
    if(action==='remove'){
      // Retain a non-listed local copy; do not touch projects or presenter assets.
      await rename(filename(id),join(dir,id+'.'+randomBytes(8).toString('hex')+'.removed'));
      return {removed:true};
    }
    if(!['add','update'].includes(action))fail('invalid');
    // Preserve the stored choice on updates from older clients that omit it.
    const settings=showSettings(body.settings,old??{themeScope:'show'});
    await getLook(settings,false);
    if(settings.media)await inspectShowMedia(root,settings.media);
    const next={v:1,id:old?.id||'show-'+randomBytes(12).toString('hex'),rev:(old?.rev||0)+1,
      updated:new Date().toISOString(),...settings};
    await mkdir(dir,{recursive:true});
    const tmp=join(dir,next.id+'.'+randomBytes(8).toString('hex')+'.tmp');
    await writeFile(tmp,JSON.stringify(next),{flag:'wx'});
    await rename(tmp,filename(next.id));
    return next;
  }
  let tail=Promise.resolve();
  return body=>{
    const pending=tail.then(()=>act(body));
    tail=pending.catch(()=>{});
    return pending;
  };
}
