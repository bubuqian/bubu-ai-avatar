import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {ff,probe} from './render.mjs';
import {previewDirectorScene,reviewFrames,directorSafeAreas,measureDirectorLayer} from './director-preview.mjs';
import {framePlan,withTailAnchor} from './profile.mjs';

const text='The red square turns blue.',language='en',asset='a-1234567890abcdef.wav';
const scene={text,language,audio:asset,explainerKind:'overlay',layout:'layered',
  captionTrack:{v:1,text,language,audio:asset,portrait:false,durationMs:2000,style:'classic',
    cues:[{start:0,end:2000,text,translation:'红色方块变成了蓝色。'}]}};
const html='<!doctype html><style>body{margin:0}div{width:25vw;height:50vh}</style><div></div><script>'+
  'window.avatarAnimation={seek(t){document.querySelector("div").style.background=t<1?"red":"blue"}};</script>';

test('layer checks treat a held result differently from a flash, repeated gaps or sustained face coverage',()=>{
  // 8 s at 4 samples/s. The same diagram is safe beside a centered host but
  // overlaps a left-framed host. A flat board has a background, not content.
  const left={cx:20,cy:16,half:8,measured:true},center={...left,cx:48};
  const sampled=(zone,visible)=>{
    const rgba=Buffer.alloc(96*54*4*32,zone?0:255);
    for(let n=0;n<32;n++)if(visible(n)){
      for(let y=6;y<26;y++)for(let x=11;x<29;x++){
        const offset=((n*54+y)*96+x)*4;
        rgba[offset]=255;rgba[offset+1]=0;rgba[offset+2]=0;rgba[offset+3]=255;
      }
    }
    return measureDirectorLayer(rgba,zone);
  };
  for(const zone of [null,center]){
    const held=sampled(zone,n=>n>=1&&n<30);
    assert.equal(held.suspect,false);assert.equal(held.movingSamples,2);
    assert.equal(held.longestGapSeconds,.5);
    const still=sampled(zone,()=>true);
    assert(still.static&&!still.suspect);
    const flash=sampled(zone,n=>n===0);
    assert(!flash.blank&&flash.suspect);assert.equal(flash.longestGapSeconds,7.75);
    assert.equal(sampled(zone,n=>n%4===0).suspect,true);
    assert.equal(sampled(zone,n=>n<6||n>=22).suspect,true);
  }
  const occluded=sampled(left,()=>true);
  assert(!occluded.opaque&&occluded.suspect&&occluded.measured);
  assert.equal(occluded.centerCoverage,0);
  assert(occluded.subjectCoverage>.9);assert.equal(occluded.obstructionSeconds,8);
});
async function fixture(){
  const dir=await mkdtemp(join(tmpdir(),'avatar-director-'));
  const anchor=join(dir,'test portrait.png'),audio=join(dir,'test sound.wav');
  await ff(dir,['-f','lavfi','-i','color=c=lime:s=1024x768','-frames:v','1',anchor]);
  await ff(dir,['-f','lavfi','-i','sine=frequency=420:sample_rate=44100:duration=2','-c:a','pcm_s16le',audio]);
  return {dir,anchor,audio,scene,html,seconds:2,output:join(dir,'rehearsal.mp4')};
}
async function verify(dir,output,seconds){
  const streams=(await probe(dir,output,true)).streams;
  const video=streams.find(x=>x.codec_type==='video'),audio=streams.find(x=>x.codec_type==='audio');
  assert.deepEqual([video.width,video.height,video.avg_frame_rate,Number(video.nb_read_frames)],[1280,720,'24/1',24*seconds]);
  assert.equal(audio.sample_rate,'48000');
  assert(Math.abs(Number(audio.duration)-seconds)<.04);
  const {stdout}=await ff(dir,['-i',output,'-an','-frames:v','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],
    {encoding:'buffer',maxBuffer:3*1024*1024});
  return (x,y)=>[...stdout.subarray(3*(1280*y+x),3*(1280*y+x)+3)];
}
test('director: actual offline alpha + portrait + narration preview, translated captions and contact sheet', {timeout:120000},async()=>{
  const options=await fixture(),{dir,output}=options;
  const {frames,captureMode,checks}=await previewDirectorScene(options);
  assert.equal(frames,48);assert.equal(captureMode,'seek');
  assert(!checks.blank&&!checks.static&&!checks.opaque);
  assert.equal(checks.suspect,false);assert.equal(checks.visibleRatio,1);
  assert(Math.abs(checks.coverage-.125)<.025);
  assert.equal(checks.centerCoverage,0);assert.equal(checks.captionCoverage,0);
  const pixel=await verify(dir,output,2);
  assert(pixel(90,90)[0]>200&&pixel(90,90)[1]<40,'opaque red foreground');
  assert(pixel(700,300)[1]>200&&pixel(700,300)[0]<40,'transparent area preserves green portrait');
  for(const y of [627,673]){
    let covered=0;
    for(let i=y;i<y+24;i++)for(let x=390;x<890;x++)if(pixel(x,i)[0]>170)covered++;
    assert(covered>30,'text rendered in caption row '+y);
  }
  const {image,times}=await reviewFrames({dir,video:output,seconds:2});
  await assert.rejects(reviewFrames({dir,video:output,seconds:2.5}),/timing/u);
  assert.deepEqual(times,[.25,.75,1.25,1.792]);assert(Buffer.isBuffer(image));
  const sheet=join(dir,'contact.jpg');
  await writeFile(sheet,image);
  const data=await probe(dir,sheet);
  assert.equal(data.streams.length,1);assert.equal(data.streams[0].codec_name,'mjpeg');
  const {stdout}=await ff(dir,['-i',sheet,'-vf','scale=64:36,format=rgb24','-frames:v','1','-f','rawvideo','pipe:1'],{encoding:'buffer'});
  for(const x of [4,36]){
    assert(stdout[(64*4+x)*3]>180,'top row shows first half');
    assert(stdout[(64*22+x)*3+2]>180,'bottom row shows second half');
  }
});

test('director: host rehearsal pads only the validated audio tail; no HTML or overlay',async()=>{
  const options=await fixture(),{dir,output}=options;
  options.scene={...scene,layout:'host',explainerKind:'host'};
  options.html='not HTML';
  options.seconds=withTailAnchor(framePlan(2*48000),true).seconds;
  const {frames,checks}=await previewDirectorScene(options);
  assert.equal(frames,56);assert.equal(checks,null);
  const pixel=await verify(dir,output,options.seconds);
  assert(pixel(100,100)[1]>200&&pixel(100,100)[0]<40);
  const before=await readFile(output);
  await assert.rejects(previewDirectorScene({...options,seconds:2.5}),/duration/u);
  await assert.rejects(previewDirectorScene({...options,seconds:20}),/timing/u);
  assert.deepEqual(await readFile(output),before);
});

test('director: native wide rehearsal keeps top, bottom and side landmarks on the approved still',async()=>{
  const options=await fixture(),{dir,output}=options;
  const anchor=join(dir,'wide.png');
  await ff(dir,['-f','lavfi','-i','color=c=lime:s=1536x864','-vf','drawbox=color=red:t=24','-frames:v','1',anchor]);
  const {frames}=await previewDirectorScene({...options,anchor,nativeAspect:'16:9',
    scene:{...scene,layout:'host',explainerKind:'host'}});
  assert.equal(frames,48);
  const pixel=await verify(dir,output,options.seconds);
  for(const [x,y] of [[8,340],[1270,340],[620,8],[620,710]])assert(pixel(x,y)[0]>200);
  for(const [x,y] of [[28,340],[1250,340],[620,28],[620,690]])assert(pixel(x,y)[1]>200);
});

test('director: composition hints are two square side areas without portrait bytes or source paths',async()=>{
  const {dir,anchor}=await fixture();
  const areas=await directorSafeAreas({dir,anchor});
  assert.deepEqual(Object.keys(areas).sort(),['confidence','left','right']);
  assert.equal(areas.confidence,'fallback','no face in synthetic green reference');
  for(const box of [areas.left,areas.right]){
    assert.deepEqual(Object.keys(box).sort(),['h','w','x','y']);
    assert(Object.values(box).every(Number.isSafeInteger));
    assert(box.w>0&&box.w===box.h);
    assert(box.x>=0&&box.y>=0&&box.x+box.w<=1280&&box.y+box.h<=600);
  }
  assert(areas.left.x+areas.left.w<480&&areas.right.x>800);
  await assert.rejects(directorSafeAreas({dir,anchor:'relative.png'}),/source/u);
});

test('director: board ignores presenter; coarse layer-only tests distinguish flat board and solid overlay', {timeout:120000},async()=>{
  const options=await fixture(),{dir,output}=options;
  const green='<!doctype html><style>body{background:#0f0}</style><script>window.avatarAnimation={seek(){}};</script>';
  const board=await previewDirectorScene({...options,html:green,anchor:undefined,scene:{...scene,explainerKind:'board',layout:'board'}});
  assert(board.checks.blank&&board.checks.static&&!board.checks.opaque);
  await verify(dir,output,2);
  const overlay=await previewDirectorScene({...options,html:green,output:join(dir,'opaque.mp4')});
  assert(overlay.checks.opaque&&overlay.checks.static&&!overlay.checks.blank);
  assert.equal(overlay.checks.centerCoverage,1);assert.equal(overlay.checks.captionCoverage,1);
  const blank=await previewDirectorScene({...options,html:green.replace('#0f0','transparent'),output:join(dir,'empty.mp4')});
  assert(blank.checks.blank&&blank.checks.static&&!blank.checks.opaque);
});
