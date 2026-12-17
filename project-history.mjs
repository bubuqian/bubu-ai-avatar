// Local, immutable editing checkpoints. Media stays in the existing library.
// No client-provided paths or drafts on restore; the project store serializes writes.
import {randomBytes} from 'node:crypto';
import {readFile,writeFile,mkdir,lstat,readdir,rename,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';

const pack=promisify(gzip),unpack=promisify(gunzip);
const pattern=/^h-\d{13}-[a-f0-9]{16}$/u,limit=8*1024*1024,pageSize=10;
const cleanLabel=v=>typeof v==='string'?v.replace(/[\u0000-\u001f\u007f]/gu,' ').trim().slice(0,60).replace(/[\uD800-\uDBFF]$/u,''):'';
const omit=/^(?:__proto__|constructor|prototype|token|.*api[_-]?key|directorKey|openaiKey|password|authorization|.*secret|apiToken|voiceBatch|voicePending|voiceError|stillTasks|anchorCandidateJob|jobId|comfyId|projectId|sourceProjectId|consent)$/iu;

function detached(source){
  const draft=JSON.parse(JSON.stringify(source,(key,v)=>omit.test(key)?undefined:v));
  if(draft.backgroundCandidate&&typeof draft.backgroundCandidate==='object')delete draft.backgroundCandidate.id;
  draft.consent=false;
  return draft;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function draftChanges(before,after){
  const changed=[],keys=new Set([...Object.keys(before),...Object.keys(after)]);
  keys.delete('scenes');
  const groups={
    title:['title'],presenter:['anchor','anchorApproved','photo','anchorFraming','stage','backgroundMode','backdropId','backgroundUpload','generatedBackground','motionRef','voiceRef'],
    format:['outputFormat','mode','captions','aiLabel','tailAnchor','portraitAlign','portraitFraming','wideCropTop'],
    plan:['manuscriptText','presentation','deckWork','explainer','explainerDraft']
  };
  for(const [name,fields] of Object.entries(groups)){
    if(fields.some(k=>!same(before[k],after[k])))changed.push(name);
    for(const k of fields)keys.delete(k);
  }
  if([...keys].some(k=>!same(before[k],after[k])))changed.push('other');
  const scenes=[];
  for(let i=0;i<Math.max(before.scenes.length,after.scenes.length);i++){
    const a=before.scenes[i],b=after.scenes[i];
    if(same(a,b))continue;
    const fields=[];
    if(!a||!b)fields.push(!a?'added':'removed');
    else{
      for(const [key,group] of Object.entries({
        speech:['text','language'],sound:['audio','voiceSelected','voiceDrafts','voiceDelivery','audioApproval','voiceOptions'],
        visuals:['layout','broll','avatar','graphic','visual','animation','animationHtml','pages','videoSource'],
        action:['motion','actionPlan','performancePlan','directionMode','performancePreference'],
        captions:['captionTrack']
      }))if(group.some(k=>!same(a[k],b[k])))fields.push(key);
    }
    scenes.push({n:i+1,fields:fields.length?fields:['other']});
  }
  return {changed,scenes};
}

async function folder(dir,create){
  if(create)await mkdir(dir).catch(e=>{if(e.code!=='EEXIST')throw e;});
  const stat=await lstat(dir).catch(e=>{if(e.code!=='ENOENT')throw e;});
  if(!stat&&!create)return false;
  if(!stat?.isDirectory()||stat.isSymbolicLink())throw Error('Not a checkpoint folder');
  return true;
}

export function projectHistory({dir,read,commit,normalize,checkMode,ErrorType}){
  function fail(code,http=400){
    throw Object.assign(new ErrorType('项目版本不可用 / Project version unavailable.',http),{historyCode:code});
  }
  async function pathFor(record,create=false){
    if(!await folder(dir,false))fail('invalid');
    const base=join(dir,'history'),owner=join(base,record.id);
    if(await folder(base,create)&&await folder(owner,create))return owner;
  }
  async function checkpoint(record,kind,label='',source=record.draft){
    const dir=await pathFor(record,true);
    const id='h-'+Date.now()+'-'+randomBytes(8).toString('hex');
    const data=JSON.stringify({id,owner:record.id,type:record.type,at:new Date().toISOString(),
      rev:record.rev,kind,label:cleanLabel(label),draft:detached(source)});
    if(Buffer.byteLength(data)>limit)fail('large');
    const temp=join(dir,id+'.tmp');
    let written=false;
    try{
      await writeFile(temp,await pack(data),{flag:'wx',mode:0o600,flush:true});
      written=true;
      await rename(temp,join(dir,id+'.gz'));
    }finally{if(written)await unlink(temp).catch(()=>{});}
    return {id,rev:record.rev};
  }
  async function load(record,id){
    if(typeof id!=='string'||!pattern.test(id))fail('invalid');
    const dir=await pathFor(record);
    if(!dir)fail('invalid');
    const file=join(dir,id+'.gz'),stat=await lstat(file);
    if(!stat.isFile()||stat.isSymbolicLink()||stat.size>limit+64*1024)fail('invalid');
    const v=JSON.parse((await unpack(await readFile(file),{maxOutputLength:limit})).toString('utf8'));
    if(v.id!==id||v.owner!==record.id||v.type!==record.type||!Number.isFinite(Date.parse(v.at))||
      !Number.isSafeInteger(v.rev)||v.rev<1||v.rev>record.rev||!['manual','edit','restore'].includes(v.kind))fail('invalid');
    v.draft=normalize(detached(v.draft),record.type);
    return v;
  }
  async function list(record,{offset=0,compare}){
    if(!Number.isSafeInteger(offset)||offset<0)fail('invalid');
    const dir=await pathFor(record);
    const ids=dir?(await readdir(dir)).filter(n=>n.endsWith('.gz')&&pattern.test(n.slice(0,-3))).sort().reverse():[];
    const base=compare?(await load(record,compare)).draft:detached(record.draft);
    const items=[];
    for(const name of ids.slice(offset,offset+pageSize)){
      const id=name.slice(0,-3);
      try{
        const v=await load(record,id);
        let locked=false;
        try{checkMode(record,v.draft.presentation?.mode);}catch{locked=true;}
        items.push({id,at:v.at,rev:v.rev,label:cleanLabel(v.label),kind:v.kind,locked,
          title:v.draft.title,count:v.draft.scenes.length,diff:draftChanges(base,v.draft)});
      }catch{items.push({id,unavailable:true});}
    }
    return {rev:record.rev,updated:record.updated,items,total:ids.length,pageSize};
  }
  async function run(id,input,{decks,busy=()=>false,statusFile}={}){
    const old=await read(id);
    if(old.trashedAt||old.archivedAt||old.rev!==input?.rev)fail('stale',409);
    const {action}=input;
    if(action==='list')return list(old,input);
    if(action==='save')return checkpoint(old,'manual',input.label);
    if(!['branch','restore'].includes(action)||input.confirmed!==true)fail('invalid');
    const v=await load(old,input.snapshot);
    const draft=v.draft;
    // A branch must never attach an old project's jobs. A restore may retain a
    // completed take ONLY if the job owner and every referenced basis still match.
    const approved=new Map();
    async function done(job){
      if(action!=='restore'||!statusFile||typeof job!=='string'||!/^j-[a-f0-9]{16}$/u.test(job))return false;
      if(!approved.has(job)){
        const s=await statusFile(job).catch(()=>null);
        approved.set(job,s?.id===job&&s.projectId===id&&s.status==='done');
      }
      return approved.get(job);
    }
    for(const s of draft.scenes){
      const take=s.timelineTake;
      if(take&&(!await done(take.id)||take.basis&&!await done(take.basis.id)))delete s.timelineTake;
    }
    const at=new Date().toISOString(),refs=[draft.presentation,draft.deckWork,draft.deckWork?.preview].filter(r=>r?.deckId);
    if(refs.length&&(old.type!=='presentation'||!decks))fail('deck');
    if(action==='branch'){
      const target='p-'+randomBytes(12).toString('hex');
      draft.title=cleanLabel(input.title)||cleanLabel(v.draft.title.slice(0,50))+' · r'+v.rev;
      if(refs.length){
        try{await decks.importRecipe(draft,target,id,read);}catch{fail('deck');}
      }
      await commit({id:target,type:old.type,created:at,updated:at,archivedAt:null,rev:1,draft,backup:null});
      return {id:target,rev:1};
    }
    try{checkMode(old,draft.presentation?.mode);}catch{fail('locked',409);}
    try{for(const ref of refs)await decks.read(ref.deckId,id);}catch{fail('deck');}
    if(busy(id))fail('busy',409);
    const safety=await checkpoint(old,'restore');
    if(busy(id))fail('busy',409);
    await commit({...old,rev:old.rev+1,updated:at,draft});
    return {id,rev:old.rev+1,safety:safety.id};
  }
  return {run,checkpoint};
}
