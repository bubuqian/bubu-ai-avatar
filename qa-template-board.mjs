import test from 'node:test';
import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import {VISUAL_TEMPLATES,isCollectionStyle} from './dist/presentation-options.js';
import {templateBoardPage} from './template-board.mjs';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {studioRuntime} from './studio-motion.mjs';
import {captureDriver} from './motion-check.mjs';

const templates=VISUAL_TEMPLATES.filter(t=>isCollectionStyle(t.id));
const chart={kind:'bars',title:'成本对比，一目了然',summary:'三类成本占每月开支的比例',unit:'%',
  items:[{label:'日常生活',value:'21'},{label:'交通出行',value:'9'},{label:'学习用品',value:'34'}]};
const english={kind:'flow',title:'From recording to publication',summary:'Check each item in order.',
  items:['Clean audio','Review charts','Cut shots','Approve','Publish'].map(label=>({label}))};

test('all collection boards contain only bundled art and escaped project data',()=>{
  assert.equal(templates.length,20);
  const input='</script><script>alert(1)</script>';
  for(const {id} of templates){
    const html=templateBoardPage({...chart,graphicStyle:id,title:input},7);
    assert.equal(html.match(/<\/script>/gu).length,1,id);
    assert.ok(!html.includes(input),id);
    assert.doesNotMatch(html,/一份选题|竖屏口播|智能助理|上证综指|sampleFeed|https?:|Math\.random\(/u,id);
    assert.match(html,/21%/u);
    new Script(html.match(/<script>([\s\S]+)<\/script>/u)[1],{filename:id});
  }
});

test('collection boards seek deterministically and keep labels above captions in both locales',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:90000},async()=>{
    const {cli,browser:executablePath}=await studioRuntime();
    const browser=await launchManaged(captureDriver(cli),{executablePath,
      args:['--disable-background-networking','--disable-gpu']});
    try{
      const page=await browser.newPage();
      for(const {id} of templates){
        for(const still of [false,true]){
          const html=templateBoardPage({...still?english:chart,graphicStyle:id},5,{still,corner:still});
          await page.setContent(html);
          const {same,changed,labels,outside}=await page.evaluate(()=>{
            const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
            const draw=t=>{window.avatarAnimation.seek(t);return canvas.toDataURL();};
            const labels=[],outside=[],base=ctx.fillText;
            ctx.fillText=function(str,x,y,...args){
              labels.push(str);
              const pos=this.getTransform().transformPoint(new DOMPoint(x,y));
              if(!(pos.y<=586&&pos.y>=0&&pos.x>=0&&pos.x<=1280))outside.push(str);
              base.call(this,str,x,y,...args);
            };
            const a=draw(3.1);
            ctx.fillText=base;
            const b=draw(0),d=draw(3.1);
            return {same:a===d,changed:a!==b,labels,outside};
          });
          assert.equal(same,true,id);assert.equal(changed,!still,id);assert.deepEqual(outside,[],id);
          for(const value of still?['Approve','Publish']:['21%','9%','34%']){
            assert.ok(labels.join('').includes(value),id+': '+value);
          }
        }
      }
    }finally{await closeManaged(browser);}
  });
