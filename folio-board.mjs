import {graphicValue} from './dist/presentation-options.js';

// Generated graphics and plain web text only. No remote assets, user markup,
// CSS interpolation or external clocks. Original slides are composited as is.
export function folioBoardPage(graphic,{seconds=1,still=false,corner=false}={}){
  const {kind,title='',summary='',items=[],unit,animation}=graphic;
  const data={kind,title,summary,seconds,corner:corner||kind==='source',
    still:still||animation==='still',
    items:items.map(i=>({label:i.label,value:graphicValue(i,unit),magnitude:kind==='bars'?Number(i.value):0}))};
  return '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style>'+
    '<canvas width="1280" height="720"></canvas><script>('+draw.toString()+')('+JSON.stringify(data).replaceAll('<','\\u003c')+');</script>';
}

function draw({kind,title,summary,items,seconds,corner,still}){
  const ctx=document.querySelector('canvas').getContext('2d',{alpha:false});
  const ink='#171922',red='#ff502d',blue='#244af5',lilac='#b69bff',lime='#d8ef71',paper='#fffaec';
  const colors=[red,blue,lilac,lime],left=59,bottom=562;
  const prose=kind==='source'||!items.length;
  const hero=prose||kind==='number'||kind==='card';
  const right=hero?910:corner?994:1215;
  const font=(s,b)=>ctx.font=(b?'900 ':'500 ')+s+'px "Arial","Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif';
  const measure=s=>ctx.measureText(s).width;
  const words=new Intl.Segmenter(undefined,{granularity:'word'});
  const chars=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  function wrap(s,w){
    const lines=[];let line='';
    function add(token){
      if(line&&measure(line+token)>w&&!/^[。，、！：？！,.?!）]/u.test(token)){
        lines.push(line.trimEnd());line='';
      }
      line+=line?token:token.trimStart();
    }
    for(const {segment} of words.segment(s)){
      if(measure(segment)>w){
        for(const x of chars.segment(segment))add(x.segment);
      }else add(segment);
    }
    if(line)lines.push(line.trimEnd());
    if(lines.length===2){
      const clauses=s.split(/(?<=[，,：:；;])/u);
      if(clauses.length===2&&clauses.every(x=>measure(x.trim())<=w))return clauses.map(x=>x.trim());
    }
    return lines;
  }
  function fit(s,w,h,max,b=false){
    for(let size=max;size>=6;size--){
      font(size,b);
      const lines=wrap(s,w),step=size*1.26;
      if(lines.length*step<=h)return {lines,size,b,step,w,h:step*lines.length};
    }
    throw Error('Text exceeds the folio layout');
  }
  function print(block,x,y,color=ink,align='left'){
    font(block.size,block.b);ctx.textBaseline='middle';ctx.textAlign=align;ctx.fillStyle=color;
    block.lines.forEach((s,i)=>ctx.fillText(s,x,y+(i+.515)*block.step,block.w));
  }
  function at(x,y,angle,scale,fn){
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);fn();ctx.restore();
  }
  function path(d,fill,stroke=ink,n=3){
    const p=new Path2D(d);
    if(fill){ctx.fillStyle=fill;ctx.fill(p);}
    if(stroke){ctx.lineWidth=n;ctx.strokeStyle=stroke;ctx.stroke(p);}
  }
  function dot(x,y,r,c=ink){
    ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  const star=(x,y,r,c)=>at(x,y,.08,r/40,()=>path('M0 -40 Q5 -5 34 0 Q5 5 0 40 Q-5 5 -34 0 Q-5 -5 0 -40Z',c,c,1));
  function speech(color){
    path('M-58 -40H58 Q85 -40 85 -11V12Q85 40 58 40H-16L-51 61L-45 40H-58Q-85 40 -85 12V-11Q-85 -40 -58 -40Z',color);
    for(const x of [-34,0,34])dot(x,0,9,color===blue?paper:ink);
  }
  function sheet(chart){
    path('M-60 -81H34L60 -55V81H-60Z',paper);
    path('M34 -81V-55H60Z',lilac);
    path('M-39 -52H9M-39 -36H38',null,ink,6);
    if(chart){
      path('M-40 57V30H-24V57M-9 57V10H7V57M22 57V-12H38V57',blue,blue);
      path('M-47 60H46',null);
    }else{
      for(let i=0;i<4;i++)path('M-38 '+(i*20-7)+'h69',null,ink,4);
    }
  }
  function pointer(){
    path('M0 0L95 46L54 55L40 97Z',ink);
    path('M-5 -6L90 40L49 49L35 91Z',paper);
    path('M-15 -16L-35 -36M-23 3L-51 9M6 -25L11 -48',null,ink,7);
  }
  function classify(s){
    if(/聊天|消息|交谈|沟通|对话|\b(?:chats?\b|message|talk|speak)/i.test(s))return 'chat';
    if(/幻灯片|汇报|图表|数据|报告|统计|slides?|report|chart|data/i.test(s))return 'chart';
    if(/文件|文档|资料|文稿|folder|file|docum|paper/i.test(s))return 'folder';
    if(/速度|速率|效率|speed|fast/i.test(s))return 'speed';
    if(/耗时|时间|时长|日程|time|duration|schedu/i.test(s))return 'clock';
    if(/精度|准确|目标|准确率|命中|accuracy|target|precis/i.test(s))return 'target';
    if(/还原|恢复|重试|回收|restore|recycle|retry/i.test(s))return 'return';
    return '';
  }
  const topic=classify(title+' '+summary+' '+items.map(i=>i.label).join(' '));
  function illustration(t,p){
    const drift=Math.sin(t*1.6),tilt=Math.cos(t*1.2);
    at(hero?1088:1120,hero?204:105,-.09+.018*tilt,hero?.87:.43,()=>{
      // Offset-print halftone shadow. Each distinct cutout has its own motion.
      for(let y=-136;y<170;y+=8)for(let x=-168;x<183;x+=8){
        const d=Math.hypot(x-10,y-9);
        if(d<158)dot(x,y,.3+1.7*(1-d/158),'#8b80a1');
      }
      if(topic==='clock'||topic==='speed'){
        at(0,0,.34,1,()=>{
          path('M-9 -116V-163H9V-116M-32 -166H32',null,ink,16);
          dot(6,6,130,ink);dot(0,0,130,blue);dot(0,0,105,paper);
          for(let i=0;i<12;i++)at(0,0,i*Math.PI/6,1,()=>path('M0 -94V-84',null,ink,6));
          path('M0 0L-39 -43',null,ink,10);
          at(0,0,p+t*.39,1,()=>path('M0 13V-73',null,red,8));
          dot(0,0,12,ink);
        });
      }else if(kind==='flow'||kind==='diagram'){
        path('M-140 -98L85 -97Q157 -99 115 -36L-81 42Q-149 99 -38 97H96M65 66L99 97L65 126',null,ink,13);
        dot(-120,-98,32,red);dot(10,7,33,lilac);
        at(76,95-tilt*8,-.18,1.23,pointer);
      }else if(topic==='folder'||topic==='chat'){
        path('M-136 112V-44Q-136 -59 -121 -59H-63L-42 -38H114Q128 -38 128 -20V112Z',ink);
        at(-23,-47+drift*5+90*(1-p),-.25,1.14,()=>sheet(false));
        at(36,-42-drift*5+106*(1-p),.24,1.08,()=>sheet(true));
        path('M-136 112L-158 -9H-49L-26 11H140L126 112Z',blue);
        path('M-117 21H-65M-115 36H-84',null,paper,6);
        at(86,-118+tilt*7-32*(1-p),.28,.98,()=>speech(red));
        at(7,66+drift*4,-.06,.93,pointer);
      }else if(topic==='target'){
        for(const [r,c] of [[138,ink],[133,red],[103,paper],[73,red],[43,paper],[17,red]])dot(0,0,r,c);
        at(7+tilt*5,5+drift*5,-.19,1.57,pointer);
      }else{
        at(-34,4,-.31,1.56,()=>{path('M-60 -81H60V81H-60Z',lilac);});
        at(17,-2+drift*5,.23,1.56,()=>sheet(topic==='chart'||kind==='number'||kind==='bars'));
        at(-92,-79+tilt*5,-.19,.86,()=>speech(blue));
        at(56,50+drift*4,.03,1.02,pointer);
      }
      star(-164,-109+drift*7,32,red);
      star(-136,-143,12,ink);star(166,64,22,blue);
    });
  }

  const heading=fit(title,852,151,68,true);
  const intro=fit(prose?'':summary,846,90,29);
  const top=58+heading.h+(intro.h?15+intro.h:0)+34;
  const space=bottom-top,area=right-left;
  const steps=[];
  function glyph(s,i,cy,scale,p){
    const type=classify(s),color=colors[i];
    at(left+31,cy,[-.15,.13,-.11,.06][i]-.13*(1-p),scale,()=>{
      if(type==='chat')at(0,0,0,.39,()=>speech(color));
      else if(type==='folder'){
        path('M-31 22V-24H-11L-2 -16H29V22Z',ink);
        path('M-23 -12L19 -21L22 6H-23Z',paper,ink,2);
        path('M-31 22L-36 -7H34L29 22Z',color,ink,2);
      }else if(type==='chart'){
        path('M-30 -22H30V17H-30ZM0 17V31M-12 31H12',color,ink,2.5);
        path('M-21 7L-9 -5L0 2L18 -13M7 -13H18V-2',null,color===blue?paper:ink,4);
      }else if(type==='speed'){
        path('M-2 -28L-25 5H-5L-11 30L26 -6H6L17 -28Z',color,ink,2.5);
        path('M-28 -11H-38M33 9H23',null,ink,3);
      }else if(type==='clock'){
        dot(0,0,30,ink);dot(0,0,28,color);dot(0,0,21,paper);
        path('M0 -15V0L13 5',null,ink,4);
      }else if(type==='target'){
        for(const [r,c] of [[31,ink],[29,color],[22,paper],[16,ink],[13,color],[7,paper]])dot(0,0,r,c);
        path('M0 0L27 -27M27 -27V-38M27 -27H38',null,ink,3);
      }else if(type==='return'){
        dot(0,0,30,ink);dot(0,0,28,color);
        path('M-15 -10C1 -28 24 -8 13 8Q5 20 -9 13M-15 -21V-8H-3',null,ink,4);
      }else{
        dot(0,0,27,color);
        path('M-13 0H13M1 -12L13 0L1 12',null,color===blue?paper:ink,4);
      }
    });
  }
  function article(){
    const sentences=[...new Intl.Segmenter(undefined,{granularity:'sentence'}).segment(summary)]
      .map(x=>x.segment.trim()).filter(Boolean);
    if(sentences.length>=2&&sentences.length<=4){
      const leads=sentences.map(s=>/^(.{1,12}?[：:]|[A-Z][A-Za-z0-9.+_-]{1,14}(?=\s)|[\p{Script=Han}]{2,6}?(?=可以|能够|适合|支持|负责))\s*(.+)$/u.exec(s));
      font(45,true);
      const named=leads.every(x=>x&&measure(x[1])<275&&!/^(?:The|This|These|That|Those|It|They|Our|We|You|Your|In|With|But|And|From|No|An|As|For|To|If|Then|When|How|What|Why|Which|First|Next|Finally)$/u.test(x[1]))&&
        new Set(leads.map(x=>x[1])).size>1;
      const column=named?Math.ceil(Math.max(...leads.map(x=>measure(x[1]))))+29:0;
      const width=area-87-column;
      for(let size=36;size>=24;size--){
        font(size);
        const blocks=sentences.map((s,i)=>{
          const lines=wrap(named?leads[i][2]:s,width);
          return {lines,size,step:size*1.27,w:width,h:lines.length*size*1.27};
        });
        const rowHeights=blocks.map(b=>Math.max(b.h,named?56:44));
        const gap=(space-rowHeights.reduce((a,b)=>a+b,0))/blocks.length;
        if(gap<16)continue;
        let y=top;
        blocks.forEach((b,i)=>{
          const height=rowHeights[i]+gap,cy=y+height/2,ruling=y;
          const lead=named?fit(leads[i][1],column,61,45,true):null;
          steps.push(p=>{
            path('M'+left+' '+ruling+'h'+area,null,'#bbb7ad',1.5);
            glyph(named?leads[i][2]:sentences[i],i,cy,Math.min(1,height/95),p);
            if(lead)print(lead,left+87,cy-lead.h/2);
            print(b,left+87+column,cy-b.h/2);
          });
          y+=height;
        });
        return;
      }
    }
    const block=fit(summary,area-33,space-8,47);
    steps.push(()=>{
      const y=top+(space-block.h)*.39;
      path('M'+left+' '+(y+5)+'v'+Math.max(0,block.h-10),null,blue,6);
      print(block,left+32,y);
    });
  }
  function number(){
    const value=fit(items[0].value,area,space*.68,172,true);
    const label=fit(items[0].label,area,space*.27,39,true);
    steps.push(()=>{
      const y=top+(space-label.h-value.h)*.36;
      print(value,left,y,blue);print(label,left,y+value.h+8);
    });
  }
  function comparison(){
    const bars=kind==='bars',row=space/items.length,peak=Math.max(...items.map(x=>x.magnitude))||1;
    items.forEach((item,i)=>{
      const cy=top+row*(i+.5);
      const width=area*(bars?.27:item.value?.4:0);
      const label=fit(item.label,bars?area*.29:area-width-116,row-9,items.length>2?35:47,true);
      const value=fit(item.value,width,row-9,items.length>2?38:51,true);
      steps.push(p=>{
        if(bars){
          print(label,left,cy-label.h/2);
          const x=left+area*.316,h=Math.min(row*.37,52);
          const length=area*.37,span=length*p*item.magnitude/peak;
          at(x,cy-h/2,0,1,()=>{
            ctx.fillStyle='#e6e1d3';ctx.fillRect(0,0,length,h);
            ctx.fillStyle=colors[i];ctx.fillRect(0,0,span,h);
            if(span>16){
              ctx.beginPath();ctx.rect(0,0,span,h);ctx.clip();
              for(let j=span-49;j<span+h;j+=9)path('M'+j+' 0l-'+h+' '+h,null,'#ffffff8c',3);
            }
          });
        }else{
          path('M'+left+' '+(cy-row/2)+'h'+area,null,'#bbb7ad',1.5);
          glyph(item.label,i,cy,Math.min(1,row/93),p);
          print(label,left+89,cy-label.h/2);
        }
        print(value,right,cy-value.h/2,i%2?blue:ink,'right');
      });
    });
  }
  function sequence(){
    const span=area/items.length,y=top+Math.max(34,space*.35-46);
    font(38,true);
    const widest=Math.max(...items.map(x=>measure(x.label)));
    const cap=widest>span-22&&widest<(span-22)*1.34?Math.floor(38*(span-22)/widest):38;
    items.forEach((item,i)=>{
      const x=left+span*(i+.5),curve=i%2?-14:14;
      const label=fit(item.label,span-22,space*.34,cap,true);
      const value=fit(item.value,span-22,space*.23,30);
      steps.push(p=>{
        if(i){
          const end=span-104;
          at(x-span+52,y,0,1,()=>{
            path('M0 0Q'+end/2+' '+curve+' '+end+' 0',null);
            if(kind==='flow')path('M'+(end-14)+' -9l14 9l-14 9',null);
          });
        }
        at(x,y,[-.12,.08,-.08,.12][i],.86+.14*p,()=>{
          dot(3,4,35,ink);dot(0,0,35,colors[i]);
          font(34,true);ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillStyle=i===1?paper:ink;ctx.fillText(String(i+1).padStart(2,'0'),0,2);
        });
        print(label,x,y+52,ink,'center');print(value,x,y+label.h+60,blue,'center');
      });
    });
  }
  if(prose)article();
  else if(kind==='number')number();
  else if(kind==='flow'||kind==='diagram')sequence();
  else comparison();

  // The only procedural texture is a small seeded swatch of paper grain.
  const tile=document.createElement('canvas');tile.width=tile.height=192;
  const brush=tile.getContext('2d');
  let seed=1223;
  for(let i=0;i<6500;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    brush.fillStyle=seed%2?'#532e0013':'#ffffff8c';
    brush.fillRect((seed>>>8)%192,(seed>>>18)%192,1,1);
  }
  const texture=ctx.createPattern(tile,'repeat');
  const ease=x=>1-(1-Math.max(0,Math.min(1,x)))**3;
  function seek(t){
    const reveal=Math.min(.42,seconds*.19),p=still?1:ease((t+.06)/reveal);
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.fillStyle=paper;ctx.fillRect(0,0,1280,720);
    ctx.fillStyle=texture;ctx.fillRect(0,0,1280,720);
    illustration(still?0:t,p);
    print(heading,left,48);
    if(heading.lines.length){
      const last=heading.lines.at(-1);
      const w=Math.min(heading.w,measure(last)),span=Math.min(w,250);
      at(left+w-span,48+heading.h+3,-.025,Math.max(.001,p*span/250),()=>{
        path('M0 1Q115 -8 251 1Q110 0 8 9Z',red,red,2);
      });
    }
    print(intro,left,77+heading.h);
    steps.forEach((step,i)=>{
      const lag=Math.min(1.45,seconds*.63/steps.length);
      const progress=still?1:ease((t-i*lag+.05)/reveal);
      if(!progress)return;
      ctx.save();ctx.globalAlpha=progress;ctx.translate(0,(1-progress)*15);
      step(progress);ctx.restore();
    });
  }
  window.avatarAnimation={seek};seek(0);
}
