import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {PROFILE} from './profile.mjs';
import {graphNeeds,assessGraphs,workBudget} from './dist/work-check.js';
import {pipeline} from './agent-pipeline.mjs';
test('Agent handoff only lists authorized, paged active project summaries',async()=>{
  let reads=0;
  const ctx={lang:'en',api:async key=>{
    assert.equal(key,'projects');reads++;
    return Array.from({length:16},(_,i)=>({id:'p-'+String(i).padStart(24,'0'),rev:4,title:'Project '+i,scenes:3,
      archivedAt:i===0,trashedAt:i===1,unavailable:i===2,draft:{secret:'private'},overview:{movie:'private',cover:'private'}}));
  }};
  await assert.rejects(pipeline('projects',{},ctx));
  assert.equal(reads,0);
  const page=await pipeline('projects',{approved:true},ctx);
  assert.equal(page.items.length,12);assert(page.more);assert.equal(page.items[0].title,'Project 3');
  assert(!JSON.stringify(page).includes('private'));
  assert.equal((await pipeline('projects',{approved:true,page:2},ctx)).items.length,1);
});
test('H3 requirements follow actual video, reuse, reference, timing fallback and post-only paths',()=>{
  const plan={mode:'lecture',scenes:[{layout:'board'},{videoSource:'reuse'},{}]};
  assert.deepEqual(graphNeeds(plan),['tailVideo']);
  assert.deepEqual(graphNeeds({...plan,tailAnchor:false}),['video']);
  assert.deepEqual(graphNeeds({...plan,motionRef:'clip'}),['motionVideo']);
  assert.deepEqual(graphNeeds({...plan,scenes:plan.scenes.slice(0,2)}),[]);
  const rows=[{mode:'new',fallback:true,audioState:'approved'},{mode:'new',audioState:'review'},{mode:'board',audioState:'missing'}];
  assert.deepEqual(graphNeeds(plan,rows),['video','tailVideo']);
  const checks={tailVideo:{status:'api-verified'},image:{status:'incomplete',missing:['file']}};
  assert(assessGraphs(checks,['tailVideo']).compatible);
  assert(!assessGraphs(checks,['image']).compatible);
  assert.deepEqual(assessGraphs(checks,['video']).unknown,['video']);
  assert.deepEqual(workBudget(rows),{fresh:2,reuse:0,graphics:1,audioMissing:1,audioReview:1});
});

test('first-run sample is opt-in, bilingual and opens an editable three-scene project', {timeout:90000,skip:!process.env.AVATAR_QA_BROWSER},async t=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-integration-'));
  const child=spawn(process.execPath,[join(import.meta.dirname,'server.mjs')],{windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1',AVATAR_STUDIO_PORT:'0'}});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';
  child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  for(let i=0;i<140&&!log.includes('http://');i++)await delay(60);
  const base=log.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];assert.ok(base,log);
  const ppt=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(ppt,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--mute-audio','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[];
  await page.setViewport({width:1420,height:910});page.setDefaultTimeout(7000);
  page.on('pageerror',e=>faults.push(e.message));page.on('dialog',d=>void d.accept());
  const show=sel=>page.waitForSelector(sel,{visible:true});
  const click=async sel=>{await show(sel);await page.click(sel);};
  const quit=async()=>{await page.keyboard.press('Escape');await page.waitForSelector('.production-modal',{hidden:true});};
  const writes=[];
  page.on('request',req=>{if(req.method()==='POST')writes.push(new URL(req.url()).pathname)});
  for(const lang of ['en','zh']){
    await page.goto(base);
    await click('header [data-ui-language="'+lang+'"]');
    await click('#first-tour');
    await show('#first-next');
    assert.equal(await page.$eval('#starter-title',el=>el.textContent),lang==='en'?'The popcorn choice':'爆米花的价格');
    await click('#first-next');await click('#first-slot-2');
    assert.match(await page.$eval('.starter-paper',el=>el.textContent),/20 − 12 = 8/);
    await click('#first-next');
    if(lang==='en'){await quit();assert(!writes.includes('/api/projects'));continue}
    await Promise.all([page.waitForNavigation(),click('#first-create')]);
    await show('#scene-timeline');
    const id=new URL(page.url()).searchParams.get('project');
    const item=await (await fetch(base+'/api/projects/'+id)).json();
    assert.equal(item.type,'explainer');
    assert.equal(item.draft.consent,false);
    assert.deepEqual(item.draft.scenes.map(s=>s.layout),['host','layered','board']);
    assert.equal(writes.filter(p=>p==='/api/projects').length,1);
    assert(!writes.some(p=>/^\/api\/(?:jobs|director|voice|ai)\b/.test(p)),writes.join(','));
    await checkBackdropPicker({page,click,show,writes,base});
    // Exercise the public create and edit paths, including the legacy 4:3 choice.
    for(const kind of ['free','manuscript']){
      await page.goto(base);
      await click('#project-new');
      await click('#project-type-options input[value="'+kind+'"]');
      await show('#project-talk-format');
      assert.equal(await page.$eval('#project-talk-format',e=>e.value),'wide');
      if(kind==='manuscript')await page.select('#project-talk-format','landscape');
      await Promise.all([page.waitForNavigation(),click('#project-create button[type=submit]')]);
      const url=page.url(),p=new URL(url).searchParams.get('project');
      const saved=await (await fetch(base+'/api/projects/'+p)).json();
      assert.equal(saved.draft.outputFormat,kind==='free'?'wide':undefined);
      if(kind==='manuscript')continue;
      await click('[data-workspace=materials]');
      const wideAsset=await checkNativePortrait({page,click,show,root,path:'/api/projects/'+p,base});

      // A 4:3 import remains usable in either delivery format; the old crop
      // controls apply only once this legacy asset is actually adopted.
      await page.select('#talk-format','wide');
      await click('#anchor-tab-existing');
      await (await page.$('#anchor')).uploadFile(join(import.meta.dirname,'dist','backdrops','study.webp'));
      await show('#anchor-delivery-image');
      assert.match(await page.$eval('#anchor-delivery-title',e=>e.textContent),/16:9/);
      assert.equal(await page.$eval('#anchor-delivery-image',e=>e.naturalWidth),1280);
      await page.select('#talk-format','portrait');
      await page.waitForFunction(()=>document.querySelector('#anchor-delivery-image').naturalHeight===1280);
      assert.match(await page.$eval('#anchor-delivery-title',e=>e.textContent),/9:16/);
      assert(!(await (await fetch(base+'/api/projects/'+p)).json()).draft.anchorApproved);
      await page.waitForFunction(async path=>!!(await (await fetch(path)).json()).draft.anchorCandidate,{},'/api/projects/'+p);
      const {draft:{anchorCandidate}}=await (await fetch(base+'/api/projects/'+p)).json();
      await click('#use-anchor');
      await page.waitForFunction(async (path,asset)=>{
        const {draft}=await (await fetch(path)).json();
        return draft.anchorApproved&&draft.anchor===asset&&!draft.nativeAspect;
      },{},'/api/projects/'+p,anchorCandidate);
      await show('#talk-portrait-settings');
      await page.select('#talk-format','wide');
      await show('#talk-wide-fit');
      await page.select('#talk-wide-fit','crop');await show('#talk-wide-top');
      await page.$eval('#talk-wide-top',e=>{e.value=80;e.dispatchEvent(new Event('input',{bubbles:true}));});
      await page.waitForFunction(async path=>(await (await fetch(path)).json()).draft.wideCropTop===80,{},'/api/projects/'+p);
      await click('header [data-ui-language=en]');
      assert.match(await page.$eval('#talk-wide-hint',e=>e.textContent),/head and shoulders/);
      await page.select('#talk-format','portrait');await show('#talk-portrait-settings');
      await page.select('#talk-format','landscape');
      assert(await page.$eval('#talk-wide-settings',e=>e.hidden));
      await page.select('#talk-format','wide');await show('#talk-wide-top');
      assert.equal(await page.$eval('#talk-wide-top',e=>e.value),'80');
      await page.select('#talk-wide-fit','contain');
      await page.waitForFunction(async path=>{
        const {draft}=await (await fetch(path)).json();
        return draft.outputFormat==='wide'&&!('wideCropTop' in draft);
      },{},'/api/projects/'+p);
      const handoff=async (framing,candidate=anchorCandidate)=>{
        const draft={profile:PROFILE.id,mode:'talk',agentPortraitDraft:true,anchorCandidate:candidate,
          anchorFraming:framing,anchorCandidateFraming:framing,anchorTab:'existing',scenes:[{text:''}]};
        const {id}=await (await fetch(base+'/api/projects',{method:'POST',body:JSON.stringify({type:'free',draft})})).json();
        await page.goto(base+'/?project='+id);
        await click('[data-workspace=materials]');
        await show('#anchor-delivery-image');
        return '/api/projects/'+id;
      };
      // Preserve the Agent's intended lecture until a web editor chooses a real output.
      const edited=await handoff({target:'lecture',shot:'half'});
      assert.match(await page.$eval('#anchor-delivery-title',e=>e.textContent),/16:9/);
      await page.select('#talk-format','portrait');
      await page.waitForFunction(()=>document.querySelector('#anchor-delivery-image').naturalHeight===1280);
      assert.match(await page.$eval('#anchor-framing-hint',e=>e.textContent),/9:16/);
      await page.select('#talk-format','landscape');
      await page.waitForFunction(()=>document.querySelector('#anchor-delivery-image').naturalHeight===768);
      await page.waitForFunction(async path=>!(await (await fetch(path)).json()).draft.agentPortraitDraft,{},edited);
      const checked=page.waitForResponse(r=>r.url().endsWith('/api/anchor/check')&&r.request().method()==='POST');
      const adopted=await handoff({target:'wide',shot:'half',wideCropTop:82});
      assert.equal((await (await checked).json()).preview.window.y,82);
      assert.equal(await page.$eval('#talk-format',e=>e.value),'wide');
      assert.equal(await page.$eval('#talk-wide-top',e=>e.value),'82');
      await click('#use-anchor');
      await page.waitForFunction(async path=>{
        const {draft}=await (await fetch(path)).json();
        return draft.anchorApproved&&!draft.agentPortraitDraft&&draft.outputFormat==='wide'&&draft.wideCropTop===82;
      },{},adopted);
      assert.ok(wideAsset);
      const native=await handoff({target:'lecture',shot:'half',aspect:'16:9'},wideAsset);
      await click('#use-anchor');
      await page.waitForFunction(async path=>{
        const {draft}=await (await fetch(path)).json();
        return draft.anchorApproved&&!draft.agentPortraitDraft&&draft.outputFormat==='wide'&&draft.nativeAspect==='16:9';
      },{},native);
    }
    assert.deepEqual(faults,[]);
  }
});

async function checkNativePortrait({page,click,show,root,path,base}){
  let wideAsset;
  const draft=async()=>(await (await fetch(base+path)).json()).draft;
  const direct=async text=>{
    await show('#native-frame-hint');
    assert.match(await page.$eval('#native-frame-hint',e=>e.textContent),text);
    for(const sel of ['#talk-wide-settings','#talk-portrait-settings'])
      assert(await page.$eval(sel,e=>e.hidden));
  };
  await direct(/16:9.*满幅/u);
  await click('#anchor-tab-existing');
  for(const [aspect,width,height] of [['16:9',1536,864],['9:16',864,1536]]){
    const mobile=aspect==='9:16';
    if(mobile){
      await page.select('#talk-format','portrait');
      await direct(/9:16.*满幅/u);
      await page.waitForFunction(async path=>{
        const {draft}=await (await fetch(path)).json();
        return draft.outputFormat==='portrait'&&!draft.anchorApproved&&!draft.nativeAspect;
      },{},path);
      assert.doesNotMatch(await page.$eval('#anchor-current-status',e=>e.textContent),/^已验收/u);
      // A previously approved wide image must not silently become a
      // portrait. An explicit mismatched upload must not be adoptable either.
      await (await page.$('#anchor')).uploadFile(join(root,'1536.png'));
      await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('已加入待验收区'));
      await page.waitForFunction(()=>document.querySelector('#anchor-delivery-note').classList.contains('warn'));
      await click('#use-anchor');
      await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('不匹配'));
      assert(!(await draft()).anchorApproved);
      await click('header [data-ui-language=en]');
      await direct(/Full-frame 9:16/u);
    }
    // Synthetic original with bright stripes at both edges. Sampling the
    // displayed PNG detects both cropping and blurred side fill.
    const file=join(root,width+'.png');
    execFileSync('ffmpeg',['-nostdin','-n','-v','error','-f','lavfi','-i',
      'color=black:s='+width+'x'+height+',drawbox=x=0:y=0:w=36:h=ih:color=red:t=fill,drawbox=x=iw-36:y=0:w=36:h=ih:color=lime:t=fill',
      '-frames:v','1',file],{windowsHide:true});
    const previous=(await draft()).anchorCandidate;
    await (await page.$('#anchor')).uploadFile(file);
    await show('#anchor-delivery-image');
    const preview=await page.$eval('#anchor-delivery-image',img=>{
      const canvas=document.createElement('canvas');
      const w=canvas.width=img.naturalWidth,h=canvas.height=img.naturalHeight;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      return [w,h,ctx.getImageData(5,h/2,1,1).data[0],ctx.getImageData(w-5,h/2,1,1).data[1]];
    });
    assert.deepEqual(preview.slice(0,2),mobile?[720,1280]:[1280,720]);
    assert(preview[2]>220&&preview[3]>220,'Both original edges must be visible');
    await page.waitForFunction(async (path,old)=>{
      const {draft}=await (await fetch(path)).json();
      return draft.anchorCandidate&&draft.anchorCandidate!==old&&!draft.anchorApproved;
    },{},path,previous);
    const {anchorCandidate}=await draft();
    await click('#use-anchor');
    await page.waitForFunction(async (path,asset,aspect)=>{
      const {draft}=await (await fetch(path)).json();
      return draft.anchor===asset&&draft.anchorApproved&&draft.nativeAspect===aspect&&!draft.anchorCandidate;
    },{},path,anchorCandidate,aspect);
    const approved=await draft();
    assert.equal(approved.anchorSize,width+'×'+height);
    if(!mobile)wideAsset=approved.anchor;
    assert.equal(approved.anchorApprovedMethod,'import');
    assert(!('wideCropTop' in approved));
    await direct(mobile?/Full-frame 9:16/u:/16:9.*满幅/u);
  }
  return wideAsset;
}

async function checkBackdropPicker({page,click,show,writes,base}){
  const projectUrl=page.url();
  const chosen='#backdrop-grid button[aria-pressed=true]';
  const labels=()=>page.$$eval(chosen,nodes=>nodes.map(n=>n.textContent));
  await click('[data-workspace=materials]');
  await show(chosen);
  assert.deepEqual(await labels(),['明亮书房']);
  // A lazy image can be in the DOM before the browser has requested it.
  // Exercise the real picker and wait for the loads before calling decode().
  await page.$eval('#backdrop-grid',grid=>grid.scrollIntoView({block:'center'}));
  await page.waitForFunction(()=>{
    const photos=[...document.querySelectorAll('#backdrop-grid img')];
    return photos.length===6&&photos.every(i=>i.complete);
  },{timeout:10000});
  assert.equal(await page.$$eval('#backdrop-grid img',async imgs=>{
    for(const img of imgs)if(!img.naturalWidth)throw Error('Backdrop failed to load: '+img.src);
    await Promise.all(imgs.map(i=>i.decode()));
    return imgs.filter(i=>i.naturalWidth*3===i.naturalHeight*4&&i.naturalHeight>=768).length;
  }),6);
  assert.equal(await page.$$eval('#backdrop-grid .desk-tag',nodes=>nodes.length),3);
  const hint=()=>page.$eval('#backdrop-hint',e=>e.textContent);
  const framing=()=>page.$eval('#anchor-framing-hint',e=>e.textContent);
  await click('[data-backdrop=creator]');
  assert.match(await hint(),/坐姿半身.*估算.*麦克风/);
  assert.doesNotMatch(await hint(),/桌沿/);
  assert.equal(await page.$eval('#anchorShot',e=>e.value),'half');
  assert.match(await framing(),/半身/);
  await page.select('#anchorShot','medium');
  assert.match(await framing(),/兼顾面部和上身/);
  await click('header [data-ui-language=en]');
  assert.match(await hint(),/estimated mouth position/);
  assert.match(await framing(),/default framing/);
  assert.equal(await page.$eval('[data-backdrop=creator] .desk-tag',e=>e.textContent),'Mic');
  await page.select('#anchorMethod','h3');
  assert.match(await hint(),/does not position a separate microphone/);
  await click('header [data-ui-language=zh]');
  assert.match(await hint(),/场景参考.*不会.*麦克风/);
  await page.select('#anchorMethod','cutout');
  await click('[data-backdrop=reading]');
  assert.match(await hint(),/桌沿/);
  assert.doesNotMatch(await hint(),/麦克风/);
  await click('[data-backdrop=news]');
  assert.match(await framing(),/65–75%/);
  await click('header [data-ui-language=en]');
  assert.deepEqual(await labels(),['Newsroom']);
  await page.select('#backgroundMode','upload');
  assert.equal(await page.$eval('#background-library',e=>e.hidden),true);
  assert.equal(await page.$('#background-state img'),null);
  await page.select('#backgroundMode','library');
  assert.deepEqual(await labels(),['Newsroom']);
  assert(!writes.includes('/api/backdrops'));

  // A local image stands in for a photo. Intercept every model submission;
  // the browser still registers the selected WebP with the isolated Studio.
  const submissions=[],checks=[];
  let oldConfig,imagesReady=false;
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const path=new URL(r.url()).pathname;
    if(path==='/api/config'&&oldConfig)return r.respond({status:200,contentType:'application/json',body:JSON.stringify(oldConfig)});
    if(path==='/api/preflight'){
      checks.push(new URL(r.url()).searchParams.get('scope'));
      return r.respond({status:200,contentType:'application/json',body:JSON.stringify({
        video:{status:'api-verified'},tailVideo:{status:'api-verified'},motionVideo:{status:'api-verified'},
        image:{status:'api-verified'},sceneAnchor:{status:imagesReady?'api-verified':'incomplete'},background:{status:'unverified'},
        imageSetup:{models:[{path:'vae/test-vae.safetensors',bytes:1168505312,status:imagesReady?'listed':'not-listed'}]}
      })});
    }
    if(path==='/api/jobs'&&r.method()==='POST'){
      submissions.push(JSON.parse(r.postData()));
      return r.respond({status:409,contentType:'application/json',body:JSON.stringify({errorId:'errors.busy'})});
    }
    return r.continue();
  });
  await (await page.$('#photo')).uploadFile(join(import.meta.dirname,'dist','backdrops','study.webp'));
  await page.waitForSelector('#photo-state img');
  await click('#consent');
  const get=sel=>page.$eval(sel,e=>e.value);
  const activate=async()=>{
    await click('#body-options summary');await click('#body-needed');await click('#body-enable');await show('#body-active');
    assert.equal(await get('#anchorMethod'),'h3');assert.equal(await get('#anchorShot'),'half');
  };
  await show('#body-options');
  assert.equal(await page.$eval('#body-options',e=>e.open),false);
  await click('#body-options summary');
  assert(await page.$eval('#body-local',e=>e.hidden));
  assert.match(await get('#body-prompt'),/cloud processing.*one pass.*16:9.*1536×864/u);
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:s=>{window.copied=s;}}}));
  await click('#body-copy');
  assert.equal(await page.evaluate(()=>window.copied),await get('#body-prompt'));
  assert.doesNotMatch(await get('#body-prompt'),/a-[a-f0-9]{16}|assets\/|study\.webp|[A-Z]:\\/u);
  await click('header [data-ui-language=zh]');
  assert.match(await get('#body-prompt'),/授权.*云端.*原照.*一次性.*16:9.*1536×864/u);
  await click('#body-needed');await click('#body-enable');await show('#body-active');
  assert.match(await page.$eval('#body-active',e=>e.textContent),/已启用/);
  await click('#body-cancel');
  assert.equal(await get('#anchorMethod'),'cutout');assert.equal(await get('#anchorShot'),'medium');
  await click('header [data-ui-language=en]');
  await activate();
  await click('#anchor-tab-existing');await click('#anchor-tab-make');
  assert.equal(await get('#anchorMethod'),'cutout');
  assert.equal(checks.length,0);assert.equal(submissions.length,0);
  await page.select('#anchorMethod','h3');
  assert.equal(checks.length,0);
  await click('#new-anchor');
  await page.waitForFunction(()=>document.querySelector('#anchor-wait-slot .still-note').textContent.includes('optional H3 Image'));
  await click('header [data-ui-language=zh]');
  assert.match(await page.$eval('#anchor-wait-slot .still-note',e=>e.textContent),/可选的 H3 Image/u);
  assert.deepEqual(checks,['sceneAnchor']);
  await click('#anchor-wait-slot .image-setup-action');
  await show('#h3-copy');
  assert.equal(await page.$eval('#h3-alternative',e=>e.textContent),'跳过安装，给原照片换背景');
  assert.match(await page.$eval('#h3-alternative-hint',e=>e.textContent),/保留原照片中的人物.*合成定妆照草稿/u);
  assert.match(await page.$eval('#h3-status',e=>e.textContent),/1\.17 GB/);
  await click('#h3-view');
  assert.match(await page.$eval('#image-setup textarea',e=>e.value),/IncludeH3Image/);
  await click('#h3-alternative');
  assert.equal(await page.$eval('#anchorMethod',e=>e.value),'cutout');
  assert.equal(await page.$eval('#backgroundMode',e=>e.value),'library');
  assert(!writes.includes('/api/backdrops'));
  assert.equal(submissions.length,0);
  await page.select('#anchorMethod','cutout');
  await click('[data-backdrop=desk]');
  await click('header [data-ui-language=en]');
  assert.match(await page.$eval('#backdrop-hint',e=>e.textContent),/seated, waist-up/);
  await click('header [data-ui-language=zh]');
  await click('#new-anchor');
  await page.waitForFunction(()=>!document.querySelector('#new-anchor').disabled);
  assert.match(await page.$eval('#anchor-wait-slot .still-note',e=>e.textContent),/已有任务正在运行/);
  assert.deepEqual(checks,['sceneAnchor','stills']);
  assert.equal(submissions.length,1);
  const first=submissions[0];
  assert.equal(first.anchorMethod,'cutout');
  assert.equal(first.framing.aspect,'16:9');
  assert.equal(first.framing.target,'lecture');
  assert.equal(first.plan.stage,'studio');
  assert.equal(first.plan.backdropId,'desk');
  assert.equal(first.plan.backgroundUpload,'');
  assert.match(first.background,/^a-[a-f0-9]{16}\.webp$/);
  assert.equal(writes.filter(p=>p==='/api/backdrops').length,1);
  await page.select('#backgroundMode','generated');
  await page.type('#backgroundBrief','daylight');
  await click('#new-background');
  await page.waitForFunction(()=>document.querySelector('#background-wait-slot .still-note').textContent.includes('检查 ComfyUI'));
  assert.equal(checks.at(-1),'background');
  await click('#h3-setup');
  await show('#h3-check');
  assert.match(await page.$eval('#h3-status',e=>e.textContent),/检查连接/);
  await click('#h3-alternative');
  assert.equal(await page.$eval('#backgroundMode',e=>e.value),'library');
  assert.equal(await page.$eval('#backgroundBrief',e=>e.value),'daylight');
  await click('header [data-ui-language=en]');
  await page.select('#anchorMethod','h3');
  await click('#h3-setup');
  await show('#h3-copy');
  assert.equal(await page.$eval('#h3-alternative',e=>e.textContent),'Skip setup and change the background');
  assert.match(await page.$eval('#h3-alternative-hint',e=>e.textContent),/Keep the person.*Composite reference draft/);
  imagesReady=true;
  await click('#h3-check');
  await page.waitForSelector('#h3-status[data-state=ready]');
  assert.equal(await page.$('#h3-copy'),null);
  assert.equal(await page.$('#h3-alternative-hint'),null);
  await click('#h3-return');
  await click('header [data-ui-language=zh]');
  assert.equal(submissions.length,1);
  imagesReady=false;
  assert.equal(submissions.length,1);
  // A verified single-image route is unaffected by missing multi-image support.
  await page.select('#backgroundMode','preset');
  await page.select('#anchorMethod','h3');
  await page.select('#draftStage','green');
  await click('#new-anchor');
  await page.waitForFunction(()=>!document.querySelector('#new-anchor').disabled);
  assert.deepEqual(checks,['sceneAnchor','stills','background','stills','stills','stills','image']);
  assert.equal(submissions.length,2);
  assert.equal(submissions[1].anchorMethod,'h3');
  assert.equal(submissions[1].plan.stage,'green');
  assert(!submissions[1].background);
  assert(submissions.every(s=>!Object.hasOwn(s,'extendBody')));
  await page.select('#anchorMethod','cutout');await activate();
  assert.equal(submissions.length,2);
  await click('#new-anchor');
  await page.waitForFunction(()=>!document.querySelector('#new-anchor').disabled);
  assert.equal(submissions.length,3);
  assert.equal(submissions[2].anchorMethod,'h3');
  assert.equal(submissions[2].framing.shot,'half');
  assert.equal(submissions[2].framing.aspect,'16:9');
  assert.equal(submissions[2].extendBody,true);
  assert.equal(submissions[2].photo,first.photo);
  const persisted=await (await fetch(base+'/api/projects/'+new URL(projectUrl).searchParams.get('project'))).json();
  assert.equal(persisted.draft.anchorMethod,'cutout');
  assert.equal(persisted.draft.anchorFraming.shot,'medium');
  assert(!Object.hasOwn(persisted.draft,'extendBody'));
  const before=await page.$eval('#photo-state img',e=>e.src);
  await (await page.$('#photo')).uploadFile(join(import.meta.dirname,'dist','backdrops','news.webp'));
  await page.waitForFunction(src=>document.querySelector('#photo-state img')?.src!==src,{},before);
  assert.equal(await get('#anchorMethod'),'cutout');
  assert.equal(await page.$eval('#body-needed',e=>e.checked),false);
  await activate();await page.select('#anchorMethod','cutout');await page.select('#anchorMethod','h3');
  await click('#new-anchor');await page.waitForFunction(()=>!document.querySelector('#new-anchor').disabled);
  assert.equal(submissions.length,4);
  assert(!Object.hasOwn(submissions[3],'extendBody'));
  assert.equal(submissions[3].framing.shot,'medium');
  assert.equal(writes.filter(p=>p==='/api/backdrops').length,1);
  await page.goto(base);
  await show('#project-new');
  await page.waitForFunction(()=>typeof document.querySelector('#preflight')?.onclick==='function');
  await click('#preflight');
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('视频工作流已匹配')).catch(async error=>{
    throw Error('Compatibility check: '+await page.$eval('#message',e=>e.textContent)+' · '+checks.join(', '),{cause:error});
  });
  assert.doesNotMatch(await page.$eval('#message',e=>e.textContent),/H3 Image/);
  assert.equal(await page.$eval('#message',e=>e.classList.contains('error')),false);
  await click('header [data-ui-language=en]');
  assert.match(await page.$eval('#message',e=>e.textContent),/Video workflows matched/);
  assert.doesNotMatch(await page.$eval('#message',e=>e.textContent),/H3 Image/);
  await click('#health');
  await click('#service-image');
  await show('#h3-copy');
  assert.match(await page.$eval('#h3-title',e=>e.textContent),/Set up H3 Image/);
  assert.equal(await page.$('#h3-alternative'),null);
  assert.equal(await page.$('#h3-alternative-hint'),null);
  await click('#h3-close');
  await click('#service-close');

  // A server left running across the upgrade must not use old masks with new WebPs.
  oldConfig=await (await fetch(base+'/api/config')).json();
  delete oldConfig.deskRig;
  delete oldConfig.bodyExtension;
  await page.goto(projectUrl);
  await click('[data-workspace=materials]');
  await show('#anchorMethod');
  await page.select('#anchorMethod','cutout');
  await page.select('#backgroundMode','library');
  await click('#body-options summary');await click('#body-needed');await show('#body-upgrade');
  assert.equal(await page.$eval('#body-enable',e=>e.hidden),true);
  assert.match(await page.$eval('#body-upgrade',e=>e.textContent),/Restart/u);
  const disabled=()=>page.$eval('#new-anchor',e=>e.disabled);
  for(const id of ['creator','reading','desk']){
    await click('[data-backdrop='+id+']');
    assert.match(await hint(),/Restart Studio/);
    assert.equal(await disabled(),true);
  }
  await click('header [data-ui-language=zh]');
  assert.match(await hint(),/重启工作室/);
  await page.select('#anchorMethod','h3');
  assert.equal(await disabled(),false);
  await click('[data-backdrop=news]');
  await page.select('#anchorMethod','cutout');
  assert.equal(await disabled(),false);
  assert.doesNotMatch(await hint(),/重启工作室/);
  oldConfig=undefined; // Remaining scenarios exercise the current server.
}
