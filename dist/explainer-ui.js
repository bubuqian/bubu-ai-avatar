import {bindAttr,setText,t} from './ui-language.js';
import {makeSceneTimeline} from './scene-timeline.js';
import {estimateSpeechSeconds} from './audio-review.js';
import {makeDirectorPlanner,addDirectionFields,keepsStoryboardMedia} from './director-ui.js';
import {graphicEditor} from './graphic-editor.js';

const VERSION='avatar-explainer@0.1.0';
const KINDS=['host','overlay','board'];
const hasSpeech=value=>/\p{L}|\p{N}/u.test(String(value||''));
const el=(tag,key)=>{const node=document.createElement(tag);return key?setText(node,()=>t(key)):node;};
const $=id=>document.getElementById(id);

export function makeExplainerUI({request,getData,isActive,canApply,save,onApply,onStageChange=()=>{},provider,onDirecting,preflight}){
  const panel=$('explainer-entry'),script=$('explainer-text'),language=$('explainer-language'),
    resources=$('explainer-resources'),draftButton=$('explainer-plan'),applyButton=$('explainer-apply'),
    progress=$('explainer-progress'),status=$('explainer-status'),applyNote=$('explainer-apply-note'),
    review=$('explainer-review'),meta=$('explainer-meta'),list=$('explainer-scenes'),
    stageToggle=$('explainer-stage-toggle'),stageSummary=$('explainer-stage-summary'),draftControls=$('explainer-draft-controls');
  let owner=null,operation='',message=null,visibleStoryboard=null,selected=0,reopened=false,rendered=false;
  const timelineRoot=el('div');timelineRoot.id='explainer-timeline';list.before(timelineRoot);
  const timeline=makeSceneTimeline({root:timelineRoot,t,onSelect(index){
    const board=getStoryboard();if(!board||!editing()||operation||selected===index||!board.scenes[index])return;
    selected=index;renderScene(board);sync();
  }});
  const current=()=>isActive()&&owner===getData();
  const applied=()=>owner?.explainer?.version===VERSION&&Boolean(owner.scenes?.length);
  const editing=()=>isActive()&&(owner!==getData()||!applied()||reopened);
  const editable=()=>owner?.explainerDraft;
  const planner=makeDirectorPlanner({request,provider,controls:draftControls,script,draftButton,
    onChange:()=>{if(!current()||!editing()||operation)return;updateDraft();message=null;save();sync();}});
  const source=()=>({text:script.value,language:language.value,resources:resources.value,...planner.settings()});
  const getStoryboard=()=>{
    const value=editable()?.storyboard;
    return value?.version===VERSION&&Array.isArray(value.scenes)&&value.scenes.length?value:null;
  };
  const stale=board=>Boolean(board?.input&&(board.input.text!==script.value||board.input.language!==language.value||
    planner.stale(board.input,resources.value)));
  const complete=board=>Boolean(board?.scenes.every(scene=>KINDS.includes(scene?.kind)&&hasSpeech(scene.text)&&
    (scene.kind==='host'||hasSpeech(scene.title))));
  const show=(key,args,error=false)=>{message={key,args,error};sync();};
  const updateDraft=()=>{if(current())owner.explainerDraft={...source(),storyboard:getStoryboard()};};

  function sync(){
    if(isActive()&&owner!==getData()){restore();return;}
    panel.hidden=!isActive();
    if(panel.hidden)return;
    progress.hidden=!operation;panel.setAttribute('aria-busy',String(Boolean(operation||preflight.busy)));
    const planning=editing(),hasProduction=applied();
    stageToggle.hidden=!hasProduction;
    stageToggle.disabled=Boolean(operation||preflight.busy)||(!planning&&!canApply());
    stageToggle.setAttribute('aria-expanded',String(planning));
    setText(stageToggle,()=>t(planning?'explainer.backToProduction':'explainer.editStoryboard'));
    stageSummary.hidden=!hasProduction;
    setText(stageSummary,hasProduction?()=>t(planning?'explainer.draftChanges':'explainer.appliedOverview',{count:owner.scenes.length}):'');
    draftControls.hidden=!planning;
    const board=getStoryboard(),needsNew=stale(board);
    draftButton.disabled=Boolean(operation)||!planner.ready();
    planner.sync({busy:Boolean(operation),board});
    review.hidden=!planning||!board;
    applyButton.disabled=Boolean(operation)||needsNew||!complete(board)||!canApply();
    setText(status,message?()=>t(message.key,message.args):'');
    status.classList.toggle('error',Boolean(message?.error));
    setText(applyNote,needsNew?()=>t('explainer.stale'):board&&!complete(board)?()=>t('explainer.missing'):'');
    applyNote.classList.toggle('error',needsNew||Boolean(board&&!complete(board)));
    const reset=visibleStoryboard!==board;
    if(reset){visibleStoryboard=board;selected=0;}
    if(planning&&board){
      if(reset||!rendered)renderScene(board);
      syncTimeline(board,reset||!rendered);rendered=true;
    }else if(rendered){
      list.replaceChildren();syncTimeline(null,true);rendered=false;
    }
    for(const control of [script,language,resources,...list.querySelectorAll('input,select,textarea')])control.disabled=Boolean(operation);
  }

  function restore(){
    owner=getData();operation='';message=null;visibleStoryboard=null;selected=0;reopened=false;
    if(rendered){list.replaceChildren();syncTimeline(null,true);rendered=false;}
    const draft=editable();
    script.value=typeof draft?.text==='string'?draft.text:'';
    language.value=draft?.language==='en'?'en':'zh';
    resources.value=typeof draft?.resources==='string'?draft.resources:'';
    planner.restore(draft?.director);
    sync();
  }

  function textarea(id,key,placeholder,value,rows,maxLength){
    const label=el('label',key),control=el('textarea');
    control.id=id;control.rows=rows;control.maxLength=maxLength;control.value=value||'';
    if(placeholder)bindAttr(control,'placeholder',()=>t(placeholder));
    label.append(control);
    return {label,control};
  }

  function syncTimeline(board,reset=false){
    timeline.update({selected:board?selected:-1,reset,items:(board?.scenes||[]).map((scene,i)=>{
      const dialogue=String(scene?.text||'').trim().replace(/\s+/gu,' ');
      const title=String(scene?.title||'').trim()||dialogue.split(/[。！？.!?]/u)[0]||t('timeline.emptyTitle');
      return {number:String(i+1).padStart(2,'0'),title,
        duration:Number.isFinite(scene?.estimateSeconds)?t('timeline.estimated',{seconds:scene.estimateSeconds.toFixed(1)}):'—',
        summary:[dialogue.slice(0,130),t('explainer.'+scene?.kind),String(scene?.source||'').slice(0,130)].filter(Boolean)};
    })});
  }

  function renderScene(board){
    list.replaceChildren();setText(meta,board?()=>t('explainer.count',{count:board.scenes.length}):'');
    const index=selected,scene=board?.scenes[index];
    if(scene&&typeof scene==='object'){
      const prefix='explainer-segment-'+(index+1),item=el('article'),head=el('div'),fields=el('div'),
        visual=el('div'),details=el('div'),caption=el('h4'),timing=el('span');
      item.className='explainer-segment';head.className='section-head';fields.className='explainer-segment-fields';timing.className='quiet';
      caption.id=prefix+'-title';item.setAttribute('aria-labelledby',caption.id);
      setText(caption,()=>t('explainer.segment',{num:index+1}));
      const showTiming=()=>setText(timing,()=>Number.isFinite(scene.estimateSeconds)?t('explainer.estimate',{seconds:scene.estimateSeconds}):'');
      showTiming();
      head.append(caption,timing);

      const dialogue=textarea(prefix+'-text','explainer.dialogue','',scene.text,4,240);
      const kindLabel=el('label','explainer.visual'),kind=el('select');
      kind.id=prefix+'-kind';
      for(const value of KINDS){const option=el('option','explainer.'+value);option.value=value;kind.append(option);}
      kind.value=scene.kind;kindLabel.append(kind);
      const titleLabel=el('label','explainer.visualTitle'),title=el('input');
      title.id=prefix+'-visual-title';title.maxLength=scene.graphic?38:48;title.value=scene.title||scene.graphic?.title||'';
      bindAttr(title,'placeholder',()=>t('explainer.visualTitlePlaceholder'));titleLabel.append(title);
      const body=textarea(prefix+'-body','explainer.visualBody','explainer.visualBodyPlaceholder',scene.body,2,130);
      const evidence=textarea(prefix+'-source','explainer.source','explainer.sourcePlaceholder',scene.source,2,240);
      const evidenceNote=el('p','explainer.sourceNeeded');evidenceNote.className='quiet';
      details.append(titleLabel,body.label);visual.append(kindLabel,details);
      fields.append(dialogue.label,visual);item.append(head,fields,evidence.label,evidenceNote);list.append(item);
      const graph=graphicEditor(item,{
        read:()=>({scene,graphic:scene.graphic,title:scene.title,body:scene.body,style:owner.graphicStyle,
          external:applied()&&keepsStoryboardMedia(owner.scenes[index],scene),
          seconds:scene.estimateSeconds,overlay:scene.kind==='overlay'}),
        canSave:()=>current()&&editing()&&!operation&&getStoryboard()===board&&scene.kind!=='host',
        onSave:g=>{
          if(g){scene.graphic=g;scene.title=title.value=g.title;}
          else delete scene.graphic;
          title.maxLength=g?38:48;
          message=null;reflect();save();sync();
        },
      });
      if(board.input?.director||scene.directorBrief)addDirectionFields(item,scene,prefix,()=>{if(current()&&editing()&&!operation)save();});
      const reflect=()=>{
        details.hidden=graph.root.hidden=kind.value==='host';
        body.label.hidden=Boolean(scene.graphic);
        evidenceNote.hidden=Boolean(evidence.control.value.trim())||(kind.value==='host'&&!/\p{N}/u.test(dialogue.control.value));
      };
      const edit=(name,control)=>{control.oninput=()=>{
        if(!current()||!editing()||operation)return;
        scene[name]=control.value;
        if(name==='kind'||name==='text')graph.refresh();
        if(name==='title'&&scene.graphic)scene.graphic.title=scene.title;
        if(name==='text'){
          scene.estimateSeconds=hasSpeech(scene.text)?Math.round(estimateSpeechSeconds(scene.text)*10)/10:null;
          showTiming();
        }
        message=null;reflect();save();sync();
      };};
      edit('text',dialogue.control);edit('kind',kind);edit('title',title);edit('body',body.control);edit('source',evidence.control);reflect();
    }
  }

  stageToggle.onclick=()=>{
    if(!current()||!applied()||operation||(!editing()&&!canApply()))return;
    reopened=!reopened;message=null;
    sync();onStageChange(editing());
  };
  document.addEventListener('avatar-ui-language',()=>{if(current()&&editing())syncTimeline(getStoryboard());});

  for(const control of [script,language,resources])control.oninput=()=>{
    if(!current()||!editing()||operation)return;
    updateDraft();message=null;save();sync();
  };
  draftButton.onclick=async()=>{
    if(!current()||!editing()||operation||!planner.ready())return;
    if(getStoryboard()&&!globalThis.confirm(t('explainer.redraft')))return;
    const data=owner,payload=source(),directed=Boolean(payload.director?.enabled);
    operation='plan';show('explainer.working');
    if(directed)onDirecting(true);
    try{
      const {text,language:spokenLanguage,resources:notes}=payload;
      const result=directed?await planner.plan(payload):
        await request('/api/explainer/plan',{text,language:spokenLanguage,resources:notes});
      if(!current()||owner!==data)return;
      if(result?.version!==VERSION||!Array.isArray(result.scenes)||!result.scenes.length)throw Error(t('explainer.missing'));
      const input={text,language:spokenLanguage,...(directed?{director:payload.director,resources:notes}:{})};
      data.explainerDraft={...payload,storyboard:{...result,input}};
      save();show('explainer.ready');
    }catch(e){if(current()&&owner===data)show('explainer.failed',{detail:e.message},true);}
    finally{if(directed)onDirecting(false);if(current()&&owner===data){operation='';sync();}}
  };
  applyButton.onclick=async()=>{
    const board=getStoryboard();
    if(!current()||!editing()||operation||stale(board)||!complete(board)||!canApply())return;
    const data=owner,{version,scenes,concept}=board,index=selected;
    let accepted=false;
    operation='apply';show('explainer.applying');
    try{
      const proposed=structuredClone(scenes);
      for(const scene of proposed)if(scene.kind==='host')delete scene.graphic;
      const changed=await onApply({version,scenes:proposed,director:board.input?.director,concept},index);
      if(changed===false){message=null;return;}
      if(current()&&owner===data){reopened=false;accepted=true;show('explainer.applied',{count:scenes.length});}
    }catch(e){if(current()&&owner===data){reopened=applied();show('explainer.failed',{detail:e.message},true);}}
    finally{if(current()&&owner===data){
      operation='';sync();onStageChange(editing());
      if(accepted)stageToggle.focus({preventScroll:true});
    }}
  };
  return {sync,restore,get editing(){return editing();},get busy(){return Boolean(operation||preflight.busy);}};
}
