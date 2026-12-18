// First-party editorial templates. No uploaded script, remote assets or model calls.
import {graphicValue,graphicSlots} from './dist/presentation-options.js';

const families=[
 ['voice',/声音|声线|配音|音色|音频|麦克风|\b(audio|voice|music|mic)\b/i],
 ['edit',/剪辑|修改|时间轴|重做|后期|字幕|\b(edit|timeline|caption|revision)\w*/i],
 ['link',/智能|助手|接入|连接|协同|\b(agents?|connect|integration|assistant)\b/i],
 ['compute',/电脑|本地|显卡|云端|\b(local|offline|gpu|compute|device|cloud)\b/i],
 ['question',/[?？]|怎么|如何|选择|\b(why|how|which|who)\b/i],
 ['person',/作者|分身|人物|形象|主讲|\b(avatar|host|author|presenter)\b/i]
];
const compact=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
function beatOf(label,cues,speech,duration){
  const key=compact(label);
  if(!key)return null;
  for(const c of cues){
    const text=compact(c.text),idx=text.indexOf(key);
    if(idx>=0)return (c.start+(c.end-c.start)*idx/text.length)/1000;
  }
  const idx=speech.indexOf(key);
  return idx<0?null:duration*idx/speech.length;
}

export {chartBeats} from './dist/chart-art.js';

export function calloutModel(scene,layout,seconds){
  const slots=graphicSlots(layout).map(({x,y,w,h,side})=>({x,y,w,h,side}));
  if(!slots.length)return null;
  const g=scene.graphic,headline=g.title.trim();
  const max=g.kind==='bars'?Math.max(0,...g.items.map(item=>Number(item.value))):0;
  const details=(g.items||[]).map(v=>{
    const value=graphicValue(v,g.unit);
    return {label:[v.label,value].filter(Boolean).join('  '),key:v.label,value,ratio:max?Number(v.value)/max:0};
  }).filter(d=>d.label&&(d.label!==headline||g.kind!=='card'));
  if(!details.length&&g.summary&&g.summary!==headline)details.push({label:g.summary});
  const entries=[{label:headline},...details];
  const cues=scene.captionTrack?.cues||[],speech=compact(scene.text);
  let last=0;
  const notes=entries.map((entry,i)=>{
    const target=beatOf(entry.key||entry.label,cues,speech,seconds);
    const nominal=target===null?(i/entries.length)*seconds:target-.14;
    const latest=seconds*(1-(entries.length-i)*.68/entries.length);
    const at=i?Math.min(latest,Math.max(nominal,last+Math.min(.65,seconds/entries.length*.55))):0;
    last=at;return {...entry,at};
  });
  const subject=entries.map(d=>d.label).join(' ');
  const family=families.find(([,re])=>re.test(headline))?.[0]||
    families.find(([,re])=>re.test(subject))?.[0]||'abstract';
  return {slots,notes,seconds,family,kind:g.kind};
}

// Serialized only with data below. Draw in the safe boxes chosen from the actual footage.
function paint({slots,notes,seconds,family,kind}){
  const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
  const dark='#073137',cream='#f8fcf6';
  const accent=({person:'#b7ffe1',voice:'#ffcca2',link:'#bdb8ff',compute:'#96f8d5',question:'#ffda84',edit:'#98e6ff'})[family]||'#b0f3e2';
  const clamp=t=>Math.min(1,Math.max(t,0));
  const ease=t=>1-(1-clamp(t))**3;
  const box=(x,y,w,h,r,color)=>{c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()};
  const dot=(x,y,r,col)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill()};
  function stroke(points,col,width=2){
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    c.strokeStyle=col;c.lineWidth=width;c.lineCap=c.lineJoin='round';c.stroke();
  }
  function font(size,weight=700){
    c.font=weight+' '+size+'px "Segoe UI","Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif';
  }
  function symbol(x,y,r,t){
    c.save();c.translate(x,y);c.scale(r/32,r/32);
    const u=Math.sin(t*3);
    if(family==='voice'){
      for(let i=-4;i<=4;i++){
        const v=(26-4*Math.abs(i))*(.65+.3*Math.cos(i*1.8+t*8));box(i*7-2.25,-v,4.5,2*v,2.2,accent);
      }
    }else if(family==='link'){
      for(let i=0;i<5;i++){
        const a=i*Math.PI*.4+t*.24-.6,X=24*Math.cos(a),Y=24*Math.sin(a);
        stroke([[0,0],[X,Y]],accent,2);dot(X,Y,i===1?6:4,accent);
      }
      dot(0,0,10,accent);dot(0,0,5,dark);
    }else if(family==='edit'){
      [[-24,28],[9,16],[-24,12],[-7,32]].forEach(([a,w],i)=>box(a,i<2?-16:3,w,13,3,i===0||i===3?accent:'#729693'));
      const x=17*u;stroke([[x,-22],[x,22]],cream,2);dot(x,-22,3.8,cream);
    }else if(family==='compute'){
      box(-26,-21,52,36,5,accent);box(-23,-18,46,29,3,dark);
      stroke([[-11,23],[11,23]],accent,4);box(-3,12,6,10,2,accent);
      for(let i=0;i<5;i++){const h=5+(i*3+Math.sin(i+t*4)*3);box(-16+i*7,6-h,4,h,2,accent)}
    }else if(family==='question'){
      c.rotate(u*.08);dot(0,0,26,accent);font(41,800);c.textAlign='center';c.fillStyle=dark;c.fillText('?',0,14);
    }else if(family==='person'){
      dot(0,0,26,accent);dot(0,-6+u,9,dark);
      box(-15,6,30,14,[13,13,4,4],dark);dot(21,-18,9,dark);dot(21,-18,6,'#fcbd82');
    }else{
      for(let i=0;i<7;i++){
        c.rotate(.9);box(-3,8,6,13+4*Math.cos(i+t*3),3,accent);
      }
    }
    c.restore();
  }
  const words=new Intl.Segmenter('zh',{granularity:'word'});
  const chars=new Intl.Segmenter('zh',{granularity:'grapheme'});
  function wrap(text,width){
    const rows=[];let run='';
    for(const {segment} of words.segment(text)){
      const pieces=c.measureText(segment).width>width?[...chars.segment(segment)].map(x=>x.segment):[segment];
      for(const part of pieces){
        if(run&&c.measureText(run+part).width>width){rows.push(run.trimEnd());run=''}
        run=run?run+part:part.trimStart();
      }
    }
    if(run)rows.push(run.trimEnd());
    return rows;
  }
  function typeset(text,w,h,big){
    for(let size=big?43:30;size>=12;size--){
      font(size,big?750:650);
      const lines=wrap(text,w);
      if(size===12||lines.length*1.22*size<=h)return {size,lines};
    }
  }
  function write(text,x,y,w,h,big,color){
    const {lines,size}=typeset(text,w,h,big);
    const leading=1.22*size;
    c.save();c.translate(x,y+h/2);c.scale(1,Math.min(1,h/(leading*lines.length)));
    c.fillStyle=color;c.textAlign='left';c.textBaseline='middle';
    lines.forEach((v,i)=>c.fillText(v,0,(i-(lines.length-1)*.5)*leading,w));
    c.restore();
  }
  function card(s,at,t,draw){
    const p=ease((t-at+.045)/.37);
    if(!p)return;
    c.save();
    c.beginPath();c.rect(s.x,s.y,s.w,s.h);c.clip();
    c.globalAlpha=p*ease((seconds-t)/.20);
    c.translate(s.x+6+(1-p)*(s.side==='left'?-24:24),s.y+6);
    const w=s.w-12,h=s.h-14;
    c.shadowColor='#0004';c.shadowBlur=6;c.shadowOffsetY=3;
    draw(w,h);
    c.restore();
  }
  function hero(slot,n,t){
    card(slot,n.at,t,(w,h)=>{
      const r=Math.min(22,h/4);
      const grad=c.createLinearGradient(0,0,w,h);
      const shade=({person:'#135157',compute:'#1c4a52',voice:'#6d3945',link:'#423981',edit:'#264f77',question:'#593945'})[family]||'#124854';
      grad.addColorStop(0,'#061c27fa');grad.addColorStop(1,shade+'f5');
      box(0,0,w,h,r,grad);c.shadowColor='transparent';c.clip();
      const full=h>=123&&w>=205&&[...n.label].length<=22;
      if(full){
        const edge=Math.round(h*.48),u=ease((t-n.at)/.72);
        const a=c.createLinearGradient(0,0,w,0);
        a.addColorStop(0,accent);a.addColorStop(1,'#a397ff');
        if(family==='voice'){
          for(let i=0;i<36;i++){
            const x=22+i*(w-48)/35;
            const v=3+edge*.21*(1-Math.cos(.45*i+t*4))*(.6+.4*Math.sin(t*8+i*1.4))*u;
            box(x,edge*.58-v,4,v*2,2,a);
          }
        }else if(family==='edit'){
          const track=(w-46)/9;
          for(let i=0;i<19;i++)box(22+track*i/2,16,1,i%3===0?9:4,cream+'ac');
          for(const [row,col,length,ink] of [[0,0,4,accent],[0,4,2,'#b0a9fc'],[0,6,3,'#d0dfdb77'],[1,0,2,'#d0dfdb77'],[1,2,5,'#ffca9c'],[1,7,2,accent]]){
            box(22+track*col,edge*(.37+row*.25),track*length-4,edge*.2,4,ink);
          }
          const x=24+(w-55)*(.5-.49*Math.cos(t*1.24));
          stroke([[x,17],[x,edge*.91]],cream,2);dot(x,17,4,cream);
        }else{
          c.save();c.translate(w-34,-6);
          for(let i=0;i<23;i++){
            const angle=t*.32+i*.072;
            c.beginPath();c.ellipse(0,0,32+i*3.6,57+i*3.8,angle,0,Math.PI*2);
            c.strokeStyle=accent+'66';c.lineWidth=.9;c.stroke();
          }
          c.restore();
          symbol(53,edge*.58,Math.min(39,edge*.47),t);
        }
        write(n.label,22,edge-3,w-42,h-edge-18,true,cream);
        box(23,h-16,Math.max(1,(w-46)*u),3,2,a);
      }else{
        box(9,10,4,h-20,2,accent);
        write(n.label,21,6,w-33,h-12,true,cream);
      }
    });
  }
  function points(slot,items,t){
    if(!items.length)return;
    const numeric=kind==='number';
    const n=items.length,h=slot.h/n,top=n===1&&!numeric?Math.max(0,(h-124)/2):0;
    items.forEach((entry,i)=>{
      const s={...slot,y:slot.y+top+i*h,h:h-2*top};
      card(s,entry.at,t,(w,h)=>{
        const focus=!items[i+1]||items[i+1].at>t;
        const pad=w>220?18:10;
        const index=notes.indexOf(entry);
        const ink=kind==='compare'?['#aeffdf','#ffc49e'][(index-1)%2]:accent;
        const tag=family==='question'&&kind==='card';
        box(0,0,w,h,tag?[24,24,24,3]:Math.min(18,h*.25),focus||kind==='compare'?ink:'#f4fbf9f2');c.shadowColor='transparent';
        if(numeric&&entry.value&&h>90){
          write(entry.key,pad,6,w-2*pad,h*.37,false,dark);
          write(entry.value,pad,h*.4,w-2*pad,h*.54,true,dark);
          return;
        }
        if(kind==='bars'){
          write(entry.label,pad,2,w-2*pad,h-15,false,dark);
          box(pad,h-13,w-2*pad,6,3,'#12354128');
          if(entry.ratio>0)box(pad,h-13,(w-2*pad)*entry.ratio*ease((t-entry.at)/.55),6,3,dark);
          return;
        }
        if(h>46&&w>215){
          const x=pad+14;
          dot(x,h/2,16,dark);
          if(kind==='flow'||kind==='diagram'||kind==='compare'){
            font(20);c.fillStyle=cream;c.textBaseline='middle';c.textAlign='center';c.fillText(String(index),x,h/2);
          }else if(tag||family==='edit'){
            stroke([[x-7,h/2],[x+7,h/2]],cream,2.3);
            stroke([[x+1,h/2-6],[x+7,h/2],[x+1,h/2+6]],cream,2.3);
          }else if(family==='person'||family==='voice'){
            dot(x,h/2,8,ink);dot(x,h/2,4,dark);
          }else stroke([[x-6,h/2],[x-1,h/2+5],[x+7,h/2-5]],cream,2.6);
          write(entry.label,pad+42,6,w-2*pad-39,h-12,false,dark);
        }else write(entry.label,pad,4,w-2*pad,h-8,false,dark);
      });
    });
  }
  window.avatarAnimation={seek(t){
    c.clearRect(0,0,canvas.width,canvas.height);
    const second=slots[1],details=notes.slice(1);
    if(!details.length){hero(slots[0],notes[0],t);return}
    if(second&&second.h/details.length>=76&&details.every(n=>n.label.length<=19)){
      hero(slots[0],notes[0],t);
      points(second,details,t);
    }else if(second){
      hero(slots[0],notes[0],t);
      const active=details.filter(n=>n.at<=t).at(-1);
      if(active)points(second,[active],t);
    }else hero(slots[0],notes.filter(n=>n.at<=t).at(-1),t);
  }};
  window.avatarAnimation.seek(0);
}

export function calloutPage(model){
  const height=Math.ceil(Math.max(...model.slots.map(s=>s.y+s.h))/2)*2;
  const arg=JSON.stringify(model).replaceAll('<','\\u003c');
  return {height,html:'<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>'+
    '<canvas width="1280" height="'+height+'"></canvas><script>('+paint.toString()+')('+arg+')</script>'};
}
