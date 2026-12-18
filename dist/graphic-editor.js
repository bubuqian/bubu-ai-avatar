// One transactional editor for a storyboard draft or an applied scene.
// Never turn an existing title/body into a chart until the user explicitly applies it.
import {setText,bindAttr,uiLanguage} from './ui-language.js';
import {GRAPHIC_KINDS,graphicRule,graphicLabel,normalizeGraphic} from './graphic-options.js';
import {FOLIO_STYLE,visualTemplate} from './presentation-options.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const label=kind=>graphicLabel(kind,uiLanguage());
const make=(tag,cls='',copy)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(copy)setText(el,copy);
  return el;
};
function button(cls,copy,onClick){
  const b=make('button',cls,copy);b.type='button';b.onclick=onClick;return b;
}
function field(host,key,copy,value,max){
  const wrap=make('label','',copy),input=make('input');input.type='text';
  input.dataset.graphic=key;input.maxLength=max;input.value=value??'';
  wrap.append(input);host.append(wrap);return input;
}
function select(host,key,copy,options,value){
  const wrap=make('label','',copy),control=make('select');control.dataset.graphic=key;
  for(const [id,title] of options){
    const option=make('option','',title);option.value=id;control.append(option);
  }
  control.value=value;wrap.append(control);host.append(wrap);return control;
}
function roleHint(kind){
  switch(kind){
    case 'flow':case 'steps':return tr('每行写一步，按出现顺序排列。','Write one step per row, in order.');
    case 'timeline':return tr('按时间排列。左侧写时间，右侧写事件。','List dates on the left and events on the right, in order.');
    case 'org':return tr('标题作为上级，每行是一个下属角色。','The title is the parent. Add one role per row.');
    case 'branch':return tr('标题是起点，每行是一个选项。说明可填写共同结果。','Start with a question. Add one option per row and a shared outcome below.');
    case 'progress':return tr('每行一个进度值，填写 0 到 100 之间的数字。','Enter a number between 0 and 100 for each measure.');
    case 'pie':return tr('各项共同组成总量。使用 % 时，数值合计须为 100。','Enter the parts of a whole. Values in % must total 100.');
    case 'line':case 'bars':return tr('数值须为非负数字，单位单独填写。','Use nonnegative numbers. Enter the unit separately.');
    case 'number':return tr('填写一个重点数据及其含义。','Give one key figure and its meaning.');
    case 'compare':return tr('每行一个对象，比较同一维度。','One subject per row, using a shared measure.');
    case 'diagram':return tr('用简短的名称和说明呈现关联。','Explain connections with short labels and details.');
    case 'highlight':return tr('每行一个重点，按讲解顺序排列。','One highlight per row, in speaking order.');
    default:return tr('只显示标题、说明和可选的要点。','Show a title, note and optional key points.');
  }
}

// A preview is a single canvas and is allocated only while this dialog is open.
// It is not a rehearsal with real narration, actual face positions or captions.
function edit({trigger,read,canSave,onSave,validate,studio}){
  const {scene,graphic,body,title,style,overlay,external,seconds,evidence}=read();
  const box=make('dialog','chart-dialog'),head=make('div','section-head');
  box.setAttribute('aria-labelledby','chart-heading');
  const h=make('h2','',()=>tr('编辑图解','Edit graphic'));h.id='chart-heading';
  const close=button('text-button',()=>tr('取消','Cancel'),()=>box.close());
  head.append(h,close);
  const workspace=make('div','chart-workspace'),fields=make('div','chart-inputs'),screen=make('div','chart-monitor');
  const top=make('div','chart-type');
  const kind=select(top,'kind',()=>tr('图解形式','Graphic type'),GRAPHIC_KINDS.map(id=>[id,()=>label(id)]),
    GRAPHIC_KINDS.includes(graphic?.kind)?graphic.kind:'card');
  const animation=select(top,'animation',()=>tr('展示方式','Display'),[
    ['reveal',()=>tr('依次呈现','Reveal in order')],['still',()=>tr('静态','Still')]
  ],graphic?.animation||'reveal');
  fields.append(top);
  const name=field(fields,'title',()=>tr('标题','Title'),title||graphic?.title,38);
  const hint=make('small','chart-hint'),list=make('div','chart-list');
  const itemTools=make('div','row chart-row-tools');
  const unit=field(itemTools,'unit',()=>tr('单位（可选）','Unit (optional)'),graphic?.unit,12);
  const items=(graphic?.items||[]).map(({label,value})=>({label,value}));
  const add=button('chart-add',()=>tr('＋ 添加一项','＋ Add item'),()=>{
    items.push({label:'',value:''});rows();list.lastElementChild.querySelector('input').focus();refresh();
  });
  itemTools.append(add);
  fields.append(hint,list,itemTools);
  // Existing prose may be longer than the native caption. Do not silently
  // shorten it or promote it to a claim, value, or machine-generated source.
  const summary=field(fields,'summary',()=>tr('说明（可选）','Note (optional)'),graphic?.summary??(body?.length<=84?body:''),84);
  const theme=visualTemplate(style)||visualTemplate(FOLIO_STYLE);
  const heading=make('div','chart-preview-label',()=>[tr('图解预览','Graphic preview'),theme?.[uiLanguage()]].filter(Boolean).join(' · '));
  const canvas=make('canvas');canvas.width=1280;canvas.height=720;
  const fallback=make('div','chart-summary');
  const position=make('input');position.type='range';position.min=0;position.max=100;position.value=96;
  bindAttr(position,'aria-label',()=>tr('拖动预览图解进度','Scrub graphic preview'));
  const description=make('small','',()=>overlay?
    tr('仅预览图解内容。人物叠层会根据可用空间重新排版。','Graphic only. The overlay will adapt to the space beside the presenter.'):
    tr('图解示意，不含字幕。实际节奏以采用的音轨为准。','Preview without captions. Final timing follows the approved audio.'));
  screen.append(heading,canvas,fallback,position,description);
  if(external)screen.append(make('small','chart-caution',()=>tr('本段的外部素材优先。这里只编辑备用图解，不会替换素材。','Attached media plays first. This edits the fallback only.')));
  if(studio){
    screen.append(make('small','',()=>tr('图中数字和单位须与引用的原文一致。','Keep figures and units consistent with the cited slides.')));
    for(const quote of evidence||[])screen.append(make('blockquote','',String(quote.quote||'')));
  }
  const error=make('p','error');error.setAttribute('role','status');
  const footer=make('div','row chart-footer');
  const clear=button('text-button chart-clear',()=>tr('恢复普通文字','Revert to plain text'),()=>commit(null));
  clear.hidden=studio||!graphic;
  const save=button('primary chart-apply',()=>tr('应用图解','Apply graphic'),()=>commit(current));
  footer.append(clear,save);workspace.append(fields,screen);box.append(head,workspace,error,footer);
  let current=null,pending=false,paint=null,frame=0,priorUnit=unit.value;
  function rows(){
    const {min,max,numeric}=graphicRule(kind.value);
    while(items.length<min)items.push({label:'',value:''});
    add.disabled=items.length>=max;
    unit.readOnly=kind.value==='progress';
    unit.value=unit.readOnly?'%':priorUnit;
    setText(hint,()=>roleHint(kind.value));
    list.replaceChildren();
    items.forEach((item,i)=>{
      const row=make('div','chart-item');
      const key=field(row,'label',()=>tr('名称','Label')+' '+(i+1),item.label,22);
      const val=field(row,'value',()=>tr(numeric||kind.value==='number'?'数值':'补充（可选）',
        numeric||kind.value==='number'?'Value':'Detail (optional)'),item.value,22);
      if(numeric)val.inputMode='decimal';
      key.oninput=()=>{item.label=key.value;};
      val.oninput=()=>{item.value=val.value;};
      const del=button('text-button chart-delete',()=> '−',()=>{
        items.splice(i,1);rows();refresh();
        (list.children[Math.min(i,items.length-1)]?.querySelector('input')||add).focus();
      });
      del.disabled=items.length<=min;
      bindAttr(del,'aria-label',()=>tr('移除第 '+(i+1)+' 项','Remove item '+(i+1)));
      row.append(del);list.append(row);
    });
  }
  function draw(){
    frame=0;
    if(!box.open)return;
    canvas.hidden=position.hidden=true;
    fallback.hidden=false;fallback.replaceChildren();
    if(!current){
      fallback.append(make('span','',()=>tr('填写完整后显示预览','Complete the form to see a preview.')));
      return;
    }
    if(paint&&theme&&current.kind!=='card'){
      const duration=Number.isFinite(seconds)&&seconds>0?seconds:8;
      const ctx=canvas.getContext('2d');ctx.reset();
      paint(ctx,current,theme,duration,duration*Number(position.value)/100,undefined,scene);
      canvas.hidden=false;fallback.hidden=true;position.hidden=current.animation==='still';return;
    }
    fallback.append(make('strong','',current.title));
    for(const item of current.items)fallback.append(make('span','',[item.label,item.value].filter(Boolean).join(' · ')));
    fallback.append(make('small','',current.summary));
  }
  function paintSoon(){if(!frame)frame=requestAnimationFrame(draw);}
  function refresh(){
    if(pending)return;
    try{
      current=normalizeGraphic({kind:kind.value,title:name.value,summary:summary.value,unit:unit.value,
        animation:animation.value,items},uiLanguage());
      error.textContent='';
    }catch(e){current=null;error.textContent=e.message;}
    save.disabled=!current;
    paintSoon();
  }
  async function commit(candidate){
    if(pending)return;
    const valid=()=>box.open&&trigger.isConnected&&canSave();
    const stale=()=>Error(tr('片段已变化或正忙。请取消后重新打开。','The segment changed or is busy. Cancel and reopen.'));
    try{
      if(!valid())throw stale();
      if(validate){
        pending=true;fields.inert=true;save.disabled=true;
        error.textContent=tr('核对来源中…','Verifying sources…');
        candidate=await validate(candidate);
        if(!box.open)return;
        if(!valid())throw stale();
      }
      onSave(candidate);box.close();
    }catch(e){error.textContent=e.message;}
    finally{pending=false;fields.inert=false;save.disabled=!current;}
  }
  kind.oninput=rows;unit.oninput=()=>{priorUnit=unit.value;};
  fields.oninput=refresh;position.oninput=paintSoon;
  box.onclose=()=>{cancelAnimationFrame(frame);box.remove();if(trigger.isConnected)trigger.focus();};
  document.body.append(box);rows();box.showModal();refresh();
  if(theme)void import('./chart-art.js').then(mod=>{if(box.open){paint=mod.paintChart;paintSoon();}})
    .catch(()=>{if(box.open)setText(description,()=>tr('预览组件不可用，当前只显示文本。','Preview unavailable. Showing text only.'));});
}

export function graphicEditor(parent,{read,onSave,canSave,validate,studio=false}){
  const wrap=make('div','chart-tools'),status=make('div'),caption=make('strong'),note=make('small');
  status.append(caption,note);
  const trigger=button('chart-open',()=>tr('选择图解','Choose graphic'),()=>{
    if(!canSave()){
      setText(note,()=>tr('片段正忙，请等当前操作完成后再试。','This segment is busy. Try again when the current operation finishes.'));
      return;
    }
    refresh();
    edit({trigger,read,canSave,validate,studio,onSave:value=>{onSave(value);refresh();}});
  });
  function refresh(){
    const {graphic,external}=read();
    setText(caption,()=>tr('内置图解','Built-in graphic')+' · '+(graphic?label(graphic.kind):tr('普通文字','Plain text')));
    setText(note,()=>external?
      tr('正在使用外部素材，移除后恢复此图解。','External media is active. Remove it to show this graphic.'):
      graphic?tr('点击编辑可预览，台词和配音不变。','Edit and preview without changing the script or audio.'):
      tr('用图表、步骤或关系图讲清内容，也可使用外部素材。','Explain with data, steps or relationships, or use your own media.'));
    setText(trigger,()=>graphic?tr('编辑图解','Edit graphic'):tr('选择图解','Choose graphic'));
  }
  wrap.append(status,trigger);parent.append(wrap);refresh();
  return {root:wrap,refresh};
}

// Keep the corresponding planning row in sync without overwriting edits to
// another storyboard. An imported animation remains the primary visual.
export function updateSceneGraphic(data,index,graphic){
  const scene=data.scenes[index],old=scene.graphic;
  const assign=row=>{if(graphic)row.graphic=structuredClone(graphic);else delete row.graphic;};
  if(data.presentation){
    const plan=data.deckWork?.preview?.scenes?.[index];
    if(plan&&data.deckWork.preview.deckId===data.presentation.deckId&&plan.text===scene.text&&
        JSON.stringify(plan.evidence)===JSON.stringify(scene.evidence)&&JSON.stringify(plan.pages)===JSON.stringify(scene.pages)&&
        JSON.stringify(plan.graphic)===JSON.stringify(old))assign(plan);
  }else{
    const row=data.explainerDraft?.storyboard?.scenes?.[index];
    if(row&&row.kind===scene.explainerKind&&row.text===scene.text&&row.language===scene.language&&
        row.title===scene.visual.title&&JSON.stringify(row.graphic)===JSON.stringify(old)){
      assign(row);if(graphic)row.title=graphic.title;
    }
    if(graphic)scene.visual.title=graphic.title;
  }
  assign(scene);
}
