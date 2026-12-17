import test from 'node:test';
import assert from 'node:assert/strict';
import {win32} from 'node:path';
import {selectUiLanguage} from './dist/ui-language.js';
import {videoFilename,srtFilename} from './dist/edit-state.js';

const id='j-0123456789abcdef',pid='p-112233445566778899aabbcc';
const base=Object.freeze({id,title:'夏夜观星',kind:'full',created:'2026-12-15T04:05:06.123Z',output:'/media/'+id+'/final.mp4'});
const language=value=>selectUiLanguage(value,{remember:false});

test('localized video and subtitle names share a stable job stem, regardless of download time',()=>{
  language('zh');
  const original='夏夜观星_全片_2026-12-15_04-05-06Z_89abcdef_r01';
  assert.equal(videoFilename(base,'Changed'),original+'.mp4');
  assert.equal(srtFilename(base),original+'.srt');
  assert.equal(videoFilename({...base,created:'2026-12-15T12:05:06+08:00',updated:'later'}),original+'.mp4');
  assert.match(videoFilename({...base,kind:'test'}),/^夏夜观星_片段_/u);
  assert.match(videoFilename({...base,partial:true}),/^夏夜观星_选段合辑_/u);
  language('en');
  assert.match(videoFilename(base),/^夏夜观星_Full video_/u);
  assert.match(videoFilename({...base,kind:'test'}),/^夏夜观星_Segment_/u);
  assert.match(videoFilename({...base,partial:true}),/^夏夜观星_Selected segments_/u);
  assert.equal(videoFilename(null),'Untitled_Full video_Undated.mp4');
});

test('adoption, pinned original, new stitches, previews and parallel jobs get distinct names',()=>{
  language('zh');
  const next={...base,output:'/media/'+id+'/final-r103.mp4'};
  const studio='/studio-media/'+pid+'/'+id+'/v-aabbccdd12345678/';
  assert.match(videoFilename(next),/_r103\.mp4$/u);
  assert.match(videoFilename({...next,studioAdopted:base.output}),/_r01\.mp4$/u);
  assert.match(videoFilename({...next,studioAdopted:studio+'final.mp4'}),/_v-12345678\.mp4$/u);
  assert.match(videoFilename({...base,kind:'test',output:studio+'take-02.mp4'}),/_片段_.+_v-12345678\.mp4$/u);
  const other='j-0123456789abcdee';
  assert.notEqual(videoFilename(base),videoFilename({...base,id:other,output:base.output.replace(id,other)}));
  assert.doesNotMatch(videoFilename({...base,studioAdopted:studio.replace(id,other)+'final.mp4'}),/12345678/u);
});

test('titles cannot become directories, device files, script fragments or raw private metadata',()=>{
  language('zh');
  for(const title of ['CON','  NUL.txt','LPT¹.prn','com2','AUX.','C:\\Users\\private\\clip.mp4',
    '../../private','/home/private','https://example.invalid/private','a@example.invalid','API_KEY=private',
    'Bearer private','  ...  ',null,42,{title:'not a string'}]){
    assert.match(videoFilename({...base,title},'备用名称'),/^备用名称_全片_/u);
  }
  const wrong=videoFilename({id:'private',created:'private',brief:'private',prompt:'private',text:'private',
    output:'/media/private/secret-final-r02.mp4',title:'',script:'private',updated:'secret'});
  assert.equal(wrong,'未命名视频_全片_日期未知.mp4');
  const filtered=videoFilename({...base,title:' Demo: 2.0 <b>|"&$%#?*\n\u0000\u202e '});
  assert.match(filtered,/^Demo 2\.0 b_/u);
  assert.doesNotMatch(filtered,/[<>:"/\\|?*&$%#\u0000-\u001F\u202e]/u);
  assert.equal(win32.basename(filtered),filtered);
});

test('export caps both Unicode and encoded length without breaking a grapheme or the suffix',()=>{
  language('zh');
  for(const title of ['试'.repeat(180),'👩‍🚀'.repeat(40),'e\u0301'.repeat(54)+'👩‍🚀','标题\ud800']){
    const file=videoFilename({...base,title,partial:true});
    assert(file.length<=120&&Buffer.byteLength(file,'utf8')<=240);
    assert(file.isWellFormed());
    assert.match(file,/_选段合辑_.+_89abcdef_r01\.mp4$/u);
  }
  const joined=videoFilename({...base,title:'星'.repeat(54)+'👩‍🚀'});
  assert.equal(joined.split('_')[0],'星'.repeat(54));
});
