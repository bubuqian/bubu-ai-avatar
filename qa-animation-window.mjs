// Local fixtures only: no presenter inference, paid API, personal assets or production app data.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,extname} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {parseAnimationClip,overlayWindow} from './animation-clip.mjs';
import {renderHtmlAnimation} from './animation-html.mjs';
import {normalizePlan,PROFILE} from './profile.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {ff,probe} from './render.mjs';

const base={profile:PROFILE.id,title:'Animation overlay timing',mode:'lecture',stage:'studio',consent:true,
  voiceApproved:true,captions:false,aiLabel:false,explainer:{version:EXPLAINER_VERSION}};
const template={text:'Watch the color change.',language:'en',motion:'steady',directionMode:'manual',
  layout:'layered',explainerKind:'overlay',visual:{kind:'card',title:'Color'},videoSource:'reuse'};
const clip={start:.25,end:.75,at:.375,until:1.375,fit:'hold'};
const alphaClip={...clip,layer:'transparent'};
const html='<!doctype html><style>body{margin:0}div{position:absolute;left:0;top:0;width:25vw;height:100vh}#fade{left:25vw;opacity:.5}</style>'+
  '<script type="application/json" id="avatar-animation">{"duration":1}</script><div></div><div id="fade"></div>'+
  '<script>window.avatarAnimation={seek(t){for(const e of document.querySelectorAll("div"))'+
  'e.style.background=t<.25?"yellow":t<.5?"red":t<.75?"blue":"white"}}</script>';

test('overlay windows round to the first visible and first hidden frame, without changing legacy trims',()=>{
  assert.deepEqual(parseAnimationClip({at:0,until:null,layer:'auto'}),{start:0,end:null,fit:'hold'});
  assert.deepEqual(parseAnimationClip(clip),clip);
  assert.deepEqual(parseAnimationClip(alphaClip),alphaClip);
  assert.deepEqual(overlayWindow({},2.5),{startFrame:0,endFrame:60});
  assert.deepEqual(overlayWindow(clip,2.5),{startFrame:9,endFrame:33});
  assert.deepEqual(overlayWindow({at:.251,until:.749},2.5),{startFrame:7,endFrame:18});
  assert.deepEqual(overlayWindow({at:59/24},2.5),{startFrame:59,endFrame:60});
  assert.deepEqual(overlayWindow({until:1/24},2.5),{startFrame:0,endFrame:1});
  for(const layer of ['opaque','overlay',1,null,false,{}])assert.throws(()=>parseAnimationClip({layer}),{uiId:'animation.layerInvalid'});
  for(const value of [-1,Infinity,NaN,3601,'1',{},true]){
    for(const key of ['at','until'])assert.throws(()=>parseAnimationClip({[key]:value}),{uiId:'animation.windowInvalid'});
  }
  for(const input of [{at:3600},{until:0},{at:2,until:1},{at:1,until:1.04}]){
    assert.throws(()=>parseAnimationClip(input),{uiId:'animation.windowInvalid'});
  }
  for(const input of [{at:1.99},{until:2.1},{at:2,until:2.1}])assert.throws(()=>overlayWindow(input,2),{uiId:'animation.windowInvalid'});
});

test('only HTML explainer overlays can carry transparency; timing is independent of alpha',()=>{
  const scene={...template,avatar:'a-0000000000000000.mp4',animationHtml:'h-1111111111111111.html',animation:alphaClip};
  const plan=overrides=>normalizePlan({...base,scenes:[{...scene,...overrides}]});
  assert.deepEqual(plan().scenes[0].animation,alphaClip);
  const video={animationHtml:'',broll:'a-2222222222222222.mp4'};
  assert.deepEqual(plan({...video,animation:clip}).scenes[0].animation,clip);
  assert.throws(()=>plan(video),{uiId:'animation.layerInvalid'});
  const board={layout:'board',explainerKind:'board'};
  assert.throws(()=>plan(board),{uiId:'animation.layerInvalid'});
  assert.throws(()=>plan({...board,animation:clip}),{uiId:'animation.windowInvalid'});
  assert.throws(()=>normalizePlan({...base,explainer:undefined,scenes:[{...scene,...board,animation:clip}]}));
});

// Decode the complete stream in one pass so the edge checks cannot be shifted by seek/keyframe rounding.
async function pixels(dir,file,x,y,frames,w=2,h=2){
  const stride=w*h*4;
  const {stdout}=await ff(dir,['-i',file,'-an','-vf',`crop=${w}:${h}:${x}:${y},format=rgba`,
    '-fps_mode','passthrough','-f','rawvideo','pipe:1'],{encoding:'buffer',maxBuffer:Math.max(65536,(frames+1)*stride)});
  assert.equal(stdout.length,frames*stride,'decoded frame count');
  return (frame,dx=0,dy=0)=>[...stdout.subarray(frame*stride+4*(dy*w+dx),frame*stride+4*(dy*w+dx+1))];
}
const near=(actual,want,reason,tolerance=24)=>{
  assert(want.every((v,i)=>Math.abs(v-actual[i])<=tolerance),reason+': got '+actual.join(',')+', expected '+want.join(','));
};
const red=[255,0,0],blue=[0,0,255],green=[0,255,0];
test('offline HTML capture retains transparent and semi-transparent pixels; preview alone paints a checkerboard',
  {timeout:90000},async()=>{
    const dir=await mkdtemp(join(tmpdir(),'avatar-alpha-capture-'));
    const opts={html,width:320,height:180,start:.25,seconds:.5,fps:24};
    const mov=join(dir,'layer.mov'),mp4=join(dir,'preview.mp4');
    await assert.rejects(renderHtmlAnimation({...opts,output:mp4,alpha:true}));
    await assert.rejects(renderHtmlAnimation({...opts,output:mov}));
    const take=await renderHtmlAnimation({...opts,output:mov,alpha:true});
    assert.equal(take.captureMode,'seek');assert.equal(take.frames,12);
    const sample=await pixels(dir,mov,0,40,12,320,2);
    for(const [i,color] of [[0,red],[5,red],[6,blue],[11,blue]]){
      near(sample(i,32),[...color,255],'opaque HTML '+i,3);
      near(sample(i,120),[...color,128],'straight-alpha HTML '+i,3);
      assert.equal(sample(i,252)[3],0,'empty background must not be flattened');
    }
    await renderHtmlAnimation({...opts,output:mp4,checkerboard:true,fps:12});
    const check=await pixels(dir,mp4,0,6,6,320,2);
    near(check(0,32),red,'preview retains the visible foreground');
    const ramp=Array.from({length:120},(_,x)=>check(0,170+x)[0]);
    assert(Math.max(...ramp)-Math.min(...ramp)>12,'checkerboard must be visible through transparent areas');
  });

test('real editor export: alpha and inset clips enter at frame 9, hold/loop, and disappear without losing the presenter',
  {timeout:120000},async t=>{
    const dir=await mkdtemp(join(tmpdir(),'avatar-animation-window-'));
    const server=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,
      env:{...process.env,AVATAR_COMFY_URL:'http://127.0.0.1:1',AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:dir}});
    const exited=once(server,'exit');
    t.after(async()=>{if(server.exitCode===null)server.kill();await exited;});
    let log='';
    server.stdout.on('data',b=>log+=b);server.stderr.on('data',b=>log+=b);
    const ready=/Bubu AI Avatar local: (http:\/\/127\.0\.0\.1:\d+)\//u;
    for(let i=0;i<150&&!ready.test(log)&&server.exitCode===null;i++)await delay(60);
    assert.match(log,ready);const url=ready.exec(log)[1];
    const api=async(path,body,ext)=>{
      const res=await fetch(url+'/api/'+path,body===undefined?{}:{
        method:'POST',headers:ext?{'x-avatar-ext':ext}:{'content-type':'application/json'},body:ext?body:JSON.stringify(body)});
      const json=await res.json();assert.ok(res.ok,path+': '+JSON.stringify(json));return json;
    };
    const asset=async file=>(await api('assets',await readFile(join(dir,file)),extname(file))).asset;
    await ff(dir,['-f','lavfi','-i','color=lime:s=1024x768:r=24:d=2.5','-c:v','libx264','-threads','1','actor.mp4']);
    await ff(dir,[...['yellow','red','blue','white'].flatMap(color=>['-f','lavfi','-i','color='+color+':s=320x180:r=24:d=0.25']),
      '-filter_complex','[0:v][1:v][2:v][3:v]concat=n=4:v=1:a=0[v]','-map','[v]','-c:v','libx264','-threads','1','colors.mp4']);
    await ff(dir,['-f','lavfi','-i','sine=frequency=983:sample_rate=48000:duration=2.5','-c:a','pcm_s16le','voice.wav']);
    const avatar=await asset('actor.mp4'),broll=await asset('colors.mp4'),audio=await asset('voice.wav');
    const animationHtml=(await api('animations/html',{html})).asset;
    // The delay deliberately is not a multiple of either the six-frame colour or the twelve-frame cycle.
    const clips=[alphaClip,{...alphaClip,fit:'loop'},clip,{...clip,fit:'loop'},{...clip,at:2.375,until:2.5}];
    const scenes=clips.map(animation=>({...template,animation,avatar,audio,...(animation.layer?{animationHtml}:{broll})}));
    const plan={...base,scenes},project=await api('projects',{type:'explainer',draft:plan});
    const {id}=await api('jobs',{kind:'full',plan,projectId:project.id,projectRev:project.rev});
    let state;
    for(let i=0;i<430;i++){
      state=(await api('jobs?project='+project.id)).items.find(j=>j.id===id);
      if(state&&['done','error','review','paused'].includes(state.status))break;
      await delay(200);
    }
    assert.equal(state?.status,'done',state?.error||state?.step);
    assert.deepEqual(state.comfy,{});assert.equal(state.stats.modelSeconds,0);
    const job=join(dir,'jobs',id),out=join(job,'final.mp4'),frames=60*scenes.length;
    const {streams}=await probe(dir,out,true);
    const v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio');
    assert.deepEqual([v.width,v.height,v.avg_frame_rate,Number(v.nb_read_frames)],[1280,720,'24/1',frames]);
    assert.equal(Number(a.sample_rate),48000);assert(Math.abs(v.duration-a.duration)<1/24);
    // One scan line through the two alpha regions and the untouched host. Inspect every output frame.
    const stripe=await pixels(job,out,0,320,frames,1280,2);
    for(const [i,animation] of clips.entries()){
      const row=state.quality.rows[String(i+1).padStart(2,'0')],take=row.attempts.find(a=>a.n===row.selected);
      assert.equal(take.rawAsset,avatar);
      const slot=take.renderLayout.slot,alpha=animation.layer==='transparent';
      if(!alpha)assert(slot?.safe);
      const point=alpha?f=>stripe(f,96):await pixels(job,out,
        Math.floor((slot.x+slot.w/2)/2)*2,Math.floor((slot.y+slot.h/2)/2)*2,frames);
      for(let n=0;n<60;n++){
        const f=i*60+n,relative=n-animation.at*24,visible=relative>=0&&n<animation.until*24;
        const tick=animation.fit==='loop'?relative%12:Math.min(relative,11);
        const color=tick<6?red:blue;
        const label=(alpha?'HTML':'MP4')+' '+animation.fit+' scene '+(i+1)+' frame '+n;
        near(point(f),visible?color:green,label);
        if(alpha){
          near(stripe(f,440),visible?green.map((v,k)=>(v+color[k])/2):green,label+' half alpha');
          near(stripe(f,880),green,label+' transparent');
        }
      }
    }
  });
