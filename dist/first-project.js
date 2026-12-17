import {uiLanguage,setText} from './ui-language.js';
import {EXPLAINER_LAYOUTS,EXPLAINER_VERSION} from './explainer-options.js';
import {FOLIO_STYLE} from './presentation-options.js';

export function starter(defaults,language){
  const draft=defaults(),en=language==='en';
  const items=en?[
    ['host','A choice at the movies','Small or large?','At the movies, a small popcorn costs twelve and a large costs twenty. Which one would you pick?'],
    ['overlay','A new option','12   /   19   /   20','Now add a medium for nineteen. Suddenly, the large feels like a bargain for just one more.'],
    ['board','What changed?','20 − 12 = 8','But compared with your original small popcorn, that is eight more. The price stayed the same. Your comparison changed.']
  ]:[
    ['host','电影院里的选择','小杯，还是大杯？','看电影时，小杯爆米花十二元，大杯二十元。你会选哪一杯？'],
    ['overlay','加一个选项','12 元 · 19 元 · 20 元','这时，柜台多了一杯十九元的中杯。是不是突然觉得，再加一元就能买大杯，很划算？'],
    ['board','换个参照','20 − 12 = 8 元','但如果你原来只想买小杯，这次其实多花了八元。价格没变，变的是比较对象。']
  ];
  const scenes=items.map(([kind,title,body,text],i)=>({...draft.scenes[0],text,language,layout:EXPLAINER_LAYOUTS[kind],explainerKind:kind,
    visual:{kind:'card',title,body,value:''},manuscriptKey:'starter-'+i,explainerSource:text,estimateSeconds:en?10:8}));
  return {...draft,title:en?'Sample · The popcorn choice':'示例 · 爆米花的价格',mode:'lecture',consent:false,graphicStyle:FOLIO_STYLE,explainer:{version:EXPLAINER_VERSION},scenes};
}
const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
function make(tag,zh,en,cls){
  const el=document.createElement(tag);
  if(zh)setText(el,()=>tr(zh,en));
  if(cls)el.className=cls;
  return el;
}
function action(id,zh,en,click,cls='secondary'){
  const b=make('button',zh,en,cls);b.id=id;b.type='button';b.onclick=click;return b;
}
export function mountStarter({defaults,request,themePackaging}){
  const head=document.querySelector('.project-home-head');
  if(!head)return;
  const trigger=action('first-tour','3 步试做','Guided sample',open,'text-button');
  head.querySelector('p').append(' · ',trigger);
  function open(){
    const box=make('dialog',null,null,'production-modal starter-modal');
    box.setAttribute('aria-labelledby','starter-title');
    const h=make('h2','爆米花的价格','The popcorn choice');h.id='starter-title';
    const top=make('div',null,null,'section-head');
    top.append(h,action('first-exit','关闭','Close',()=>box.close(),'text-button'));
    const screen=make('div'),nav=make('div',null,null,'row'),note=make('p');
    note.setAttribute('role','status');screen.setAttribute('aria-live','polite');
    box.append(top,screen,nav,note);
    let page=0,busy=false;
    const back=action('first-back','上一步','Back',()=>{page--;paint()});
    const next=action('first-next','下一步','Next',()=>{page++;paint()},'primary');
    const create=action('first-create','创建可编辑的示例','Create editable sample',async()=>{
      if(busy)return;
      busy=true;create.disabled=back.disabled=true;
      setText(note,()=>tr('正在保存…','Saving…'));
      try{
        const draft=starter(defaults,uiLanguage());
        if(themePackaging)draft.themeScope='show';
        const result=await request('/api/projects',{type:'explainer',draft});
        if(box.open)location.assign('/?project='+encodeURIComponent(result.id));
      }catch(e){note.textContent=e.message;busy=false;create.disabled=back.disabled=false;}
    },'primary');
    nav.append(back,next,create);
    const copy=[
      ['01 / 03   先有问题','01 / 03   Start with a question','用一个选题、现成稿件或汇报材料开始。这个知识讲解示例已经写好台词，不需要接入 AI。','Start from a topic, script or slide deck. This sample already has a script. No AI connection is needed.'],
      ['02 / 03   切换片段','02 / 03   Switch segments','时间轴的每一格都是独立片段。点下面的片段试试，切换人物、旁边的图解和全屏图解。','Each timeline slot is editable. Select one to compare presenter, overlay and full graphic layouts.'],
      ['03 / 03   用自己的声音','03 / 03   Add your voice','创建后先改台词，再导入有授权的定妆照和音色，或使用自己的录音。试听并采用每段音轨，最后检查素材并试做一段。','Edit the script first. Use an authorized portrait and voice, or your own recordings. Review and adopt the audio for each segment, check inputs and try one shot.']
    ];
    const data=starter(defaults,uiLanguage());
    function paint(){
      const [a,b,c,d]=copy[page];screen.replaceChildren(make('strong',a,b),make('p',c,d));
      const preview=make('div',null,null,'starter-paper');
      if(page===1){
        const buttons=make('div',null,null,'row');
        const select=i=>{
          const s=data.scenes[i];
          [...buttons.children].forEach((btn,k)=>btn.setAttribute('aria-pressed',String(k===i)));
          preview.replaceChildren(make('strong',s.visual.title,s.visual.title),make('div',s.visual.body,s.visual.body),make('p',s.text,s.text));
        };
        [['人物','Presenter'],['人物 + 图解','Overlay'],['全屏图解','Full graphic']].forEach(([zh,en],i)=>buttons.append(action('first-slot-'+i,zh,en,()=>select(i))));
        screen.append(buttons);select(1);
      }else if(!page)preview.append(make('strong','12 元  /  20 元','12  /  20'),make('p',data.scenes[0].text,data.scenes[0].text));
      else preview.append(make('strong','只创建新草稿','New draft only'),make('p','不会下载、配音、提交生成或修改旧项目。','No downloads, voice, rendering or changes to existing projects.'));
      screen.append(preview);back.hidden=page===0;next.hidden=page===2;create.hidden=page!==2;
      if(box.open)(page===2?create:next).focus();
    }
    paint();box.onclose=()=>{box.remove();trigger.focus()};document.body.append(box);box.showModal();
  }
}
