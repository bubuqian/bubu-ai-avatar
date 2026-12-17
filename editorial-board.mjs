import {graphicValue} from './dist/presentation-options.js';

// Only generated graphics and reflowed web text belong here, never a supplied
// slide. All display strings enter the canvas as data, including the unit.
export function boardPage(graphic,{seconds=1,still=false,corner=false}={}){
  const {kind,title='',summary='',items=[],unit,animation}=graphic;
  const data={kind,title,summary,seconds,corner:corner||kind==='source',
    still:still||animation==='still',
    items:items.map(item=>({label:item.label,value:graphicValue(item,unit),
      magnitude:kind==='bars'?Number(item.value):0}))};
  const json=JSON.stringify(data).replaceAll('<','\\u003c');
  return '<!doctype html><html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}'+
    'canvas{display:block;width:100vw;height:100vh}</style><body><canvas width="1280" height="720"></canvas>'+
    '<script>('+paintEditorial.toString()+')('+json+');</script></body></html>';
}

// Runs inside the existing offline renderer. Layout and text measurement are
// performed once; the frame at a given time is independent of all earlier seeks.
function paintEditorial({kind,title,summary,items,seconds,still,corner}){
  const ctx=document.querySelector('canvas').getContext('2d',{alpha:false});
  const white='#f3faf9',muted='#bfd8d8';
  const accents=['#79f4d3','#ffbc91','#c2b6ff','#daea84'];
  const prose=kind==='source'||!items.length;
  const illustration=prose||kind==='card'||kind==='number';
  const left=76,right=corner?1026:1198,bottom=586;
  const font=(size,bold=false)=>(bold?'700 ':'400 ')+size+'px "Segoe UI","Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif';
  const width=s=>ctx.measureText(s).width;
  const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3;
  const wordBreak=new Intl.Segmenter(undefined,{granularity:'word'});
  const graphemes=new Intl.Segmenter(undefined,{granularity:'grapheme'});

  function wrap(text,max,balance=false){
    const lines=[];
    let line='';
    function push(token){
      if(line&&width(line+token)>max&&!/^[。，、：；！？.,;!?）】]/u.test(token)){
        lines.push(line.trimEnd());line='';
      }
      line+=line?token:token.trimStart();
    }
    for(const {segment} of wordBreak.segment(text)){
      if(width(segment)>max){
        for(const part of graphemes.segment(segment))push(part.segment);
      }else push(segment);
    }
    if(line)lines.push(line.trimEnd());
    if(balance&&lines.length===2){
      const clauses=text.split(/(?<=[，,：:、；;])/u);
      if(clauses.length===2&&clauses.every(s=>width(s.trim())<=max))return clauses.map(s=>s.trim());
      const narrower=wrap(text,max*.78);
      if(narrower.length===2&&width(lines[1])<max*.42)return narrower;
    }
    return lines;
  }
  function fit(text,w,h,max,bold=false){
    for(let size=max;size>=8;size--){
      ctx.font=font(size,bold);
      const lines=wrap(text,w,true),step=size*1.28;
      if(lines.length*step<=h)return {lines,size,bold,step,height:lines.length*step,w};
    }
    throw Error('Text exceeds the board layout limits');
  }
  function print(block,x,y,color=white,align='left'){
    ctx.font=font(block.size,block.bold);ctx.fillStyle=color;
    ctx.textBaseline='middle';ctx.textAlign=align;
    block.lines.forEach((line,i)=>ctx.fillText(line,x,y+block.step*(i+.49),block.w));
  }
  function stroke(x,y,x2,y2,color,w){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);
    ctx.lineWidth=w;ctx.strokeStyle=color;ctx.stroke();
  }

  // The fine threads occupy only the free, upper-right margin. Keep the
  // bottom-right disk uniformly quiet for automatic corner selection.
  function paper(t){
    const bg=ctx.createLinearGradient(0,0,1050,720);
    bg.addColorStop(0,'#07393c');bg.addColorStop(.62,'#06242f');bg.addColorStop(1,'#0d1b30');
    ctx.fillStyle=bg;ctx.fillRect(0,0,1280,720);
    const glow=ctx.createRadialGradient(1140,200,12,1140,200,395);
    glow.addColorStop(0,'#23757583');glow.addColorStop(1,'#11213b00');
    ctx.fillStyle=glow;ctx.fillRect(0,0,1280,720);
    ctx.save();
    if(illustration){
      ctx.translate(1115,216);ctx.scale(.9,.9);
    }else{
      ctx.translate(1120,100);ctx.scale(.39,.39);
    }
    ctx.rotate(-.4+.09*Math.sin(t*.91));
    const ink=ctx.createLinearGradient(-130,-120,120,140);
    ink.addColorStop(0,'#b9fff4');ink.addColorStop(.26,'#59edc9');
    ink.addColorStop(.5,'#5088ff');ink.addColorStop(.8,'#c9a7ff');ink.addColorStop(1,'#ffac91');
    ctx.strokeStyle=ink;ctx.lineWidth=1.45;
    for(let n=0;n<83;n++){
      const angle=n*Math.PI/83;
      const phase=angle*4+t*.58;
      ctx.globalAlpha=.38+.38*Math.cos(angle*3)**2;
      ctx.beginPath();
      ctx.ellipse(11*Math.cos(phase),10*Math.sin(phase),144+26*Math.sin(phase),51+25*Math.sin(angle*2+t*.5),angle,0,2*Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Full strings, not estimates based on character count. A short introductory
  // noun (or a label ending in a colon) can form a column without rewording it.
  function parts(text){
    const match=/^(.{1,14}?[：:]|[A-Z][A-Za-z0-9.+_-]{1,15}(?=\s)|[\p{Script=Han}]{2,6}?(?=可以|能够|适合|支持|负责))\s*(.+)$/u.exec(text);
    return match&&!/^(?:The|This|These|That|Those|It|They|Our|We|You|Your|In|With|Without|But|And|From|No|An|As|For|To|If|Then|When|How|What|Why|Which|First|Next|Finally)$/u.test(match[1])
      ?{lead:match[1],body:match[2]}:{lead:'',body:text};
  }
  const sentences=[...new Intl.Segmenter(undefined,{granularity:'sentence'}).segment(summary)]
    .map(s=>s.segment.trim()).filter(Boolean);
  const heading=fit(title,866,157,60,true);
  const intro=fit(prose?'':summary,866,104,28);
  const top=62+heading.height+(intro.lines.length?intro.height+12:0)+42;
  const space=bottom-top;
  const end=illustration?Math.min(right,944):right;
  const steps=[];
  function schedule(draw){steps.push(draw);}
  function paragraph(){
    const chunks=sentences.length>=2&&sentences.length<=4?sentences:[summary];
    if(chunks.length===1){
      const lead=fit(summary,end-left-30,space-12,49);
      schedule(()=>{
        const y=top+(space-lead.height)*.37;
        stroke(left,y+4,left,y+lead.height-4,accents[0],5);
        print(lead,left+30,y);
      });
      return;
    }
    const split=chunks.map(parts);
    ctx.font=font(40,true);
    const named=split.every(x=>x.lead)&&split.every(x=>width(x.lead)<276)&&new Set(split.map(x=>x.lead)).size>1;
    const column=named?Math.max(...split.map(x=>width(x.lead)))+40:0;
    const textWidth=end-left-column-72;
    // One common type size. Dense input falls back to a continuous paragraph
    // instead of shrinking a single long sentence into an unreadable row.
    for(let size=35;size>=24;size--){
      ctx.font=font(size);
      const blocks=chunks.map((s,i)=>{
        const lines=wrap(named?split[i].body:s,textWidth,true);
        return {lines,size,height:lines.length*size*1.35,step:size*1.35,w:textWidth};
      });
      const gap=(space-blocks.reduce((sum,b)=>sum+b.height,0))/chunks.length;
      if(gap<20)continue;
      let y=top;
      blocks.forEach((b,i)=>{
        const middle=y+(b.height+gap)/2;
        const num=fit(String(i+1).padStart(2,'0'),60,48,23,true);
        const name=named?fit(split[i].lead,column,60,40,true):null;
        const ruling=y;
        schedule(()=>{
          stroke(left,ruling,end,ruling,'#b6e7ec46',1);
          print(num,left,middle-num.height/2,accents[i]);
          if(named)print(name,left+66,middle-name.height/2,accents[i]);
          print(b,left+66+column,middle-b.height/2);
        });
        y+=b.height+gap;
      });
      return;
    }
    const text=fit(summary,end-left,space,35);
    schedule(()=>print(text,left,top));
  }
  function metric(){
    const value=fit(items[0].value,end-left,space*.66,152,true);
    const label=fit(items[0].label,end-left,space*.28,37);
    schedule(()=>{
      const y=top+(space-value.height-label.height)*.36;
      print(value,left,y,accents[0]);print(label,left,y+value.height+12);
    });
  }
  function rows(){
    const bars=kind==='bars',rowH=space/items.length,amount=end-left;
    const peak=Math.max(...items.map(x=>x.magnitude))||1;
    const valueWidth=bars?amount*.29:amount*.41;
    items.forEach((item,i)=>{
      const cy=top+(i+.5)*rowH,color=accents[i];
      const label=fit(item.label,bars?amount*.32:amount-(item.value?valueWidth:0)-90,rowH-10,items.length>2?35:46,true);
      const value=fit(item.value,valueWidth,rowH-10,items.length>2?36:48,true);
      const origin=left+amount*.35,span=amount*.33;
      schedule(p=>{
        if(bars){
          print(label,left,cy-label.height/2);
          const bar=(length,tint)=>{
            ctx.fillStyle=tint;ctx.beginPath();
            ctx.roundRect(origin,cy-10,length,20,10);ctx.fill();
          };
          bar(span,'#c6e5ee26');
          if(item.magnitude>0)bar(span*item.magnitude/peak*p,color);
        }else{
          stroke(left,cy-rowH/2,end,cy-rowH/2,'#b6e7ec46',1);
          ctx.fillStyle=color;ctx.beginPath();ctx.arc(left+14,cy,10,0,Math.PI*2);ctx.fill();
          print(label,left+52,cy-label.height/2);
        }
        print(value,end,cy-value.height/2,color,'right');
      });
    });
  }
  function links(){
    const span=(end-left)/items.length,y=top+Math.max(35,Math.min(space*.23,space*.42-56));
    // Keep short peer labels on one baseline when a modest size change fits.
    ctx.font=font(36,true);
    const widest=Math.max(...items.map(item=>width(item.label)));
    const labelSize=widest>span-29&&widest<(span-29)*1.31?Math.floor(36*(span-29)/widest):36;
    items.forEach((item,i)=>{
      const x=left+span*(i+.5),color=accents[i];
      const label=fit(item.label,span-29,space*.34,labelSize,true);
      const value=fit(item.value,span-22,space*.24,29);
      const index=fit(String(i+1).padStart(2,'0'),52,39,24,true);
      schedule(p=>{
        if(i){
          const from=x-span+42,to=from+(span-84)*p;
          stroke(from,y,to,y,color,2);
          if(kind==='flow'){
            stroke(to-9,y-7,to,y,color,2);stroke(to-9,y+7,to,y,color,2);
          }
        }
        ctx.beginPath();ctx.arc(x,y,32,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
        print(index,x,y-index.height/2,'#102433','center');
        print(label,x,y+48,white,'center');
        print(value,x,y+label.height+56,color,'center');
      });
    });
  }
  if(prose)paragraph();
  else if(kind==='number')metric();
  else if(kind==='flow'||kind==='diagram')links();
  else rows();
  function seek(t){
    paper(still?0:t);
    ctx.save();
    print(heading,left,62);
    print(intro,left,74+heading.height,muted);
    ctx.restore();
    steps.forEach((draw,i)=>{
      const reveal=Math.min(.42,seconds*.18),lag=Math.min(1.6,seconds*.62/steps.length);
      const p=still?1:ease((t-i*lag+.05)/reveal);
      if(!p)return;
      ctx.save();ctx.globalAlpha=p;ctx.translate(0,(1-p)*18);
      draw(p);ctx.restore();
    });
  }
  window.avatarAnimation={seek};seek(0);
}
