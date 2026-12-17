import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Readable} from 'node:stream';
import {captionLines,contentLanguage,wrapText} from './render-text.mjs';
import {ff,finish,renderScene,probe} from './render.mjs';
import {presentationSources,staticHtmlPages} from './presentation-source.mjs';
import {graphicAss} from './presentation-render.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';

const spoken='Today we will explore the possibilities of animation.';
const chinese='中国人都说，我挺好的。';
test('captions use word boundaries, balance the last cue and preserve the original script',()=>{
  for(const limit of [22,16]){
    const parts=captionLines(spoken,limit);
    assert.deepEqual(parts,['Today we will explore the','possibilities of animation.']);
    const numbers="Don't misread 3.5%, 1,000 or 10:30 in the U.S. market.";
    assert.equal(captionLines(numbers,limit).join(' '),numbers);
    assert.deepEqual(captionLines(chinese,limit),['中国人都说，','我挺好的。']);
    assert.deepEqual(captionLines('他说“开始！”我们出发。',limit),['他说“开始！”','我们出发。']);
    const mixed=captionLines('今天说说 English animation，明天介绍 3.14。',limit);
    assert.equal(mixed.join('').replaceAll(' ',''),'今天说说Englishanimation，明天介绍3.14。');
    assert(mixed.some(c=>c.includes('animation')));
  }
  assert.deepEqual(wrapText('Quick and easy guide',10),['Quick and','easy guide']);
  assert.deepEqual(wrapText('e\u0301'.repeat(6),3),['e\u0301'.repeat(3),'e\u0301'.repeat(3)]);
  assert.equal(contentLanguage('zh',spoken),'zh');
  assert.equal(contentLanguage('en',chinese),'en');
});

test('static webpage labels and continuations follow the original source, not the UI',async()=>{
  const html='<html><p>'+spoken.repeat(7)+'</p></html>';
  const pages=staticHtmlPages(html);
  assert.equal(pages[0].title,'Web presentation');
  assert.match(pages[1].title,/\(cont\.\)$/u);
  assert.doesNotMatch(JSON.stringify(pages),/\p{Script=Han}|。/u);
  assert.equal(staticHtmlPages('<h2>Where?</h2><p>'+spoken+'</p>')[0].text,'Where? '+spoken);
  assert.equal(staticHtmlPages('<html lang="zh-CN"><p>'+spoken+'</p></html>')[0].title,'网页演示');
  const zh=staticHtmlPages('<p>'+chinese+'</p>')[0];
  assert.equal(zh.title,'网页演示');
  assert.match(graphicAss({kind:'source',summary:zh.body},1),/网页正文/u);
  assert.match(graphicAss({kind:'card',language:'zh',title:spoken},1),/演示图解/u);
  const root=await mkdtemp(join(tmpdir(),'avatar-web-labels-'));
  const source=await presentationSources(root,async path=>path);
  const deck=await source.add('example',{stream:Readable.from([html]),ext:'.html',name:'slides.html'});
  const surface=await readFile(join(root,'decks',deck.id,'page-1.ass'),'utf8');
  assert.match(surface,/Web content/u);
  assert.doesNotMatch(surface,/\p{Script=Han}/u);
});

test('FFmpeg renders both languages and generated charts, keeping audio and video duration',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-subtitles-'));
  const timing={frames:96,seconds:4,aligned:'voice.wav'};
  await ff(dir,['-f','lavfi','-i','sine=frequency=490:sample_rate=48000','-t','4',timing.aligned]);
  const project={mode:'lecture',captions:true,aiLabel:true};
  const english={id:'01',language:'en',layout:'board',text:spoken,visual:{title:'Stay curious',body:spoken}};
  const tracks=[
    await renderScene(dir,english,project,timing),
    await renderScene(dir,{...english,id:'02',language:'zh',text:chinese},project,timing),
    await renderScene(dir,{...english,id:'03',graphic:{kind:'card',title:'Presentation',summary:spoken}},
      {...project,explainer:{version:EXPLAINER_VERSION}},timing),
  ];
  const labels=await readFile(join(dir,'take-01.ass'),'utf8');
  assert.match(labels,/Key point/u);
  assert.match(labels,/AI-generated/u);
  assert.doesNotMatch(labels,/\p{Script=Han}/u);
  const captions=labels.split('\n').filter(l=>l.includes('\\an2\\pos')).map(l=>l.split('}').at(-1));
  assert.deepEqual(captions,captionLines(spoken));
  const zh=await readFile(join(dir,'take-02.ass'),'utf8');
  assert.match(zh,/知识卡/u);
  assert.match(zh,/AI 生成 \/ 演绎/u);
  assert.match(zh,/Stay curious/u);
  const diagram=await readFile(join(dir,'take-03-graphic.ass'),'utf8');
  assert.match(diagram,/Visual guide/u);
  assert.doesNotMatch(diagram,/\p{Script=Han}/u);
  const final=await finish(dir,tracks,tracks.map(()=>timing),project.mode);
  assert.equal(final.frames,288);
  const media=await probe(dir,final.out);
  assert.equal(media.streams.find(s=>s.codec_type==='video').nb_frames,'288');
  assert(Math.abs(Number(media.streams.find(s=>s.codec_type==='audio').duration)-12)<.05);
});
