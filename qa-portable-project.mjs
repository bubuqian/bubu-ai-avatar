// Isolated synthetic media headers only. No browser, FFmpeg, GPU, models, or live project files.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname,basename} from 'node:path';
import {Readable} from 'node:stream';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {openProjectStore} from './project-store.mjs';
import {PROFILE,normalizePlan,framePlan,withTailAnchor} from './profile.mjs';
import {PRESENTATION_VERSION} from './dist/presentation-options.js';
import {applyPortableTake,canReusePortable} from './dist/portable-project.js';
import {hasApprovedAudio} from './dist/audio-review.js';
import {preparePortable,streamPortable,receivePortable,portableRoute} from './portable-project.mjs';

async function setup(t){
  const parent=tmpdir(),root=await mkdtemp(join(parent,'avatar-bundle-'));
  t.after(async()=>{
    assert.equal(dirname(root),parent);assert.match(basename(root),/^avatar-bundle-\w+$/u);
    await rm(root,{recursive:true,force:true});
  });
  for(const d of ['assets','decks','animations','jobs'])await mkdir(join(root,d));
  const projects=await openProjectStore(join(root,'projects'),PROFILE.id);
  return {root,projects,profile:PROFILE.id};
}
const asset=(n,ext)=>'a-'+n.repeat(16)+'.'+ext;
const png=Buffer.from('89504e470d0a1a0a','hex');
const wav=Buffer.from('RIFF0123WAVE hello world');
const video=Buffer.from('0000ftyp sample movie');
const base={profile:PROFILE.id,consent:true,mode:'lecture',title:'Only this project',stage:'studio',tailAnchor:true,
  anchor:asset('a','png'),motionRef:'',scenes:[{layout:'split',text:'Hello',language:'en',motion:'steady',avatar:'',
    videoSource:'new',audio:asset('b','wav'),audioApproval:{asset:asset('b','wav'),text:'Hello',language:'en'},
    broll:asset('d','png'),pages:[1]}]};
async function fixture(t){
  const ctx=await setup(t),{root,projects}=ctx;
  const deckId='deck-'+'e'.repeat(20),presentation={deckId,mode:'side-by-side',version:PRESENTATION_VERSION};
  const draft={...structuredClone(base),presentation,deckWork:{deckId,preview:{deckId},previewKey:JSON.stringify([deckId,'side-by-side'])},
    hidden:{apiKey:'SENSITIVE',directory:'Z:\\user\\privacy',authorization:'secret bearer'}};
  const record=await projects.create({type:'presentation',draft,backup:{...draft,title:'Previous'}});
  const deck=join(root,'decks',deckId);
  await mkdir(deck);
  await writeFile(join(deck,'deck.json'),JSON.stringify({id:deckId,projectId:record.id,kind:'pdf',pages:[{n:1,asset:draft.scenes[0].broll}]}));
  await writeFile(join(deck,'source.pdf'),'%PDF-test');
  for(const [a,content] of [[draft.anchor,png],[asset('b','wav'),wav],[asset('d','png'),png],[asset('f','mp4'),video],[asset('1','png'),'NOT_REFERENCED']])
    await writeFile(join(root,'assets',a),content);
  const job='j-'+'b'.repeat(16),dir=join(root,'jobs',job);await mkdir(dir);
  const s={kind:'full',status:'done',id:job,projectId:record.id,created:'2026-01-01',output:'/media/'+job+'/final.mp4',
    quality:{rows:{'01':{selected:2,attempts:[{n:1,part:'take-01.mp4'},{n:2,part:'take-01-a02.mp4',rawAsset:asset('f','mp4')}]}}}};
  await writeFile(join(dir,'status.json'),JSON.stringify(s));
  await writeFile(join(dir,'project.json'),JSON.stringify({kind:'full',projectId:record.id,plan:normalizePlan(draft)}));
  await writeFile(join(dir,'voice-01-aligned.wav'),wav);
  await writeFile(join(dir,'take-01-a02.mp4'),video);
  await writeFile(join(dir,'final.mp4'),video);
  return {ctx,record,deckId};
}
const pack=async(ctx,record)=>Buffer.concat(await Array.fromAsync(streamPortable(await preparePortable(ctx,record.id,record.rev))));
async function* fragmented(buffer){for(let i=0;i<buffer.length;i+=7)yield buffer.subarray(i,i+7);}
const unpack=(dest,buf)=>receivePortable(dest,Readable.from(fragmented(buf)),buf.length);
test('a moved partial batch exports the selected job-local takes and keeps a prior full movie and unmatched imported clips',async t=>{
  const {ctx,record}=await fixture(t),dest=await setup(t);
  const draft=record.draft,example=draft.scenes[0];
  const id='j-'+'c'.repeat(16),dir=join(ctx.root,'jobs',id);
  await mkdir(dir);
  const source=['First','Second'].map(text=>({...example,text,audioApproval:{...example.audioApproval,text}}));
  const rows={};
  for(const n of ['01','02']){
    const part='take-'+n+'-a02.mp4';
    rows[n]={selected:2,attempts:[{n:1},{n:2,part,rawAsset:asset('f','mp4')}]};
    await writeFile(join(dir,part),Buffer.concat([video,Buffer.from(n)]));
    await writeFile(join(dir,'voice-'+n+'-aligned.wav'),wav);
  }
  const status={kind:'full',partial:true,status:'done',id,projectId:record.id,created:'2026-02-01',quality:{rows}};
  await writeFile(join(dir,'status.json'),JSON.stringify(status));
  await writeFile(join(dir,'project.json'),JSON.stringify({...status,plan:normalizePlan({...draft,scenes:source})}));
  const old=asset('7','mp4');
  await writeFile(join(ctx.root,'assets',old),Buffer.concat([video,Buffer.from('prior')]));
  draft.portableMedia={clips:[{index:1,video:old}]};
  draft.scenes=[{...source[1],timelineTake:{id,scene:'02'}},
    {...example,timelineTake:{id,scene:'27'}},{...source[0],timelineTake:{id,scene:'01'}}];
  const updated=await ctx.projects.save(record.id,{rev:record.rev,draft});
  const copy=await unpack(dest,await pack(ctx,updated));
  const media=copy.draft.portableMedia;
  assert.deepEqual(await readFile(join(dest.root,'assets',media.final)),video);
  assert.deepEqual(media.clips.map(c=>c.index),[0,1,2]);
  for(const [i,suffix] of ['02','prior','01'].entries()){
    const clip=media.clips[i];
    assert.deepEqual(await readFile(join(dest.root,'assets',clip.video)),Buffer.concat([video,Buffer.from(suffix)]));
    assert.equal(canReusePortable(copy.draft,clip),i!==1);
  }
  // No full movie yet. Only the two selected clips and previously imported material should travel.
  const prior=join(ctx.root,'jobs','j-'+'b'.repeat(16),'status.json');
  const oldStatus=JSON.parse(await readFile(prior,'utf8'));
  await writeFile(prior,JSON.stringify({...oldStatus,partial:true}));
  const moved=await unpack(dest,await pack(ctx,updated));
  assert.equal(moved.draft.portableMedia.final,undefined);
  assert.deepEqual(moved.draft.portableMedia.clips.map(c=>c.index),[0,1,2]);
  // A changed dialogue can inspect a tracked take but never silently relink it.
  draft.scenes[0].text='Edited';
  draft.scenes[0].audioApproval={...draft.scenes[0].audioApproval,text:'Edited'};
  const edited=await ctx.projects.save(record.id,{rev:updated.rev,draft});
  const stale=await unpack(dest,await pack(ctx,edited));
  assert.equal(stale.draft.portableMedia.clips[0].basis,undefined);
  // An old editor reference to a different project cannot contribute files.
  await writeFile(join(dir,'status.json'),JSON.stringify({...status,projectId:'p-'+'d'.repeat(24)}));
  const foreign=await unpack(dest,await pack(ctx,edited));
  assert.deepEqual(foreign.draft.portableMedia.clips.map(c=>c.index),[1]);
});
test('portable reuse preserves original boundary audio without extending the input cap, but uses aligned audio for actual tail padding',async t=>{
  const {ctx,record}=await fixture(t),dest=await setup(t);
  const timingPath=join(ctx.root,'jobs','j-'+'b'.repeat(16),'voice-01.json');
  for(const [seconds,tailAnchor] of [[14.8,false],[14.792,true],[10,true]]){
    const timing=withTailAnchor(framePlan(seconds*PROFILE.sampleRate),tailAnchor);
    await writeFile(timingPath,JSON.stringify(timing));
    record.draft.tailAnchor=tailAnchor;
    const snapshot=normalizePlan(record.draft);
    await writeFile(join(dirname(timingPath),'project.json'),JSON.stringify({kind:'full',projectId:record.id,plan:snapshot}));
    record.rev=(await ctx.projects.save(record.id,{rev:record.rev,draft:record.draft})).rev;
    const {draft}=await unpack(dest,await pack(ctx,record));
    const [clip]=draft.portableMedia.clips,scene=draft.scenes[0],original=scene.audio;
    assert.notEqual(original,clip.audio);
    scene.captionTrack={audio:original,durationMs:Math.round(seconds*1000)};
    const useAligned=timing.tail?.applied===true;
    if(!useAligned)assert.throws(()=>framePlan(timing.frames*2000));
    assert.ok(applyPortableTake(draft,clip));
    assert.equal(scene.audio,useAligned?clip.audio:original);
    assert.equal(scene.avatar,clip.raw);
    assert.equal(scene.voiceSelected,scene.audio);
    assert.equal(scene.captionTrack.audio,scene.audio);
    assert.ok(hasApprovedAudio(scene));
    assert.equal(framePlan(scene.audio===original?timing.samples:timing.frames*2000).frames,timing.frames);
  }
});
test('an old archive with only frame-aligned duration metadata reuses the approved original near the cap',async t=>{
  const {ctx,record}=await fixture(t),dest=await setup(t);
  // Early packages did not store the source-audio preference.
  const initial=await unpack(dest,await pack(ctx,record));
  const old=initial.draft.portableMedia.clips[0];
  assert.equal(old.useOriginalAudio,undefined);
  old.seconds=356/24;
  const legacy=await dest.projects.save(initial.id,{rev:initial.rev,draft:initial.draft});
  const {draft}=await unpack(ctx,await pack(dest,legacy));
  const original=draft.scenes[0].audio;
  assert.ok(applyPortableTake(draft,draft.portableMedia.clips[0]));
  assert.equal(draft.scenes[0].audio,original);
  assert.throws(()=>framePlan(356*2000));
});
test('portable deck moves to fresh storage with ownership, approved clips and aligned audio; sensitive settings stay behind',async t=>{
  const {ctx,record,deckId}=await fixture(t),dest=await setup(t);
  const bytes=await pack(ctx,record);
  for(const sentinel of ['SENSITIVE','secret bearer','NOT_REFERENCED','privacy','status.json'])assert.equal(bytes.includes(sentinel),false);
  const copy=await unpack(dest,bytes);
  assert.notEqual(copy.id,record.id);assert.notEqual(copy.draft.presentation.deckId,deckId);
  assert.equal(copy.draft.consent,false);assert.equal(copy.backup.title,'Previous');
  const current=copy.draft.presentation.deckId,deckDir=join(dest.root,'decks',current);
  assert.equal(copy.draft.deckWork.preview.deckId,current);
  assert.equal(JSON.parse(copy.draft.deckWork.previewKey)[0],current);
  assert.equal(copy.backup.deckWork.deckId,current);
  const deck=JSON.parse(await readFile(join(deckDir,'deck.json'),'utf8'));
  assert.equal(deck.projectId,copy.id);assert.equal(deck.pages[0].asset,copy.draft.scenes[0].broll);
  assert.equal(await readFile(join(deckDir,'source.pdf'),'utf8'),'%PDF-test');
  const media=copy.draft.portableMedia,clip=media.clips[0];
  assert.deepEqual(await readFile(join(dest.root,'assets',media.final)),video);
  assert.deepEqual(await readFile(join(dest.root,'assets',clip.audio)),wav);
  assert.equal(canReusePortable(copy.draft,clip),true);
  assert.equal(canReusePortable({...copy.draft,nativeAspect:'9:16'},clip),false);
  assert.equal(canReusePortable(copy.draft,{...clip,basis:{...clip.basis,nativeAspect:'16:9'}}),false);
  const different=structuredClone(copy.draft);different.scenes[0].motion='point';
  assert.equal(canReusePortable(different,clip),false);
  const restored=await unpack(ctx,await pack(dest,copy));
  assert.notEqual(restored.id,record.id);assert.notEqual(restored.draft.anchor,record.draft.anchor);
  assert.equal((await ctx.projects.read(record.id)).draft.anchor,record.draft.anchor);
  assert.deepEqual(await readdir(join(dest.root,'jobs')),[]);
});
test('portable rejects a stale revision, damaged bytes, extra names, missing entries and source path traversal before publication',async t=>{
  const {ctx,record}=await fixture(t),dest=await setup(t);
  await assert.rejects(preparePortable(ctx,record.id,record.rev+1),{portableCode:'stale'});
  const bytes=await pack(ctx,record),damaged=Buffer.from(bytes);
  damaged[damaged.length-1]^=1;
  await assert.rejects(unpack(dest,damaged),{portableCode:'corrupt'});
  await assert.rejects(unpack(dest,bytes.subarray(0,-4)),{portableCode:'corrupt'});
  const badName=Buffer.from(bytes);badName.write('../run.txt',badName.indexOf('source.pdf'));
  await assert.rejects(unpack(dest,badName),{portableCode:'invalid'});
  const extra=Buffer.from(bytes),name=asset('b','wav');
  extra.write(asset('c','wav'),extra.lastIndexOf(name));
  await assert.rejects(unpack(dest,extra),{portableCode:'invalid'});
  for(const d of ['assets','decks','projects','animations','jobs'])assert.deepEqual(await readdir(join(dest.root,d)),[]);
});
test('portable HTTP one-time download and import carry HTML bytes as inert media, with only new task-free IDs',async t=>{
  const ctx=await setup(t),html='h-'+'e'.repeat(16)+'.html';
  const body='<div>Example</div><script>throw Error("must never run")</script>';
  await writeFile(join(ctx.root,'animations',html),body);
  const draft={profile:PROFILE.id,title:'Local animation',mode:'lecture',stage:'studio',scenes:[
    {animationHtml:html,animationMeta:{asset:html},voicePending:{id:'obsolete'},timelineTake:{id:'obsolete'}}]};
  const record=await ctx.projects.create({type:'free',draft});
  const srv=createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    void portableRoute({...ctx,req,res,path:url.pathname,url});
  });
  srv.listen(0,'127.0.0.1');await once(srv,'listening');
  t.after(()=>{srv.close();srv.closeAllConnections();});
  const base='http://127.0.0.1:'+srv.address().port+'/api/portable/';
  const info=await (await fetch(base+record.id+'/prepare?rev=1',{method:'POST'})).json();
  const download=base+'download/'+info.token;
  const bytes=Buffer.from(await (await fetch(download)).arrayBuffer());
  assert.equal(bytes.length,info.size);
  assert.equal((await fetch(download)).status,409);
  const imported=await fetch(base+'import',{method:'POST',headers:{'content-type':'application/octet-stream'},body:bytes});
  assert.equal(imported.status,201);
  const copy=await ctx.projects.read((await imported.json()).id),scene=copy.draft.scenes[0];
  assert.equal(scene.voicePending,undefined);assert.equal(scene.timelineTake,undefined);
  assert.notEqual(scene.animationHtml,html);assert.equal(scene.animationHtml,scene.animationMeta.asset);
  assert.equal(await readFile(join(ctx.root,'animations',scene.animationHtml),'utf8'),body);
});
test('portable stream preserves multi-chunk file content, binds caption IDs and refuses a foreign deck',async t=>{
  const {ctx,record,deckId}=await fixture(t),dest=await setup(t);
  const data=Buffer.concat([wav,Buffer.alloc(120001,0xf1),Buffer.alloc(290000,0x18)]);
  await writeFile(join(ctx.root,'assets',asset('b','wav')),data);
  const draft=record.draft;
  draft.scenes[0].captionTrack={audio:draft.scenes[0].audio,language:'en',text:'Hello',
    durationMs:800,cues:[{start:0,end:400,text:'Hello',translation:'你好'},
      {start:400,end:800,text:'Example',translation:asset('b','wav')}],portrait:false,style:'classic',v:1};
  const updated=await ctx.projects.save(record.id,{rev:record.rev,draft});
  const bundle=await preparePortable(ctx,record.id,updated.rev);
  const moved=await receivePortable(dest,Readable.from(streamPortable(bundle)),bundle.size);
  const scene=moved.draft.scenes[0];
  assert.equal(scene.captionTrack.audio,scene.audio);
  assert.notEqual(scene.audio,draft.scenes[0].audio);
  assert.deepEqual(scene.captionTrack.cues,draft.scenes[0].captionTrack.cues);
  assert.deepEqual(normalizePlan(moved.draft).scenes[0].captionTrack,scene.captionTrack);
  assert.deepEqual(await readFile(join(dest.root,'assets',scene.audio)),data);
  const foreign=await ctx.projects.create({type:'presentation',draft});
  assert.equal(foreign.draft.presentation.deckId,deckId);
  await assert.rejects(preparePortable(ctx,foreign.id,foreign.rev),{portableCode:'missing'});
});
