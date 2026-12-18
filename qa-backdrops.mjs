import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {BACKDROPS} from './dist/backdrops.js';
import {sha, DESK_RIG, DESK_COMPOSITE_PROFILE} from './profile.mjs';

test('Six offline plates and a custom upload: registration, edge blending and desk compositing', {timeout:90000}, async t=>{
  const dir=await mkdtemp(join(tmpdir(),'bubu plate ')),cwd=import.meta.dirname;
  const env={...process.env,AVATAR_STUDIO_PORT:'0',AVATAR_STUDIO_DATA:dir,AVATAR_COMFY_URL:'http://127.0.0.1:1',
    AVATAR_MATTE_NATIVE:'1',AVATAR_MATTE_PYTHON:process.env.AVATAR_QA_PYTHON||'',AVATAR_QC_NATIVE:'1',
    AVATAR_QC_PYTHON:process.env.AVATAR_QA_PYTHON||'',PYTHONDONTWRITEBYTECODE:'1'};
  const child=spawn(process.execPath,['server.mjs'],{cwd,env,windowsHide:true});
  t.after(()=>{if(child.exitCode===null)child.kill()});
  const base=await new Promise((yes,no)=>{
    let errors='';
    child.stderr.on('data',s=>errors+=s);
    child.on('error',no);child.once('exit',()=>no(Error(errors)));
    child.stdout.on('data',s=>{const m=String(s).match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)yes(m[0]);});
  });
  env.AVATAR_STUDIO_PORT=new URL(base).port;
  const get=async url=>(await fetch(base+url)).json();
  const register=id=>fetch(base+'/api/backdrops',{method:'POST',body:JSON.stringify({id})});
  assert.equal((await get('/api/config')).backdrops,true);
  assert.equal((await get('/api/agent/identity')).backdrops,1);
  assert.equal((await get('/api/agent/identity')).deskRig,1);
  assert.equal((await get('/api/config')).deskRig,1);
  assert.equal((await get('/api/config')).portraitFraming,1);
  assert.equal((await get('/api/agent/identity')).nativePortrait,1);
  assert.equal(BACKDROPS.length,6);
  const keys=new Map();
  for(const item of BACKDROPS){
    const r=await fetch(base+item.src);
    assert.equal(r.headers.get('content-type'),'image/webp');
    const b=Buffer.from(await r.arrayBuffer());
    assert.equal(b.toString('ascii',8,12),'WEBP');
    keys.set(item.id,'a-'+sha(b).slice(0,16)+'.webp');
  }
  assert.equal((await fetch(base+'/backdrops/unknown.webp')).status,404);
  for(const id of ['office','../../server.mjs','constructor',{},null])
    assert.equal((await register(id)).status,400);
  const lib=join(dir,'assets');
  assert.deepEqual(await readdir(lib),[]);
  const copies=await Promise.all(Array.from({length:4},async()=>(await (await register('study')).json()).asset));
  assert.deepEqual(copies,Array(4).fill(keys.get('study')));
  assert.deepEqual(await readdir(lib),[keys.get('study')]);
  if(!process.env.AVATAR_QA_PYTHON){t.diagnostic('Set AVATAR_QA_PYTHON for the alpha compositing check');return;}
  const ff=args=>execFileSync('ffmpeg',['-v','error','-nostdin','-n',...args],{cwd:dir,windowsHide:true,maxBuffer:8000000});
  // A deliberately broad opaque swatch intersects the mic, computer and books.
  // One translucent white row above it simulates a halo. No model or private media.
  const photo=join(dir,'swatch.png'),background=join(dir,'custom.png');
  ff(['-f','lavfi','-i','color=c=0xff00ff:s=1240x800,format=rgba,pad=1240:801:0:1:color=white@0.45,pad=1260:811:10:10:color=white@0','-frames:v','1',photo]);
  ff(['-f','lavfi','-i','color=c=0x202020:s=800x600,format=rgb24','-frames:v','1',background]);
  const cli=(cmd,data)=>JSON.parse(execFileSync(process.execPath,['agent.mjs',cmd,'-'],
    {cwd,env,windowsHide:true,encoding:'utf8',input:JSON.stringify(data)}));
  const rgb=f=>ff(['-i',f,'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);
  const magenta=(data,x,y,width=1536)=>{const i=3*(x+width*y);return data[i]>225&&data[i+1]<25&&data[i+2]>225;};
  // The swatch fills a traditional 4:3 frame. Check the original pixels
  // there; check direct wide and phone cameras separately, without rescaling.
  const tall=join(dir,'tall.png');
  ff(['-f','lavfi','-i','color=c=0xff00ff:s=900x1750,format=rgba,pad=920:1770:10:10:color=white@0','-frames:v','1',tall]);
  const tips=[];
  const creator=BACKDROPS.find(b=>b.id==='creator');
  const nativeCases=[
    {...BACKDROPS.find(b=>b.id==='desk'),camera:{},aspect:'16:9',target:'lecture',size:[1536,864],output:[1280,720]},
    {...creator,camera:{type:'manuscript',orientation:'9:16'},aspect:'9:16',target:'portrait',size:[864,1536],output:[720,1280]}
  ];
  for(const item of [...BACKDROPS,{...creator,repeat:true},{background},...nativeCases]){
    const {id,deskY}=item;
    const position=item.camera?'center':id==='reading'||item.repeat?'right':'left';
    const job=cli('portrait',{ui:deskY?'zh':'en',photo:item.camera?tall:photo,consent:true,backdropId:id,
      background:item.background,position,...(item.camera??{target:'4:3'})});
    const query={projectId:job.projectId,jobId:job.jobId};
    let state;
    for(let n=0;n<150;n++){
      await delay(100);
      state=JSON.parse(await readFile(join(dir,'jobs',job.jobId,'status.json'),'utf8'));
      if(state.status!=='running')break;
    }
    const review=cli('inspect',query);
    assert.equal(review.status,'done',JSON.stringify(state).slice(-850));
    assert.equal(review.next,'review');
    assert.equal(review.stage,'studio');
    assert.equal(review.framing.shot,'half');
    assert.equal(review.framing.target,item.target??'native');
    assert.equal(review.framing.aspect,item.aspect??'4:3');
    assert.ok(review.framingNotice);
    assert.equal(review.framingPreview,'/media/'+job.jobId+'/framing-preview.png');
    const preview=Buffer.from(await (await fetch(base+review.framingPreview)).arrayBuffer());
    assert.deepEqual([preview.readUInt32BE(16),preview.readUInt32BE(20)],item.output??[1024,768]);
    assert.equal(state.stats.maskMethod,'source-alpha');
    assert.equal(state.stats.edgeBlend,'natural-v1',id||'custom upload');
    assert.equal(state.anchorMethod,'cutout');
    const saved=await get('/media/'+job.jobId+'/project.json');
    if(item.background)assert.deepEqual(await readFile(join(lib,saved.background)),await readFile(item.background));
    else assert.equal(saved.background,keys.get(id));
    assert.equal(saved.backdropId,id);
    const anchor=join(lib,review.anchorAsset);
    const bytes=await readFile(anchor);
    const [w,h]=item.size??[1536,1152];
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[w,h]);
    const pixels=rgb(anchor);
    assert.equal(pixels.length,w*h*3);
    if(item.camera){
      assert.deepEqual(state.preview.window,{width:w,height:h,x:0,y:0});
      assert.equal(saved.framing.aspect,item.aspect);
      const {mouthEstimate:[mx,my],micTip,deskLine,headTop}=state.stats;
      assert.equal(mx,w/2);
      assert(headTop>=0&&headTop<.2);
      assert(magenta(pixels,mx,my,w),'keep the mouth clear in the native shot');
      const [pw,ph]=item.output,output=rgb(join(dir,'jobs',job.jobId,'framing-preview.png'));
      assert(magenta(output,Math.round(mx*pw/w),Math.round(my*ph/h),pw),'same placement at delivery size');
      if(deskY){
        assert.equal(deskLine,Math.round(h*(deskY-.25)/.75));
        assert(magenta(pixels,mx,deskLine-4,w)&&!magenta(pixels,mx,deskLine+4,w),'reframe desk with plate');
      }else{
        const [tx,ty]=micTip;
        assert(tx<mx-100&&ty>my&&!magenta(pixels,tx-52,ty+4,w),'phone mic follows the presenter');
        assert(magenta(pixels,mx,h-6,w),'no floating torso in the phone shot');
      }
      continue;
    }
    assert(magenta(pixels,764,670),(id||'custom upload')+' foreground retained');
    if(item.background){
      assert.deepEqual([...pixels.subarray(0,3)],[32,32,32]);
      // The unscaled top fringe would have green ~132 with plain alpha-over.
      const i=3*(764+1536*(Math.round(1152*state.stats.headTop)-1));
      assert(pixels[i+1]<85 && pixels[i]>75,'use the original matte beyond the tight crop to remove white spill');
    }
    if(item.framing){
      assert.deepEqual(saved.rig,DESK_RIG[id]);
      assert.equal(state.sceneProfile,DESK_COMPOSITE_PROFILE);
      assert.equal(state.stats.desk,id);
      assert(state.stats.personHeightPct<=100 && state.stats.scale<=1);
    }else assert.equal(saved.rig,undefined);
    if(deskY){
      const line=Math.round(1152*deskY);
      assert.equal(state.stats.deskLine,line);
      assert(magenta(pixels,764,line-4),id+' meets desk');
      assert(!magenta(pixels,764,line+3),id+' behind desk');
      if(id==='desk'){
        assert(!magenta(pixels,320,892),'sleeve behind laptop');
        assert(magenta(pixels,450,892),'sleeve not cropped beyond laptop');
      }else{
        assert(magenta(pixels,480,1044),'rising edge: left side of torso visible');
        assert(!magenta(pixels,1050,1044),'rising edge: right side occluded');
        assert(!magenta(pixels,1400,942),'behind books');
      }
    }else if(item.mic){
      const {mouthEstimate:[mx,my],micTip:[tx,ty]}=state.stats;
      assert.equal(state.stats.deskLine,undefined);
      assert(tx<mx-100&&ty>my&&magenta(pixels,mx,my),'mic must clear mouth');
      assert(!magenta(pixels,tx-52,ty+4),'actual mic above shoulder');
      assert(magenta(pixels,764,1146),'no fixed desk');
      tips.push(tx);
    }else assert(magenta(pixels,764,1146),id+' no desk');
  }
  assert.equal(tips.length,2);
  assert(tips[1]-tips[0]>300,'mic must move with a right-aligned portrait');
});
