// Local, opt-in production queue. Persist an intent before submitting it. An
// interrupted submission is *never* replayed, even if we didn't get a job ID.
import {randomBytes,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,readdir,readFile,lstat,writeFile,rename,unlink,copyFile,constants,realpath} from 'node:fs/promises';
import {basename,join} from 'node:path';
import {normalizePlan} from './profile.mjs';
import {PROJECT_ID} from './dist/project-types.js';
import {hasApprovedAudio,sceneWithoutVoiceReview} from './dist/audio-review.js';
import {verticalAnchorIssue} from './dist/presentation-options.js';
import {storageAnalysis} from './storage-analysis.mjs';

const jobId=/^j-[a-f0-9]{16}$/u, opId=/^q-[a-f0-9]{24}$/u;
const token=()=>randomBytes(12).toString('hex');
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pending=new Set(['waiting','held','dispatch','running','uncertain']);
const final=new Set(['done','review','error','cancelled','changed','checked','blocked']);
const safeTime=n=>Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
const issue=(key,title='')=>({issue:key,title});
function serial(){
  let tail=Promise.resolve();
  return fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
}
function validRow(item){
  return item&&opId.test(item.id)&&PROJECT_ID.test(item.projectId)&&Number.isSafeInteger(item.rev)&&item.rev>0&&
    safeTime(item.at)&&safeTime(item.created)&&typeof item.title==='string'&&item.title.length<=60&&
    /^[a-f0-9]{64}$/u.test(item.hash)&&/^[a-f0-9-]{36}$/u.test(item.batch)&&
    (pending.has(item.state)||final.has(item.state))&&(!item.job||jobId.test(item.job))&&
    (item.state!=='running'||item.job);
}

// Derive the same full-take recipe as the editor. A saved project is required;
// no unsaved draft, browser API keys or raw recipe is stored in the queue.
async function recipe(projects,id,rev){
  const owner=await projects.read(id).catch(()=>null);
  if(!owner||owner.archivedAt||owner.trashedAt||owner.rev!==rev)return issue('changed',owner?.draft?.title);
  const {deckWork,explainerDraft,...draft}=owner.draft;
  const fail=code=>issue(code,draft.title);
  if(draft.consent!==true)return fail('consent');
  if(!draft.scenes.length||draft.scenes.some(s=>!hasApprovedAudio(s)))return fail('audio');
  const plan={...draft,scenes:draft.scenes.map(sceneWithoutVoiceReview),voiceApproved:true};
  try{
    const checked=normalizePlan(plan);
    if((owner.type==='presentation'&&!checked.presentation)||(owner.type==='explainer'&&!checked.explainer))return fail('invalid');
    const fresh=checked.scenes.filter(s=>s.layout!=='board'&&!s.avatar).length;
    const board=checked.scenes.filter(s=>s.layout==='board').length;
    const needsModel=fresh>0;
    if(needsModel&&(!checked.anchorApproved||!checked.anchor||
      (checked.presentation?.mode==='vertical'&&verticalAnchorIssue(draft))))return fail('anchor');
    return {body:{kind:'full',projectId:id,plan},title:checked.title,hash:digest(checked),needsModel,
      counts:{fresh,board,reused:checked.scenes.length-fresh-board}};
  }catch{return fail('invalid');}
}

export async function openOperations({root,projects,enroll,statusFile,isBusy,isBackendIdle,isProjectBusy=()=>false,inspect,
  clock=Date.now,automatic=true}){
  const file=join(root,'operations-queue.json');
  let rows=[],broken=false,pumping=false,closed=false,timer=null,backend='';
  try{
    const info=await lstat(file);
    if(!info.isFile()||info.size>1024*1024)throw Error('queue');
    const data=JSON.parse(await readFile(file,'utf8'));
    if(data.version!==1||!Array.isArray(data.items)||!data.items.every(validRow)||
      new Set(data.items.map(i=>i.id)).size!==data.items.length)throw Error('queue');
    const pendingProjects=data.items.filter(r=>pending.has(r.state)).map(r=>r.projectId);
    if(new Set(pendingProjects).size!==pendingProjects.length)throw Error('queue');
    rows=data.items;
    for(const row of rows){
      if(row.state==='waiting')row.state='held';
      if(row.state==='dispatch'||row.state==='running')row.state='uncertain';
    }
  }catch(e){if(e.code!=='ENOENT')broken=true;}
  const write=serial(),cache=previewCache(root,clock,isBusy);
  const reserved=new Set();
  const hasPending=(projectId,except)=>reserved.has(projectId)||rows.some(r=>r.projectId===projectId&&r.id!==except&&pending.has(r.state));
  const snapshot=()=>({items:rows.map(({hash,batch,...r})=>({...r})),busy:Boolean(isBusy()),backend,broken});
  async function persist(next){
    if(broken)throw Error('queue');
    const temp=file+'.'+token()+'.tmp';
    try{
      await writeFile(temp,JSON.stringify({version:1,items:next}),{mode:0o600,flag:'wx',flush:true});
      await rename(temp,file);
    }finally{await unlink(temp).catch(()=>{});}
    rows=next;
    wake();
  }
  const update=(row,patch)=>persist(rows.map(r=>r.id===row.id?{...r,...patch}:r));
  async function enqueue({action,batch,requestId,at}){
    const quote=action==='quote';
    if(!Array.isArray(batch)||!batch.length||batch.length>40||!batch.every(p=>p&&typeof p.id==='string'&&PROJECT_ID.test(p.id)&&Number.isSafeInteger(p.rev))||
      new Set(batch.map(p=>p.id)).size!==batch.length||!quote&&(typeof requestId!=='string'||!/^[a-f0-9-]{36}$/u.test(requestId)))return issue('invalid');
    if(!quote&&rows.some(r=>r.batch===requestId))return snapshot();
    const created=clock();
    if(at!==null&&(!safeTime(at)||at<=created))return issue('time');
    const live=rows.filter(r=>pending.has(r.state));
    if(live.length+batch.length>40)return issue('limit');
    const added=[],counts={fresh:0,reused:0,board:0};
    for(const {id,rev} of batch){
      const item=await recipe(projects,id,rev);
      if(item.issue)return item;
      if(hasPending(id)||isProjectBusy(id))return issue('duplicate',item.title);
      for(const key of Object.keys(counts))counts[key]+=item.counts[key];
      added.push({id:'q-'+token(),projectId:id,rev,hash:item.hash,title:item.title,batch:requestId,created,at:at??created,state:'waiting'});
    }
    if(quote)return counts;
    // Enroll's manual path also checks hasPending. Hold this reservation
    // through the async file commit to close the manual vs. batch race.
    const conflict=added.find(r=>isProjectBusy(r.projectId));
    if(conflict)return issue('duplicate',conflict.title);
    for(const row of added)reserved.add(row.projectId);
    try{await persist([...rows.filter(r=>final.has(r.state)).slice(-60),...live,...added]);}
    finally{reserved.clear();}
    return snapshot();
  }

  function wake(){
    if(timer||!automatic||closed||broken||!rows.some(r=>['running','waiting'].includes(r.state)))return;
    timer=setTimeout(()=>{timer=null;void tick();},5000);
    timer.unref?.();
  }
  async function pump(){
    if(rows.some(r=>['uncertain','dispatch'].includes(r.state)))return;
    const running=rows.find(r=>r.state==='running');
    if(running){
      if(isBusy())return;
      const result=await statusFile(running.job).catch(()=>null);
      const state=result?.id===running.job&&result.projectId===running.projectId&&['done','error','review'].includes(result.status)
        ?result.status:'uncertain';
      await write(()=>update(running,{state}));
      return;
    }
    if(isBusy())return;
    const row=rows.filter(r=>r.state==='waiting'&&r.at<=clock()).sort((a,b)=>a.at-b.at)[0];
    backend='';
    if(!row)return;
    const first=await recipe(projects,row.projectId,row.rev);
    if(first.needsModel){
      try{if(!await isBackendIdle()){backend='busy';return;}}
      catch{backend='offline';return;}
    }
    let blocked=false;
    if(inspect&&!first.issue&&rows.includes(row)&&!isBusy()){
      try{
        const result=await inspect(first.body);
        blocked=result.problems.length>0||result.rows.length!==first.body.plan.scenes.length||result.rows.some(s=>s.errors.length);
      }catch{blocked=true;}
    }else if(inspect&&!first.issue)return;
    // Keep cancellation available during a slow ComfyUI probe. Recheck
    // ownership, consent, rev and effective production recipe just before use.
    await write(async()=>{
      if(!rows.includes(row)||row.state!=='waiting'||isBusy()||closed||broken)return;
      const next=await recipe(projects,row.projectId,row.rev);
      if(next.issue||next.hash!==row.hash||first.hash!==row.hash)return update(row,{state:'changed'});
      if(blocked)return update(row,{state:'blocked'});
      if(isBusy()||isProjectBusy(row.projectId))return;
      await update(row,{state:'dispatch'});
      let result;
      try{
        result=await enroll(next.body,{operationId:row.id,operationRev:row.rev});
      }catch(e){
        // enroll checks the active lock before it can create any job.
        if(e.uiId==='errors.busy')return update(row,{state:'waiting'});
        return update(row,{state:'uncertain'});
      }
      if(!jobId.test(result?.id))return update(row,{state:'uncertain'});
      await update(row,{state:'running',job:result.id});
    });
  }
  async function tick(){
    if(pumping||closed||broken)return;
    pumping=true;
    try{await pump();}
    catch{broken=true;} // A failed dispatch commit is not safe to replay.
    finally{pumping=false;wake();}
  }
  async function change({action,id}){
    const row=rows.find(r=>r.id===id);
    if(!row)return issue('stale');
    if(action==='cancel'&&['waiting','held'].includes(row.state))await update(row,{state:'cancelled'});
    else if(action==='confirm'&&row.state==='held'){
      const entry=await recipe(projects,row.projectId,row.rev);
      await update(row,{state:entry.hash===row.hash?'waiting':'changed'});
    }else if(action==='checked'&&row.state==='uncertain')await update(row,{state:'checked'});
    else return issue('stale');
    return snapshot();
  }
  let analysis;
  async function handle(input){
    try{
      const action=input?.action;
      if(action==='list')return snapshot();
      if(action==='catalog')return {projects:(await projects.list()).filter(p=>!p.archivedAt&&!p.trashedAt&&!p.unavailable)
        .map(({id,title,scenes,rev})=>({id,title,scenes,rev}))};
      if(action==='history')return await history(root,statusFile);
      if(action==='storageReview'){
        // Opt-in; never scan projects or hash assets during queue polling.
        analysis??=storageAnalysis(root).finally(()=>{analysis=null;});
        return await analysis;
      }
      if(['storage','isolate','restore','purgePreview','purgeConfirm'].includes(action))return await cache(input);
      if(!['quote','enqueue','cancel','confirm','checked'].includes(action))return issue('invalid');
      return await write(()=>broken?issue('broken'):action==='enqueue'||action==='quote'?enqueue(input):change(input));
    }catch{return issue('io');}
  }
  return {handle,hasPending,tick,close(){closed=true;clearTimeout(timer);}};
}

const amount=n=>Number.isFinite(n)&&n>=0?n:0;
const jobKinds=['full','test','background','anchor','voice','voice-batch'];
const emptyStats=()=>({count:0,completed:0,model:0,unused:0,render:0,join:0,duration:0,voice:0,load:0});
function addJob(total,job){
  total.count++;
  if(job.status!=='done')return;
  total.completed++;
  const stats=job.stats||{};
  total.model+=amount(stats.modelSeconds);
  total.unused+=amount(stats.discardedModelSeconds);
  total.render+=amount(stats.compositionSeconds);
  total.join+=amount(stats.joinSeconds);
  total.duration+=amount(stats.videoSeconds);
  const tracks=job.kind==='voice-batch'?Object.values(job.tracks||{}).map(x=>x?.stats):job.kind==='voice'?[stats]:[];
  for(const t of tracks){
    total.voice+=amount(t?.synth_seconds);
    total.load+=amount(t?.load_seconds);
    total.duration+=amount(t?.seconds);
  }
}
async function history(root,statusFile){
  const kinds=Object.fromEntries(jobKinds.map(k=>[k,emptyStats()]));
  let skipped=0;
  const total=emptyStats();
  for(const entry of await folders(join(root,'jobs'))){
    if(!entry.isDirectory()||!jobId.test(entry.name))continue;
    try{
      const job=await statusFile(entry.name);
      if(job?.id!==entry.name||!jobKinds.includes(job.kind)){skipped++;continue;}
      addJob(kinds[job.kind],job);addJob(total,job);
    }catch{skipped++;}
  }
  return {kinds,total,skipped};
}

// Preview cleanup is deliberately narrower than the storage overview. Never
// accept a source/destination path from the UI, and never follow symlinks.
const cacheName=/^preview-[a-f0-9]{24}\.mp4$/u;
const cacheAge=24*60*60*1000;
const groupId=/^cache-[a-f0-9]{24}$/u;
const categories=['assets','jobs','projects','presenters','shows','show-exports','decks','animations','studio-versions','animation-previews','preview-quarantine'];
async function folders(dir){
  const stat=await lstat(dir).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!stat)return [];
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('directory');
  return readdir(dir,{withFileTypes:true});
}
async function measure(dir,result={bytes:0,files:0,skipped:0}){
  let entries;
  try{entries=await folders(dir);}catch{result.skipped++;return result;}
  for(const entry of entries){
    const path=join(dir,entry.name);
    if(entry.isDirectory())await measure(path,result);
    else if(entry.isFile()){
      const info=await lstat(path).catch(()=>null);
      if(info?.isFile()){result.bytes+=info.size;result.files++;}
      else result.skipped++;
    }else result.skipped++;
  }
  return result;
}
async function previews(dir,olderThan=Infinity){
  const files=[];
  for(const entry of await folders(dir)){
    if(!entry.isFile()||!cacheName.test(entry.name))continue;
    const stat=await lstat(join(dir,entry.name)).catch(()=>null);
    if(!stat?.isFile()||stat.nlink!==1||stat.mtimeMs>olderThan)continue;
    files.push({name:entry.name,bytes:stat.size,modified:stat.mtimeMs,ino:stat.ino});
  }
  return files.sort((a,b)=>a.name.localeCompare(b.name));
}
async function safeFolder(dir){
  try{await mkdir(dir);}catch(e){if(e.code!=='EEXIST')throw e;}
  if(!(await lstat(dir)).isDirectory())throw Error('directory');
}
const summarize=items=>({count:items.length,bytes:items.reduce((n,f)=>n+f.bytes,0)});
const matches=(stat,file)=>stat.isFile()&&stat.nlink===1&&stat.ino===file.ino&&stat.size===file.bytes&&stat.mtimeMs===file.modified;
async function checksum(path,file){
  if(!matches(await lstat(path),file))throw Error('preview changed');
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path))hash.update(chunk);
  if(!matches(await lstat(path),file))throw Error('preview changed');
  return hash.digest('hex');
}
function previewCache(root,clock,isBusy){
  const origin=join(root,'animation-previews'),bin=join(root,'preview-quarantine');
  const lock=serial(),offers=new Map(),purges=new Map();
  // This receipt can only be created by a confirmed quarantine operation.
  // Missing receipts and partially restored groups are restore-only.
  const receipt=id=>join(bin,id+'.json');
  async function verifiedGroup(id){
    if(typeof id!=='string'||!groupId.test(id))return null;
    const dir=join(bin,id),expected=join(await realpath(root),'preview-quarantine',id);
    if(!(await lstat(bin)).isDirectory()||!(await lstat(dir)).isDirectory()||await realpath(dir)!==expected)return null;
    const proof=await lstat(receipt(id));
    if(!proof.isFile()||proof.nlink!==1||proof.size>65536)return null;
    const record=JSON.parse(await readFile(receipt(id),'utf8'));
    const entries=await folders(dir),files=await previews(dir);
    if(record.id!==id||!files.length||entries.length!==files.length||record.count!==files.length)return null;
    const metadata=digest(files);
    for(const f of files)f.sha256=await checksum(join(dir,f.name),f);
    if(record.hash!==digest(files)||(await folders(dir)).length!==files.length||
      digest(await previews(dir))!==metadata)return null;
    return {files,dir,expected,hash:record.hash,...summarize(files)};
  }
  async function purge({action,id,ticket,inventory,count,bytes,confirmed}){
    if(isBusy())return issue('busy');
    let offer;
    if(action==='purgeConfirm'){
      offer=purges.get(ticket);purges.delete(ticket);
      if(!offer||confirmed!==true||offer.expires<clock()||offer.id!==id||
        offer.hash!==inventory||offer.count!==count||offer.bytes!==bytes)return issue('stale');
    }
    // Re-read the *whole* group and its recorded digest before the first
    // unlink. Filenames are never supplied by the browser.
    const group=await verifiedGroup(id).catch(()=>null);
    if(!group||isBusy())return issue('stale');
    if(action==='purgePreview'){
      const key=token(),{hash,count,bytes}=group;
      if(purges.size>=12)purges.delete(purges.keys().next().value);
      purges.set(key,{id,hash,count,bytes,expires:clock()+300000});
      return {id,ticket:key,inventory:hash,count,bytes,names:group.files.map(f=>f.name)};
    }
    if(offer.expires<clock()||group.hash!==offer.hash||group.count!==count||group.bytes!==bytes)return issue('stale');
    let removed=0,released=0;
    for(const item of group.files){
      try{
        const path=join(group.dir,item.name);
        if(isBusy()||!cacheName.test(item.name)||!(await lstat(bin)).isDirectory()||
          !(await lstat(group.dir)).isDirectory()||await realpath(path)!==join(group.expected,item.name)||
          !matches(await lstat(path),item))break;
        await unlink(path);removed++;released+=item.bytes;
      }catch{break;} // Stop on a lock or external change. Never escalate to a directory removal.
    }
    return {removed,released,skipped:count-removed};
  }
  async function inventory(){
    const usage={};
    for(const category of categories)usage[category]=await measure(join(root,category));
    const groups=[];
    for(const dir of await folders(bin)){
      if(!dir.isDirectory()||!groupId.test(dir.name))continue;
      const list=await previews(join(bin,dir.name));
      if(list.length){
        const proof=await lstat(receipt(dir.name)).catch(()=>null);
        groups.push({id:dir.name,...summarize(list),created:(await lstat(join(bin,dir.name))).birthtimeMs,hasReceipt:Boolean(proof?.isFile())});
      }
    }
    const cutoff=clock()-cacheAge;
    const files=await previews(origin,cutoff),ticket=token();
    if(offers.size>=12)offers.delete(offers.keys().next().value);
    offers.set(ticket,{expires:clock()+300000,cutoff,hash:digest(files)});
    return {usage,groups:groups.sort((a,b)=>b.created-a.created),ticket,eligible:{...summarize(files),names:files.map(x=>x.name)}};
  }
  async function transfer({action,id,ticket}){
    if(isBusy())return issue('busy');
    let src,dest,files;
    if(action==='isolate'){
      const offer=offers.get(ticket);offers.delete(ticket);
      if(!offer||offer.expires<clock())return issue('stale');
      src=origin;files=await previews(src,offer.cutoff);
      if(!files.length||digest(files)!==offer.hash)return issue('stale');
      await safeFolder(bin);
      dest=join(bin,'cache-'+token());
      await mkdir(dest);
    }else{
      if(typeof id!=='string'||!groupId.test(id)||!(await folders(bin)).some(d=>d.name===id&&d.isDirectory()))return issue('stale');
      src=join(bin,id);dest=origin;
      files=await previews(src);
      if(!files.length)return issue('stale');
      await safeFolder(dest);
    }
    let moved=0;
    const isolated=[];
    for(const item of files){
      if(isBusy())break;
      const from=join(src,item.name),to=join(dest,item.name);
      try{
        const s=await lstat(from);
        if(!matches(s,item))continue;
        if(action==='isolate'){
          const sha256=await checksum(from,item);
          if(isBusy())break;
          await rename(from,to); // exclusive, newly created quarantine
          isolated.push({...item,sha256});
        }
        else{
          // Do not overwrite a preview regenerated in the meantime.
          await copyFile(from,to,constants.COPYFILE_EXCL);
          await unlink(from);
        }
        moved++;
      }catch{/* A preview open in another tab, or regenerated since preview. */}
    }
    if(isolated.length){
      const id=basename(dest);
      await writeFile(receipt(id),JSON.stringify({id,count:moved,hash:digest(isolated)}),{flag:'wx',mode:0o600});
    }
    return {moved,skipped:files.length-moved};
  }
  return input=>lock(()=>input.action==='storage'?inventory():
    ['purgePreview','purgeConfirm'].includes(input.action)?purge(input):transfer(input));
}
