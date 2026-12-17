import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,mkdtemp,readFile,readdir,writeFile,symlink} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {openProjectStore} from './project-store.mjs';
import {PROFILE} from './profile.mjs';
import {storageAnalysis} from './storage-analysis.mjs';
import {presentationSources} from './presentation-source.mjs';
import {editorJobIds} from './dist/project-types.js';

const temp=()=>mkdtemp(join(tmpdir(),'avatar-checkpoints-'));
const draft=(text='Before',extra={})=>({title:'Local project',profile:PROFILE.id,mode:'talk',stage:'studio',consent:true,
  scenes:[{text,layout:'host',motion:'steady',language:'en'}],...extra});
const err=key=>e=>e.historyCode===key;
const asset=(n,ext='wav')=>'a-'+n.toString().repeat(16)+'.'+ext;
const created=async()=>{
  const root=await temp(),dir=join(root,'projects'),store=await openProjectStore(dir,PROFILE.id);
  return {root,dir,store};
};

test('version history: drafts, major edits, diffs, safety copy, restore and stale/concurrent saves',async()=>{
  const {dir,store}=await created();
  const {id}=await store.create({type:'manuscript',draft:draft()});
  const history=(action,rev,extra={})=>store.history(id,{action,rev,...extra});
  await store.save(id,{rev:1,draft:draft('First autosave')});
  assert.equal((await history('list',2)).total,0);
  const first=await history('save',2,{label:'Approved chapter'});
  assert.equal((await store.read(id)).rev,2);
  const before=draft('Last keystroke before split');
  const after=draft('First autosave',{title:'A change',scenes:[{text:'First autosave'},{text:'Second'}]});
  await store.save(id,{rev:2,draft:after,backup:before});
  const listing=await history('list',3);
  assert.equal(listing.total,2);
  const edited=listing.items.find(v=>v.kind==='edit'),manual=listing.items.find(v=>v.kind==='manual');
  assert.equal(manual.id,first.id);assert.equal(manual.label,'Approved chapter');
  assert(!JSON.stringify(listing).includes('Last keystroke'));
  assert(edited.diff.changed.includes('title'));
  assert.deepEqual(edited.diff.scenes.map(s=>s.fields),[['speech','visuals','action'],['removed']]);
  const compared=await history('list',3,{compare:first.id});
  assert.deepEqual(compared.items.find(s=>s.id===edited.id).diff.scenes,[{n:1,fields:['speech']}]);
  const apply={action:'restore',rev:3,snapshot:edited.id,confirmed:true};
  await assert.rejects(store.history(id,{...apply,confirmed:false}),err('invalid'));
  await assert.rejects(store.history(id,apply,{busy:()=>true}),err('busy'));
  await assert.rejects(store.history(id,{...apply,snapshot:'../history'}),err('invalid'));
  const [result,racing]=await Promise.allSettled([store.history(id,apply),store.save(id,{rev:3,draft:draft('Race')})]);
  assert.equal(result.status,'fulfilled');assert.equal(racing.reason.http,409);
  const reopened=await openProjectStore(dir,PROFILE.id),v=await reopened.read(id);
  assert.equal(v.draft.scenes[0].text,before.scenes[0].text);
  assert.equal(v.draft.consent,false);
  await assert.rejects(store.history(id,apply),err('stale'));
  await store.history(id,{...apply,rev:4,snapshot:result.value.safety});
  assert.equal((await store.read(id)).draft.scenes.length,2);
  await store.archive(id,true);await assert.rejects(history('save',6),err('stale'));
});

test('branches never inherit running work or consent; only completed owned takes survive an in-place restore',async()=>{
  const {store,dir}=await created(),job='j-'+'a'.repeat(16),alien='j-'+'b'.repeat(16);
  const source=draft('Sample',{voiceBatch:{id:job},anchorCandidateJob:job,stillTasks:{voice:{id:job}},
    backgroundCandidate:{id:job,asset:asset(1,'png')},audioKey:'safe',
    scenes:[{text:'Clip',timelineTake:{id:job},voicePending:{id:job},token:'secret-token',voiceDrafts:[{asset:asset(2)}]},
      {text:'Old',timelineTake:{id:alien}},{text:'Other',timelineTake:{id:job,basis:{id:alien}}}]});
  const original=await store.create({type:'free',draft:source}),{id}=original;
  const snapshot=(await store.history(id,{rev:1,action:'save'})).id;
  const input={action:'branch',rev:1,snapshot,confirmed:true};
  const copy=await store.read((await store.history(id,input)).id);
  assert.equal(copy.draft.consent,false);assert.deepEqual(editorJobIds(copy.draft),[]);
  assert.equal(copy.draft.scenes[0].voiceDrafts[0].asset,asset(2));
  assert(!JSON.stringify(copy).includes('secret-token'));
  assert.deepEqual(await store.read(id),original);
  const file=join(dir,'history',id,snapshot+'.gz');
  await mkdir(join(dir,'history',copy.id));
  const foreign=join(dir,'history',copy.id,snapshot+'.gz');
  await writeFile(foreign,await readFile(file));
  await assert.rejects(store.history(copy.id,input),err('invalid'));
  await store.history(id,{...input,action:'restore'},{statusFile:async key=>({id:key,status:'done',projectId:key===job?id:copy.id})});
  const restored=await store.read(id);
  assert.deepEqual(editorJobIds(restored.draft),[job]);assert(!restored.draft.scenes[2].timelineTake);
  await writeFile(file,'corrupt');
  assert((await store.history(id,{rev:2,action:'list'})).items.some(v=>v.unavailable));
  await assert.rejects(store.history(id,{...input,action:'restore',rev:2}));
  assert.deepEqual(await store.read(id),restored);
});

test('version pagination keeps the comparison target across pages and ignores malformed or foreign keys',async()=>{
  const {store}=await created(),{id}=await store.create({type:'free',draft:draft()});
  const first=await store.history(id,{action:'save',rev:1});
  await store.save(id,{rev:1,draft:draft('Second draft')});
  for(let i=0;i<11;i++)await store.history(id,{action:'save',rev:2,label:String(i)});
  const input={action:'list',rev:2,compare:first.id};
  const one=await store.history(id,input),two=await store.history(id,{...input,offset:one.pageSize});
  assert.equal(one.total,12);assert.equal(one.items.length,10);assert.equal(two.items.length,2);
  const all=[...one.items,...two.items];
  assert.equal(new Set(all.map(v=>v.id)).size,12);
  assert.deepEqual(all.filter(v=>!v.diff.scenes.length).map(v=>v.id),[first.id]);
  await assert.rejects(store.history(id,{...input,offset:-1}),err('invalid'));
  await assert.rejects(store.history(id,{...input,compare:'../../other'}),err('invalid'));
});

test('presentation history respects the mode lock; a fork owns a new deck and cannot cross project references',async()=>{
  const {store,root}=await created();
  const decks=await presentationSources(root),deckId='deck-'+'3'.repeat(20);
  const {id}=await store.create({type:'presentation',draft:draft()});
  await mkdir(join(root,'assets'));await mkdir(join(root,'decks',deckId));
  const page=asset(1,'png');
  await writeFile(join(root,'assets',page),'page');
  await writeFile(join(root,'decks',deckId,'deck.json'),JSON.stringify({id:deckId,projectId:id,pages:[{asset:page}]}));
  const presentation={mode:'slides',deckId},deckWork={deckId,preview:{...presentation},previewKey:JSON.stringify([deckId])};
  await store.save(id,{rev:1,draft:draft('Slide',{presentation,deckWork})});
  const history=(action,extra={})=>store.history(id,{action,rev:2,...extra},{decks});
  const old=(await history('list')).items[0];
  assert(old.locked);
  await assert.rejects(history('restore',{snapshot:old.id,confirmed:true}),err('locked'));
  const snapshot=(await history('save')).id;
  const fork=await history('branch',{snapshot,confirmed:true});
  const copy=(await store.read(fork.id)).draft,next=copy.presentation.deckId;
  assert.notEqual(next,deckId);assert.equal(copy.deckWork.preview.deckId,next);
  assert.equal(JSON.parse(copy.deckWork.previewKey)[0],next);
  assert.equal((await decks.read(next,fork.id)).projectId,fork.id);
  await assert.rejects(decks.read(next,id));
  assert.equal((await decks.read(deckId,id)).projectId,id);
});

test('storage review respects draft history, archived and shared sources, byte duplicates and old take selections, with no writes',async()=>{
  const {store,root}=await created(),assets=join(root,'assets'),job='j-'+'a'.repeat(16),dir=join(root,'jobs',job);
  await mkdir(assets);await mkdir(dir,{recursive:true});
  for(const n of [1,2,3,4,5,6])await writeFile(join(assets,asset(n)),n===6?'1':String(n));
  const a=await store.create({type:'free',draft:draft('First',{voiceRef:asset(1),photo:asset(2)})});
  await store.history(a.id,{action:'save',rev:1});
  await store.save(a.id,{rev:1,draft:draft('Later',{scenes:[{audio:asset(3),voiceDrafts:[{asset:asset(3)},{asset:asset(4)}]}]})});
  const b=await store.create({type:'free',draft:draft('Two',{voiceRef:asset(1),photo:asset(5)})});
  await store.archive(b.id,true);
  await writeFile(join(dir,'project.json'),JSON.stringify({projectId:a.id}));
  await writeFile(join(dir,'status.json'),JSON.stringify({id:job,status:'done',quality:{
    rows:{'01':{selected:3,attempts:[{n:1},{n:2},{n:3}]}},revisions:[{selections:{'01':1}}]}}));
  for(const f of ['take-01.mp4','take-01-a02.mp4','take-01-a03.mp4','scene-01-a02-raw.mp4'])await writeFile(join(dir,f),'selected?');
  const before=await readdir(root,{recursive:true});
  const result=await storageAnalysis(root);assert.equal(result.partial,false);
  const g=result.groups;
  for(const key of ['checkpoints','shared','archived','unmatched','voices','duplicates'])assert.equal(g[key].files,1,key);
  assert.equal(g.alternates.files,2);assert.equal(g.alternates.bytes,18);
  assert(!JSON.stringify(result).includes(assets));assert.deepEqual(await readdir(root,{recursive:true}),before);
  await writeFile(join(root,'projects',a.id+'.json'),'{');
  const broken=await storageAnalysis(root);assert(broken.partial);assert.equal(broken.groups.unmatched,null);
});

test('checkpoint and storage traversal reject a linked history directory without writing to its target',async t=>{
  const {dir,store,root}=await created(),outside=await temp();
  const {id}=await store.create({type:'free',draft:draft()});
  try{await symlink(outside,join(dir,'history'),process.platform==='win32'?'junction':'dir');}
  catch(e){if(e.code==='EPERM')return t.skip('links unavailable');throw e;}
  await assert.rejects(store.history(id,{action:'save',rev:1}));
  assert((await storageAnalysis(root)).partial);
  assert.deepEqual(await readdir(outside),[]);
});

test('web editor: autosave, checkpoint, compare, restore, branch and read-only storage review in both languages',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:50000},async t=>{
  const {root,store}=await created(),{id}=await store.create({type:'free',draft:draft()});
  const child=spawn(process.execPath,['server.mjs'],{
    cwd:import.meta.dirname,windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:root,AVATAR_COMFY_URL:'http://127.0.0.1:1'}
  });
  const end=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null)child.kill();await end;});
  let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
  const address=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
  for(let i=0;i<140&&!address.test(log)&&child.exitCode===null;i++)await delay(50);
  assert.match(log,address);
  const base=address.exec(log)[1];
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),errors=[];
  // Navigation is visible before the initial queue request has finished.
  // Exercise the click during a read instead of increasing the UI timeout.
  await page.evaluateOnNewDocument(()=>{
    const baseFetch=window.fetch;
    window.fetch=async(...args)=>{
      if(String(args[0]).endsWith('/api/operations')&&String(args[1]?.body).includes('"catalog"'))
        await new Promise(done=>setTimeout(done,400));
      return baseFetch(...args);
    };
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>void d.accept());
  page.setDefaultTimeout(6500);
  const dialog='#draft-history-dialog',entry='#draft-history',line='#scenes textarea[data-key=text]';
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const close=()=>click(dialog+' .section-head button');
  const has=(selector,text)=>page.waitForFunction((s,expected)=>document.querySelector(s)?.textContent.includes(expected),{},selector,text);
  await page.goto(base+'/?project='+id);
  await click('header [data-ui-language="zh"]');
  await click(entry);
  await has(dialog,'尚无版本');
  await page.type('#draft-history-name','Review 1');
  await click('#draft-history-save');
  await has(dialog,'当前版本已保存');
  await close();
  await page.$eval(line,el=>{el.value='After';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await has(entry,'r2');
  await click('header [data-ui-language="en"]');
  await click(entry);
  await has(dialog,'Changed scene positions');
  await click(dialog+' [data-history=restore]');
  await page.waitForFunction(s=>document.querySelector(s)?.value==='Before',{},line);
  assert.equal((await store.read(id)).draft.consent,false);
  await click(entry);await has(dialog,'Before restore');
  await click(dialog+' [data-history=branch]');
  await page.waitForFunction(id=>new URL(location.href).searchParams.get('project')!==id,{},id);
  const branch=new URL(page.url()).searchParams.get('project');
  assert.equal((await store.read(branch)).draft.consent,false);
  assert.equal((await store.read(id)).draft.scenes[0].text,'Before');
  for(const [lang,text] of [['en','Draft versions · compressed'],['zh','草稿版本 · 压缩后']]){
    await click('header [data-ui-language="'+lang+'"]');
    await click('#operations-open');
    await click('#operations-dialog [aria-pressed]:nth-child(3)');
    await click('#storage-review');
    await has('#storage-review-result',text);
    await click('#operations-dialog .section-head button');
  }
  assert.deepEqual(errors,[]);
});
