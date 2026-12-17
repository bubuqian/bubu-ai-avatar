// Test the shared MCP/CLI contract against an in-memory, revisioned project.
// qa-agent-pipeline also exercises a real local render, edit, and subtitle export.
import test from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {client} from './agent-client.mjs';
import {validate,toolsFor} from './agent-contract.mjs';
import {pipeline} from './agent-pipeline.mjs';
import {normalizePlan} from './profile.mjs';
import {performanceInput,parsePerformanceResult} from './performance.mjs';

const projectId='p-'+'e'.repeat(24),jobId='j-'+'1'.repeat(16);
const html='h-'+'a'.repeat(16)+'.html',image='a-'+'a'.repeat(16)+'.png';
const voice='a-'+'b'.repeat(16)+'.wav',movie='a-'+'c'.repeat(16)+'.mp4';
const animationHtml=resolve('fixtures','Demo 演示.html');
const animation={start:.5,end:2,fit:'loop',layer:'transparent',at:.25,until:3.5};
const meta={duration:3,windows:[{title:'Card',start:.5,end:2}]};
const preview='/animation-preview/preview-'+'4'.repeat(24)+'.mp4';
const captionTrack={style:'contrast',cues:[{start:120,end:1980,text:'试着换个角度。',translation:'Try a different view.'},
  {start:1990,end:3540,text:'看清楚了吗？'}]};
const first={text:'试着换个角度，看清楚了吗？',kind:'overlay',title:'视角',audio:'track.wav',captionTrack,animationHtml,animation};
const base={type:'explainer',language:'zh',title:'Test',consent:true,anchorApproved:true,anchor:'portrait.png',scenes:[first]};
const reference=p=>({projectId,rev:p.rev});

function fixture(){
  let project,job,snapshot;
  const calls=[];
  const api=async(route,body)=>{
    calls.push([route,body]);
    if(route==='projects')project=structuredClone({...body,id:projectId,rev:1});
    else if(route==='projects/'+projectId){
      if(body){
        assert.equal(body.rev,project.rev);
        project=structuredClone({...project,draft:body.draft,rev:body.rev+1});
      }
    }else if(route==='anchor/check')return {width:1024,height:768};
    else if(route==='audio/info')return {seconds:4,alignedSeconds:4};
    else if(route==='animations/video-info')return {duration:10};
    else if(route==='animations/preview')return {url:preview,start:body.start,duration:body.seconds,fps:12,frames:Math.ceil(body.seconds*12)};
    else if(route==='production/report')return {rows:body.plan.scenes.map(()=>({mode:'new',errors:[]})),problems:[]};
    else if(route==='jobs'){
      assert.equal(body.kind,'full');
      snapshot={projectId,plan:normalizePlan(body.plan)};
      job={id:jobId,projectId,kind:'full',status:'done',output:'/media/'+jobId+'/final.mp4',
        quality:{rows:{'01':{selected:1,attempts:[{n:1,rawAsset:movie}]}}}};
      return job;
    }else if(route.startsWith('jobs?project='))return {items:job?[job]:[],total:job?1:0};
    else if(route==='jobs/'+jobId+'/recompose')return {...job,id:'j-'+'2'.repeat(16)};
    else throw Error('Unexpected request: '+route);
    return structuredClone(project);
  };
  const ctx={api,lang:'en',html:async path=>{assert.equal(path,animationHtml);return {asset:html,meta};},
    asset:async path=>path.endsWith('.png')?image:path.endsWith('.mp4')?movie:voice,snapshot:async()=>structuredClone(snapshot)};
  const run=(command,input)=>{validate(command,input);return pipeline(command,input,ctx);};
  const edit=(p,patch)=>run('edit',{...reference(p),scene:1,patch});
  const approve=p=>run('approve',{...reference(p),tracks:[{scene:1,asset:voice}],listened:true});
  return {run,edit,approve,calls,get project(){return project;}};
}

test('strict extension contract: unknown editor internals, stored IDs and remote files cannot be submitted',async()=>{
  for(const lang of ['zh','en'])for(const command of ['edit','preview','srt'])
    assert.ok(toolsFor(lang).some(t=>t.name==='avatar_'+command&&t.description));
  for(const patch of [{timelineTake:null},{captionTrack:{audio:voice}},{animation:{path:'x'}},
    {rawPrompt:'arbitrary'},{audioApproval:{}},{graphic:{kind:'card',file:'x'}},{cues:[{kind:'palm',when:'whole',direction:'x'}]}])
    assert.throws(()=>validate('edit',{projectId,rev:1,scene:1,patch}),/Unknown field/u);
  for(const path of [html,'https://example.invalid/video.html',String.raw`\\host\share\clip.html`,resolve('test.mp4')])
    await assert.rejects(client().html(path),/absolute|extension/u);
});

test('standalone and project HTML preview use the existing source store and never submit production',async()=>{
  const {run,calls}=fixture();
  const sample=await run('preview',{animationHtml,start:1,seconds:.5,layer:'transparent'});
  assert.equal(sample.output,preview);assert.deepEqual(sample.animationMeta,meta);
  assert.deepEqual(calls[0],['animations/preview',{asset:html,start:1,seconds:.5,layer:'transparent'}]);
  const created=await run('create',base);
  const clip=await run('preview',{...reference(created),scene:1});
  assert.equal(clip.layer,'transparent');assert.equal(clip.duration,1.5);assert.equal(clip.start,.5);
  await assert.rejects(run('preview',{projectId,scene:1,animationHtml}));
  await assert.rejects(run('preview',{animationHtml,start:0,seconds:16}));
  await assert.rejects(run('srt',{projectId,jobId}),/belong/u);
  assert.equal(calls.filter(([route])=>route==='jobs'||route.endsWith('/srt')).length,0);
});

test('round-trip HTML overlay, bilingual captions, video replacement and fallback without a new take',async()=>{
  const f=fixture(),{run,edit,approve}=f;
  const created=await run('create',base);
  assert.equal(created.next,'approve');assert.equal(created.scenes[0].mediaType,'html');
  assert.deepEqual(created.scenes[0].animationMeta,meta);
  assert.equal(f.project.draft.scenes[0].animationHtml,html);
  assert.ok(!JSON.stringify(f.project).includes('fixtures'));
  const approved=await approve(created);
  assert.deepEqual(approved.scenes[0].captionTrack,{durationMs:4000,...captionTrack});
  const rendered=await run('render',reference(approved));
  const take=structuredClone(f.project.draft.scenes[0].timelineTake);
  const row=(await run('inspect',{projectId})).scenes[0];
  const revised=await edit(rendered,{title:'另一个视角',body:'左 | 右',animation:row.animation,captionTrack:row.captionTrack});
  assert.deepEqual(revised.scenes[0].animation,animation);assert.equal(revised.scenes[0].audioApproved,true);
  const video=await edit(revised,{broll:'other.mp4',animation:{start:1,end:2,at:.1,until:3,fit:'hold'}});
  assert.equal(video.scenes[0].mediaType,'video');assert.equal(video.scenes[0].animationMeta.duration,10);
  assert.equal(f.project.draft.scenes[0].animationHtml,undefined);
  const board=await edit(video,{kind:'board',broll:'cover.png',captionTrack:{style:'warm'}});
  assert.equal(board.scenes[0].mediaType,'image');assert.equal(board.scenes[0].animation,undefined);
  const clean=await edit(board,{kind:'overlay',clearVisual:true,captionTrack:{reset:true}});
  assert.equal(clean.scenes[0].mediaType,undefined);assert.equal(clean.scenes[0].captionTrack,undefined);
  assert.deepEqual(f.project.draft.scenes[0].timelineTake,take);
  assert.equal((await run('report',reference(clean))).postOnly,true);
  assert.equal((await run('render',reference(clean))).postOnly,true);
  assert.equal(f.calls.filter(([r])=>r==='jobs').length,1);
});

test('stale revisions and invalid ranges, caption widths, times or visual roles do not save',async()=>{
  const f=fixture(),created=await f.run('create',base),approved=await f.approve(created);
  const before=structuredClone(f.project);
  await assert.rejects(f.edit(created,{title:'old'}),/outdated/u);
  for(const patch of [{},{clearVisual:true,animationHtml},{kind:'board'},{animation:{at:4}},
    {animation:{start:0,end:3.1}},{animation:{start:1,end:1.1}},{animation:{at:1,until:1.01}},
    {animation:{at:.5,until:4.1}},{broll:'file.mp4',animation},{captionTrack:{durationMs:2010,...captionTrack}},
    {captionTrack:{cues:[{start:0,end:6000,text:'x'}]}},{captionTrack:{cues:[{start:0,end:500,text:'x',translation:'字'.repeat(33)}]}},
    {captionTrack:{cues:[{start:0,end:500,text:'x',translation:'a\nb'}]}}])
    await assert.rejects(f.edit(approved,patch));
  assert.deepEqual(f.project,before);
});

test('motion and text changes require fresh approval; even reapproved edits cannot auto-regenerate a previous take',async()=>{
  const f=fixture(),{run,edit,approve}=f;
  const approved=await approve(await run('create',base));
  const firstTake=await run('render',reference(approved));
  const same=await edit(firstTake,{motion:'steady'});
  assert.equal(same.scenes[0].audioApproved,true);
  const cues=[{when:'phrase',kind:'palm',cue:'角度'}];
  const motion=await edit(same,{cues});assert.deepEqual(motion.scenes[0].cues,cues);
  assert.equal(motion.next,'approve');assert.equal(motion.scenes[0].audioApproved,false);
  assert.equal((await run('render',reference(motion))).ready,false);
  const reviewed=await approve(motion);
  assert.equal((await run('render',reference(reviewed))).reason,'changedTake');
  await assert.rejects(edit(reviewed,{text:'这一段是重新编写的台词。'}),/phrase.*cues:\[\]/u);
  const changed=await edit(reviewed,{text:'这一段是重新编写的台词。',cues:[]});
  assert.equal(changed.scenes[0].jobId,jobId);assert.equal(changed.scenes[0].captionTrack,undefined);
  assert.equal(changed.scenes[0].audioApproved,false);assert.deepEqual(changed.tracks,[]);
  await assert.rejects(approve(changed),/Stale/u);
  assert.equal((await run('render',reference(changed))).ready,false);
  assert.equal(f.calls.filter(([r])=>r==='jobs').length,1);
});

test('shortening text retains opening, unique phrase and closing gestures; ambiguous anchors fail atomically',async()=>{
  const f=fixture(),{run,edit}=f;
  const cues=[{when:'opening',kind:'palm',cue:''},{when:'phrase',kind:'compare',cue:'两个版本'},
    {when:'closing',kind:'nod',cue:''}];
  const p=await run('create',{...base,type:'manuscript',scenes:[{text:'今天我们一起看一下这两个版本，看看有什么不同。',cues}]});
  const changed=await edit(p,{text:'看看这两个版本，有什么不同？'});
  assert.deepEqual(changed.scenes[0].cues,cues);
  assert.deepEqual(normalizePlan(f.project.draft).scenes[0].actionPlan.cues.map(c=>c.kind),['palm','compare','nod']);
  assert.deepEqual(changed.production.scenes[0].gestures.map(g=>g.when),['opening','phrase','closing']);
  const previous=structuredClone(f.project);
  await assert.rejects(edit(changed,{text:'两个版本之外，还有两个版本。'}),/unique/u);
  await assert.rejects(edit(changed,{text:'这里没有锚词。'}),/gestur/u);
  assert.deepEqual(f.project,previous);
  const cleared=await edit(changed,{cues:[]});
  assert.equal(cleared.scenes[0].cues,undefined);
  assert.ok(cleared.production.scenes[0].gestures.some(g=>g.kind==='natural'));
});

test('revalidates a saved web performance plan against revised dialogue instead of dropping it',async()=>{
  const f=fixture(),{edit}=f;
  const p=await f.run('create',{...base,type:'manuscript',scenes:[{text:'看看这两个版本，有什么不同？'}]});
  const scene=f.project.draft.scenes[0];
  scene.directionMode='ai';
  const beat={anchor:'两个版本',timing:'on_phrase',hand:'compare',head:'none',gaze:'none',face:'none'};
  scene.performancePlan=parsePerformanceResult(JSON.stringify({beats:[beat]}),performanceInput(scene));
  const updated=await edit(p,{text:'两个版本，对比一下。'});
  const approved=normalizePlan(f.project.draft).scenes[0];
  assert.equal(approved.directionMode,'ai');
  assert.deepEqual(approved.performancePlan.beats,[beat]);
  await assert.rejects(edit(updated,{text:'只有一个。'}),/phrase/u);
  await edit(updated,{cues:[]});
  assert.equal(normalizePlan(f.project.draft).scenes[0].performancePlan,undefined);
});
