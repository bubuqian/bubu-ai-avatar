// A single-project, uncompressed streaming container. Payloads have no destination paths:
// the receiver assigns every name, checks all references and publishes the project last.
// Format: magic, uint32BE manifest length, UTF-8 manifest, payloads in order, SHA-256.
import {createHash,randomBytes} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,open,mkdir,readFile,readdir,rmdir,unlink,writeFile} from 'node:fs/promises';
import {join,extname} from 'node:path';
import {pipeline} from 'node:stream/promises';
import {PROJECT_ID,hasProjectType} from './dist/project-types.js';
import {voiceContext} from './dist/audio-review.js';
import {P_LIMIT} from './dist/presentation-options.js';
import {editorDraft} from './project-store.mjs';
import {normalizePlan,PROFILE} from './profile.mjs';
import {sameNarration,samePresenter} from './reuse.mjs';
import {shotTag,shotTake} from './quality.mjs';
import {inspectHtml,HTML_ANIMATION_MAX_BYTES} from './animation-html.mjs';

const MAGIC=Buffer.from('AVATAR-STUDIO-PROJECT/1\n');
const MB=1024**2,MAX=12*1024*MB,MAX_META=6*MB,MAX_FILES=2500;
const MEDIA=/^a-[a-f0-9]{16}\.(?:png|jpg|webp|wav|mp3|m4a|mp4|webm|mov)$/u;
const HTML=/^h-[a-f0-9]{16}\.html$/u;
const DECK=/^deck-[a-f0-9]{20}$/u;
const JOB=/^j-[a-f0-9]{16}$/u;
const ORIGINAL=/^source\.(?:pdf|pptx?|html?)$/u;
const rnd=n=>randomBytes(n).toString('hex');
const fileId=ext=>'a-'+rnd(8)+ext;
const fail=(reason='invalid')=>{throw Object.assign(Error(reason),{portableCode:reason});};
const check=(ok,code)=>{if(!ok)fail(code);};
const exists=async path=>lstat(path).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const isMedia=x=>typeof x==='string'&&(MEDIA.test(x)||HTML.test(x));
const isDeck=x=>typeof x==='string'&&DECK.test(x);
const ignore=/^(?:__proto__|constructor|prototype|projectId|sourceProjectId|projectType|.*token|key|.*api[_-]?key|openaiKey|directorKey|.*secret|password|authorization|.*path|directory|folder|url|endpoint|hostName|log|stderr|error|voiceBatch|voicePending|voiceError|timelineTake|stillTasks|anchorCandidateJob|comfyId)$/iu;
const assetFields=new Set(['photo','anchorCandidate','verticalAnchorChecked','voiceRef','voiceVideo','motionVideo','motionRef','generatedBackground','backgroundUpload','voiceSelected','animationHtml','asset','broll','avatar','audio']);

// Never restore live task references, machine credentials, settings or inherited consent.
// Map only typed references; never rewrite substrings in actual dialogue or captions.
function portableCopy(input,{media=x=>x,deck=x=>x}={},depth=0,key=''){
  check(depth<42);
  if(Array.isArray(input))return input.map(item=>portableCopy(item,{media,deck},depth+1));
  if(!object(input)){
    if(input&&assetFields.has(key))check(isMedia(input));
    if(key==='deckId'&&input)check(isDeck(input));
    if(typeof input!=='string')return input;
    if(!['text','translation','title','body','summary','manuscriptText','explainerSource','description','label'].includes(key)){
      if(isMedia(input))return media(input);
      if(key==='deckId'||key==='id'&&isDeck(input))return deck(input);
      if(/^(?:[a-z]:[\\/]|\\\\|file:\/\/|\/(?:home|Users|mnt|tmp)\/)/iu.test(input))return '';
    }
    return input;
  }
  const out={};
  for(const [k,v] of Object.entries(input)){
    if(ignore.test(k)||k==='id'&&JOB.test(v))continue;
    if(v&&assetFields.has(k))check(isMedia(v));
    if(k==='deckId'&&v)check(isDeck(v));
    if(k==='previewKey'&&input.deckId){
      try{
        const a=JSON.parse(v);
        if(Array.isArray(a)&&a[0]===input.deckId){
          a[0]=deck(a[0]);out[k]=JSON.stringify(a);
        }
      }catch{ /* Invalid planner caches can always be recomputed. */ }
      continue;
    }
    out[k]=portableCopy(v,{media,deck},depth+1,k);
  }
  return out;
}
function draftCopy(raw,map){
  check(object(raw)&&(!raw.anchor||isMedia(raw.anchor)));
  check(Array.isArray(raw.scenes)&&raw.scenes.length>=1&&raw.scenes.length<=30);
  for(const scene of raw.scenes){
    check(object(scene)&&(!scene.voiceDrafts||Array.isArray(scene.voiceDrafts)));
    if(scene.animationHtml)check(HTML.test(scene.animationHtml));
  }
  if(raw.portableMedia){
    const archive=raw.portableMedia;
    check(object(archive)&&Array.isArray(archive.clips)&&archive.clips.length<=30);
    check(!archive.final||isMedia(archive.final)&&archive.final.endsWith('.mp4'));
    const indexes=new Set();
    for(const clip of archive.clips){
      check(object(clip)&&Number.isInteger(clip.index)&&clip.index>=0&&clip.index<30&&!indexes.has(clip.index));
      indexes.add(clip.index);
      check(isMedia(clip.video)&&clip.video.endsWith('.mp4'));
      check(!clip.raw||isMedia(clip.raw)&&/\.(mp4|mov|webm)$/u.test(clip.raw));
      check(!clip.audio||isMedia(clip.audio)&&clip.audio.endsWith('.wav'));
      check(!clip.basis||object(clip.basis)&&object(clip.basis.scene));
    }
  }
  const draft=portableCopy(raw,map);
  // Older packages contain an aligned 356-frame waveform (14.833 s) for
  // some valid source tracks. Never resubmit that padding as a new source.
  for(const clip of draft.portableMedia?.clips||[]){
    if(clip.seconds>PROFILE.maxSeconds)clip.useOriginalAudio=true;
  }
  draft.consent=false;
  return draft;
}
function checkDeck(d){
  check(object(d)&&isDeck(d.id)&&Array.isArray(d.pages)&&d.pages.length>0&&d.pages.length<=P_LIMIT.pages);
  const seen=new Set();
  for(const p of d.pages){
    check(object(p)&&Number.isSafeInteger(p.n)&&p.n>=1&&p.n<=P_LIMIT.pages&&!seen.has(p.n));
    check(typeof p.asset==='string'&&MEDIA.test(p.asset)&&p.asset.endsWith('.png'));
    seen.add(p.n);
  }
}
async function directory(path){
  const st=await lstat(path);
  check(st.isDirectory()&&!st.isSymbolicLink(),'missing');return path;
}
async function regular(path,limit=MAX){
  const st=await lstat(path);
  check(st.isFile()&&!st.isSymbolicLink()&&st.size>0,'missing');
  check(st.size<=limit,'size');return st.size;
}
async function json(path){
  await regular(path,MAX_META);
  return JSON.parse(await readFile(path,'utf8'));
}
async function latestMovie({root,jobIndex},pid){
  const base=await directory(join(root,'jobs'));
  const names=(await readdir(base,{withFileTypes:true})).filter(d=>d.isDirectory()&&JOB.test(d.name)).map(d=>d.name);
  if(jobIndex){
    const owned=(await jobIndex.list(names)).filter(row=>row.projectId===pid);
    for(let i=0;i<owned.length;i+=8){
      const latest=(await jobIndex.load(owned.slice(i,i+8))).find(s=>!s.partial&&s.kind==='full'&&s.status==='done'&&s.output);
      if(latest)return latest;
    }
    return null;
  }
  let last=null;
  for(const name of names){
    const job=await json(join(base,name,'status.json')).catch(()=>null);
    if(job?.id===name&&job.projectId===pid&&!job.partial&&job.kind==='full'&&job.status==='done'&&job.output&&
      (!last||job.created>last.created))last=job;
  }
  return last;
}
async function safeJob(root,pid,id){
  check(typeof id==='string'&&JOB.test(id));
  const dir=await directory(join(root,'jobs',id));
  const status=await json(join(dir,'status.json'));
  const snap=await json(join(dir,'project.json'));
  const owner=status.projectId||(await json(join(dir,'project-owner.json'))).projectId;
  check(owner===pid&&(!snap.projectId||snap.projectId===pid)&&status.id===id&&snap.kind===status.kind);
  return {dir,status,snap};
}
async function adoptedMovie({root,editions},pid,status){
  const active=editions&&status.presentationMode==='studio'?await editions.activeOutput(pid,status.id):'';
  const url=active||status.output;
  const [,prefix,...parts]=String(url).split('/');
  if(prefix==='media'&&parts.length===2&&parts[0]===status.id&&/^final(?:-r\d{2,3})?\.mp4$/u.test(parts[1]))
    return join(root,'jobs',status.id,parts[1]);
  if(prefix==='studio-media'&&parts.length===4&&parts[0]===pid&&parts[1]===status.id&&
    /^v-[a-f0-9]{16}$/u.test(parts[2])&&parts[3]==='final.mp4'){
    let dir=root;
    for(const name of ['studio-versions',...parts.slice(0,3)])dir=await directory(join(dir,name));
    await editions.media(...parts);
    return join(dir,'final.mp4');
  }
  fail('missing');
}
// A job-local scene number moves with a timeline card. In particular, a batch
// with kind=full and partial=true has its own numbering starting at 01.
function selectedTake(job,number){
  if(!job||typeof number!=='string'||!/^\d{2}$/u.test(number))return null;
  const {status,snap}=job,idx=Number(number)-1;
  if(status.kind!=='full'&&!(status.kind==='test'&&idx===0))return null;
  const ref=snap.plan?.scenes?.[idx],row=status.quality?.rows?.[number];
  if(ref?.id!==number||!Number.isSafeInteger(row?.selected)||!Array.isArray(row.attempts))return null;
  const take=row.attempts.find(t=>t.n===row.selected);
  if(!take||take.usable===false||take.status==='running')return null;
  check(take.n>=1&&take.n<=99&&take.part===shotTake(number,take.n));
  return {job,idx,number,ref,take};
}
// Capture only selected material, never serialize job status, instructions, paths, or a
// resumable ComfyUI task. A reopened project explicitly opts into each reuse.
async function capture(ctx,record,mediaPaths){
  const current=record.draft, prior=current.portableMedia||{};
  const add=path=>{const id=fileId(extname(path));mediaPaths.set(id,path);return id;};
  const recent=await latestMovie(ctx,record.id);
  const movie=recent&&await safeJob(ctx.root,record.id,recent.id);
  const cache=new Map(movie?[[recent.id,movie]]:[]);
  async function fromLink(link){
    if(typeof link?.id!=='string'||!JOB.test(link.id))return null;
    if(!cache.has(link.id))cache.set(link.id,await safeJob(ctx.root,record.id,link.id).catch(()=>null));
    const job=cache.get(link.id);
    return selectedTake(job,link.scene??(job?.status.kind==='test'?'01':undefined));
  }
  const archive={clips:[]};
  if(movie){
    check(!movie.status.partial&&movie.status.kind==='full'&&movie.status.status==='done','stale');
    archive.final=add(await adoptedMovie(ctx,record.id,movie.status));
    archive.created=movie.status.created;
  }else if(prior.final){archive.final=prior.final;archive.created=prior.created;}
  const imported=Array.isArray(prior.clips)?prior.clips:[];
  const total=Math.max(current.scenes.length,...imported.map(c=>c.index+1));
  check(total<=30);
  for(let i=0;i<total;i++){
    const scene=current.scenes[i],tracked=scene?.timelineTake;
    let picked=await fromLink(tracked)||await fromLink(tracked?.basis);
    if(!picked){
      const fallback=selectedTake(movie,String(i+1).padStart(2,'0'));
      // Positional fallback is for legacy/queued full jobs. Do not silently
      // substitute another line after a move or when a link is no longer valid.
      const original=movie?.snap.reuseRecipe?.scenes[i]||fallback?.ref;
      if(fallback&&scene&&sameNarration(original,{audio:scene.audio,...voiceContext(scene)}))picked=fallback;
    }
    if(!picked){
      const existing=imported.find(c=>c.index===i);
      if(existing)archive.clips.push(existing);
      continue;
    }
    const {job:{dir,snap},idx,number,ref,take}=picked;
    const takeFile=join(dir,take.part);
    const clip={index:i,video:add(takeFile)};
    const raw=take.rawAsset||ref.avatar;
    if(raw){check(isMedia(raw)&&/\.(mp4|mov|webm)$/u.test(raw));clip.raw=raw;}
    else if(ref.layout!=='board'){
      const path=join(dir,shotTag(number,take.n)+'-raw.mp4');
      if(await exists(path))clip.raw=add(path);
    }
    const wav=join(dir,'voice-'+number+'-aligned.wav');
    if(await exists(wav)){
      clip.audio=add(wav);
      const t=await json(join(dir,'voice-'+number+'.json')).catch(()=>null);
      if(Number.isFinite(t?.seconds)&&t.seconds>0)clip.seconds=t.seconds;
      // If H3 had no extra tail frames, the approved source will acquire
      // exactly the same frame padding on reuse. Keep the aligned WAV to
      // audition, but only adopt it if needed to retain the original timing.
      if(t&&!t.tail?.applied&&ref.audio===scene.audio)clip.useOriginalAudio=true;
    }
    if(clip.raw&&clip.audio&&scene){
      try{
        const previous=snap.reuseRecipe||snap.plan;
        const next=normalizePlan({...current,scenes:[scene]});
        if(previous.mode===next.mode&&samePresenter(previous,previous.scenes[idx],next,next.scenes[0])){
          clip.basis=basis(current,scene);
        }
      }catch{ /* An incomplete or changed draft may inspect a take, but not auto-link it. */ }
    }
    archive.clips.push(clip);
  }
  return archive;
}
function basis(plan,scene){
  const pick=(source,keys)=>Object.fromEntries(keys.filter(k=>source[k]!==undefined).map(k=>[k,source[k]]));
  return {...pick(plan,['mode','stage','anchor','motionRef','tailAnchor','nativeAspect']),
    scene:pick(scene,['text','audio','avatar','language','motion','directionMode','actionPlan','performancePlan','videoSource'])};
}

export async function preparePortable(ctx,id,rev){
  check(PROJECT_ID.test(id));
  const record=await ctx.projects.read(id);
  check(!record.trashedAt&&record.rev===rev&&!ctx.busy?.(id),'stale');
  const files=new Map(),mediaPaths=new Map(),deckIds=new Set(),decks=[];
  const refs={media:key=>{files.set(key,null);return key;},deck:key=>{deckIds.add(key);return key;}};
  const archive=await capture(ctx,record,mediaPaths);
  const draft=draftCopy({...record.draft,portableMedia:archive},refs);
  const backup=record.backup?draftCopy(record.backup,refs):null;
  check(deckIds.size<=8);
  const assets=await directory(join(ctx.root,'assets')),animations=await directory(join(ctx.root,'animations'));
  for(const key of [...deckIds]){
    const base=await directory(join(ctx.root,'decks'));
    const dir=await directory(join(base,key));
    const deck=await json(join(dir,'deck.json'));
    check(deck.projectId===record.id&&deck.id===key,'missing');
    checkDeck(deck);
    const entry={deck:portableCopy(deck,refs)};
    const source=(await readdir(dir)).find(s=>ORIGINAL.test(s));
    if(source){
      const path=join(dir,source);await regular(path,P_LIMIT.upload);
      entry.original=key+'/'+source;
      files.set(entry.original,path);
    }
    decks.push(entry);
  }
  const entries=[],payload=[];
  for(const [key,path] of files){
    const file=path||mediaPaths.get(key)||join(HTML.test(key)?animations:assets,key);
    const size=await regular(file,HTML.test(key)?HTML_ANIMATION_MAX_BYTES:MAX);
    entries.push({key,size});payload.push({file,size});
  }
  const manifest={type:record.type,draft,backup,decks,entries};
  // Catch non-portable edits (e.g. oversized draft plus undo state) before download.
  parseManifest(manifest,ctx.profile||record.draft.profile);
  const meta=Buffer.from(JSON.stringify(manifest));
  check(meta.length<=MAX_META&&entries.length<=MAX_FILES,'size');
  const len=Buffer.alloc(4);len.writeUInt32BE(meta.length);
  const header=Buffer.concat([MAGIC,len,meta]);
  const size=header.length+32+entries.reduce((n,e)=>n+e.size,0);
  check(size<=MAX,'size');
  check((await ctx.projects.read(id)).rev===rev&&!ctx.busy?.(id),'stale');
  return {header,payload,size,id,rev,includesFinal:!!archive.final,clipCount:archive.clips.length,
    missingOriginals:decks.filter(d=>!d.original).length};
}

export async function* streamPortable(bundle){
  const hash=createHash('sha256');
  hash.update(bundle.header);yield bundle.header;
  for(const {file,size} of bundle.payload){
    check(await regular(file)===size,'stale');
    let count=0;
    for await(const chunk of createReadStream(file)){
      count+=chunk.length;check(count<=size,'stale');hash.update(chunk);yield chunk;
    }
    check(count===size,'stale');
  }
  yield hash.digest();
}

// An exact-length reader copes with arbitrary HTTP chunk boundaries (including a
// manifest ending in the same chunk as the first file) without buffering large videos.
function reader(stream){
  const iter=stream[Symbol.asyncIterator](),hash=createHash('sha256');
  let next=Buffer.alloc(0);
  async function read(n,sink){
    const out=sink?null:Buffer.alloc(n);
    let count=0;
    while(count<n){
      if(!next.length){
        const chunk=await iter.next();check(!chunk.done,'corrupt');
        next=Buffer.isBuffer(chunk.value)?chunk.value:Buffer.from(chunk.value);
        if(!next.length)continue;
      }
      const len=Math.min(n-count,next.length);
      const part=next.subarray(0,len);next=next.subarray(len);
      hash.update(part);
      if(sink)await sink(part);else out.set(part,count);
      count+=len;
    }
    return out;
  }
  async function verify(){
    const copy=hash.copy().digest();
    check((await read(32)).equals(copy)&&!next.length&&(await iter.next()).done,'corrupt');
  }
  return {read,verify};
}
function parseManifest(meta,profile){
  const {type,draft,backup,decks,entries}=meta;
  check(typeof type==='string'&&hasProjectType(type)&&Array.isArray(decks)&&decks.length<=8&&Array.isArray(entries)&&entries.length<=MAX_FILES);
  const deckNames=new Map(),sources=new Map(),mediaNames=new Map(),needed=new Set(),linked=new Set();
  for(const {deck,original} of decks){
    checkDeck(deck);check(!deckNames.has(deck.id));
    const id='deck-'+rnd(10);deckNames.set(deck.id,id);
    if(original!==undefined){
      check(typeof original==='string'&&original.startsWith(deck.id+'/')&&ORIGINAL.test(original.slice(deck.id.length+1)));
      sources.set(original,{id,file:original.slice(deck.id.length+1)});
    }
  }
  const map={
    deck:key=>{check(deckNames.has(key));linked.add(key);return deckNames.get(key);},
    media:key=>{
      check(isMedia(key));needed.add(key);
      if(!mediaNames.has(key))mediaNames.set(key,HTML.test(key)?'h-'+rnd(8)+'.html':fileId(extname(key)));
      return mediaNames.get(key);
    }
  };
  const body={type,draft:editorDraft(draftCopy(draft,map),type,profile),
    backup:backup?editorDraft(draftCopy(backup,map),'free',profile):null};
  check(linked.size===deckNames.size);
  const deckCopies=decks.map(({deck})=>portableCopy(deck,map));
  // Do not accept opaque extra files, directory names, missing assets or duplicate IDs.
  const seen=new Set();
  let bytes=0;
  for(const {key,size} of entries){
    check(typeof key==='string'&&!seen.has(key)&&(needed.has(key)||sources.has(key)));
    check(Number.isSafeInteger(size)&&size>0);
    if(sources.has(key))check(size<=P_LIMIT.upload,'size');
    if(HTML.test(key))check(size<=HTML_ANIMATION_MAX_BYTES,'size');
    seen.add(key);bytes+=size;check(bytes<=MAX,'size');
  }
  check(seen.size===needed.size+sources.size);
  check(Buffer.byteLength(JSON.stringify(body))<2*MB-256,'size');
  return {body,deckCopies,entries,sources,mediaNames,bytes};
}
function matchesFormat(name,head){
  // Media files are never executed or decoded at import. Only allow the same
  // container types as the workbench's media endpoints.
  const ascii=head.toString('latin1'),hex=head.toString('hex');
  switch(extname(name)){
    case '.png':return hex.startsWith('89504e470d0a1a0a');
    case '.jpg':return hex.startsWith('ffd8ff');
    case '.webp':return ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP';
    case '.wav':return /^(RIFF|RF64|RIFX)/u.test(ascii)&&ascii.slice(8,12)==='WAVE';
    case '.mp3':return ascii.startsWith('ID3')||head[0]===255&&(head[1]&224)===224;
    case '.webm':return hex.startsWith('1a45dfa3');
    case '.mov':case '.m4a':case '.mp4':return /^(ftyp|moov|mdat|free|wide|skip)$/u.test(ascii.slice(4,8));
    default:return false;
  }
}
export async function receivePortable(ctx,stream,length){
  check(Number.isSafeInteger(length)&&length>MAGIC.length+36&&length<=MAX,'size');
  const input=reader(stream);
  check((await input.read(MAGIC.length)).equals(MAGIC));
  const n=(await input.read(4)).readUInt32BE();
  check(n>0&&n<=MAX_META,'size');
  const meta=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(await input.read(n)));
  const {body,deckCopies,entries,sources,mediaNames,bytes}=parseManifest(meta,ctx.profile);
  check(length===MAGIC.length+4+n+bytes+32,'corrupt');
  const root=ctx.root;
  for(const dir of ['assets','animations','decks'])await directory(join(root,dir));
  const own=[],folders=[];
  try{
    for(const d of deckCopies){
      const dir=join(root,'decks',d.id);
      await mkdir(dir);folders.push(dir);
    }
    for(const {key,size} of entries){
      const source=sources.get(key),html=HTML.test(key);
      const path=source?join(root,'decks',source.id,source.file):join(root,html?'animations':'assets',mediaNames.get(key));
      const handle=await open(path,'wx');own.push(path);
      try{
        if(!source&&!html){
          const first=await input.read(Math.min(24,size));check(matchesFormat(key,first),'corrupt');
          await handle.writeFile(first);
          await input.read(size-first.length,part=>handle.writeFile(part));
        }else await input.read(size,part=>handle.writeFile(part));
      }finally{await handle.close();}
      if(html)inspectHtml(await readFile(path));
    }
    await input.verify();
    return await ctx.projects.create(body,async(editor,id)=>{
      for(const d of deckCopies){
        const path=join(root,'decks',d.id,'deck.json');
        await writeFile(path,JSON.stringify({...d,projectId:id}),{flag:'wx',encoding:'utf8'});own.push(path);
      }
      return editor;
    });
  }catch(e){
    // Roll back only files opened exclusively by this invocation. Never recurse,
    // overwrite existing files, delete a project, or accept caller-specified paths.
    for(const file of own.reverse())await unlink(file).catch(()=>{});
    for(const dir of folders.reverse())await rmdir(dir).catch(()=>{});
    throw e;
  }
}

const plans=new Map();
let importing=false;
function reply(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
}
export async function portableRoute(ctx){
  const {req,res,path,url,root}=ctx;
  const post=req.method==='POST';
  try{
    check(!req.headers['sec-fetch-site']||['same-origin','none'].includes(req.headers['sec-fetch-site']));
    for(const [id,x] of plans)if(x.until<Date.now())plans.delete(id);
    const prep=/^\/api\/portable\/(p-[a-f0-9]{24})\/prepare$/u.exec(path);
    if(post&&prep){
      const bundle=await preparePortable(ctx,prep[1],Number(url.searchParams.get('rev')));
      // Issue a short-lived, single-use browser download. Avoid blob() on multi-GB files.
      if(plans.size>=4)plans.delete(plans.keys().next().value);
      const token=rnd(20);
      plans.set(token,{root,bundle,until:Date.now()+180000});
      setTimeout(()=>plans.delete(token),180000).unref();
      const {size,includesFinal,clipCount,missingOriginals}=bundle;
      return reply(res,200,{token,size,includesFinal,clipCount,missingOriginals});
    }
    const get=/^\/api\/portable\/download\/([a-f0-9]{40})$/u.exec(path);
    if(req.method==='GET'&&get){
      const entry=plans.get(get[1]);check(entry&&entry.root===root,'expired');plans.delete(get[1]);
      const {bundle}=entry,record=await ctx.projects.read(bundle.id);
      check(!record.trashedAt&&record.rev===bundle.rev&&!ctx.busy?.(bundle.id),'stale');
      res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store',
        'Content-Disposition':'attachment; filename="avatar-'+bundle.id.slice(2,10)+'.avstudio"',
        'Content-Length':bundle.size,'X-Content-Type-Options':'nosniff'});
      return await pipeline(streamPortable(bundle),res);
    }
    if(post&&path==='/api/portable/import'){
      check(req.headers['content-type']==='application/octet-stream');
      check(!importing,'busy');importing=true;
      try{
        const record=await receivePortable(ctx,req,Number(req.headers['content-length']));
        return reply(res,201,{id:record.id});
      }finally{importing=false;}
    }
    return reply(res,404,{portableCode:'invalid'});
  }catch(e){
    if(res.headersSent){res.destroy();return;}
    const code=e.portableCode||({ENOENT:'missing',ENOSPC:'disk',EDQUOT:'disk'}[e.code])||'invalid';
    return reply(res,['stale','busy','expired'].includes(code)?409:400,{portableCode:code});
  }
}

