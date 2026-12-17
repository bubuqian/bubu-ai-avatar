import {graphicValue,visualTemplate} from './dist/presentation-options.js';
import {templateHtml} from './template-library.mjs';
import {boardArt} from './template-board-art.mjs';

// Only the approved art plate is code. Titles, labels, units and body copy
// enter as a separate argument, never as markup, CSS or replacement strings.
export function templateBoardPage(graphic,seconds=1,{still=false,corner=graphic.corner}={}){
  const {graphicStyle,kind,title='',summary='',items=[],unit,animation}=graphic;
  const {key,seconds:duration}=visualTemplate(graphicStyle);
  const art=boardArt(key,templateHtml(graphicStyle));
  const data={kind,key,title,summary,seconds,duration,corner:corner||kind==='source',
    still:still||animation==='still',items:items.map(item=>({
      label:item.label,value:graphicValue(item,unit),amount:kind==='bars'?Number(item.value):0
    }))};
  return '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}'+
    'canvas{display:block;width:100vw;height:100vh}</style><canvas width="1280" height="720"></canvas>'+
    '<script>('+draw.toString()+')('+JSON.stringify(data).replaceAll('<','\\u003c')+','+art+');</script>';
}

function draw({kind,key,title,summary,items,seconds,duration,still,corner},artwork){
  const c=document.querySelector('canvas').getContext('2d',{alpha:false,willReadFrequently:true});
  const words=new Intl.Segmenter(undefined,{granularity:'word'});
  const glyphs=new Intl.Segmenter(undefined,{granularity:'grapheme'});
  const sans='Arial,"Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC",sans-serif';
  const serif='"Georgia","Noto Serif SC","STSong","SimSun",serif';
  const wide='"Arial Black",'+sans;
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>1-(1-clamp(x))**4;
  const num=i=>String(i+1).padStart(2,'0');
  const bars=kind==='bars',metric=kind==='number';
  const peak=Math.max(...items.map(i=>i.amount))||1;
  const intro=items.length?summary:'';
  const sentences=[...new Intl.Segmenter(undefined,{granularity:'sentence'}).segment(summary)]
    .map(s=>s.segment.trim()).filter(Boolean);
  const copy=items.length?items.map(i=>[i.label,i.value]):
    (sentences.length>4?[summary]:sentences).map(s=>[s,'']);
  const count=copy.length;
  const plate=artwork(c,count?copy:[[title,'']],title,key);
  // Studio data only; keep the crawl above captions and out of a corner inset.
  const news=key==='world';
  const ticker=(news||key==='ticker')&&count?document.createElement('canvas'):null;
  if(ticker){ticker.width=corner?665:905;ticker.height=54}
  function broadcastBar(y,t){
    const brand=news?'#b40c21':'#492581';
    rect(55,y,245,54,brand);
    if(news)[...'BBA'].forEach((letter,i)=>{
      rect(67+i*45,y+7,39,39,'#fff');
      print(letter,86+i*45,y+27,35,36,30,brand);
    });
    print(news?'NEWS':'BubuAvatar',news?244:177,y+28,news?88:220,47,news?21:36,'#fff');
    if(!ticker)return;
    const g=ticker.getContext('2d');
    g.fillStyle=news?'#22242c':'#070b12';g.fillRect(0,0,ticker.width,54);
    g.font='bold 25px '+sans;g.textBaseline='middle';g.fillStyle=news?'#fff':'#ffb858';
    const text=copy.map(pair=>pair.filter(Boolean).join('  ')).join('     /     ')+'     /     ';
    const span=Math.max(1,g.measureText(text).width);
    for(let x=16-(still?0:t*80%span);x<ticker.width;x+=span)g.fillText(text,x,28);
    c.drawImage(ticker,300,y);
  }
  const cache=new Map();
  function font(size,weight=900,face=sans){c.font=weight+' '+size+'px '+face;}
  function wrap(str,width){
    const lines=[];let line='';
    function append(s){
      if(line&&c.measureText(line+s).width>width&&!/^[。！：，、；.,;!?？）】]/u.test(s)){
        lines.push(line.trimEnd());line='';
      }
      line+=line?s:s.trimStart();
    }
    for(const {segment} of words.segment(str)){
      if(c.measureText(segment).width>width){
        for(const g of glyphs.segment(segment))append(g.segment);
      }else append(segment);
    }
    if(line)lines.push(line.trimEnd());
    return lines;
  }
  function fit(text,w,h,max,weight=900,face=sans){
    const id=JSON.stringify([text,w,h,max,weight,face]);
    if(cache.has(id))return cache.get(id);
    let lo=5,hi=Math.floor(Math.min(h,max)),result;
    while(lo<=hi){
      const size=Math.floor((lo+hi)/2);
      font(size,weight,face);
      const lines=wrap(text,w),step=size*1.2;
      if(lines.length*step>h){hi=size-1;continue;}
      result={size,step,lines,weight,face,w};lo=size+1;
    }
    if(!result)throw Error('文字超过版面 / Text exceeds the board layout');
    cache.set(id,result);return result;
  }
  function print(text,x,y,w,h,max,color,align='center',weight=900,face=sans,outline='',stroke=0){
    if(!text)return;
    const b=fit(text,w,h,max,weight,face);
    font(b.size,b.weight,b.face);
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;
    if(outline){c.lineWidth=stroke;c.strokeStyle=outline;}
    b.lines.forEach((s,i)=>{
      const baseline=y+(i+.5-b.lines.length/2)*b.step;
      if(outline)c.strokeText(s,x,baseline,w);
      c.fillText(s,x,baseline,w);
    });
  }
  // Split at a natural boundary, retaining punctuation, words and graphemes.
  function split(text){
    let parts=[text,''],cost=Infinity;
    for(const {index} of words.segment(text)){
      if(!index||/^[\p{P}\p{Z}]/u.test(text[index]))continue;
      const score=Math.abs(index/text.length-.5)-(/[，、：,:;；]\s*$/u.test(text.slice(0,index))?.22:0);
      if(score<cost){cost=score;parts=[text.slice(0,index).trim(),text.slice(index).trim()];}
    }
    return parts;
  }
  const [first,last]=split(title);
  function group(x,y,fn,r=0,s=1){
    c.save();c.translate(x,y);c.rotate(r);c.scale(s,s);fn();c.restore();
  }
  function rect(x,y,w,h,color,r=0){
    c.fillStyle=color;
    if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
    else c.fillRect(x,y,w,h);
  }
  function disc(x,y,r,col){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();
  }
  function poly(points,col){
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fillStyle=col;c.fill();
  }
  function topic(i){
    const s=copy[i].join(' ');
    if(/问题|问答|知识|讲解|对话|question|explain|chat|interview|[？?]/i.test(s))return 0;
    if(/图表|数据|演示|图解|chart|data|slide|ppt|report/i.test(s))return 1;
    if(/手机|竖屏|口播|录音|音频|视频|phone|mobile|vertical|record|audio|video/i.test(s))return 2;
    return -1;
  }
  function seek(time){
    const u=still?.91:clamp(time/seconds),t=u*duration;
    const index=Math.max(0,Math.min(count-1,Math.floor(u*count)));
    const age=u*count-index;
    const reveal=i=>still?1:ease((u+.018-i*.46/Math.max(1,count))/.23);
    c.save();c.lineCap=c.lineJoin='round';
    const art=plate(t,{index,age,empty:!count});
    const right=corner?971:1210;
    function head(x,y,w,h,max,col,align='center',face=sans){
      const sub=intro?h*.38:0;
      print(title,x,y-sub/2,w,h-sub,max,col,align,900,face);
      if(intro)print(intro,x,y+(h-sub)/2,w,sub,29,col,align,500);
    }
    function double(x,y,w,h,max,col,accent,face=sans){
      if(!last){head(x,y,w,h,max,col,'left',face);return;}
      const sub=intro?h*.32:0,rh=(h-sub)/2;
      print(first,x,y-h/2+rh/2,w,rh,max,col,'left',900,face);
      const indent=key==='press'?64:0;
      print(last,x+indent,y-h/2+rh*1.5,w-indent,rh,max*1.1,accent,'left',900,face);
      if(intro)print(intro,x,y+h/2-sub/2,w,sub,29,col,'left',500);
    }
    function bar(i,x,y,w,color,track){
      rect(x,y,w,9,track);
      const amount=items[i].amount/peak;
      if(amount>0)rect(x,y,w*amount*reveal(i),9,color);
    }
    // Each column has an independent word-wrapped label and value. Reserve
    // measured headroom for the largest source number instead of counting up.
    function cell(i,x,y,w,h,ink,accent=ink,max=54,align='center'){
      const [label,value]=copy[i];
      if(bars){bar(i,x-(align==='center'?w/2:0),y+h/2-9,w,accent,ink+'30');y-=9;h-=18;}
      if(!value){print(label,x,y,w,h,max,ink,align);return;}
      const body=metric?h*.62:h*.45;
      print(label,x,y-body/2,w,h-body,max,ink,align);
      print(value,x,y+(h-body)/2,w,body,metric?112:Math.round(max*.82),accent,align,metric?900:600);
    }
    function rows(x,top,w,height,ink,accent,face=sans){
      if(!count)return;
      const h=height/count;
      copy.forEach(([label,value],i)=>{
        const p=reveal(i),on=i===index;
        group(x-(1-p)*18,top+h*(i+.5),()=>{
          c.globalAlpha=p;
          const color=key==='orbit'?['#87e9ff','#bdb2ff','#ffc2e5'][i%3]:accent;
          const ac=key==='evergreen'&&on?'#006241':color;
          if(key==='evergreen'){
            if(on)disc(22,0,22,ink);
            else {c.beginPath();c.arc(22,0,21,0,Math.PI*2);c.lineWidth=2;c.strokeStyle=ink;c.stroke();}
          }else if(key==='wild'){
            if(on)rect(-14,-h*.29,5,h*.58,accent);
          }else rect(0,-h*.5,w*p,1.6,ink+'50');
          const numbered=count>1;
          const dx=numbered||key==='evergreen'?57:0,span=w-dx;
          if(dx)print(num(i),21,0,45,h*.8,24,ac,'center',800,face);
          if(bars)bar(i,dx,h*.46-10,span,color,ink+'30');
          if(metric){cell(i,dx+span/2,0,span,h*.9,ink,color,43);return;}
          const v=value?span*.5:0,y=bars?-6:0;
          const lineH=h*.86-(bars?14:0);
          print(label,dx,y,span-v-(value?13:0),lineH,count<3?46:36,key==='wild'&&on?accent:ink,'left',850,face);
          if(value)print(value,w,y,v,lineH,count<3?42:32,ink,'right',550);
        });
      });
    }
    // A title-only chapter never fabricates a first step or an empty table.
    if(!count&&['signal','toy','quiet','glass','build','world','ticker','insight','lab','arcade'].includes(key)){
      const x=corner?510:640,w=corner?881:1080;
      const k=ease((t+.12)/.82);
      if(key==='signal'){
        rect(0,0,1280,208,'#daff00');
        for(let i=0;i<3;i++){
          rect(426*i,208,428,512,['#3038fa','#101015','#d5baff'][i]);
          art.star(215+426*i,407,145*k,78*k,13,t*(i%2?-.4:.4),['#fffbea','#daff00','#101015'][i]);
        }
        print(title,640,105,1130,175,130,'#101015','center',900,wide);
      }else if(key==='arcade'){
        print(title,640,214,1020,300,124,'#ffea69','center',900,wide,'#212052',12);
      }else if(key==='quiet'){
        print(title,640,101,1107,164,118,'#fffdf8');
        group(x,395,()=>art.illustration([title],k),0,1.57);
      }else if(key==='toy'){
        group(x,312,()=>{
          art.rim(-w/2,-138,w,276,66,20,19,art.cream);
          print(title,0,0,w-116,217,108,'#27224a');
          art.star(-w/2,-115,51,Math.sin(t)*.2);
          art.marble(w/2,103,51,art.soda);
        },-.032,.93+.07*k);
      }else if(key==='build'){
        group(x,316,()=>{
          art.floated(17,14,()=>rect(-w/2,-152,w,326,'#975900',31));
          rect(-w/2,-152,w,307,art.grad(0,-152,0,155,...art.styles[1].slice(0,3)),31);
          for(let i=-2;i<=2;i++)rect(i*w*.177-53,-175,106,34,'#ffe14c',9);
          print(title,0,0,w-90,254,115,'#0b213b');
        },0,.9+.1*k);
      }else if(key==='glass'){
        art.glass(x,318,w,304,120,1);
        print(title,x,318,w-106,225,117,'#171c25');
      }else if(key==='world'||key==='ticker'){
        const news=key==='world';
        broadcastBar(195,0);
        rect(0,249,w+90,267,news?'#b8101f':'#111d31');
        rect(0,516,(w+90)*k,16,news?'#ffffff':'#ff9d2e');
        print(title,62,385,w-60,204,102,'#ffffff','left');
      }else{
        const lab=key==='lab';
        group(x,315,()=>{
          rect(-w/2+8,-124,w,290,'#132335',11);
          rect(-w/2,-136,w,290,lab?'#fffee8':'#ffd239',11);
          print(title,0,4,w-70,222,106,'#132335');
          if(lab)art.clipWire(w/2-70,-153,.81);
          else rect(-w*.26,111,w*.52*k,8,'#e64830');
        },-.037);
      }
    }else if(key==='press'){
      group(85,62,()=>{
        for(let i=0;i<12;i++){c.rotate(Math.PI/6);art.oval(0,-11,4,11,'#a73b21');}
      },t*.092);
      rect(126,62,464,1,'#6543319f');
      double(62,count?209:302,578,count?244:390,105,'#36211a','#a73b21',serif);
      rows(68,345,543,231,'#36211a','#a73b21',serif);
      art.finish();
    }else if(key==='orbit'){
      rect(76,72,61+ease(t*1.8)*112,2,'#94dfff');
      const aurora=art.stops(c.createLinearGradient(84,0,535,0),['#aef7ff','#9fbfff','#dfb8ff']);
      double(74,count?188:308,559,count?201:370,count?78:99,'#fafaff',aurora);
      rows(75,307,545,270,'#f2f4ff','#87e9ff');
    }else if(key==='evergreen'||key==='wild'){
      const wild=key==='wild',ink=wild?'#fffaf0':'#ffffff',accent=wild?'#ffcf00':ink;
      const x=wild?72:76,w=wild?471:572;
      double(x,count?179:301,w,count?259:385,106,ink,accent);
      if(count)rect(x,327,w,2,ink+'6b');
      rows(x,345,w,230,ink,accent);
      if(wild){c.strokeStyle=accent;c.lineWidth=18;c.strokeRect(9,9,1262,702);}
    }else if(key==='ink'){
      const ink='#142520',seal='#b43c25';
      const vertical=/^[\p{Script=Han}，。！？：、；]+$/u.test(title)&&title.length<=12&&last;
      if(vertical){
        [first,last].forEach((s,i)=>{
          const chars=Array.from(s),x=1144-i*131;
          const step=Math.min(98,(corner?290:409)/chars.length);
          const p=ease((t+.1-i*.08)/.72);
          group(x,48+i*45-15*(1-p),()=>{
            c.globalAlpha=p;
            chars.forEach((ch,j)=>print(ch,0,(j+.5)*step,125,step*1.28,step*1.07,ink,'center',500,art.brush));
          });
        });
      }else head(764,133,842,203,83,ink,'center',serif);
      const x=vertical?353:322,w=vertical?515:635,top=vertical?78:248;
      const start=top+(intro&&vertical?97:0);
      const scroll=vertical&&!intro&&!bars&&copy.every(a=>a.every(s=>s.length<=10&&!/[a-z0-9]/i.test(s)));
      if(scroll){
        const span=551/count;
        copy.forEach(([label,value],i)=>{
          const cx=866-(i+.5)*span;
          group(cx,95,()=>{
            c.globalAlpha=reveal(i);
            rect(-18,-20,36,14,seal,2);
            for(const [j,s] of [label,value].entries()){
              const step=Math.min(j?40:58,330/Array.from(s).length);
              Array.from(s).forEach((ch,k)=>print(ch,j?-36:value?23:0,(k+.5)*step,60,step*1.23,step,
                ink,'center',j?500:850,art.kaishu));
            }
          },-.022);
        });
      }else{
        const haze=c.createRadialGradient(x+w/2,365,95,x+w/2,365,440);
        haze.addColorStop(0,'#fffcebde');haze.addColorStop(1,'#fffceb00');rect(219,top,720,532-top,haze);
        if(intro&&vertical)print(intro,x,top+39,w,82,30,ink,'left',650,serif);
        rows(x,start,w,527-start,ink,seal,vertical?art.kaishu:serif);
      }
      c.drawImage(art.rice,0,0);
    }else if(key==='arcade'){
      const ink='#212052';
      const y=intro?68:89;
      const gold=c.createLinearGradient(0,y-26,0,y+39);
      ['#fffdf2','#fff896','#ffdf48','#ff9e1e'].forEach((col,i)=>gold.addColorStop([0,.5,.51,1][i],col));
      print(title,640,y+6,865,109,82,ink,'center',900,sans,ink,12);
      print(title,640,y,865,109,82,gold,'center',900,sans,ink,9);
      if(intro)print(intro,640,149,906,64,29,'#fffbe2','center',700,sans,ink,5);
      const x=corner?139:208,w=corner?828:864;
      if(count){
        for(const off of [50,w-66])rect(x+off,412,20,119,ink);
        for(const [j,col] of [ink,'#9f5049','#ffae50','#ffe783','#ae5b40','#fff1b8'].entries()){
          rect(x+j*5,189+j*5,w-j*10,290-j*10,col,15-j*2);
        }
        const h=240/count;
        rect(x+26,215+h*index,w-52,h,'#ffcf61',8);
        const cy=215+(index+.5)*h,dx=x-38+Math.round(Math.sin(t*8))*6;
        poly([[dx,cy-25],[dx+30,cy],[dx,cy+25]],ink);
        poly([[dx+5,cy-14],[dx+22,cy],[dx+5,cy+14]],'#ffcf27');
        rows(x+40,215,w-80,240,ink,'#963f24');
      }
    }else if(['toy','signal','quiet','glass','build'].includes(key)){
      const toy=key==='toy',signal=key==='signal',quiet=key==='quiet',glass=key==='glass';
      const ink=toy?'#27224a':quiet?'#27221c':signal?'#101015':glass?'#171c25':'#0b213b';
      if(signal){
        rect(0,0,1280,200,'#daff00');
        if(last){
          print(first,280,intro?71:95,477,intro?119:146,115,ink,'center',900,wide);
          print(last,1000,intro?71:95,477,intro?119:146,115,ink,'center',900,wide);
          art.star(640,intro?69:97,intro?59:83,46,16,-t*.45,'#3038fa');
          disc(640,intro?69:97,18,'#daff00');
        }else print(title,640,82,1122,122,102,ink,'center',900,wide);
        if(intro)print(intro,640,159,1150,68,29,ink,'center',700);
        rect(0,699,1280,21,'#daff00');
        for(let i=-2;i<39;i++){
          const x=i*36+(t*47)%36;
          poly([[x,699],[x+17,699],[x+3,720],[x-14,720]],ink);
        }
      }else if(toy){
        const p=ease((t+.11)/.49),y=intro?65:95;
        group(640,y+20*(1-p),()=>{
          print(title,0,4,864,109,81,'#daaaa4','center',900,sans,'#daaaa4',10);
          print(title,0,0,864,109,81,ink,'center',900,sans,'#fff9ed',9);
          art.star(-485,-3+Math.sin(t*2.5)*5,21,-.28+t*.13);
          art.star(479,5+Math.cos(t*2.5)*5,25,.2-t*.15);
        });
        if(intro)print(intro,640,147,1024,60,29,ink,'center',600);
      }else head(640,quiet?104:98,1104,quiet?171:157,quiet?110:87,quiet?'#fffdf8':ink);
      const margin=signal?0:glass?80:52;
      const area=(corner?982:1280)-2*margin;
      const span=area/count,base=margin+area/2;
      const phase=index+ease((age-.74)/.26)*(index<count-1?1:0);
      if(glass&&count){
        art.glass(base,500,area+37,161,80,1);
        art.glass(margin+span*(.5+phase),500,span-4,143,71,2);
      }
      copy.forEach((pair,i)=>{
        const x=margin+span*(i+.5),on=index===i,p=reveal(i),match=topic(i);
        if(glass){
          const r=Math.min(99,span*.38)*(1-.17*Math.min(1,Math.abs(phase-i)))*(.82+.18*p);
          const y=298+7*Math.cos(t*2+i)+21*(1-p);
          art.glass(x,y,2*r,2*r,r,0);
          group(x,y,()=>{
            if(match>=0)art.icon(0,0,i,on?1:0);
            else print(num(i),0,0,140,105,76,ink,'center',900,wide);
          },0,r/110);
          cell(i,x,499,span-36,119,ink,'#324256',44);
        }else if(quiet){
          group(x,312+14*(1-p),()=>art.illustration(pair,on?1:0),0,Math.min(.93,span/260));
          rect(x-span/2+18,419,span-36,1.5,ink);
          if(on)rect(x-span/2+18,416,(span-36)*ease(age*4),5,'#7f0019');
          print(num(i),x-span/2+36,451,41,36,27,'#7f0019');
          cell(i,x+22,502,span-82,136,ink,'#7f0019',45);
        }else if(toy){
          const palette=[art.melon,art.soda,art.sea,art.grape,art.gold][i%5];
          group(x,385,()=>{
            art.plinth(palette);
            const k=art.pop((t+.01-i*.16)/.68);
            c.scale(k,k);
            if(match>=0)[art.camera,art.board,art.phone][match](t);
            else{
              art.rim(-86,-179,172,144,44,12,13,palette);
              print(num(i),0,-108,151,113,90,ink,'center',900,wide);
              art.marble(-105,-31,19,art.cream);
              art.star(98,-171+5*Math.sin(3*t+i),20,t*.32);
            }
          },0,Math.min(intro?.77:.87,span/356));
          rect(x-span*.3,464,span*.6,18,palette[0],9);
          cell(i,x,500,span-27,135,ink,'#4b4264',47);
        }else if(signal){
          const background=['#3038fa','#101015','#d5baff'][i%3];
          const fg=['#fffae9','#daff00',ink][i%3];
          rect(x-span/2,200,span+1,499,background);
          group(x,325+10*(1-p),()=>{
            if(match>=0)[art.broadcast,art.chart,art.voice][match](t);
            else{
              art.star(0,0,118,85,12,t*.28,fg);
              print(num(i),0,0,142,119,87,background,'center',900,wide);
            }
          },(i%2?1:-1)*.48*(1-p),Math.min(.85,span/378)*(.48+.52*p));
          cell(i,x,500,span-41,144,fg,i%3===2?ink:'#fffae9',59);
        }else{
          const [light,base,deep,side,shadow]=art.styles[i%3];
          const s=Math.min(1,span/382),snap=art.snap((t+.06-i*.13)/.82);
          group(x+(i?-1:1)*(snap-1)*216,415+123*(1-snap),()=>{
            group(0,0,()=>{
              c.scale(s,.98);
              art.floated(13,17,()=>art.section(i,shadow));
              for(let k=13;k>0;k--)group(0,k,()=>art.section(i,k>10?shadow:side));
              art.section(i,art.grad(0,-151,4,147,light,base,deep));
              art.section(i,art.grad(0,-151,0,151,'#ffffffa9','#ffffff10','#ffffff29'),2.6);
            });
            disc(-130*s,-94,29*s,'#fff');
            print(String(i+1),-130*s,-94,40*s,47*s,38,ink,'center',900,wide);
            group(19*s,-88+Math.sin(i+t*4)*4,()=>{
              if(match>=0)art.smallShape(match);
              else{
                rect(-60,-57,126,122,side,18);rect(-60,-62,120,116,'#fff',18);
                for(const sign of [-1,1])for(const n of [-1,1]){
                  disc(sign*27,n*26,20,'#b7d7e4');disc(sign*27,n*26-4,19,'#edfaff');
                }
              }
            },on?.055*Math.sin(t*4):0,.84*s);
            cell(i,11*s,63,302*s,151,i%3===1?ink:'#ffffff',i%3===1?ink:'#ffffff',55);
          });
        }
      });
    }else if(key==='rush'){
      const ice='#9fe4ff';
      group(298,297,()=>{
        c.transform(1,0,-.11,1,0,0);
        if(count){
          print(num(count-1),0,-145,475,248,226,'#5fa4ff','center',900,wide);
          print(num(count-1),-8,-154,475,248,226,'#ffffff','center',900,wide);
        }
        double(-227,100,431,270,94,ice,'#fff',wide);
        for(let i=0;i<3;i++){
          const x=43*i-120+64*Math.cos(t*1.8);
          art.path([[x,257],[x+28,257],[x+7,281],[x-21,281]],ice);
        }
      },-.084);
      const h=508/count;
      copy.forEach((pair,i)=>{
        const x=(corner?674:776)-i*(corner?52:144)/Math.max(1,count-1)-(i===index?15:0);
        const p=reveal(i);
        group(x+171*(1-p),67+(i+.5)*h,()=>{
          c.globalAlpha=p;c.transform(1,0,-.15,1,0,0);
          const v=Math.min(165,h*.43);
          art.path([[-30,-v],[755,-v],[722,v],[-70,v]],art.grad(-50,0,420,0,'#003bd5','#0050ec','#0037c9'));
          print(num(i),33,0,105,h*.72,75,'#ffffff','center',900,wide);
          cell(i,105,0,bars?(corner?186:341):(corner?975:1215)-x-105,v*1.76,'#ffffff',ice,52,'left');
        },-.043);
      });
    }else if(key==='neon'||key==='speed'||key==='pulse'){
      const neon=key==='neon',speed=key==='speed';
      if(neon){
        art.slash(78,47,7,15,'#ff2879');
        if(count)print(num(index)+'  /  '+num(count-1),215,54,163,38,25,'#32fff6','left',750,'Consolas,monospace');
        const h=intro?194:272;
        const n=last?2:1;
        (last?[first,last]:[first]).forEach((line,i)=>{
          const b=fit(line,551,h/n,130);
          b.lines.forEach((s,j)=>{
            const cy=89+h*(i+.5)/n+(j+.5-b.lines.length/2)*b.step;
            art.headline(s,76,cy,b.size,551,i||!last?'#fff316':'#e8fcff');
          });
        });
        if(intro)print(intro,76,338,567,92,31,'#e8fcff','left',600);
        rect(75,410,542,2,'#32fff6');rect(75,406,84+64*index,9,'#32fff6');
        art.slash(538,408,7,14,'#fff316');
      }else{
        group(speed?85:48,212,()=>{
          if(speed){
            c.transform(1,0,-.14,1,0,0);
            for(let i=0;i<4;i++)rect(i*48,-188,32,13,'#ff4b17');
          }
          double(0,0,524,348,129,speed?'#f4f1e5':'#09080a',speed?'#ff4b17':'#09080a',wide);
        },speed?0:-.067);
      }
      const left=neon?58:0,span=((corner?980:1280)-left*2)/count;
      if(speed){rect(0,412,1280,308,'#101011');rect(0,405,1280,7,'#ff4b17');}
      copy.forEach((pair,i)=>{
        const x=left+i*span,on=i===index,p=reveal(i);
        if(neon){
          const hi=on?'#fff316':'#061321',fg=on?'#050b16':'#e8fcff';
          group(x,444,()=>{
            poly([[0,0],[span-27,0],[span,27],[span,137],[29,137],[0,108]],hi);
            print(num(i),31,43,42,40,23,on?fg:'#32fff6');
            if(on){rect(17,77,35,4,fg);rect(17,89,35*age,5,'#ff2879');}
            cell(i,61,69,span-83,114,fg,on?fg:'#cbe5ec',43,'left');
          });
        }else if(speed){
          group(x,413,()=>{
            const bg=on?'#f4f1e5':'#101011',fg=on?'#101011':'#f4f1e5';
            poly([[41,0],[span+42,0],[span-36,307],[-37,307]],bg);
            poly([[40,0],[43,0],[-35,307],[-38,307]],'#ff4b17');
            group(61,0,()=>{
              c.transform(1,0,-.15,1,0,0);
              print(num(i),0,24,78,36,28,'#ff4b17','left',900,wide);
              cell(i,0,103,span-68,117,fg,fg,48,'left');
            });
          });
        }else{
          group(x,419-14*Number(on)+101*(1-p),()=>{
            const col=['#c093ff','#ff6188','#28f499'][i%3];
            rect(0,0,span+1,331,col);
            for(let j=0;j<12;j++){
              c.beginPath();c.ellipse((j+.5)*span/12,1,span/24,10+5*Math.sin(t*4+j),0,0,Math.PI*2);c.fill();
            }
            group(36,31,()=>{
              for(let j=0;j<4;j++){rect(-3,-19,6,38,'#09080a');c.rotate(Math.PI/4);}
            },t*1.6+i);
            print(num(i),span-22,28,95,42,34,'#09080a','right',900,wide);
            cell(i,24,108,span-48,112,'#09080a','#09080a',54,'left');
          });
        }
      });
    }else if(key==='stage'){
      const width=corner?870:1110,x=corner?517:640;
      if(last)print(first,640,84,1105,114,77,'#fffefa');
      const hero=fit(last||first,1080,last?204:274,207);
      hero.lines.forEach((s,j)=>{
        const p=ease((t+.09-j*.09)/.66),y=(last?245:195)+(j+.5-hero.lines.length/2)*hero.step;
        group(640,y+51*(1-p),()=>{
          c.globalAlpha=p;c.scale(1,.7+.3*p);art.block(s,0,0,hero.size,1080);
        });
      });
      if(intro)print(intro,x,397,width,86,31,'#fffefa','center',500);
      if(count===1&&!bars){
        cell(0,x,507,width*.74,132,'#fffefa','#ffffff',50);
      }else{
        const span=width/count;
        copy.forEach((pair,i)=>{
          const cx=x-width/2+span*(i+.5);
          if(i===index)rect(cx-span*.36,450,span*.72,5,'#ff3825');
          cell(i,cx,516,span-21,114,'#fffefa','#ffffff',42);
        });
      }
    }else if(key==='insight'){
      const w=right-62,ink='#132335';
      group(70,120,()=>{
        rect(6,-69,w,166,ink,6);rect(0,-76,w,166,'#ffd239',6);
        head(42,5,w-84,138,79,ink,'left');
      },-.025);
      const h=320/count;
      copy.forEach((pair,i)=>{
        group(69,236+(i+.5)*h,()=>{
          const p=reveal(i);c.globalAlpha=p;
          rect(0,-h*.31,82,h*.62,ink,4);
          print(num(i),41,0,61,h*.58,36,'#fffdf3');
          if(i===index){
            rect(108,h*.09,(w-132)*ease(age*4),h*.21,'#ffd239');
            c.beginPath();c.ellipse(42,0,56,h*.42,-.18,.15,.2+6.2*ease(age*4));
            c.lineWidth=6;c.strokeStyle='#e64830';c.stroke();
          }
          if(pair[1]&&!bars&&!metric){
            print(pair[0],122,0,w*.36,h*.77,50,'#007872','left');
            print(pair[1],w,0,w*.47,h*.77,42,ink,'right',600);
          }else cell(i,122,0,w-135,h*.78,ink,'#007872',47,'left');
        },i%2?-.008:.007);
      });
    }else if(key==='lab'){
      group(640,324,()=>{
        art.shadow(-8,14,29,()=>rect(-527,-279,1054,654,'#fdfbf3',6));
        for(let j=0;j<14;j++)for(const s of [-1,1])disc(497*s,-248+46*j,8,'#8fa9b4');
        art.clipWire(430,-301,.83);
        rect(-448,-241,67,43,'#182435',4);
        if(count)print(num(index),-414,-219,49,36,28,'#ffffff');
        head(-355,-195,738,139,67,'#182435','left');
        rect(-450,-100,898,3,'#182435');
        rect(-386,-98,2,469,'#e78772a1');
        const w=corner?734:885;
        if(count)rect(-378,-96+(index+.5)*330/count,(w-80)*ease(age*4),23,'#ffe342');
        rows(-445,-96,w,330,'#182435','#1646b4');
      },-.019);
    }else if(key==='world'||key==='ticker'){
      const news=key==='world',paper=news?'#f9fafc':'#111d31';
      const ink=news?'#10131a':'#ffffff',accent=news?'#bb1018':'#ff9d2e';
      const w=right-65;
      rect(55,57,w+15,515,'#00000055');
      rect(55,57,w+15,151,accent);
      rect(55,208,w+15,294,paper);
      head(93,133,w-63,139,68,news?'#ffffff':'#111d31','left');
      if(count){
        const h=282/count;
        rect(55,214+index*h,11,h,accent);
        rows(89,214,w-56,282,ink,accent);
      }
      broadcastBar(502,u*seconds);
      rect(55,556,w+15,6,news?'#aa1325':'#4a2981');
      rect(55,556,(w+15)*u,6,news?'#f88775':'#ff9d2e');
    }
    c.restore();
  }
  window.avatarAnimation={seek};seek(0);
}
