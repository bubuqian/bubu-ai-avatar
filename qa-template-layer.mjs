import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {readFileSync,readdirSync} from 'node:fs';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {templateLayerPage} from './template-layer.mjs';
import {calloutModel} from './editorial-layer.mjs';
import {templateLibrary,templatePreview} from './template-library.mjs';
import {VISUAL_TEMPLATES,isCollectionStyle} from './dist/presentation-options.js';

const slots={left:{safe:true,x:30,y:62,h:200,w:322,side:'left'},right:{safe:true,x:928,y:62,h:200,w:322,side:'right'}};
const cases=VISUAL_TEMPLATES.filter(t=>isCollectionStyle(t.id));
const graphic={title:'Why does it matter? 为什么？',kind:'bars',unit:'%',items:[{label:'Plan A',value:'27'},{label:'方案乙',value:'55'}]};
test('the public registry is bilingual, bounded, and agrees with the files installed',()=>{
  const list=templateLibrary({ui:'zh'}).templates;
  assert.equal(new Set(list.map(s=>s.id)).size,22);
  assert.equal(cases.length,20);
  assert.equal(templateLibrary({id:'glass-v1'}).variant,'11-mint.html');
  assert.equal(templatePreview('constructor'),undefined);
  for(const args of [{id:'../project'},{source:true},{id:'neon-v1',variant:'11-mint.html'},{id:'glass-v1',variant:'../11-mint.html'}])
    assert.throws(()=>templateLibrary(args));
  const all=[];
  for(const t of list){
    const sample=templateLibrary({id:t.id,source:true});
    assert.notEqual(sample.template.guide,t.guide);
    assert.equal(sample.template.defaultVariant,sample.variant);
    all.push(...sample.variants);
    for(const name of sample.variants){
      const txt=readFileSync(new URL('./visual-templates/'+name,import.meta.url),'utf8');
      assert.doesNotMatch(txt,/<iframe|<img|\bfetch\(|data:image|\bhttps?:\/\//i);
      assert.match(txt,/window.avatarAnimation/);
    }
  }
  assert.deepEqual(all.sort(),readdirSync(new URL('./visual-templates/',import.meta.url)).sort());
});
test('new callouts: bilingual text is data, never HTML; no drawing outside measured slots', {skip:!process.env.AVATAR_QA_BROWSER,timeout:75000},async()=>{
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,args:['--disable-gpu','--disable-background-networking']});
  try{
    const page=await browser.newPage();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const model=calloutModel({graphic,text:'Plan A, 方案乙'},slots,5);
    const seen=new Set();
    for(const t of cases){
      const bad=calloutModel({graphic:{...graphic,title:'</script><script>bad()</script>'}},slots,5);
      assert.equal(templateLayerPage(bad,t.id).html.match(/<script>/g).length,1);
      const data=templateLayerPage(model,t.id);
      await page.setContent(data.html);
      assert.deepEqual(errors,[],t.id);
      const result=await page.evaluate(()=>{
        const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
        const snap=s=>{window.avatarAnimation.seek(s);return canvas.toDataURL()};
        const a=snap(4.8),b=snap(.02),c=snap(4.8);
        const pixels=(x,y,w,h)=>ctx.getImageData(x,y,w,h).data.some((v,i)=>i%4===3&&v);
        let hash=0;
        for(const ch of a)hash=(hash*31+ch.charCodeAt(0))|0;
        return {clear:!pixels(352,0,576,canvas.height)&&!pixels(0,0,1280,62),left:pixels(30,62,322,200),
          right:pixels(928,62,322,200),seek:a===c,moving:a!==b,hash};
      });
      const {hash,...flags}=result;
      assert.deepEqual(flags,{clear:true,left:true,right:true,seek:true,moving:true},t.id);
      seen.add(hash);
    }
    assert.equal(seen.size,cases.length);
  }finally{await closeManaged(browser)}
});
