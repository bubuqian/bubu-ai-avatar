// Real pipeline and candidate store, synthetic timing and frame sink. No media models or browser.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {directorService} from './director.mjs';
import {pipeline} from './agent-pipeline.mjs';
import {validate,toolsFor} from './agent-contract.mjs';
import {artRole,creativeGuide,capabilities} from './native-director.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {PRESENTATION_VERSION} from './dist/presentation-options.js';
import {PROFILE} from './profile.mjs';

const id='p-'+'2'.repeat(24),audio='a-1111111111111111.wav',anchor='a-2222222222222222.png';
const deck={id:'deck-'+'4'.repeat(20),pages:[{n:1,text:'A circle folds in half.'}]};
const html='<!DOCTYPE html><canvas></canvas><script>window.avatarAnimation={seek(t){}}</script>';
const key={projectId:id,rev:3,scene:1};
const mediaText='A circle folds in half.';
async function harness(type='explainer',overlay=false){
  const root=await mkdtemp(join(tmpdir(),'bubu-native-qa-'));
  for(const dir of ['animations','animation-previews'])await mkdir(join(root,dir));
  const s={text:mediaText,language:'en',motion:'count',audio,audioApproval:{asset:audio,text:mediaText,language:'en'},
    layout:overlay?'layered':'board',visual:{kind:'card',title:'Fold'},directorBrief:'Fold with the narration.'};
  const d={mode:'lecture',profile:PROFILE.id,stage:'studio',tailAnchor:true,consent:true,anchorApproved:true,anchor,scenes:[s]};
  if(type==='explainer'){
    d.explainer={version:EXPLAINER_VERSION};s.explainerKind=overlay?'overlay':'board';
  }else{
    d.presentation={version:PRESENTATION_VERSION,mode:'studio',deckId:deck.id};
    s.pages=[1];s.evidence=[{page:1,quote:'circle folds'}];
    s.graphic={kind:'card',title:'Fold',summary:'',items:[],unit:'',animation:'reveal'};
  }
  const project={id,type,rev:key.rev,draft:d},clone=()=>structuredClone(project);
  const flag={turns:0,frames:0,blank:false,busy:false};
  const service=directorService({root,projects:{read:clone},requireAsset:async f=>join(root,f),readDeck:async()=>deck,
    turn:async()=>{flag.turns++;throw Error('unexpected provider');},
    mediaTools:{
      normalizeAudio:async()=>({seconds:4}),alignCaptions:async()=>({track:{cues:[{text:s.text,start:0,end:3850}]}}),
      directorSafeAreas:async()=>({left:{x:16,y:44,w:280,h:280}}),
      previewDirectorScene:async({scene,seconds,output,html:code})=>{
        assert.equal(scene.explainerKind,overlay?'overlay':'board');assert.equal(seconds,4);
        assert.equal(code,html);await writeFile(output,'fixture');
        return {captureMode:'seek',checks:{blank:flag.blank,suspect:false}};
      },
      reviewFrames:async({video})=>{flag.frames++;assert.equal(await readFile(video,'utf8'),'fixture');
        return {image:Buffer.from('fixture'),times:[0,1,2,3]};}
    }});
  const ctx={lang:'en',readArt:async file=>{assert.equal(file,'fixture.html');return html;},api:async(route,input)=>{
    if(route==='projects/'+id){
      if(input){assert.equal(input.rev,project.rev);project.rev++;project.draft=input.draft;}
      return clone();
    }
    if(route==='progress?projectId='+id)return {tasks:flag.busy?[{id:'fixture',projectId:id}]:[]};
    if(route.startsWith('director/'))return service(route.split('/')[1],input);
    assert.fail('Unexpected route: '+route);
  }};
  return {flag,project,run:(cmd,raw)=>{validate(cmd,raw);return pipeline(cmd,raw,ctx);}};
}

test('no external author selected; tools available with no server; native path cannot pass a provider',()=>{
  assert.equal(capabilities('zh',false,0).next,'start');
  assert.equal(capabilities('en',true,0).next,'restart');
  assert.equal(capabilities('en',true,1).requiresExtraLLM,false);
  for(const lang of ['en','zh']){
    const guide=creativeGuide(lang,'presentation');
    assert.equal(guide.author,'agent');assert.equal(guide.mode,'studio');
    assert.equal(/\p{Script=Han}/u.test(guide.spec.rules[0]),lang==='zh');
    for(const cmd of guide.workflow)assert(toolsFor(lang).some(item=>item.name==='avatar_'+cmd));
  }
  for(const change of [{},{html,animationHtml:'abc'},{html,provider:'api'},{html,vision:true}])
    assert.throws(()=>validate('submit_art',{...key,briefId:'fixture',...change}));
  assert.equal(artRole({presentation:{mode:'slides'}},{layout:'board',graphic:{}}),null);
});

for(const type of ['explainer','presentation'])for(const overlay of [true,false]){
  test('native handoff, review and explicit adoption: '+type+(overlay?' overlay':' board'),async()=>{
    const {run,project,flag}=await harness(type,overlay),ref={projectId:id};
    flag.busy=true;
    assert.equal((await run('next_step',ref)).next,'progress');
    flag.busy=false;
    assert.equal((await run('next_step',ref)).next,'scene_brief');
    const {briefId,brief}=await run('scene_brief',key);
    assert.equal(brief.seconds,4);assert.equal(brief.timeline[0].end,3850);
    assert.equal(Boolean(brief.safeAreas),overlay);
    assert(!JSON.stringify(brief).includes(anchor));
    if(type==='presentation')assert.equal(brief.presentation.evidence[0].quote,'circle folds');
    const pilot=await run('submit_art',{...key,briefId,...(overlay?{html}:{animationHtml:'fixture.html'})});
    assert.equal(pilot.engine,'Agent');assert.equal(pilot.reviewed,false);
    assert.equal(pilot.media.animation.layer,overlay?'transparent':undefined);
    assert.equal(project.draft.scenes[0].animationHtml,undefined);
    const next=await run('next_step',ref);
    assert.equal(next.next,'review_art');assert.equal(next.previous,pilot.previous);
    const choice={...key,previous:next.previous};
    assert.equal((await run('review_art',choice)).sheet,undefined);
    assert.equal(flag.frames,0);
    const receipt=await run('review_art',{...choice,frames:true});
    assert.match(receipt.sheet,/^preview-\w+\.jpg$/u);
    assert.equal(flag.frames,1);
    await assert.rejects(run('adopt_art',{...choice,reviewed:false}));
    const saved=await run('adopt_art',{...choice,reviewed:true});
    assert.equal(saved.scenes[0].currentArt,pilot.previous);
    assert.equal((await run('next_step',ref)).next,'report');
    assert.equal(saved.rev,4);
    await assert.rejects(run('submit_art',{...key,rev:4,briefId,html}));
    await assert.rejects(run('rehearse',{...choice,rev:4}));
    assert.equal(flag.turns,0);
  });
}
test('stale cue sheets, stale citations, hidden layers and missing approvals never create usable art',async()=>{
  const {run,project,flag}=await harness('presentation');
  const {briefId}=await run('scene_brief',key),submit=()=>run('submit_art',{...key,briefId,html});
  flag.blank=true;await assert.rejects(submit(),{errorId:'director.badArt'});
  assert.equal((await run('last_art',key)).candidate,null);
  flag.blank=false;
  const s=project.draft.scenes[0];
  s.evidence[0].quote='Invented claim';
  await assert.rejects(submit(),{errorId:'director.stale'});
  await assert.rejects(run('scene_brief',key));
  s.audioApproval.needsReview=true;
  await assert.rejects(run('scene_brief',key),{errorId:'director.inputs'});
  assert.equal(flag.turns,0);
});
