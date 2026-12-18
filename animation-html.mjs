import {spawn} from 'node:child_process';
import {constants} from 'node:fs';
import {copyFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {browserCandidates,captureDriver,firstWorkingBrowser} from './motion-check.mjs';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {tmpdir} from 'node:os';
import {basename,dirname,isAbsolute,join,resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {setTimeout as delay} from 'node:timers/promises';
import {once} from 'node:events';
import {studioRuntime} from './studio-motion.mjs';

export const HTML_ANIMATION_MAX_BYTES=2*1024*1024;
const MAX_SOURCE_SECONDS=300, MAX_CLIP_SECONDS=15, MAX_ELAPSED_START=15;
const supportedFps=new Set([10,12,24]);
const onlyFinite=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
const utf8=new TextDecoder('utf-8',{fatal:true});
const localized=(id,message)=>Object.assign(Error(message),{uiId:'animation.'+id});
const selfContainedPolicy=["default-src 'none'","script-src 'unsafe-inline'","style-src 'unsafe-inline'",
  'img-src data: blob:','font-src data:','media-src data: blob:',"connect-src 'none'","frame-src 'none'","worker-src 'none'",
  "object-src 'none'","base-uri 'none'","form-action 'none'","manifest-src 'none'"].join('; ');

function sourceText(input){
  const size=typeof input==='string'?Buffer.byteLength(input):input instanceof Uint8Array?input.byteLength:0;
  if(!size||size>HTML_ANIMATION_MAX_BYTES)throw localized('htmlSize','请上传不超过 2 MB 的自包含 UTF-8 HTML 动画。');
  let text;
  try{text=typeof input==='string'?input:utf8.decode(input);}catch{throw localized('htmlDocument','HTML 动画必须使用 UTF-8 编码。');}
  if(text.includes('\0')||!/<(?:!doctype\s+html\b|(?:html|head|body|style|script|svg|canvas|div)\b)/iu.test(text))throw localized('htmlDocument','没有读到有效的 HTML 页面。');
  return text.replace(/^\uFEFF/u,'');
}

// HTML must not be executed just to determine its length. Read an opt-in, exact static metadata block.
export function inspectHtml(input){
  const text=sourceText(input);
  const metas=[...text.matchAll(/<script type="application\/json" id="avatar-animation">([\s\S]*?)<\/script\s*>/giu)];
  if(!metas.length)return {duration:null,windows:[]};
  if(metas.length!==1||Buffer.byteLength(metas[0][1])>8192)throw localized('htmlMetadata','动画时长声明只能有一份，且不超过 8 KB。');
  let meta;
  try{meta=JSON.parse(metas[0][1]);}catch{throw localized('htmlMetadata','动画时间轴声明不是有效的 JSON。');}
  if(!meta||typeof meta!=='object'||Array.isArray(meta)||!onlyFinite(meta.duration,.1,MAX_SOURCE_SECONDS))throw localized('htmlMetadata','声明的动画时长须在 0.1–300 秒之间。');
  if(meta.windows!==undefined&&(!Array.isArray(meta.windows)||meta.windows.length>20))throw localized('htmlMetadata','HTML 动画最多声明 20 个预设区间。');
  const windows=(meta.windows||[]).map(raw=>{
    const {title,start,end}=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};
    const label=typeof title==='string'?title.trim().replace(/\s+/gu,' '):'';
    if(!label||[...label].length>64||/[\x00-\x1f]/u.test(label)||!onlyFinite(start,0,meta.duration)||!onlyFinite(end,0,meta.duration)||start>=end)
      throw localized('htmlMetadata','动画预设须有简短名称，并且起止点必须在声明时长以内。');
    return {title:label,start,end};
  });
  return {duration:meta.duration,windows};
}

async function backend(){
  const shared=await studioRuntime();
  const puppeteer=captureDriver(shared?.cli);
  const browser=shared?.browser||await firstWorkingBrowser(browserCandidates(process.env),puppeteer);
  if(!browser||!puppeteer?.launch)throw localized('htmlRuntime','找不到用于录制 HTML 的本机浏览器和动效组件。请先使用视频素材，或检查本机设置。');
  return {browser,puppeteer};
}
export async function hasGraphicRuntime(){
  try{await backend();return true;}catch{return false;}
}

function uploadDocument(text){
  // Use no file URL, no public/unprotected preview origin and no parent-origin privileges.
  // The prefix is parsed in the implied head, before any uploaded markup or script.
  const content=text.replace(/^\s*<!doctype[^>]*>/iu,'');
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${selfContainedPolicy}">`
    +`<script>for(const key of ['RTCPeerConnection','webkitRTCPeerConnection','RTCIceGatherer','WebTransport'])`
    +`try{Object.defineProperty(globalThis,key,{value:undefined,writable:false,configurable:false});}catch{}</script>${content}`;
}

function limited(wallClock,promise,limit,message){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(localized('renderTimeout',message)),Math.max(1,Math.min(limit,wallClock-Date.now())));
  })]).finally(()=>clearTimeout(timer));
}

function ffmpegWorker(path,captureFps,frames,fps,width,height,alpha,pngInput){
  const codec=alpha?['-c:v','qtrle','-pix_fmt','argb']:['-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','18'];
  const worker=spawn(process.env.AVATAR_FFMPEG||'ffmpeg',['-hide_banner','-loglevel','error','-n',
    '-f','image2pipe','-framerate',String(captureFps),'-c:v',alpha||pngInput?'png':'mjpeg','-i','pipe:0','-an','-vf','fps='+fps+',scale='+width+':'+height,
    ...codec,'-threads','2','-frames:v',String(frames),
    '-movflags','+faststart',path],{windowsHide:true,stdio:['pipe','ignore','pipe']});
  let stderr='';worker.stderr.on('data',b=>{if(stderr.length<4096)stderr+=b;});
  worker.stdin.on('error',()=>{});
  const done=new Promise((fulfill,fail)=>{
    worker.once('error',fail);worker.once('exit',code=>code===0?fulfill():fail(Error(stderr.trim()||'HTML 动画编码失败。')));
  });
  done.catch(()=>{});
  return {worker,done};
}

export async function renderHtmlAnimation(options={}){
  return renderDocument(options,false,false);
}

// Only the bundled canvases are synchronous and fill their entire viewport.
// External documents always keep the original isolated, full-page capture path.
export function renderTemplateCanvas(options,still=false){
  return renderDocument(options,true,still);
}
async function renderDocument({html,output,start=0,seconds,width=960,height=540,viewportWidth=width,viewportHeight=height,fps=24,alpha=false,checkerboard=false},canvasOnly,still){
  const text=sourceText(html),metadata=inspectHtml(text);
  if(!onlyFinite(start,0,MAX_SOURCE_SECONDS)||!onlyFinite(seconds,.25,MAX_CLIP_SECONDS)||
    (metadata.duration!==null&&start+seconds>metadata.duration+.00001))throw localized('rangeInvalid','录制起止点不在可用范围；单次请选 0.25–15 秒。');
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<160||height<90||width>1280||height>720||width%2||height%2||
    !Number.isInteger(viewportWidth)||!Number.isInteger(viewportHeight)||viewportWidth<width||viewportHeight<height||viewportWidth>1280||viewportHeight>720||!supportedFps.has(fps))
    throw Error('不支持这个预览尺寸或帧率。');
  if(typeof output!=='string'||!isAbsolute(output)||!(still?/\.png$/iu:alpha?/\.mov$/iu:/\.mp4$/iu).test(output))throw Error('请提供有效的动画输出位置。');
  const {browser:executablePath,puppeteer}=await backend();
  const tempRoot=resolve(tmpdir()),dir=await mkdtemp(join(tempRoot,'avatar-html-animation-'));
  const intermediate=join(dir,alpha?'animation.mov':'animation.mp4'),deadline=Date.now()+85000;
  const limit=(p,ms,msg='HTML 动画渲染超时。请缩短区间或简化页面。')=>limited(deadline,p,ms,msg);
  let browser,codec;
  try{
    browser=await launchManaged(puppeteer,{executablePath,headless:true,timeout:10000,protocolTimeout:12000,
      args:['--no-first-run','--disable-background-networking','--disable-component-update','--disable-sync',
        '--disable-quic','--disable-gpu','--mute-audio','--proxy-server=http://127.0.0.1:9','--proxy-bypass-list=<-loopback>',
        '--host-resolver-rules=MAP * ~NOTFOUND','--force-webrtc-ip-handling-policy=disable_non_proxied_udp']});
    const page=await limit(browser.newPage(),8000);
    await limit(page.setViewport({width:viewportWidth,height:viewportHeight,deviceScaleFactor:1}),4000);
    await limit(page.setOfflineMode(true),4000);
    await limit(page.setRequestInterception(true),4000);
    page.on('request',req=>{
      if(req.isInterceptResolutionHandled())return;
      const url=req.url(),internal=!req.isNavigationRequest()&&/^(?:data|blob):/iu.test(url);
      if(url==='about:srcdoc'||url==='about:blank'||internal)void req.continue().catch(()=>{});
      else void req.abort('blockedbyclient').catch(()=>{});
    });
    page.on('dialog',dialog=>{void dialog.dismiss().catch(()=>{});});
    const background=alpha?'transparent':checkerboard?'conic-gradient(#e0e5ef 25%,#fafbff 0 50%,#e0e5ef 0 75%,#fafbff 0) 0 0/48px 48px':'white';
    await limit(page.setContent('<!doctype html><style>html,body{margin:0;overflow:hidden;background:'+background+'}iframe{display:block;width:100vw;height:100vh;border:0}</style>',{waitUntil:'domcontentloaded'}),5000);
    await limit(page.evaluate(source=>{
      const frame=document.createElement('iframe');
      frame.setAttribute('sandbox','allow-scripts');
      frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'; display-capture 'none'");
      frame.referrerPolicy='no-referrer';frame.srcdoc=source;
      return new Promise(resolve=>{frame.addEventListener('load',resolve,{once:true});document.body.append(frame);});
    },uploadDocument(text)),6500,'HTML 动画没能完成加载。请检查页面是否可离线运行。');
    const liveAt=performance.now(),frame=page.frames().find(f=>f.parentFrame()===page.mainFrame()&&f.url()==='about:srcdoc');
    if(!frame)throw localized('htmlOffline','动画没有保持在隔离的本地页面中。');
    await limit(frame.evaluate(()=>document.fonts?.ready),2500,'动画内的字体没有及时就绪。');
    const deterministic=await limit(frame.evaluate(()=>typeof window.avatarAnimation?.seek==='function'),2500);
    if(!deterministic&&start>MAX_ELAPSED_START)throw localized('htmlNeedsSeek','这个 HTML 不能直接跳到指定时间；普通录制仅支持从 0–15 秒开始。');
    const captureMode=deterministic?'seek':'elapsed',captureFps=deterministic?fps:Math.min(12,fps);
    const frames=Math.ceil(seconds*fps-1e-8),captures=Math.ceil(frames/fps*captureFps-1e-8);
    if(!still)codec=ffmpegWorker(intermediate,captureFps,frames,fps,width,height,alpha,canvasOnly);
    const screenshot=alpha?{type:'png',omitBackground:true}:{type:'jpeg',quality:88};
    let last;
    for(let i=0;i<captures;i++){
      const time=start+i/captureFps;
      if(canvasOnly){
        const encoded=await limit(frame.evaluate(({time,width,height})=>{
          window.avatarAnimation.seek(time);
          const canvas=document.querySelector('canvas');
          if(canvas?.width!==width||canvas.height!==height)throw Error('Invalid built-in canvas dimensions');
          return canvas.toDataURL('image/png').split(',')[1];
        },{time,width,height}),4000);
        last=Buffer.from(encoded,'base64');
        if(still){
          await writeFile(output,last,{flag:'wx'});
          return {width,height,frames:1};
        }
      }else if(deterministic){
        await limit(frame.evaluate(async t=>{
          await window.avatarAnimation.seek(t);
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        },time),2500,'动画没有完成指定时间点的绘制。');
      }else{
        const wait=liveAt+time*1000-performance.now();
        if(wait>0)await limit(delay(wait),MAX_ELAPSED_START*1000+1000);
        if(frame.detached||frame.url()!=='about:srcdoc')throw localized('htmlOffline','录制过程中动画离开了隔离页面。');
      }
      if(!canvasOnly&&(deterministic||!last||performance.now()-(liveAt+time*1000)<1000/captureFps))
        last=await limit(page.screenshot({...screenshot,captureBeyondViewport:false}),2500);
      if(!codec.worker.stdin.write(last))await limit(Promise.race([once(codec.worker.stdin,'drain'),codec.done.then(()=>{throw Error('动画编码提前结束。');})]),4000);
    }
    codec.worker.stdin.end();await limit(codec.done,12000);
    await copyFile(intermediate,output,constants.COPYFILE_EXCL);
    return {seconds:frames/fps,frames,width,height,fps,captureMode};
  }finally{
    if(codec?.worker.exitCode===null)codec.worker.kill();
    try{if(browser)await closeManaged(browser);}
    finally{
      if(dirname(dir)===tempRoot&&/^avatar-html-animation-[a-z0-9]{6}$/iu.test(basename(dir)))await rm(dir,{recursive:true,force:true}).catch(()=>{});
    }
  }
}
