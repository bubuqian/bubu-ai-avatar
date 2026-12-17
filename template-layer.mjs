import {visualTemplate} from './dist/presentation-options.js';

// A transparent companion to the full-size boards. Only measured empty slots
// may receive ink: do not infer a safe lower third from the style name.
function paint({slots,notes,kind},key,[paper,ink,accent]){
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
  const is=(...ids)=>ids.includes(key);
  const serif=is('press','ink','quiet');
  const tv=is('world','ticker');
  const words=new Intl.Segmenter(undefined,{granularity:'word'});
  const glyphs=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  const ease=v=>1-(1-Math.max(0,Math.min(1,v)))**4;
  function fill(x,y,w,h,color,r=0){
    c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill();
  }
  function line(points,color,d=2,close=false){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(close){c.closePath();c.fillStyle=color;c.fill()}
    else{c.strokeStyle=color;c.lineWidth=d;c.stroke()}
  }
  function font(size,weight){
    const family=serif?'"Georgia","STSong","SimSun",serif':is('arcade','neon')?'"Consolas","Microsoft YaHei",monospace':'"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif';
    c.font=(is('speed','rush')?'italic ':'')+weight+' '+size+'px '+family;
  }
  function lines(text,maxWidth){
    let run='';const rows=[];
    for(const {segment} of words.segment(text)){
      const parts=c.measureText(segment).width<=maxWidth?[segment]:Array.from(glyphs.segment(segment),v=>v.segment);
      for(const part of parts){
        if(run&&c.measureText(run+part).width>maxWidth){rows.push(run.trimEnd());run=''}
        run+=run?part:part.trimStart();
      }
    }
    if(run)rows.push(run);
    return rows;
  }
  function write(text,x,y,w,h,color,large=false){
    if(!text||w<1||h<1)return;
    let rows,size=Math.max(10,Math.round(Math.min(large?49:33,h*.75,w*.25)));
    for(;size>=10;size--){
      font(size,large?850:680);rows=lines(text,w);
      if(size*1.2*rows.length<=h)break;
    }
    if(!rows?.length)return;
    // Long localized tokens wrap instead of being ellipsized or leaking out
    // of the safe rectangle. Keep the content intact even in a narrow slot.
    const step=Math.min((size+1)*1.2,h/rows.length);
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.translate(x+w/2,y+h/2);
    c.scale(1,Math.min(1,step/11));c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
    rows.forEach((row,i)=>c.fillText(row,0,(i-(rows.length-1)/2)*Math.max(11,step),w));
    c.restore();
  }
  function frame(w,h,t,hero){
    const large=h>=95;
    const p=large?16:9;
    let x=p,y=p,b=p,color=ink,end=p;
    if(key==='glass'){
      const g=c.createLinearGradient(0,0,w,h);
      for(const [n,tint] of [[0,'#f7fffbfa'],[.31,'#b2f4e8f8'],[.62,'#8edcdbe9'],[1,'#ecfff7fa']])g.addColorStop(n,tint);
      const r=Math.min(h*.35,34);
      fill(0,0,w,h,g,r);c.strokeStyle='#ecffff';c.lineWidth=5;c.stroke();
      c.beginPath();c.roundRect(5,5,w-10,h-10,Math.max(1,r-4));c.strokeStyle='#38888155';c.lineWidth=1.5;c.stroke();
      const glint=w*(.1+.55*ease(t));
      line([[glint-35,3],[glint+30,3]],'#ffffff',4);
      line([[w*.4,h-4],[w*.65,h-4]],'#69daca',2);
    }else if(key==='neon'){
      line([[0,0],[w-18,0],[w,18],[w,h],[22,h],[0,h-18]],paper,0,true);
      line([[0,h-19],[22,h-1],[w,h-1]],ink,3);fill(0,0,w*.47,6,accent);
      for(let j=0;j<5;j++)fill(w-37-j*8,4,4,8,j===0?'#ff2879':ink);
      fill(0,h*.37,4,h*.26,'#ff2879');if(hero)color=accent;
    }else if(key==='wild'){
      fill(0,0,w,h,paper);const d=large?6:4;
      c.strokeStyle=accent;c.lineWidth=d;c.strokeRect(d,d,w-2*d,h-2*d);
      if(hero)color=accent;
    }else if(key==='evergreen'){
      fill(0,0,w,h,paper,large?25:9);
      c.beginPath();c.roundRect(5,5,w-10,h-10,large?20:6);c.strokeStyle='#ffffff89';c.lineWidth=1.2;c.stroke();
      if(large){
        c.save();c.translate(w/2,23);
        for(let i=0;i<8;i++){c.rotate(Math.PI/4);c.beginPath();c.ellipse(0,-8,2.5,6,0,0,Math.PI*2);c.fillStyle=ink;c.fill()}
        c.restore();y=40;
      }
    }else if(tv){
      const news=key==='world';
      const top=large&&hero?Math.min(42,h*.28):0;
      fill(0,0,w,h,news?'#fefefe':'#101317');color=news?'#111922':'#f6fbff';
      if(top){
        fill(0,0,w,top,news?'#b30e23':'#492581');
        if(news)[...'BBA'].forEach((letter,i)=>{
          fill(9+i*top,4,top-7,top-8,'#fff');
          font(Math.floor(top*.67),900);c.fillStyle=paper;c.textAlign='center';c.textBaseline='middle';
          c.fillText(letter,9+i*top+(top-7)/2,top*.52,top-10);
        });
        else write('BubuAvatar',6,0,Math.min(w-12,186),top,ink);
        y=top+5;
      }
      fill(0,h-6,w,6,news?paper:accent);b=Math.max(10,b);
    }else if(key==='quiet'||key==='press'||key==='ink'){
      fill(0,0,w,h,paper);
      const stripe=key==='quiet'?8:3;fill(0,0,stripe,h,accent);
      if(key==='ink'){
        for(let i=0;i<4;i++)line([[8,h-5-i],[w*.8,h-8+i],[w-11,h-6]],'#243a3677',1);
        fill(w-19,6,12,12,accent);end=21;
      }else{
        fill(14,7,w-23,1,ink);fill(14,h-8,w-23,1,ink);x=17;
        fill(w-55,4,46,7,accent);
      }
    }
    else if(key==='orbit'){
      fill(0,0,w,h,paper,h*.47);c.strokeStyle='#bdb2ff';c.lineWidth=3;c.stroke();
      const a=t*.65;fill(w*.5+Math.cos(a)*(w/2-12)-4,h*.5+Math.sin(a)*(h/2-8)-4,8,8,accent,4);
      x=end=Math.min(h*.25,31);
    }else if(key==='toy'||key==='build'){
      const toy=key==='toy',r=toy?Math.min(32,h/3):5;
      fill(1,1,w-2,h-1,ink,r);fill(3,2,w-9,h-9,paper,r);
      fill(12,6,w*.26,4,'#ffffffcb',2);
      if(!toy)for(let i=0;i<3;i++)fill(w-24-i*18,4,12,8,i===1?'#0064be':accent,2);
      b=p+4;
    }else if(key==='arcade'){
      fill(4,0,w-8,h,ink);fill(0,4,w,h-8,ink);fill(7,4,w-14,h-8,paper);fill(4,8,w-8,h-16,paper);
      for(let i=0;i<4;i++)fill(11+i*9,h-11,5,5,i<(t*4)%5?accent:ink);
    }else if(key==='insight'){
      fill(0,0,w,h,paper,3);fill(5,h*.56,(w-10)*ease(t/.48),h*.3,'#ffdd50');
      line([[w*.09,h-7],[w*.6,h-11],[w*.92,h-5]],accent,4);
    }else if(key==='lab'){
      fill(0,0,w,h,paper,12);c.strokeStyle=ink;c.lineWidth=3;c.stroke();
      for(let i=0;i<3;i++)fill(9+i*11,6,7,7,i===0?'#ff5424':accent,3.5);
      c.save();c.translate(w-19,h-17);c.scale(.6,.6);
      line([[0,0],[22,13],[12,15],[9,25]],accent,0,true);c.restore();y=Math.max(p,14);
    }else if(key==='pulse'){
      fill(0,0,w,h,paper,h*.17);
      for(let i=0;i<24;i++){
        const a=4+7*(.5+.5*Math.sin(i*.8+t*4));
        fill(w*.14+i*w*.03,h-a-2,w*.018,a,i%3?'#c093ff':accent,2);
      }
      b=15;
    }else if(key==='stage'){
      const g=c.createRadialGradient(w/2,0,0,w/2,0,w*.55);
      g.addColorStop(0,'#77120c');g.addColorStop(1,paper);
      fill(0,0,w,h,g);fill(w*.24,h-9,w*.52,6,accent);
      c.shadowColor='#960e00';c.shadowOffsetY=3;c.shadowOffsetX=2;
    }else{
      // Signal, Rush and Speed each keep their own angle, weight and stripe.
      const slant=is('rush','speed')?16:4;
      line([[slant,0],[w,0],[w-slant,h],[0,h]],paper,0,true);
      line([[slant,0],[w*.43,0],[w*.43-6,7],[slant-3,7]],accent,0,true);
      for(let i=0;i<3;i++)line([[w-19-i*8,h-12],[w-24-i*8,h-3]],accent,4);
      x=end=Math.max(p,slant+4);
      if(key==='signal'&&hero)color=accent;
    }
    return {x,y,w:w-x-end,h:h-y-b,color};
  }
  function panel(slot,note,t,hero){
    if(!note||t<note.at)return;
    const {x,y,w,h}=slot;
    const elapsed=t-note.at,u=ease(elapsed/(is('ink','quiet')?.58:.34));
    c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
    if(is('speed','rush','neon','signal','arcade')||tv){
      const f=key==='arcade'?Math.ceil(u*8)/8:u;
      c.translate((slot.side==='right'?1:-1)*(1-f)*w,0);
    }else if(is('toy','build','pulse')){
      const z=.83+.17*u+.06*Math.sin(Math.PI*u);
      c.translate(w*(1-z)/2,h*(1-z)/2);c.scale(z,z);
    }else c.translate(0,(1-u)*16);
    c.globalAlpha=.35+.65*u;
    const r=frame(w,h,elapsed,hero);
    if(kind==='bars'&&!hero){
      fill(r.x,r.y+r.h-5,r.w,5,r.color+'35',2);
      if(note.ratio>0)fill(r.x,r.y+r.h-5,r.w*note.ratio*ease(elapsed/.6),5,r.color,2);
      r.h-=9;
    }
    if(tv&&hero&&h>=146&&notes.length>1){
      // A compact ticker for measured empty space, never across a face or captions.
      const ribbon=h-39,news=key==='world';
      fill(0,ribbon,w,33,news?'#161820':'#222635');
      c.save();c.beginPath();c.rect(0,ribbon,w,33);c.clip();
      c.textBaseline='middle';c.textAlign='left';font(18,700);
      const text=notes.slice(1).map(n=>n.label).join('   •   ')+'   •   ';
      const stride=Math.max(1,c.measureText(text).width);
      c.fillStyle=news?'#ffffff':accent;
      for(let x=8-(elapsed*52)%stride;x<w;x+=stride)c.fillText(text,x,ribbon+17);
      c.restore();r.h-=33;
    }
    if(tv&&!hero&&h>76&&note.key&&note.value){
      write(note.key,r.x,r.y,r.w,r.h*.43,r.color);
      write(note.value,r.x,r.y+r.h*.43,r.w,r.h*.57,key==='ticker'?accent:paper,true);
    }else write(note.label,r.x,r.y,r.w,r.h,r.color,hero);
    c.restore();
  }
  window.avatarAnimation={seek(t){
    c.clearRect(0,0,canvas.width,canvas.height);
    const [first,second]=slots,details=notes.slice(1),active=notes.filter(n=>n.at<=t).at(-1);
    panel(first,second?notes[0]:active,t,second||active===notes[0]);
    if(!second||!details.length)return;
    const stride=Math.floor((second.h+6)/details.length);
    if(stride>=66&&details.every(n=>Array.from(n.label).length<=Math.floor(second.w/10))){
      details.forEach((n,i)=>panel({...second,y:second.y+i*stride,h:stride-6},n,t,false));
    }else if(active!==notes[0])panel(second,active,t,false);
  }};
  window.avatarAnimation.seek(0);
}

export function templateLayerPage(model,style){
  const {key,colors}=visualTemplate(style);
  const height=Math.max(90,Math.ceil(Math.max(...model.slots.map(s=>s.y+s.h))/2)*2);
  const args=JSON.stringify([model,key,colors]).replaceAll('<','\\u003c');
  const html='<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>'+
    '<canvas width="1280" height="'+height+'"></canvas><script>('+paint.toString()+')(...'+args+')</script>';
  return {html,height};
}
