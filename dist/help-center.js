import {bindAttr,setText,t,uiCopy,uiLanguage} from './ui-language.js';
import {topics,agentMethods,agentPreflight,agentPrompt} from './help-topics.js';
import {guideOptions,recommend,RELEASE_VERSION} from './guide.js';
import {PRESENTATION_MODES} from './presentation-options.js';

const $=id=>document.getElementById(id);
const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const node=(tag,copy,cls)=>{
  const el=document.createElement(tag);
  if(cls)el.className=cls;
  if(copy)setText(el,Array.isArray(copy)?()=>tr(...copy):copy);
  return el;
};
function button(copy,fn,cls){
  const el=node('button',copy,cls);
  el.type='button';el.onclick=fn;
  return el;
}
function mini(mode){
  const demo=node('span',null,'help-mini');demo.dataset.demo=mode;
  demo.setAttribute('aria-hidden','true');
  for(const cls of ['frame','slide','host','label'])demo.append(node('i',null,'mini-'+cls));
  return demo;
}

const names={
  none:['只有选题','Just a topic'],script:['已写好的讲稿','A finished script'],notes:['笔记或研究报告','Notes or a report'],
  deck:['汇报 PPT 或其他演示文稿','A slide deck or presentation'],clips:['现成视频或动画','Existing videos or animations'],
  wide:['16:9 宽屏','16:9 widescreen'],portrait:['9:16 竖屏','9:16 portrait'],landscape:['4:3 横屏','4:3 landscape'],talk:['纯人物口播','Presenter only'],
  explain:['边讲边配图','Explanations with visuals'],preserve:['突出幻灯片原页','Keep slides prominent'],
  host:['突出人物','Feature the presenter'],split:['人物与幻灯片各半','Show both equally'],
  dynamic:['原页与人物交替','Vary the layout'],redesign:['把材料重组为动效','Rebuild as motion graphics'],
  manual:['逐段自己决定','Direct each shot']
};
function chooser({projectsUI,close}){
  const panel=node('div',null,'help-chooser');
  panel.append(node('h3',['什么模式适合我？','Which mode fits?']));
  function field(key,title){
    const label=node('label',title),input=node('select');input.id='help-'+key;
    for(const id of guideOptions[key]){
      const option=node('option',names[id]);option.value=id;input.append(option);
    }
    label.append(input);panel.append(label);return input;
  }
  const material=field('material',['手头的材料','What you have']);
  const goal=field('goal',['想做的效果','What you need']);
  const orientation=field('orientation',['画面方向','Orientation']);
  const answer=node('div',null,'help-answer');answer.setAttribute('aria-live','polite');
  orientation.value='wide';material.value='script';panel.append(answer);
  function evaluate(){
    const talk=goal.value==='talk'||goal.value==='manual'&&material.value!=='clips';
    const native=orientation.querySelector('[value="landscape"]');
    native.hidden=native.disabled=!talk;
    if(!talk&&orientation.value==='landscape')orientation.value='wide';
    const input={material:material.value,goal:goal.value,orientation:orientation.value,language:uiLanguage()};
    const result=recommend(input),mode=PRESENTATION_MODES[result.mode];
    const title=()=>t('type.'+result.type)+(mode?' · '+uiCopy(mode.label):result.type==='manuscript'?' · '+tr(...names[input.orientation]):'');
    answer.replaceChildren(node('strong',title),node('p',result.reason+(result.createDefaults?' '+result.frame:'')));
    if(mode)answer.append(mini(result.mode));
    if(result.next==='confirm-format'){
      answer.append(node('p',result.notes.join(' '),'help-alert'));
      return;
    }
    if(result.missing.includes('script'))answer.append(node('p',result.type==='explainer'?
      ['有原稿可直接粘贴。只有选题？接入 AI 后用「AI 导演」拟稿，或请你的 Agent 代拟。','Paste a script, or start with a topic. Connect AI to draft with AI Director, or ask your own agent to write it.']:
      ['先备好讲稿，或请 Agent 代拟。','Prepare a script first or ask your agent to draft one.']));
    if(projectsUI&&!projectsUI.record)answer.append(button(['填入新建表单','Prefill new project'],()=>{
      close();projectsUI.suggestProject(result,()=>tr('已预选：','Selected: ')+title());
    },'primary help-apply'));
    else answer.append(node('p',['在项目库新建时可应用此建议，不会更改当前项目。','Apply this suggestion from Projects. Your current project is unaffected.']));
  }
  material.onchange=()=>{
    const choices=material.value==='deck'?['preserve','host','split','dynamic','redesign','manual']:
      material.value==='clips'?['manual']:['talk','explain','manual'];
    for(const option of goal.options)option.disabled=option.hidden=!choices.includes(option.value);
    goal.value=({deck:'dynamic',script:'talk',clips:'manual'})[material.value]||'explain';
    evaluate();
  };
  goal.onchange=orientation.onchange=evaluate;material.onchange();
  return panel;
}

function localProduction(){
  const note=node('div',null,'help-local');
  note.append(node('p',()=>t('app.introHint')),node('small',()=>t('app.planningCost')));
  return note;
}
function author(container,request){
  const card=node('div',null,'help-credit');
  card.append(node('span',()=>tr('幕后制作人','CREATOR')+'  /  v'+RELEASE_VERSION),node('h2',['大家好，我是布布。',"Hi, I’m Bubu."]),
    node('p',['我一直想做知识分享，又不想每期都架好相机、对着镜头重录。能不能让数字分身替我出镜？','I wanted to share ideas on video without setting up a camera and recording multiple takes for every episode. Could my digital double step in?']),
    node('p',['于是我做了「布布 AI 数字人」，帮你把一个想法做成知识分享 Vlog，也能把汇报 PPT 变成讲解视频。','That’s why I built Bubu AI Avatar. Turn an idea into an explainer or a slide deck into a narrated project update.']),
    node('p',['比如讲一组数据，你可以自己选图解模板，或让 AI 按旁白设计动画。即使把分镜交给自己的 Agent，你也能回到同一个项目，逐段调整画面和字幕。','To explain a set of numbers, pick a graphic template or ask AI to animate it in time with your voice. Even if your own agent plans the shots, you can edit the visuals and captions in the same project, scene by scene.']),
    localProduction());
  const link=node('a','github.com/bubuqian ↗');
  link.href='https://github.com/bubuqian';link.target='_blank';link.rel='noopener noreferrer';card.append(link);
  const film=node('div',null,'help-film');
  container.append(card,film,node('h3',['项目与致谢','Project & credits']),
    node('p',['独立个人项目。请在项目目录中查看随附的许可及第三方声明。使用模型时也需遵循各自的条款。','An independent project. See the included license and third-party notices in the project folder. Models have their own terms.']),
    node('p','ComfyUI · FastH3 · H3 Image · VoxCPM2 · BiRefNet · FFmpeg · HyperFrames · GSAP'),
    node('small',()=>tr('生产配置：','Production profile: ')+$('version').textContent));
  // An absent optional film is normal in the distributable edition. Do not
  // download the file or create a player on startup, or while showing credits.
  void request('/api/author-film').then(info=>{
    if(!info.available||!film.isConnected)return;
    const title=tr('布布 AI 数字人 · 作者演示','Bubu AI Avatar · Creator walkthrough');
    const play=button(['▶  观看布布的数字人演示','▶  Watch Bubu’s avatar tutorial'],()=>{
      const video=node('video');video.controls=true;video.playsInline=true;video.setAttribute('aria-label',title);
      video.src='/author-film.mp4';
      if(info.english){
        const track=node('track');
        Object.assign(track,{kind:'subtitles',src:'/author-film.en.vtt',srclang:'en',label:'English',default:uiLanguage()==='en'});
        video.append(track);
      }
      video.onerror=()=>film.replaceChildren(node('p',['演示视频无法播放，请检查本地文件。','Check the local tutorial file. Playback failed.']));
      film.replaceChildren(video);video.focus();void video.play().catch(()=>{});
    },'primary');
    film.append(play,node('small',info.english?['中文原声 · 可选英文字幕','Mandarin audio · Optional English subtitles']:['中文讲解','Mandarin audio']));
  }).catch(()=>{/* Older backends have no tutorial route. */});
}

function agentCopy(text,prompt=false){
  const label=prompt?['复制提示词','Copy prompt']:['复制','Copy'];
  const copy=button(label,async()=>{
    try{
      await navigator.clipboard.writeText(text.textContent);
      setText(copy,()=>tr('已复制','Copied'));
    }catch{
      if(!text.isConnected)return;
      window.getSelection()?.selectAllChildren(text);
      setText(copy,()=>tr('请手动复制','Copy manually'));
    }
  },prompt?'primary':'secondary');
  copy.setAttribute('aria-live','polite');
  return copy;
}
function agentCommand(command){
  const line=node('div',null,'help-command'),code=node('code',command);
  line.append(code,agentCopy(code));
  return line;
}
function promptCard(title,copy,cls=''){
  const card=node('div',null,'help-agent-prompt '+cls),head=node('div'),text=node('p',copy);
  head.append(node('strong',title),agentCopy(text,true));
  card.append(head,text);
  return card;
}
function agentSteps(container){
  const panel=node('div',null,'help-agent'),content=node('div'),manual=node('details',null,'help-agent-manual'),methods=node('div');
  // Default to connecting the installation the user is already looking at.
  let stage='connect',target='portable';
  function picker(key,label,options,initial,choose){
    const row=node('div',null,'help-agent-'+key);
    row.setAttribute('role','group');bindAttr(row,'aria-label',()=>tr(...label));
    for(const [id,name] of Object.entries(options)){
      const pick=button(name,()=>{
        if(pick.getAttribute('aria-pressed')==='true')return;
        for(const other of row.children)other.setAttribute('aria-pressed',String(other===pick));
        choose(id);
      });
      pick.dataset[key]=id;pick.setAttribute('aria-pressed',String(initial===id));row.append(pick);
    }
    return row;
  }
  function render(){
    const first=stage==='install';
    content.replaceChildren(
      promptCard(['发给当前 Agent','Send to your current agent'],()=>agentPrompt(first,'portable',uiLanguage()),'help-agent-current'),
      node('p',agentMethods.portable.hint,'help-agent-hint'),
      promptCard(['接入后，在当前对话里发送','After setup, say this here'],[
        '用 Bubu AI Avatar 帮我做一条数字人视频。',
        'Use Bubu AI Avatar to help me make a presenter video.'
      ],'help-agent-example'),
      node('p',['新片没给照片时，助手先请你发照片或指定已有数字人，再确认主题、时长和画幅。第一次用自己的形象和声音？准备一张清晰的正面半身照，以及一段 4–15 秒的自拍视频或录音，只需你一人说话。','For a new video, your agent first asks for a photo or a saved presenter if missing, then checks the topic, duration and aspect ratio. For a new presenter, prepare a clear front-facing upper-body photo and a 4–15 second selfie video or audio clip of just you speaking.'],'help-agent-hint'),
      node('small',['想自己操作？在「项目库」点「新建项目」。下次双击安装目录里的 Start-Bubu-AI-Avatar.bat 即可打开。','Prefer manual editing? Choose Projects → New project. Double-click Start-Bubu-AI-Avatar.bat in the app folder to reopen it.'],'help-agent-hint'));
    renderMethod();
  }
  function renderMethod(){
    const first=stage==='install',method=agentMethods[target];
    const hint=method.hint||['个人 Skill 需确认后写入。安装后直接在当前对话使用；移动程序目录后需重新接入。','A personal Skill needs your approval. Stay in this chat after setup. Reconnect if you move the app.'];
    methods.replaceChildren();
    if(target==='portable'){
      methods.append(node('p',['请在助手里安装整个 skills/avatar-studio 目录，保留 scripts/locate.mjs。不能从 GitHub 直装时，可在支持上传的客户端（如 WorkBuddy）导入完整 Skill 包。只有一个 SKILL.md 不够。','Install the entire skills/avatar-studio folder, including scripts/locate.mjs. If direct GitHub installation is unavailable, import the full Skill package in a client that supports uploads, such as WorkBuddy. SKILL.md alone is not enough.'],'help-agent-hint'));
    }else{
      methods.append(node('p',hint,'help-agent-hint'),
        promptCard(()=>tr(...method.name)+tr(' 专用提示词',' prompt'),()=>agentPrompt(first,target,uiLanguage())));
    }
    if(first)methods.append(node('p',['首次配置可双击 Setup-Bubu-AI-Avatar.bat，逐项确认。已在向导接入的助手不必再接入。仅用网页？配置后双击 Start-Bubu-AI-Avatar.bat 即可。','For initial setup, run Setup-Bubu-AI-Avatar.bat and review each step. Skip connecting again if already done in the wizard. For web use only, launch Start-Bubu-AI-Avatar.bat after setup.']));
    const action=target==='portable'?['选 7 记住当前应用目录，方便已安装的通用 Skill 查找应用。此项不会安装 Skill','choose 7 to remember the app folder for the portable Skill. This does not install the Skill']:
      target==='mcp'?['选择高级 MCP 自检与配置示例','choose the advanced MCP check and configuration example']:
      target==='cli'?['查看其他 Agent 的 CLI 命令','view the CLI commands for other agents']:
      ['选 '+method.choice+'（'+method.name[0]+' Skill）','choose '+method.choice+' ('+method.name[1]+' Skill)'];
    methods.append(node('p',()=>tr('手动接入：双击 Connect-Agent.bat，','To connect manually, double-click Connect-Agent.bat and ')+tr(...action)+tr('。','.')));
    const terminal=node('details');
    terminal.append(node('summary',['改用终端接入与验证','Alternative: connect and verify in a terminal']),
      node('p',['在原程序目录用独立 Node.js 22.19+ 只读预检。若目录不符或检查失败，先停下核对。','Run this read-only check in the original app folder with standalone Node.js 22.19+. Stop if the folder is wrong or the check fails.']),
      agentCommand(()=>agentPreflight(target,uiLanguage())),
      node('small',['找不到 node？把 node install.mjs 换成 .\\studio.cmd，保留后面的参数。','If node is not on PATH, replace node install.mjs with .\\studio.cmd and keep the remaining arguments.'],'help-agent-hint'));
    if(first)terminal.append(node('p',['如需补装组件，先在向导中逐项确认，再复检。已接入就跳过接入命令。','If components are missing, review each in the setup wizard and recheck. Skip the connection command if already connected.']),agentCommand('.\\studio.cmd setup'));
    if(first||method.choice||target==='portable'){
      const effect=method.choice?['还会写入所选客户端的个人 Skill。','It also installs a personal Skill for the selected client.']:
        target==='portable'?['只在 %LOCALAPPDATA%\\Bubu-AI-Avatar\\app.json 记住应用目录，不代装 Skill。','It remembers the app folder in %LOCALAPPDATA%\\Bubu-AI-Avatar\\app.json and does not install the Skill.']:
        target==='mcp'?['仅返回客户端配置，需手动合并。','Merge the returned clientConfig manually.']:['不改客户端。','No client changes.'];
      terminal.append(node('p',()=>tr('确认同意后才运行：可保存首次配置并启动或复用本机服务，不安装依赖。','Only after approval: this may save initial settings and starts or reuses the local service. It does not install dependencies. ')+tr(...effect)),
        agentCommand(()=>`node install.mjs ${target} --yes --language ${uiLanguage()}`));
    }
    if(target==='mcp'){
      terminal.append(node('p',['先测试工具握手。仅在本机查看配置，勿公开其中的个人路径。','Test the tool handshake. View the configuration locally and keep personal paths private.']),
        agentCommand('node connect-agent.mjs --check'),agentCommand('node connect-agent.mjs --config'));
    }
    terminal.append(node('p',['查看命令和服务状态。只有服务未运行时才执行 start，随后再用 doctor 检查。','View commands and status. Use start only if the service is stopped, then run doctor again.']),
      agentCommand(()=>`node agent.mjs help --language ${uiLanguage()}`),agentCommand(()=>`node agent.mjs doctor --language ${uiLanguage()}`),agentCommand(()=>`node agent.mjs start --language ${uiLanguage()}`),
      agentCommand(()=>`node agent.mjs capabilities --language ${uiLanguage()}`));
    methods.append(terminal);
  }
  manual.append(node('summary',['手动接入与高级选项','Manual setup & advanced options']),
    picker('target',['接入方式','Method'],Object.fromEntries(Object.entries(agentMethods).map(([id,m])=>[id,m.name])),target,id=>{target=id;renderMethod();}),methods);
  panel.append(node('p',topics.agent[1]),
    picker('stage',['接入目的','Goal'],{connect:['已有安装，只连接','Connect existing'],install:['首次安装','First-time setup']},stage,id=>{stage=id;render();}),
    content,manual,node('small',topics.agent[2],'help-agent-scope'));
  container.append(panel);
  render();
}

function helpDialog(context){
  const dialog=node('dialog',null,'help-drawer');dialog.id='help-drawer';
  dialog.setAttribute('aria-labelledby','help-title');
  const head=node('div',null,'help-top');
  const title=node('h2');title.id='help-title';title.tabIndex=-1;
  const page=node('div',null,'help-body');
  const select=node('select');select.id='help-jump';
  bindAttr(select,'aria-label',()=>tr('选择帮助主题','Choose help topic'));
  const choices={...topics,author:[['幕后制作人','About the creator']]};
  for(const [id,[text]] of Object.entries(choices)){
    const opt=node('option',text);opt.value=id;select.append(opt);
  }
  const close=()=>dialog.close();
  head.append(node('span',['帮助中心','Help center']),button(()=>t('common.close'),close));
  dialog.append(head,select,page);document.body.append(dialog);
  function release(){
    for(const video of page.querySelectorAll('video')){
      video.pause();video.onerror=null;video.removeAttribute('src');video.load();
    }
    page.replaceChildren();
  }
  function show(id){
    release();select.value=id;
    const [label,...lines]=choices[id];
    setText(title,()=>tr(...label));page.append(title);
    if(id==='author')author(page,context.request);
    if(id==='agent')agentSteps(page);
    else if(lines.length){
      const list=node('ol');
      for(const line of lines)list.append(node('li',line));
      page.append(list);
    }
    if(id==='start')page.append(chooser({...context,close}));
    if(id==='presentation'){
      const list=node('div',null,'help-samples');
      for(const [key,mode] of Object.entries(PRESENTATION_MODES)){
        const item=node('div');
        item.append(mini(key),node('strong',()=>uiCopy(mode.label)),node('p',()=>uiCopy(mode.description)));
        list.append(item);
      }
      page.append(list);
    }
    const related=node('div',null,'help-related');
    const links=({start:['agent','author'],author:['start','agent'],agent:['start','setup'],portrait:['voice','motion'],
      setup:['start','agent'],edit:['voice','motion','visual'],review:['edit','setup'],visual:['explainer','review']})[id]||['start','edit'];
    for(const key of links)related.append(button(choices[key][0],()=>show(key)));
    page.append(related);
    if(!dialog.open)dialog.showModal();
    page.scrollTop=0;title.focus({preventScroll:true});
  }
  select.onchange=()=>show(select.value);
  dialog.addEventListener('close',release);
  dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)close();};
  return show;
}
function sceneTopic(type){
  const {studio,phase}=document.body.dataset;
  if(phase==='planning')return topics[type]?type:'start';
  if(studio==='review'||studio==='history')return 'review';
  if(studio==='materials')return 'portrait';
  if(studio==='edit'){
    const tab=document.querySelector('[data-scene-tab][aria-selected=true]')?.dataset.sceneTab;
    return ({audio:'voice',visual:'visual',performance:'motion',preview:'review'})[tab]||'edit';
  }
  return 'start';
}
function welcome(open){
  const key='avatar-studio.welcome.v1';
  try{if(localStorage.getItem(key))return;}catch{return;}
  const panel=node('div',null,'help-welcome');panel.id='help-welcome';
  const intro=node('div');
  intro.append(node('span','BUBU AI AVATAR'),node('h2',['你出观点，分身出镜。','Your ideas. Your avatar on camera.']),
    node('div',['手动编辑，用 AI 辅助编排，或让你的 Agent 当导演。','Edit by hand, plan with AI, or let your own agent direct.']),
    localProduction(),
    button(['幕后制作人  ·  @bubuqian  ↗','Created by @bubuqian  ↗'],()=>open('author'),'help-byline'));
  const steps=node('div',null,'help-paths');
  steps.append(button(['新建视频项目','Create a project'],()=>$('project-new').click(),'primary'),
    button(['连接我的 Agent','Connect my agent'],()=>open('agent')));
  const close=button('×',()=>panel.remove());
  bindAttr(close,'aria-label',()=>tr('关闭欢迎卡片','Dismiss welcome'));
  panel.append(intro,steps,close);
  $('project-library').prepend(panel);
  $('project-new').addEventListener('click',()=>panel.remove(),{once:true});
  try{localStorage.setItem(key,'seen');}catch{/* No persistent state required. */}
}

// Observe only the controls we explain. The original editors stay in charge of
// permission checks, enabled state and submissions; this layer never enables one.
function explainDisabled({getData,state}){
  const waiting=s=>s.ai?tr('正在编排，完成后再继续。','Wait for planning to finish.'):
    s.lastRunning?tr('已有任务运行中，可到历史任务查看。','Another job is running. Check History.'):
    tr('请求处理中，请稍候。','A request is in progress. Please wait.');
  const needsAI=()=>tr('请先在通用设置中连接 AI。','Connect AI in Settings first.');
  const reasons={
    'explainer-plan':()=>!$('explainer-text').value.trim()?tr('先填入口播原稿。','Enter a script first.'):
      tr('请填写有效台词，或等待分镜处理完成。','Enter a valid script or wait for storyboarding to finish.'),
    'explainer-apply':s=>$('explainer-apply-note').textContent||waiting(s),
    'presentation-plan':s=>!$('presentation-progress').hidden?waiting(s):!s.provider?needsAI():
      !getData().deckWork?.deckId?tr('先上传文件或导入网页。','Upload slides or import a page first.'):
      tr('请检查导入状态，至少选中一页。','Check the import and select at least one page.'),
    'presentation-apply':s=>!$('presentation-progress').hidden?waiting(s):
      tr('当前预览与设置不一致，请重新生成编排。','Refresh the plan after changing settings.'),
    'manuscript-ai':s=>!$('manuscript-text').value.trim()?tr('先粘贴讲稿。','Paste a script first.'):!s.provider?needsAI():waiting(s),
    'manuscript-rules':s=>!$('manuscript-text').value.trim()?tr('先粘贴讲稿。','Paste a script first.'):waiting(s)
  };
  const batch=(s,voice)=>{
    if(s.working||s.lastRunning||s.ai)return waiting(s);
    if(!getData().consent)return t('script.rights');
    if(voice){
      if(s.sharedQueue==='offline')return tr('请连接 ComfyUI。','Connect ComfyUI first.');
      if(s.sharedQueue==='busy')return tr('请等待 ComfyUI 队列空闲。','Wait for the ComfyUI queue to clear.');
      if(!getData().voiceRef)return t('script.chooseVoice');
      return tr('检查台词。若音轨已齐，无须批量补录。','Check dialogue. No batch is needed if all audio is ready.');
    }
    return $('manuscript-batch-state').textContent||tr('请先核对音轨、台词和人物。','Review audio, dialogue and portrait first.');
  };
  for(const prefix of ['manuscript','presentation']){
    reasons[prefix+(prefix==='manuscript'?'-voice':'-batch-voice')]=s=>batch(s,true);
    reasons[prefix+'-film']=s=>batch(s,false);
  }
  for(const id of ['test','run','new-anchor','new-background','manuscript-apply'])reasons[id]=waiting;
  const controls=new Map();
  function sync(control){
    const note=controls.get(control);
    const copy=control.disabled?reasons[control.id](state()):'';
    if(control.title!==copy)control.title=copy;
    if(note.textContent!==copy)note.textContent=copy;
    note.hidden=!copy;
  }
  const observer=new MutationObserver(rows=>new Set(rows.map(r=>r.target)).forEach(sync));
  for(const id of Object.keys(reasons)){
    const control=$(id);if(!control)continue;
    const note=node('span',null,'help-reason');note.id='why-'+id;
    control.setAttribute('aria-describedby',[(control.getAttribute('aria-describedby')||''),note.id].filter(Boolean).join(' '));
    control.after(note);controls.set(control,note);
    observer.observe(control,{attributeFilter:['disabled']});sync(control);
  }
  document.addEventListener('avatar-ui-language',()=>controls.forEach((_,control)=>sync(control)));
}

// Shared by the library, editor and live view. Pages supply only their own
// actions; no project state, settings or queue controls are mounted here.
export function mountStudioFrame(){
  const header=document.querySelector('body > header'),actions=header.querySelector('.top-actions');
  const brand=node('div',null,'brand'),logo=node('span','B','logo'),wordmark=node('div');
  logo.setAttribute('aria-hidden','true');
  wordmark.append(node('strong',()=>t('app.name')),node('small','BUBU AI AVATAR'));
  brand.append(logo,wordmark);header.prepend(brand);
  const languages=node('div',null,'mode-group ui-language');
  languages.setAttribute('role','group');
  bindAttr(languages,'aria-label',()=>t('app.uiLanguage'));
  for(const [key,title] of [['zh','中文'],['en','English']]){
    const item=button(title,null);
    item.dataset.uiLanguage=key;item.lang=key==='zh'?'zh-CN':'en';
    languages.append(item);
  }
  actions.append(languages);
}
export function mountFrameHelp(ctx,topic){
  const open=helpDialog(ctx);
  const signature=button(['作者 · @bubuqian','by @bubuqian'],()=>open('author'),'help-signature');
  bindAttr(signature,'aria-label',()=>tr('关于作者 bubuqian','About bubuqian'));
  document.querySelector('.brand small').replaceWith(signature);
  const trigger=button(['?  帮助','?  Help'],()=>open(topic()),'secondary');
  trigger.id='open-help';trigger.setAttribute('aria-haspopup','dialog');
  ($('open-settings')||document.querySelector('.top-actions .ui-language')).before(trigger);

  const footer=node('footer',null,'studio-footer');
  const identity=node('div',null,'studio-imprint');
  identity.append(node('strong','Bubu AI Avatar'),node('span','v'+RELEASE_VERSION));
  const links=node('div',null,'studio-links');
  links.append(button(['帮助中心','Help center'],()=>open('start'),'text-button'),
    button(['连接我的 Agent','Connect my agent'],()=>open('agent'),'text-button'),
    button(['幕后制作人 · @bubuqian','Created by @bubuqian'],()=>open('author'),'text-button'));
  footer.append(identity,links);
  document.querySelector('body > main').after(footer);
  return open;
}
export function mountHelpCenter(ctx){
  const open=mountFrameHelp(ctx,()=>sceneTopic(ctx.projectsUI.record?.type));
  for(const [selector,id] of [
    ['#settings-title','setup'],['#presentation-title','presentation'],['#explainer-title','explainer'],
    ['#talk-output-title','portrait'],['#anchor-title','portrait'],['#voice-reference h3','voice'],
    ['#tail-hint','motion'],['#project-jobs-title','review'],['#manuscript-script-controls p','manuscript'],
    ['#scene-title','edit'],['#motion-options p','motion']
  ]){
    const target=document.querySelector(selector);
    if(!target)continue;
    const tip=button('i',()=>open(id),'help-info');tip.dataset.topic=id;
    bindAttr(tip,'aria-label',()=>tr('帮助：','Help: ')+tr(...topics[id][0]));
    bindAttr(tip,'title',()=>tr(...topics[id][1]));tip.setAttribute('aria-haspopup','dialog');
    target.after(tip);
  }
  for(const radio of document.querySelectorAll('#presentation-modes input')){
    radio.nextElementSibling.prepend(mini(radio.value));
  }
  if(!ctx.projectsUI.record){
    const picker=button(['帮我选模式','Help me choose'],()=>open('start'),'text-button');
    picker.id='help-choose';$('project-new').before(picker);
    if(!$('project-library').hidden)welcome(open);
  }
  explainDisabled(ctx);
}
