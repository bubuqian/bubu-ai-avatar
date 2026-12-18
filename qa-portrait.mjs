import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PROFILE,normalizePlan,videoPrompt} from './profile.mjs';
import {ff,probe,renderScene,finish,sizeFor} from './render.mjs';
import {portraitCrop} from './dist/output-options.js';
import {cameraWindow,roundPortrait,verticalSlots} from './presentation-layout.mjs';
import {technicalQC} from './quality.mjs';
import {PRESENTATION_VERSION,verticalPresentationSelected,verticalAnchorIssue} from './dist/presentation-options.js';
import {presentationEnvelope} from './presentation-plan.mjs';
import {recommend} from './dist/guide.js';
import {presenterFingerprint,takeFingerprint} from './dist/edit-state.js';

const draft={profile:PROFILE.id,mode:'talk',stage:'studio',scenes:[{text:'手机竖屏构图测试。',motion:'steady',language:'zh'}]};
const presentation={version:PRESENTATION_VERSION,mode:'vertical',deckId:'deck-00112233445566778899'};
test('new talk formats change delivery only; legacy snapshots keep their original frame',()=>{
  for(const goal of ['talk','manual']){
    assert.equal(recommend({goal,material:'script'}).createDefaults.orientation,'wide');
    for(const orientation of ['wide','portrait','landscape'])
      assert.equal(recommend({goal,material:'script',orientation}).createDefaults.orientation,orientation);
  }
  const native=normalizePlan(draft),wide=normalizePlan({...draft,outputFormat:'wide'});
  assert.deepEqual(sizeFor(wide.mode,wide.outputFormat),[1280,720]);
  assert.equal(videoPrompt(native.scenes[0]),videoPrompt(wide.scenes[0]));
  const crop=normalizePlan({...draft,outputFormat:'wide',wideCropTop:0});
  assert.equal(crop.wideCropTop,0);
  assert.equal(presenterFingerprint(crop,crop.scenes[0]),presenterFingerprint(wide,wide.scenes[0]));
  assert.notEqual(takeFingerprint(crop,crop.scenes[0]),takeFingerprint(wide,wide.scenes[0]));
  for(const wideCropTop of [-2,3,194,'10',null])assert.throws(()=>normalizePlan({...draft,outputFormat:'wide',wideCropTop}));
});
test('vertical deck anchor confirmation is scoped to its current asset and only valid for a centered composition',()=>{
  assert.equal(verticalPresentationSelected({deckWork:{mode:'vertical'}}),true);
  assert.equal(verticalPresentationSelected({presentation:{mode:'slides'}}),false);
  const anchor='a-0011223344556677.png',draft={anchor,anchorApproved:true};
  assert.match(verticalAnchorIssue({}),/先验收/u);
  assert.match(verticalAnchorIssue(draft),/预览/u);
  assert.match(verticalAnchorIssue({...draft,anchorApprovedPosition:'left',verticalAnchorChecked:anchor}),/偏左或偏右/u);
  assert.equal(verticalAnchorIssue({...draft,verticalAnchorChecked:anchor}),'');
  assert.match(verticalAnchorIssue({...draft,anchor:'a-0011223344556678.png',verticalAnchorChecked:anchor}),/确认/u);
});
test('portrait is opt-in, keeps the generation prompt, and stack is constrained to its chosen presentation mode',()=>{
  const horizontal=normalizePlan(draft);
  const vertical=normalizePlan({...draft,outputFormat:'portrait',anchorApprovedPosition:'left'});
  assert.equal(horizontal.outputFormat,undefined);
  assert.equal(vertical.outputFormat,'portrait');assert.equal(vertical.portraitAlign,'left');
  assert.equal(videoPrompt(horizontal.scenes[0]),videoPrompt(vertical.scenes[0]));
  assert.deepEqual(sizeFor(horizontal.mode,horizontal.outputFormat),[1024,768]);
  assert.deepEqual(sizeFor(vertical.mode,vertical.outputFormat),[720,1280]);
  assert.deepEqual(portraitCrop('center'),{width:432,height:768,left:296,top:0});
  assert.deepEqual(portraitCrop('center','compact'),{width:360,height:640,left:332,top:128});
  assert.equal(normalizePlan({...draft,outputFormat:'portrait',anchorApprovedShot:'wide'}).portraitFraming,'compact');
  assert(portraitCrop('left').left<296&&portraitCrop('right').left>296);
  const lecture={...draft,mode:'lecture',presentation,scenes:[{...draft.scenes[0],layout:'stack',broll:'a-0011223344556677.png',pages:[1]}]};
  assert.equal(normalizePlan(lecture).outputFormat,'portrait');
  assert.throws(()=>normalizePlan({...lecture,presentation:{...presentation,mode:'director'}}),/上下分屏/u);
  assert.throws(()=>normalizePlan({...lecture,scenes:[{...lecture.scenes[0],layout:'board'}]}),/版式/u);
  assert.deepEqual(presentationEnvelope({mode:'vertical'}).schema.properties.segments.items.properties.layout.enum,['stack']);
  assert(!presentationEnvelope({mode:'director'}).schema.properties.segments.items.properties.layout.enum.includes('stack'));
});

test('actual MP4 renders use a fixed crop for talk and aspect-fit stack for slides, with safe portrait subtitles',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-portrait-'));
  const frames=60,t={frames,seconds:frames/24,aligned:'voice.wav'};
  await ff(dir,['-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','2.5','-c:a','pcm_s16le','voice.wav']);
  // Vertical lines in the fixture let us read the exact crop window from the rendered output.
  await ff(dir,['-f','lavfi','-i','color=c=0x13d030:s=1024x768:r=24','-vf','drawbox=x=0:y=0:w=260:h=ih:color=red:t=fill,drawbox=x=764:y=0:w=260:h=ih:color=yellow:t=fill','-frames:v','60','-c:v','libx264','camera.mp4']);
  await ff(dir,['-f','lavfi','-i','color=c=blue:s=1280x720','-frames:v','1','-threads','1','wide.png']);
  await ff(dir,['-f','lavfi','-i','color=c=blue:s=480x720','-frames:v','1','-threads','1','narrow.png']);
  const talk=normalizePlan({...draft,outputFormat:'portrait',portraitAlign:'left',aiLabel:false});
  const lecture=normalizePlan({...draft,mode:'lecture',presentation,aiLabel:false,
    scenes:[{...draft.scenes[0],layout:'stack',pages:[1],broll:'a-0011223344556677.png'}]});
  const take=(plan,id,broll)=>renderScene(dir,{...plan.scenes[0],id,avatar:'camera.mp4',broll},plan,t);
  const main=await take(talk,'01','');
  const stacked=await take(lecture,'02','wide.png');
  const narrow=await take(lecture,'03','narrow.png');
  for(const file of [main,stacked,narrow]){
    const streams=(await probe(dir,file)).streams;
    const v=streams.find(s=>s.codec_type==='video');
    assert.deepEqual([v.width,v.height,v.sample_aspect_ratio,v.avg_frame_rate,Number(v.nb_frames)],[720,1280,'1:1','24/1',60]);
    assert.equal(Number(streams.find(s=>s.codec_type==='audio').duration),2.5);
  }
  const pixel=async (file,x,y)=>{
    const p=await ff(dir,['-i',file,'-vf','crop=2:2:'+x+':'+y+',format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    return [...p.stdout.slice(0,3)];
  };
  const seam=verticalSlots(1280,720).page;
  const wide=normalizePlan({...draft,outputFormat:'wide',aiLabel:false,captions:false});
  const safe=await take(wide,'04',''),full=await take({...wide,wideCropTop:192},'05','');
  for(const file of [safe,full]){
    const stream=(await probe(dir,file)).streams.find(s=>s.codec_type==='video');
    assert.deepEqual([stream.width,stream.height,stream.sample_aspect_ratio,Number(stream.nb_frames)],[1280,720,'1:1',60]);
  }
  const inside=await pixel(safe,360,200),outside=await pixel(full,360,200);
  assert(inside[0]>180&&outside[1]>140,'full height retains native proportions; full bleed crops vertically');
  assert((await pixel(safe,40,200))[0]>145,'soft fill does not produce black bars');
  await finish(dir,[safe,full],[t,t],'talk',{output:'final-r02.mp4',outputFormat:'wide'});
  const left=await pixel(main,40,500),middle=await pixel(main,350,500),top=await pixel(stacked,24,seam-4),bottom=await pixel(stacked,24,seam+4);
  assert(left[0]>200&&left[1]<60&&middle[1]>140,'left rewrite must preserve a stable crop, not squeeze the edges');
  assert(top[2]>200&&bottom[0]>200&&bottom[1]<60,'top content and bottom presenter are separate full-width inputs');
  assert((await pixel(stacked,348,50))[2]>200,'16:9 slide fills the width and directly touches the presenter');
  assert((await pixel(narrow,24,284)).every(x=>x>200)&&(await pixel(narrow,360,284))[2]>200,'portrait source slide must retain its width-to-height ratio, with neutral side fill only');
  const title=await readFile(join(dir,'take-02.ass'),'utf8');
  assert(title.includes('PlayResX: 720')&&title.includes('PlayResY: 1280')&&title.includes('pos(360,1254)'));
  const info=await finish(dir,[stacked,narrow],[t,t],'lecture',{outputFormat:'portrait'});
  const final=(await probe(dir,info.out)).streams.find(v=>v.codec_type==='video');
  assert.equal(info.frames,120);assert.equal(final.width,720);assert.equal(final.height,1280);
});

test('approved native rasters are strict in QC; a wide camera never tracks into the approved frame',()=>{
  const timing={frames:56,seconds:56/24,tail:{applied:true}};
  for(const [aspect,width,height] of [['16:9',1184,672],['9:16',672,1184],['4:3',1024,768]]){
    const clip={streams:[{codec_type:'video',avg_frame_rate:'24/1',nb_frames:'56',width,height}]};
    assert.equal(technicalQC(clip,timing,aspect),null);
    assert.equal(technicalQC(clip,timing,aspect==='16:9'?'9:16':'16:9').usable,false);
    clip.streams[0].nb_frames='57';
    assert.equal(technicalQC(clip,timing,aspect).usable,false,'an extra frame loses the tail anchor');
  }
  for(const face of [[.16,.85,.74],[.18,.23,.2]]){
    assert.deepEqual(cameraWindow(face,'16:9'),{width:1184,height:666,x:0,y:2});
    const {span,x,y}=roundPortrait([face],136,'16:9');
    assert(x+span<=1184&&y+span<=672);
    assert(Math.abs(x+span/2-1184*face[1])<14,'PIP must use native coordinates');
  }
});

test('native wide/vertical retain all four edges and a full-range board joins in the same TV 709 encoding', {timeout:120000},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-native-edges-'));
  const timing={frames:48,seconds:2,aligned:'voice.wav'};
  await ff(dir,['-f','lavfi','-i','anullsrc=r=48000:cl=mono','-t','2','-c:a','pcm_s16le',timing.aligned]);
  const fixtures=[['16:9','wide','1184x672',1280,720],['9:16','portrait','672x1184',720,1280]];
  const pixel=async(file,x,y,fmt='rgb24')=>{
    const {stdout}=await ff(dir,['-i',file,'-vf',`crop=2:2:${x}:${y}`,'-pix_fmt',fmt,'-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    return [...stdout.subarray(0,3)];
  };
  const borders=async(file,w,h)=>{
    for(const [x,y] of [[6,h/2],[w-10,h/2],[w/2,6],[w/2,h-10]])
      assert((await pixel(file,x,y))[0]>205,'missing red edge at '+[x,y]);
    for(const [x,y] of [[46,h/2],[w-46,h/2],[w/2,46],[w/2,h-46]])
      assert((await pixel(file,x,y))[1]>205,'padded, blurred or distorted edge at '+[x,y]);
  };
  for(const [nativeAspect,outputFormat,size,w,h] of fixtures){
    const id=outputFormat==='wide'?'01':'02',avatar=outputFormat+'.mp4';
    await ff(dir,['-f','lavfi','-i',`color=c=lime:s=${size}:r=24:d=2`,
      '-vf','drawbox=color=red:t=22,scale=out_color_matrix=bt709:out_range=tv',
      '-pix_fmt','yuv420p','-colorspace','bt709','-color_range','tv','-threads','1','-c:v','libx264',avatar]);
    const plan=normalizePlan({...draft,outputFormat,nativeAspect,captions:false,aiLabel:false});
    const file=await renderScene(dir,{...plan.scenes[0],id,avatar},plan,timing);
    const video=(await probe(dir,file)).streams[0];
    assert.deepEqual([video.width,video.height,video.nb_frames],[w,h,'48']);
    await borders(file,w,h);
    await assert.rejects(renderScene(dir,{...plan.scenes[0],id:'09',avatar},{...plan,nativeAspect:undefined},timing),/1024×768/u);
  }
  const stage={...draft,mode:'lecture',nativeAspect:'16:9',aiLabel:false,captions:false,
    presentation:{...presentation,mode:'director'}};
  const p=normalizePlan({...stage,scenes:['host','split','board'].map(layout=>
    ({...draft.scenes[0],layout,broll:'a-0011223344556677.png',pages:[1]}))});
  // Simulate a full-range 601 browser capture with known red, white and black patches.
  await ff(dir,['-f','lavfi','-i','color=red:s=1280x720:r=24:d=2',
    '-vf','drawbox=x=0:y=0:w=80:h=80:color=white:t=fill,drawbox=x=80:y=0:w=80:h=80:color=black:t=fill,scale=out_range=pc:out_color_matrix=bt601',
    '-c:v','libx264','-pix_fmt','yuvj420p','-color_range','pc','-colorspace','bt470bg','-threads','1','board.mp4']);
  const files=[];
  for(const [i,scene] of p.scenes.entries()){
    const layoutResult={};
    const file=await renderScene(dir,{...scene,id:'0'+(i+3),avatar:'wide.mp4',broll:'board.mp4'},p,timing,{layoutResult});
    files.push(file);
    const v=(await probe(dir,file)).streams[0];
    assert.deepEqual([v.color_range,v.color_space,v.pix_fmt,v.nb_frames],['tv','bt709','yuv420p','48']);
    if(scene.layout==='host')assert.deepEqual(layoutResult.cam,cameraWindow(null,'16:9'));
  }
  await borders(files[0],1280,720);
  assert((await pixel(files[1],320,152))[1]<100,'a wide speaker must not be stretched to a 4:3 split slot');
  assert((await pixel(files[1],320,360))[1]>210);
  for(const [x,y,luma] of [[32,32,235],[118,32,16],[640,360,63]]){
    const [value]=await pixel(files[2],x,y,'yuv420p');
    assert(Math.abs(value-luma)<=4,`converted luma ${value}, expected ${luma}`);
  }
  const combined=await finish(dir,files,files.map(()=>timing),p.mode);
  assert.equal(combined.frames,144);
});
