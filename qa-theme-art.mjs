import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {VISUAL_TEMPLATES} from './dist/presentation-options.js';
import {verticalSlots} from './presentation-layout.mjs';
import {themedSplit} from './theme-packaging.mjs';
import {drawChrome} from './theme-art.mjs';

test('serialized chrome: exact reservations, stable seeks and distinct themes',{
  skip:!process.env.AVATAR_QA_BROWSER,timeout:75000,
},async()=>{
  const driver=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(driver,{executablePath:process.env.AVATAR_QA_BROWSER,
    headless:true,args:['--disable-gpu','--disable-background-networking']});
  try{
    const page=await browser.newPage();
    await page.addScriptTag({content:drawChrome.toString()});
    const distinct=await page.evaluate(({styles,portrait,splits})=>{
      const canvas=document.createElement('canvas');
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      const counts=[];
      function check(layout,plan,width,height){
        canvas.width=width;canvas.height=height;
        const blocked=layout==='host'?[plan.slot,plan.presenter].filter(Boolean):
          layout==='split'?[plan.slide,plan.presenter]:
          layout==='stack'?[{x:0,y:0,w:width,h:plan.captionTop}]:[];
        const empty=layout==='board'||layout==='layered'||(layout==='host'&&!plan.slot);
        const outputs=new Set();
        function paint(s,t){
          ctx.clearRect(0,0,width,height);
          drawChrome(ctx,t,s,layout,plan);
          if(!ctx.getTransform().isIdentity||ctx.globalAlpha!==1||ctx.getLineDash().length)
            throw Error(layout+' '+s.key+' leaked canvas state');
        }
        const pixels=()=>new Uint32Array(ctx.getImageData(0,0,width,height).data.buffer);
        for(const style of styles){
          paint(style,1.625);
          const frame=pixels();
          const fail=why=>{throw Error(layout+' '+style.key+' '+why)};
          if(empty){
            if(frame.some(Boolean))fail('expected transparent frame');
            continue;
          }
          for(const {x,y,w,h} of blocked){
            for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)
              if(frame[j*width+i])fail('media covered at '+i+','+j);
          }
          let hash=0,painted=0;
          for(let i=0;i<frame.length;i++)if(frame[i]){
            painted++;
            hash=Math.imul(hash^frame[i],16777619);
            const x=i%width+.5,y=Math.floor(i/width)+.5;
            if(layout==='pip'){
              const r=plan.d/2;
              const inset=r-Math.hypot(x-plan.x-r,y-plan.y-r);
              if(inset<0||inset>7)fail('rim escaped: '+inset);
            }
            if(layout==='host'){
              const b=plan.slot;
              if(x<b.x-10||x>b.x+b.w+10||y<b.y-10||y>b.y+b.h+10)fail('oversized frame');
            }
          }
          if(!painted)fail('missing art');
          outputs.add(hash);
          paint(style,.08);
          paint(style,1.625);
          const again=pixels();
          for(let i=0;i<frame.length;i++)if(frame[i]!==again[i])fail('seek changed pixels');
          if(layout==='stack'){
            // Production renders only the strip, in translated composition space.
            const strip=document.createElement('canvas');
            strip.width=width;strip.height=height-plan.captionTop;
            const sc=strip.getContext('2d',{willReadFrequently:true});
            sc.translate(0,-plan.captionTop);
            drawChrome(sc,1.625,style,layout,plan);
            const band=sc.getImageData(0,0,width,strip.height).data;
            const lane=new Uint8Array(frame.buffer,4*width*plan.captionTop);
            // Gradient dithering is anchored to device coordinates in Chromium.
            // A translated canvas may differ by one RGB level, never in alpha.
            for(let i=0;i<band.length;i++)
              if(Math.abs(band[i]-lane[i])>(i%4===3?0:1))fail('misplaced portrait strip');
          }
        }
        if(!empty)counts.push([layout,outputs.size]);
      }
      for(const d of [116,124,136,154])check('pip',{x:8,y:8,d},180,180);
      check('host',{slot:{x:30,y:62,w:440,h:248},presenter:{x:472,y:20,w:400,h:640}},1280,720);
      check('host',{slot:{x:1032,y:62,w:218,h:350}},1280,720);
      for(const split of splits)check('split',split,1280,720);
      check('stack',portrait,portrait.width,portrait.out);
      for(const layout of ['host','board','layered'])check(layout,{},1280,720);
      return counts;
    },{styles:VISUAL_TEMPLATES,portrait:verticalSlots(1920,1080),
      splits:[themedSplit(1920,1080,'right'),themedSplit(720,1280,'left')]});
    for(const [layout,count] of distinct)assert.equal(count,VISUAL_TEMPLATES.length,layout);
  }finally{await closeManaged(browser)}
});
