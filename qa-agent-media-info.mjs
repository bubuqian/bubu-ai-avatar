import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {ff,probe} from './render.mjs';
import {makeVideoReference} from './reference-media.mjs';
import {mediaInfo,importVoiceRef} from './agent-media-info.mjs';
import {validate,toolsFor} from './agent-contract.mjs';

test('media inspection measures the source locally and does not import it or leak paths',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar 本机素材 '));
  const file=join(dir,'sample.wav');
  await ff(dir,['-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=6.7','-c:a','pcm_s16le',file]);
  const image=join(dir,'photo.png');
  await ff(dir,['-f','lavfi','-i','color=blue:s=640x640','-frames:v','1',image]);
  const info=await mediaInfo({file:image,consent:true});
  assert.deepEqual([info.width,info.height,info.photoSizeOK,info.anchorSizeOK],[640,640,true,false]);
  const cli=spawnSync(process.execPath,['agent.mjs','media_info','-'],{cwd:import.meta.dirname,encoding:'utf8',
    input:JSON.stringify({ui:'zh',file,consent:true}),windowsHide:true});
  assert.equal(cli.status,0,cli.stdout);
  const sound=JSON.parse(cli.stdout);
  assert.deepEqual([sound.audioSeconds,sound.seconds,sound.channels,sound.sampleRate,sound.voiceDurationOK],[6.7,6.7,1,48000,true]);
  assert(!cli.stdout.includes('sample.wav'));
  assert.deepEqual((await readdir(dir)).sort(),['photo.png','sample.wav']);
  assert(toolsFor().find(x=>x.name==='avatar_media_info').annotations.readOnlyHint);
  await assert.rejects(mediaInfo({file,consent:false},'zh'),/确认/u);
  for(const file of ['relative.wav','https://example.invalid/c.mp4','//server/share/file.wav',join(dir,'not.html')])
    await assert.rejects(mediaInfo({file,consent:true}),/local path/u);
});

test('single-frame inspection reads literal JPEG, PNG and WebP paths and rejects disguised files',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar 单图 '));
  const jpg=join(dir,'face.jpg'),pattern=join(dir,'frame-%03d.JPEG'),png=join(dir,'photo.png');
  await ff(dir,['-f','lavfi','-i','color=teal:s=2000x2000','-frames:v','1',jpg]);
  await copyFile(jpg,pattern);
  await ff(dir,['-f','lavfi','-i','color=blue:s=640x480','-frames:v','1',join(dir,'frame-000.JPEG')]);
  await ff(dir,['-f','lavfi','-i','color=cyan:s=1536x864','-frames:v','1',png]);
  const webp=join(import.meta.dirname,'dist','backdrops','creator.webp');
  const [source]=(await probe(dir,webp)).streams;
  for(const [file,width,height] of [[jpg,2000,2000],[pattern,2000,2000],[png,1536,864],[webp,source.width,source.height]]){
    const info=await mediaInfo({file,consent:true});
    assert.deepEqual([info.kind,info.width,info.height,info.photoSizeOK],['image',width,height,true]);
    if(file===png)assert.equal(info.nativeAspect,'16:9');
    if(file===pattern)assert.equal(info.extension,'.jpeg');
  }
  const cli=spawnSync(process.execPath,['agent.mjs','media_info','-'],{cwd:import.meta.dirname,encoding:'utf8',
    input:JSON.stringify({ui:'zh',file:jpg,consent:true}),windowsHide:true});
  assert.equal(cli.status,0,cli.stdout);
  assert.deepEqual(JSON.parse(cli.stdout),{kind:'image',measuredBy:'ffprobe',extension:'.jpg',
    width:2000,height:2000,photoSizeOK:true,anchorSizeOK:false});
  for(const [original,name] of [[png,'fake.jpg'],[jpg,'fake.png'],[jpg,'fake.webp']]){
    const file=join(dir,name);
    await copyFile(original,file);
    await assert.rejects(mediaInfo({file,consent:true},'zh'),/扩展名/u);
    await assert.rejects(mediaInfo({file,consent:true},'en'),/extension/u);
  }
  const fakeVideo=join(dir,'fake.mp4');
  await copyFile(png,fakeVideo);
  await assert.rejects(mediaInfo({file:fakeVideo,consent:true}),/Cannot inspect|do not match/u);
});

test('selfie import uses the first audio track, never motion, and requires a bounded range for a long clip',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar selfie ')),clip=join(dir,'clip.mp4');
  await ff(dir,['-f','lavfi','-i','color=blue:s=80x48:r=24:d=8','-f','lavfi','-i','sine=duration=6:sample_rate=48000',
    '-c:v','libx264','-preset','ultrafast','-c:a','aac',clip]);
  const info=await mediaInfo({file:clip,consent:true});
  assert.deepEqual([info.kind,info.seconds,info.audioSeconds,info.fps,info.hasAudio],['video',8,6,24,true]);
  const extracted='a-0123456789abcdef.wav',output=join(dir,extracted);
  const received=[];
  const ctx={lang:'en',asset:async path=>{received.push(path);return 'source.mp4'},api:async(route,body)=>{
    assert.equal(route,'video-reference');
    assert.deepEqual(body,{source:'source.mp4',mode:'voice',start:0,duration:6});
    await makeVideoReference(dir,clip,output,body);
    return {asset:extracted};
  }};
  assert.equal(await importVoiceRef(ctx,{voiceRef:clip}),extracted);
  const [a]=(await probe(dir,output)).streams;
  assert.deepEqual([a.channels,a.sample_rate,Number(a.duration)],[1,'48000',6]);
  const lower=await makeVideoReference(dir,clip,join(dir,'minimum.wav'),{mode:'voice',start:0,duration:4});
  assert.equal(lower.seconds,4);
  const webm=join(dir,'different-track-lengths.webm');
  await ff(dir,['-i',clip,'-c:v','libvpx-vp9','-deadline','realtime','-c:a','libopus','-af','atrim=end=6',webm]);
  const web=await mediaInfo({file:webm,consent:true});
  assert.equal(web.audioSeconds,6);
  assert(web.seconds>7.9);
  const long=join(dir,'long.mov'),silent=join(dir,'silent.mp4');
  await ff(dir,['-f','lavfi','-i','color=s=80x48:d=17','-f','lavfi','-i','sine=duration=17','-c:v','libx264','-c:a','aac',long]);
  await ff(dir,['-i',clip,'-an','-c:v','copy',silent]);
  await assert.rejects(importVoiceRef(ctx,{voiceRef:long}),/4–15/u);
  await assert.rejects(importVoiceRef(ctx,{voiceRef:clip,voiceClip:{start:3,seconds:5}}),/4–15/u);
  await assert.rejects(importVoiceRef(ctx,{voiceRef:silent}),/no audio/u);
  assert.deepEqual(received,[clip]);
  ctx.api=async(route,body)=>{
    assert.equal(route,'video-reference');
    assert.deepEqual(body,{source:'source.mp4',mode:'voice',start:5,duration:7});
    return {asset:extracted};
  };
  assert.equal(await importVoiceRef(ctx,{voiceRef:long,voiceClip:{start:5,seconds:7}}),extracted);
  for(const [cmd,base] of [['create',{title:'Test',type:'manuscript',consent:true,anchorApproved:true}],
    ['voices',{projectId:'p-'+'1'.repeat(24),rev:1}]]){
    const input={...base,voiceRef:long,voiceClip:{start:5.2,seconds:6.7}};
    validate(cmd,input);
    assert.throws(()=>validate(cmd,{...input,voiceRef:'a.wav'}),/selfie video/u);
    assert.throws(()=>validate(cmd,{...input,voiceClip:{start:-1,seconds:5}}),/voiceClip/u);
    assert.throws(()=>validate(cmd,{...input,voiceClip:{start:0,seconds:15.1}}),/voiceClip/u);
  }
});
