import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PROFILE} from './profile.mjs';
import {createPresenterShelf,estimateWork,productionReport,analyzeSeams} from './production-tools.mjs';
import {compareEdges} from './seam-tools.mjs';
import {motionPage} from './studio-motion.mjs';
import {studioStyle} from './dist/studio-design.js';

test('multiple looks keep separate IDs, no project text or consent, stale archive rejected',async()=>{
  const root=await mkdtemp(join(tmpdir(),'looks-')),shelf=createPresenterShelf({root,requireAsset:async x=>x,checkAnchor:async()=>({width:1536,height:1152})});
  const values={action:'add',name:'J',look:'A',anchor:'a-1234567890abcdef.png',anchorApproved:true,consent:true,stage:'studio',motion:'count',notes:'sensitive'};
  await assert.rejects(shelf({...values,consent:false}));
  const [a,b]=await Promise.all([shelf(values),shelf({...values,look:'B'})]);
  assert.notEqual(a.id,b.id);
  assert.equal(a.notes,undefined);assert.equal(a.consent,undefined);
  assert.equal((await shelf({action:'list'})).looks.length,2);
  const req={action:'archive',id:a.id,rev:1,archived:true};
  await shelf(req);await assert.rejects(shelf(req));
  await assert.rejects(shelf({action:'select',id:a.id,rev:2}));
  await shelf({...req,archived:false,rev:2});
  assert.equal((await shelf({action:'select',id:a.id,rev:3})).size,'1536×1152');
});

test('preflight uses actual audio, separates explicit reuse and reports missing visuals and consent',async()=>{
  const audio='a-0000000000000001.wav',avatar='a-0000000000000002.mp4',anchor='a-0000000000000003.png';
  const ctx={text:'Read me.',language:'en'},s={layout:'host',...ctx,audio,audioApproval:{...ctx,asset:audio},motion:'steady',visual:{title:'Hello'}};
  const plan={profile:PROFILE.id,title:'fixture',mode:'lecture',tailAnchor:true,anchor,anchorApproved:true,stage:'studio',scenes:[s,
    {...s,videoSource:'reuse',avatar},{...s,layout:'board',broll:'a-0000000000000004.jpg'}]};
  const report=await productionReport({plan,owner:{type:'free'},root:tmpdir(),recent:[],
    requireAsset:async x=>{if(x.endsWith('.jpg'))throw Error('missing');return x;},
    probe:async(_,x)=>({streams:[x===audio?{codec_type:'audio',duration:4}:{codec_type:'video',width:1024,height:768,avg_frame_rate:'24/1',nb_frames:96}]})});
  assert.deepEqual(report.rows.map(r=>r.mode),['new','reuse','board']);
  assert.deepEqual(report.rows.map(r=>r.errors),[[],[],['visual']]);
  assert.deepEqual(report.problems,['consent']);assert.equal(report.estimate,null);
  assert.ok(report.total>12&&report.total<13);
});
test('HTML source range and destination timing are checked independently before generation',async()=>{
  const root=await mkdtemp(join(tmpdir(),'studio-animation-preflight-'));
  const name='h-0123456789abcdef.html';
  await mkdir(join(root,'animations'));
  await writeFile(join(root,'animations',name),'<script type="application/json" id="avatar-animation">{"duration":12}</script>');
  const audio='a-0000000000000001.wav',text='An example.',language='en';
  const testClip=async animation=>{
    const s={text,language,layout:'board',motion:'steady',animationHtml:name,animation,audio,audioApproval:{asset:audio,text,language}};
    const plan={profile:PROFILE.id,title:'example',mode:'lecture',stage:'studio',consent:true,scenes:[s]};
    const result=await productionReport({root,plan,owner:{type:'free'},recent:[],requireAsset:async x=>x,
      probe:async()=>({streams:[{codec_type:'audio',duration:6.25}]})});
    return result.rows[0];
  };
  assert.equal((await testClip({start:0,end:8})).visualIssue,'animation.rangeTooLong');
  assert.equal((await testClip({start:10,end:13})).visualIssue,'animation.rangeInvalid');
  assert.deepEqual((await testClip({start:2,end:8.2})).errors,[]);
});
test('no guessed estimate on cold start, no model cost for board and reuse, stable median',()=>{
  const history=[1,2,60].map(model=>({kind:'full',status:'done',stats:{videoSeconds:4,modelSeconds:model*4,compositionSeconds:1,joinSeconds:1},
    quality:{rows:{'01':{selected:1,attempts:[{n:1,modelSeconds:model*4}]}}}}));
  const rows=[{mode:'new',seconds:5},{mode:'reuse',seconds:6},{mode:'board',seconds:3}];
  assert.equal(estimateWork(history,rows).estimate,17);
  assert.equal(estimateWork([],rows).estimate,null);
  assert.equal(estimateWork(history,rows.slice(1)).estimate,5);
});
test('preflight prices mixed H3, animation, reuse and post-only work separately without guessing missing rates',()=>{
  const rates={model:29,animation:3,render:1,fresh:1,reuse:.5,board:.25,animated:2};
  const mixed={kind:'full',status:'done',stats:{videoSeconds:20,joinSeconds:2},runClock:{videoRates:rates}};
  const rows=[{mode:'new',seconds:5},{mode:'reuse',seconds:4},{mode:'board',animation:true,seconds:6},
    {mode:'board',seconds:1},{mode:'new',animation:true,seconds:4}];
  const estimate=estimateWork([mixed],rows);
  assert.equal(estimate.estimate,Math.ceil(5*30+4*.5+6*5+.25+4*34+2));
  assert.equal(estimate.postEstimate,Math.ceil(5*.5+4*.5+6*5+.25+4*5+2));
  for(const patch of [{operation:'rerun'},{retried:true},{videoRates:{...rates,animation:null}}]){
    assert.equal(estimateWork([{...mixed,runClock:{videoRates:rates,...patch}}],rows).estimate,null);
  }
  const oldMixed={...mixed,runClock:{},stats:{...mixed.stats,modelSeconds:261,compositionSeconds:30},
    quality:{rows:{a:{selected:1,attempts:[{n:1,modelSeconds:261}]},b:{selected:1,attempts:[{n:1,modelSeconds:0}]}}}};
  assert.equal(estimateWork([oldMixed],[rows[0]]).estimate,null);
  assert.equal(estimateWork([oldMixed],[rows[0]]).postEstimate,8);
});
function sound(level){
  const buf=Buffer.alloc(12000);for(let i=0;i<buf.length;i+=2)buf.writeInt16LE(level,i);return buf;
}
test('seam indicators measure first/last windows, deliberate slide cuts are not camera jumps',()=>{
  const stable={image:Buffer.alloc(4800,50),audio:sound(8000)};
  assert.deepEqual(compareEdges(stable,stable).flags,[]);
  assert.deepEqual(compareEdges(stable,{image:Buffer.alloc(4800,85),audio:sound(1000)}).flags,['pose','background','gain']);
  assert.deepEqual(compareEdges(stable,{board:true,audio:sound(0)}).flags,['cut','pause']);
  const end=sound(10000);end.fill(0,10000);const start=sound(10000);start.fill(0,0,2000);
  assert.ok(Math.abs(compareEdges({audio:end},{audio:start}).gap-.24)<.06);
});
test('uses published selections, not newer pending attempts; never reads a movie as a whole',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'cut-')),files=[];
  const scenes=[{id:'01'},{id:'02'}];
  for(const s of scenes)await writeFile(join(dir,'voice-'+s.id+'.json'),JSON.stringify({frames:96}));
  const job={output:'final',quality:{revisions:[{output:'final',selections:{'01':1,'02':2}}]}};
  const result=await analyzeSeams({dir,scenes,job,ff:async (_,args)=>{
    files.push(args[args.indexOf('-i')+1]);return {stdout:args.includes('rawvideo')?Buffer.alloc(4800):sound(2000)};
  }});
  assert.deepEqual(files,['scene-01-raw.mp4','take-01.mp4','scene-02-a02-raw.mp4','take-02-a02.mp4']);
  assert.equal(result.cuts[0].at,4);assert.deepEqual(result.cuts[0].flags,[]);
});
test('preset names work in both languages; local font stacks require no web font URLs',()=>{
  for(const [key,zh,en] of [['mint','薄荷实验室','Mint lab'],['ink','水墨信笺','Ink on paper'],['signal','霓虹电台','Neon radio'],['sun','杏黄手帐','Apricot journal']]){
    for(const text of [zh,en])assert.equal(studioStyle(text).design.theme,key);
    const html=motionPage({kind:'flow',items:[{label:'Test'}]},{left:{safe:true,x:0,y:0,w:320,h:200}},3,{theme:key});
    assert.match(html,/src:local\(/u);assert.doesNotMatch(html,/url\(|https:\/\//iu);
  }
});

