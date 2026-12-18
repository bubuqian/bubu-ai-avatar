import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdir,mkdtemp} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {topics,agentMethods,agentPrompt} from './dist/help-topics.js';
import {RELEASE_VERSION} from './dist/guide.js';

test('every contextual note has both locales',()=>{
  for(const lines of Object.values(topics)){
    assert(lines.length>1);
    for(const [zh,en] of lines){
      assert(zh&&en&&zh!==en);assert(!/\p{Script=Han}/u.test(en));
    }
  }
});

test('both languages distinguish manual editing, optional web AI and direct agent handoff',async()=>{
  await import('./dist/help-center.js');
  assert.match(RELEASE_VERSION,/^\d+\.\d+\.\d+(?:-[.\w-]+)?$/u);
  const lines=(topic,lang)=>topics[topic].map(pair=>pair[lang]).join(' ');
  assert.match(lines('start',0),/不用接入大语言模型.*AI 导演.*无需在网页另配模型.*同一项目/u);
  assert.match(lines('start',1),/Neither needs a language model.*AI Director.*without setting up a second model.*same project/u);
  assert.match(lines('explainer',0),/找回上次预演.*静态定妆照/u);
  assert.match(lines('explainer',1),/Recover last rehearsal.*still portrait/u);
  assert.match(lines('presentation',0),/智能自由编排.*改绘图解.*原始幻灯片/u);
  assert.match(lines('presentation',1),/AI creative director.*redesigned graphics only.*original slides/u);
});

test('agent prompts distinguish setup from connection, ask for consent and never include machine details',()=>{
  assert.deepEqual(Object.keys(agentMethods),['portable','cli','codex','claude','workbuddy','mcp']);
  assert.deepEqual(['codex','claude','workbuddy'].map(id=>agentMethods[id].choice),[2,3,6]);
  for(const lang of ['zh','en'])for(const target of Object.keys(agentMethods)){
    const setup=agentPrompt(true,target,lang),connect=agentPrompt(false,target,lang);
    if(target==='portable'){
      assert.match(setup,/只读检查.*优先复用.*逐个问我|Inspect first.*reuse the local setup.*ask before installing each/u);
      assert.match(connect,/只读查找已有应用.*找不到就问我.*不重装应用|locate my existing app.*read-only.*ask if missing.*No app reinstall/u);
      for(const text of [setup,connect]){
        assert.equal(/\p{Script=Han}/u.test(text),lang==='zh');
        assert.match(text,/复用已有.*技能管理工具.*整个 skills\/avatar-studio|Reuse.*skill manager.*entire skills\/avatar-studio/u);
        assert.match(text,/写入或启动前分别问我|Ask before each write or launch/u);
        assert.match(text,/接入后验证连接|Connect and verify/u);
        assert.match(text,/不读素材、不生成|No media access or rendering/u);
        const repo='https://github.com/bubuqian/bubu-ai-avatar';
        assert(text.includes(repo));
        assert.doesNotMatch(text.replace(repo,''),/--yes|[A-Z]:[\\/]|https?:\/\/|api[_-]?key|127\.0\.0\.1|sk-|\.mjs|MCP|Claude|Codex|WorkBuddy/iu);
      }
      continue;
    }
    assert.match(setup,/每项经我同意|approval for each/u);
    assert.match(connect,/不重装、不下载|Do not reinstall, download/u);
    assert(connect.includes('node agent.mjs doctor --language '+lang));
    for(const text of [setup,connect]){
      assert(text.includes('INSTALL.md'));assert.equal(/\p{Script=Han}/u.test(text),lang==='zh');
      assert.match(text,/执行本机命令.*只读检查.*复用原安装|local shell access.*read-only checks.*reuse the existing installation/u);
      assert.match(text,/只能看网页.*停下说明|Stop and explain.*web access/u);
      assert.match(text,/写入或启动前分别问我|Ask separately before writing files or starting services/u);
      assert.match(text,/不改 ComfyUI|Do not change ComfyUI/u);
      assert.match(text,/连接和 Skill 加载状态.*未验证|connection and Skill loading separately.*unverified/u);
      assert.match(text,/不建项目、不生成|create a project or render anything/u);
      assert.doesNotMatch(text,/--yes|[A-Z]:[\\/]|https?:\/\/|api[_-]?key|127\.0\.0\.1|sk-/iu);
      if(target==='cli')assert(text.includes('node agent.mjs help --language '+lang));
      if(target==='mcp')assert(text.includes('node connect-agent.mjs --check')&&text.includes('--config'));
      if(agentMethods[target].choice){
        assert(text.includes(agentMethods[target].name[0]));
        assert(text.includes('node install.mjs --check --for '+target+' --language '+lang));
        assert.match(text,/单独问我|Ask separately/u);
        assert.match(text,/不覆盖|never overwrite/u);
      }
    }
  }
});

test('help and creator: bilingual, local, actionable, no accidental media access or creation',
  {timeout:65000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-help-'));
  const server=spawn(process.execPath,[join(import.meta.dirname,'server.mjs')],{
    windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1'}});
  const exited=once(server,'exit');
  t.after(async()=>{if(server.exitCode===null)server.kill();await exited;});
  let log='';server.stdout.on('data',d=>log+=d);server.stderr.on('data',d=>log+=d);
  const address=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<140&&!address.test(log)&&server.exitCode===null;i++)await delay(50);
  assert.match(log,address);
  const base=address.exec(log)[1];
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,
    args:['--disable-gpu','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[],traffic=[],requests=[];
  const folder=process.env.AVATAR_QA_SCREENSHOTS;
  if(folder)await mkdir(folder,{recursive:true});
  const shot=async file=>{
    if(!folder)return;
    await page.evaluate(async()=>{await Promise.allSettled(document.getElementById('help-drawer').getAnimations().map(a=>a.finished));});
    await page.screenshot({path:join(folder,file+'.png')});
  };
  const desktop={width:1340,height:940};
  const ready=()=>page.waitForSelector('#open-help');
  const click=async sel=>{await page.waitForSelector(sel,{visible:true});await page.click(sel);};
  const input=async (id,value)=>page.select('#help-'+id,value);
  const english=()=>click('header [data-ui-language=en]');
  const close=async()=>{await page.keyboard.press('Escape');await page.waitForSelector('#help-drawer:not([open])');};
  const fit=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
    Array.from(document.querySelectorAll('#help-drawer[open],#help-drawer[open] .help-body')).every(n=>n.scrollWidth<=n.clientWidth+1));
  const drift=()=>page.$eval('#help-drawer',e=>/[\p{Script=Han}]/u.test(e.innerText));
  const agentPanel=async lang=>{
    // Intercept this origin's clipboard: tests must not overwrite a user's clipboard.
    await page.evaluate(()=>{
      window.testClipboard=[];
      Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
        writeText:async text=>{if(window.denyCopy)throw Error('Denied');window.testClipboard.push(text);}
      }});
    });
    const root='.help-agent',stage=root+'-stage',method=root+'-target',manual=root+'-manual';
    const primary=root+'-current',advanced=manual+' '+root+'-prompt',example=root+'-example';
    const hasScope=await page.$eval(root+'-scope',el=>el.textContent);
    assert.match(hasScope,lang==='zh'?/各用自己的模型.*共用项目/u:/separate models.*share projects/u);
    assert.equal(await page.$eval(stage+' [aria-pressed=true]',el=>el.dataset.stage),'connect');
    assert.equal(await page.$eval(method+' [aria-pressed=true]',el=>el.dataset.target),'portable');
    const posts=requests.length;
    const verifyCopy=async (selector,value)=>{
      const before=await page.evaluate(()=>window.testClipboard.length);
      await click(selector);
      assert.deepEqual(await page.evaluate(n=>window.testClipboard.slice(n),before),[value]);
      assert.equal(await page.$eval(selector,el=>el.textContent),lang==='zh'?'已复制':'Copied');
    };
    for(const flow of ['connect','install']){
      await click(stage+' [data-stage='+flow+']');
      assert.equal(await page.$eval(manual,el=>el.open),false);
      assert.equal(await page.$eval(method,el=>el.checkVisibility()),false);
      const visible=await page.$eval(root,el=>el.innerText);
      assert.match(visible,/通用 Skill|portable Skill/u);
      assert.match(visible,/4–15/u);
      assert.match(visible,/自拍视频或录音|selfie video or audio/u);
      assert.match(visible,/Start-Bubu-AI-Avatar\.bat/u);
      assert.match(visible,/新建项目|New project/u);
      assert.doesNotMatch(visible,/MCP|\.mjs|Claude|Codex/iu);
      const current=agentPrompt(flow==='install','portable',lang);
      assert.equal(await page.$eval(primary+' p',el=>el.textContent),current);
      const creation=await page.$eval(example+' p',el=>el.textContent);
      assert.equal(creation,lang==='zh'?'用 Bubu AI Avatar 帮我做一条数字人视频。':'Use Bubu AI Avatar to help me make a presenter video.');
      assert.doesNotMatch(creation,/MCP|CLI|\.mjs|INSTALL\.md|--yes/iu);
      assert(await fit());assert.equal(await drift(),lang==='zh');
      await page.$eval('.help-body',el=>el.scrollTop=0);
      await shot('08-agent-'+flow+'-'+lang);
      await verifyCopy(primary+' button',current);
      await verifyCopy(example+' button',creation);
      await click(manual+' > summary');
      for(const [id,m] of Object.entries(agentMethods)){
        await click(method+' [data-target='+id+']');
        assert.equal(await page.$$eval(method+' [aria-pressed=true]',els=>els.length),1);
        const ask=id==='portable'?primary:advanced;
        const expected=agentPrompt(flow==='install',id,lang);
        assert.equal(await page.$eval(ask+' p',el=>el.textContent),expected);
        assert.equal(await page.$eval(primary+' p',el=>el.textContent),current);
        assert.equal(await drift(),lang==='zh');
        await verifyCopy(ask+' button',expected);
        await click(manual+' details > summary');
        const commands=await page.$$eval(root+' code',els=>els.map(el=>el.textContent));
        const instructions=await page.$eval(manual,el=>el.innerText);
        assert(instructions.includes('Connect-Agent.bat'));
        assert.equal(instructions.includes('Setup-Bubu-AI-Avatar.bat'),flow==='install');
        assert.equal(commands.includes('.\\studio.cmd setup'),flow==='install');
        const check='node install.mjs --check --for '+(id==='mcp'?'cli':id)+' --language '+lang;
        assert.equal(commands[0],check);
        assert.deepEqual(commands.filter(c=>c.includes('--for')),[check]);
        if(m.choice)assert(instructions.includes(m.choice+(lang==='zh'?'（':' (')+m.name[0]+' Skill'));
        if(id==='portable'){
          assert(instructions.includes('scripts/locate.mjs'));
          assert(instructions.includes('%LOCALAPPDATA%\\Bubu-AI-Avatar\\app.json'));
          assert.match(instructions,/选 7 .*不会安装 Skill|choose 7 .*does not install the Skill/u);
          assert.match(instructions,/可在支持上传的客户端（如 WorkBuddy）导入|import the full Skill package.*such as WorkBuddy/u);
        }
        assert.deepEqual(commands.filter(c=>c.includes('--yes')),flow==='install'||m.choice||id==='portable'?['node install.mjs '+id+' --yes --language '+lang]:[]);
        assert.equal(commands.includes('node connect-agent.mjs --check'),id==='mcp');
        assert.equal(commands.includes('node connect-agent.mjs --config'),id==='mcp');
        for(const name of ['help','doctor','start','capabilities'])assert(commands.includes('node agent.mjs '+name+' --language '+lang));
        assert(await fit(),flow+' '+id+' '+lang+' overflow');
        assert(await page.$$eval('.help-command,.help-command code,.help-agent-prompt,.help-agent button',els=>els.every(el=>el.scrollWidth<=el.clientWidth+1)));
        await verifyCopy(root+' .help-command button',commands[0]);
      }
      await click(manual+' > summary');
    }
    await page.evaluate(()=>window.denyCopy=true);
    await click(primary+' button');
    assert.equal(await page.$eval(primary+' button',el=>el.textContent),lang==='zh'?'请手动复制':'Copy manually');
    assert.equal(await page.evaluate(()=>window.getSelection().toString()),agentPrompt(true,'portable',lang));
    assert.equal(requests.length,posts);
    await page.evaluate(()=>{delete navigator.clipboard;delete window.denyCopy;delete window.testClipboard;});
  };
  const costs=async (selector,language)=>{
    const box=selector+' .help-local';
    const [main,caveat]=await page.$eval(box,e=>[e.querySelector('p').innerText,e.querySelector('small').innerText]);
    assert.match(main,language==='zh'?/本机.*云端视频模型 API.*云视频生成 Token/u:/PC.*paid cloud video API.*cloud video generation tokens/u);
    assert.match(caveat,language==='zh'?/AI 写稿或编排.*可能另行收费/u:/AI scripting or planning.*may charge/u);
    assert(await page.$eval(box,e=>e.scrollWidth<=e.clientWidth+1));
  };
  page.setDefaultTimeout(7500);await page.setViewport(desktop);
  page.on('pageerror',e=>faults.push(e.message));
  page.on('request',r=>{
    if(!r.url().startsWith(base+'/')&&!/^(data|blob):/u.test(r.url()))faults.push(r.url());
    if(r.url().includes('/author-film'))traffic.push(r.url());
    if(r.method()==='POST')requests.push(new URL(r.url()).pathname);
  });
  await page.goto(base);await ready();await page.waitForSelector('#help-welcome');
  assert.equal(await page.$eval('#help-welcome h2',h=>h.innerText),'你出观点，分身出镜。');
  assert.match(await page.$eval('#help-welcome',e=>e.textContent),/手动编辑.*AI 辅助编排.*Agent 当导演/u);
  await costs('#help-welcome','zh');
  await shot('01-welcome-zh');
  await page.setViewport({width:320,height:800});
  await english();await costs('#help-welcome','en');assert(await fit());
  assert.match(await page.$eval('#help-welcome',e=>e.textContent),/Edit by hand.*plan with AI.*own agent direct/u);
  assert(await page.$eval('#help-welcome',e=>e.scrollWidth<=e.clientWidth+1));
  await click('header [data-ui-language=zh]');await costs('#help-welcome','zh');assert(await fit());
  await page.setViewport(desktop);
  await click('.help-signature');await page.waitForSelector('.help-credit');await shot('02-author-zh');
  await costs('.help-credit','zh');
  assert.match(await page.$eval('.help-credit',el=>el.textContent),/大家好，我是布布。.*布布 AI 数字人/u);
  assert((await page.$eval('.help-credit span',el=>el.textContent)).endsWith('v'+RELEASE_VERSION));
  assert.equal(traffic.length,1);assert(traffic[0].endsWith('/api/author-film'));await close();
  await click('#help-welcome .help-paths button:not(.primary)');
  await agentPanel('zh');await close();
  await page.reload();await ready();assert.equal(await page.$('#help-welcome'),null);
  await click('#project-new');await page.type('#project-new-title','My demo');await click('#help-choose');
  await input('material','deck');await input('goal','redesign');
  await input('orientation','portrait');assert(await page.$('.help-alert'));assert(!await page.$('.help-apply'));
  await input('orientation','landscape');await shot('03-chooser-zh');await click('.help-apply');
  assert.equal(await page.$eval('#project-new-title',e=>e.value),'My demo');
  assert.equal(await page.$eval('#project-type-options :checked',e=>e.value),'presentation');
  assert(await page.$('#help-selection'));await click('#project-new-cancel');assert(!await page.$('#help-selection'));
  await english();await click('#open-help');
  await page.setViewport({width:390,height:830});
  for(const id of [...Object.keys(topics),'author']){
    await input('jump',id);assert.equal(await drift(),false,id);
    assert(await fit(),'mobile overflow in '+id);
    if(id==='agent'){
      await page.setViewport({width:320,height:790});
      await agentPanel('en');
      await page.setViewport({width:390,height:830});
    }
    if(id==='setup')assert.match(await page.$eval('#help-drawer',e=>e.textContent),/Windows.*H3.*do not need.*editor/u);
  }
  await costs('.help-credit','en');
  assert.match(await page.$eval('.help-credit',e=>e.textContent),/Hi, I’m Bubu\..*Bubu AI Avatar/u);
  assert((await page.$eval('.help-credit span',e=>e.textContent)).endsWith('v'+RELEASE_VERSION));
  await input('jump','start');await input('material','deck');await input('goal','redesign');
  await shot('04-mobile-en');await page.setViewport(desktop);await click('.help-apply');
  assert(!requests.includes('/api/projects'));
  await Promise.all([page.waitForNavigation(),click('#project-create [type=submit]')]);
  await ready();assert.equal(await page.$eval('#presentation-modes :checked',e=>e.value),'studio');
  assert.equal(await page.$$eval('#presentation-modes .help-mini',n=>n.length),6);
  await page.waitForSelector('#why-presentation-plan:not([hidden])');await shot('05-modes-en');
  await click('#open-help');assert.equal(await page.$eval('#help-jump',e=>e.value),'presentation');
  await shot('06-guidance-en');await close();
  await click('header [data-ui-language=zh]');await shot('07-modes-zh');
  await click('#open-settings');await click('#app-settings .help-info');
  assert.equal(await page.$eval('#help-jump',e=>e.value),'setup');await close();
  assert(await page.$('#app-settings[open]'));await page.keyboard.press('Escape');
  assert.deepEqual(faults,[]);assert(!requests.includes('/api/jobs'));
});
