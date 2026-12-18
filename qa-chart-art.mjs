import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {VISUAL_TEMPLATES} from './dist/presentation-options.js';
import {GRAPHIC_KINDS,normalizeGraphic} from './dist/graphic-options.js';
import {chartPage} from './dist/chart-art.js';
import {chartBeats} from './editorial-layer.mjs';
import {editorialLayer} from './editorial-render.mjs';
import {graphicTake} from './presentation-render.mjs';
import {probe} from './render.mjs';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';

const kinds=GRAPHIC_KINDS.filter(k=>k!=='card');
const slots=[{x:30,y:62,w:322,h:200,safe:true,side:'left'},{x:928,y:62,w:322,h:200,safe:true,side:'right'}];
const demo=kind=>normalizeGraphic({kind,title:'小队 · Team',summary:'交给下一棒 / Ready',unit:'%',
  items:['计划','Find','确认','Done','Go','Review'].slice(0,kind==='number'?1:['steps','timeline','flow'].includes(kind)?6:4)
    .map((label,i)=>({label,value:String([14,41,27,18,22,9][i])}))});

test('chart timeline follows approved cues and protects late beats; content is never program text',()=>{
  const graphic=demo('branch'),times=chartBeats({graphic,captionTrack:{cues:[{text:'计划',start:1200,end:2000},{text:'Find',start:9400,end:10000}]}},10);
  assert(Math.abs(times[0]-1.08)<.01);
  assert(times.every((v,i)=>v<=4.71&&(!i||times[i-1]<v)));
  for(const kind of kinds)assert(chartBeats({graphic:demo(kind)},10).at(-1)<=5.71);
  assert.equal(chartBeats({graphic:{...graphic,chartVersion:undefined}},10),undefined);
  const html=chartPage({...graphic,title:'</script><script>alert("x")</script>'},VISUAL_TEMPLATES[0],6).html;
  assert.equal(html.match(/<script>/gu).length,1);
  assert(!/https?:|Math\.random|setTimeout|setInterval|requestAnimationFrame|fetch\(/u.test(html));
});

test('structured charts reject unsafe or undersized callout boxes before rendering',async()=>{
  const layout={left:{...slots[0],safe:false},right:{...slots[1],w:120}};
  await assert.rejects(editorialLayer({graphic:demo('branch')},layout,5,'glass-v1'),{uiId:'deck.overlayNoSpace'});
  const small={left:{...slots[0],w:146,h:90}};
  await assert.rejects(editorialLayer({graphic:{...demo('flow'),animation:'still'}},small,5,'glass-v1'),{uiId:'deck.overlayNoSpace'});
});

const run={skip:!process.env.AVATAR_QA_BROWSER,timeout:90000};
test('all chart kinds × all looks: different geometry, deterministic seek, safe transparent overlays',run,async()=>{
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--disable-background-networking']});
  try{
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    // A two-way decision paraphrased by the presenter: both options AND
    // the outcome need to be readable by frame 160 of a 239-frame scene.
    const example={graphic:normalizeGraphic({kind:'branch',title:'七点满座',summary:'重算并通知',
      items:[{label:'改到六点半'},{label:'换一家餐厅'}]}),
      captionTrack:{cues:[{start:3450,end:5490,text:'改六点半或换隔壁店'}]}};
    const seconds=239/24,times=chartBeats(example,seconds);
    await p.setContent(chartPage(example.graphic,VISUAL_TEMPLATES[0],seconds,{times}).html);
    assert.deepEqual(await p.evaluate(()=>{
      function snapshot(frame){window.avatarAnimation.seek(frame/24);return document.querySelector('canvas').toDataURL()}
      const a=snapshot(85),b=snapshot(160),c=snapshot(238);
      return [a!==b,b===c];
    }),[true,true]);
    for(const overlay of [false,true]){
      const seen=new Map();
      for(const style of VISUAL_TEMPLATES)for(const kind of kinds){
        const info=style.key+' '+kind+' '+(overlay?'overlay':'board');
        const {html}=chartPage(demo(kind),style,5,{slots:overlay?slots:null});
        await p.setContent(html);
        assert.deepEqual(errors,[],info);
        const result=await p.evaluate(overlay=>{
          const src=document.querySelector('canvas'),c=src.getContext('2d');
          const tiny=document.createElement('canvas'),ctx=tiny.getContext('2d',{willReadFrequently:true});
          tiny.width=164;tiny.height=overlay?42:92;
          function seek(t){
            window.avatarAnimation.seek(t);ctx.clearRect(0,0,164,92);ctx.drawImage(src,0,0,tiny.width,tiny.height);
            let h=7;for(const value of ctx.getImageData(0,0,tiny.width,tiny.height).data)h=(Math.imul(h,31)+value)|0;
            return h;
          }
          const final=seek(4.91),early=seek(.15),again=seek(4.91);
          const opaque=(x,w)=>c.getImageData(x,0,w,src.height).data.some((v,i)=>i%4===3&&v);
          return {final,early,again,safe:!overlay||(!opaque(352,576)&&opaque(30,322)&&opaque(928,322))};
        },overlay);
        assert.equal(result.final,result.again,info);assert.notEqual(result.early,result.final,info);assert(result.safe,info);
        assert(!seen.has(result.final),info+' duplicates '+seen.get(result.final));seen.set(result.final,info);
      }
    }
    // A chart must not degrade to identical text when only one safe side remains.
    for(const still of [true,false]){
      const drawings=new Set();
      for(const kind of ['pie','line','org','branch']){
        const box={...slots[0],w:202,h:126};
        await p.setContent(chartPage(demo(kind),VISUAL_TEMPLATES[0],5,{slots:[box],still}).html);
        drawings.add(await p.evaluate(()=>{
          window.avatarAnimation.seek(4.9);
          const c=document.querySelector('canvas').getContext('2d');
          let hash=0;
          for(const v of c.getImageData(42,104,56,68).data)hash=Math.imul(hash,31)+v|0;
          return hash;
        }));
      }
      assert.equal(drawings.size,4,'single-slot chart geometry must survive');
    }
    // A single narrow safe box cannot be expanded into the host or subtitle band.
    await p.setContent(chartPage(demo('flow'),VISUAL_TEMPLATES.at(-1),5,
      {slots:[{x:30,y:12,w:144,h:50}],still:true}).html);
    assert.deepEqual(await p.evaluate(()=>{
      const c=document.querySelector('canvas').getContext('2d');
      const text=()=>c.canvas.toDataURL(),a=text();
      window.avatarAnimation.seek(3);
      return [a===text(),c.getImageData(30,12,144,50).data.some(v=>v),c.getImageData(174,0,1106,90).data.every(v=>!v)];
    }),[true,true,true]);
    assert.deepEqual(errors,[]);
  }finally{await closeManaged(browser)}
});

test('structured charts export a real board and a transparent track at the exact frame count',run,async()=>{
  const dir=await mkdtemp(join(tmpdir(),'avatar-charts-'));
  const graphic={...demo('org'),graphicStyle:'neon-v1'};
  const file=await graphicTake(dir,graphic,12,'take-01');
  const v=(await probe(dir,file,true)).streams[0];
  assert.deepEqual([v.codec_name,v.nb_read_frames,v.width,v.height],['h264','12',1280,720]);
  const layer=await editorialLayer({graphic:demo('branch')},{left:slots[0],right:slots[1]},.5,'glass-v1');
  try{
    const alpha=(await probe(dir,layer.path,true)).streams[0];
    assert.deepEqual([alpha.pix_fmt,alpha.nb_read_frames,alpha.width,alpha.height],['argb','12',1280,262]);
  }finally{await layer?.close()}
});
