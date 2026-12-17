import {uiLanguage,uiLocale,setText} from './ui-language.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const words={
  edit:['重要编辑前','Before major edit'],restore:['恢复前','Before restore'],manual:['手动保存','Manual'],
  title:['标题','Title'],presenter:['人物与素材','Presenter & media'],format:['画幅与输出','Format & output'],
  plan:['稿件与编排','Script & plan'],speech:['台词','Dialogue'],sound:['音轨','Audio'],action:['表演','Performance'],
  visuals:['画面','Visuals'],captions:['字幕','Captions'],added:['新增','Added'],removed:['移除','Removed'],other:['其他设置','Other settings'],
  stale:['项目已变化。请先核对已保存的草稿，再刷新页面。','Project changed. Check your saved edits before reloading.'],
  busy:['此项目有任务或修改待处理。请等待结束或先处理队列。','This project has work in progress. Check the queue or wait until it finishes.'],
  locked:['演示模式已锁定，请另建分支。','Presentation mode locked. Create a branch instead.'],
  deck:['原课件不存在或归属不符，无法应用此版本。','The original deck is missing or belongs to another project.'],
  unavailable:['无法读取或写入版本。请检查本机服务、文件和磁盘空间。','Cannot read or save this version. Check the local service, files and free space.'],
  invalid:['版本已损坏或请求无效，未应用。','Corrupt version or invalid request. Nothing applied.'],
  large:['版本过大，请先导出当前草稿。','Version too large. Export your current draft first.']
};
const label=key=>tr(...(Object.hasOwn(words,key)?words[key]:words.unavailable));
const el=(tag,text,cls)=>{
  const n=document.createElement(tag);
  if(text)setText(n,text);
  if(cls)n.className=cls;
  return n;
};
const button=(text,run,cls='secondary')=>{
  const b=el('button',text,cls);b.type='button';b.onclick=run;return b;
};
const row=(...children)=>{const r=el('div','','row');r.append(...children);return r;};
const time=v=>new Date(v).toLocaleString(uiLocale(),{dateStyle:'short',timeStyle:'medium'});
const summary=item=>'r'+item.rev+' · '+(item.label||item.title)+' · '+time(item.at);

export function mountProjectHistory({projectsUI,req,locked}){
  const record=()=>projectsUI.record;
  const saved=document.getElementById('project-save-state');
  if(!saved||!record())return;
  const entry=button('',open,'text-button');
  entry.id='draft-history';entry.setAttribute('aria-haspopup','dialog');
  function updateEntry(){
    setText(entry,()=>tr('版本','Versions')+' · r'+record().rev);
    entry.title=tr('最近保存：','Last saved: ')+time(record().updated);
  }
  saved.after(entry);updateEntry();
  new MutationObserver(updateEntry).observe(saved,{childList:true,subtree:true,characterData:true});
  const dialog=el('dialog','','production-modal'),heading=el('h2',()=>tr('草稿版本','Draft versions'));
  heading.id='draft-history-heading';dialog.id='draft-history-dialog';dialog.setAttribute('aria-labelledby',heading.id);
  const close=button(()=>tr('关闭','Close'),()=>dialog.close(),'text-button');
  const head=el('div','','section-head');head.append(heading,close);
  const note=el('p',()=>tr(
    '重要编辑和恢复前自动留一份，也可以手动保存。只保存草稿和本机素材引用，不包含模型或素材副本。跨机迁移请使用「打包完整项目」。',
    'Major edits and restores create checkpoints. You can also save one manually. Drafts reference local media; they are not backups. Use Pack project to move files.'));
  const field=el('label',()=>tr('版本名称（可选）','Version name (optional)'));
  const name=el('input');name.maxLength=60;name.autocomplete='off';name.id='draft-history-name';field.append(name);
  const create=button(()=>tr('保存当前版本','Save current version'),()=>act(save),'primary');
  create.id='draft-history-save';
  const status=el('p','','quiet'),list=el('div'),info=el('p','','quiet'),area=el('div');
  status.setAttribute('role','status');
  area.append(field,row(create,button(()=>tr('刷新','Refresh'),()=>act(()=>load(0,null)),'text-button')),list);
  dialog.append(head,info,note,status,area);document.body.append(dialog);
  let busy=false,offset=0,compare=null,page;
  const endpoint='/api/projects/'+record().id+'/history';
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  document.addEventListener('avatar-ui-language',()=>{updateEntry();if(dialog.open&&page)draw();});
  function message(text,error=false){
    status.className=error?'error':'quiet';setText(status,text);
  }
  async function act(fn){
    if(busy)return;
    area.inert=true;close.disabled=busy=true;message(()=>tr('正在核对草稿…','Checking draft…'));
    try{
      await projectsUI.flush();updateEntry();
      message('');await fn();
    }catch(e){
      const code=e.diagnostic||e.message;
      message(()=>label(Object.hasOwn(words,code)?code:e.status===409?'stale':'unavailable'),true);
    }finally{area.inert=false;close.disabled=busy=false;}
  }
  function open(){
    if(dialog.open)return;
    page=null;info.textContent='';list.replaceChildren();name.value='';
    dialog.showModal();void act(()=>load(0,null));
  }
  async function load(start,base){
    const result=await req(endpoint,{action:'list',rev:record().rev,offset:start,compare:base?.id});
    page=result;offset=start;compare=base;draw();
  }
  async function save(){
    if(locked())throw Error('busy');
    await req(endpoint,{action:'save',rev:record().rev,label:name.value});
    name.value='';await load(0,null);message(()=>tr('当前版本已保存。','Current version saved.'));
  }
  async function apply(item,branch){
    if(locked())throw Error('busy');
    if(page.rev!==record().rev)throw Error('stale');
    const prompt=branch?tr(
      '另建独立项目，沿用本机素材，不复制生成任务。新项目需要重新确认授权。原项目不变。',
      'Create a project using the same local assets, without job history. Confirm permissions again. The current project stays unchanged.'):
      tr('恢复此草稿？系统会先保存当前版本。已生成文件不变，不会重跑任务。请重新确认素材授权。',
         'Restore this draft? A checkpoint of the current draft will be saved first. Existing files stay intact, no jobs restart. Confirm permissions again.');
    if(!window.confirm(summary(item)+'\n\n'+prompt))return;
    const title=branch?item.title.slice(0,40).replace(/[\uD800-\uDBFF]$/u,'')+tr(' · 分支 r',' · Branch r')+item.rev:undefined;
    const result=await req(endpoint,{action:branch?'branch':'restore',snapshot:item.id,confirmed:true,rev:page.rev,title});
    location.assign('/?project='+result.id);
  }
  function draw(){
    setText(info,()=>tr('本机自动保存','Saved locally')+' · r'+page.rev+' · '+time(page.updated));
    const base=compare?summary(compare):tr('当前草稿','Current draft');
    list.replaceChildren(row(el('h3',tr('与以下版本比较：','Comparing to: ')+base)));
    if(compare)list.append(button(tr('改与当前草稿比较','Compare with current draft'),()=>act(()=>load(offset,null)),'text-button'));
    if(!page.total)list.append(el('p',tr('尚无版本。保存一份草稿后，可在此比较、恢复或另建分支。',
      'No versions yet. Save a draft to compare, restore or branch from it.'),'quiet'));
    for(const item of page.items){
      if(item.unavailable){list.append(el('p',tr('某个版本无法读取，其他版本仍可使用。','One version is unreadable. Other versions remain available.'),'error'));continue;}
      const card=el('article','','job');
      const {changed,scenes}=item.diff;
      card.append(el('strong',summary(item)),el('p',label(item.kind)+' · '+item.count+tr(' 段',' scenes')+
        (changed.length?' · '+changed.map(label).join(' / '):''),'quiet'));
      if(scenes.length){
        const diff=el('details');
        diff.append(el('summary',tr('有变化的片段：','Changed scene positions: ')+scenes.length));
        for(const scene of scenes)diff.append(el('p',tr('第 '+scene.n+' 段','Scene '+scene.n)+' · '+scene.fields.map(label).join(' / ')));
        card.append(diff);
      }else if(!changed.length)card.append(el('p',tr('编辑内容相同','Matching drafts'),'quiet'));
      const use=button(tr('设为比较基准','Compare to this'),()=>act(()=>load(offset,item)),'text-button');
      use.disabled=item.id===compare?.id;
      const restore=button(tr('恢复','Restore'),()=>act(()=>apply(item,false)));
      restore.disabled=item.locked;restore.dataset.history='restore';
      const branch=button(tr('另建分支','Branch'),()=>act(()=>apply(item,true)));
      branch.dataset.history='branch';
      card.append(row(restore,branch,use));
      if(item.locked)card.append(el('p',label('locked'),'quiet'));
      list.append(card);
    }
    if(page.total>page.pageSize){
      const prev=button(tr('上一页','Previous'),()=>act(()=>load(offset-page.pageSize,compare)));
      const next=button(tr('下一页','Next'),()=>act(()=>load(offset+page.pageSize,compare)));
      prev.disabled=!offset;next.disabled=offset+page.pageSize>=page.total;
      list.append(row(prev,el('span',Math.floor(offset/page.pageSize)+1+' / '+Math.ceil(page.total/page.pageSize)),next));
    }
  }
}
