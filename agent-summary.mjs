// Review the selected recipe using the same sizing and gesture builders as
// production. Never treat an audition, an estimate or an old job as approval.
import {PROFILE,previewVideoPrompt} from './profile.mjs';
import {nativeVideoSize} from './dist/output-options.js';
import {sizeFor} from './render.mjs';
import {aspectLabel} from './agent-aspect.mjs';
import {PRESENTER_GESTURES} from './prompt-language.mjs';
import {hasApprovedAudio} from './dist/audio-review.js';
import {pictureChoice} from './dist/edit-state.js';

const moments={opening:'Opening',closing:'Closing',phrase:'On phrase',after_phrase:'After phrase',whole:'Throughout',pause:'Pause'};
const sourceNames={cutout:['原照抠图合成','Original photo cutout'],import:['已导入的定妆照','Imported portrait'],
  h3:['H3 重绘','H3 redraw'],unknown:['来源未记录','Source not recorded']};

// Describe the input that will actually be composed. A direction, a presenter
// take or a source chart retained behind adopted HTML is not another layer.
function visualInput(plan,s,row){
  const none={role:'host',source:'none',kinds:[]};
  if(plan.mode!=='lecture'||plan.explainer&&s.explainerKind==='host')return none;
  const role=['layered','host'].includes(s.layout)?'overlay':s.layout;
  // normalizePlan also gives a title-only explainer an implicit card. That
  // fallback is not an authored animated graphic.
  const implicitCard=plan.explainer&&s.id&&s.graphic?.kind==='card'&&!s.graphic.explicit;
  const graphic=(plan.explainer||plan.presentation)&&s.graphic?.kind&&s.graphic.kind!=='original'&&!implicitCard;
  const source=s.animationHtml?'html':s.broll?(/\.(mp4|webm|mov)$/iu.test(s.broll)?'video':'image'):
    graphic?'graphic':String(s.visual?.title||'').trim()?'text-card':null;
  if(!source)return none;
  if(row?.errors?.some(issue=>issue==='visual'||issue==='slide'))return {role,source,kinds:[],available:false};
  const kinds=['visual'];
  if(role==='overlay'||role==='board')kinds.push(role);
  if(source==='graphic')kinds.push('graphic');
  if(source==='html')kinds.push('html',...(role==='overlay'?['html-overlay']:[]));
  if(source==='html'||source==='video'||source==='graphic'&&s.graphic.animation==='reveal')kinds.push('animation');
  return {role,source,kinds};
}

const requiredNames={visual:'辅助画面',overlay:'人物叠层',animation:'动画',html:'HTML 动画',
  'html-overlay':'人物叠加 HTML 动画',graphic:'内置图解',board:'全屏图解或素材'};
const rounded=n=>Math.round(n*1e6)/1e6;
function totals(scenes){
  // Never count an incomplete set of auditioned clips as a complete runtime.
  const sum=key=>scenes.length&&scenes.every(s=>Number.isFinite(s.audio[key])&&s.audio[key]>0)?
    rounded(scenes.reduce((total,s)=>total+s.audio[key],0)):null;
  return {measuredSeconds:sum('measuredSeconds'),alignedSeconds:sum('alignedSeconds'),estimateSeconds:sum('estimateSeconds')};
}

export function checkExpectations(production,expectations,lang){
  const {targetSeconds,visuals=[]}=expectations;
  const zh=lang==='zh',issues=[],timing={...production.timing};
  if(targetSeconds!==undefined){
    const toleranceSeconds=expectations.toleranceSeconds??targetSeconds*0.1;
    const minSeconds=rounded(Math.max(0,targetSeconds-toleranceSeconds)),maxSeconds=rounded(targetSeconds+toleranceSeconds);
    const actual=timing.alignedSeconds;
    const outsideSeconds=actual===null?null:rounded(actual-Math.min(maxSeconds,Math.max(minSeconds,actual)));
    Object.assign(timing,{targetSeconds,toleranceSeconds:rounded(toleranceSeconds),minSeconds,maxSeconds,
      deltaSeconds:actual===null?null:rounded(actual-targetSeconds),outsideSeconds});
    if(actual===null)issues.push({code:'durationUnknown',message:zh?
      '请先采用全部所选音轨并检查对齐时长，不能用文稿估时验收。':
      'Approve all selected audio and check frame-aligned timing. Text estimates cannot verify duration.'});
    else if(outsideSeconds!==0)issues.push({code:'duration',message:zh?
      `按帧对齐后为 ${actual} 秒，超出约定范围 ${minSeconds}–${maxSeconds} 秒。`:
      `Frame-aligned duration is ${actual}s, outside the agreed ${minSeconds}–${maxSeconds}s range.`});
  }
  for(const {scene,kind} of visuals){
    const actual=production.scenes.find(s=>s.scene===scene)?.visual;
    if(!actual)issues.push({scene,kind,code:'notSelected',message:zh?
      `第 ${scene} 段不在本次选择范围内，请核对段号。`:`Scene ${scene} is outside this selection. Check the scene number.`});
    else if(!actual.kinds.includes(kind))issues.push({scene,kind,actual,code:'visual',message:zh?
      `第 ${scene} 段没有满足「${requiredNames[kind]}」的画面输入，请核对分镜和已采用的素材。`:
      `Scene ${scene} has no matching “${kind}” input. Review the storyboard and adopted assets.`});
  }
  return {ok:issues.length===0,timing,issues};
}

function gestures(plan,s,zh){
  if(!s.text?.trim())return [];
  try{
    const preview=previewVideoPrompt({scene:s,mode:plan.mode,hasMotionReference:Boolean(plan.motionRef)});
    const rows=(preview.editRows||[]).map(c=>({
      when:c.when,kind:c.kind,cue:c.cue,
      label:zh?c.label+'：'+(c.directionZh||c.direction):
        moments[c.when]+(c.cue?' “'+c.cue+'”':'')+': '+c.direction
    }));
    if(preview.prompt?.includes(PRESENTER_GESTURES.en))
      rows.push({when:'whole',kind:'natural',label:zh?PRESENTER_GESTURES.zh:PRESENTER_GESTURES.en});
    return rows;
  }catch{
    // An invalid draft must remain inspectable, not display fallback gestures.
    return [{kind:'invalid',label:zh?'请检查本段台词及动作。':'Check this segment’s dialogue and gestures.'}];
  }
}

export function productionSummary(plan,lang,{rows,indices}={}){
  const zh=lang==='zh',tr=(cn,en)=>zh?cn:en;
  const format=plan.mode==='talk'?plan.outputFormat:
    (plan.presentation??plan.deckWork)?.mode==='vertical'?'portrait':undefined;
  const [width,height]=sizeFor(plan.mode,format);
  const aspect=width*3===height*4?'4:3':width>height?'16:9':'9:16';
  const method=Object.hasOwn(sourceNames,plan.anchorApprovedMethod)?plan.anchorApprovedMethod:'unknown';
  const scenes=plan.scenes.map((s,i)=>{
    const row=rows?.[i];
    const mode=row?.mode||(plan.mode==='lecture'&&s.layout==='board'?'board':pictureChoice(s)==='reuse'?'reuse':'new');
    const approved=hasApprovedAudio(s);
    const measuredSeconds=approved&&Number.isFinite(s.audioApproval.seconds)?s.audioApproval.seconds:null;
    const first=mode==='new',tail=first&&plan.tailAnchor!==false&&!plan.motionRef;
    const frames=!first?'none':!tail?'first':row?.fallback?'fallback':
      Number.isFinite(row?.seconds)?'both':'pending';
    const frameLabel={
      none:mode==='reuse'?tr('复用画面，不重新生成人物','Reused footage; no new take'):tr('纯图解，无人物','Graphics only'),
      first:plan.motionRef?tr('定妆首帧 + 动作参考','Portrait first frame + motion reference'):tr('仅定妆首帧','Portrait first frame only'),
      fallback:tr('因时长限制仅使用首帧','First frame only due to duration'),
      both:tr('首尾使用同一定妆照','Same portrait at both ends'),
      pending:tr('计划首尾使用同一定妆照，待音轨预检','Matching first and last frames planned; verify audio timing')
    }[frames];
    return {scene:(indices?.[i]??i)+1,mode,frames,frameLabel,visual:visualInput(plan,s,row),gestures:first?gestures(plan,s,zh):[],
      audio:{approved,asset:approved?s.audio:null,measuredSeconds,estimateSeconds:s.estimateSeconds??null,
        alignedSeconds:approved&&Number.isFinite(row?.seconds)?row.seconds:null,
        label:approved?tr('已采用','Approved'):tr('尚未采用','Not approved')}};
  });
  return {source:rows?'preflight':'draft',output:{width,height,aspect,label:aspectLabel(aspect,lang),fps:PROFILE.fps,
      ...(plan.nativeAspect?{nativeAspect:plan.nativeAspect,raster:nativeVideoSize(plan.nativeAspect),framing:tr('按定妆画幅满幅生成','Generated at the approved aspect')}:
        format==='wide'?{wideCropTop:plan.wideCropTop??null,
        framing:plan.wideCropTop==null?tr('保留全高，侧边柔化延展','Full height with softened sides'):tr('满幅裁切','Full-bleed crop')}:{})},
    portrait:{asset:plan.anchor||null,approved:Boolean(plan.anchor&&plan.anchorApproved),method,
      label:sourceNames[method][zh?0:1],stage:plan.stage,backdropId:plan.backdropId},
    timingNote:tr('文字估时仅供参考，先试音，不要据此删稿。按实测音轨核对每段时长，超限时优先保留原文并拆段。',
      'Estimates are advisory. Audition before changing any words. Check measured audio; split overlong takes without cutting copy.'),
    limits:{minSeconds:PROFILE.minSeconds,maxSeconds:PROFILE.maxSeconds},timing:totals(scenes),scenes};
}
