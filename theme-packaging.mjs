import {mkdtemp,rmdir,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {visualTemplate} from './dist/presentation-options.js';
import {renderTemplateCanvas} from './animation-html.mjs';
import {drawChrome} from './theme-art.mjs';

// This layer is strictly post-production. No title, style or slide reaches H3.
export function showTheme(project){
  if(project?.themeScope!=='show'||!(project.presentation||project.explainer))return;
  return visualTemplate(project.graphicStyle);
}
export function themedSplit(width,height,side){
  const fit=Math.min(600/width,450/height);
  const w=Math.max(2,2*Math.floor(width*fit/2)),h=Math.max(2,2*Math.floor(height*fit/2));
  const right=side==='right';
  return {presenter:{x:right?656:24,y:126,w:600,h:450},
    slide:{x:(right?24:656)+Math.floor((600-w)/4)*2,y:352-Math.round(h/4)*2,w,h}};
}
function luminance(hex){
  const v=hex.slice(1).match(/../g).map(a=>{
    const n=parseInt(a,16)/255;
    return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;
  });
  return v[0]*.2126+v[1]*.7152+v[2]*.0722;
}
// ASS colors are BGR. Preserve deliberate warm/high-contrast track overrides.
export function themeCaption(style,translation=false,band=false){
  const [paper,ink,accent]=style.colors;
  const bgr=hex=>hex.slice(1).match(/../g).reverse().join('').toUpperCase();
  if(band){
    const ratio=(c1,c2)=>(Math.max(luminance(c1),luminance(c2))+.05)/(Math.min(luminance(c1),luminance(c2))+.05);
    const text=translation&&ratio(accent,paper)>=5?accent:
      ratio(ink,paper)>=4.5?ink:luminance(paper)>.18?'#101010':'#ffffff';
    return '\\bord1.3\\3a&H10&\\1c&H'+bgr(text)+'&\\3c&H'+bgr(paper)+'&';
  }
  const dark=luminance(paper)<.24;
  const outline=dark?paper:ink;
  const base=dark?ink:paper;
  const outlineL=luminance(outline);
  const contrast=col=>(luminance(col)+.05)/(outlineL+.05);
  const title=contrast(base)>=4.5?base:'#ffffff';
  const edge=contrast(title)>=4.5?outline:'#12151a';
  const fill=translation&&contrast(accent)>5?accent:title;
  return '\\bord'+(translation?'2.3':'2.8')+'\\3a&H00&\\1c&H'+bgr(fill)+'&\\3c&H'+bgr(edge)+'&';
}

// Also serialized into the sandboxed preview. Coordinates always refer to
// the final video, including when only a cropped strip needs to be rendered.
function drawPackage(c,t,theme,layout,plan,info,chrome){
  const [paper,ink,accent]=theme.colors;
  const k=theme.key;
  const ease=v=>1-(1-Math.min(1,Math.max(0,v)))**4;
  const serif=['quiet','press','ink'].includes(k);
  const face=serif?'"Georgia","SimSun",serif':['neon','arcade'].includes(k)?'"Consolas","Microsoft YaHei",monospace':'"Segoe UI","Microsoft YaHei UI",sans-serif';
  function text(value,x,y,w,h,fill,weight=750){
    c.fillStyle=fill;c.textAlign='left';c.textBaseline='middle';
    for(let size=h;size>=15;size--){
      c.font=weight+' '+size+'px '+face;
      if(c.measureText(value).width<=w)break;
    }
    c.fillText(value,x,y,w);
  }
  c.save();
  chrome(c,t,theme,layout,plan);
  c.restore();
  if(layout==='split'){
    const number=info.page?String(info.page).padStart(2,'0'):'';
    const x=number?160:42;
    const headline=info.heading;
    c.save();
    if(number){
      c.fillStyle=ink;
      c.beginPath();c.roundRect(34,39,103,50,['glass','orbit','toy'].includes(k)?26:3);c.fill();
      text('P. '+number,49,65,75,26,paper,850);
    }
    if(headline){
      c.globalAlpha=.3+.7*ease(t/.38);
      text(headline,x+12*(1-ease(t/.42)),65,918-x,42,ink,serif?700:850);
    }
    if(info.label){
      c.globalAlpha=.88;c.fillStyle='#111921';
      c.beginPath();c.roundRect(1104,16,162,39,9);c.fill();
    }
    c.restore();
  }
  // A brief edge sweep marks a cut without changing duration, fading
  // speech, moving a face, repainting slide text or running across captions.
  if(info.entrance&&t<.46){
    const vertical=layout==='stack';
    const total=vertical?720:1280;
    const p=t/.46;
    const y=vertical?plan.captionTop:0;
    const x=Math.round(total*ease(p)),tail=Math.round(total*ease((p-.32)/.68));
    const h=['quiet','ink'].includes(k)?3:6;
    c.fillStyle=accent;c.fillRect(tail,y,x-tail,h);
    c.fillStyle=ink;c.fillRect(Math.max(tail,x-36),y,Math.min(x-tail,36),h);
  }
}

const arg=v=>JSON.stringify(v).replaceAll('<','\\u003c');
const chromeCode='('+drawChrome.toString()+')';
const packageCode='('+drawPackage.toString()+')';
const page=(w,h,script)=>'<!doctype html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}canvas{display:block;width:100vw;height:100vh}</style><canvas width="'+w+'" height="'+h+'"></canvas><script>'+script+'</script>';

export function packagePage(project,scene,layout,plan){
  const style=showTheme(project);
  if(!style)return;
  const previous=project.scenes?.[Number(scene.id)-2];
  const entrance=!previous||previous.layout!==scene.layout||previous.pages?.[0]!==scene.pages?.[0]||layout==='board';
  if(!entrance&&(layout==='board'||layout==='layered'||layout==='host'&&!plan.slot))return;
  const info={page:scene.pages?.[0],heading:scene.pageHeading||scene.graphic?.title||scene.visual?.title||'',label:!!project.aiLabel,entrance};
  const vertical=layout==='stack',width=vertical?720:1280,y=vertical?plan.captionTop:0;
  const height=vertical?plan.out-y:layout==='split'?720:layout==='pip'?Math.min(720,plan.y+plan.d+2):
    layout==='host'&&plan.slot?Math.min(720,plan.slot.y+plan.slot.h+44):90;
  const evenHeight=Math.max(90,Math.ceil(height/2)*2);
  const html=page(width,evenHeight,`
const ctx=document.querySelector('canvas').getContext('2d');
const draw=${packageCode},chrome=${chromeCode};
window.avatarAnimation={seek(t){
 ctx.clearRect(0,0,${width},${evenHeight});ctx.save();ctx.translate(0,-${y});
 draw(ctx,t,${arg(style)},${arg(layout)},${arg(plan)},${arg(info)},chrome);
 ctx.restore();
}};window.avatarAnimation.seek(0);`);
  return {html,width,height:evenHeight,y};
}

// Encode only the entrance. FFmpeg holds the last frame for the rest of
// the shot, keeping the finish frame, the narration and the timeline intact.
export async function packageLayer(project,scene,layout,plan,seconds){
  const layer=packagePage(project,scene,layout,plan);
  if(!layer)return;
  const dir=await mkdtemp(join(tmpdir(),'bubu-theme-')),path=join(dir,'chrome.mov');
  const close=async()=>{
    await unlink(path).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  };
  try{
    const {html,width,height,y}=layer;
    await renderTemplateCanvas({html,width,height,seconds:Math.min(seconds,.75),output:path,alpha:true});
    return {path,y,close};
  }catch(e){
    await close();
    if(e.uiId!=='animation.htmlRuntime')throw e;
  }
}

// No real faces, slides or uploads are loaded into the gallery. This small
// wireframe is deliberately neutral so only the surrounding theme changes.
function gallery(theme,plan,en,draw,chrome){
  const c=document.querySelector('canvas').getContext('2d');
  function box(x,y,w,h,color,r=0){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
  }
  function label(txt,x,y,w,size,color){
    c.fillStyle=color;c.font='bold '+size+'px "Segoe UI","Microsoft YaHei",sans-serif';
    c.textBaseline='middle';c.textAlign='left';c.fillText(txt,x,y,w);
  }
  function seek(t){
    const [bg,ink]=theme.colors;
    box(0,0,1280,720,bg);
    const {presenter:p,slide:s}=plan;
    const heading=en?'From a brief to a video':'从选题到成片';
    box(s.x,s.y,s.w,s.h,'#ffffff');
    label(en?'Workflow':'制作流程',s.x+32,s.y+54,520,40,'#162936');
    for(let i=0;i<3;i++){
      box(s.x+32,s.y+104+i*64,534,56,i===2?'#caefe8':'#f0f5f6',7);
      label('0'+(i+1),s.x+49,s.y+132+i*64,58,27,'#0d7768');
      label((en?['Script','Storyboard','Render']:['文稿','分镜','合成'])[i],s.x+126,s.y+132+i*64,407,29,'#223248');
    }
    const g=c.createLinearGradient(p.x,p.y,p.x+p.w,p.y+p.h);g.addColorStop(0,'#dbe5ed');g.addColorStop(1,'#91a5b6');
    box(p.x,p.y,p.w,p.h,g);const cx=p.x+p.w/2;
    box(cx-156,p.y+p.h-175,312,175,'#334a65',[120,120,0,0]);
    box(cx-39,p.y+200,78,106,'#f0bf9a',31);
    box(cx-85,p.y+69,170,187,'#ffdcc3',80);
    box(cx-93,p.y+50,186,84,'#182c41',[80,74,32,12]);
    box(cx-93,p.y+110,26,70,'#182c41',12);
    for(const d of [-30,30])box(cx+d-6,p.y+161,12,12,'#202632',6);
    box(cx-18,p.y+202,38,10,'#aa6958',6);
    draw(c,t,theme,'split',plan,{heading,page:1,entrance:true},chrome);
    const caption=en?'One slide. Two equal panels.':'保留原页，左右对半讲解。';
    c.textAlign='center';c.fillStyle=ink;c.font='bold 36px "Segoe UI","Microsoft YaHei",sans-serif';
    c.fillText(caption,640,657);
  }
  window.avatarAnimation={seek};
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){seek(1);return}
  const start=performance.now();
  function play(time){
    const t=Math.max(0,(time-start)/1000);
    seek(t);if(t<.75)requestAnimationFrame(play);
  }
  requestAnimationFrame(play);
}
export function framedPreview(id,ui='zh'){
  const theme=visualTemplate(id);
  if(!theme)return;
  return page(1280,720,'('+gallery.toString()+')('+arg(theme)+','+arg(themedSplit(1280,720,'left'))+','+(ui==='en')+','+packageCode+','+chromeCode+')');
}
