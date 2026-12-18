import {PRESENTATION_MODES,PRESENTATION_LAYOUTS,CORNERS,P_LIMIT,HORIZONTAL_SPLIT_MODE,PRESENTER_SIDES,presenterSideFor,graphicValue} from './presentation-options.js';
import {graphicLabel} from './graphic-options.js';
import {STACK_V2_CAPTION_HEIGHT} from './output-options.js';
import {trackRequest} from './studio-shell.js';
import {t,setText,uiCopy,uiOption,bindAttr,apiError,copyBoundText,uiLanguage} from './ui-language.js';
import {makeSceneTimeline} from './scene-timeline.js';
import {directorRequest} from './ai-settings.js';

const $=id=>document.getElementById(id);
const node=(tag,value)=>setText(document.createElement(tag),value||'');
const defaultCorner='auto';
const image=(asset,alt)=>{const img=Object.assign(document.createElement('img'),{src:'/assets/'+encodeURIComponent(asset),loading:'lazy'});return typeof alt==='function'?bindAttr(img,'alt',alt):Object.assign(img,{alt});};
const issueLabels={table:'deck.issueTable',chart:'deck.issueChart',object:'deck.issueObject',text:'deck.issueText'};
const joinLabels=values=>values.join(uiLanguage()==='zh'?'、':', ');

// Speaker notes can contain private reminders. Keep them separate unless the user
// explicitly adds them to the same editable text used for planning and evidence.
function attachSpeakerNotes(detail,area,page){
  const notes=page.speakerNotes?.trim();
  if(!notes)return;
  const add=node('button'),hint=node('p'),body=node('p',notes);
  add.type='button';add.className='text-button';
  hint.setAttribute('aria-live','polite');
  body.style.overflowWrap='anywhere';body.style.whiteSpace='pre-wrap';
  detail.append(node('strong',()=>t('deck.speakerNotes')),body,add,hint);
  const compact=s=>s.trim().replace(/\s+/gu,' ');
  const appendText=()=>area.value+(area.value.trim()?'\n':'')+notes;
  function refresh(){
    const duplicate=compact(area.value).includes(compact(notes));
    const overLimit=appendText().length>P_LIMIT.pageText;
    const reason=page.speakerNotesTruncated?'deck.notesTruncated':duplicate?'deck.notesIncluded':
      overLimit?'deck.notesTooLong':'deck.notesOptIn';
    add.disabled=reason!=='deck.notesOptIn';
    setText(add,()=>t(duplicate&&!page.speakerNotesTruncated?'deck.notesAlreadyAdded':'deck.notesAdd'));
    hint.className=page.speakerNotesTruncated||(!duplicate&&overLimit)?'error':'quiet';
    setText(hint,()=>t(reason,{count:P_LIMIT.pageText}));
  }
  add.onclick=()=>{
    refresh();
    if(add.disabled)return;
    area.value=appendText();
    area.dispatchEvent(new Event('input',{bubbles:true}));
    area.focus();area.setSelectionRange(area.value.length,area.value.length);
  };
  refresh();
  return refresh;
}
export function makePresentationUI({request,getProject,getData,save,provider,onApply,onBusy,onModeChange,onSideChange,onPlanningChange,exportDraft,rehearsalBusy=()=>false}){
  let deck=null, pending=false, studioConfig=null, studioTools=null, editionUI=null, planningOpen=false, supportedModes=[];
  let shownPlan=null,selectedPlanScene=0,shownPlanSide,shownPlanAnchor;
  const planHost=$('presentation-plan-items'),timelineRoot=node('div');timelineRoot.id='presentation-plan-timeline';
  planHost.before(timelineRoot);planHost.style.gridTemplateColumns='minmax(0,1fr)';
  const planTimeline=makeSceneTimeline({root:timelineRoot,t,onSelect(index){
    if(pending||selectedPlanScene===index||!availablePlan()?.scenes[index])return;
    selectedPlanScene=index;showPlan(true);
  }});
  const studioTags=new Map();
  const state=()=>getData().deckWork||=( {mode:'slides',runtime:60,language:'zh',audience:'',pages:[],pageNotes:{},preview:null} );
  const route=op=>'/api/presentation/'+getProject().id+'/'+op;
  const isProject=()=>getProject()?.type==='presentation';
  const appliedMode=()=>{const mode=getData().presentation?.mode;return Object.hasOwn(PRESENTATION_MODES,mode)?mode:null;};
  const modeFor=(w=state())=>appliedMode()||w.mode;
  const planningVisible=()=>isProject()&&(!appliedMode()||planningOpen);
  const availablePlan=(w=state())=>planningVisible()&&w.preview?.mode===modeFor(w)?w.preview:null;
  const planning=$('presentation-planning'),planningToggle=$('presentation-planning-toggle'),fixedMode=$('presentation-fixed-mode');
  const modeField=$('presentation-mode-field')||$('presentation-modes').closest('fieldset');
  const splitSettings=$('presentation-split-settings');
  const splitChoice=$('presentation-presenter-side');
  for(const [id,label] of Object.entries(PRESENTER_SIDES))splitChoice.add(uiOption(label,id));
  const splitSide=()=>presenterSideFor({mode:HORIZONTAL_SPLIT_MODE,presenterSide:appliedMode()===HORIZONTAL_SPLIT_MODE?
    getData().presentation?.presenterSide:state().presenterSide});
  function syncModes(){
    const locked=Boolean(appliedMode());
    for(const input of $('presentation-modes').querySelectorAll('input')){
      input.disabled=locked||input.value===HORIZONTAL_SPLIT_MODE&&!supportedModes.includes(HORIZONTAL_SPLIT_MODE);
      if(isProject())input.checked=input.value===modeFor();
    }
  }
  function setSupportedModes(modes){
    supportedModes=Array.isArray(modes)?modes:[];
    syncModes();
    const input=$('presentation-modes').querySelector(`input[value="${HORIZONTAL_SPLIT_MODE}"]`);
    setText(input.closest('label').querySelector('small'),()=>t('deck.modeSplitDesc')+(!supportedModes.includes(HORIZONTAL_SPLIT_MODE)?' '+t('deck.restart'):''));
  }
  const studioEnabled=w=>modeFor(w)==='studio'&&Boolean(studioTools);
  const styleOf=w=>studioTools?.studioDraftStyle(w.studio)||'';
  function signature(w=state()){
    return JSON.stringify([w.deckId,modeFor(w),w.runtime,w.language,w.audience,w.pages,w.pageNotes,...(studioEnabled(w)&&w.studio?[w.studio]:[])]);
  }
  function studioBrief(w){
    if(!studioEnabled(w))return null;
    const style=studioTools.studioText(styleOf(w)),editorial=studioTools.studioText(w.studio?.editorial,300),motionAvailable=Boolean(studioConfig.studioMotion);
    if(studioConfig.studioStyleFreeform)return {style,editorial,motionAvailable};
    if(!motionAvailable)return null;
    if(studioTools.studioStyle(style).remaining)throw Error('自定义画风需要新版应用。请关闭启动窗口后重新打开。');
    return {theme:'editorial',visual:style,editorial};
  }
  function updateStudio(key,value){
    const w=state(),next={...w.studio,[key]:value};
    if(key==='style'){delete next.theme;delete next.visual;}
    w.studio=next;save();sync();
    if(w.preview&&w.previewKey!==signature())display(()=>(t("deck.styleChanged")));
  }
  async function setupStudio(config){
    if(!config.studioVersions)return;
    studioConfig=config;
    const [{makeStudioVersionsUI},tools]=await Promise.all([import('./studio-versions-ui.js'),import('./studio-design.js')]);
    studioTools=tools;
    editionUI=makeStudioVersionsUI({request,getProject,runtime:config.studioMotion});
    const styleField=$('studio-style'),editorialField=$('studio-editorial');
    for(const [id,theme] of Object.entries(tools.STUDIO_THEMES)){
      const button=node('button',()=>uiCopy(theme.label));button.type='button';button.className='studio-style-tag';
      button.onclick=()=>{
        const value=tools.studioPresetText(styleField.value,id);
        styleField.value=value;updateStudio('style',value);styleField.focus();
      };
      studioTags.set(id,button);$('studio-style-tags').append(button);
    }
    for(const [key,field] of [['style',styleField],['editorial',editorialField]]){
      const capture=()=>{if((key==='style'?styleOf(state()):(state().studio?.editorial||''))!==field.value)updateStudio(key,field.value);};
      field.oninput=e=>{if(!e.isComposing)capture();};
      field.oncompositionend=capture;
    }
  }
  function display(message='',error=false){
    const status=$('presentation-status');setText(status,message);status.classList.toggle('error',error);
  }
  function sync(){
    if(!isProject())return;
    const w=state(),conf=provider(),valid=conf.provider&&conf.provider!=='rules',locked=appliedMode(),visible=planningVisible();
    if(planning)planning.hidden=!visible;
    if(planningToggle){
      planningToggle.hidden=!locked;planningToggle.disabled=pending||rehearsalBusy();
      planningToggle.setAttribute('aria-expanded',String(visible));
      setText(planningToggle,()=>planningOpen?t('deck.closePlanning',{},'返回片段编辑'):t('deck.openPlanning',{},'查看材料与重新编排'));
    }
    if(fixedMode){fixedMode.hidden=!locked;setText(fixedMode,locked?()=>uiCopy(PRESENTATION_MODES[locked].label):'');}
    modeField.hidden=Boolean(locked);syncModes();
    $('presentation-plan').disabled=!visible||pending||!valid||!deck||deck.id!==w.deckId||!w.pages.length;
    $('presentation-apply').disabled=pending||!availablePlan(w)||w.previewKey!==signature();
    $('presentation-file').disabled=pending;$('presentation-fetch').disabled=pending;
    $('presentation-progress').hidden=!pending;
    const splitSlot=$(locked?'presentation-split-editing-slot':'presentation-split-planning-slot');
    if(splitSlot&&splitSettings.parentElement!==splitSlot)splitSlot.append(splitSettings);
    splitSettings.hidden=modeFor(w)!==HORIZONTAL_SPLIT_MODE;
    $('studio-brief').hidden=!studioConfig||modeFor(w)!=='studio';
    const style=styleOf(w),styleField=$('studio-style'),editorialField=$('studio-editorial');
    if(styleField!==document.activeElement)styleField.value=style;
    if(editorialField!==document.activeElement)editorialField.value=w.studio?.editorial||'';
    styleField.disabled=pending||!studioConfig?.studioMotion;
    editorialField.disabled=pending;
    for(const [id,tag] of studioTags){
      const label=studioTools.STUDIO_THEMES[id].label;
      tag.disabled=styleField.disabled;
      tag.setAttribute('aria-pressed',String(style===label||style.startsWith(label+'，')||style.startsWith(label+',')));
    }
    setText($('studio-runtime-note'),()=>(!studioConfig?.studioMotion?t("deck.missingMotion"):
      studioConfig.studioStyleFreeform?t("studio.styleHint"):
      t("deck.olderStyle")));
    editionUI?.sync(modeFor(w)==='studio');
    splitChoice.value=splitSide();
    setText($('presentation-ai-note'),()=>valid?t('deck.providerNote',{provider:conf.label}):
      (conf.reason?uiCopy(conf.reason):t('deck.connectAI')));
  }
  function change(){
    save();showPlan();sync();
    if(state().preview&&state().previewKey!==signature())display(()=>(t("deck.settingsChanged")));
  }
  function showPages(){
    const w=state(),list=$('presentation-pages'),visible=planningVisible()&&Boolean(deck&&deck.id===w.deckId);
    list.replaceChildren();$('presentation-source').hidden=!visible;
    if(!visible)return;
    $('presentation-source-name').textContent=deck.name;
    const review=deck.pages.filter(p=>p.issues?.length).map(p=>p.n);
    const notes=deck.pages.filter(p=>p.speakerNotes?.trim()).map(p=>p.n);
    const empty=()=>deck.pages.filter(p=>!(w.pageNotes?.[p.n]??p.text)?.trim()).length;
    const showNote=()=>setText($('presentation-source-note'),()=>[
      review.length?t('deck.issuePages',{pages:joinLabels(review)}):'',
      notes.length?t('deck.notePages',{pages:joinLabels(notes)}):'',
      deck.fallback==='poppler'?t('deck.popplerFallback'):deck.fallback==='converter'?t('deck.converterFallback'):'',
      deck.kind==='html'?t('deck.htmlSource'):deck.approximation?t('deck.pptSource'):t('deck.snapshot'),
      !review.length&&deck.approximation&&deck.limited?t('deck.complex'):'',deck.approximation?t('deck.exactPDF'):'',
      t('deck.pageCounts',{available:deck.pages.length,selected:w.pages.length}),
      deck.total>deck.pages.length?t('deck.truncated',{count:deck.pages.length}):'',
      empty()?t('deck.emptyPages',{count:empty()}):'',
    ].filter(Boolean).join(' · '));
    showNote();
    for(const p of deck.pages){
      const card=node('article');card.className='presentation-page';
      const name=node('label'),check=document.createElement('input');check.type='checkbox';check.checked=w.pages.includes(p.n);
      name.className='check';name.append(check,node('span',()=>t('deck.pageTitle',{number:p.n,name:p.title})));
      check.onchange=()=>{
        if(check.checked&&w.pages.length>=P_LIMIT.selected){check.checked=false;display(()=>t('deck.pageLimit',{count:P_LIMIT.selected}),true);return;}
        w.pages=check.checked?[...w.pages,p.n].sort((a,b)=>a-b):w.pages.filter(n=>n!==p.n);
        change();
        showNote();
      };
      const detail=node('details'),summary=node('summary',()=>t(p.speakerNotes?.trim()?'deck.pageWithNotes':'deck.pageNote')),area=document.createElement('textarea');
      area.rows=4;area.maxLength=P_LIMIT.pageText;area.value=w.pageNotes?.[p.n]??p.text;bindAttr(area,'aria-label',()=>t('deck.pageText',{number:p.n}));
      detail.append(summary,area);
      const refreshNotes=attachSpeakerNotes(detail,area,p);
      area.oninput=()=>{w.pageNotes||={};w.pageNotes[p.n]=area.value;refreshNotes?.();showNote();change();};
      const full=node('a');full.href='/assets/'+encodeURIComponent(p.asset);full.target='_blank';full.rel='noopener';full.append(image(p.asset,()=>t('deck.pageOnly',{number:p.n})));
      card.append(name);
      if(p.issues?.length){
        const labels=[...new Set(p.issues.map(id=>Object.hasOwn(issueLabels,id)?issueLabels[id]:issueLabels.object))];
        const warning=node('small',()=>t('deck.issueReview',{items:joinLabels(labels.map(id=>t(id)))}));
        warning.className='error';card.append(warning);
      }
      card.append(full);
      if(p.tableCount)card.append(node('small',()=>t('deck.tables',{count:p.tableCount})));
      card.append(detail);list.append(card);
    }
  }
  function scenePreview(scene,presenterSide){
    if(presenterSide&&scene.layout==='split'&&scene.broll){
      const split=node('div');split.className='presentation-split-preview';bindAttr(split,'aria-label',()=>t('deck.fullSplit',{sides:uiCopy(PRESENTER_SIDES[presenterSide])}));
      const slide=node('div'),person=node('div');person.className='split-person';
      slide.append(image(scene.broll,()=>t('deck.sourcePage',{number:scene.pages?.join(', ')})));
      const avatar=getData().anchorApproved&&getData().anchor;
      person.append(avatar?image(avatar,()=>(t("deck.presenterReference"))):node('small',()=>(t("deck.presenter"))));
      split.append(...(presenterSide==='right'?[slide,person]:[person,slide]));return split;
    }
    if(scene.layout==='stack'&&scene.broll){
      const stack=node('div');stack.className='presentation-stack-preview';bindAttr(stack,'aria-label',()=>t('deck.previewStack'));
      const top=node('div'),bottom=node('div');
      const slide=image(scene.broll,()=>t('deck.upperSlide',{number:scene.pages?.join(', ')}));
      function space(){if(!slide.naturalWidth)return;const p=Math.round(Math.max(290,Math.min(590,720*slide.naturalHeight/slide.naturalWidth))/2)*2;
        stack.style.gridTemplateRows=`${p/12.8}% ${(1280-STACK_V2_CAPTION_HEIGHT-p)/12.8}%`;}
      slide.onload=space;top.append(slide);space();
      const avatar=getData().anchorApproved&&getData().anchor;
      bottom.append(avatar?image(avatar,()=>(t("deck.lowerReference"))):node('small',()=>(t("deck.lowerPresenter"))));
      stack.append(top,bottom);return stack;
    }
    if(scene.layout==='layered'&&scene.graphic){
      const view=node('div');view.className='presentation-layer-preview';
      const avatar=getData().anchorApproved&&getData().anchor;if(avatar)view.append(image(avatar,()=>(t("deck.previewFull"))));
      const beats=node('ol');for(const item of scene.graphic.items||[])beats.append(node('li',[item.label,graphicValue(item,scene.graphic.unit)].filter(Boolean).join(' ')));
      if(!beats.children.length)beats.append(node('li',scene.graphic.title));
      view.append(beats,node('small',()=>graphicLabel(scene.graphic.kind,uiLanguage())+' · '+t('deck.studioOverlays')));return view;
    }
    if(scene.broll)return image(scene.broll,()=>t('deck.sourcePage',{number:scene.pages?.join(', ')}));
    const g=scene.graphic;if(!g)return node('span',()=>(t("deck.noGraphics")));
    const visual=node('div');visual.className='presentation-graphic';
    visual.append(node('small',()=>graphicLabel(g.kind,uiLanguage())+(g.animation==='reveal'?' · '+t('deck.progressive'):'')),node('strong',g.title));
    const values=node('div');values.className='presentation-graphic-items';
    for(const item of g.items){
      const row=node('div');
      row.append(node('span',item.label),node('b',graphicValue(item,g.unit)));
      if(['bars','progress'].includes(g.kind)){
        const meter=document.createElement('progress');meter.max=g.kind==='progress'?100:Math.max(1,...g.items.map(i=>Number(i.value)));
        meter.value=Number(item.value);meter.setAttribute('aria-label',item.label);row.append(meter);
      }
      values.append(row);
    }
    visual.append(values,node('small',g.summary));return visual;
  }
  function updatePlanTimeline(p,reset=false){
    planTimeline.update({selected:selectedPlanScene,reset,items:(p?.scenes||[]).map((s,i)=>{
      const dialogue=String(s.text||'').trim().replace(/\s+/gu,' ');
      const slide=deck?.pages.find(page=>page.n===s.pages?.[0]);
      const title=s.graphic?.title?.trim()||slide?.title?.trim()||dialogue.split(/[。！？.!?]/u)[0]||t('timeline.emptyTitle');
      return {number:String(i+1).padStart(2,'0'),title,duration:Number.isFinite(s.estimate)?t('timeline.estimated',{seconds:s.estimate.toFixed(1)}):'—',
        summary:[dialogue.slice(0,130),uiCopy(PRESENTATION_LAYOUTS[s.layout]),s.pages?.length?t('deck.sourceCitation',{pages:s.pages.join(', ')}):''].filter(Boolean)};
    })});
  }
  function showPlan(refocus=false){
    const p=availablePlan();
    $('presentation-review').hidden=!p;
    const reset=shownPlan!==p;
    if(reset){shownPlan=p;selectedPlanScene=0;}
    updatePlanTimeline(p,reset);
    if(!p){planHost.replaceChildren();return;}
    const picked=PRESENTATION_MODES[p.mode];
    const side=p.mode===HORIZONTAL_SPLIT_MODE?splitSide():undefined;
    const anchor=getData().anchorApproved&&getData().anchor;
    if(!reset&&!refocus&&side===shownPlanSide&&anchor===shownPlanAnchor&&planHost.childElementCount)return;
    shownPlanSide=side;shownPlanAnchor=anchor;planHost.replaceChildren();
    setText($('presentation-plan-meta'),()=>[uiCopy(picked.label),picked.outputFormat==='portrait'?'720 × 1280':'',
      p.mode===HORIZONTAL_SPLIT_MODE?uiCopy(PRESENTER_SIDES[side]):'',p.design?.appearance?t('deck.customStyle'):'',
      t('deck.estimate',{count:p.scenes.length,seconds:p.seconds}),
      p.durationOffTarget?t('deck.durationOffset',{seconds:p.requestedSeconds}):''].filter(Boolean).join(' · '));
    $('presentation-outline').textContent=p.title+'：'+p.outline;
    const i=selectedPlanScene,s=p.scenes[i];
    if(s){
      const block=node('article'),left=node('div');block.className='presentation-plan-item';
      left.append(node('strong',()=>t('scene.index',{p0:String(i+1).padStart(2,'0')})+' · '+uiCopy(PRESENTATION_LAYOUTS[s.layout])),node('p',s.text));
      const refs=node('details'),summary=node('summary',()=>t('deck.sourceCitation',{pages:s.pages.join(', ')}));refs.append(summary);
      for(const e of s.evidence)refs.append(node('p',()=>t('deck.quote',{number:e.page,quote:e.quote})));
      left.append(refs);block.append(left,scenePreview(s,side));planHost.append(block);
    }
  }
  document.addEventListener('avatar-ui-language',()=>{if(isProject())updatePlanTimeline(availablePlan());});
  function showPlanningFields(){
    const w=state();
    $('presentation-duration').value=w.runtime;$('presentation-language').value=w.language;$('presentation-audience').value=w.audience;
  }
  async function loadDeck(){
    const w=state(),id=w.deckId;
    if(id&&deck?.id!==id){
      try{const loaded=await request(route('deck')+'?id='+encodeURIComponent(id));if(state().deckId===id)deck=loaded;}
      catch(e){if(planningVisible())display(e.message,true);}
    }
    if(planningVisible()){showPages();showPlan();sync();}
  }
  function finishPlanning(){planningOpen=false;showPages();showPlan();sync();}
  if(planningToggle)planningToggle.onclick=()=>{
    const locked=appliedMode();if(!isProject()||!locked||pending||rehearsalBusy())return;
    if(planningOpen){finishPlanning();onPlanningChange?.(false);return;}
    const w=state();planningOpen=true;
    if(!w.deckId){
      w.deckId=getData().presentation.deckId;
      if(!w.pages.length)w.pages=[...new Set(getData().scenes.flatMap(s=>s.pages||[]))].slice(0,P_LIMIT.selected);
    }
    if(w.preview&&w.preview.mode!==locked)display(()=>t('deck.modeLockedDraft',{},'旧草稿使用另一种模式。请按当前模式重新编排。'));
    else if(w.preview&&w.previewKey!==signature())display(()=>t('deck.settingsChanged'));
    showPlanningFields();showPages();showPlan();sync();onPlanningChange?.(true);void loadDeck();
  };
  async function action(label,fn){
    if(!planningVisible()||pending)return;
    pending=true;display(label);onBusy(true);sync();
    try{await fn();}catch(e){display(e.message,true);}finally{pending=false;onBusy(false);sync();}
  }
  function acceptDeck(record){
    deck=record;const w=state();w.deckId=deck.id;w.pages=deck.pages.filter(p=>p.text).slice(0,12).map(p=>p.n);
    if(!w.pages.length){w.pages=deck.pages.slice(0,Math.min(5,P_LIMIT.selected)).map(p=>p.n);$('presentation-pages').hidden=false;}
    w.preview=null;w.pageNotes={};save();showPages();showPlan();
    display(()=>t('deck.afterImport',{count:record.pages.length}));
  }
  $('presentation-file').onchange=e=>{const input=e.currentTarget,file=input.files[0];input.value='';if(!file)return;
    void action(()=>(t("deck.readFile")),async()=>{
      const ext=file.name.match(/\.[a-z0-9]+$/iu)?.[0]||'';
      const path=route('file'),end=trackRequest(path,{file});let ok=false;
      try{
        const res=await fetch(path,{method:'POST',body:file,headers:{'x-avatar-deck-ext':ext,'x-avatar-deck-name':encodeURIComponent(file.name)}});
        const result=await res.json();if(!res.ok)throw apiError(result,res.status);acceptDeck(result);ok=true;
      }finally{end(ok);}
    });};
  $('presentation-fetch').onclick=()=>action(()=>(t("deck.readWeb")),async()=>acceptDeck(await request(route('url'),{url:$('presentation-url').value.trim()})));
  $('presentation-page-toggle').onclick=()=>{$('presentation-pages').hidden=!$('presentation-pages').hidden;};
  for(const [id,m] of Object.entries(PRESENTATION_MODES)){
    const label=node('label'),input=document.createElement('input'),copy=node('span');
    label.className='presentation-mode';input.type='radio';input.name='presentation-mode';input.value=id;
    input.onchange=()=>{if(!planningVisible()||pending||appliedMode()||input.disabled){syncModes();return;}state().mode=id;change();onModeChange();};
    copy.append(node('strong',()=>uiCopy(m.label)),node('small',()=>uiCopy(m.description)));
    label.append(input,copy);$('presentation-modes').append(label);
  }
  setSupportedModes();
  splitChoice.onchange=()=>{
    if(!isProject()||modeFor()!==HORIZONTAL_SPLIT_MODE)return;
    const w=state(),data=getData();w.presenterSide=splitChoice.value==='right'?'right':'left';
    const applied=appliedMode()===HORIZONTAL_SPLIT_MODE;
    if(applied)data.presentation.presenterSide=w.presenterSide;
    save();showPlan();if(applied)onSideChange();
  };
  for(const [field,prop] of [['presentation-duration','runtime'],['presentation-language','language'],['presentation-audience','audience']]){
    $(field).onchange=()=>{if(!planningVisible()||pending)return;state()[prop]=prop==='runtime'?$(field).valueAsNumber||60:$(field).value;change();};
  }
  $('presentation-plan').onclick=()=>action(()=>(t("deck.aiWorking")),async()=>{
    const conf=provider(),w=state(),key=signature(w),studio=studioBrief(w);
    const p=await request(route('plan'),{...directorRequest(conf),deckId:w.deckId,mode:modeFor(w),runtime:w.runtime,
      language:w.language,audience:w.audience,pages:w.pages,pageNotes:w.pageNotes,...(studio?{studio}:{})});
    if(key!==signature())throw apiError({errorId:'deck.stalePlan'});
    if(conf.revision!==provider().revision)throw apiError({errorId:'ai.settingsChange'});
    w.preview=p;w.previewKey=key;save();showPlan();display(()=>t('deck.planDone')+(p.engine?' · '+p.engine:''));
  });
  $('presentation-apply').onclick=()=>{
    const w=state(),p=availablePlan(w);
    if(pending||!p||w.previewKey!==signature())return;
    if(getData().presentation&&!window.confirm(t("deck.confirmApply")))return;
    try{
      const plan=p.mode===HORIZONTAL_SPLIT_MODE?{...p,presenterSide:splitSide()}:p.mode==='studio'?
        {...p,directorStyle:styleOf(w)}:p;
      const applied=onApply(plan,selectedPlanScene);
      if(applied===false)return;
      finishPlanning();display(()=>t('deck.applied'));
    }catch(e){display(e.message,true);}
  };
  $('presentation-export').onclick=()=>exportDraft();
  $('presentation-batch-voice').onclick=()=>$('manuscript-voice').click();
  $('presentation-film').onclick=()=>$('manuscript-film').click();
  async function load(){
    if(!isProject())return;
    showPlanningFields();showPages();showPlan();sync();
    if(planningVisible())await loadDeck();
  }
  function batch(enabled){
    if(!isProject())return;
    $('presentation-production').hidden=!enabled;
    $('presentation-batch-voice').disabled=$('manuscript-voice').disabled;
    $('presentation-film').disabled=$('manuscript-film').disabled;
    copyBoundText($('presentation-film'),$('manuscript-film'));
    copyBoundText($('presentation-production-state'),$('manuscript-batch-state'));
  }
  function decorate(row,s){
    if(!isProject()||!getData().presentation)return;
    row.querySelector('.visual').hidden=true;
    const options=row.querySelector('[data-key="layout"]'),mode=getData().presentation.mode,fixed=PRESENTATION_MODES[mode].layout;
    options.replaceChildren(...Object.entries(PRESENTATION_LAYOUTS).filter(([k])=>fixed?k===fixed:k!=='stack'&&(k!=='layered'||mode==='studio'&&s.graphic)).map(([k,v])=>uiOption(v,k)));options.disabled=Boolean(fixed);
    const panel=node('div');panel.className='presentation-shot-source';
    let preview=scenePreview(s,mode===HORIZONTAL_SPLIT_MODE?presenterSideFor(getData().presentation):undefined);
    panel.append(node('small',()=>t('deck.editorOnly',{count:(s.pages||[]).join(', ')})),preview);
    if(s.layout==='pip'){
      const lbl=node('label',()=>(t("deck.roundPosition"))),select=document.createElement('select');
      for(const [k,v] of Object.entries(CORNERS))select.add(uiOption(v,k));
      select.value=s.corner||defaultCorner;select.onchange=()=>{s.corner=select.value;save();};lbl.append(select);panel.append(lbl);
    }
    row.append(panel);
    if(mode!=='studio'||!s.graphic)return;
    const fallback=node('small',()=>t('animation.studioFallback')),lock=node('small',()=>t('animation.studioLayout'));
    panel.prepend(fallback);panel.append(lock);
    const refresh=()=>{
      const attached=Boolean(s.animationHtml);
      const next=scenePreview(s);preview.replaceWith(next);preview=next;
      options.disabled=attached;
      lock.hidden=fallback.hidden=!attached;
    };
    refresh();
    return refresh;
  }
  return {load,sync,batch,decorate,setSupportedModes,setupStudio,finishPlanning,refreshPreview(){if(isProject())showPlan();},get busy(){return pending;}};
}
