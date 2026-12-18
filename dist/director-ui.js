import {bindAttr,setText,t,uiLanguage} from './ui-language.js';
import {directorRequest} from './ai-settings.js';
import {hasApprovedAudio} from './audio-review.js';
import {studioAnimationRole} from './presentation-options.js';
import {previousBeats,directorTiming} from './explainer-options.js';

const $=id=>document.getElementById(id);
const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const speech=s=>/[\p{L}\p{N}]/u.test(s||'');
function make(tag,cls='',zh='',en=''){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(zh)setText(node,()=>tr(zh,en));
  return node;
}
function button(id,zh,en,cls=''){
  const node=make('button',cls,zh,en);
  node.id='director-'+id;node.type='button';
  return node;
}
function field(id,zh,en,max,rows=0,placeholder=null){
  const label=make('label','',zh,en),control=make(rows?'textarea':'input');
  if(rows)control.rows=rows;
  if(max)control.maxLength=max;
  if(placeholder)bindAttr(control,'placeholder',()=>tr(...placeholder));
  control.id='director-'+id;label.append(control);
  return {label,control};
}
function recipient(provider){
  const cfg=provider();
  if(!cfg.provider||cfg.provider==='rules')return '';
  return cfg.label+(cfg.provider==='api'?' · '+cfg.baseUrl:'');
}
function settingsBar(id,provider){
  const row=make('div','ad-settings'),summary=make('span','quiet');
  const settings=button(id+'-settings','通用设置','Settings','text-button');
  settings.onclick=()=>$('open-settings').click();
  row.append(summary,settings);
  function sync(){
    setText(summary,()=>recipient(provider)||(id==='preview'?
      tr('无需配置模型即可找回 Agent 提交的预演。网页重新创作需要连接 Codex CLI 或模型 API。',
        'Recover an Agent rehearsal without configuring a model. Connect Codex CLI or a model API for new work in the editor.'):
      tr('请先连接 Codex CLI 或模型 API。','Connect Codex CLI or a model API first.')));
  }
  return {row,sync};
}

// Mirror the media retained by the explainer's apply step. A still image on
// a board, unlike a trimmed video, cannot carry over to a presenter overlay.
export function keepsStoryboardMedia(previous,next){
  if(!previous||!next||previous.text!==next.text?.trim()||previous.language!==next.language)return false;
  return Boolean((next.kind==='board'||next.kind==='overlay'&&(previous.animation||previous.animationHtml))&&
    (previous.broll||previous.animationHtml));
}

// Compare normalized proposals against the live timeline, not an older outline.
// Only an unchanged line in the same position can keep its approved sound.
export function confirmDirectorReplacement(data,proposed){
  if(!data.explainer||!data.scenes.some(s=>s.graphic||s.audio||s.captionTrack||s.broll||s.animationHtml||
    s.avatar||s.timelineTake||s.voiceDrafts?.length))return true;
  const narration=[],layout=[],linked=[],replaced=[],fallback=[];
  data.scenes.forEach((s,i)=>{
    const next=proposed[i],changed=!next||s.text!==next.text||s.language!==next.language;
    const moved=next&&next.kind!==s.explainerKind;
    if(changed)narration.push(i+1);
    if(moved)layout.push(i+1);
    if(JSON.stringify(s.graphic)!==JSON.stringify(next?.graphic)){
      if(s.graphic)replaced.push(i+1);
      if(next?.graphic&&keepsStoryboardMedia(s,next))fallback.push(i+1);
    }
    if(changed&&(s.audio||s.captionTrack||s.voiceDrafts?.length||s.timelineTake||s.avatar||s.animationHtml||s.broll)||
      moved&&(s.avatar||s.animationHtml||s.broll||s.timelineTake))linked.push(i+1);
  });
  if(!narration.length&&!layout.length&&!replaced.length&&!fallback.length&&proposed.length===data.scenes.length)return true;
  const details=[
    tr('应用 AI 分镜？','Apply the AI storyboard?'),
    tr('片段数：','Segments: ')+data.scenes.length+' → '+proposed.length,
    narration.length&&tr('台词、语言、顺序改变或移除：','Narration, language, order or removal: ')+narration.join(', '),
    layout.length&&tr('版式改变：','Layout changes: ')+layout.join(', '),
    replaced.length&&tr('以下片段的原图解将被替换或移除：','Built-in graphics will be replaced or removed in segments: ')+replaced.join(', '),
    fallback.length&&tr('以下片段仍播放已有素材，移除素材后才显示新图解：','Existing media will still play. Remove it to show the new graphic in segments: ')+fallback.join(', '),
    linked.length&&tr('受影响的现有素材：第 '+linked.join('、')+' 段。','Segments with affected assets: '+linked.join(', ')+'.'),
    tr('换词或换序会解除原音轨、字幕和画面的关联；改版式可能移除不兼容的画面。原文件不删除。取消保留当前制作区。',
      'Changing lines or order detaches linked audio, captions and visuals. Layout changes can remove incompatible visuals. Files are retained. Cancel to keep the current timeline.')
  ];
  return confirm(details.filter(Boolean).join('\n'));
}

// Keep the original source controls and fast, offline planner intact. Nothing is
// sent to a model on mode change, typing or restoring an existing project.
export function makeDirectorPlanner({request,provider,controls,script,draftButton,onChange}){
  const bar=make('div','ad-switch');
  const quick=button('quick','快速编排','Quick outline'),direct=button('creative','AI 导演','AI Director');
  bar.setAttribute('role','group');bindAttr(bar,'aria-label',()=>tr('编排方式','Planning method'));
  bar.append(quick,direct);
  const box=make('div','ad-brief'),inputRow=make('div','ad-inputs');
  const topic=field('topic','选题或创作目标','Topic or creative goal',600,2,
    ['例如：为什么地铁线路图看起来不像真实地图？有原稿时可留空。','For example, why do subway maps distort geography? Optional if you have a script.']);
  const seconds=field('seconds','目标时长（秒）','Target (seconds)');
  seconds.control.type='number';seconds.control.min='8';seconds.control.max='180';seconds.control.step='1';
  const audience=field('audience','观众（选填）','Audience (optional)',240,0,['例如：通勤族','e.g. daily commuters']);
  const style=field('style','画面风格与要求（选填）','Visual direction (optional)',500,2,
    ['例如：浅色地图手绘风，线路跟随讲解逐步展开。','e.g. Light hand-drawn maps, with routes revealed as the story unfolds.']);
  const fields={topic,seconds,audience,style};
  const guide=make('p','quiet','给一个主题即可生成讲稿和分镜。下方如有原稿，按原文分段，不改写。请核对事实和出处。','Enter a topic for a script and storyboard. An existing script below is split without rewriting. Verify facts and sources.');
  inputRow.append(topic.label,seconds.label,audience.label,style.label);
  box.append(guide,inputRow);
  const modelBar=settingsBar('plan',provider);
  const notice=make('div','ad-disclosure');
  notice.append(modelBar.row,make('p','quiet','生成分镜会将选题、原稿、笔记和创作要求交给所选模型，可能产生费用。不发送人物或音频，不调用 H3。','Planning sends the topic, script, notes and directions to the selected model. Fees may apply. No portrait, audio or H3 generation.'));
  const intro=controls.querySelector(':scope > p'),hint=draftButton.parentNode.nextElementSibling;
  const concept=make('p','ad-concept');
  controls.prepend(bar,box);draftButton.parentNode.before(notice);$('explainer-timeline').before(concept);
  let enabled=false,dirty=false;
  function restore(value){
    enabled=value?.enabled===true;dirty=Boolean(value);
    for(const [k,{control}] of Object.entries(fields))control.value=value?.[k]??(k==='seconds'?60:'');
  }
  function settings(){
    if(!enabled&&!dirty)return {};
    return {director:{enabled,topic:topic.control.value,seconds:seconds.control.valueAsNumber||null,
      audience:audience.control.value,style:style.control.value}};
  }
  function stale(input,resources){
    if(!input.director)return enabled;
    const now=settings().director;
    return !enabled||input.resources!==resources||Object.keys(fields).some(k=>now[k]!==input.director[k]);
  }
  function ready(){
    return enabled?Boolean(recipient(provider)&&seconds.control.value&&seconds.control.checkValidity()&&
      (speech(topic.control.value)||speech(script.value))):speech(script.value);
  }
  for(const {control} of Object.values(fields))control.oninput=()=>{dirty=true;onChange();};
  quick.onclick=()=>{if(enabled){enabled=false;onChange();}};
  direct.onclick=()=>{if(!enabled){enabled=dirty=true;onChange();topic.control.focus();}};
  function sync({busy,board}){
    direct.disabled=quick.disabled=busy;
    quick.setAttribute('aria-pressed',String(!enabled));direct.setAttribute('aria-pressed',String(enabled));
    for(const {control} of Object.values(fields))control.disabled=busy;
    intro.hidden=hint.hidden=enabled;box.hidden=notice.hidden=!enabled;
    controls.closest('#explainer-entry').querySelector(':scope > .section-head .chip').hidden=enabled;
    setText(draftButton,()=>enabled?tr('AI 创作分镜','Plan with AI'):t('explainer.plan'));
    if(enabled)modelBar.sync();
    concept.hidden=!board?.concept;
    if(!concept.hidden)setText(concept,()=>{
      // Edits made after planning change duration and the number of full boards.
      // Keep the readout tied to the editable draft rather than the first response.
      const {presenterPercent:pct,seconds:time,longestBoard:longest,custom}=directorTiming(board.scenes);
      const sec=Math.round(time),full=Math.round(longest);
      const goal=board.input?.director?.seconds;
      return [tr('创作思路 · ','Creative direction · ')+board.concept,
        tr('预计 '+sec+' 秒','Est. '+sec+'s'),
        board.input?.text?.trim()?tr('按原稿时长','Length follows the script'):goal?tr('目标 '+goal+' 秒','Target '+goal+'s'):'',
        tr('人物出镜约 '+pct+'%','Presenter ~'+pct+'%'),
        full?tr('最长连续全屏图解 '+full+' 秒','Longest full-screen graphic run: '+full+'s'):'',
        custom?tr(custom+' 段为动画构想，需在采用配音后预演或添加素材',custom+' animation ideas need rehearsal after narration approval or supplied media'):''
      ].filter(Boolean).join(' · ');
    });
  }
  async function plan({director,language,text,resources}){
    const cfg=provider(),{topic,style,audience,seconds}=director;
    const result=await request('/api/director/plan',{...directorRequest(cfg),ui:uiLanguage(),language,
      topic,script:text,resources,audience,style,seconds});
    if(cfg.revision!==provider().revision)throw Error(tr('AI 设置已更改，未覆盖分镜。','AI settings changed. The storyboard was not overwritten.'));
    return result;
  }
  return {restore,settings,stale,ready,sync,plan};
}
export function addDirectionFields(item,scene,prefix,onEdit){
  const grid=make('div','ad-direction'),gesture=make('label','','人物动作建议','Suggested gesture');
  const options=make('select');options.id=prefix+'-motion';
  for(const motion of ['steady','question','emphasis','count']){
    const option=setText(make('option'),()=>t('perf.'+motion));option.value=motion;options.add(option);
  }
  const brief=field(prefix+'-brief','动画设计（可编辑）','Animation direction (editable)',800,3);
  brief.control.value=scene.directorBrief||'';options.value=scene.motion||'steady';
  gesture.append(options);
  const show=()=>{gesture.hidden=scene.kind==='board';brief.label.hidden=scene.kind==='host';};
  $(prefix+'-kind').addEventListener('input',()=>queueMicrotask(show));
  options.oninput=()=>{scene.motion=options.value;onEdit();};
  brief.control.oninput=()=>{scene.directorBrief=brief.control.value;onEdit();};
  grid.append(brief.label,gesture);item.append(grid);show();
}

// The project draft stores only the selected visual. Rehearsals can be
// recovered locally; never persist API keys or permission to send frames.
const htmlId=/^h-[a-f0-9]{16}\.html$/u;
const videoUrl=/^\/animation-preview\/preview-[a-f0-9]{24}\.mp4$/u;
// An arbitrary uploaded HTML document is not a revision source. The server
// also requires a matching, project- and scene-bound Director receipt.
function directorAsset(source){
  const {animationMeta:meta,animationHtml:id}=source||{};
  return htmlId.test(id)&&meta?.asset===id&&/^AI Director · [1-9]\d?\.html$/u.test(meta.name)?id:'';
}
export const rehearsalRole=(data,s)=>data.presentation?studioAnimationRole(data,s):
  data.explainer&&['overlay','board'].includes(s?.explainerKind)?s.explainerKind:'';
export const rehearsalReady=(data,s)=>{
  const role=rehearsalRole(data,s);
  return Boolean(role&&data.consent&&hasApprovedAudio(s)&&(role==='board'||data.anchorApproved&&data.anchor));
};
export const rehearsalStamp=(data,s)=>JSON.stringify([data.anchor,data.anchorApproved,data.consent,data.explainer,data.captions,data.aiLabel,data.tailAnchor,
  data.presentation,data.deckWork?.pageNotes,s.graphic,s.pages,s.evidence,data.scenes.indexOf(s),data.scenes.length,
  s.explainerKind,s.layout,s.text,s.language,s.visual,s.explainerSource,s.directorBrief,s.audio,s.audioApproval,
  s.captionTrack,s.broll,s.animationHtml,s.animation,previousBeats(data.scenes,data.scenes.indexOf(s))]);
function concern(s,candidate){
  const report=candidate.checks;
  if(candidate.reviewed!==true||!report||!(report.sampled>0))
    return tr('未完成复核，请手动检查。','Review incomplete. Check manually.');
  if(report.suspect===true||report.blank!==false||report.static!==false||report.opaque!==false)
    return tr('请手动检查动效、透明度和画面内容。','Check the motion, opacity and visible content manually.');
  if(s.layout==='layered'&&(!(report.centerCoverage<=.1)||!(report.captionCoverage<=.1)))
    return tr('人物或字幕附近可能有遮挡，请手动检查。','Possible obstruction near the presenter or subtitles. Check manually.');
  return '';
}
export function verifyReceipt(result,role){
  const range=result?.media?.animation;
  if(!role||!videoUrl.test(result?.url)||!htmlId.test(result?.media?.animationHtml)||!range||
    (role==='overlay'?range.layer!=='transparent':Boolean(range.layer)))
    throw Error(tr('未收到有效预演。','Invalid rehearsal receipt.'));
}
// A prior render may no longer be linked to the current timeline. In that
// case the ordinary manual path can choose reuse instead of paying for a retake.
async function noPriorRender(request,projectId){
  let offset=0;
  do{
    const {items,total,active}=await request('/api/jobs?project='+projectId+'&offset='+offset);
    if(active||!Array.isArray(items)||!Number.isSafeInteger(total)||items.some(j=>j.kind==='test'||j.kind==='full'))return false;
    offset+=items.length;
    if(offset>=total)return true;
    if(!items.length)return false;
  }while(offset<500);
  return false;
}
const phases={
  writing:['设计并编写动画','Designing the animation'],preview:['合成预演','Composing rehearsal'],
  review:['检查画面','Checking composition'],repair:['调整动画','Revising animation'],
  done:['正在接收预演','Receiving rehearsal'],failed:['检查任务状态','Checking status']
};

export function makeDirectorPreview({request,provider,getData,getProject,getIndex,flush,active,onDirecting,onMedia,locked}){
  const shelf=make('details','ad-rehearsal');shelf.id='director-preflight';shelf.hidden=true;
  const summary=make('summary'),title=make('strong','','AI 导演 · 动画预演','AI Director · Animation rehearsal');
  const counter=make('span','quiet'),grid=make('div','ad-preview-grid'),tools=make('div','ad-tools');
  summary.append(title,counter);
  const prompt=make('p','ad-current'),settings=settingsBar('preview',provider);
  const feedback=field('feedback','本段创作或修改要求（选填）','Direction or revisions for this segment (optional)',500,2);
  const hint=make('p','quiet','本地预演使用已采用的配音和静态定妆照，不调用 H3。默认向模型发送制作文字、图解和布局。批量创作保留已选的图解；要改为原创动画，可在该段单独预演。','Local rehearsals use approved narration and a still portrait, not H3. Text, graphic data and layout go to the model by default. Batch creation preserves selected diagrams. Rehearse a specific segment to try original animation instead.');
  const slideHint=make('p','quiet','仅改绘图解支持预演。创作时会发送本段台词、图解、引用文字、风格和布局。跳过原始幻灯片；采用后可在「画面素材」恢复原图解。不调用 H3。',
    'Rehearse redesigned graphics only. Creation sends narration, graphic, citations, style and layout. Original slides are skipped. Restore the graphic in Visuals at any time. No H3 run.');
  const sourceLabel=make('label','ad-source','本段动效起点','Starting point for this segment');
  const prior=make('select');prior.id='director-prior';prior.autocomplete='off';
  const scratch=make('option','','重新设计 · 不发旧代码','Start over · no previous code');
  const candidateSource=make('option','','修改上次预演','Revise last rehearsal');
  const appliedSource=make('option','','修改已采用的导演动效','Revise applied Director animation');
  scratch.value='';candidateSource.value='preview';appliedSource.value='applied';
  prior.append(scratch,candidateSource,appliedSource);
  sourceLabel.append(prior,make('span','quiet','选择修改旧版会把该版动画 HTML 源码发给当前模型。仅限单段；不发送自己上传的 HTML。','Revising sends the selected animation’s HTML source to the current model. Single segment only; your uploaded HTML is excluded.'));
  const visionLabel=make('label','ad-vision'),vision=make('input');
  vision.type='checkbox';vision.id='director-vision';vision.autocomplete='off';
  visionLabel.append(vision,make('span','','同意把预演截图（可能含人像和字幕）发给当前模型做画面复核。可能增加费用。','Send rehearsal frames, potentially including my portrait and captions, to this model for visual review. Additional fees may apply.'));
  const automaticLabel=make('label','ad-vision'),automatic=make('input');
  automatic.type='checkbox';automatic.id='director-continue';automatic.autocomplete='off';
  automaticLabel.append(automatic,make('span','','全片预演通过后采用动画，继续到全片生成确认','Use passing rehearsals and continue to full render confirmation'));
  const automaticHint=make('p','quiet','仅限新片：先确认定妆和全部音轨，不得有旧画面或预演。复核异常会停下。生成前另行确认 H3 用量。','New videos only. Approve the portrait and all audio first, without prior visuals or rehearsals. Review issues pause the handoff. Confirm H3 cost separately.');
  const actions=make('div','row'),one=button('preview','预演本段','Rehearse segment','primary');
  const batch=button('batch','',''),stop=button('stop','本段结束后停止','Stop after current segment','text-button');
  const reason=make('p','quiet'),progress=make('progress'),note=make('p','quiet');
  progress.removeAttribute('value');bindAttr(progress,'aria-label',()=>tr('动画预演进度','Rehearsal progress'));
  note.setAttribute('role','status');actions.append(one,batch,stop);
  const continuity=make('p','quiet','为衔接画面，创作和复核还会参考前两段的台词、图解要点与导演说明，不附带前段图片、录音或代码。',
    'Creation and review use narration, diagram details and directions from up to two preceding segments, without their images, audio or code.');
  tools.append(prompt,feedback.label,sourceLabel,settings.row,hint,slideHint,continuity,visionLabel,automaticLabel,automaticHint,actions,reason,progress,note);
  const monitor=make('div','ad-monitor'),player=make('video'),review=make('p','quiet'),adoptActions=make('div','row');
  player.controls=true;player.playsInline=true;player.preload='metadata';
  bindAttr(player,'aria-label',()=>tr('本段定妆预演','Rehearsal for selected segment'));
  const adopt=button('adopt','采用本段动画','Use this animation','primary');
  const adoptAll=button('adopt-all','',''),film=button('film','继续生成全片…','Continue to full render…','text-button');
  const recover=button('recover','找回上次预演','Recover last rehearsal','text-button');
  const help=make('p','quiet','预演保存在本机项目数据目录，刷新或断线后可按段找回。导出项目仅含已采用的动画，不含预演视频。','Rehearsals stay in local project storage. Recover each segment after reloading or disconnecting. Project exports include applied animations, not rehearsal videos.');
  const warning=make('p','ad-warning');warning.setAttribute('role','alert');warning.id='director-warning';
  adoptActions.append(adopt,adoptAll,film,recover);monitor.append(player,warning,review,adoptActions,help);
  grid.append(tools,monitor);shelf.append(summary,grid);$('scene-timeline').after(shelf);
  const candidates=new WeakMap(),instructions=new WeakMap();
  let running=false,recovering=false,stopAfter=false,current=null,shown='',msg=null,error=false,revision=-1;
  function restore(){
    current=null;prior.value='';vision.checked=automatic.checked=false;msg=null;error=false;
    shelf.open=Boolean(getData()?.explainer?.directorConcept);
    clearVideo();
  }
  function clearVideo(){
    if(!shown)return;
    shown='';player.pause();player.removeAttribute('src');player.load();
  }
  const presentable=s=>Boolean(rehearsalRole(getData(),s));
  const eligibility=rehearsalReady,stamp=rehearsalStamp;
  function fresh(d,s){
    const c=candidates.get(s);
    return Boolean(c&&stamp(d,s)===c.stamp&&eligibility(d,s));
  }
  function previousId(d,s){
    return prior.value==='applied'?directorAsset(s):
      prior.value==='preview'&&fresh(d,s)?directorAsset(candidates.get(s)?.media):'';
  }
  function todo(d){
    return d.scenes.filter(s=>eligibility(d,s)&&!fresh(d,s)&&(d.presentation||!s.graphic));
  }
  function unapplied(d){
    return d.scenes.filter(s=>fresh(d,s)&&!candidates.get(s).applied);
  }
  const pristine=d=>!d.presentation&&d.consent&&d.anchorApproved&&d.anchor&&d.scenes.some(presentable)&&
    d.scenes.every(s=>hasApprovedAudio(s)&&!s.timelineTake&&!s.avatar&&s.videoSource!=='reuse'&&
      !s.broll&&!s.animationHtml&&!s.animation&&!s.graphic&&!s.voicePending);
  const canContinue=d=>pristine(d)&&!d.scenes.some(s=>candidates.has(s))&&!$('manuscript-film').disabled;
  function status(copy,failed=false){msg=copy;error=failed;sync();}
  function sync(){
    shelf.hidden=!active();
    if(shelf.hidden){clearVideo();return;}
    const d=getData(),i=getIndex(),s=d.scenes[i];
    if(!s)return;
    const studio=Boolean(d.presentation);
    hint.hidden=automaticHint.hidden=automaticLabel.hidden=studio;
    slideHint.hidden=!studio;
    const ai=provider(),pending=unapplied(d),waiting=todo(d).length;
    if(ai.revision!==revision){prior.value='';vision.checked=automatic.checked=false;revision=ai.revision;}
    if(s!==current){
      current=s;prior.value='';feedback.control.value=instructions.get(s)||'';
      if(!running){msg=null;error=false;}
    }
    const candidate=candidates.get(s),valid=fresh(d,s),busy=running||locked();
    appliedSource.hidden=!directorAsset(s);
    candidateSource.hidden=!valid||candidate.applied||!directorAsset(candidate.media);
    sourceLabel.hidden=candidateSource.hidden&&appliedSource.hidden;
    prior.disabled=running;
    if(!previousId(d,s))prior.value='';
    const count=d.scenes.filter(item=>fresh(d,item)).length;
    setText(counter,()=>tr('片段 '+(i+1)+' · 已预演 '+count+'/'+d.scenes.filter(presentable).length,
      'Segment '+(i+1)+' · Rehearsed '+count+'/'+d.scenes.filter(presentable).length));
    prompt.textContent=String(s.directorBrief||s.graphic?.title||s.visual?.title||'');
    settings.sync();
    const issue=!presentable(s)?()=>studio?
      t(s.graphic&&!s.broll&&['layered','board'].includes(s.layout)?'animation.studioEvidence':'animation.studioSource'):
      tr('本段为纯口播。可在分镜中改为叠层或全屏图解。','Presenter only. Switch to overlay or board in the storyboard to add animation.'):
      !d.consent?()=>tr('请先确认本项目的素材使用授权。','Confirm project media rights first.'):
      !hasApprovedAudio(s)?()=>tr('请先试听并采用本段音轨。','Listen to and approve the narration first.'):
      !eligibility(d,s)?()=>tr('请先采用一张定妆照。','Approve a portrait first.'):null;
    setText(reason,issue||'');
    setText(one,()=>valid?tr('重做本段预演','Rework this segment'):tr('预演本段','Rehearse segment'));
    automatic.disabled=busy||!recipient(provider)||!canContinue(d);
    if(!running&&automatic.disabled)automatic.checked=false;
    one.hidden=automatic.checked;
    one.disabled=Boolean(issue)||busy||!recipient(provider)||automatic.checked;
    batch.hidden=!automatic.checked&&d.scenes.filter(presentable).length<2;
    batch.classList.toggle('primary',automatic.checked);
    setText(batch,()=>automatic.checked?tr('开始全片预演','Rehearse for full render'):tr('批量预演 '+waiting+' 段','Rehearse '+waiting+' remaining'));
    batch.disabled=busy||!recipient(provider)||!waiting;
    progress.hidden=!running;
    stop.hidden=!running||recovering;stop.disabled=stopAfter;
    recover.hidden=valid||!presentable(s);recover.disabled=busy||Boolean(issue);
    vision.disabled=running;feedback.control.disabled=running||!presentable(s);
    setText(note,msg||'');note.classList.toggle('error',error);
    const url=valid?candidate.url:'';
    if(url!==shown){clearVideo();if(url){player.src=url;shown=url;}}
    player.hidden=!url;
    warning.hidden=!valid||!concern(s,candidate);
    setText(warning,warning.hidden?'':()=>tr('需核对：','Review required: ')+concern(s,candidate));
    setText(review,()=>!candidate?tr('预演完成后，在这里核对动画、字幕和人物位置。','Review the animation, captions and presenter placement here.'):
      !valid?tr('片段、配音或形象已变化，请重新预演。','This rehearsal is out of date. Rehearse again.'):
      [candidate.engine,tr('第 '+candidate.rounds+' 轮','Round '+candidate.rounds),
        candidate.vision?tr('看图复核','Visual review'):tr('未发截图','No frames sent'),candidate.review,candidate.changes].filter(Boolean).join(' · '));
    setText(adopt,()=>valid&&candidate.applied?tr('本段动画已采用','Animation in use'):tr('采用本段动画','Use this animation'));
    adopt.hidden=!valid;adopt.disabled=busy||!valid||candidate.applied;
    setText(adoptAll,()=>tr('采用全部 '+pending.length+' 段','Use all '+pending.length+' pending'));
    adoptAll.hidden=!pending.length||(pending.length===1&&pending[0]===s);
    adoptAll.disabled=busy||!pending.length;
    film.hidden=!count||pending.length>0;
    film.disabled=busy||!d.scenes.every(hasApprovedAudio)||$('manuscript-film').disabled;
    shelf.setAttribute('aria-busy',String(running));
  }
  recover.onclick=async()=>{
    if(!active()||running||locked())return;
    const data=getData(),i=getIndex(),s=data.scenes[i];
    if(!eligibility(data,s)||fresh(data,s))return;
    const key=stamp(data,s);
    running=recovering=true;onDirecting(true);
    status(()=>tr('正在查找本机预演…','Looking up a local rehearsal…'));
    try{
      await flush();
      const {id:projectId,rev}=getProject();
      const {candidate}=await request('/api/director/latest',{projectId,rev,scene:i+1});
      if(!active()||getData()!==data||data.scenes[i]!==s||getProject().id!==projectId||
        getProject().rev!==rev||stamp(data,s)!==key)throw Error(tr('片段已变化，未恢复预演。','The segment changed. Rehearsal not restored.'));
      if(!candidate){status(()=>tr('未找到与本段匹配的预演。','No matching rehearsal was found.'));return;}
      verifyReceipt(candidate,rehearsalRole(data,s));
      const applied=s.animationHtml===candidate.media.animationHtml&&JSON.stringify(s.animation)===JSON.stringify(candidate.media.animation);
      candidates.set(s,{...candidate,stamp:key,applied});
      status(()=>tr('已找回本机预演，未改动项目。','Local rehearsal recovered. Your project is unchanged.'));
    }catch(e){status(()=>e.message,true);}
    finally{running=recovering=false;onDirecting(false);sync();}
  };
  async function run(all){
    if(!active()||running||locked()||!recipient(provider))return;
    const advance=all&&automatic.checked;
    const data=getData(),scope=all?todo(data):[data.scenes[getIndex()]];
    if(!scope.length||!scope.every(s=>eligibility(data,s)))return;
    if(advance&&!canContinue(data))return;
    const cfg=provider(),visionEnabled=vision.checked;
    const previous=all?'':previousId(data,scope[0]);
    if(previous&&!confirm(tr('确认将所选导演动效的完整 HTML 源码发送给下列模型修改？取消将不发起请求。',
      'Send the selected Director animation’s complete HTML to this model for revision? Cancel to send nothing.')+'\n'+recipient(provider)))return;
    if(all&&!confirm(advance?tr('依次预演 '+scope.length+' 段，每段可能多次调用模型并产生费用。全部通过后将自动采用动画，再询问是否消耗本机算力生成整片。继续？',
      'Rehearse '+scope.length+' segments? Each may incur multiple AI calls. If all pass, apply the animations and ask before using local GPU time to generate the video.'):
      tr('将依次预演 '+scope.length+' 段。每段可能调用多次模型，不自动采用。继续？',
        'Rehearse '+scope.length+' segments? Each may make multiple model calls. Nothing will be applied automatically.')))return;
    const changed=()=>Error(tr('项目或设置已改变，已停止。请核对后重试。','Project or settings changed. Stopped. Check before retrying.'));
    const items=scope.map(s=>({s,index:data.scenes.indexOf(s),key:stamp(data,s)}));
    running=true;stopAfter=false;onDirecting(true);
    let number=0,completed=0,passed=false;
    const handsOff=advance?JSON.stringify(data):'';
    const historyConflict=()=>Error(tr('已有渲染记录或任务，已退出自动流程。请先核对可复用片段。','Prior render or active task. Check for reusable footage before proceeding.'));
    try{
      if(advance&&!(await noPriorRender(request,getProject().id)))throw historyConflict();
      for(const {s,index,key} of items){
        if(stopAfter)break;
        number=index+1;
        const valid=()=>active()&&data===getData()&&data.scenes[index]===s&&key===stamp(data,s)&&
          cfg.revision===provider().revision&&eligibility(data,s);
        if(!valid())throw changed();
        const started=Date.now();
        const label=({phase,round}={})=>status(()=>{
          const elapsed=Math.floor((Date.now()-started)/1000);
          const stage=tr(...(phases[phase]||phases.writing));
          return tr('片段 '+number+' · '+stage+(round?' · 第 '+round+' 轮':'')+' · '+elapsed+' 秒',
            'Segment '+number+' · '+stage+(round?' · Round '+round:'')+' · '+elapsed+'s')+' ('+(completed+1)+'/'+items.length+')';
        });
        label();
        await flush();
        if(!valid())throw changed();
        const {id:projectId,rev}=getProject();
        let polling=false,done=false;
        const timer=setInterval(async()=>{
          if(polling||done||document.hidden)return;
          polling=true;
          try{
            const info=await request('/api/director/status',{projectId,scene:index+1});
            if(!done)label(info);
          }catch{/* Optional progress does not determine success. */}
          finally{polling=false;}
        },1750);
        let result;
        try{
          const feedback=instructions.get(s)?.trim()||'';
          result=await request('/api/director/preview',{...directorRequest(cfg),ui:uiLanguage(),projectId,rev,scene:index+1,
            style:data.presentation?.directorStyle||data.explainer?.directorStyle||'',feedback,vision:visionEnabled,...(previous?{previous}:{})});
        }finally{done=true;clearInterval(timer);}
        if(!valid()||getProject().id!==projectId||getProject().rev!==rev)throw changed();
        verifyReceipt(result,rehearsalRole(data,s));
        candidates.set(s,{...result,stamp:key,applied:false});
        completed++;
      }
      if(advance&&!stopAfter){
        if(!(await noPriorRender(request,getProject().id)))throw historyConflict();
        if(!active()||getData()!==data||!pristine(data)||cfg.revision!==provider().revision||
          JSON.stringify(data)!==handsOff||unapplied(data).length!==scope.length)throw changed();
        const concerns=scope.filter(s=>concern(s,candidates.get(s)));
        if(concerns.length){
          const affected=concerns.map(s=>data.scenes.indexOf(s)+1).join(', ');
          status(()=>tr('片段 '+affected+' 需人工复核，未自动采用或生成。','Review segments '+affected+' manually. Nothing applied or rendered.'),true);return;
        }
        passed=true;
      }
      status(()=>tr('预演完成 '+completed+' 段。请播放核对，满意后再采用。',completed+' rehearsals ready. Play and check before applying.'));
    }catch(e){
      status(()=>tr('片段 '+number+' 未完成。','Segment '+number+' incomplete. ')+e.message,true);
    }finally{running=false;prior.value='';automatic.checked=false;onDirecting(false);sync();}
    if(passed&&use(true,true)){
      const applied=JSON.stringify(data);
      try{
        await flush();
        if(!active()||locked()||getData()!==data||JSON.stringify(data)!==applied||$('manuscript-film').disabled)throw changed();
        $('manuscript-film').click();
      }catch(e){status(()=>e.message,true);}
    }
  }
  function use(all,approved=false){
    if(!active()||running||locked())return;
    const d=getData(),targets=all?unapplied(d):[d.scenes[getIndex()]];
    if(!targets.length||!targets.every(s=>fresh(d,s)&&!candidates.get(s).applied))return;
    const risks=targets.filter(s=>concern(s,candidates.get(s))).map(s=>d.scenes.indexOf(s)+1);
    const caution=risks.length?tr('以下片段需要人工复核：','Manual verification needed: ')+risks.join(', ')+'.\n':'';
    if(risks.length||all&&!approved||targets.some(s=>s.animationHtml||s.broll)){
      const message=d.presentation?tr(
        '采用 '+targets.length+' 段预演动画？原图解、引用与配音将保留，可随时恢复原图解。',
        'Apply '+targets.length+' rehearsals? Graphics, citations and narration are retained. Restore the original graphics at any time.'):
        tr('采用 '+targets.length+' 段预演动画？将替换这些片段的原画面素材，保留配音和表演。可撤销。',
          'Use '+targets.length+' rehearsals? This replaces the visuals but keeps narration and performance. You can undo.');
      if(!confirm(caution+message))return;
    }
    const backup=structuredClone(d);
    for(const s of targets){
      const candidate=candidates.get(s),{animationHtml,animation,animationMeta}=candidate.media;
      Object.assign(s,{broll:'',animationHtml,animation:structuredClone(animation),animationMeta:structuredClone(animationMeta)});
      candidate.stamp=stamp(d,s);candidate.applied=true;
    }
    onMedia(backup);
    status(()=>tr('动画已应用，可以继续手动编辑。','Animation applied. You can keep editing manually.'));
    return true;
  }
  automatic.onchange=sync;
  feedback.control.oninput=()=>{if(current)instructions.set(current,feedback.control.value);};
  one.onclick=()=>run(false);batch.onclick=()=>run(true);
  stop.onclick=()=>{stopAfter=true;stop.disabled=true;};
  adopt.onclick=()=>use(false);adoptAll.onclick=()=>use(true);
  film.onclick=()=>{if(active()&&!running&&!locked())$('manuscript-film').click();};
  shelf.ontoggle=()=>{if(!shelf.open)player.pause();};
  return {sync,restore,get busy(){return running;}};
}
