import {copyFile,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {execFile} from 'node:child_process';
import {tmpdir} from 'node:os';
import {promisify} from 'node:util';
import {studioDesign,studioPalette} from './dist/studio-design.js';
import {graphicValue,graphicSlots,overlayNoSpace} from './dist/presentation-options.js';
import {wrapText} from './render-text.mjs';

const exec=promisify(execFile);
import {detectMotion,inspectMotion} from './motion-check.mjs';
import {motionHome,HYPERFRAMES_VERSION,GSAP_VERSION} from './motion-runtime-paths.mjs';
const motionRoot=()=>motionHome(process.env);
const motionPins={hyperframes:HYPERFRAMES_VERSION,gsap:GSAP_VERSION};
export function studioMotionStatus(){
  const status=inspectMotion(motionRoot(),process.env,motionPins);
  return {studioMotion:status.available,studioMotionVerified:status.browserVerified};
}
export async function studioRuntime(){
  const runtime=await detectMotion(motionRoot(),process.env,motionPins);
  return runtime.found?runtime:null;
}
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const branchLines=(item,unit)=>[item.label,graphicValue(item,unit)].filter(Boolean).flatMap(s=>wrapText(s,14));
function branchDiagram(graphic,spot,paper,theme,accent,design,spoken,seconds){
  const {x,y,w,h}=spot, second=design.appearance?theme.ink:design.theme==='blush'?'#19735c':design.theme==='coast'?'#8af3d9':theme.ink;
  const previewTitle=[...graphic.title].slice(0,15).join('');
  const label=(i,at,cy,color)=>{
    const lines=branchLines(graphic.items[i],graphic.unit);
    return `<path class="route" data-show="${at}" d="M79 ${84+i*8}H111C129 ${84+i*8} 131 ${cy} 151 ${cy}H165" stroke="${color}"/>
      <g class="beat" data-show="${at+.18}">
      <circle cx="174" cy="${cy}" r="11" fill="${color}" fill-opacity=".16" stroke="${color}" stroke-width="1.4"/>
      <text x="174" y="${cy+4}" text-anchor="middle" font-size="12" fill="${color}">${i+1}</text>
      ${lines.map((line,j)=>`<text x="194" y="${cy+(lines.length===1?6:j*19-2)}" fill="${theme.ink}" font-size="18">${escape(line)}</text>`).join('')}</g>`;
  };
  const times=graphic.items.map((i,n)=>{
    const at=i.value?spoken.indexOf(i.value):spoken.indexOf(i.label);
    return Math.max(n?.65:.45,at>=0?at/Math.max(1,spoken.length)*(seconds-.5):Math.min(seconds-.65,.65+n*seconds*.27));
  });
  times[1]=Math.max(times[0]+.28,times[1]);
  return `<svg class="branch" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px" viewBox="0 0 322 174">
    <defs><linearGradient id="branch-wash"><stop stop-color="${theme.paper}"/><stop offset=".75" stop-color="${theme.paper}"/><stop offset="1" stop-color="${theme.paper}" stop-opacity=".2"/></linearGradient></defs>
    <g class="beat" data-show=".08">
    <rect x="0" y="0" width="322" height="174" rx="${theme.radius}" fill="url(#branch-wash)" fill-opacity="${paper}"/>
    <path d="M15 20h18" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <text x="41" y="27" fill="${theme.ink}" font-size="18">${escape(previewTitle)}</text></g>
    <g class="beat" data-show=".3">
    <circle cx="56" cy="88" r="19" fill="${accent}" fill-opacity=".12" stroke="${accent}" stroke-width="1.5"/>
    <path d="M49 84l7-5 7 5v7l-7 5-7-5zM49 84l7 5 7-5m-7 5v7" fill="none" stroke="${accent}" stroke-width="1.4"/>
    </g>
    ${label(0,times[0],65,accent)}${label(1,times[1],119,second)}</svg>`;
}
function overlayBounds(graphic,layout){
  const slots=graphicSlots(layout);
  if(!slots.length)return null;
  const branch=graphic.kind==='compare'&&graphic.items?.length===2&&slots[0].w>=255&&slots[0].h>=136&&
    graphic.items.every(item=>branchLines(item,graphic.unit).length<=2);
  const group=graphic.kind==='compare'&&!branch&&slots.length===2?slots:[slots[0]];
  const x=Math.floor(Math.min(...group.map(s=>s.x))/2)*2,y=Math.floor(Math.min(...group.map(s=>s.y))/2)*2;
  const width=Math.ceil((Math.max(...group.map(s=>s.x+s.w))-x)/2)*2,height=Math.ceil((Math.max(...group.map(s=>s.y+s.h))-y)/2)*2;
  return {x,y,width,height,branch,group:group.map(s=>({...s,x:s.x-x,y:s.y-y}))};
}
// Explicit, local-only font faces prevent the motion compiler treating CJK
// fallback names as remote web fonts. Never copy system fonts into an export.
export function localTypography(type='sans'){
  const stacks={
    sans:['Microsoft YaHei UI','Microsoft YaHei','PingFang SC','Noto Sans CJK SC'],
    serif:['Songti SC','SimSun','Noto Serif CJK SC'],
    mono:['Consolas','Microsoft YaHei UI','Noto Sans Mono CJK SC']
  };
  const key=Object.hasOwn(stacks,type)?type:'sans',alias='AvatarLocal'+key;
  const faces=stacks[key].map((font,i)=>'@font-face{font-family:'+alias+i+';src:local("'+font+'");font-display:swap}').join('\n');
  return {faces,font:stacks[key].map((_,i)=>alias+i).concat(key==='mono'?'monospace':key==='serif'?'serif':'sans-serif').join(',')};
}
export function motionPage(graphic,layout,seconds,rawDesign,spoken='',bounds=overlayBounds(graphic,layout)){
  if(!bounds)return null; // Never put an overlay on the presenter to force a design through.
  const {width,height,branch,group}=bounds;
  const design=studioDesign(rawDesign),theme=studioPalette(design),accent=theme.accent;
  const typography=localTypography(design.appearance?.type);
  theme.font=typography.font;
  const color=x=>Number.parseInt(x,16);
  const paper=theme.paper.slice(1).match(/../gu).map(color).join(',');
  const items=graphic.items?.length?graphic.items:[{label:graphic.summary||graphic.title,value:''}];
  const chart=graphic.kind==='bars',metric=graphic.kind==='number',flow=['flow','diagram'].includes(graphic.kind);
  const max=chart?Math.max(1,...items.map(i=>Number(i.value))):1;
  let prior=0;
  const cards=items.map((item,i)=>{
    const spot=group[i%group.length],row=Math.floor(i/group.length),count=Math.ceil(items.length/group.length);
    const {x,w}=spot, box=Math.floor(Math.min(metric?145:70,(spot.h-(count-1)*6)/count)),y=spot.y+row*(box+6);
    if(box<28)return null;
    const mention=spoken.indexOf(item.label);
    const desired=.25+(seconds-.55)*(mention>=0?Math.min(.78,mention/Math.max(1,spoken.length)):.68*i/Math.max(1,items.length-1));
    const at=Math.min(Math.max(0,seconds-.4),Math.max(prior,desired));prior=at+.23;
    const value=graphicValue(item,graphic.unit);
    const fs=Math.max(15,Math.min(metric?24:25,Math.floor((w-39)/(Math.max(8,[...item.label].length)*.91)),box-13));
    const big=Math.min(49,Math.floor((w-42)/Math.max(3,[...String(value)].length)*1.35),Math.max(15,box-42));
    return `<div class="card beat ${metric?'metric':''} ${chart?'chart':''} ${flow?'flow':''}" data-show="${at.toFixed(3)}" style="left:${x}px;top:${y}px;width:${w}px;height:${box}px;font-size:${fs}px">
    <i></i>${flow?`<small>${String(i+1).padStart(2,'0')}</small>`:''}<strong>${escape(item.label)}</strong>
    ${value?`<b style="font-size:${metric?big:Math.min(fs,18)}px">${escape(value)}</b>`:''}
    ${chart?`<div class="bar"><span style="width:${Number(item.value)/max*100}%"></span></div>`:''}</div>`;
  });
  if(cards.includes(null))return null;
  return `<!doctype html><html lang="zh"><head><meta charset="UTF-8"><style>
  ${typography.faces}
  html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:transparent}
  [data-composition-id]{position:relative;width:${width}px;height:${height}px}
  .card{box-sizing:border-box;position:absolute;display:flex;align-items:center;gap:9px;padding:4px 12px 4px 18px;
    overflow:hidden;border-radius:${theme.radius}px;background:linear-gradient(${design.theme==='coast'?115:100}deg,rgba(${paper},${design.opacity/100}),rgba(${paper},${design.opacity/100*.72}));
    color:${theme.ink};font:600 21px/1.15 ${theme.font}}
  .branch{position:absolute;overflow:hidden;font-family:${theme.font};font-weight:700}
  .route{fill:none;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}
  i{background:${accent};position:absolute;left:5px;top:22%;bottom:22%;width:3px;border-radius:3px}
  strong{min-width:0;overflow-wrap:anywhere;max-height:2.37em;overflow:hidden;text-shadow:0 1px 3px ${theme.shadow}}
  small,b{color:${accent};flex:none;font-weight:800;white-space:nowrap}
  .flow small{display:grid;place-items:center;width:25px;height:25px;font-size:12px;border-radius:50%;border:1px solid ${accent};font-variant-numeric:tabular-nums}
  .metric{flex-direction:column;align-items:flex-start;justify-content:center;gap:4px}
  .chart{padding-bottom:13px}.chart b{margin-left:auto}
  .bar{position:absolute;bottom:7px;left:18px;right:13px;height:4px;background:#8885;border-radius:5px;overflow:hidden}
  .bar span{display:block;height:100%;background:${accent};transform-origin:left}
  </style><script src="gsap.min.js"></script></head><body>
  <div data-composition-id="main" data-start="0" data-duration="${seconds}" data-width="${width}" data-height="${height}">${branch?branchDiagram(graphic,group[0],design.opacity/100,theme,accent,design,spoken,seconds):cards.join('')}</div>
  <script>const tl=gsap.timeline({paused:true});for(const el of document.querySelectorAll('.beat')){
    if(${design.motion==='still'}) continue;
    const at=+el.dataset.show;tl.fromTo(el,{opacity:0,x:7},{opacity:1,x:0,duration:.23,ease:"power2.out"},at);
    const bar=el.querySelector(".bar span");if(bar)tl.fromTo(bar,{scaleX:0},{scaleX:1,duration:.39,ease:"power2.out"},at+.08);
  }
  if(!${design.motion==='still'})for(const el of document.querySelectorAll('.route')){
    const length=el.getTotalLength();tl.fromTo(el,{attr:{'stroke-dasharray':length,'stroke-dashoffset':length}},
      {attr:{'stroke-dashoffset':0},duration:.32,ease:"power2.inOut"},+el.dataset.show);
  }
  tl.set({}, {}, ${seconds});window.__timelines={main:tl};</script></body></html>`;
}

export async function renderMotionLayer(cwd,{graphic,layout,seconds,design,spoken,stem}){
  const bounds=overlayBounds(graphic,layout),page=motionPage(graphic,layout,seconds,design,spoken,bounds);
  if(!page)throw overlayNoSpace();
  const rt=await studioRuntime();
  if(!rt)throw Error('本机未找到已验证的动效运行组件；原版仍可播放。请配置 HyperFrames 后重试。');
  // HyperFrames adds long hashed cache paths. Keep its transient layer out of
  // nested Windows revision paths; only the final composite is a project asset.
  const scratch=process.platform==='win32'?resolve(tmpdir()):resolve(cwd);
  const staging=await mkdtemp(join(scratch,'studio-overlay-'));
  const close=()=>dirname(resolve(staging))===scratch&&/^studio-overlay-[a-z0-9]{6}$/iu.test(staging.split(/[\\/]/u).at(-1))
    ?rm(staging,{recursive:true,force:true}).catch(()=>{}):Promise.resolve();
  const layer=join(staging,'overlay.mov'),source=join(staging,'source');
  try{
    if(process.platform==='win32'&&/[/\\]msedge\.exe$/i.test(rt.browser)){
      // HyperFrames' CLI owns its own browser launcher. Edge can relaunch
      // outside that handle. Seek the very same local GSAP timeline through
      // our supervised offline capture path instead (no third-party patch).
      const {renderHtmlAnimation}=await import('./animation-html.mjs');
      const gsap=await readFile(rt.gsap,'utf8');
      const html=page.replace('<script src="gsap.min.js"></script>',()=>'<script>'+gsap+'\n</script>')
        // Do not return the paused GSAP timeline: it is a thenable that
        // would otherwise wait for playback to finish at each seek.
        .replace('</body>','<script>window.avatarAnimation={seek(t){window.__timelines.main.pause().time(t,false);}};</script></body>');
      const raw=join(staging,'capture.mov');
      await renderHtmlAnimation({html,output:raw,seconds,width:Math.max(160,bounds.width),height:Math.max(90,bounds.height),alpha:true});
      await exec(process.env.AVATAR_FFMPEG||'ffmpeg',['-v','error','-n','-i',raw,'-vf',
        'crop='+bounds.width+':'+bounds.height+':0:0','-c:v','prores_ks','-profile:v','4444','-pix_fmt','yuva444p10le',layer],
        {cwd:staging,timeout:30000,windowsHide:true});
      return {path:layer,x:bounds.x,y:bounds.y,close};
    }
    await mkdir(source);await Promise.all([copyFile(rt.gsap,join(source,'gsap.min.js')),writeFile(join(source,'index.html'),page,'utf8')]);
    await exec(process.execPath,[rt.cli,'render',source,'--format','mov','--fps','24','--workers','1','--no-browser-gpu','--browser-timeout','12',
      '--player-ready-timeout','15000','--frames-cache-dir','off','--output',layer],{
      cwd:staging,timeout:120000,windowsHide:true,maxBuffer:2*1024*1024,env:{...process.env,
        HYPERFRAMES_CONFIG_DIR:join(staging,'config'),HYPERFRAMES_CACHE_DIR:join(staging,'cache'),DO_NOT_TRACK:'1',HYPERFRAMES_NO_TELEMETRY:'1',
        HYPERFRAMES_NO_UPDATE_CHECK:'1',HYPERFRAMES_NO_AUTO_INSTALL:'1',HYPERFRAMES_SKIP_SKILLS:'1',
        // Bound a stalled browser command below the whole-layer timeout (not a clip duration limit).
        PRODUCER_PUPPETEER_PROTOCOL_TIMEOUT_MS:'9500',PRODUCER_RENDER_READY_TIMEOUT_MS:'6000',
        PRODUCER_FORCE_SCREENSHOT:'true',PRODUCER_HEADLESS_SHELL_PATH:rt.browser,HYPERFRAMES_BROWSER_PATH:rt.browser,PUPPETEER_EXECUTABLE_PATH:rt.browser}});
    return {path:layer,x:bounds.x,y:bounds.y,close};
  }catch(e){
    await close();
    await writeFile(join(cwd,'motion-'+String(stem).replace(/[^0-9]/gu,'')+'-error.txt'),String(e.stderr||e.message).slice(-2400)).catch(()=>{});
    throw Error(`第 ${stem} 段动效渲染失败，已保留原版。`);
  }
}
