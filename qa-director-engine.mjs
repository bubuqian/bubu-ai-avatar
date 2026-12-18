// No model, network, user project, or paid API. The integration fixture below
// exercises the production offline HTML renderer with synthetic audio.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename} from 'node:path';
import {directPlan} from './director-plan.mjs';
import {previousBeats,directorTiming} from './dist/explainer-options.js';
import {createArt,directorService} from './director.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {ff,probe} from './render.mjs';

const privateInput={provider:'api',key:'fixture-secret-not-a-real-key',baseUrl:'https://private-origin.invalid/v1',
  images:['private-image.jpg'],voiceRef:'private-voice.wav',internalPath:'private-folder/recording.wav'};
const assertPublic=value=>assert.doesNotMatch(JSON.stringify(value),
  /fixture-secret|private-origin|private-image|private-voice|private-folder|bubu-director-|director-qa-/iu);
const answer=output=>({engine:'fixture',text:JSON.stringify(output)});
const direction={kind:'overlay',motion:'question',text:'请你猜一猜，一张纸对折一次，有几层？再对折一次，又有几层？',
  title:'猜一猜',body:'每次对折，层数翻倍。',directorBrief:'每次听见对折，纸张贴合一次。',source:''};
const concept='用一张纸演示倍增。';
const plan=(...rows)=>answer({concept,scenes:rows.map(r=>({...direction,...r}))});
const testHtml=(color='red')=>'<!doctype html><style>body{background:#202040;margin:0}div{height:40vh;width:30vw}</style><div></div>'+
  '<script>window.avatarAnimation={seek(t){const d=document.querySelector("div");d.style.background="'+color+'";'+
  'd.style.transform="translateX("+(150*t)+"px)"}}</script>';
const design=html=>answer({html,changes:'Show the diagram.'});
const accept=answer({verdict:'accept',notes:'Readable.',html:''});
const review=html=>answer({verdict:'revise',notes:'Improve contrast.',html});
test('director binds preceding comparisons without sending private assets, source notes or later reveals',()=>{
  const before={text:'Book: +200, coffee: -360',directorBrief:'Coffee left, book right',voiceRef:'private-voice.wav',
    audio:'private-voice.wav',directorConcept:'private-folder',animationHtml:'secret.html',source:'private-origin',
    graphic:{title:'Sales',items:[{label:'Book',value:'+200',secret:'private-image'}]}};
  const d=[{text:'too old'},before,{text:'current setup'},{text:'now'},{text:'future answer'}];
  const beats=previousBeats(d,3);
  assertPublic(beats);
  assert.deepEqual(beats.map(b=>b.scene),[2,3]);
  assert.equal(beats[0].direction,before.directorBrief);
  assert.equal(beats[0].items[0].value,'+200');
  assert.doesNotMatch(JSON.stringify(beats),/future answer|too old|secret.html/);
  assert.deepEqual(previousBeats(d,0),[]);
  assert.deepEqual(directorTiming([{kind:'board',estimateSeconds:8},{kind:'board',estimateSeconds:4},
    {kind:'overlay',estimateSeconds:10,graphic:{}},{kind:'board',estimateSeconds:3}]),
    {seconds:25,presenterPercent:40,longestBoard:12,custom:3});
});

test('duration retry uses the last validated copy; retain the closer draft only when within review limits',async()=>{
  let calls=0;
  const text='书'.repeat(38);
  const d=await directPlan({topic:'bookshop',language:'zh',seconds:16},async(_,data)=>{
    if(++calls===1)return plan({text},{text});
    assert.deepEqual(data.previousDraft.lines,[text,text]);
    assert(data.narrationBudget.approximateLength<76);
    return plan({text:'书'.repeat(30)},{text:'书'.repeat(31)});
  });
  assert.equal(calls,2);assert.equal(d.timing.seconds,15.6);
  const retained=await directPlan({topic:'books',language:'zh',seconds:16},async(_,data)=>
    data.retry?plan({motion:'walk'}):plan({text},{text}));
  assert.equal(retained.durationOffTarget,true);
  assert.equal(retained.scenes.length,2);
});
const brief={seconds:2,language:'zh',layout:'overlay',narration:direction.text};

test('director plan keeps the supplied script, including punctuation, and limits invalid retries',async()=>{
  const lines=['你看到几个方块？','把左边这一排移过来，再数一次。'];
  const raw={...privateInput,language:'zh',script:lines.join('\n'),seconds:10};
  let calls=0;
  const result=await directPlan(raw,async(settings,data,envelope)=>{
    calls++;
    assert.equal(settings.key,privateInput.key);
    assert.equal(envelope.name,'avatar_director_plan');
    assertPublic({data,envelope});
    if(calls===1)return plan({text:lines[0].replace('？','。')},{text:lines[1]});
    assert(data.retry);return plan({text:lines[0]},{text:lines[1],kind:'board'});
  });
  assert.equal(calls,2);assertPublic(result);
  assert.deepEqual(result.scenes.map(s=>s.text),lines);
  assert.equal(result.scenes[0].language,'zh');
  assert.equal(result.scenes[1].kind,'board');
  for(const candidate of [plan({text:lines.join(''),kind:'host'}),plan({text:lines.join(''),motion:'unknown'}),
    plan({text:lines.join(''),directorBrief:''}),plan({text:lines.toReversed().join('')}),{text:'invalid JSON'}]){
    let tries=0;
    await assert.rejects(directPlan(raw,async()=>{tries++;return candidate;}),{uiId:'director.planInvalid'});
    assert.equal(tries,2);
  }
});

test('topic-only plan checks requested duration and separates credentials from creative input',async()=>{
  const params={...privateInput,topic:'一张纸能有几层？',language:'zh',style:'剪纸',audience:'家长',seconds:8};
  const result=await directPlan(params,async(_,data,envelope)=>{
    assertPublic({data,envelope});assert.equal(data.style,params.style);assert.equal(data.topic,params.topic);
    return plan({});
  });
  assert.equal(result.concept,concept);assertPublic(result);
  await assert.rejects(directPlan({...params,seconds:180},async()=>plan({})),{uiId:'director.planInvalid'});
  for(const changes of [{topic:''},{seconds:7},{seconds:181},{language:'xx'},{seconds:'10'}]){
    await assert.rejects(directPlan({...params,...changes},()=>assert.fail('invalid input reached model')),{uiId:'director.invalid'});
  }
});

test('script fidelity includes Latin word boundaries even when scenes split a continuous source',async()=>{
  const en='A part of the map is hidden. Look closer and find the silver lighthouse.';
  const raw={language:'en',script:en};
  const ok=await directPlan(raw,async()=>plan({text:'A part of the map is hidden.'},
    {text:'Look closer and find the silver lighthouse.'}));
  assert.equal(ok.scenes.map(s=>s.text).join(' '),en);
  for(const scenes of [[en.replace('A part','Apart')],[en.replace('lighthouse','light house')],
    ['A part of the map is hidden. Look closer and find the silver light','house.']]){
    await assert.rejects(directPlan(raw,async()=>plan(...scenes.map(text=>({text})))),{uiId:'director.planInvalid'});
  }
});

function artist({vision,critic=accept,recheck=accept,firstCheck={blank:false},secondCheck=firstCheck}={}){
  const log=[],stages=[],renders=[],images=[];
  const original=testHtml(),sheet=Buffer.from([255,216,255,217]);
  const params={
    raw:{...privateInput,vision},brief,notify:(phase,n)=>stages.push([phase,n]),
    turn:async(settings,input,envelope,attachments)=>{
      assertPublic({input,envelope});
      log.push({input,envelope,attachments});
      if(envelope.name==='avatar_director_art')return design(original);
      assert.match(envelope.name,/^avatar_director_/u);
      return renders.length===1?critic:recheck;
    },
    frames:async take=>{images.push(take);return {image:sheet,times:[.2,.7,1.2,1.7]};},
    render:async(html,round)=>{
      renders.push({html,round});
      return {captureMode:'seek',output:'private-folder/render.mp4',rounds:round,
        checks:round===1?firstCheck:secondCheck};
    }
  };
  return {params,stages,log,renders,images,sheet};
}

test('vision is strictly opt-in, only the reviewer gets the server-generated frame sheet',async()=>{
  for(const vision of [undefined,null,'true',1,false,true]){
    const f=artist({vision});
    const result=await createArt(f.params);
    assert.equal(result.vision,vision===true);assert.equal(result.reviewed,true);
    assert.equal(f.renders.length,1);assert.equal(f.log.length,2);
    assert.equal(f.images.length,Number(vision===true));
    assert.equal(f.log[0].attachments?.images?.length||0,0);
    const critic=f.log[1];
    assert.deepEqual(critic.attachments.images,vision===true?[f.sheet]:[]);
    assert.deepEqual(critic.input.times,vision===true?[.2,.7,1.2,1.7]:undefined);
    assert.equal(critic.input.html,testHtml());
    assert.deepEqual(f.stages,[['writing',1],['preview',1],['review',1]]);
  }
});

test('the critic can redraw once; repair is bounded, failed pilots never trigger a hidden second model',async()=>{
  const replacement=testHtml('yellow');
  const f=artist({critic:review(replacement),vision:true});
  const approved=await createArt(f.params);
  assert.equal(approved.html,replacement);assert.equal(approved.reviewed,true);assert.equal(approved.vision,true);
  assert.deepEqual(f.renders,[{round:1,html:testHtml()},{round:2,html:replacement}]);
  assert.equal(f.log.length,3);assert.equal(f.images.length,2);
  assert.equal(f.log[2].input.html,replacement);
  const second=artist({critic:review(replacement),recheck:review(testHtml('blue'))});
  const pending=await createArt(second.params);
  assert.equal(pending.reviewed,false);assert.equal(pending.html,replacement);
  assert.equal(second.renders.length,2);assert.equal(second.log.length,3);
  const repair=artist({firstCheck:{blank:true},secondCheck:{blank:false},vision:true});
  const repaired=await createArt(repair.params);
  assert.equal(repaired.rounds,2);assert.equal(repaired.reviewed,true);assert.equal(repaired.vision,true);
  assert.equal(repair.images.length,1);
  assert.equal(repair.log[1].input.priorArtwork,testHtml());assert(repair.log[1].input.correction);
  for(const check of [{opaque:true},{blank:true}]){
    const broken=artist({firstCheck:check,vision:true});
    await assert.rejects(createArt(broken.params),{uiId:'director.badArt'});
    assert.equal(broken.log.length,2);assert.equal(broken.renders.length,2);assert.equal(broken.images.length,0);
  }
  const unavailable=artist();let calls=0;
  unavailable.params.turn=()=>{calls++;throw Object.assign(Error('offline'),{uiId:'ai.auth'});};
  await assert.rejects(createArt(unavailable.params),{uiId:'ai.auth'});assert.equal(calls,1);
  const unsupported=artist({vision:true});
  const original=unsupported.params.turn;
  unsupported.params.turn=async(...args)=>{
    if(args[2].name==='avatar_director_review')throw Object.assign(Error('unsupported'),{uiId:'ai.visionUnsupported'});
    return original(...args);
  };
  await assert.rejects(createArt(unsupported.params),{uiId:'ai.visionUnsupported'});
  assert.equal(unsupported.renders.length,1);assert.equal(unsupported.images.length,1);
});

const projectId='p-'+('a'.repeat(24)),alternate='p-'+('b'.repeat(24));
function fixture(){
  const audio='a-'+('1'.repeat(16))+'.wav';
  const voice={text:direction.text,language:'zh',audio,explainerKind:'board',layout:'board',
    audioApproval:{asset:audio,text:direction.text,language:'zh'},visual:{title:'实验',body:'一张纸会发生什么？'},
    directorBrief:direction.directorBrief};
  const project={id:projectId,rev:7,type:'explainer',draft:{anchor:'private-image.jpg',consent:true,
    voiceRef:privateInput.voiceRef,aiLabel:true,captions:true,tailAnchor:true,
    explainer:{version:EXPLAINER_VERSION,directorConcept:concept,directorStyle:'剪纸'},
    scenes:[voice,structuredClone(voice)]}};
  const projects={read:async id=>structuredClone({...project,id})};
  const input={...privateInput,projectId,rev:project.rev,scene:1,ui:'zh'};
  return {input,project,projects,voice};
}
test('director rejects stale projects, missing consent and unreviewed media before reading assets',async()=>{
  const root=await mkdtemp(join(tmpdir(),'director-qa-'));
  const {input,project,projects,voice}=fixture();
  let reads=0;
  const noIO=()=>{reads++;throw Error('unexpected access');};
  const run=directorService({root,projects,requireAsset:noIO,turn:noIO});
  for(const patch of [{scene:0},{scene:3},{scene:-2}]){
    await assert.rejects(run('preview',{...input,...patch}),{uiId:'director.scene'});
  }
  for(const [target,key,temp,code] of [[project,'archivedAt',123,'stale'],[project,'trashedAt',123,'stale'],
    [project,'rev',8,'stale'],[project,'type','manuscript','stale'],[project.draft,'consent',false,'inputs'],
    [voice,'text','已经修改的台词','inputs'],[voice,'explainerKind','host','scene'],
    [voice,'explainerKind','overlay','inputs'],[voice,'audioApproval',undefined,'inputs']]){
    const old=target[key];target[key]=temp;
    await assert.rejects(run('preview',input),{uiId:'director.'+code});
    target[key]=old;
  }
  assert.equal(reads,0);assert.deepEqual(await run('status',input),{phase:'idle'});
  assert.deepEqual(await readdir(root),[]);
});

test('real rehearsal creates a bound candidate; no project mutation, credentials or server paths',{timeout:90000},async()=>{
  const root=await mkdtemp(join(tmpdir(),'director-qa-'));
  const previews=join(root,'animation-previews'),animations=join(root,'animations'),recording=join(root,'private-voice.wav');
  await Promise.all([mkdir(previews),mkdir(animations)]);
  await ff(root,['-f','lavfi','-i','sine=frequency=420:sample_rate=48000:duration=2','-c:a','pcm_s16le',recording]);
  const {input,project,projects,voice}=fixture();
  const before=structuredClone(project),calls=[];
  let changeDuringReview=false;
  const run=directorService({root,projects,requireAsset:async(name,rx)=>{
    assert.equal(name,voice.audio);assert.match(name,rx);
    return recording;
  },turn:async(raw,data,envelope,opt)=>{
    assertPublic({data,envelope});
    calls.push(envelope.name);
    assert.equal(data.seconds,2);assert.equal(data.layout,'board');assert.equal(data.narration,voice.text);
    assert.equal(data.concept,concept);assert.equal(data.safeAreas,null);
    assert(data.timeline.length>0);
    assert(data.timeline.every(c=>Number.isInteger(c.start)&&c.start>=0&&c.end>c.start&&c.end<=2000));
    const status=await run('status',input);
    assertPublic(status);assert.equal(status.active,true);
    if(envelope.name==='avatar_director_art'){
      assert.equal(status.phase,'writing');
      await assert.rejects(run('preview',input),{uiId:'director.busy'});
      return design(testHtml());
    }
    assert.equal(envelope.name,'avatar_director_review');
    assert.equal(status.phase,'review');assert.equal(data.times.length,4);
    assert.equal(opt.images.length,1);assert.equal(opt.images[0].readUInt16BE(),0xffd8);
    if(changeDuringReview)project.rev++;
    return accept;
  }});
  const result=await run('preview',{...input,vision:true});
  assert.deepEqual(calls,['avatar_director_art','avatar_director_review']);
  assert.deepEqual(project,before);assertPublic(result);
  assert.equal(result.vision,true);assert.equal(result.rounds,1);
  assert.equal(result.checks.blank,false);assert.equal(result.checks.static,false);
  assert.equal((await run('status',input)).phase,'done');
  assert.match(result.url,/^\/animation-preview\/preview-[a-f0-9]{24}\.mp4$/u);
  const video=await probe(root,join(previews,basename(result.url)));
  assert.equal(Number(video.streams.find(s=>s.codec_type==='video').nb_frames),48);
  const previous=result.media.animationHtml;
  assert.equal(await readFile(join(animations,previous),'utf8'),testHtml());
  assertPublic(JSON.parse(await readFile(join(previews,previous+'.json'),'utf8')));
  const candidate=change=>run('candidate',{...input,previous,...change});
  assert.deepEqual(await candidate(),result);
  assert.deepEqual((await run('latest',input)).candidate,result);
  const oldBroll=voice.broll;
  voice.broll='a-eeeeeeeeeeeeeeee.mp4';
  await assert.rejects(candidate(),{uiId:'director.stale'});
  assert.equal((await run('latest',input)).candidate,null);
  voice.broll=oldBroll;
  for(const change of [{projectId:alternate},{scene:2},{rev:6},{previous:'../'+previous},{previous:'h-1111111111111111.html'}]){
    await assert.rejects(candidate(change),{uiId:'director.stale'});
  }
  for(const [target,name,value] of [[voice,'directorBrief','Different brief'],[project.draft,'captions',false],
    [project.draft.explainer,'directorStyle','New palette'],[project.draft.explainer,'directorConcept','New metaphor']]){
    const old=target[name];target[name]=value;
    await assert.rejects(candidate(),{uiId:'director.stale'});
    target[name]=old;
  }
  assert.deepEqual(await candidate(),result);
  const files=(await readdir(previews)).sort();
  changeDuringReview=true;
  await assert.rejects(run('preview',{...input,previous,vision:true}),{uiId:'director.stale'});
  assert.equal((await run('status',input)).phase,'failed');
  assert.deepEqual((await readdir(previews)).sort(),files);
  assert.deepEqual(await readdir(animations),[previous]);
});
