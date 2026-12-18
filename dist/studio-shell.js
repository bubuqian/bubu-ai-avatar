import {setText,uiLanguage,jobStep,t} from './ui-language.js';
import {changeImpact} from './edit-state.js';
import {hasApprovedAudio} from './audio-review.js';
const $=id=>document.getElementById(id);
const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
// An older, still-running server may serve newer editor files but not yet
// expose the progress module. Keep the editor usable until it is restarted.
let progressUI;
export function trackRequest(...args){
  return progressUI?.trackRequest(...args)??(()=>{});
}
export async function mountTaskProgress(){
  try{
    const module=await import('./task-progress.js');
    module.mountTaskProgress();
    progressUI=module;
  }catch{
    const notice=node('p','quiet','进度栏暂不可用。若刚更新，请重启应用并刷新页面。','Progress unavailable. If you just updated, restart the app and refresh.');
    notice.setAttribute('role','status');
    document.body.prepend(notice);
  }
}
function node(tag,cls,zh,en){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(zh)setText(n,()=>tr(zh,en));return n;
}
function button(zh,en,fn,cls='text-button'){
  const b=node('button',cls,zh,en);b.type='button';b.addEventListener('click',fn);return b;
}
const advice={
  script:['先写这一段台词。','Write the dialogue for this segment.'],
  audio:['台词还没有匹配的已验收音轨。先试听或重新配音。','Review or record a track for this script before generating.'],
  board:['只制作图解与字幕，不调用人物模型。','Graphics and captions only. No presenter generation.'],
  reuse:['使用已选视频与音轨，只重新合成。请确认口型仍然匹配。','Recompose from the selected video and audio. Check lip sync.'],
  anchor:['请先在人物与素材中验收定妆照。','Approve a portrait under Presenter & media first.'],
  missingClip:['先在画面中选择一段已验收的口播视频。','Choose the approved footage in Visuals.'],
  running:['这一段正在生成。可以继续编辑其他片段。','Rendering. Other segments remain editable.'],
  runningOld:['正在生成修改前的版本。新修改已留在草稿中，未重新提交。','Rendering the previous version. New edits remain in the draft and have not been submitted.'],
  new:['将用已采用音轨生成人物，再合成画面。','Generate the presenter using the approved audio, then composite.'],
  perform:['人物、动作或驱动音轨已变。需要重新生成人物。','The presenter, performance or driving audio changed. A new take is needed.'],
  post:['人物与音轨未变，可仅重做后期。若找不到原片将停止，不会重跑模型。','Recompose only. If the original take is unavailable, the job stops without running the model.'],
  done:['当前为合成版本。可继续改字幕或版式，保留原人物。','This is a composite. Edit captions or layout to reuse the original.'],
  variation:['已有成片。换种子会新增候选，保留已采用版本。','An approved take exists. A new seed adds an alternative without replacing it.']
};
export function mountStudioShell(ctx){
  const {project,getData,index,state,locked,history,travel,goScene,ready}=ctx;
  const workspace=$('project-workspace'),nav=node('nav','ux-rail'),steps=node('div','ux-steps');
  const title=$('project-context'),head=title.querySelector('.row');
  const guide=node('div','ux-guide'),actions=node('div','ux-run-actions');
  const commit=node('div','ux-commit'),impact=node('span','ux-impact'),activity=node('div','ux-activity');
  const undo=button('撤销','Undo',()=>travel(false)),redo=button('重做','Redo',()=>travel(true));
  undo.id='ux-undo';redo.id='ux-redo';undo.title='Ctrl + Z';redo.title='Ctrl + Shift + Z';
  const navItems={},root=document.body;
  const railText=[['materials','人物与素材','Presenter & media'],['edit','片段制作','Segments'],['review','全片验收','Review'],['history','历史任务','History']];
  let tab='edit',lastPhase='',latest=[],lastHint='',activeId='';
  function show(key,scroll=true){
    const switchList=key==='review'||tab==='review';
    if(key!==tab){
      for(const player of document.querySelectorAll('#project-workspace video,#project-workspace audio'))player.pause();
    }
    tab=key;root.dataset.studio=key;
    for(const [id,b] of Object.entries(navItems))b.setAttribute('aria-pressed',String(key===id));
    if(key!=='edit')ctx.stopPreview();else ctx.preview();
    syncGuide();
    if(scroll)title.scrollIntoView({block:'start'});
    if(switchList||key==='history')ctx.refresh(switchList);
  }
  for(const [key,zh,en] of railText){
    const btn=button(zh,en,()=>show(key),'ux-step');btn.dataset.workspace=key;
    navItems[key]=btn;steps.append(btn);
  }
  nav.append(steps,$('presenters-mount'),undo,redo,$('refresh'));title.after(nav,guide);
  const status=$('project-save-state');title.firstElementChild.append(status);
  const render=$('run');render.className='primary';
  head.append($('report-mount'),render);
  const headerTools=node('div','ux-heading-tools');
  headerTools.append($('manuscript-draft-toggle'),$('add'));
  const heading=$('scene-title').parentElement;
  heading.append(headerTools);
  const settings=node('details','ux-advanced');
  settings.append(node('summary','', '高级生成设置','Advanced generation settings'),$('tail-optimization'),$('scene-timing-hint'));
  $('ux-materials').append(settings);
  const test=$('test');test.className='primary';
  const next=button('','',()=>doNext(),'secondary');next.id='ux-next';
  const guideText=node('span','ux-guidance');
  guide.append(guideText,next);
  const secondary=button('换种子生成候选','New seed',()=>ctx.variation(),'secondary');
  secondary.id='ux-alternative';
  const only=button('只重新合成本段','Recompose segment',()=>ctx.post(),'primary');
  only.id='ux-post';
  const more=button('明确重新生成人物','Regenerate presenter',()=>{
    if(confirm(tr('将调用视频模型生成新的口播，而不是只改后期。继续？','Generate a new presenter video instead of recomposing?')))test.click();
  });
  actions.append(secondary,more,only,test);commit.append(impact,actions);
  $('ux-action').append(commit);
  const notice=node('div','ux-notice');notice.setAttribute('role','status');
  guide.after(notice);notice.append($('message'),activity);
  const historyTitle=node('div','ux-review-heading'),reviewText=node('p','quiet');
  historyTitle.append(node('h2','', '全片验收','Review full videos'),reviewText);
  const review=node('section','ux-review');
  review.append(historyTitle,button('查看全部任务','View history',()=>show('history'),'secondary'));
  $('ux-job-list').before(review);
  const nextMaterial=button('继续编辑片段 →','Continue editing →',()=>show('edit'),'primary');
  $('ux-materials').append(nextMaterial);
  // Keep one project-independent navigation, even for projects started on a source page.
  function phase(){
    if(!project())return 'home';
    if($('project-editor').hidden||ctx.inDraft())return 'planning';
    return 'production';
  }
  function goal(){
    const d=getData(),s=d.scenes[index()];
    if(!s)return null;
    if(tab==='materials')return null;
    if(tab==='history'||tab==='review')return null;
    const code=changeImpact(d,s,state(s));
    if(!d.consent)return ['consent','先确认本项目的素材授权。','Confirm the rights to the project media.','前往确认','Review consent'];
    if(code==='script')return ['script','当前片段还没有台词。','This segment needs dialogue.','填写台词','Write dialogue'];
    if(code==='audio')return ['audio','为当前台词准备音轨，试听后再采用。','Prepare and review a voice track.','选择或生成音轨','Review audio'];
    if(code==='anchor')return ['anchor','确认一张符合画幅的清晰定妆照。','Confirm a portrait matching the output frame.','选择数字人','Select presenter'];
    if(code==='missingClip')return ['clip','当前片段选择了复用视频。','This segment reuses existing footage.','选择视频','Choose clip'];
    const need=d.scenes.findIndex((x,i)=>i!==index()&&(!hasApprovedAudio(x)||(!state(x).row?.selected&&['review','error'].includes(state(x).job?.status))));
    if(need>=0)return ['jump','还有片段需要确认。','Other segments need attention.','前往第 '+(need+1)+' 段','Go to '+(need+1),need];
    return null;
  }
  function doNext(){
    const g=goal();if(!g)return;
    if(g[0]==='jump')return goScene(g[5]);
    if(['consent','anchor'].includes(g[0])){
      show('materials');const target=g[0]==='consent'?$('consent'):$('anchor-title');target.scrollIntoView({block:'center'});target.focus({preventScroll:true});return;
    }
    const name={script:'dialogue',audio:'audio',clip:'visual'}[g[0]];
    const control=document.querySelector('[data-scene-tab="'+name+'"]');control?.click();control?.scrollIntoView({block:'center'});
    if(name==='dialogue')document.querySelector('#scenes textarea[data-key=text]')?.focus({preventScroll:true});
  }

  function syncGuide(){
    const g=phase()==='production'?goal():null;
    guide.hidden=!g;
    if(g){guideText.textContent=tr(g[1],g[2]);next.textContent=tr(g[3],g[4]);}
  }
  function sync(){
    const stage=phase();
    root.dataset.phase=stage;
    const editing=stage==='production';
    nav.hidden=!editing;render.hidden=!editing;
    $('report-mount').hidden=!editing;
    if(stage!==lastPhase){
      lastPhase=stage;
      const tools=$('scene-timeline').querySelector('.timeline-tools');
      if(editing&&tools)tools.before(headerTools);else heading.append(headerTools);
      if(editing)show('edit',false);else ctx.stopPreview();
    }
    undo.disabled=!history.canUndo||locked();redo.disabled=!history.canRedo||locked();
    syncGuide();
    if(!editing)return;
    const d=getData(),s=d.scenes[index()];
    if(!s)return;
    const st=state(s),kind=changeImpact(d,s,st);
    const special=kind==='post'||kind==='done';
    const mark=kind+':'+index()+':'+uiLanguage();
    if(lastHint!==mark){
      lastHint=mark;impact.textContent=tr(...advice[kind]);
      impact.dataset.kind=kind;
    }
    secondary.hidden=kind!=='variation';
    secondary.disabled=only.disabled=more.disabled=test.disabled||locked();
    only.hidden=more.hidden=!special;
    test.hidden=special;
    if(kind==='variation'){
      test.className='text-button';
      test.title=tr('使用原始种子单独生成，原任务保留','New job using the original seed. The original job remains available.');
    }else{test.className='primary';test.title='';}
    if(tab==='edit')ctx.preview();
  }
  function jobs(items,active){
    latest=items;activeId=active;
    const full=latest.filter(j=>!j.partial&&j.kind==='full'&&j.output);
    for(const item of $('jobs').children){
      if(item.classList.contains('job'))item.classList.toggle('is-full',full.some(j=>j.id===item.dataset.jobId));
    }
    const job=latest.find(j=>j.id===activeId);
    const failed=latest.find(j=>j.status==='error'||j.status==='review');
    const receiptId=$('message').dataset.jobId;
    const summary=job||(receiptId?latest.find(j=>j.id===receiptId):failed);
    activity.replaceChildren();
    if(summary&&project()){
      const go=button('查看任务','View job',()=>{
        show('history');
        const match=[...$('jobs').children].find(el=>el.dataset.jobId===summary.id);
        match?.scrollIntoView({block:'center'});
      });
      if(summary.id!==receiptId){
        const label=node('span');setText(label,()=>jobStep(summary));activity.append(label);
      }
      activity.append(go);
    }
    setText(reviewText,()=>full.length?tr('当前任务页有 '+full.length+' 个完整版本。','Full versions on this page: '+full.length):
      tr('本页还没有整片。可翻页查看早期成片，或在历史任务里检查单段。','No full videos on this page. Check older pages or review segments in History.'));
  }
  document.addEventListener('keydown',e=>{
    if(!project()||!ready()||locked()||phase()!=='production'||document.querySelector('dialog[open]')||
      e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey)||e.target.closest('input,select,textarea,[contenteditable=true]'))return;
    const key=e.key.toLowerCase();
    if(key!=='z'&&key!=='y')return;
    e.preventDefault();travel(key==='y'||e.shiftKey);
  });
  document.addEventListener('avatar-ui-language',sync);
  return {sync,show,jobs,editing:()=>phase()==='production'&&tab==='edit'};
}

// Accept only after preview. Never store the raw request, credentials or a
// pending suggestion in the recipe; cancelling is a no-op.
export function previewPerformance(result,preview,prior){
  return new Promise(resolve=>{
    const dialog=node('dialog','ux-confirm'),list=node('ol','ux-beats');
    const title=node('h2','', '预览 AI 表演建议','Review the AI performance');
    dialog.setAttribute('aria-label',title.textContent);
    dialog.append(title,node('p','quiet','只替换本段的表演编排，台词、音色和定妆保持不变。','Changes only this performance, not speech, voice or portrait.'));
    for(const beat of result.performance||[]){
      const li=node('li');li.textContent='“'+beat.anchor+'” · '+tr(beat.timing+' · '+beat.label,beat.direction);list.append(li);
    }
    if(!list.children.length)dialog.append(node('p','', '建议不额外添加动作，保持自然演讲。','No additional gestures suggested. Keep a natural delivery.'));
    else dialog.append(list);
    for(const [text,zh,en] of [[prior,'原提示词','Current prompt'],[preview.prompt,'建议提交的提示词','Proposed prompt']]){
      if(!text)continue;
      const details=node('details'),pre=node('pre');pre.textContent=text;
      details.append(node('summary','',zh,en),pre);dialog.append(details);
    }
    const actions=node('div','row');
    actions.append(button('取消','Cancel',()=>dialog.close()),button('应用建议','Apply suggestion',()=>dialog.close('apply'),'primary'));
    dialog.append(actions);document.body.append(dialog);
    dialog.onclose=()=>{dialog.remove();resolve(dialog.returnValue==='apply');};dialog.showModal();
  });
}
