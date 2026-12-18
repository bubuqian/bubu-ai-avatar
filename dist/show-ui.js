import {setText,t,uiLanguage,uiCopy,apiError} from './ui-language.js';
import {trackRequest} from './studio-shell.js';
import {PROJECT_TYPES} from './project-types.js';
import {PRESENTATION_MODES,FOLIO_STYLE,VISUAL_TEMPLATES,visualTemplate} from './presentation-options.js';
import {studioDraftStyle} from './studio-design.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
function el(tag,value,cls=''){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(value!==undefined)setText(node,Array.isArray(value)?()=>tr(...value):value);
  return node;
}
function button(label,fn,cls='secondary'){
  const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;
}
const types=Object.keys(PROJECT_TYPES).map(id=>[id,()=>t('type.'+id)]);
const modes=Object.entries(PRESENTATION_MODES).map(([id,o])=>[id,()=>uiCopy(o.label)]);
const themes=VISUAL_TEMPLATES.map(o=>[o.id,()=>o[uiLanguage()]]);
const scopes=[['show',()=>t('project.themeShow')],['graphics',()=>t('project.themeGraphics')]];
const subtitle=[
  ['classic',['经典白字','Classic white']],['warm',['暖黄强调','Warm yellow']],
  ['contrast',['粗体高对比','Bold contrast']],['off',['关闭字幕','No captions']]
];
function field(name,label,value,options,limit){
  const input=el(options?'select':limit>180?'textarea':'input');
  if(options)for(const [id,txt] of options){
    const option=el('option',txt);option.value=id;input.append(option);
  }
  if(!options&&limit)input.maxLength=limit;
  input.id='show-'+name;input.name=name;
  if(value!==undefined)input.value=value;
  const wrap=el('label');wrap.append(el('span',label),input);
  return {input,wrap};
}
function showField(item,visible){
  item.wrap.hidden=!visible;item.input.disabled=!visible;
}
const pair=(...fields)=>{
  const node=el('div',undefined,'prod-pair');
  node.append(...fields.map(f=>f.wrap));return node;
};
const activeLooks=rows=>rows.filter(r=>!r.archived&&!r.missing);

// Deliberately not a clone: a reusable brief never prefills this episode's
// topic, script, consent, clips, voice candidates or slide content.
export function settingsFromDraft(type,draft,looks){
  const w=draft.deckWork||{},e=draft.explainerDraft||{},d=e.director||{};
  const look=activeLooks(looks).find(l=>l.anchor===draft.anchor&&(l.voiceRef||'')===(draft.voiceRef||''));
  const s=draft.scenes?.[0]||{};
  const source=type==='presentation'?w:type==='explainer'?e:{};
  return {type,language:source.language||draft.manuscriptLanguage||s.language||'zh',
    ...(type==='presentation'||type==='explainer'?{
      graphicStyle:visualTemplate(draft.graphicStyle)?.id??FOLIO_STYLE,
      themeScope:draft.themeScope==='show'?'show':'graphics'}:{}),
    caption:draft.captions===false?'off':s.captionTrack?.style||draft.showDefaults?.caption||'classic',
    delivery:(draft.showDefaults?.delivery??s.voiceDelivery)==='steady'?'steady':'natural',
    presenterId:look?.id||'',orientation:draft.outputFormat||'landscape',
    mode:type==='presentation'?draft.presentation?.mode||w.mode||'slides':draft.mode,
    presenterSide:draft.presentation?.presenterSide||w.presenterSide||'left',
    seconds:type==='presentation'?w.runtime:d.seconds,audience:type==='presentation'?w.audience:d.audience,
    director:d.enabled===true,style:type==='presentation'?studioDraftStyle(w.studio):d.style||draft.explainer?.directorStyle,
    editorial:w.studio?.editorial};
}

export function openShows({request,upload,record,draft,openProject,info,themePackaging=false}){
  const dialog=el('dialog',undefined,'production-modal'),head=el('div',undefined,'section-head'),
    heading=el('h2'),message=el('p'),body=el('div');
  dialog.id='shows-dialog';heading.id='shows-title';dialog.setAttribute('aria-labelledby',heading.id);
  message.setAttribute('role','status');
  const close=()=>{if(!pending)dialog.close();};
  const exit=button(['关闭','Close'],close,'text-button');
  head.append(heading,exit);dialog.append(head,message,body);
  let pending=false,looks=[],shows=[],damaged=0;
  dialog.oncancel=e=>{if(pending)e.preventDefault();};
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);dialog.showModal();
  const begin=title=>{
    dialog.scrollTop=0;message.className='quiet';setText(message,'');
    setText(heading,()=>tr(...title));body.replaceChildren();
  };
  async function run(fn){
    if(pending)return;
    pending=true;exit.disabled=true;body.inert=true;
    message.className='quiet';setText(message,()=>tr('正在读取或保存…','Working…'));
    try{await fn();}
    catch(e){
      message.className='error';setText(message,e.uiText||e.message);dialog.scrollTop=0;
    }finally{pending=false;body.inert=false;exit.disabled=false;}
  }
  const use=show=>{
    begin(['新建一期','New episode']);
    const form=el('form'),title=field('title',['本期项目名称','Episode title'],'',null,60);
    title.input.required=true;title.input.pattern='.*\\S.*';
    form.append(el('h3',show.name),el('p',summary(show),'quiet'),title.wrap);
    form.append(el('p',['每期都是独立草稿。先确认素材授权，再制作；不会自动配音或生成画面。',
      'Each episode is a separate draft. Confirm rights before production. No automatic speech or video.'],'quiet'));
    const actions=el('div',undefined,'row');
    const create=el('button',['创建并打开','Create & open'],'primary');create.id='show-start';create.type='submit';
    actions.append(create,button(['返回','Back'],()=>list()));form.append(actions);
    form.onsubmit=e=>{e.preventDefault();void run(async()=>{
      const result=await request('/api/shows',{action:'episode',id:show.id,rev:show.rev,title:title.input.value});
      openProject(result.id);
    });};
    body.append(form);title.input.focus();
  };
  const summary=show=>()=>[
    t('type.'+show.type),
    show.mode&&PRESENTATION_MODES[show.mode]?uiCopy(PRESENTATION_MODES[show.mode].label):
      show.type==='manuscript'||show.mode==='talk'?(show.orientation==='portrait'?'9:16':show.orientation==='wide'?'16:9':'4:3'):null,
    themePackaging&&visualTemplate(show.graphicStyle)?.[uiLanguage()],
    themePackaging&&show.themeScope&&t(show.themeScope==='show'?'project.themeShow':'project.themeGraphics'),
    show.language==='en'?tr('英语','English'):tr('普通话','Mandarin'),
    show.seconds&&show.seconds+' s',
    tr(...subtitle.find(([key])=>key===show.caption)[1]),
    show.delivery==='steady'?tr('沉稳讲解','Steady'):tr('自然原声','Natural')
  ].filter(Boolean).join(' · ');
  function list(status){
    begin(['栏目模板','Series templates']);
    body.append(el('p',['一个栏目，多期节目。保存固定设置，下次只需准备新选题或材料。不会修改旧项目。',
      'One series, many episodes. Reuse your setup and start with fresh content. Existing projects stay unchanged.'],'quiet'));
    const controls=el('div',undefined,'row');
    const create=button(['新建栏目','New series'],()=>edit({type:'explainer'}),'primary');create.id='show-create';
    controls.append(create,button(['刷新','Refresh'],()=>run(load)));body.append(controls);
    if(status)setText(message,()=>tr(...status));
    if(damaged)body.append(el('p',['部分栏目无法读取，已保留原件。','Some series could not be read. Originals were retained.'],'error'));
    if(!shows.length)body.append(el('p',['也可打开已有项目，点「存为栏目」提取设置。','Or open a project and choose “Save as series” to reuse its settings.']));
    const grid=el('div',undefined,'prod-looks');body.append(grid);
    for(const row of shows){
      const card=el('article'),look=looks.find(p=>p.id===row.presenterId),buttons=el('div',undefined,'row');
      card.append(el('strong',row.name),el('small',summary(row)));
      if(row.media)card.append(el('small',()=>mediaLabel(row.media)));
      if(look)card.append(el('small',look.name+' · '+look.look));
      else card.append(el('small',row.presenterId?['造型不可用，请先编辑','Look unavailable — edit first']:
        ['每期单独选择数字人','Choose a presenter per episode'],row.presenterId?'error':'quiet'));
      const start=button(['新建一期','New episode'],()=>use(row),'primary');
      start.dataset.showUse=row.id;start.disabled=Boolean(row.presenterId&&!look);
      const change=button(['编辑','Edit'],()=>edit(row));
      change.dataset.showEdit=row.id;
      const remove=button(['移除','Remove'],()=>{
        if(!window.confirm(tr('移出栏目列表？已建项目和数字人不受影响。本机保留一份备份。','Remove from the list? Projects and presenters are unaffected. A local backup is retained.')+'\n'+row.name))return;
        void run(async()=>{
          await request('/api/shows',{action:'remove',id:row.id,rev:row.rev});
          await load();
        });
      },'text-button project-danger');
      remove.dataset.showRemove=row.id;buttons.append(start,change,remove);card.append(buttons);grid.append(card);
    }
  }
  function edit(item){
    begin(item.id?['编辑栏目','Edit series']:record?['存为新栏目','Save as a new series']:['新建栏目','New series']);
    const form=el('form'),name=field('name',['栏目名称','Series name'],item.name||'',null,60);
    name.input.required=true;name.input.pattern='.*\\S.*';
    const type=field('type',['项目类型','Project type'],item.type,types);
    const language=field('language',['口播语言','Spoken language'],item.language||'zh',
      [['zh',['普通话','Mandarin']],['en',['英语','English']]]);
    const choices=[['',['每期单独选择','Choose per episode']],...looks.map(l=>[l.id,l.name+' · '+l.look])];
    if(item.presenterId&&!looks.some(l=>l.id===item.presenterId))choices.push([item.presenterId,['造型不可用，请重新选择','Look unavailable — choose another']]);
    const look=field('presenterId',['数字人库 · 定妆照与音色','Saved look & voice'],item.presenterId||'',choices);
    const caption=field('caption',['自动字幕','Automatic captions'],item.caption||'classic',subtitle);
    const voice=field('delivery',['默认试音与批量语气','Audition & batch delivery'],item.delivery||'natural',
      [['natural',['自然原声','Natural']],['steady',['沉稳讲解','Calm & steady']]]);
    const mode=field('mode',['演示版式','Slide layout'],item.type==='presentation'?item.mode:'slides',modes);
    const theme=field('graphicStyle',()=>t('project.themeStyle'),item.graphicStyle??FOLIO_STYLE,themes);
    const scope=field('themeScope',()=>t('project.themeScope'),item.themeScope??'show',scopes);
    const themeFields=pair(theme,scope);
    const side=field('presenterSide',['人物位置','Presenter position'],item.presenterSide||'left',[['left',['左侧','Left']],['right',['右侧','Right']]]);
    const free=field('freeMode',['自由编排形式','Free editing format'],item.type==='free'?item.mode:'talk',[['talk',['口播','Talking head']],['lecture',['图文讲解','Illustrated talk']]]);
    const frame=field('orientation',['成片画幅','Aspect ratio'],item.orientation||(item.id?'landscape':'wide'),
      [['wide',['16:9 宽屏','16:9 widescreen']],['landscape',['4:3 横屏','4:3 landscape']],['portrait',['9:16 竖屏','9:16 portrait']]]);
    const director=field('director',['分镜起点','Storyboard mode'],item.director?'on':'off',
      [['off',['手动 / 本地规则','Manual / local rules']],['on',['AI 导演（需自行接入）','AI Director (requires setup)']]]);
    const seconds=field('seconds',['目标秒数','Target seconds'],item.seconds??60);
    seconds.input.type='number';seconds.input.required=true;
    const audience=field('audience',['目标观众（可选）','Audience (optional)'],item.audience||'',null,240);
    const style=field('style',['画面风格与要求（可选）','Visual direction (optional)'],item.style||'',null,500);
    const editorial=field('editorial',['编排要求（可选）','Editorial direction (optional)'],item.editorial||'',null,300);
    const notice=el('p',['不会复制台词、选题、动作视频或授权。语气可按段另选；批量配音使用栏目默认值。',
      'No script, topic, motion clip or consent carries over. Individual auditions may override delivery; batches follow the series default.'],'quiet');
    const missing=record&&draft.anchor&&!item.presenterId;
    form.append(name.wrap,pair(type,language),look.wrap);
    if(missing)form.append(el('p',['当前人物与音色尚未匹配数字人库。若要复用，请先在数字人库保存该造型。',
      'No saved look matches this portrait and voice. Save the look in Presenters first if you want to reuse it.'],'quiet'));
    form.append(pair(caption,voice),mode.wrap,side.wrap,free.wrap,frame.wrap,themeFields,director.wrap,
      seconds.wrap,audience.wrap,style.wrap,editorial.wrap,notice);
    const sync=()=>{
      const kind=type.input.value,deck=kind==='presentation',explain=kind==='explainer',studio=deck&&mode.input.value==='studio';
      showField(mode,deck);showField(side,deck&&mode.input.value==='side-by-side');
      themeFields.hidden=!themePackaging||!(deck||explain);
      theme.input.disabled=scope.input.disabled=themeFields.hidden;
      showField(free,kind==='free');showField(frame,kind==='manuscript'||kind==='free'&&free.input.value==='talk');showField(director,explain);
      showField(seconds,explain||deck);seconds.input.min=deck?'15':'8';seconds.input.max=deck?'300':'180';
      showField(audience,explain||deck);showField(style,explain||studio);showField(editorial,studio);
      audience.input.maxLength=deck?120:240;style.input.maxLength=deck?240:500;
      for(const {input} of [audience,style])input.setCustomValidity(!input.disabled&&input.value.length>input.maxLength?
        tr('最多 '+input.maxLength+' 字符。','Maximum '+input.maxLength+' characters.'):'');
    };
    form.addEventListener('input',sync);form.addEventListener('change',sync);sync();
    const branding=brandingControls(form,item.media,upload);
    const controls=el('div',undefined,'row');
    const save=el('button',['保存栏目','Save series'],'primary');save.id='show-save';save.type='submit';
    controls.append(save,button(['取消','Cancel'],record?close:()=>list()));
    form.append(controls);body.append(form);
    form.onsubmit=e=>{
      e.preventDefault();
      const settings=Object.fromEntries(new FormData(form));
      if(settings.type==='free'){settings.mode=settings.freeMode;delete settings.freeMode;}
      if('director' in settings)settings.director=settings.director==='on';
      if('seconds' in settings)settings.seconds=Number(settings.seconds);
      void run(async()=>{
        settings.media=await branding();
        await request('/api/shows',{action:item.id?'update':'add',id:item.id,rev:item.rev,settings});
        const done=['栏目已保存。可在项目库的「栏目模板」中新建一期。','Series saved. Start an episode from Series templates in Projects.'];
        if(record){info(()=>tr(...done));dialog.close();}
        else await load(done);
      });
    };
    name.input.focus();
  }
  async function load(status){
    const [rows,library]=await Promise.all([request('/api/shows'),request('/api/presenters')]);
    shows=rows.shows;damaged=rows.damaged;looks=activeLooks(library.looks);
    if(record)edit(settingsFromDraft(record.type,draft,looks));else list(status);
  }
  begin(['栏目模板','Series templates']);void run(load);
}

const brandLabels={intro:['片头','Intro'],outro:['片尾','Outro'],logo:['静态标志','Still logo']};
const positions=[['top-right',['右上','Top right']],['top-left',['左上','Top left']],
  ['bottom-right',['右下','Bottom right']],['bottom-left',['左下','Bottom left']]];
const mediaLabel=media=>Object.entries(brandLabels).filter(([key])=>media?.[key]).map(([key,words])=>
  tr(...words)+(key==='logo'?' · '+tr(...positions.find(([id])=>id===media.corner)[1]):'')).join(' + ');
function brandingControls(form,initial,upload){
  const pane=el('details'),fields={},media={...initial};
  pane.id='show-branding';
  pane.append(el('summary',['片头、片尾与 Logo（可选）','Intro, outro & logo (optional)']),
    el('p',['保存时将新选素材复制到本机。片头和片尾各限 30 秒，MP4 / MOV / WebM；标志用 PNG / JPG / WebP。仅在成片上点「导出栏目版」才会应用，不改变项目原片。',
      'New files are copied locally on save. Intro and outro: MP4 / MOV / WebM, up to 30 s each. Logo: PNG / JPG / WebP. Only “Export series edition” applies these to a finished video. The original stays unchanged.'],'quiet'));
  const corner=field('corner',['标志位置','Logo position'],initial?.corner||'top-right',positions);
  corner.input.removeAttribute('name');
  const sync=()=>showField(corner,Boolean(media.logo||fields.logo?.files?.length));
  for(const [key,label] of Object.entries(brandLabels)){
    const box=el('div'),picker=el('input'),control=el('label');
    picker.type='file';picker.id='show-'+key;picker.accept=key==='logo'?'.png,.jpg,.jpeg,.webp':'.mp4,.mov,.webm';
    fields[key]=picker;picker.onchange=sync;control.append(el('span',label),picker);box.append(control);
    if(media[key]){
      const current=el('div',undefined,'row'),link=el('a',['查看当前素材','View saved media']);
      link.href='/assets/'+encodeURIComponent(media[key]);link.target='_blank';link.rel='noopener';
      current.append(link,button(['移除关联','Detach'],()=>{delete media[key];current.remove();sync();},'text-button'));
      box.append(current);
    }
    pane.append(box);
  }
  pane.append(corner.wrap);sync();form.append(pane);
  return async()=>{
    for(const [k,picker] of Object.entries(fields)){
      const file=picker.files[0];
      if(!file)continue;
      if(k==='logo'?!/\.(png|jpe?g|webp)$/iu.test(file.name)||file.size>32*1024*1024:! /\.(mp4|mov|webm)$/iu.test(file.name))
        throw Error(t('shows.media'));
      media[k]=await upload(file);
    }
    if(media.logo)media.corner=corner.input.value;else delete media.corner;
    return media;
  };
}

export async function openShowExport({request,job,projectId}){
  if(document.getElementById('show-export'))return;
  const dialog=el('dialog',undefined,'production-modal'),head=el('div',undefined,'section-head');
  dialog.id='show-export';
  const title=el('h2',()=>t('shows.export')),status=el('p',['正在读取栏目…','Loading series…'],'quiet');
  title.id='show-export-title';dialog.setAttribute('aria-labelledby',title.id);status.setAttribute('role','status');
  const close=button(['关闭','Close'],()=>dialog.close(),'text-button');
  head.append(title,close);dialog.append(head,status);
  let controller;
  dialog.oncancel=e=>{if(controller)e.preventDefault();};
  dialog.onclose=()=>{dialog.querySelector('video')?.pause();dialog.remove();};
  document.body.append(dialog);dialog.showModal();
  try{
    const rows=(await request('/api/shows')).shows.filter(row=>row.media);
    if(!dialog.open)return;
    if(!rows.length){
      setText(status,()=>tr('请先在「项目库 → 栏目模板」中为栏目选择片头、片尾或标志。','Add an intro, outro or logo in Projects → Series templates first.'));
      return;
    }
    const select=field('export-series',['选择栏目','Select series'],rows[0].id,rows.map(row=>[row.id,row.name+' · '+row.id.slice(-6)]));
    const selected=()=>rows.find(s=>s.id===select.input.value);
    const details=el('p',()=>mediaLabel(selected().media)),rights=el('input'),label=el('label',undefined,'check');
    rights.id='show-export-rights';rights.type='checkbox';
    label.append(rights,el('span',['我有权使用此栏目素材并同意另存。','I have rights to these assets and approve a separate export.']));
    const result=el('div'),actions=el('div',undefined,'row');
    const cancel=button(['取消导出','Cancel export'],()=>controller?.abort());
    const execute=button(['另存为 MP4','Export MP4'],submit,'primary');execute.id='show-export-run';
    const sync=()=>{
      execute.disabled=!rights.checked||Boolean(controller);close.disabled=rights.disabled=select.input.disabled=Boolean(controller);
      cancel.hidden=!controller;
    };
    rights.onchange=sync;select.input.onchange=()=>{
      setText(details,()=>mediaLabel(selected().media));rights.checked=false;result.replaceChildren();setText(status,'');sync();
    };
    actions.append(execute,cancel);setText(status,'');
    dialog.append(select.wrap,details,el('p',['以当前采用的整片为主体，标志只叠加在主体上，片头片尾等比适配。原任务和 SRT 不变；如需外挂字幕，请将其推迟下方显示的片头时长。只在本机合成，不消耗视频模型额度。',
      'Uses the selected full cut. The logo appears only over the main program. The intro and outro fit without stretching. Original job and SRT are unchanged; shift external subtitles by the reported offset. Local export, no model call.'],'quiet'),label,actions,result);
    sync();
    async function submit(){
      if(!rights.checked||controller)return;
      const row=selected(),path='/api/shows/export';
      controller=new AbortController();sync();result.replaceChildren();
      status.className='quiet';setText(status,()=>tr('正在本机合成…','Compositing locally…'));
      const end=trackRequest(path,{method:'POST'});let ok=false;
      try{
        const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json','X-Avatar-Progress-Project':projectId},
          body:JSON.stringify({projectId,jobId:job.id,showId:row.id,showRev:row.rev,approved:true,source:job.studioAdopted||job.output}),signal:controller.signal});
        const out=await res.json();if(!res.ok)throw apiError(out,res.status);
        const movie=el('video'),link=el('a',['下载栏目版','Download edition']);
        movie.src=link.href=out.output;movie.controls=true;movie.preload='metadata';link.download='series-'+job.id+'.mp4';
        result.append(movie,link);ok=true;
        setText(status,()=>tr('另存成功，外挂字幕推迟 ','Export complete. External subtitle offset: +')+out.offsetSeconds.toFixed(3)+' s · '+out.seconds.toFixed(2)+' s');
        rights.checked=false;
      }catch(e){
        status.className='error';setText(status,controller.signal.aborted?()=>tr('已请求取消，请检查本机导出目录。','Cancellation requested. Check the local export folder.'):e.uiText||(()=>t('shows.render')));
      }finally{end(ok);controller=null;sync();}
    }
  }catch(e){status.className='error';setText(status,e.uiText||e.message);}
}
