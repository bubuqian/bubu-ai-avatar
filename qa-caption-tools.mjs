import test from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {normalizePlan,PROFILE,videoPrompt} from './profile.mjs';
import {samePresenter} from './reuse.mjs';
import {ass,ff} from './render.mjs';
import {captureContext,captionIssue,captionLabel,toSrt} from './dist/caption-tools.js';
import {alignCaptions,trackFromPcm,normalizeCaptions,renderedCaptions,projectSrt,proportionalCues} from './caption-tools.mjs';

const scene={language:'zh',text:'你好，世界。',audio:'a-1234567890abcdef.wav',motion:'steady',layout:'host'};
const draft={profile:PROFILE.id,mode:'talk',stage:'studio',scenes:[scene]};
const basis=captureContext(scene,false);
function samples(){
  const pcm=Buffer.alloc(3*96000);
  for(let ms=0;ms<3000;ms++){
    if(ms<200||ms>=2500||ms>=1000&&ms<1400)continue;
    for(let i=0;i<48;i++)pcm.writeInt16LE(Math.round(5000*Math.sin(2*Math.PI*i/48)),96*ms+2*i);
  }
  return pcm;
}
const edited=()=>({...trackFromPcm(samples(),basis).track,style:'warm',
  cues:[{start:160,end:1190,text:'您好，'},{start:1250,end:2500,text:'世界。'}]});

test('short automatic cues merge by actual time, preserving list items, spaces and landscape/portrait budgets',()=>{
  for(const portrait of [false,true]){
    const text='拍摄之前有几件事：架灯、录音、调整机位。准备妥当再开拍。';
    const cues=proportionalCues(text,portrait,4);
    assert.deepEqual(cues.map(c=>c.text),['拍摄之前有几件事：','架灯、录音、调整机位。','准备妥当再开拍。']);
    assert.equal(cues[0].start,0);assert.equal(cues.at(-1).end,4);
    for(const [i,c] of cues.entries()){
      assert(c.end-c.start>=.9);
      if(i)assert.equal(c.start,cues[i-1].end);
    }
    const {track}=trackFromPcm(Buffer.alloc(4*96000,12),{...basis,text,portrait});
    assert.equal(captionIssue(track),'');
    assert.deepEqual(track.cues.map(c=>c.text),cues.map(c=>c.text));
    const en='Yes. No. Start over. Every day. The cost is 1.25 dollars.';
    const english=proportionalCues(en,portrait,6);
    assert.equal(english.map(c=>c.text).join(' '),en);
    assert(english[0].text.startsWith('Yes. No.'));
    assert(english.every(c=>c.text.length<=(portrait?32:44)));
    const tight='甲、乙、丙、丁、戊、己、庚、辛、壬、癸。';
    const packed=proportionalCues(tight,portrait,3);
    assert.equal(packed.map(c=>c.text).join(''),tight);
    assert(packed.every(c=>c.text.length<=(portrait?16:22)));
  }
});

test('saved snapshots retain original SRT timing and new burns match new SRT grouping',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-caption-versions-'));
  await writeFile(join(dir,'voice-01.json'),JSON.stringify({frames:96}));
  const text='开拍前先做准备：架灯、录音、调整机位。然后看效果。';
  const fresh=normalizePlan({...draft,scenes:[{...scene,text}]});
  const legacy=structuredClone(fresh);
  delete legacy.scenes[0].autoCaptionVersion;
  for(const plan of [legacy,normalizePlan(legacy),fresh,normalizePlan(fresh)]){
    const line=plan.scenes[0],grouped=!!line.autoCaptionVersion;
    const srt=await projectSrt(dir,plan),sub=ass(line,plan,1024,768,4);
    assert.equal(srt.includes('架灯、录音、调整机位。'),grouped);
    assert.equal(sub.includes('架灯、录音、调整机位。'),grouped);
    assert.equal(srt.includes('架灯、\r\n'),!grouped);
  }
});

test('pause tracking uses real PCM, handles quiet edges, rejects silence and preserves script',()=>{
  const {track,snaps}=trackFromPcm(samples(),basis);
  assert.equal(track.durationMs,3000);
  assert.equal(track.cues.map(c=>c.text).join(''),scene.text);
  assert.equal(snaps,1);
  assert.deepEqual(track.cues.map(c=>[c.start,c.end]),[[200,1200],[1200,2500]]);
  assert.throws(()=>trackFromPcm(Buffer.alloc(3*96000),basis),{uiId:'captions.invalid'});
  const plain=trackFromPcm(Buffer.alloc(3*96000,12),basis);
  assert.equal(plain.snaps,0);
  assert.equal(plain.track.cues[1].end,3000);
});

test('re-alignment keeps the reviewed words and translation even with different automatic line breaks',()=>{
  const old=edited();
  old.cues=[{start:600,end:2000,text:'你好，大家！',translation:'Hello, everyone!'}];
  const {track,snaps}=trackFromPcm(samples(),basis,old);
  assert.deepEqual(track.cues,[{...old.cues[0],start:200,end:2500}]);
  assert.equal(track.style,'warm');
  assert.equal(snaps,0);
  for(const next of [{audio:'other.wav'},{text:'你好，现在。'},{language:'en'},{portrait:true}]){
    const newer=trackFromPcm(samples(),{...basis,...next},old);
    assert(newer.track.cues.every(c=>!c.translation));
  }
});

test('audio alignment decodes the same 48 kHz mono recording without changing project assets',async()=>{
  const pcm=samples(),header=Buffer.alloc(44);
  header.write('RIFF');header.writeUInt32LE(36+pcm.length,4);header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
  header.writeUInt32LE(48000,24);header.writeUInt32LE(96000,28);header.writeUInt16LE(2,32);
  header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);
  const dir=await mkdtemp(join(tmpdir(),'avatar-pause-test-')),file=join(dir,scene.audio);
  await writeFile(file,Buffer.concat([header,pcm]));
  assert.deepEqual(await alignCaptions(file,basis),trackFromPcm(pcm,basis));
  const reviewed=edited();reviewed.cues[0].translation='Hello!';
  assert.deepEqual(await alignCaptions(file,{...basis,reviewed}),trackFromPcm(pcm,basis,reviewed));
});

test('normalization drops stale tracks, refuses invalid timing and does not touch H3 or reuse eligibility',()=>{
  const track=edited();
  const old=normalizePlan(draft),next=normalizePlan({...draft,scenes:[{...scene,captionTrack:track}]});
  assert.equal(videoPrompt(old.scenes[0]),videoPrompt(next.scenes[0]));
  assert(samePresenter(old,old.scenes[0],next,next.scenes[0]));
  assert.deepEqual(next.scenes[0].captionTrack,track);
  for(const changes of [{text:'新台词'},{audio:'a-abcdef1234567890.wav'},{language:'en'}]){
    assert.equal(normalizeCaptions(track,{...scene,...changes}),undefined);
  }
  assert.equal(normalizeCaptions(track,scene,true),undefined);
  for(const changes of [{start:-1},{end:3333},{start:1189},{end:1120},{text:'a\nb'},{text:'字'.repeat(23)}]){
    const bad=edited();
    Object.assign(bad.cues[1],changes);
    assert.throws(()=>normalizeCaptions(bad,scene),{uiId:'captions.invalid'});
    assert.equal(normalizeCaptions(bad,scene,false,{optional:true}),undefined);
  }
  assert.throws(()=>renderedCaptions(next.scenes[0],false,2.9),{uiId:'captions.invalid'});
});

test('ASS burn-in is post-only, safe against style markup and defaults to previous caption styling',()=>{
  const plan={mode:'talk',captions:true};
  const unchanged=ass(scene,plan,1024,768,3);
  assert.match(unchanged,/Dialogue: 3,0:00:00\.00,0:00:01\.50,Studio,,0,0,0,,\{\\an2\\pos\(512,715\)\\fs37\\bord2\.4\\1c&HFFFFFF&\\3c&H26201B&\}你好，/u);
  const editedScene={...scene,captionTrack:edited()};
  const content=ass(editedScene,plan,1024,768,3.5);
  assert.match(content,/0:00:00\.16,0:00:01\.19,.*88E4FF.*您好，/u);
  assert.match(content,/0:00:01\.25,0:00:02\.50/u);
  assert.doesNotMatch(ass(editedScene,{...plan,captions:false},1024,768,3),/Dialogue:/u);
  const vertical={...editedScene.captionTrack,portrait:true,style:'contrast'};
  vertical.cues[0].text='{\\p1}Hi';
  const text=ass({...scene,captionTrack:vertical},{...plan,outputFormat:'portrait',presentation:{}},720,1280,3,{});
  assert.match(text,/\\pos\(360,1254\)\\fs36\\b1/u);
  assert.doesNotMatch(text,/\\p1/u);
  assert.equal(captionIssue({...vertical,cues:[{text:'字'.repeat(17),start:50,end:200}]}),'long');
});

test('optional translations stay with the timed caption and do not affect source scripts, audio or reuse',()=>{
  const track=edited(),old=normalizePlan(draft);
  Object.assign(track.cues[0],{translation:'  Hello <world>  ',unexpected:'omit'});
  track.cues[1].translation='  ';
  const next=normalizePlan({...draft,scenes:[{...scene,captionTrack:track}]});
  const result=next.scenes[0],normalized=result.captionTrack;
  assert.deepEqual(normalized.cues[0],{...edited().cues[0],translation:'Hello <world>'});
  assert.deepEqual(normalized.cues[1],edited().cues[1]);
  assert.equal(result.text,scene.text);
  assert.equal(result.audio,scene.audio);
  assert.equal(videoPrompt(old.scenes[0]),videoPrompt(result));
  assert(samePresenter(old,old.scenes[0],next,result));
  assert.equal(renderedCaptions(result,false,3).cues[0].translation,'Hello <world>');
  assert.equal(renderedCaptions({...result,audio:'a-new.wav'},false,3).cues[0].translation,undefined);
  assert.equal(toSrt(normalized.cues),
    '1\r\n00:00:00,160 --> 00:00:01,190\r\n您好，\r\nHello &lt;world&gt;\r\n\r\n2\r\n00:00:01,250 --> 00:00:02,500\r\n世界。\r\n\r\n');
  const plan={mode:'talk',captions:true};
  const text=ass(result,plan,1024,768,3);
  assert.equal(text.match(/0:00:00\.16,0:00:01\.19/gu).length,2);
  assert.equal(text.match(/0:00:01\.25,0:00:02\.50/gu).length,1);
  assert.doesNotMatch(ass(result,{...plan,captions:false},1024,768,3),/Dialogue:/u);
  normalized.cues[0].translation='{\\p1}Hi\\NThere';
  assert.doesNotMatch(ass(result,plan,1024,768,3),/\\p1|\\NThere/u);
  normalized.cues[0].translation='';
  assert.equal(ass(result,plan,1024,768,3),ass({...result,captionTrack:edited()},plan,1024,768,3));
});

test('second line rejects control characters, non-text and overflow before rendering, with orientation-specific budgets',()=>{
  for(const portrait of [false,true]){
    const track={...edited(),portrait},cue=track.cues[0],limit=portrait?44:64;
    for(const value of ['','ok','字'.repeat(limit/2),'x'.repeat(limit)]){
      cue.translation=value;
      assert.equal(captionIssue(track),'');
    }
    for(const value of [null,{},13,'line\nbreak','\u0001','\u2028','x'.repeat(limit+1),'字'.repeat(limit/2+1)]){
      cue.translation=value;
      assert.equal(captionIssue(track),'translationLong');
      assert.throws(()=>normalizeCaptions(track,scene,portrait),{uiId:'captions.invalid'});
    }
  }
});

test('FFmpeg draws two distinct rows in bounds for landscape, portrait and the 90px mobile slide band',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-dual-caption-'));
  for(const [w,h,slides] of [[1024,768,false],[1280,720,true],[720,1280,false],[720,1280,true]]){
    const portrait=w<h,translation='W'.repeat(portrait?44:64);
    const track={...edited(),portrait,style:'contrast',cues:[{start:0,end:2000,text:'MAIN',translation}]};
    const plan={mode:slides?'lecture':'talk',presentation:slides?{}:undefined,captions:true,outputFormat:portrait?'portrait':'landscape'};
    const file='caption-'+w+'-'+Number(slides)+'.ass';
    await writeFile(join(dir,file),ass({...scene,captionTrack:track},plan,w,h,3,slides?{}:undefined));
    const {stdout:frame}=await ff(dir,['-f','lavfi','-i','color=black:size='+w+'x'+h+':d=1','-vf','subtitles='+file,
      '-frames:v','1','-pix_fmt','gray','-f','rawvideo','pipe:1'],{encoding:'buffer'});
    assert.equal(frame.length,w*h);
    let left=w,right=0,last=-2;
    const rows=[];
    for(let i=0;i<frame.length;i++){
      if(frame[i]<140)continue;
      const y=Math.floor(i/w),x=i%w;
      if(y>last+1)rows.push(y);
      left=Math.min(left,x);right=Math.max(right,x);last=y;
    }
    assert.equal(rows.length,2,JSON.stringify({file,rows}));
    assert(left>8&&right<w-8&&last<h-3,JSON.stringify({file,left,right,last}));
    if(slides&&portrait)assert(rows[0]>=h-90);
  }
});

test('SRT offsets follow the cumulative padded frame timeline, not source lengths or UI drafts',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-srt-'));
  const scenes=['01','02','03','04'].map(id=>({...scene,id,captionTrack:edited()}));
  scenes[3].captionTrack.cues[0].translation='Hello';
  for(const scene of scenes)await writeFile(join(dir,'voice-'+scene.id+'.json'),JSON.stringify({frames:73}));
  const srt=await projectSrt(dir,{scenes});
  assert.match(srt,/1\r\n00:00:00,160 --> 00:00:01,190\r\n您好，/u);
  assert.match(srt,/7\r\n00:00:09,285 --> 00:00:10,315\r\n您好，\r\nHello\r\n\r\n/u);
  assert.equal(srt.match(/ --> /gu).length,8);
  assert.match(toSrt([{start:3723004,end:3724500,text:'Hello.'}]),/01:02:03,004 --> 01:02:04,500/u);
  await assert.rejects(projectSrt(dir,{scenes:[{...scene,id:'../01'}]}),{uiId:'captions.invalid'});
});

test('bilingual controls do not change the language of the exported content',()=>{
  assert.equal(captionLabel('align','en'),'Align to pauses');
  assert.equal(captionLabel('align','zh'),'按音轨停顿对齐');
  assert.match(toSrt(edited().cues),/您好，/u);
});

// Isolated in-memory page. No service, profile reuse, real assets, or network.
test('caption editor: bilingual review, editing, stale completion and reset',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:30000},async()=>{
    const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
      join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
    const browser=await launchManaged(pp,{headless:true,executablePath:process.env.AVATAR_QA_BROWSER,
      args:['--disable-gpu','--no-first-run','--disable-background-networking','--disable-extensions']});
    try{
      const page=await browser.newPage(),origin='http://caption-fixture.test',errors=[];
      await page.setViewport({width:375,height:820});
      page.on('pageerror',e=>errors.push(e.message));
      await page.setRequestInterception(true);
      page.on('request',async req=>{
        const url=new URL(req.url());
        if(url.origin!==origin)return req.abort();
        if(url.pathname==='/')return req.respond({status:200,contentType:'text/html;charset=utf-8',
          headers:{'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'"},
          body:'<!doctype html><html><head><title>QA</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/studio-shell.css"></head><body><div id="host"></div></body></html>'});
        if(!['/caption-tools.js','/ui-language.js','/ui-messages.js','/audio-review.js','/style.css','/studio-shell.css'].includes(url.pathname))return req.abort();
        const body=await readFile(join(import.meta.dirname,'dist',url.pathname.slice(1)));
        await req.respond({status:200,contentType:url.pathname.endsWith('.css')?'text/css;charset=utf-8':'text/javascript;charset=utf-8',body});
      });
      await page.goto(origin);
      const result=await page.evaluate(async (scene,aligned)=>{
        const {mountCaptionTools}=await import('./caption-tools.js');
        const {selectUiLanguage}=await import('./ui-language.js');
        const host=document.querySelector('#host'),project={mode:'talk',captions:true};
        let ok=false,saved=0,wait=false,finish;
        const req=async(path,body)=>{
          if(path!=='/api/captions/align'||body.text!==scene.text)throw Error('bad request');
          if(wait)await new Promise(resolve=>{finish=resolve;});
          const response=structuredClone(aligned);
          response.track.audio=body.audio;
          return response;
        };
        const view=mountCaptionTools(host,{scene,project,req,save:()=>{saved++;view.refresh();},approved:()=>ok});
        const summary=host.querySelector('summary');
        summary.click();
        const [align,reset,undo,exportSrt]=host.querySelectorAll('button');
        const disabled=align.disabled;
        ok=true;view.refresh();
        await align.onclick();
        const start=host.querySelector('input[type="number"]'),input=host.querySelector('input[type="text"]');
        const set=(el,value)=>{el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));};
        const {textContent:zh}=summary;
        const style=host.querySelector('select');
        style.value='contrast';style.dispatchEvent(new Event('change',{bubbles:true}));
        set(input,'您好，');set(start,'0.860');
        const translation=host.querySelector('[data-caption-field="translation"]');
        const localized=translation.closest('label').textContent.includes('译文');
        set(translation,'Hello!');
        selectUiLanguage('en',{remember:false});
        const mobile=host.scrollWidth<=host.clientWidth+1;
        const switched=translation.closest('label').textContent.includes('Translation')&&translation.value==='Hello!';
        const text=input.value,english=summary.textContent;
        const track=structuredClone(scene.captionTrack);
        set(translation,'X'.repeat(65));
        const rejected=exportSrt.disabled&&host.querySelector('[role=status]').textContent.includes('translation');
        set(translation,'  ');
        const single=!exportSrt.disabled&&!Object.hasOwn(scene.captionTrack.cues[0],'translation');
        set(translation,'Hello!');
        set(start,'1.21');
        const blocked=exportSrt.disabled&&host.querySelector('[role=status]').textContent.includes('overlap');
        set(start,'0.220');
        const valid=!exportSrt.disabled;
        reset.click();const cleared=!scene.captionTrack;undo.click();
        const restored=scene.captionTrack?.cues[0].start;
        await align.onclick();
        const kept=scene.captionTrack.cues[0].translation==='Hello!'&&scene.captionTrack.cues[0].text==='您好，'&&
          scene.captionTrack.cues[0].start===aligned.track.cues[0].start;
        wait=true;const aligning=align.onclick();scene.audio='other.wav';view.refresh();finish();await aligning;
        const stale=host.innerText.includes('Previous caption edits')&&exportSrt.hidden&&!host.querySelector('input');
        wait=false;await align.onclick();
        const fresh=!scene.captionTrack.cues.some(c=>c.translation);
        return {saved,track,text,zh,english,blocked,valid,cleared,restored,disabled,stale,localized,switched,mobile,rejected,single,kept,fresh,media:host.querySelectorAll('audio').length};
      },scene,trackFromPcm(samples(),basis));
      await page.waitForNetworkIdle({idleTime:600,timeout:5000});
      assert.deepEqual(errors,[]);
      assert.equal(result.zh,'逐句字幕与时间');assert.equal(result.english,'Caption text & timing');
      assert.equal(result.track.cues[0].start,860);
      assert.equal(result.track.cues[0].translation,'Hello!');
      assert.equal(result.track.style,'contrast');
      assert.equal(result.text,'您好，');assert.equal(result.restored,220);
      for(const flag of ['disabled','blocked','valid','cleared','stale','localized','switched','mobile','rejected','single','kept','fresh'])assert.equal(result[flag],true,flag);
      assert.equal(result.media,0);assert(result.saved>=6);
    }finally{await closeManaged(browser);}
  });
