import assert from 'node:assert/strict';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,readdir,mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {openProjectStore} from './project-store.mjs';
import {PROFILE} from './profile.mjs';
import {studioVersions} from './studio-versions.mjs';

const draft={profile:PROFILE.id,mode:'talk',title:'Intact',stage:'studio',scenes:[{text:'Hello.',layout:'host',language:'en',motion:'steady'}]};
const temporary=()=>mkdtemp(join(tmpdir(),'studio-project-qa-'));
test('one broken project cannot hide valid cards or trigger a write to another project',async()=>{
  const dir=await temporary(),store=await openProjectStore(dir,PROFILE.id);
  const good=await store.create({type:'free',draft});
  const broken=['{',JSON.stringify({...good,updated:null}),JSON.stringify(good)];
  for(const [index,raw] of broken.entries()){
    const id='p-'+String(index).padStart(24,'0'),path=join(dir,id+'.json');
    await writeFile(path,raw);
    await assert.rejects(store.archive(id,true),err=>err.uiId==='project.unreadable');
    assert.equal(await readFile(path,'utf8'),raw);
  }
  const cards=await store.list();
  assert.equal(cards[0].id,good.id);
  assert.equal(cards.filter(c=>c.unavailable).length,broken.length);
  assert.deepEqual(await store.read(good.id),good);
  await assert.rejects(store.create({type:'free',draft},async()=>{throw Error('prepare failed');}),/prepare failed/u);
  assert.equal((await store.list()).length,cards.length);
  const copy=await store.create({type:'free',draft},async(editor,id)=>({...editor,title:id}));
  assert.equal((await store.read(copy.id)).draft.title,copy.id);
});

test('two tabs adopting finished revisions write in order, with failures isolated',async()=>{
  const root=await temporary(),pid='p-'+'1'.repeat(24),job='j-'+'2'.repeat(16),id='v-'+'3'.repeat(16);
  const dir=join(root,'studio-versions',pid,job),rev=join(dir,id);
  await mkdir(rev,{recursive:true});
  await writeFile(join(rev,'revision.json'),JSON.stringify({id,mode:'full',status:'done'}));
  await writeFile(join(rev,'final.mp4'),'placeholder');
  const library=studioVersions({root});
  const adopt=value=>library.adopt(pid,job,value);
  for(let i=0;i<10;i++){
    const expected=i%2?id:'original';
    await Promise.all([adopt(i%2?'original':id),assert.rejects(adopt('invalid')),adopt(expected)]);
    assert.equal(JSON.parse(await readFile(join(dir,'adopted.json'),'utf8')).id,expected);
  }
  assert.equal((await readdir(dir)).filter(name=>name.endsWith('.tmp')).length,0);
});

test('library recovers after disk repair; two editors retain distinct drafts on 409 in both locales',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:50000},async t=>{
  const root=await temporary(),dir=join(root,'projects'),store=await openProjectStore(dir,PROFILE.id);
  const good=await store.create({type:'free',draft}),damaged=await store.create({type:'free',draft:{...draft,title:'Recoverable'}});
  const path=join(dir,damaged.id+'.json');
  await writeFile(path,'{');
  const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url))],{
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1'},
    windowsHide:true,stdio:['ignore','pipe','pipe']});
  const exited=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await exited;});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const address=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<100&&!address.test(log)&&child.exitCode===null;i++)await delay(50);
  assert.match(log,address);
  const base=address.exec(log)[1],endpoint=base+'/api/projects/'+good.id;
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  t.after(()=>closeManaged(browser));
  const a=await browser.newPage(),b=await browser.newPage();
  for(const page of [a,b]){
    page.setDefaultTimeout(5000);
    page.on('pageerror',error=>t.diagnostic(error.message));
  }
  await a.bringToFront();
  const switchLanguage=(page,language)=>page.click('header [data-ui-language="'+language+'"]');
  await a.goto(base);
  const warning='#project-list .project-card .error';
  await a.waitForSelector(warning);
  assert.equal(await a.$$eval('.project-card',cards=>cards.length),2);
  await switchLanguage(a,'en');
  assert.match(await a.$eval(warning,e=>e.textContent),/restore it from a backup/u);
  await switchLanguage(a,'zh');
  assert.match(await a.$eval(warning,e=>e.textContent),/项目文件无法读取/u);
  await writeFile(path,JSON.stringify(damaged));
  await a.$eval(warning,e=>e.closest('article').querySelector('button').click());
  await a.waitForFunction(()=>document.querySelector('#project-list')?.textContent.includes('Recoverable'),{polling:'mutation'});
  const dialogue='#scenes textarea[data-key="text"]';
  const edit=(page,value)=>page.$eval(dialogue,(e,value)=>{e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));},value);
  const journal=page=>page.evaluate(id=>Object.keys(localStorage).filter(k=>k.startsWith('avatar-studio-recovery-v1:'+id+':tab:')).map(k=>JSON.parse(localStorage[k]).draft.scenes[0].text),good.id);
  for(const page of [a,b]){await page.bringToFront();await page.goto(base+'/?project='+good.id);await page.waitForSelector(dialogue);}
  let release;
  await b.setRequestInterception(true);
  b.on('request',req=>{
    if(!release&&req.url()===endpoint&&req.method()==='POST')release=()=>req.continue();
    else void req.continue();
  });
  await edit(b,'Draft B');
  for(let i=0;i<60&&!release;i++)await delay(50);
  assert(release);
  await a.bringToFront();
  const saved=a.waitForResponse(res=>res.url()===endpoint&&res.request().method()==='POST');
  await edit(a,'Draft A');assert.deepEqual((await journal(a)).sort(),['Draft A','Draft B']);
  assert.equal((await saved).status(),200);
  await a.waitForFunction(()=>document.querySelector('#project-save-state')?.textContent.includes('已保存到本机'),{polling:'mutation'});
  assert.deepEqual(await journal(b),['Draft B']);
  await b.bringToFront();await release();
  const recovery='#project-save-recovery:not([hidden])';
  await b.waitForSelector(recovery);
  const status=()=>b.$eval('#project-save-state',e=>e.textContent);
  assert.match(await status(),/另一窗口/u);
  await switchLanguage(b,'en');assert.match(await status(),/Another window/u);
  const download=()=>b.$eval(recovery,async button=>{
    let data;const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
    try{
      URL.createObjectURL=blob=>{data=blob;return 'blob:test';};
      HTMLAnchorElement.prototype.click=()=>{};button.click();
      return JSON.parse(await data.text());
    }finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
  });
  const snapshot=await download();
  assert.equal(snapshot.sourceProjectId,good.id);assert.equal(snapshot.scenes[0].text,'Draft B');
  assert.equal((await store.read(good.id)).draft.scenes[0].text,'Draft A');
  await b.reload();await b.waitForSelector(recovery);
  assert.equal((await download()).scenes[0].text,'Draft B');
  assert.equal(await b.$eval(dialogue,e=>e.value),'Draft A');
  // Interrupted edits from this tab auto-resume only while the disk revision matches.
  await a.bringToFront();
  await a.setRequestInterception(true);
  let interrupted=false;
  a.on('request',req=>{
    if(!interrupted&&req.method()==='POST'&&req.url()===endpoint){interrupted=true;void req.abort();return;}
    void req.continue();
  });
  await edit(a,'Draft A restored');await a.waitForSelector(recovery);
  await a.reload();await a.waitForSelector(dialogue);
  assert.equal(await a.$eval(dialogue,e=>e.value),'Draft A restored');
  await a.waitForFunction(()=>document.querySelector('#project-save-state')?.textContent.includes('Saved locally'),{polling:'mutation'});
  assert.equal((await store.read(good.id)).draft.scenes[0].text,'Draft A restored');
  assert.deepEqual(await journal(a),['Draft B']);
});
