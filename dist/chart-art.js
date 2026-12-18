import {graphicValue} from './presentation-options.js';

// One painter for the editor and export. The model contains values, never
// executable snippets. All time is absolute, including when seeking backwards.
export function paintChart(ctx,graphic,style,seconds,t,slots,scene){
  const times=chartBeats({text:scene?.text,captionTrack:scene?.captionTrack,graphic:{...graphic,chartVersion:1}},seconds);
  draw(ctx,graphic,style,seconds,t,slots,times,graphicValue);
}

// Match the first spoken label, with the compact script as a fallback when
// cue boundaries split a phrase. A paraphrased label must not delay the last
// option until the speaker is already describing the result.
export function chartBeats(scene,seconds){
  const g=scene.graphic;
  if(g?.chartVersion!==1)return;
  const compact=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
  const speech=compact(scene.text),n=g.items.length;
  const cues=(scene.captionTrack?.cues||[]).map(c=>({...c,text:compact(c.text)}));
  const merge=g.kind==='branch'&&g.summary;
  const first=merge ? .12+.07*(4-n) : .055,latest=merge ? .47 : .57;
  const gap=Math.min(.12,(latest-.09)/n);
  let last=-gap;
  return g.items.map((item,i)=>{
    const label=compact(item.label);
    const cue=label&&cues.find(c=>c.text.includes(label));
    const hit=cue?(cue.start+(cue.end-cue.start)*cue.text.indexOf(label)/cue.text.length)/1000
      :label&&speech.includes(label)?seconds*speech.indexOf(label)/speech.length:NaN;
    const at=Number.isFinite(hit)?(hit-.12)/seconds:first+(latest-first)*i/Math.max(1,n-1);
    last=Math.min(latest-(n-1-i)*gap,Math.max(at,last+gap));
    return last*seconds;
  });
}

export function chartPage(graphic,style,seconds,{still=false,slots,times}={}){
  times??=chartBeats({graphic:{...graphic,chartVersion:1}},seconds);
  const height=slots?Math.max(90,Math.ceil(Math.max(...slots.map(s=>s.y+s.h))/2)*2):720;
  const data=JSON.stringify([still?{...graphic,animation:'still'}:graphic,style,seconds,slots,times]).replaceAll('<','\\u003c');
  const html='<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>'+
    '<canvas width="1280" height="'+height+'"></canvas><script>{'+
    'const ctx=document.querySelector("canvas").getContext("2d"),[g,style,seconds,slots,times]='+data+';'+
    'const draw='+draw.toString()+',value='+graphicValue.toString()+';'+
    'window.avatarAnimation={seek(t){draw(ctx,g,style,seconds,t,slots,times,value)}};window.avatarAnimation.seek(0);}</script>';
  return {height,html};
}

function draw(c,g,theme,seconds,t,slots,times,display){
  const {kind,title='',summary='',items=[]}=g;
  c.clearRect(0,0,c.canvas.width,c.canvas.height);
  if(!items.length||!theme)return;
  const {key,colors:[paper,ink,accent]}=theme;
  const is=(...styles)=>styles.includes(key);
  const {PI,sin,cos,min,max}=Math,tau=PI*2;
  const clamp=n=>max(0,min(1,n)),ease=n=>1-(1-clamp(n))**3;
  // Subtle steps for pixel art, short punch-ins for sports/broadcast,
  // measured unfurling for editorial and paper styles.
  const still=g.animation==='still';
  const tick=still?seconds:is('arcade')?Math.floor(t*15)/15:t;
  const pace=min(seconds*.18,is('speed','neon','signal')?.28:is('quiet','ink','press')?.68:.45);
  const n=items.length,amount=items.map(i=>max(0,Number(i.value)||0));
  const peak=max(...amount)||1,total=amount.reduce((a,b)=>a+b,0)||1;
  const results=items.map(i=>display(i,g.unit));
  const start=i=>times[i];
  const open=i=>still?1:ease((tick-start(i))/max(.025,min(pace,seconds*.12)));
  // Reserve the last third for reading. Merging a decision needs a beat of
  // its own; keep the result visible through the entire closing sentence.
  const resultAt=max(seconds*.3,start(n-1)+seconds*(kind==='branch' ? .085 : .04));
  const result=still?1:ease((tick-resultAt)/min(pace,seconds*.09));
  const head=still?1:ease(tick/pace);
  const current=still?-1:items.reduce((last,_,i)=>tick>=start(i)?i:last,-1);
  const label=i=>String(i+1).padStart(2,'0');
  const mono='Consolas,"Microsoft YaHei UI",monospace';
  const serif='Georgia,"Songti SC",SimSun,serif';
  const sans='"Segoe UI","Microsoft YaHei UI","PingFang SC",sans-serif';
  const face=theme.font||(is('ink','quiet','press')?serif:is('neon','arcade')?mono:sans);
  const heavy=is('quiet','ink','lab')?650:900;
  const secondary=({folio:'#365cf1',orbit:'#e891f8',neon:'#ff2879',pulse:'#bb88ff',glass:'#4767bd',
    signal:'#ffabcc',build:'#0066d3',toy:'#6545e6',arcade:'#ffd742',ticker:'#66e0ff',insight:'#166bbf',
    editorial:'#ceb6ff',evergreen:'#f8d698',world:'#ffb438',quiet:'#87734a',ink:'#5d8468',press:'#266868',
    stage:'#ffbe47',rush:'#ffcc57',wild:'#66dabb',speed:'#9cd7ee',lab:'#009473'})[key]||ink;
  const mix=(a,b,q)=>'#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-q)+
    q*parseInt(b.slice(i,i+2),16)).toString(16).padStart(2,'0')).join('');
  const luma=color=>[1,3,5].reduce((l,i,j)=>{const u=parseInt(color.slice(i,i+2),16)/255;
    return l+[.2126,.7152,.0722][j]*(u<=.04045?u/12.92:((u+.055)/1.055)**2.4)},0);
  const contrast=(a,b)=>(max(luma(a),luma(b))+.05)/(min(luma(a),luma(b))+.05);
  const on=bg=>contrast(bg,paper)>=4.5?paper:contrast(bg,ink)>=4.5?ink:luma(bg)>.18?'#101012':'#ffffff';
  const tint=contrast(accent,paper)>=4.5?accent:mix(accent,ink,.62);
  const quiet=mix(paper,ink,.75),soft=mix(paper,ink,.12),rule=mix(paper,ink,.36);
  const palette=[accent,secondary===ink?mix(accent,ink,.53):secondary,ink,is('neon')?'#b88dff':mix(ink,paper,.48)];
  const arcade=is('arcade'),news=is('world','ticker'),cut=is('neon','speed','rush','signal');
  const radius=theme.radius??(is('glass','orbit','toy','pulse')?28:is('editorial','lab','evergreen')?12:0);
  const local=(fn)=>{c.save();fn();c.restore()};
  const fade=(q,fn)=>{if(q>0)local(()=>{c.globalAlpha*=clamp(q);fn()})};
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)};
  const path=(points,color,width=0)=>{
    c.beginPath();for(const [x,y] of points)c.lineTo(x,y);
    if(width){c.lineWidth=width;c.strokeStyle=color;c.stroke()}
    else{c.closePath();c.fillStyle=color;c.fill()}
  };
  const line=(x,y,X,Y,color,width=3)=>path([[x,y],[X,Y]],color,width);
  const arc=(x,y,r,color,width,from=0,to=tau)=>{
    if(to<=from)return;
    c.beginPath();c.arc(x,y,r,from,to);c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  const dot=(x,y,r,color)=>{
    if(arcade){rect(x-r,y-r,r*2,r*2,color);return}
    c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();
  };
  const grad=(x,y,X,Y,...colors)=>{
    const g=c.createLinearGradient(x,y,X,Y);
    colors.forEach((value,i)=>g.addColorStop(i/(colors.length-1),value));return g;
  };
  function plate(x,y,w,h,color,r=radius){
    const notch=min(22,w*.092,h*.2);
    if(cut)path([[x+notch,y],[x+w,y],[x+w,y+h-notch],[x+w-notch,y+h],[x,y+h],[x,y+notch]],color);
    else if(arcade){
      const a=min(9,notch);rect(x+a,y,w-2*a,h,color);rect(x,y+a,w,h-2*a,color);
    }else{
      c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
    }
  }
  function text(s,x,y,w,h,size,color=ink,align='center',font=face,weight=heavy){
    if(!s||w<=0||h<=0)return;
    const tokens=String(s).match(/[a-zA-Z0-9.,%$€+\-:/]+|./gu)||[];
    const wrap=px=>{
      c.font=(is('rush','speed')?'italic ':'')+weight+' '+px+'px '+font;
      if(c.measureText(s).width<=w)return [s];
      let part='';const rows=[];
      function append(a){
        if(part&&c.measureText(part+a).width>w){rows.push(part.trim());part=''}
        part+=part?a:a.trimStart();
      }
      for(const a of tokens){
        if(a.length>1&&c.measureText(a).width>w)for(const char of a)append(char);
        else append(a);
      }
      if(part)rows.push(part);return rows;
    };
    let lo=3,hi=Math.floor(min(size,h/1.18)),px=3;
    while(lo<=hi){const m=(lo+hi)>>1;
      if(wrap(m).length*m*1.18<=h){px=m;lo=m+1}else hi=m-1;
    }
    const rows=wrap(px),step=min(px*1.18,h/rows.length);
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';
    const u=align==='left'?x:align==='right'?x+w:x+w/2;
    rows.forEach((row,i)=>c.fillText(row,u,y+h/2+(i-(rows.length-1)/2)*step-px*.045,w));
  }

  // A small visual vocabulary, independent of the script and the look.
  // A neutral compositional mark is safer than guessing an unfamiliar noun.
  // Paths use a 100-unit square; the same artwork can be printed or engraved.
  const glyphs=[
    [/时间|改到|几点|时段|延期|\d[:：]\d|time\b|clock|resched/i,
      'M0 -39A39 39 0 1 1 -.1 -39Z M0 -23V0L18 11 M-29 0h1M29 0h-1M0 29v-1'],
    [/餐厅|地点|位置|出发|门店|地址|场地|place|location|venue|restaurant|map\b/i,
      'M0 43C-9 32 -34 8 -34 -11A34 34 0 0 1 34 -11C34 8 9 32 0 43Z M0 -24A13 13 0 1 1 -.1 -24Z'],
    [/查|信息|搜索|调研|搜集|探索|观察|scan|research|find|search|discover|explore/i,
      'M-9 -39A30 30 0 1 1 -9.1 -39Z M14 13L39 38 M19 14L42 36 M-25 -10Q-24 -22 -12 -25'],
    [/预算|成本|计算|计费|费用|budget|cost|calculat/i,
      'M-27 -40H27Q32 -40 32 -35V35Q32 40 27 40H-27Q-32 40 -32 35V-35Q-32 -40 -27 -40Z M-18 -26H18V-11H-18Z M-17 5h1M0 5h1M17 5h1M-17 21h1M0 21h1M17 21h1'],
    [/价格|定价|折扣|售价|折价|price|discount|pric[iy]ng/i,
      'M-40 -34V-5L4 39L41 2L-2 -41H-34Q-40 -41 -40 -34Z M-21 -26a5 5 0 1 1 -.1 0 M-3 11L15 -7'],
    [/错误|风险|审核|安全|防护|error|risk|protect|review|verify|audit|security/i,
      'M0 -42Q17 -30 35 -29V-4Q34 25 0 42Q-34 25 -35 -4V-29Q-17 -30 0 -42Z M-15 -2L-4 10L16 -11'],
    [/订座|座位|日期|约定|日历|预订|预定|booking|reserve|reservation|calendar|schedule/i,
      'M-37 -27H37V36H-37Z M-37 -7H37 M-20 -38V-18 M20 -38V-18 M-14 13l10 10 18 -17'],
    [/订单|下单|购物|购买|order|shop|buy|purchase|cart\b/i,
      'M-31 -16H31L38 37H-38Z M-16 -5V-23A16 16 0 0 1 16 -23V-5 M-9 13L-2 20L12 6'],
    [/通知|消息|提醒|公告|alert|notif|remind|ring\b|announce/i,
      'M-36 22C-19 5 -36 -26 0 -29C36 -26 19 5 36 22Z M0 -30V-39 M-8 34Q0 43 8 34'],
    [/同步|循环|更新|刷新|重试|sync|update|loop|refresh|retry/i,
      'M-36 -6C-31 -38 10 -49 32 -17L34 -34M32 -17H15 M36 6C31 38 -10 49 -32 17L-34 34M-32 17H-15'],
    [/问|沟通|对话|反馈|chat|ask|talk|feedback|question/i,
      'M-23 -32H23Q40 -32 40 -15V9Q40 25 23 25H-5L-25 39V24Q-40 22 -40 9V-15Q-40 -32 -23 -32Z M-18 -4h1M0 -4h1M18 -4h1'],
    [/确认|核对|完成|成功|验收|check|confirm|done|finish|approve/i,
      'M0 -39A39 39 0 1 1 -.1 -39Z M-19 -1L-4 14L21 -12'],
    [/拆|任务|清单|分类|task|decompos|breakdown|list\b/i,
      'M-33 -26h2 M-33 0h2 M-33 26h2 M-13 -26H33 M-13 0H33 M-13 26H33'],
    [/调整|配置|设置|修订|优化|tune|adjust|config|setting|optimiz/i,
      'M-37 -22H-18M-2 -22H37M-18 -29H-2V-15H-18Z M-37 2H8M24 2H37M8 -5H24V9H8Z M-37 27H-24M-8 27H37M-24 20H-8V34H-24Z'],
  ];
  function mark(i,x,y,r,color,weight=8){
    const geometry=glyphs.find(([term])=>term.test(items[i].label));
    local(()=>{
      c.translate(x,y);c.scale(r/50,r/50);
      c.lineCap=c.lineJoin='round';c.lineWidth=weight;c.strokeStyle=color;
      if(geometry){c.stroke(new Path2D(geometry[1]));return}
      const sides=3+i%4;
      for(let j=0;j<sides;j++){
        c.rotate(tau/sides);arc(0,-18,19,color,6);
      }
    });
  }
  function curves(d,color,w=0){
    const shape=new Path2D(d);
    if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke(shape)}
    else{c.fillStyle=color;c.fill(shape)}
  }
  function wash(x,y,r,from,to){
    const a=c.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,from);a.addColorStop(1,to);return a;
  }
  // Continuous textures are independent of frame number. A seek never moves the grain.
  function tear(x,y,w,slant,depth){
    return Array.from({length:115},(_,i)=>[x+i*w/114,
      y+slant*i/114+depth*(sin(i*2.31)+cos(i*5.86)*.7+sin(i*61.32)*.38)]);
  }
  function glassSky(){
    rect(0,0,1280,720,grad(0,0,60,720,'#fbfffe','#d9fcf6','#71ded3','#dffaf4'));
    rect(0,0,1280,720,wash(1120,290,550,'#64d7cead','#7cead300'));
    for(const [d,top,base,shade] of [
      ['M-40 85C500 105 514 651 1330 394',160,600,'#38c6d6'],
      ['M-50 473C571 695 780 115 1340 137',190,600,'#15cbb6'],
      ['M-40 523C520 334 940 635 1335 425',440,720,'#45bcbc'],
      ['M-40 528C498 812 927 400 1340 552',490,760,'#3cd7ba']]){
      local(()=>{
        c.shadowColor='#08617a43';c.shadowOffsetY=-7;c.shadowBlur=20;
        curves(d+'V840H-40Z',grad(545,top,661,base,shade+'d2','#bffef1be','#fafefbd2'));
      });
      curves(d,grad(10,0,1280,0,'#feffffdb','#ffffffb0','#fbffff35','#ffffffec'),4);
    }
  }
  function inkHills(){
    // Four layered washes with a feathered ridge, broken reflections and mist.
    rect(0,0,1280,720,grad(0,0,64,720,'#f7f2df','#faf9ed','#eff1e8','#d5e1d9'));
    dot(1066,107,60,grad(1040,64,1066,162,'#c1442e','#eeb794'));
    for(let j=0;j<5;j++){
      const pts=[];
      for(let x=0;x<=1280;x+=3.2){
        const u=x*.009+j*5.32;
        const edge=(Math.abs(x-640)/640)**3;
        const height=122+68*sin(u)+44*sin(u*2.2)+22*cos(u*7.4)+8*sin(u*26)+4*sin(u*87);
        const y=508+j*50-(edge+.2)*height-65*edge+5*sin(u*213);
        pts.push([x,y]);
      }
      path([...pts,[1280,720],[0,720]],grad(0,295+j*44,0,568+j*45,
        ['#93aba183','#6d8d84b0','#355a56cc','#223b37ed','#152520'][j],'#dce9e160'));
      for(let k=1;k<pts.length;k+=2){
        const [x,y]=pts[k];line(x,y,x-5,y+7+21*(1+sin(k*.76)),ink+'0a',1+k%5);
      }
    }
    for(let i=0;i<5;i++)local(()=>{
      c.translate(989+i*31,65+sin(i*4)*17);c.rotate(-.22+i*.05);
      curves('M-11 -4Q-4 -4 0 1Q4 -4 10 -4L0 4Z',ink+'bb');
    });
  }
  function papercut(){
    // A contour cut from a folded sheet, repeated as a partial rosette.
    for(const [x,y,r,spin] of [[1259,-41,330,.55],[-20,770,351,-.8]]){
      local(()=>{
        c.translate(x,y);c.scale(r/240,r/240);c.rotate(spin);
        for(let i=0;i<20;i++){
          c.rotate(PI/10);
          curves('M0 -52Q-46 -130 0 -240Q43 -136 0 -52Z M0 -74Q20 -130 0 -219Q-20 -128 0 -74Z',ink+'20');
          curves('M0 -49Q-9 -98 0 -188Q7 -108 0 -49Z',accent+'32');
          dot(0,-251,3,secondary);
        }
        arc(0,0,274,accent+'66',1.5);arc(0,0,268,ink+'2a',1);
      });
    }
  }

  // These motifs appear in the margins or behind geometry, never as mock
  // content or numbers. Keep the bottom caption band optically quiet.
  function backdrop(){
    rect(0,0,1280,720,paper);
    if(is('folio','insight','press','ink','quiet')){
      if(is('ink'))inkHills();
      if(is('folio')){
        const paperEdge=tear(0,604,1280,-56,4);
        path([...paperEdge,[1280,720],[0,720]],secondary);
        path([...tear(0,607,1280,-5,3.8),[1280,720],[0,720]],ink);
        path([...tear(0,638,1280,103,3),[1280,720],[0,720]],accent);
        path([[0,0],[210,0],[104,53],[0,64]],ink);
        path([[1150,0],[1280,0],[1280,180],[1232,151]],secondary);
        for(let x=0;x<11;x++)for(let y=0;y<11;y++){
          dot(1171+x*12,y*13,3.7*(1-y/12),ink+'c9');
          dot(9+x*11,560+y*11,2.5*(1-x/12),ink+'8f');
        }
      }
      for(let i=0;i<2200;i++){
        const x=(i*379)%1280,y=(i*107+Math.floor(i/7)*69+i*i*17)%720;
        rect(x,y,1+i%3,1.25,ink+'12');
      }
      if(is('folio')){
        rect(40,0,76,21,accent);
      }else if(is('quiet')){
        rect(0,0,1280,12,accent);rect(58,42,42,77,accent);
        line(58,140,1222,140,rule,1);line(58,565,1222,565,rule,1);
      }else if(is('ink')){
        rect(62,47,40,57,accent);rect(65,50,34,51,paper);
        curves('M69 54H96V97H69Z M74 58V90H78V79H92V74H78V68H91V58Z',accent);
        line(88,80,88,99,paper,4);
      }else if(is('press')){
        local(()=>{c.beginPath();c.rect(0,0,1280,137);c.clip();arc(1164,71,118,accent,57)});
        line(56,137,1224,137,ink,2);rect(66,11,92,6,accent);
      }else{
        path([[38,116],[513,100],[545,124],[56,130]],'#ffda5e');
        arc(1100,83,32,accent,4);line(1119,107,1162,132,accent,4);
      }
    }else if(is('neon','editorial','orbit','arcade','ticker','lab')){
      if(is('ticker'))rect(0,0,1280,720,grad(0,0,258,675,'#061022','#182e47','#0b1e33','#030e1e'));
      if(is('neon')){
        rect(0,0,1280,720,wash(760,265,562,'#00908444','#05233000'));
        rect(0,0,1280,720,wash(60,47,413,'#bd095739','#a7022500'));
        for(let i=0;i<11;i++)line(0,563+1.7*i*i,1280,563+1.7*i*i,ink+'16',1);
        for(let i=-14;i<=14;i++)line(640+i*53,563,640+i*186,720,ink+'17',1.5);
      }
      const d=is('arcade')?30:48,grid=ink+'0c';
      for(let i=0;i<1280;i+=d)rect(i,0,1,570,grid);
      for(let i=0;i<570;i+=d)rect(0,i,1280,1,grid);
      if(is('neon')){
        path([[0,0],[812,0],[781,14],[301,14],[284,31],[0,31]],accent);
        path([[0,0],[295,0],[270,21],[0,21]],secondary);
        path([[40,149],[890,149],[909,130],[1243,130]],ink,2);
        for(let i=0;i<18;i++)rect(991+i*14,91,3+(i*7)%8,21,i<7?accent:ink);
        rect(1255,157,12,185,secondary);rect(1255,350,12,114,ink);
      }else if(arcade){
        for(let i=0;i<43;i++)rect(i*30,0,29,12,i%3?ink:secondary);
        for(let i=0;i<5;i++)dot(1160+i*19,108,6,i<3?accent:ink);
      }else if(is('orbit')){
        const halo=c.createRadialGradient(917,121,7,917,121,514);
        halo.addColorStop(0,'#7732ff55');halo.addColorStop(1,'#33207000');rect(0,0,1280,620,halo);
        for(let i=0;i<4;i++)arc(620,1300,1210+i*13,secondary+'53',1.3);
        dot(1010,142,8,accent);
      }else if(is('lab')){
        for(let i=0;i<5;i++)dot(70+i*26,14,6,i===0?accent:rule);
        line(53,135,1227,135,rule,1.4);
      }else if(!news){
        for(let i=0;i<3;i++)arc(1160,83,20+i*17,i===1?secondary:accent,2,PI*.75,PI*2.1);
        rect(58,15,99,3,accent);line(59,142,1221,142,rule,1);
      }
    }else if(is('glass')){
      glassSky();
    }else if(is('world')){
      for(let i=0;i<7;i++)arc(1070,-84,245+i*70,ink+'12',16);
    }else if(is('toy','build')){
      for(let i=0;i<2;i++){
        const x=1050+120*i,y=85;
        dot(x+6,y+8,42,ink);dot(x,y,42,i?secondary:accent);dot(x-12,y-12,10,'#ffffffa0');
      }
      if(is('build'))for(let i=0;i<33;i++)dot(i*40,595,13,ink+'18');
    }else if(is('stage')){
      rect(0,0,1280,575,grad(0,0,0,585,'#831411','#320709',paper));
      for(let i=0;i<7;i++)path([[i*210,0],[i*210+50,0],[i*210+280,576],[i*210-102,576]],ink+'05');
    }else if(is('wild')){
      rect(28,29,8,529,accent);rect(28,29,87,7,accent);rect(28,551,87,7,accent);
      for(let i=0;i<21;i++)rect(1211,157+18*i,i%5?15:34,2,rule);
    }else if(is('evergreen')){
      rect(0,0,1280,720,grad(0,0,87,720,'#004931','#006241','#006241','#004531'));
      papercut();
    }else if(is('pulse')){
      for(let i=0;i<61;i++){
        const h=12+34*(1+sin(i*.28+tick));rect(906+i*6,110-h,4,h,i<33?secondary:accent);
      }
    }else if(cut){
      for(let i=0;i<9;i++){
        const x=991+37*i;path([[x,0],[x+19,0],[x-54,129],[x-73,129]],i<4?accent:ink+'4a');
      }
      path([[0,0],[170,0],[120,122],[0,122]],ink+'12');
    }
    if(news){
      const strip=is('ticker')?accent:ink;
      rect(0,28,290,91,strip);
      text(is('world')?'BBA NEWS':'BubuAvatar',22,28,258,91,44,paper,'left');
      rect(0,131,1280,3,strip);rect(0,135,1280,5,ink+'2b');
      const crawl=items.map((i,j)=>[i.label,results[j]].filter(Boolean).join('  ')).join('     /     ');
      local(()=>{
        c.beginPath();c.rect(0,557,1280,46);c.clip();rect(0,557,1280,46,ink);
        c.font='700 26px '+sans;c.textAlign='left';c.textBaseline='middle';c.fillStyle=paper;
        const width=c.measureText(crawl).width+76;
        for(let x=36-(still?0:tick*50%width);x<1280;x+=width)c.fillText(crawl,x,577);
      });
    }
  }

  function tile(x,y,w,h,color){
    if(is('toy','build','folio','arcade'))plate(x+5,y+6,w,h,ink);
    else if(is('glass')){
      local(()=>{c.shadowBlur=15;c.shadowColor='#1888823b';c.shadowOffsetY=7;plate(x,y,w,h,color)});
      plate(x-2,y-2,w+4,h+4,'#ffffffb8');
    }
    plate(x,y,w,h,color);
    if(is('glass'))plate(x+5,y+4,w-10,12,grad(x,y,x+w,y,'#ffffff9a','#ffffff16'),6);
    if(is('neon')){
      rect(x+w-45,y+h-5,19,5,secondary);
      for(let i=0;i<4;i++)rect(x+22+6*i,y+4,3.5,6,on(color));
      path([[x+2,y+h-28],[x+2,y+h-2],[x+34,y+h-2]],on(color),3);
    }
    if(is('insight','folio'))local(()=>{
      c.translate(x+w/2,y);c.rotate(.062);
      rect(-w*.2,-10,w*.4,19,is('folio')?'#eae2c3e0':'#ffc432cc');
      for(let i=0;i<8;i++)rect(-w*.19+i*w*.053,-10,1,19,ink+'20');
    });
    if(is('build'))for(const u of [.26,.74])rect(x+w*u-16,y-9,32,9,color);
  }
  function itemText(i,x,y,w,h,size,color=ink,compact=false,align='center'){
    const labelText=items[i].label;
    if(!results[i])text(labelText,x,y,w,h,size,color,align);
    else{
      text(labelText,x,y,w,h*.5,size*.83,color,align,face,650);
      text(results[i],x,y+h*.5,w,h*.5,size*(compact?1:1.18),color,align);
    }
  }
  function arrow(x,y,angle,size,color){
    local(()=>{c.translate(x,y);c.rotate(angle);path([[0,0],[-size,-size*.65],[-size,size*.65]],color)});
  }
  const y0=summary&&kind!=='branch'?323:348;
  function distribution(){
    const top=152,bottom=summary?490:549,H=bottom-top,mid=top+H/2;
    const neon=is('neon'),market=is('ticker'),lit=is('neon','orbit','pulse');
    const print=is('quiet','press','ink'),note=is('insight','folio');
    const sculpt=is('toy','build','glass','stage');
    const dial=neon||market||arcade||is('lab','wild','orbit');
    const figures=theme.font||(neon||market?'"Bahnschrift","Arial Narrow",'+sans:face);
    const strong=neon?'#edffff':ink;
    const active=i=>i===(still?(kind==='line'?n-1:amount.indexOf(peak)):current);
    if(is('ink'))for(const x of [200,1078]){
      const y=bottom-125;
      const mist=c.createRadialGradient(x,y,28,x,y,125);
      mist.addColorStop(0,paper+'eb');mist.addColorStop(1,paper+'00');
      rect(x-125,y-125,250,250,mist);
    }
    // Set the unit on the same baseline, retaining the source's exact digits,
    // sign placement and spacing. Long figures share the normal wrap fallback.
    function value(i,x,y,w,h,size,color,align='center'){
      const s=results[i],digits=String(items[i].value),at=s.indexOf(digits);
      const part=[s.slice(0,at),digits,s.slice(at+digits.length)];
      local(()=>{
        const px=min(size,h*.88),sizes=[px*.62,px,px*.62];
        const widths=part.map((v,j)=>{
          c.font=heavy+' '+sizes[j]+'px '+figures;
          return c.measureText(v).width;
        });
        const run=widths.reduce((a,b)=>a+b,0),k=min(1,w/run);
        if(at<0||k<.66)return text(s,x,y-h/2,w,h,size,color,align,figures);
        const left=x+(w-k*run)*(align==='left'?0:align==='right'?1:.5);
        c.translate(left,y+px*k*.34);
        c.scale(k,k);
        if(neon)c.transform(1,0,-.08,1,-px*.03,0);
        c.fillStyle=color;c.textBaseline='alphabetic';c.textAlign='left';
        part.forEach((v,j)=>{
          c.font=(is('rush','speed')?'italic ':'')+heavy+' '+sizes[j]+'px '+figures;
          if(v)c.fillText(v,0,0);
          c.translate(widths[j],0);
        });
      });
    }
    function graduations(x,y,r,a,sweep,color){
      const count=dial?100:20;
      for(let k=0;k<=count;k++){
        const u=a+sweep*k/count,major=k%(count/10)===0;
        const R=r+(major?10:4);
        line(x+r*cos(u),y+r*sin(u),x+R*cos(u),y+R*sin(u),
          color+(major?'bd':'6b'),major?2:1);
      }
    }
    // A shared material for the donut slices and progress instruments.
    // Keep square arc ends: caps must not visually inflate tiny values.
    function band(x,y,r,w,color,a,b,hi){
      if(b<=a)return;
      const shade=mix(color,paper,.28);
      if(lit||sculpt){
        arc(x,y+3,r,shade+'5a',w+4,a,b);
        if(lit)arc(x,y,r,color+'19',w+12,a,b);
        arc(x,y,r,grad(x-r,y-r,x+r,y+r,mix(color,'#ffffff',.35),color,shade),w,a,b);
        arc(x,y,r+w/2-1.5,mix(color,'#ffffff',.6),2,a,b);
        arc(x,y,r-w/2+2,color,3,a,b);
      }else{
        if(note)arc(x+4,y+5,r,ink,w,a,b);
        arc(x,y,r,color,w,a,b);
      }
      if(hi||neon)arc(x,y,r-w/2-6,color,hi?4:1,a,b);
      if(neon||arcade){
        const p=arcade?48:144;
        for(let k=1;k<p;k++){
          const u=a+k*tau/p;
          if(u>=b)break;
          const r1=r-w/2,r2=arcade?r+w/2:r1+9;
          line(x+r1*cos(u),y+r1*sin(u),x+r2*cos(u),y+r2*sin(u),paper+(arcade?'dd':'88'),arcade?3:1);
        }
      }
    }
    if(kind==='bars'){
      const step=min(H/n,136),x=354,width=584,h=min(step*.46,65);
      const yStart=mid-n*step/2;
      if(dial||news){
        for(let k=0;k<=10;k++){
          const X=x+width*k/10;
          line(X,yStart+10,X,yStart+n*step-10,k===0?rule:ink+'24',k===0?2:1);
        }
      }
      items.forEach((item,i)=>{
        const y=yStart+step*(i+.5),q=open(i),hi=active(i);
        const color=hi||still?accent:mix(accent,ink,.44);
        fade(q,()=>{
          text(item.label,78,y-step*.41,246,step*.82,40,strong,'right',face,650);
          if(print||note)line(x,y+h*.5,x+width,y+h*.5,rule,1);
          else plate(x,y-h/2,width,h,ink+'18',min(h/2,radius));
          const a=width*amount[i]/peak*q;
          if(a>0){
            if(sculpt||note)plate(x+3,y-h/2+4,a,h,ink+'62');
            const fill=lit||market||sculpt?
              grad(x,y,x+width,y,mix(color,paper,.39),color,mix(color,'#ffffff',.2)):color;
            plate(x,y-h/2,a,h,fill,min(h/2,a/2,radius));
            if(sculpt)plate(x,y-h/2,a,6,'#ffffff88',3);
            if(arcade||neon||is('rush','speed','pulse','build')){
              const d=is('build')?width/10:arcade?18:11;
              for(let u=d;u<a;u+=d)
                line(x+u,y-h/2,x+u,y+h/2,paper+(neon?'5a':'9a'),arcade?4:2);
            }
            if(a>=3&&(dial||news))line(x+a,y-h/2-4,x+a,y+h/2+4,hi?strong:color,3);
          }
          value(i,970,y,228,step*.8,58,hi?tint:strong,'left');
        });
      });
    }else if(kind==='pie'){
      const x=318,R=H/2-11,w=R*(print?.26:neon?.24:.32),r=R-w/2-20;
      const core=r-w/2-13;
      const parts=amount.map(v=>tau*v/total);
      if(dial){
        graduations(x,mid,R-10,-PI/2,tau,ink);
        arc(x,mid,R-15,rule,1);
      }
      if(neon){
        // The sight, the dial and the key all share a single optical axis.
        for(const s of [-1,1]){
          const t=x+s*(R+9);
          line(t,mid,t+s*33,mid,ink,2);
          line(t+s*20,mid-7,t+s*20,mid+7,ink,2);
          for(const v of [-1,1]){
            const X=x+s*(R+19),Y=mid+v*R*.65;
            path([[X,Y-v*28],[X,Y],[X-s*25,Y+v*25],[X-s*63,Y+v*25]],ink+'84',2);
          }
        }
        const glow=c.createRadialGradient(x,mid,4,x,mid,core);
        glow.addColorStop(0,paper);glow.addColorStop(.86,mix(ink,paper,.90));
        glow.addColorStop(1,mix(ink,paper,.77));
        dot(x,mid,core,glow);arc(x,mid,core,ink+'a6',1.3);
      }
      arc(x,mid,r,soft,w);
      const step=min((H-14)/n,133),startY=mid-step*n/2;
      let angle=-PI/2;
      items.forEach((item,i)=>{
        const y=startY+step*(i+.5),q=open(i),hi=active(i),col=palette[i];
        const size=parts[i],end=angle+size*q;
        fade(q,()=>{
          band(x,mid,r,w,col,angle,end,hi);
          // Put the segment's key on the chart only when it physically fits.
          if(neon&&size*r>48){
            const u=angle+size/2;
            fade((q-.6)*2.5,()=>text(label(i),x+r*cos(u)-18,mid+r*sin(u)-13,36,26,21,on(col),'center',mono));
          }
          const edge=contrast(col,paper)>=4.5?col:mix(col,ink,.62);
          if(neon){
            const a=y-step*.41,b=y+step*.41;
            path([[590,a],[1194,a],[1194,b-15],[1179,b],[570,b],[570,a+20]],
              grad(570,y,1194,y,col+(hi?'34':'17'),paper+'d8',col+(hi?'20':'09')));
            path([[570,a+36],[570,a+20],[590,a],[774,a]],col,hi?3:1.5);
            path([[1194,b-25],[1194,b-15],[1179,b],[1148,b]],col,2);
            path([[586,y-7],[601,y-22],[648,y-22],[648,y+9],[635,y+22],[586,y+22]],col);
            text(label(i),588,y-21,58,42,29,on(col),'center',mono);
            const bar=553*amount[i]/total*q;
            rect(598,b-6,553,2,col+'3b');
            if(bar>0)rect(598,b-7,bar,4,col);
            if(hi&&q<1)rect(590+590*q,a,3,b-a,col+'8a');
          }else{
            if(i)line(568,y-step/2,1194,y-step/2,rule,print?1:1.5);
            if(hi)rect(564,y-step*.40,630,step*.80,grad(564,y,1194,y,col+'28',col+'00'));
            if(note||sculpt)tile(581,y-19,43,38,col);
            else if(cut||news)plate(578,y-22,49,44,col);
            else dot(602,y,18,col);
          }
          const left=neon?678:650;
          text(item.label,left,y-step*.33,948-left,step*.66,42,strong,'left',face,700);
          value(i,960,y,212,step*.65,62,hi||neon?edge:strong,'right');
        });
        angle+=size;
      });
      // Engrave joints at true boundaries. Never carve away a sliver.
      angle=-PI/2;
      parts.forEach((size,i)=>{
        const prev=(i+n-1)%n;
        if(min(parts[prev],size)*r>12)fade(open(i)*open(prev),()=>{
          const u=cos(angle),v=sin(angle),a=r-w/2,b=r+w/2;
          line(x+u*a,mid+v*a,x+u*b,mid+v*b,paper,2.5);
        });
        angle+=size;
      });
      const focus=items.findIndex((_,i)=>active(i));
      if(focus>=0)fade(open(focus),()=>{
        const col=palette[focus],color=contrast(col,paper)>=4.5?col:strong;
        value(focus,x-core*.86,mid-core*.13,core*1.72,core*.82,core*.75,color);
        text(items[focus].label,x-core*.67,mid+core*.25,core*1.34,core*.47,core*.26,strong);
      });
    }else if(kind==='line'){
      // The domain follows the observed range, padded at the low end.
      // A flat series stays flat. No invented readings or interpolated ticks.
      const base=bottom-74,yHigh=top+86,yLow=base-36,low=min(...amount);
      const floor=max(0,min(.72*peak,low-(peak-low)*.13));
      const span=(peak-floor)||1,step=904/(n-1);
      const coords=items.map((_,i)=>[187+step*i,low===peak?(yHigh+yLow)/2:
        yHigh+(peak-amount[i])/span*(yLow-yHigh)]);
      const tone=market?accent:tint,focusInk=on(tone);
      const guide=market?secondary:ink,heavyLine=note||cut?9:print?4:6;
      const trace=[];
      if(market)rect(74,top,1132,base-top,grad(0,top,0,base,paper+'22','#1b518348','#193e6755'));
      for(let i=0;i<=4;i++){
        const y=base-i*(base-top-15)/4;
        local(()=>{
          if(i&&(news||dial))c.setLineDash([5,6]);
          line(74,y,1206,y,i?guide+'39':guide+'95',i?1:2);
        });
        if(dial)for(const x of [74,1196])rect(x,y-1,10,2,guide+'c7');
      }
      coords.forEach(([x,y],i)=>{
        const q=open(i),hi=active(i);
        if(!print&&!note){
          const color=hi?guide+'85':guide+'33';
          line(x,top+14,x,base,color,1);
          rect(x-2,base-2,4,6,guide);
          if(hi)rect(x-39,base,78,4,tone);
        }
        if(q<=0)return;
        const [a,b]=coords[i-1]||coords[i];
        trace.push([a+(x-a)*q,b+(y-b)*q]);
      });
      if(trace.length>1){
        const [X,Y]=trace.at(-1);
        const contour=[...trace,[X,base],[coords[0][0],base]];
        if(!print&&!note){
          path(contour,grad(0,yHigh,0,base,tone+(market?'a6':'71'),tone+'42',tone+'05'));
          if(market||neon||arcade)local(()=>{
            c.clip();
            for(let k=coords[0][0];k<X;k+=arcade?12:6)rect(k,yHigh,arcade?3:1,base-yHigh,paper+'4c');
          });
        }
        local(()=>{
          c.lineJoin='round';c.lineCap='round';
          if(lit||market){
            c.shadowColor=tone;c.shadowBlur=13;path(trace,tone,heavyLine);
            c.shadowBlur=0;path(trace,mix(tone,'#ffffff',.46),heavyLine*.43);
          }else{
            if(note||sculpt)path(trace.map(([x,y])=>[x+3,y+4]),ink+'60',heavyLine+1);
            path(trace,tone,heavyLine);
          }
        });
        if(open(trace.length-1)<1)dot(X,Y,7,tone);
      }
      coords.forEach(([x,y],i)=>fade(i?(open(i)-.74)/.26:open(i),()=>{
        const hi=active(i),height=60,wide=220;
        // Lift a valley label just enough to clear both adjacent segments.
        const climb=max(0,y-(coords[i-1]?.[1]??y),y-(coords[i+1]?.[1]??y));
        c.font=heavy+' 47px '+figures;
        const width=min(wide,max(117,c.measureText(results[i]).width+18));
        const topEdge=y-21-climb*(width/2)/step;
        const center=topEdge-height/2;
        if(topEdge<y-25)line(x,topEdge,x,y-12,guide+'a0',1.5);
        if(hi&&(market||cut||is('world','build'))){
          plate(x-width/2,topEdge-height,width,height,tone,0);
          path([[x-9,topEdge-1],[x,topEdge+8],[x+9,topEdge-1]],tone);
          if(market)rect(x-width/2,topEdge-height,width,2,'#ffe3ae');
          value(i,x-width/2+7,center,width-14,height-3,47,focusInk);
        }else{
          if(hi&&note)path([[x-80,topEdge-19],[x+71,topEdge-21],[x+82,topEdge-2],[x-86,topEdge+1]],'#ffda5e');
          value(i,x-wide/2,center,wide,height,47,hi&&!note?tone:strong);
        }
        if(hi)dot(x,y,21,tone+'3b');
        dot(x,y,hi?14:11,market?ink:tone);
        dot(x,y,hi?10:7,paper);
        if(hi||market)dot(x,y,hi?7:4,tone);
        text(items[i].label,x-116,base+7,232,65,35,hi?tone:market?strong:quiet,'center',face,hi?heavy:650);
      }));
    }else if(kind==='progress'){
      const solo=n===1,step=1138/n,a=PI*.75,sweep=PI*1.5;
      const R=solo?H*.48:min((H-62)*.48,step*.45);
      const w=R*(print?.108:cut?.21:.17),r=R-w/2-17;
      const core=r-w/2-9;
      items.forEach((item,i)=>fade(open(i),()=>{
        const x=solo?327:70+step*(i+.5),y=solo?mid+19:mid-17;
        const hi=active(i),u=a+sweep*clamp(amount[i]/100)*open(i);
        const col=hi||still?accent:mix(accent,ink,.48);
        if(dial||news||is('speed','rush'))graduations(x,y,R-11,a,sweep,hi?tint:ink);
        arc(x,y,r,soft,w,a,a+sweep);
        band(x,y,r,w,col,a,u,hi);
        if((u-a)*r>w*.4){
          const X=x+r*cos(u),Y=y+r*sin(u);
          dot(X,Y,w*.33,on(col));dot(X,Y,w*.16,col);
        }
        value(i,x-core*.97,y,core*1.94,core*1.08,core*.78,hi?tint:strong);
        if(solo){
          rect(590,mid-108,113,8,tint);
          text(item.label,590,mid-85,590,176,77,strong,'left');
        }else text(item.label,x-step*.46,bottom-80,step*.92,74,38,strong);
      }));
    }
  }
  // Plates have depth, but connectors always terminate at a measured perimeter.
  function medallion(x,y,r){
    local(()=>{
      c.translate(x,y);c.scale(r/100,r/100);
      local(()=>{
        c.shadowBlur=22;c.shadowOffsetY=17;c.shadowColor='#006d7459';
        dot(0,0,99,'#cbfff182');
      });
      dot(0,0,100,grad(-54,-100,76,93,'#ffffff','#83c8c4','#cefdf8','#ffffff','#10959f'));
      dot(0,0,96,grad(-35,-96,25,94,'#d6fff8','#a8f7f0','#96e5e4','#69cfcf','#c3ffff'));
      dot(1,0,94,wash(-35,-52,143,'#ffffffbc','#ffffff00'));
      arc(0,0,91,grad(0,-90,10,96,'#ffffffcc','#0c8d963e','#ffffffb0'),4);
      c.lineCap='round';arc(0,1,84,'#ffffffbf',5,3.95,5.03);
      arc(0,0,86,'#dffff8bd',4,.51,1.34);dot(50,-63,4,'#ffffffea');
    });
  }
  function burst(x,y,r,color,points){
    path(Array.from({length:points*2},(_,i)=>{
      const a=PI*i/points,q=i%2?r*.83:r;
      return [x+q*cos(a),y+q*sin(a)];
    }),color);
  }
  function emblem(i,x,y,r,q){
    local(()=>{
      c.translate(x,y+(1-q)*20);
      const k=.71+.29*q;c.scale(k,k);
      const hot=i===current||still&&i===0;
      if(is('glass')){
        medallion(0,0,r);mark(i,0,0,r*.62,'#102c3c',9);
      }else if(is('folio','insight')){
        const color=is('insight')?(hot?accent:ink):[secondary,accent,ink,secondary][i%4];
        c.rotate((i%2?1:-1)*(.109+.21*(1-q)));
        const stamp=(x,y,a,b)=>{
          if(i%3===1)burst(x,y,a,b,17);
          else if(i%3===2)plate(x-a*.88,y-a*.88,a*1.76,a*1.76,b,a*.18);
          else dot(x,y,a,b);
        };
        stamp(5,7,r+7,ink+'95');stamp(0,0,r+7,'#ffffff');stamp(0,0,r,color);
        local(()=>{
          c.beginPath();c.arc(0,0,r*.81,0,tau);c.clip();
          for(let j=-10;j<12;j++)for(let l=0;l<11;l++)dot(j*r/10,l*r/12,l*.22,'#ffffff4d');
        });
        mark(i,0,0,r*.68,'#fffdf3',8.6);
      }else if(is('evergreen')){
        // Two-tone relief, with the drawing cut through the white surface.
        dot(0,0,r,ink);arc(0,0,r+6,accent,1.75);
        arc(0,0,r*.88,paper,1.7);mark(i,0,0,r*.67,paper,8.2);
      }else if(is('neon')){
        const col=hot?accent:ink;
        c.shadowColor=col+'80';c.shadowBlur=18;
        for(let j=0;j<6;j++)arc(0,0,r,col,3,j*PI/3+.02,(j+1)*PI/3-.13);
        mark(i,0,0,r*.69,col,9);
        c.shadowBlur=0;
        for(let j=0;j<48;j++){
          c.rotate(PI/24);rect(-1,-r-11,2,j%6===0?9:4,j<10?secondary:ink+'8c');
        }
        arc(0,0,r-9,col+'4d',2,PI*.18,PI*1.63);
        arc(0,0,r+1,secondary,6,PI*.1,PI*.32);
      }else if(is('ink')){
        for(let j=0;j<16;j++){
          arc(-1+sin(i+j),cos(i+j)*1.7,r-3+j*.43,ink+'51',1+j%3,-1.13-j*.041,4.32+j*.02);
        }
        mark(i,0,0,r*.65,ink,6);
      }else if(is('orbit','pulse','editorial')){
        const col=hot?accent:ink;
        dot(0,0,r*1.45,wash(0,0,r*1.45,accent+'30',accent+'00'));
        arc(0,0,r,grad(-r,-r,r,r,col,secondary,accent),3.5);
        arc(0,0,r+9,accent+'6b',2,.14,PI*.86);dot(r+6,16,5,col);
        mark(i,0,0,r*.72,col);
      }else if(is('press','quiet','lab','wild')){
        if(is('press'))dot(-8,7,r,grad(0,-r,r,r,'#f8e6bf','#c36843'));
        arc(0,0,r,hot?accent:rule,2);
        if(is('wild','lab')){
          for(let j=0;j<4;j++){c.rotate(PI/2);line(0,r-9,0,r+10,accent,2)}
        }
        mark(i,0,0,r*.68,hot?tint:ink,6);
      }else{
        const col=hot?accent:is('build')?(i%2?secondary:ink):arcade?secondary:soft;
        if(is('toy')){
          local(()=>{
            c.shadowBlur=15;c.shadowOffsetY=13;c.shadowColor=ink+'36';
            dot(0,0,r,grad(0,-r,0,r,'#fffcf4',hot?accent:'#cec4fe'));
          });
          dot(-r*.45,-r*.6,r*.1,'#ffffffee');
        }else tile(-r,-r,2*r,2*r,col);
        mark(i,0,0,r*.72,is('toy')?ink:on(col));
      }
    });
  }
  function strokeRoute(d,width,color,q,dash){
    const shape=new Path2D(d);
    local(()=>{
      c.lineCap=c.lineJoin='round';
      if(dash)c.setLineDash(dash);
      if(q<1&&!dash)c.setLineDash([1150*q,1200]);
      c.lineWidth=width;c.strokeStyle=color;c.stroke(shape);
    });
  }
  function connector(x,y,X,Y,q,merge=false){
    const dy=(Y-y)*.47,mid=(Y+y)/2,dx=X-x;
    if(cut||arcade||news){
      const notch=arcade||news?0:min(19,Math.abs(dx)/3)*Math.sign(dx);
      path([[x,y],[x,mid],[X-notch,mid],[X,mid+Math.abs(notch)],[X,Y]],tint,3);
    }else{
      const d='M'+x+' '+y+' C'+x+' '+(y+dy)+' '+X+' '+(Y-dy)+' '+X+' '+Y;
      if(is('glass'))strokeRoute(d,11,'#ffffffa8',q);
      strokeRoute(d,is('folio','insight')?4:3,is('glass')?'#167989':ink,q,is('folio')?[10,10]:null);
    }
    if(!merge){
      if(kind==='branch')arrow(X,Y+1,PI/2,11,tint);
      else dot(X,Y,4,tint);
    }
  }
  function tree(){
    const branch=kind==='branch',wide=n<=2,join=branch&&summary;
    const pitch=min(1152/n,wide?530:366),cy=join?261:283;
    const rad=join?71:80,bottom=cy+rad+19,leg=join?72:95,end=bottom+leg+4;
    const xc=i=>640+(i-(n-1)/2)*pitch;
    const rootY=news||is('neon','quiet','lab','editorial','press')?139:127;
    const color=is('glass')?'#104754':is('neon')?accent:ink;
    fade(head,()=>dot(640,rootY,6,color));
    items.forEach((_,i)=>fade(open(i),()=>{
      const x=xc(i),q=open(i);
      connector(640,rootY,x,cy-rad-20,q);
      if(join)fade(result,()=>connector(x,end,640,474,result,true));
      emblem(i,x,cy,rad,q);
      const width=pitch-24;
      if(is('folio')){
        local(()=>{
          c.translate(x,bottom+leg/2);c.rotate((i%2?1:-1)*.034);
          c.font='900 40px '+face;
          const full=results[i]||c.measureText(items[i].label).width>width-24;
          const w=full?width:min(width,c.measureText(items[i].label).width+42);
          const h=full?leg:60;
          rect(-w/2+5,4-h/2,w,h,accent);
          rect(-w/2,-h/2,w,h,ink);
          itemText(i,8-w/2,2-h/2,w-16,h-4,40,paper);
        });
      }else itemText(i,x-width/2,bottom,width,leg,wide?48:42,ink);
    }));
    if(join)fade(result,()=>{
      dot(640,474,5,color);
      if(is('glass')){
        const w=min(1036,max(502,Array.from(summary).length*44+118));
        local(()=>{
          c.shadowColor='#117b833d';c.shadowBlur=19;c.shadowOffsetY=6;
          plate(640-w/2,484,w,75,'#ffffffda',38);
        });
        plate(642-w/2,486,w-4,71,grad(640,486,640,556,'#c9f9f6','#bdedea','#e7fffccb'),36);
        text(summary,669-w/2,491,w-58,60,40);
      }else takeaway(488,64);
    });
  }
  function hub(){
    // Two levels of undirected spokes. Never imply chronological order.
    const Y=summary?317:345;
    const anchors=n===2?[[300,Y],[980,Y]]:n===3?[[296,Y-82],[296,Y+83],[984,Y]]:
      [[296,Y-82],[296,Y+83],[984,Y-82],[984,Y+83]];
    items.forEach((_,i)=>fade(open(i),()=>{
      const [x,y]=anchors[i],left=x<640;
      line(640,Y,x,y,rule,3);emblem(i,x,y,50,open(i));
      itemText(i,left?52:1051,y-61,180,122,38,ink,false,left?'right':'left');
    }));
    fade(head,()=>{
      if(is('glass'))medallion(640,Y,130);
      else {dot(640,Y,131,ink);arc(640,Y,140,accent,5,0,tau*head)}
      text(title,537,Y-76,206,152,43,is('glass')?ink:paper);
    });
  }
  function sequence(){
    const step=1140/n,rail=summary?322:356;
    if(kind==='timeline'){
      line(70,rail,1210,rail,rule,3);
      for(let i=0;i<n*10;i++)rect(70+i*step/10,rail-4,1,8,rule);
      items.forEach((_,i)=>fade(open(i),()=>{
        const x=70+step*(i+.5),sign=i%2?1:-1,w=min(step*1.65,350,2*(min(x,1280-x)-48));
        if(i)line(x-step+43,rail,x-step+43+(step-86)*open(i),rail,tint,5);
        dot(x,rail,42,paper);
        line(x,rail,x,rail+sign*48,tint,2);emblem(i,x,rail,33,open(i));
        itemText(i,x-w/2,rail+(sign===1?54:-163),w,109,38,ink);
      }));
      return;
    }
    if(is('ink')&&kind==='flow'){
      // A travelling brush on rice paper. Long labels stay horizontal.
      const r=min(102,step*.33),y=rail-8;
      const vertical=items.every((v,i)=>!results[i]&&/^[\u3400-\u9fff]{2,4}$/.test(v.label));
      items.forEach((item,i)=>fade(open(i),()=>{
        const x=70+step*(i+.5),q=open(i),a=-PI*.45;
        if(i){
          const x0=x-step+r+15,x1=x-r-16;
          path([[x0,y],[x1-7,y-3],[x1-7,y+3]],ink);
          arrow(x1,y,0,min(15,(x1-x0)/2),ink);
        }
        local(()=>{
          c.translate(x,y);
          c.rotate(-.72+.48*sin(i*45));
          dot(0,0,r*.97,paper+'ad');
          for(let j=0;j<23;j++){
            const d=sin(j*91+i),sweep=5.93+d*.38;
            const stroke=[];
            for(let k=0;k<=65;k++){
              const u=q*k/65,b=a-sweep*u+j*.005;
              const rad=r*(1+.024*sin(3*b+i))+(d*10+2.5*sin(j*12+b*5))*(1.36-u);
              stroke.push([rad*cos(b),rad*sin(b)]);
            }
            path(stroke,j%3?ink+'56':ink+'a1',.75+j%4);
          }
          for(let j=0;j<10;j++)dot(sin(j*7)*r*.49,-r*.96+cos(7*j)*r*.18,j%3+1,ink+'a0');
        });
        const span=r*1.32;
        if(vertical){
          const letters=Array.from(item.label),size=min(47,span*1.18/letters.length);
          letters.forEach((ch,j)=>text(ch,x-38,y+(j-letters.length/2)*size,76,size,size,ink,'center','KaiTi,STKaiti,'+serif,700));
        }else itemText(i,x-span/2,y-span/2,span,span,38);
        // Serial seal, printed after the ink lands.
        const cx=x+r*.57,cy=y+r*.68;
        rect(cx-3,cy-3,44,44,paper);rect(cx,cy,38,38,accent);
        text(label(i),cx+1,cy+1,36,36,24,paper,'center',serif);
      }));
      return;
    }
    const steps=kind==='steps',r=min(n>4?66:77,step*.32);
    const y=rail-35,xc=i=>70+step*(i+.5);
    if(is('evergreen')){
      // Die-cut cameos strung on an engraved, double-line garland.
      for(const flip of [-1,1]){
        local(()=>{
          c.translate(640,y);c.scale(flip,1);
          for(let a=0;a<4;a++){
            c.rotate(.13);
            curves('M508 42Q540 14 606 -48Q589 16 508 42Z',ink+'39');
          }
        });
      }
    }
    items.forEach((_,i)=>fade(open(i),()=>{
      const q=open(i),x=xc(i),color=is('evergreen')?secondary:tint;
      if(i){
        const a=x-step+r+10,b=x-r-10;
        if(is('evergreen')){
          for(const s of [-1,1]){
            curves('M'+a+' '+y+' Q'+(a+b)/2+' '+(y+s*22)+' '+b+' '+y,accent,1.75);
          }
          const mid=(a+b)/2;
          path([[mid-6,y],[mid,y-6],[mid+6,y],[mid,y+6]],secondary);
        }else{
          const head=min(14,(b-a)*.35);
          line(a,y,b-3,y,rule,steps?2:4);
          if(!steps)arrow(b,y,0,head,color);
        }
      }
      emblem(i,x,y,r,q);
      if(steps){
        const cy=y-r+4,dx=x-r*.69;
        dot(dx,cy,24,paper);dot(dx,cy,20,color);
        text(String(i+1),dx-18,cy-18,36,36,27,on(color),'center',sans);
      }
      const a=y+r+20;
      itemText(i,x-step*.46,a,step*.92,(summary?490:543)-a,n>4?37:43);
    }));
  }
  function showcase(){
    const top=160,bottom=summary?482:540,H=bottom-top,mid=(top+bottom)/2;
    const print=is('press','quiet','ink'),collage=is('folio','insight');
    const glossy=is('glass','orbit','toy'),bold=is('stage','build','toy','arcade');
    // Fit the ink, not the em box. Keep currency, signs and decimals intact;
    // a short unit can take a smaller face on the same typographic baseline.
    const font=px=>(is('rush','speed')?'italic ':'')+heavy+' '+px+'px '+face;
    function metrics(value){
      const match=value.match(/^([\p{Sc}+−-]*\d[\d,.]*)(\s*[%％‰°\p{L}]{1,12})?$/u);
      if(!match)return;
      const [,digits,unit='']=match;
      c.textBaseline='alphabetic';c.textAlign='left';c.font=font(200);
      const a=c.measureText(digits);
      const unitSize=unit.length>3?76:102;
      c.font=font(unitSize);
      const b=c.measureText(unit),gap=unit?7:0;
      const dx=a.width+gap,wide=a.actualBoundingBoxLeft+(unit?dx+b.actualBoundingBoxRight:a.actualBoundingBoxRight);
      const rise=/^[%％‰]$/u.test(unit)?a.actualBoundingBoxAscent-b.actualBoundingBoxAscent:0;
      const up=max(a.actualBoundingBoxAscent,b.actualBoundingBoxAscent+rise);
      const high=up+max(a.actualBoundingBoxDescent,b.actualBoundingBoxDescent-rise);
      return {digits,unit,unitSize,dx,rise,wide,high,up,left:a.actualBoundingBoxLeft};
    }
    const sizes=results.map(metrics);
    function figure(i,x,y,w,h,color,cap=h){
      const box=sizes[i],hero=kind==='number';
      if(!box||w/box.wide<.19){text(results[i],x-w/2,y-h/2,w,h,h*.8,color);return w}
      const {digits,unit,unitSize,dx,rise,wide,high,up,left}=box;
      const scale=min(w/wide,cap/high);
      local(()=>{
        c.textBaseline='alphabetic';c.textAlign='left';
        c.translate(x-wide*scale/2,y-high*scale/2);c.scale(scale,scale);
        c.translate(left,up);
        function stamp(paint,d=0){
          c.fillStyle=paint;c.font=font(200);c.fillText(digits,d,d);
          if(unit){c.font=font(unitSize);c.fillText(unit,dx+d,d-rise)}
        }
        if(hero&&(bold||cut||collage)){
          const depth=is('stage')?10:arcade?6:4;
          const relief=is('neon','arcade')?secondary:mix(accent,paper,.12);
          for(let i=depth;i>=1;i--)stamp(relief,i);
        }
        stamp(hero&&glossy?grad(0,-up,0,0,ink,mix(ink,tint,.75),ink):color);
      });
      return scale*wide;
    }
    if(kind==='number'){
      const q=open(0),y=top+H*.35;
      fade(q,()=>{
        const color=bold||collage||(cut&&!is('neon'))?ink:tint;
        const span=figure(0,640,y+12*(1-q),978,H*.59,color);
        // Two marginal prints resize around the *actual* figure. Neither is
        // a gauge: a percentage and an arbitrary quantity get the same art.
        const space=548-span/2,r=min(space*.43,H*.31);
        for(const side of [-1,1])local(()=>{
          c.translate(640+side*(span/2+space*.54),y);
          c.scale(side*r/100,r/100);
          if(cut||arcade||is('pulse','stage')){
            const tilt=arcade||is('pulse')?0:20;
            for(let i=0;i<7;i++){
              const x=-81+i*25,h=(is('pulse')?52+32*sin(i*2):87-11*i)*q;
              const a=h*tilt/87;
              path([[x+a,-h],[x+a+16,-h],[x-a+16,h],[x-a,h]],i<2?accent:i===2?secondary:rule);
            }
          }else if(collage){
            c.rotate(-.69+side*.16+(1-q)*.5);
            for(let i=0;i<3;i++){
              const l=i===1?89:73;
              path([[4,0],[l,-10],[l-6,13]],i===1?accent:ink);
              c.rotate(.58);
            }
          }else if(print||is('wild','evergreen','editorial')||news){
            const count=is('quiet','wild')?2:7;
            for(let i=0;i<count;i++){
              arc(-19,0,48+i*8,i?rule:accent,i?1.5:5,-1.1,2.2*q-1.1);
            }
            dot(1,0,is('quiet')?5:14,accent);
          }else{
            c.rotate(side*.44+(1-q)*.36);
            for(let i=0;i<3;i++){
              c.scale(1,.51);arc(0,0,93,i===1?accent:rule,i===1?8:2,0,tau*q);
              c.scale(1,1/.51);c.rotate(PI/3);
            }
            const glow=c.createRadialGradient(-10,-13,0,0,0,33);
            glow.addColorStop(0,'#ffffff');glow.addColorStop(.45,accent);glow.addColorStop(1,mix(accent,secondary,.72));
            dot(0,0,32,glow);
          }
        });
        if(collage)path([[494,bottom-13],[793,bottom-20],[786,bottom-9],[486,bottom-4]],accent);
        text(items[0].label,110,top+H*.69,1060,H*.27,54,ink);
      });
    }else if(kind==='compare'){
      // One continuous folded poster. Every alternative owns the same
      // width, including when an optional detail is missing.
      const step=1136/n,slant=print||arcade?0:min(57,step*.102);
      const colors=[ink,accent,secondary===ink?mix(ink,paper,.22):secondary,mix(ink,paper,.78)];
      const seam=(i,k)=>74+i*step+(i>0&&i<n?
        slant*(1-2*k)+(collage?sin(k*193)*5:glossy?sin(k*tau)*13:0):0);
      const intervals=collage?42:glossy?20:1;
      const edge=i=>Array.from({length:intervals+1},(_,j)=>{
        const k=j/intervals;
        return [seam(i,k),top+k*H];
      });
      const w=step-2*max(41,slant+13);
      // Comparable numbers should share a cap height. Let an unusually
      // long entry wrap independently instead of shrinking its neighbours.
      const cap=max(H*.23,min(H*.37,...sizes.filter(Boolean).map(b=>w*b.high/b.wide)));
      items.forEach((item,i)=>{
        const q=open(i),x=74+step*(i+.5),bg=colors[i],fg=on(bg);
        fade(q,()=>{
          c.beginPath();c.roundRect(74,top,1136,H,min(radius,40));c.clip();
          const left=edge(i),right=edge(i+1);
          path([...left,...right.reverse()],bg);c.clip();
          // A screened print runs through the corners, away from the type.
          const shade=mix(bg,fg,.13),faint=mix(bg,fg,.055);
          for(const sign of [-1,1]){
            const u=x+sign*(step*.5-slant),v=mid-sign*H*.52;
            for(let j=0;j<6;j++){
              const r=H*(.14+j*.035);
              if(arcade||cut)line(u-sign*r,v,u,v+sign*r,j?faint:shade,j?5:26);
              else arc(u,v,r,j?faint:shade,j?2:28);
            }
          }
          c.translate(0,16*(1-q));
          if(results[i]){
            text(item.label,x-w/2,top+H*.06,w,H*.32,n===2?54:42,fg,'center',face,700);
            line(x-w*.18,top+H*.428,x+w*.18,top+H*.428,mix(fg,bg,.28),2);
            figure(i,x,top+H*.68,w,H*.37,fg,cap);
          }else{
            // Preserve a short phrase as one line and keep complete English
            // words together when doing so still gives a readable headline.
            const size=n===2?105:78;
            c.font=font(size);
            const fit=s=>w*size/c.measureText(s).width;
            const single=fit(item.label);
            const longest=min(...item.label.split(/\s+/u).map(fit));
            const limit=single>=size*.58?single:longest>=30?longest:size;
            text(item.label,x-w/2,top+H*.11,w,H*.78,min(limit,size),fg);
          }
        });
        if(i)fade(q,()=>{
          path(edge(i),paper,6);
          const u=seam(i,.5),r=n===2?36:25;
          dot(u,mid,r,paper);dot(u,mid,r*.81,ink);
          for(const d of [-.18,.18])line(u+r*(d+.14),mid-r*.38,u+r*(d-.14),mid+r*.38,paper,r*.12);
        });
      });
    }else{
      // The lamp swings on the same absolute beat as the spoken point.
      // Its pivot and the arriving pool of light share a single sightline.
      const x=217,step=min(H/n,166),row=i=>mid+(i-(n-1)/2)*step;
      const focus=max(0,current),q=open(focus),aim=row(focus)-(focus?step*(1-q):0);
      const angle=Math.atan2(aim-mid,426-x),beam=min(step*.44,62);
      fade(open(0),()=>{
        path([[x,mid-14],[424,aim-beam],[1200,aim-beam],[1200,aim+beam],[424,aim+beam],[x,mid+14]],
          grad(x,mid,1198,mid,accent+'ce',accent+'38',accent+'0a'));
        // A low plinth and a two-tone yoke stay fixed as the barrel turns.
        const base=bottom-21;
        plate(x-92,base,184,17,ink,8);
        path([[x-59,base],[x-38,base-17],[x+38,base-17],[x+59,base]],accent);
        rect(x-14,mid,28,base-mid-13,ink);
        rect(x-6,mid,4,base-mid-13,accent);
        c.translate(x,mid);c.rotate(angle);
        const metal=contrast(ink,accent)<2.6?mix(paper,'#101728',.65):ink;
        const chrome=grad(0,-64,0,64,metal,mix(metal,'#ffffff',.34),metal,mix(metal,'#ffffff',.14));
        const enamel=grad(0,-65,0,65,mix(accent,metal,.3),mix(accent,'#ffffff',.4),accent,mix(accent,metal,.42));
        plate(-112,-39,44,78,chrome,16);
        plate(-95,-59,153,118,ink,26);
        plate(-89,-53,145,106,enamel,20);
        for(let k=0;k<5;k++)plate(-74+10*k,-28,5,55,metal,2);
        plate(31,-53,47,106,chrome,7);
        path([[63,-45],[100,-69],[100,69],[63,45]],enamel);
        for(const s of [-1,1])line(64,s*44,101,s*68,ink,5);
        const lens=(rx,ry,color)=>{
          c.beginPath();c.ellipse(103,0,rx,ry,0,0,tau);c.fillStyle=color;c.fill();
        };
        lens(22,72,chrome);lens(16,62,accent);lens(12,55,'#fffef1');
        dot(0,0,28,ink);dot(0,0,18,paper);dot(0,0,12,accent);
        line(-5,5,5,-5,ink,3);
      });
      items.forEach((item,i)=>fade(open(i),()=>{
        const y=row(i),active=i===focus,h=step*.84;
        if(i)line(428,y-step/2,1200,y-step/2,rule,1);
        if(active){
          const r=min(20,step*.2);
          path([[406-r,y],[406,y-r],[406+r,y],[406,y+r]],tint);
          dot(406,y,r*.35,paper);
        }else dot(406,y,5,quiet);
        if(n===1&&results[i]){
          text(item.label,450,top+14,730,H*.29,57,ink,'center',face,700);
          figure(i,816,top+H*.64,728,H*.46,ink);
        }else{
          const size=n===1?92:n===2?62:50;
          text(item.label,448,y-h/2,results[i]?420:740,h,size,ink,'left',face,active?heavy:650);
          if(results[i])text(results[i],887,y-h/2,300,h,size,ink,'right');
        }
      }));
    }
  }

  function headline(){
    const centered=['org','branch'].includes(kind)||is('evergreen','glass','ink');
    const left=news?316:is('quiet','ink')?125:66;
    if(is('folio')){
      c.font='900 76px '+face;
      const w=min(911,c.measureText(title).width+50);
      local(()=>{
        c.translate(640,75);c.rotate(-.024);
        path([[-w*.49,19],[w/2,9],[w*.48,45],[-w/2,39]],'#ffbb22');
        text(title,-w/2,-47,w,94,76,ink);
        burst(-w/2-45,0,39,accent,13);
        curves('M'+(w/2+12)+' 25l45 12m-43 -28l60 -3m-63 -12l50 -26',secondary,6);
      });
    }else if(is('neon')){
      const x=centered?307:61,w=centered?666:893;
      local(()=>{
        c.translate(0,3);c.transform(1,0,-.09,1,0,0);
        for(const [dx,dy,color] of [[-4,2,secondary],[4,-1,ink],[0,0,'#fffefa']]){
          text(title,x+dx,32+dy,w,91,73,color,centered?'center':'left');
        }
      });
    }else if(is('evergreen')){
      text(title,150,27,980,100,76,ink);
      line(408,144,604,144,accent,2);line(676,144,872,144,accent,2);
      burst(640,144,12,secondary,6);
    }else{
      const middle=centered&&!news;
      const w=middle?is('ink')?647:is('pulse')?510:807:news?898:is('pulse')?799:939;
      text(title,middle?640-w/2:left,29,w,96,news?58:73,is('wild')?accent:ink,middle?'center':'left',
        is('ink')?'KaiTi,STKaiti,'+serif:face);
    }
  }
  function takeaway(y,h){
    if(!summary)return;
    c.font='800 36px '+face;
    const w=min(1024,c.measureText(summary).width+60);
    const mid=y+h/2;
    if(is('folio','insight')){
      local(()=>{
        c.translate(640,mid);
        c.rotate(-.012);
        const a=w/2+18;
        curves('M'+(-a)+' -15Q0 -35 '+a+' -26L'+(a-28)+' 26L'+(-a-9)+' 24Z','#ffcf41');
        text(summary,-w/2,-h/2,w,h,36);
      });
    }else if(is('neon')){
      const a=640-w/2-12;
      plate(a,mid-h/2,w+24,h,accent);
      for(let j=0;j<3;j++){
        rect(a-20-j*10,mid-h*.3,5,h*.6,ink);rect(1280-a+12+j*10,mid-h*.3,5,h*.6,ink);
      }
      text(summary,640-w/2,y+2,w,h-4,36,paper);
    }else{
      if(is('evergreen','ink')){
        line(132,mid,640-w/2,mid,rule,1.8);
        line(640+w/2,mid,1148,mid,rule,1.8);
      }
      text(summary,112,y,1056,h,36,is('ink')?accent:is('evergreen')?secondary:ink,'center',face,700);
    }
  }
  function board(){
    backdrop();
    if(kind!=='diagram')fade(.38+.62*head,()=>{
      c.translate(0,9*(1-head));headline();
    });
    if(kind==='org'||kind==='branch')tree();
    else if(kind==='diagram')hub();
    else if(['bars','pie','line','progress'].includes(kind))distribution();
    else if(['flow','timeline','steps'].includes(kind))sequence();
    else showcase();
    if(summary&&kind!=='branch')fade(result,()=>takeaway(498,57));
  }

  // Compact variants use the actual measured callout region. Never draw a
  // connecting line across the speaker. The other side is an indexed key.
  function mini(w,h,focus){
    const step=w/n,mid=h*.5,scale=min(h/96,w/260);
    const point=i=>step*(i+.5);
    const active=i=>i===focus?tint:quiet;
    const weight=max(2,4*scale);
    const node=(x,y,i)=>dot(x,y,i===focus?max(4,7*scale):max(3,5*scale),active(i));
    if(kind==='pie'){
      let a=-PI/2;
      items.forEach((_,i)=>{
        const da=tau*amount[i]/total;
        arc(w/2,mid,min(h,w)*.34,palette[i],min(h,w)*(focus===i?.27:.19),a,a+da*open(i));
        a+=da;
      });
    }else if(kind==='number'){
      text(results[0],2,0,w-4,h,64,tint);
    }else if(kind==='org'||kind==='branch'||kind==='diagram'){
      const base=kind==='branch'?.5:.84;
      const y=h*base;
      if(kind==='diagram'){
        items.forEach((_,i)=>fade(open(i),()=>{
          const a=tau*i/n,x=w*.5+w*.38*cos(a),Y=mid+.36*h*sin(a);
          line(w/2,mid,x,Y,rule,weight);node(x,Y,i);
        }));
        dot(w/2,mid,max(4,scale*9),tint);
      }else{
        const cx=w/2;
        items.forEach((_,i)=>fade(open(i),()=>{
          const x=point(i);
          if(kind==='org')path([[cx,h*.12],[cx,mid],[x,mid],[x,y]],quiet,weight);
          else{
            line(cx,h*.1,x,mid,quiet,weight);
            if(summary)line(x,mid,cx,h*.87,quiet,weight);
          }
          node(x,y,i);
        }));
        dot(cx,h*.1,max(3,6*scale),tint);
        if(kind==='branch'&&summary)dot(cx,h*.87,max(3,6*scale),tint);
      }
    }else if(kind==='steps'){
      // Equal-depth floating treads (not quantitative bars). Each new
      // riser overlaps the previous tread's side, never its index.
      const depth=min(step*.29,h*.16),rise=min(h*.37,step*.7,39),dy=depth*.64;
      const tread=(w-depth)/n;
      items.forEach((_,i)=>fade(open(i),()=>{
        const x=i*tread,b=x+tread*.94;
        const y=h*.95-rise-(h*.87-rise-dy)*i/(n-1)+rise*(1-open(i))*.4;
        const hi=i===focus,paint=hi?accent:is('neon','orbit','folio','press','ink','signal','rush','quiet')?ink:tint;
        const base=is('neon')&&!hi?mix(paper,ink,.14):paint;
        const side=mix(paint,paper,.62);
        path([[b,y],[b+depth,y-dy],[b+depth,y+rise-dy],[b,y+rise]],side);
        local(()=>{
          if(is('neon','orbit')){c.shadowColor=paint;c.shadowBlur=hi?12:5}
          path([[x,y],[x+depth,y-dy],[b+depth,y-dy],[b,y]],mix(paint,'#ffffff',.38));
        });
        rect(x,y,b-x,rise,grad(x,y,x,y+rise,mix(base,paint,.18),base));
        line(x,y,b,y,paint,1.6);
        if(is('neon'))line(x,y+rise,b,y+rise,hi?secondary:ink,1.2);
        if(rise>=12)text(label(i),x+1,y+1,b-x-2,rise-2,26,on(base),'center',mono);
      }));
    }else if(kind==='flow'||kind==='timeline'){
      items.forEach((_,i)=>fade(open(i),()=>{
        const x=point(i),y=mid;
        if(kind==='flow'){
          const k=step*.2,a=step*.4,b=min(25,h*.35);
          path([[x-a,y-b],[x+a-k,y-b],[x+a,y],[x+a-k,y+b],[x-a,y+b],[x-a+k,y]],active(i));
        }else{
          if(i)line(x-step,y,x,y,rule,weight);
          line(x,y,x,y+h*.32*(i%2?1:-1),active(i),2);node(x,y,i);
        }
      }));
    }else if(kind==='progress'){
      items.forEach((_,i)=>{
        const r=min(step,h)*.36,x=point(i);
        arc(x,mid,r,soft,r*.26);
        arc(x,mid,r,active(i),r*.27,-PI/2,tau*clamp(amount[i]/100)*open(i)-PI/2);
      });
    }else if(kind==='line'||kind==='bars'){
      const Y=i=>h*(.89-.74*amount[i]/peak);
      items.forEach((_,i)=>fade(open(i),()=>{
        const x=point(i),y=Y(i);
        if(kind==='line'){
          if(i)line(x-step,Y(i-1),x,y,quiet,weight);node(x,y,i);
        }else rect(x-step*.34,y,step*.68,h*.89-y,active(i));
      }));
      line(0,h*.89,w,h*.89,rule,1);
    }else if(kind==='highlight'){
      // A spotlight indexed to the key. No extra values, scales or bars.
      const r=min(w,h)*.38,x=w/2;
      if(w>h*1.5)for(const sign of [-1,1]){
        const a=x+sign*r*1.23,b=x+sign*w*.47;
        line(a,mid,b,mid,rule,1);
        for(let j=0;j<3;j++){
          const u=b-sign*(j+1)*r*.2;
          path([[u-sign*r*.1,mid-r*.16],[u,mid],[u-sign*r*.1,mid+r*.16]],j?quiet:tint,2);
        }
      }
      arc(x,mid,r*.78,rule,1.5);
      if(is('neon','orbit','lab'))for(let j=0;j<36;j++){
        const a=tau*j/36,d=r*(j%3?1.16:1.24);
        line(x+d*cos(a),mid+d*sin(a),x+r*1.1*cos(a),mid+r*1.1*sin(a),j%3?rule:ink,1.5);
      }
      items.forEach((_,i)=>fade(open(i),()=>{
        const a=tau*i/n-PI/2,b=a+tau/n*open(i);
        if(is('neon','orbit')){c.shadowBlur=9;c.shadowColor=active(i)}
        arc(x,mid,r,active(i),r*(i===focus?.13:.07),a+.046,b-.046);
      }));
      if(focus>=0)fade(open(focus),()=>text(label(focus),x-r*.69,mid-r*.58,r*1.38,r*1.16,52,tint,'center',mono));
      else dot(x,mid,r*.23,tint);
    }else{
      items.forEach((item,i)=>fade(open(i),()=>{
        const x=point(i),a=step*.46;
        path([[x-a+12,3],[x+a,3],[x+a-12,h-3],[x-a,h-3]],i%2?accent:ink);
        text(label(i),x-a+6,6,2*a-12,h-12,27,on(i%2?accent:ink),'center',mono);
      }));
    }
  }
  // A stepped, open-corner instrument housing. The perspective grid sits
  // behind the plot; the only moving trace is the opening scan.
  function terminal(w,h){
    const d=min(w*.07,h*.12);
    const outline=[[1,d],[d,1],[w*.49,1],[w*.49+d*.4,d*.4],[w-d,d*.4],
      [w-1,d*1.4],[w-1,h-d],[w-d,h-1],[d,h-1],[1,h-d],[1,d]];
    path(outline,grad(0,0,w,h,mix(paper,secondary,.13),paper,mix(paper,ink,.13)));
    local(()=>{
      c.clip();
      for(let i=-10;i<=10;i++)line(w*(.5+i*.026),h*.55,w*(.5+i*.13),h,ink+'27',1);
      for(const f of [.55,.574,.61,.67,.75,.86,.98])line(0,h*f,w,h*f,ink+'27',1);
      if(head<1)rect(w*head,0,2,h,ink+'8c');
      c.shadowBlur=6;c.shadowColor=ink;
      path(outline,ink+'be',2.4);
      path([[0,d],[d,0],[w*.32,0]],ink,7);
      path([[w,h-d],[w-d,h],[w*.68,h]],secondary,7);
    });
    const a=h*(slots.length>1 ? .422 : .33);
    path([[d*.6,a],[w*.63,a],[w*.63+d*.21,a-d*.21],[w-d*.65,a-d*.21]],ink+'91',1);
    line(d*.6,a,w*.23,a,ink,2.5);
    for(let i=0;i<6;i++){
      const x=w-d*1.32-i*d*.31;
      line(x,d*.29,x-d*.17,d*.62,i<2?secondary:accent,max(1.4,d*.15));
    }
  }
  function printed(w,h){
    if(is('folio')){
      const cut=Array.from({length:39},(_,i)=>[w*i/38,h-6+2*sin(i*3.3)+2*cos(i*1.8)]);
      path([[0,5],[w,5],...cut.reverse()],paper);
      rect(0,h*.19,6,h*.5,accent);
      local(()=>{
        c.translate(w*.72,6);c.rotate(.07);
        rect(-w*.16,-5,w*.32,12,'#e8d3a8e8');
        for(let j=-4;j<=4;j++)rect(j*w*.03,-4,1,10,ink+'1a');
      });
      if(h>=155)for(let j=0;j<16;j++)dot(12+j%8*6,12+Math.floor(j/8)*6,1.35,secondary);
    }else{
      rect(0,0,w,h,paper);
      if(is('ink')){
        dot(w*.86,h*.28,h*.21,accent+'32');
        for(let k=1;k<=4;k++){
          const points=Array.from({length:62},(_,i)=>[w*i/61,h*(.87+.035*k-.15*cos(i*.12+k)-.036*sin(i*1.6+k))]);
          path([...points,[w,h],[0,h]],ink+'16');
        }
        rect(w-12,8,7,13,accent);rect(w-10,10,3,9,paper);
      }else if(is('insight')){
        for(let y=16;y<h;y+=21)line(0,y,w,y,secondary+'25',1);
        line(9,0,9,h,accent+'6e',1);
        path([[13,h-9],[w*.47,h-13],[w-14,h-7]],accent,2);
      }else{
        line(10,9,w-10,9,ink,1);line(10,h-9,w-10,h-9,ink,1);
        if(is('press')){
          arc(w*.89,h*.2,h*.31,accent+'28',h*.13);
          local(()=>{c.translate(21,10);for(let j=0;j<8;j++){c.rotate(PI/8);rect(-1,-9,2,18,accent)}});
        }else rect(10,0,w*.16,10,accent);
      }
    }
    for(let j=0;j<250;j++)rect((j*193)%w,8+(j*j*61+j*17)%(h-16),1,1,ink+'1d');
  }
  function lens(w,h,r){
    const curve=min(h*.48,r);
    plate(1,1,w-2,h-2,grad(0,0,w,h,'#ffffff',accent,'#ffffff',paper),curve);
    plate(3,3,w-6,h-6,grad(0,0,0,h,mix(paper,'#ffffff',.42),paper,mix(paper,accent,.36),paper),curve-2);
    c.clip();
    for(let j=0;j<3;j++){
      const x=w*(.18+j*.48),y=h*1.63;
      arc(x,y,h*(.85+j*.19),grad(0,0,w,h,accent+'09','#ffffffa1',accent+'33'),h*.055);
    }
    plate(7,5,w-14,h*.34,grad(0,5,0,h*.36,'#ffffffa0','#ffffff00'),curve);
  }
  function trim(w,h){
    const d=min(h*.08,w*.05),r=min(h*.22,radius);
    if(arcade){
      plate(0,0,w,h,secondary);
      plate(3,3,w-6,h-7,ink);
      plate(5,5,w-10,h-12,paper);
      for(let j=0;j<6;j++){
        const x=w*(.15+j*.133),y=h*(j%2?.9:.52);
        rect(x-1,y-4,2,8,secondary);rect(x-4,y-1,8,2,secondary);
      }
      return;
    }
    if(cut){
      plate(0,0,w,h,paper);
      c.clip();
      for(let j=0;j<8;j++){
        const x=w-j*d*.77;
        line(x,0,x-d*4,h,ink+'12',d*.25);
      }
      path([[0,0],[w*.7,0],[w*.67,d*.46],[0,d*.46]],accent);
      for(let j=0;j<4;j++)line(w-d*(2+j*.58),h-d*.8,w-d*(2.5+j*.58),h,j%2?accent:secondary,d*.32);
      return;
    }
    if(is('toy','build')){
      plate(1,3,w-2,h-3,ink,r);
      plate(3,1,w-6,h-7,grad(0,0,0,h,paper,mix(paper,accent,.19)),r);
      if(is('build'))for(let j=1;j<6;j++){
        const x=j*w/6,color=j%2?secondary:accent;
        rect(x-d*1.5,0,d*3,d*.68,color);rect(x-d*1.3,1,d*1.2,2,'#ffffff9e');
      }else plate(18,4,w*.56,8,'#ffffffd0',4);
      return;
    }
    plate(0,0,w,h,paper,r);
    c.clip();
    if(is('orbit','stage')){
      const light=c.createRadialGradient(w*.72,0,0,w*.72,0,w*.78);
      light.addColorStop(0,is('stage')?accent+'ae':'#6e4ad691');
      light.addColorStop(1,paper+'00');rect(0,0,w,h,light);
      if(is('orbit')){
        for(let j=0;j<3;j++)arc(w*1.12,-h*.28,h*(1+j*.09),grad(0,h,w,0,accent+'0c',secondary+'92',accent+'07'),1.6);
        for(let j=0;j<43;j++)dot((j*397)%w,(j*j*73)%h,j%4?.66:1.2,ink+'69');
      }else for(let j=0;j<4;j++)path([[w*j/3,0],[w*(j-1)/3,h],[w*(j+.5)/3,h]],ink+'08');
    }else if(news){
      rect(0,0,w,6,accent);
      rect(0,h-8,w,8,ink);rect(w*.6,h-8,w*.4,8,accent);
      if(is('world'))for(let j=0;j<5;j++)arc(w,h*.5,w*(.24+j*.07),ink+'13',d*.31);
    }else if(is('lab','editorial')){
      for(let y=8;y<h;y+=16)for(let x=8;x<w;x+=16)dot(x,y,1,ink+'21');
      if(is('lab')){
        for(let j=0;j<3;j++)dot(12+j*11,8,3.5,j?rule:accent);
        path([[w-21,h-23],[w-4,h-15],[w-12,h-13],[w-16,h-5]],accent);
      }else{
        line(d,d*.57,w-d,d*.57,rule,1);
        for(let j=0;j<4;j++)arc(w-d,h-d,(j+1)*d,accent+'5c',1.3);
      }
    }else if(is('wild','evergreen')){
      c.beginPath();c.roundRect(5,5,w-10,h-10,max(0,r-4));c.strokeStyle=accent;c.lineWidth=is('wild')?5:1.4;c.stroke();
      if(is('wild'))for(let i=0;i<11;i++)rect(w-8-(i%5?4:8),h*(.2+i*.06),i%5?4:8,1.5,ink);
      else for(let j=0;j<8;j++)arc(0,0,d*(j+1),ink+'2d',1.6);
    }else if(is('pulse')){
      for(let j=0;j<42;j++){
        const s=2+d*.63*(.5+.5*sin(j*.63+4*head));
        rect(j*w/42,h-s,w*.016,s,j%4?accent:secondary);
      }
    }
  }
  function panel(slot,paint,bare=false){
    const {x,y,w,h}=slot,pad=bare?0:max(6,min(17,w*.055,h*.09));
    local(()=>{
      c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
      if(bare){paint(w,h);return}
      fade(theme.opacity==null?.96:theme.opacity/100,()=>{
        if(is('neon'))terminal(w,h);
        else if(is('folio','insight','quiet','ink','press'))printed(w,h);
        else if(is('glass'))lens(w,h,radius);
        else trim(w,h);
      });
      const top=is('folio')?max(pad,min(h*.15,17)):pad;
      c.translate(pad,top);paint(w-2*pad,h-top-pad);
    });
  }
  // A heading and its result trade places on the same baseline. Keep the
  // accepted title as well as the conclusion in still graphics.
  function caption(w,h){
    const end=summary&&result>.5;
    const s=end?(still?title+' · '+summary:summary):title;
    const neon=is('neon'),color=is('signal','wild')||neon&&end?tint:neon&&!theme.font?'#f5ffff':ink;
    const inset=neon?w*.028:3;
    const titleFont=theme.font||(neon?'"Arial Black",'+sans:face);
    const write=(x,y,col)=>text(s,inset+x,y,w-inset*2,h,43,col,'center',titleFont);
    local(()=>{
      if(neon)c.transform(1,0,-.095,1,h*.0475,0);
      if(is('neon','arcade','stage')){
        const d=min(2,h*.034);
        write(d,d,neon?secondary:accent);
        if(neon)write(-d,0,ink);
        if(is('stage'))write(0,4,accent);
      }
      if(is('insight'))path([[6,h*.65],[w-11,h*.59],[w-2,h*.82],[4,h*.86]],'#ffdb55');
      write(0,0,color);
    });
  }
  function keyStrip(w,h,hi){
    const base=hi?accent:paper;
    if(is('neon')){
      const d=min(h*.24,w*.08),points=[[1,d],[d,1],[w-1,1],[w-1,h-d],[w-d,h-1],[1,h-1],[1,d]];
      path(points,hi?base:grad(0,h,w,0,mix(paper,ink,.15),paper));
      path(points,hi?accent:ink+'9d',1.5);
      path([[1,d],[d,1],[w*.26,1]],hi?secondary:ink,3);
      for(let i=0;i<3;i++){
        const a=w-d*1.5-i*d*.48;
        line(a,h-d*.63,a-d*.25,h-d*.21,hi?paper:ink,max(1,d*.2));
      }
    }else if(is('glass')){
      if(!hi)lens(w,h,min(radius,h*.43));
      else{
        plate(1,1,w-2,h-2,ink,min(radius,h*.43));
        plate(w*.22,4,w*.54,2,paper+'b9',1);
      }
    }else if(arcade){
      plate(0,1,w,h-2,ink);plate(3,4,w-6,h-8,hi?secondary:paper);
    }else if(is('folio','insight')){
      rect(0,2,w,h-4,ink);rect(2,0,w-6,h-6,hi&&is('folio')?accent:paper);
      if(hi&&is('insight'))path([[w*.14,h*.49],[w*.9,h*.39],[w*.97,h*.81],[w*.13,h*.86]],'#ffdb55');
      rect(w-12,6,6,6,hi?ink:accent);
    }else if(cut){
      const d=min(w*.065,h*.3);
      path([[d,0],[w,0],[w-d,h],[0,h]],base);
      line(d+2,0,2,h,hi?ink:accent,4);
    }else{
      const r=min(radius,h*.48);
      if(is('orbit')){
        plate(0,0,w,h,grad(0,0,w,h,secondary,ink,accent),r);
        plate(1.6,1.6,w-3.2,h-3.2,grad(0,h,w,0,base,mix(base,secondary,.23)),r);
      }else{
        plate(0,0,w,h,ink,r);
        plate(1,1,w-2,h-5,grad(0,0,0,h,base,mix(base,ink,.12)),r);
        plate(w*.22,3,w*.43,2,'#ffffffad',1);
      }
    }
  }
  function overlay(){
    const [first,second]=slots;
    if(!first)return;
    const strips=second&&is('neon','folio','insight','glass','arcade','speed','rush','signal','orbit','toy','build');
    const font=theme.font||(is('neon')?sans:face),neonWhite=is('neon')&&!theme.font?'#edffff':ink;
    function keys(w,h){
      const units=items.map((v,i)=>[v.label,results[i]].filter(Boolean).join(' · '));
      const number=second&&kind==='number';
      // Use the extra horizontal space for short keys instead of stacking
      // six shallow rows. Measure in the actual font, including CJK fallback.
      const fits=(size,width)=>{
        c.font=heavy+' '+size+'px '+font;
        return units.every(s=>c.measureText(s).width<=width);
      };
      const cols=second&&n>=4&&n%2===0&&fits(21,w*.31)?2:1;
      const cell=w/cols,row=h*cols/n;
      const condensed=!still&&!number&&(row<22||!fits(15,cell*.73*max(1,Math.floor((row-6)/19))));
      const gap=strips?min(8,row*.13):2;
      items.forEach((item,i)=>{
        if(condensed&&current!==i)return;
        const q=open(i),hi=current===i&&!number;
        fade(q,()=>{
          const x=condensed?0:i%cols*cell,y=condensed?0:Math.floor(i/cols)*row;
          const W=(condensed?w:cell)-(cols===2&&!condensed?gap:0),H=(condensed?h:row)-gap;
          c.translate(x+((condensed?w:cell)-W)/2,y+gap*.5);
          if(strips){
            c.translate((1-q)*min(18,W*.1),0);
            fade(theme.opacity==null?.97:theme.opacity/100,()=>keyStrip(W,H,hi));
          }else if(hi)plate(0,0,W,H,accent,min(7,H*.18));
          else if(i+cols<n&&!condensed)line(3,H,W-4,H,rule,1);
          const selected=strips&&is('glass')?ink:strips&&arcade?secondary:accent;
          const color=hi&&!(strips&&is('insight'))?on(selected):neonWhite;
          if(number){text(item.label,W*.08,0,W*.84,H,44,color,'center',font);return}
          const slash=strips&&cut&&!is('neon');
          const inset=slash?min(W*.065,H*.3)+5:min(9,H*.1);
          const dx=min(W*.3,max(min(34,W*.18),H*.86));
          const indexColor=hi?color:is('neon')?ink:tint;
          if(kind==='pie'){
            const r=min(8,dx*.22,H*.2);
            dot(dx*.51,H/2,r+1.5,color);dot(dx*.51,H/2,r,palette[i]);
          }else text(label(i),inset,H*.028,dx-inset,H,min(23,H*.52,(dx-inset)*.61),indexColor,'center',mono);
          if(strips&&is('neon'))line(dx+1,H*.26,dx-min(5,H*.1),H*.74,indexColor+'90',1.6);
          const start=dx+min(W*.035,8),end=strips?min(W*.1,max(17,H*.44)):inset;
          const width=W-start-end,top=is('folio','insight')&&strips?0:H*.048;
          const size=second?min(35,W*.175,H*.62):min(24,H*.7,width*.31);
          if(condensed&&results[i])itemText(i,start,inset,width,H-2*inset,size,color,false,'left');
          else if(results[i]&&width>147){
            text(item.label,start,top,width*.58,H,size,color,'left',font,700);
            text(results[i],start+width*.6,top,width*.4,H,size,indexColor,'right',mono);
          }else text(units[i],start,top,width,H,size,color,'left',font);
        });
      });
    }
    panel(first,(w,h)=>{
      if(!second&&kind==='number'){
        caption(w,h*.30);
        fade(open(0),()=>{
          text(results[0],0,h*.30,w,h*.45,62,tint);
          text(items[0].label,0,h*.75,w,h*.25,26,ink);
        });
        return;
      }
      const top=h*(second ? .38 : .27),space=h-top;
      caption(w,top);
      if(!second){
        // Keep the diagram alongside its legend even on a single safe side.
        // A still must retain every item; never substitute a sentence for it.
        const left=w*.36;
        local(()=>{c.translate(0,top);mini(left-3,space-2,current)});
        local(()=>{c.translate(left+3,top);keys(w-left-3,space)});
      }else local(()=>{c.translate(0,top+4);mini(w,space-6,current)});
    });
    if(second)panel(second,keys,strips);
  }
  c.save();
  try{if(slots)overlay();else board()}finally{c.restore()}
}
