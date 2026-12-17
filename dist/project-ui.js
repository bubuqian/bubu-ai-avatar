import {hasProjectType,inferProjectType,PROJECT_ID,PROJECT_TYPES} from './project-types.js';
import {t,setText,bindAttr,uiLanguage} from './ui-language.js';
import {libraryTools} from './library-ux.js';
import {PRESENTATION_MODES,FOLIO_STYLE,EDITORIAL_STYLE,VISUAL_TEMPLATES,visualTemplate} from './presentation-options.js';

const legacyKey='avatar-studio-project-preset-v1',marker=legacyKey+'-project-library';
const readLocal=key=>{try{return localStorage.getItem(key);}catch{return null;}};
const writeLocal=(key,value)=>{try{value===null?localStorage.removeItem(key):localStorage.setItem(key,value);}catch{/* Disk is authoritative. */}};
const decoded=raw=>{try{return JSON.parse(raw);}catch{return null;}};
const $=id=>document.getElementById(id);
const el=(tag,value)=>setText(document.createElement(tag),value||'');
function pushButton(name,fn,style='text-button'){
  const node=el('button',name);node.type='button';node.className=style;node.onclick=fn;return node;
}

const hasGraphics=type=>type==='explainer'||type==='presentation';

// The library and editor live on separate pages. Share one picker, never
// load a page of 22 animations, and drop the player as soon as it is hidden.
function graphicPicker({getDraft,apply}){
  const panel=$('project-graphics'),select=$('project-graphic-style'),preview=$('project-graphic-preview');
  const dialog=$('project-graphic-dialog'),status=$('project-graphic-status'),accept=$('project-graphic-apply');
  const scope=$('project-theme-scope'),samples=$('project-graphic-samples');
  const sample=$('project-graphic-sample'),framed=$('project-graphic-framed');
  const name=entry=>entry?.[uiLanguage()]||t('project.graphicLegacy');
  const current=()=>visualTemplate(getDraft()?.graphicStyle);
  const currentScope=()=>getDraft()?.themeScope==='show'?'show':'graphics';
  const selectedScope=()=>packaging?scope.querySelector(':checked').value:undefined;
  const currentLabel=()=>t(packaging?(currentScope()==='show'?'project.themeShow':'project.themeGraphics'):'project.graphicStyle')+' · '+name(current());
  let supported=false,packaging=false,projectType,pickerType,showFrame=false;
  function option(id,label){
    const item=el('option',label);item.value=id;item.defaultSelected=id===FOLIO_STYLE;select.append(item);
  }
  // A still-running earlier local service can serve updated static files.
  option(FOLIO_STYLE,()=>t('project.graphicFolio'));
  option(EDITORIAL_STYLE,()=>t('project.graphicEditorial'));
  function configure(enabled,themePackaging){
    if(!enabled)return;
    supported=true;panel.classList.add('with-samples');select.replaceChildren();
    for(const entry of VISUAL_TEMPLATES)option(entry.id,()=>entry.number+' · '+name(entry));
    setText($('project-graphic-count'),()=>t('project.graphicCount',{n:VISUAL_TEMPLATES.length}));
    packaging=themePackaging===true;
    if(packaging){
      scope.hidden=false;
      setText($('project-graphic-label'),()=>t('project.themeStyle'));
      setText($('project-graphic-title'),()=>t('project.themeChange'));
    }
  }
  function paint(){
    const entry=visualTemplate(select.value);
    if(!supported||!entry||panel.hidden)return;
    const whole=selectedScope()==='show',slides=pickerType==='presentation';
    setText(status,'');accept.disabled=entry.id===current()?.id&&(!packaging||selectedScope()===currentScope());
    if(packaging){
      const hint=slides?(whole?'project.themeSlidesHint':'project.graphicHint'):(whole?'project.themeExplainerHint':'project.themeGraphicsHint');
      setText($('project-graphic-hint'),()=>t(hint));
      samples.hidden=!(slides&&whole);
      $('project-graphic-caption').hidden=!samples.hidden;
      if(samples.hidden)showFrame=false;
      sample.setAttribute('aria-pressed',String(!showFrame));
      framed.setAttribute('aria-pressed',String(showFrame));
    }
    setText($('project-graphic-guide'),()=>entry[uiLanguage()+'Guide']);
    $('project-graphic-colors').replaceChildren(...entry.colors.map(color=>{
      const dot=el('i');dot.style.backgroundColor=color;return dot;
    }));
    const variant=showFrame?'framed'+(uiLanguage()==='en'?'?ui=en':''):'preview';
    const src='/api/templates/'+encodeURIComponent(entry.id)+'/'+variant;
    if(preview.firstChild?.getAttribute('src')===src)return;
    const frame=el('iframe');
    frame.dataset.style=entry.id;
    frame.setAttribute('sandbox','allow-scripts');
    frame.referrerPolicy='no-referrer';
    bindAttr(frame,'title',()=>name(entry)+' · '+t(showFrame?'project.themeFrameSample':'project.graphicSample'));
    frame.src=src;
    preview.replaceChildren(frame);
  }
  select.onchange=paint;
  scope.onchange=paint;
  sample.onclick=()=>{showFrame=false;paint();};
  framed.onclick=()=>{showFrame=true;paint();};
  document.addEventListener('avatar-ui-language',()=>{if(showFrame)paint();});
  for(const [key,step] of [['prev',-1],['next',1]]){
    $('project-graphic-'+key).onclick=()=>{
      select.selectedIndex=(select.selectedIndex+step+select.length)%select.length;
      paint();
    };
  }
  function show(type){
    pickerType=type;
    panel.hidden=select.disabled=!hasGraphics(type);
    if(panel.hidden){showFrame=false;preview.replaceChildren();}else paint();
  }
  const edit=pushButton('',()=>{
    $('project-graphic-status').before(panel);
    select.value=current()?.id||FOLIO_STYLE;
    if(packaging)scope.querySelector('[value="'+currentScope()+'"]').checked=true;
    setText($('project-graphic-current'),()=>t('project.graphicCurrent',{name:packaging?currentLabel():name(current())}));
    show(projectType);dialog.showModal();select.focus();
  },'secondary');
  edit.id='project-graphic-edit';edit.hidden=true;edit.setAttribute('aria-haspopup','dialog');
  $('project-context-type').after(edit);
  accept.onclick=()=>{
    const entry=visualTemplate(select.value);
    if(!entry||!dialog.open)return;
    const changedScope=packaging&&selectedScope()!==currentScope()?selectedScope():undefined;
    if(!apply(entry.id,changedScope))return setText(status,()=>t('project.graphicBusy'));
    dialog.close();
  };
  $('project-graphic-cancel').onclick=()=>dialog.close();
  dialog.onclose=()=>show(null);
  function sync(type){
    projectType=type;
    edit.hidden=!(supported&&hasGraphics(type));
    if(!edit.hidden)setText(edit,currentLabel);
  }
  return {configure,show,sync,get value(){return visualTemplate(select.value)?.id||FOLIO_STYLE;},
    get themePackaging(){return packaging;},get themeScope(){return selectedScope();}};
}

export function projectLibrary({request,upload,defaults,newDefaults=defaults,hydrate,getDraft,canLeave,applyGraphicStyle,onHistoryChange,download}){
  let record=null,cards=[],history=false,view='active',trashEnabled=false,busy=false,problem='',version=0,synced=0,saving=null,timer,pendingBackup=null,conflict=null;
  const form=$('project-create'),views=['active','archive','trash'];
  const graphics=graphicPicker({getDraft,apply:(id,scope)=>canLeave()&&applyGraphicStyle(id,scope)});
  let planningOpen=false;
  const recoveryKey=id=>`avatar-studio-recovery-v1:${id}`;
  let journal='',resumedKey='';
  const info=(body,error=false)=>{const message=$(record?'project-action-status':'project-library-status');setText(message,body);message.classList.toggle('error',error);};
  const matches=draft=>draft?.profile===defaults().profile&&Array.isArray(draft.scenes)&&draft.scenes.length>0&&draft.scenes.length<=30&&['talk','lecture'].includes(draft.mode);
  const currentType=()=>record&&PROJECT_TYPES[record.type];

  function syncContext(){
    const type=currentType();
    $('project-context').hidden=!record;
    setText($('project-context-type'),type?()=>t('type.'+record.type):'');
    graphics.sync(record?.type);
    const name=getDraft()?.title?.trim();setText($('project-context-name'),name||(()=>t('project.untitled')));
    const badge=$('project-save-state');
    setText(badge,problem||(!record?'':()=>t(version!==synced?'project.saving':'project.saved')));
    badge.classList.toggle('error',Boolean(problem));
    $('project-save-retry').hidden=!problem||!record||version===synced;
    $('project-save-recovery').hidden=!conflict&&!(problem&&version!==synced);
  }
  function persistRecovery(){
    if(record&&journal)writeLocal(journal,JSON.stringify({rev:record.rev,draft:getDraft(),backup:pendingBackup,at:Date.now()}));
  }
  function restoreJournal(){
    const key=recoveryKey(record.id),prefix=key+':tab:',pointer=key+':owner';
    // A new window can inherit its opener's sessionStorage. Only a reload may
    // auto-resume that tab's edits, and the new document writes to a fresh key.
    journal=prefix+crypto.getRandomValues(new Uint32Array(4)).join('-');
    let previous='';
    try{
      if(performance.getEntriesByType('navigation')[0]?.type==='reload')previous=sessionStorage.getItem(pointer)||'';
      sessionStorage.setItem(pointer,journal);
    }catch{/* Browser storage may be unavailable; disk and manual export still work. */}
    const owner=previous.startsWith(prefix)&&readLocal(previous)!==null?previous:key;
    const local=decoded(readLocal(owner));
    const same=entry=>JSON.stringify(entry.draft)===JSON.stringify(record.draft);
    if(matches(local?.draft)&&local.rev===record.rev){
      resumedKey=owner;version=1;pendingBackup=local.backup;
      return local.draft;
    }
    // A stale draft (including a journal left by an interrupted session) is
    // exportable, never auto-applied over a newer disk version.
    const keys=[key,key+':conflict'];
    try{keys.push(...Object.keys(localStorage).filter(k=>k.startsWith(prefix)));}catch{}
    for(const k of keys){
      const entry=decoded(readLocal(k));
      if(!matches(entry?.draft)||same(entry))continue;
      if(!conflict||(entry.at||0)>(conflict.at||0))conflict=entry;
      if(k===owner){conflict=entry;break;}
    }
    return record.draft;
  }
  function queue(backup){
    if(!record||record.archivedAt||record.trashedAt)return;
    if(backup)pendingBackup=backup;
    version++;persistRecovery();syncContext();clearTimeout(timer);
    timer=setTimeout(()=>{void flush().catch(()=>{});},260);
  }
  async function flush(){
    clearTimeout(timer);
    if(saving)return saving;
    if(!record||version===synced)return;
    saving=(async()=>{
      problem='';syncContext();
      while(version!==synced){
        const expected=version,backup=pendingBackup;
        const next=await request(`/api/projects/${record.id}`,{rev:record.rev,draft:getDraft(),backup});
        record=next;synced=expected;
        if(backup===pendingBackup)pendingBackup=null;
        if(resumedKey){writeLocal(resumedKey,null);resumedKey='';}
        if(version===synced)writeLocal(journal,null);else persistRecovery();
      }
    })().catch(e=>{
      problem=()=>t(e.status===409?'project.conflict':'project.saveFailed',{detail:e.message});
      throw e;
    }).finally(()=>{saving=null;syncContext();});
    return saving;
  }
  function navigate(id,nextView){
    const url=new URL('/',location.href);
    if(id)url.searchParams.set('project',id);
    else if(nextView&&nextView!=='active')url.searchParams.set('view',nextView);
    location.assign(url.href);
  }
  async function leave(){
    if(!canLeave())throw Error(t('project.busy'));
    await flush();
  }
  function action(fn){return async()=>{
    if(busy)return;
    busy=true;info('');
    try{await fn();}catch(e){info(e.message,true);}finally{busy=false;}
  };}
  async function refreshCards(){
    info(()=>t('project.loading'));
    try{cards=await request('/api/projects');renderCards();info('');}
    catch(e){info(()=>t('project.loadFailed',{detail:e.message}),true);}
  }
  function updateCard(updated){
    cards=cards.map(card=>card.id===updated.id?{...card,...updated}:card).sort((a,b)=>b.updated.localeCompare(a.updated)||a.id.localeCompare(b.id));renderCards();
  }
  const viewOf=item=>item.trashedAt?'trash':item.archivedAt?'archive':'active';
  function setTrashSupport(enabled){
    trashEnabled=enabled===true;$('project-view-trash').hidden=!trashEnabled;
    if(!trashEnabled&&view==='trash')view='active';
  }
  async function moveToTrash(item,current=false){
    const name=current?(getDraft()?.title?.trim()||item.draft.title):item.title;
    if(!window.confirm(t(current?'project.confirmDiscard':'project.confirmTrash',{name})))return;
    if(current)await leave();
    const updated=await request(`/api/projects/${item.id}/trash`,{trashed:true,rev:current?record.rev:item.rev});
    if(current){navigate(null,'trash');return;}
    updateCard(updated);info(()=>t('project.trashed'));
  }
  async function duplicate(item){
    const en=uiLanguage()==='en';
    const note=en?'Copy the latest saved draft and reference assets? Render history stays with the original. Confirm consent again in the new project.':
      '复制最近保存的草稿并沿用素材？生成记录仍归原项目。副本需重新确认素材授权。';
    if(!window.confirm(note))return;
    await leave();
    const src=await request('/api/projects/'+item.id);
    if(src.id!==item.id||src.trashedAt||src.type!==item.type)throw Error(t('project.newerRevision'));
    const suffix=en?' · Copy':' · 副本';
    const title=src.draft.title.slice(0,60-suffix.length).replace(/[\uD800-\uDBFF]$/u,'').trimEnd()+suffix;
    const draft=hydrate({...src.draft,title,consent:false});
    // Existing import path gives slides their own project ownership and clears
    // in-flight operation references. Immutable assets stay shared.
    const created=await request('/api/projects',{type:item.type,imported:true,sourceProjectId:item.id,draft});
    navigate(created.id);
  }
  const library=libraryTools({render:renderCards,refresh:action(refreshCards),duplicate:item=>action(()=>duplicate(item))()});
  function renderCards(){
    const query=$('project-search').value.trim().toLocaleLowerCase();
    for(const item of views){const button=$('project-view-'+item);button.setAttribute('aria-pressed',String(item===view));}
    setText($('project-view-note'),()=>view==='trash'?t('project.trashHelp'):view==='archive'?t('project.archiveHelp'):(trashEnabled?'':t('project.needRestart')));
    const scoped=cards.filter(item=>viewOf(item)===view);
    const others=scoped.filter(item=>{
      if(!library.filter(item))return false;
      const kind=item.unavailable?t('project.unreadable'):t('type.'+item.type);
      return [item.title,PROJECT_TYPES[item.type]?.label,kind,item.overview?.look].join(' ').toLocaleLowerCase().includes(query);
    });
    const filtered=library.summary(scoped.length,others.length);
    const list=$('project-list');list.replaceChildren();
    if(!others.length){const no=el('p',()=>t(filtered?'project.noMatches':({trash:'project.noTrash',archive:'project.noArchive',active:'project.noActive'})[view]));no.className='quiet';list.append(no);return;}
    for(const item of others){
      const card=el('article');card.className='project-card';card.setAttribute('aria-label',item.title);
      const heading=el('h2',item.title);
      if(item.unavailable){
        const body=el('div'),detail=el('p');card.classList.add('lib-unavailable');
        setText(heading,item.id+'.json');setText(detail,()=>t('project.unreadable'));detail.className='error';
        body.append(heading,detail);card.append(body,pushButton(()=>t('project.retryRead'),action(refreshCards),'secondary'));
        list.append(card);continue;
      }
      const actions=el('div');actions.className='row';
      if(view==='trash')actions.append(pushButton(()=>t('project.restore'),action(async()=>{
        updateCard(await request(`/api/projects/${item.id}/trash`,{trashed:false,rev:item.rev}));
        info(()=>t(item.archivedAt?'project.restoredArchive':'project.restoredActive'));
      }),'secondary'));
      else{
        const archived=view==='archive';
        if(!archived)actions.append(pushButton(()=>t('project.continue'),action(async()=>{await leave();navigate(item.id); }),'secondary'));
        actions.append(pushButton(()=>t(archived?'project.unarchive':'project.archive'),action(async()=>{
          if(!archived&&!window.confirm(t('project.confirmArchive',{name:item.title})))return;
          updateCard(await request(`/api/projects/${item.id}/archive`,{archived:!archived}));
          info(()=>t(archived?'project.restored':'project.archivedDone'));
        })));
        if(trashEnabled)actions.append(pushButton(()=>t('project.delete'),action(()=>moveToTrash(item)),'text-button project-danger'));
      }
      library.decorate(card,item,heading,actions,view);list.append(card);
    }
  }

  async function importProject(file){
    if(!file)return;
    const raw=JSON.parse(await file.text()),incoming=raw?.draft||raw?.plan||raw;
    if(!matches(incoming))throw Error(t('project.invalidImport'));
    const candidate=raw.projectType||raw.type||incoming.projectType;
    const type=hasProjectType(candidate)?candidate:inferProjectType(incoming);
    await leave();
    const created=await request('/api/projects',{type,imported:true,sourceProjectId:raw.sourceProjectId||raw.projectId||raw.id,draft:hydrate({...incoming,consent:false})});
    navigate(created.id);
  }
  function setHistory(value){history=value;onHistoryChange();}
  function showShell(active){
    const isPresentation=record?.type==='presentation';
    const isExplainer=record?.type==='explainer';
    const editorial=Boolean(record&&(isPresentation?getDraft()?.presentation&&!planningOpen:isExplainer?getDraft()?.explainer&&!planningOpen:true));
    $('project-library').hidden=Boolean(record);
    $('project-intro').hidden=!record;
    $('project-library-open').hidden=!record;
    $('project-discard').hidden=!record||!trashEnabled;
    $('presentation-entry').hidden=!isPresentation;
    $('project-workspace').hidden=!record&&!history;
    $('project-workspace').classList.toggle('project-jobs-only',!editorial);
    $('project-editor').hidden=!editorial;
    $('project-generate').hidden=!editorial;
    $('project-job-toggle').hidden=!record&&!history;
    setText($('project-history-open'),()=>t(history?'project.closeHistory':'project.history'));
    $('project-history-open').setAttribute('aria-expanded',String(history));
    $('project-manuscript-jump').hidden=record?.type!=='manuscript';
    if(active!==undefined){setText($('project-load-message'),active);$('project-load-message').classList.toggle('error',Boolean(active));}
    syncContext();
  }
  async function load(){
    const params=new URL(location.href).searchParams,project=params.get('project');
    const requested=params.get('view');if(views.includes(requested)&&(requested!=='trash'||trashEnabled))view=requested;
    let error='',draft=null;
    const legacy=decoded(readLocal(legacyKey));
    // The original browser draft is left untouched. Never create an empty project on first launch.
    if(!readLocal(marker)&&matches(legacy)){
      if(JSON.stringify(hydrate(legacy))!==JSON.stringify(hydrate(defaults()))){
        try{
          const backup=decoded(readLocal(legacyKey+'-before-manuscript'));
          const carried=await request('/api/projects',{legacy:true,draft:hydrate(legacy),backup:matches(backup)?hydrate(backup):null});
          writeLocal(marker,carried.id);
        }catch(e){error=()=>t('project.legacyFailed',{detail:e.message});}
      }
    }
    if(project&&PROJECT_ID.test(project)){
      try{
        record=await request(`/api/projects/${project}`);
        if(record.trashedAt||record.archivedAt){view=record.trashedAt&&trashEnabled?'trash':'archive';const discarded=record.trashedAt;error=()=>t(discarded?'project.alreadyTrash':'project.alreadyArchive');record=null;}
        else draft=restoreJournal();
      }catch(e){record=null;error=()=>t('project.openFailed',{detail:e.message});}
    }
    if(!record)await refreshCards();
    return {draft,error};
  }
  function setPlanning(open){planningOpen=Boolean(open);showShell();}

  for(const [id,type] of Object.entries(PROJECT_TYPES)){
    const label=el('label');label.className='project-type-option';
    const input=document.createElement('input');input.type='radio';input.name='new-project-type';input.value=id;input.required=true;
    const copy=el('span');copy.append(el('strong',()=>t('type.'+id)),el('small',()=>t('type.'+id+'Desc')));label.append(input,copy);$('project-type-options').append(label);
  }
  $('project-search').oninput=renderCards;
  for(const item of views)$('project-view-'+item).onclick=()=>{view=item;info('');renderCards();};
  $('project-library-open').onclick=action(async()=>{await leave();navigate();});
  $('project-discard').onclick=action(async()=>{if(record&&trashEnabled)await moveToTrash(record,true);});
  // The chooser only prefills the form. No project write until explicit submit.
  let recommendation=null,talkFormats=false;
  const format=$('project-talk-format');
  function setTalkFormats(supported){
    talkFormats=supported;
    format.querySelector('[value="wide"]').disabled=!supported;
    format.value=supported?'wide':'landscape';
  }
  const clearSuggestion=()=>{recommendation=null;$('help-selection')?.remove();};
  function syncGraphics(){
    const type=form.querySelector('input[name="new-project-type"]:checked')?.value;
    $('project-talk-format-field').hidden=!talkFormats||PROJECT_TYPES[type]?.mode!=='talk';
    graphics.show(form.hidden?null:type);
  }
  $('project-type-options').addEventListener('change',()=>{clearSuggestion();syncGraphics();});
  function suggestProject({type,mode,orientation},note){
    if(busy||record||!hasProjectType(type))return;
    createForm(true);clearSuggestion();
    form.querySelector('input[name="new-project-type"][value="'+type+'"]').checked=true;
    syncGraphics();
    recommendation={type,mode,orientation};
    if(talkFormats&&PROJECT_TYPES[type].mode==='talk'&&orientation)format.value=orientation;
    const summary=el('p',note);summary.id='help-selection';summary.className='quiet';
    $('project-type-options').after(summary);
    $('project-new-title').focus();
  }
  function createForm(open){
    form.hidden=!open;$('project-new').setAttribute('aria-expanded',String(open));
    if(!open){clearSuggestion();form.reset();}
    syncGraphics();
    $(open?'project-new-title':'project-new').focus();
  }
  $('project-new').onclick=()=>{if(!busy)createForm(true);};
  // Lazy import keeps an editor served by an older running backend usable.
  const openShows=action(async()=>{
    await leave();
    const module=await import('./show-ui.js').catch(()=>null);
    if(!module)throw Error(t('shows.unavailable'));
    module.openShows({request,upload,record,draft:record?getDraft():null,openProject:navigate,info,themePackaging:graphics.themePackaging});
  });
  const shows=pushButton(()=>t('shows.home'),openShows,'secondary');
  const saveShow=pushButton(()=>t('shows.save'),openShows);
  shows.id='shows-open';saveShow.id='shows-from-project';
  const choices=el('div');choices.className='row';
  $('project-new').before(choices);choices.append(shows,$('project-new'));
  $('project-discard').before(saveShow);
  $('project-new-cancel').onclick=()=>{if(!busy)createForm(false);};
  form.onsubmit=event=>{event.preventDefault();void action(async()=>{
    const type=new FormData(form).get('new-project-type');if(!hasProjectType(type))throw Error(t('project.chooseType'));
    const buttons=form.querySelectorAll('button');for(const button of buttons)button.disabled=true;
    try{
      await leave();
      const title=$('project-new-title').value.trim()||t('project.untitledType',{type:t('type.'+type)});
      const fresh={...newDefaults(),title,mode:PROJECT_TYPES[type].mode};
      if(fresh.mode==='talk'&&talkFormats&&['wide','portrait'].includes(format.value))fresh.outputFormat=format.value;
      if(hasGraphics(type)){
        fresh.graphicStyle=graphics.value;
        if(graphics.themePackaging)fresh.themeScope=graphics.themeScope;
      }
      if(recommendation?.type===type){
        if(recommendation.mode==='lecture'&&type==='free'){fresh.mode='lecture';delete fresh.outputFormat;}
        if(!talkFormats&&type==='manuscript'&&recommendation.orientation==='portrait')fresh.outputFormat='portrait';
        if(type==='presentation'&&Object.hasOwn(PRESENTATION_MODES,recommendation.mode)){
          fresh.deckWork={mode:recommendation.mode,runtime:60,language:'zh',audience:'',pages:[],pageNotes:{},preview:null};
        }
      }
      const created=await request('/api/projects',{type,draft:fresh});navigate(created.id);
    }finally{for(const button of buttons)button.disabled=false;}
  })();};
  $('project-import').onchange=event=>{const target=event.currentTarget,file=target.files[0];target.value='';void action(()=>importProject(file))();};
  $('project-history-open').onclick=()=>{setHistory(!history);if(history)$('project-workspace').scrollIntoView({block:'nearest'});};
  $('project-job-toggle').onclick=()=>{setHistory(!history);if(!record)$('project-history-open').focus();};
  $('project-save-retry').onclick=()=>{void flush().catch(()=>{});};
  $('project-save-recovery').onclick=()=>{
    const recovery=problem&&version!==synced?getDraft():conflict?.draft;
    if(recovery)download(JSON.stringify({...recovery,projectType:record?.type,sourceProjectId:record?.id},null,2),'avatar-recovered-draft.json');
  };
  $('project-manuscript-jump').onclick=()=>{$('manuscript-panel').open=true;$('manuscript-panel').scrollIntoView({block:'start'});$('manuscript-text').focus({preventScroll:true});};
  // The small browser journal protects edits made just before reload or a local server interruption.
  addEventListener('pagehide',()=>{if(record&&version!==synced)persistRecovery();});
  // Back/forward must not revive a cached editor for a trashed project.
  addEventListener('pageshow',event=>{if(event.persisted){if(record)location.reload();else void refreshCards();}});
  return {load,showShell,setHistory,setPlanning,queue,flush,importProject,syncContext,setTrashSupport,suggestProject,setTemplateSupport:graphics.configure,
    setTalkFormats,get themePackaging(){return graphics.themePackaging;},
    get record(){return record;},get history(){return history;},get backup(){return pendingBackup||record?.backup;}};
}
