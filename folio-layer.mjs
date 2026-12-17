import {drawProp} from './folio-art.mjs';
import {calloutPage} from './editorial-layer.mjs';

// The two elements have different roles: an editorial title with a highlighted
// phrase, and an illustrative object. Never add headings or inferred facts.
export function folioLayerPage(model){
  if(model.kind!=='card')return calloutPage(model);
  const height=Math.ceil(Math.max(...model.slots.map(s=>s.y+s.h))/2)*2;
  const data=JSON.stringify(model).replaceAll('<','\\u003c');
  return {height,html:'<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>'+
    '<canvas width="1280" height="'+height+'"></canvas><script>('+paint.toString()+')('+data+','+drawProp.toString()+')</script>'};
}

function paint({slots,notes,seconds,family},prop){
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
  const paper='#fffaf0',ink='#14182a',blue='#2845f6',red='#ff502d';
  const start=notes[0].label;
  const example=/示例|样片|案例|\b(example|demo|sample)\b/i.test(start);
  const subject=example?'example':family;
  const accent=({voice:'#fe733c',compute:'#bbadff',edit:'#ffdd42',link:'#91f1c8',question:'#ffde5f'})[subject]||'#ffdb47';
  const clamp=x=>Math.max(0,Math.min(1,x)),ease=t=>1-(1-clamp(t))**3;
  const pop=t=>1+2.3*(clamp(t)-1)**3+1.3*(clamp(t)-1)**2;
  const words=new Intl.Segmenter(undefined,{granularity:'word'});
  const chars=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  const layout=new Map();
  function fit(s,maxWidth,maxH,limit){
    const key=JSON.stringify([s,maxWidth,maxH,limit]);
    if(layout.has(key))return layout.get(key);
    for(let size=limit;size>0;size--){
      const font='900 '+size+'px "Arial","Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif';
      c.font=font;
      const lines=[];let line='';
      for(const {segment} of words.segment(s)){
        const list=c.measureText(segment).width>maxWidth?[...chars.segment(segment)].map(g=>g.segment):[segment];
        for(const part of list){
          if(line&&c.measureText(line+part).width>maxWidth){lines.push(line.trim());line=''}
          line+=line?part:part.trimStart();
        }
      }
      if(line)lines.push(line.trim());
      const step=size*1.18;
      if(step*lines.length<=maxH||size===1){
        const block={font,lines,step,size,width:Math.max(0,...lines.map(l=>c.measureText(l).width))};
        layout.set(key,block);return block;
      }
    }
  }
  function type(block,x,y,color,outlined=false){
    const {lines,font,step,size}=block;
    c.font=font;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    for(const [i,s] of lines.entries()){
      const cy=y+(i-(lines.length-1)*.5)*step;
      if(outlined){
        c.strokeStyle=ink;c.lineWidth=Math.min(13,.24*size);c.strokeText(s,x,cy+3);
        c.strokeStyle=paper;c.lineWidth=Math.min(12,.22*size);c.strokeText(s,x,cy);
      }
      c.lineWidth=size*.019;c.strokeStyle=c.fillStyle=color;c.strokeText(s,x,cy);c.fillText(s,x,cy);
    }
  }
  function tape(note,cy,angle,color,t){
    const age=t-note.at;
    if(age<0)return;
    const p=pop(age/.35),block=fit(note.label,254,60,36);
    const w=Math.min(292,block.width+34),h=block.step*block.lines.length+15;
    c.save();c.translate(160,cy+10*(1-p));c.scale(p,p);c.rotate(angle);
    c.beginPath();c.moveTo(-w/2,-h/2);c.lineTo(w/2,-h/2);
    for(let i=1;i<=7;i++)c.lineTo(w/2-(i%2)*4,-h/2+i*h/7);
    c.lineTo(-w/2,h/2);
    for(let i=1;i<=7;i++)c.lineTo(-w/2+(i%2)*4,h/2-i*h/7);
    c.closePath();c.shadowColor='#11162d55';c.shadowOffsetY=4;c.shadowBlur=4;c.fillStyle=color;c.fill();
    c.shadowColor='transparent';
    type(block,0,0,color===blue||color===ink?paper:ink);
    c.restore();
  }
  function headline(title,y,maxHeight,t){
    const block=fit(title,278,maxHeight,57);
    c.save();c.translate(160,y);c.rotate(-.034);
    type(block,0,0,ink,true);
    const len=block.width*.54,base=block.step*block.lines.length/2+4;
    c.save();c.beginPath();c.rect(-len-4,base-8,(len*2+8)*ease((t-.09)/.47),20);c.clip();
    c.beginPath();c.moveTo(-len,base);c.quadraticCurveTo(-12,base-8,len,base-1);
    c.quadraticCurveTo(25,base-2,-len+10,base+8);c.fillStyle=red;c.fill();c.restore();c.restore();
  }
  function zone(slot,t,draw){
    if(!slot)return;
    c.save();c.beginPath();c.rect(slot.x,slot.y,slot.w,slot.h);c.clip();
    const scale=Math.min(slot.w/320,slot.h/200),p=pop((t+.065)/.42);
    c.translate(slot.x+slot.w/2,slot.y+slot.h/2+12*(1-p));
    c.scale(scale*(.82+.18*p),scale*(.82+.18*p));c.translate(-160,-100);
    c.globalAlpha=ease((seconds-t)/.18)*ease((t+.05)/.23);
    draw();c.restore();
  }
  window.avatarAnimation={seek(t){
    c.clearRect(0,0,canvas.width,canvas.height);
    const [heading,...rest]=notes;
    const i=rest.findLastIndex(n=>n.at<=t),active=rest[i];
    const [typeSlot,artSlot]=slots;
    zone(typeSlot,t,()=>{
      const short=rest.length&&start.length<=18&&rest.every(n=>n.label.length<=14);
      if(!active&&!short){headline(start,92,142,t);return}
      if(!short){tape(active,97,0,accent,t);return}
      headline(start,55,75,t);
      if(active)tape(active,144,i%2?.037:-.037,i%2?blue:accent,t);
    });
    zone(artSlot,t,()=>prop(c,subject,t,ease((t+.01)/.48)));
  }};
  window.avatarAnimation.seek(0);
}
