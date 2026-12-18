import {execFile} from 'node:child_process';
import {isDeepStrictEqual,promisify} from 'node:util';
import {access,readFile,rename,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {sampleGreen,keyedOverlay} from './key.mjs';
import {framePlan,withTailAnchor} from './profile.mjs';
import {deckComposition,deckCompositionV2,graphicTake,studioOverlay} from './presentation-render.mjs';
import {layoutFor,fitInsideSlot} from './presentation-layout.mjs';
import {PRESENTATION_COMPOSITION,PREVIOUS_PRESENTATION_COMPOSITION,presenterSideFor,overlayNoSpace,usesNativeGraphics,isCollectionStyle} from './dist/presentation-options.js';
import {MOBILE_OUTPUT,VERTICAL_DECK,NATIVE_AVATAR,WIDE_OUTPUT,WIDE_CROP_HEIGHT,validWideTop,portraitCrop,nativeVideoSize,nativeWindow} from './dist/output-options.js';
import {renderMotionLayer} from './studio-motion.mjs';
import {editorialLayer} from './editorial-render.mjs';
import {chartBeats} from './editorial-layer.mjs';
import {EXPLAINER_VERSION} from './dist/explainer-options.js';
import {contentLanguage,wrapText} from './render-text.mjs';
import {renderedCaptions} from './caption-tools.mjs';
import {showTheme,themeCaption,packageLayer,themedSplit} from './theme-packaging.mjs';

export const exec=promisify(execFile);
export const ff=(cwd,args,more={})=>exec(process.env.AVATAR_FFMPEG||'ffmpeg',['-nostdin','-hide_banner','-loglevel','error','-n',...args],{cwd,windowsHide:true,timeout:300000,maxBuffer:2*1024*1024,...more});
export async function probe(cwd,path,count=false){
  const out=await exec(process.env.AVATAR_FFPROBE||'ffprobe',['-v','error',...(count?['-count_frames']:[]),'-show_streams','-show_format','-of','json',path],{cwd,windowsHide:true,timeout:120000,maxBuffer:500000});
  return JSON.parse(out.stdout);
}
export async function normalizeAudio(cwd,source,stem,{tailAnchor=false,tailProfile}={}){
  const nonce=randomBytes(4).toString('hex'),wav=`${stem}-${nonce}.wav`, temporary=`${stem}-${nonce}-aligned.wav`, aligned=`${stem}-aligned.wav`;
  await ff(cwd,['-i',source,'-map','0:a:0','-vn','-ar','48000','-ac','1','-c:a','pcm_s16le',wav]);
  const a=(await probe(cwd,wav)).streams[0];
  const duration=Number(a.duration_ts);
  const timing=withTailAnchor(framePlan(duration),tailAnchor,tailProfile);
  await ff(cwd,['-i',wav,'-af',`apad=whole_len=${timing.frames*2000}`,'-c:a','pcm_s16le',temporary]);
  await rename(join(cwd,temporary),join(cwd,aligned));
  return {...timing,aligned};
}
// A crash can leave just one half of the alignment cache. Reuse only a
// consistent pair; never align an already padded track as the input.
export async function alignedForJob(cwd,stem,source,options){
  const meta=join(cwd,stem+'.json'),aligned=stem+'-aligned.wav';
  try{
    const cached=JSON.parse(await readFile(meta,'utf8'));
    if(cached?.aligned===aligned&&Number.isSafeInteger(cached.samples)){
      let expected;
      try{expected=withTailAnchor(framePlan(cached.samples),options.tailAnchor,options.tailProfile);}
      catch{/* Out-of-range legacy metadata; reconstruct from the approved asset. */}
      if(expected&&['frames','generated','seconds','tail'].every(k=>isDeepStrictEqual(expected[k],cached[k]))){
        const wav=await readFile(join(cwd,aligned));
        // FFmpeg emits 48 kHz mono PCM16, 2,000 samples per video frame.
        if(wav.length>=44+expected.frames*4000&&wav.toString('ascii',0,4)==='RIFF'&&
           wav.readUInt32LE(4)+8===wav.length&&wav.toString('ascii',8,12)==='WAVE')return cached;
      }
    }
  }catch(e){
    if(e.code!=='ENOENT'&&!(e instanceof SyntaxError))throw e;
  }
  const timing=await normalizeAudio(cwd,await source(),stem,options);
  const pending=meta+'.pending';
  await writeFile(pending,JSON.stringify(timing,null,2)+'\n','utf8');
  await rename(pending,meta);
  return timing;
}
const protect = v => String(v||'').replace(/[{}]/gu,c=>c==='{'?'（':'）').replace(/\\/gu,'／');
const clock = t => {const cs=Math.max(0,Math.round(t*100));return `${Math.floor(cs/360000)}:${String(Math.floor(cs/6000)%60).padStart(2,'0')}:${String(Math.floor(cs/100)%60).padStart(2,'0')}.${String(cs%100).padStart(2,'0')}`;};
const textRow = (text,x,y,size,c='F4F1EC',anchor=7)=>`{\\an${anchor}\\pos(${x},${y})\\fs${size}\\1c&H${c}&}${protect(text)}`;
const wrappedRow=(text,limit,...style)=>textRow(wrapText(text,limit*2).join('\n'),...style).replaceAll('\n','\\N');
const captionStyles=Object.freeze({
  classic:'\\bord2.4\\1c&HFFFFFF&\\3c&H26201B&',
  warm:'\\bord2.6\\1c&H88E4FF&\\3c&H1A1726&',
  contrast:'\\b1\\bord3.5\\1c&HFFFFFF&\\3c&H000000&'
});
// The translation is a separate ASS event. Keep its baseline fixed even for
// unusually wide Latin words. WrapStyle 2 does not wrap overflowing text.
function translationRow(text,w,y,portrait,style,theme,band){
  const size=portrait?25:27;
  let em=0;
  for(const ch of text)em+=/[a-ln-vx-z0-9 .,;:'!?-]/u.test(ch) ? .62 : /[A-LN-VX-Z]/u.test(ch) ? .8 : 1;
  const scale=Math.min(100,Math.floor(100*(w-64)/(size*em)));
  const look=theme&&style==='classic'?themeCaption(theme,true,band):captionStyles[style==='contrast'?'contrast':'classic'];
  return `{\\an2\\pos(${w/2},${y})\\fs${size}\\fscx${scale}${look}}${protect(text)}`;
}
export function ass(scene,project,w,h,seconds,layout,themeBand=false){
  const english=contentLanguage(scene.language,scene.text)==='en';
  const rows=[];const add=(s,from=0,to=seconds,layer=0)=>rows.push(`Dialogue: ${layer},${clock(from)},${clock(to)},Studio,,0,0,0,,${s}`);
  if(layout&&scene.layout==='layered'&&scene.graphic&&!scene.animationHtml)studioOverlay(scene.graphic,scene.text,layout,seconds,add);
  if(project.mode==='lecture'&&!project.presentation&&!project.explainer&&scene.visual.title){
    const {kind,title,body,value}=scene.visual;
    const compact=scene.layout==='host'||scene.layout==='key';
    const x=scene.layout==='host'?925:scene.layout==='split'?696:86;
    const y=scene.layout==='host'?187:132;
    add(`{\\an7\\pos(${x-20},${y-23})\\p1\\bord0\\shad0\\1c&H363022&\\1a&H12&}m 0 0 l ${compact?302:scene.layout==='split'?500:900} 0 l ${compact?302:scene.layout==='split'?500:900} ${compact?342:305} l 0 ${compact?342:305}{\\p0}`);
    add(textRow(english?'Key point':'知识卡',x,y,20,'DFCD82'),0,seconds,1);
    add(wrappedRow(title,compact?8:scene.layout==='split'?13:22,x,y+40,compact?31:41),0,seconds,1);
    if(value)add(textRow(value,x,y+(compact?162:120),compact?30:52,'DFCD82'),0.12,seconds,1);
    if(body){
      if(kind==='steps'||kind==='compare'){
        const lines=body.split(/[|｜]/u).slice(0,3);
        lines.forEach((s,i)=>add(wrappedRow(s,compact?12:25,x,y+(compact?205:183)+i*34,compact?23:26),Math.min(.15+.36*i,seconds-.05),seconds,1));
      }else add(wrappedRow(body,compact?12:scene.layout==='split'?18:30,x,y+(compact?198:183),compact?22:27),0,seconds,1);
    }
  }
  if(project.captions){
    const portrait=project.outputFormat==='portrait';
    const {style,cues}=renderedCaptions(scene,portrait,seconds);
    const theme=showTheme(project);
    const look=theme&&style==='classic'?themeCaption(theme,false,themeBand):captionStyles[style];
    const baseline=portrait?(project.presentation?(layout?h-26:VERTICAL_DECK.captionY):h-118):h-53;
    // The mobile slide layout has a fixed 90 px subtitle band. Keep both lines
    // inside it without shifting the speaker, slides or untranslated videos.
    const y=cues.some(c=>c.translation)?Math.min(baseline,h-42):baseline;
    for(const cue of cues){
      add(`{\\an2\\pos(${w/2},${y})\\fs${portrait?36:37}${look}}${protect(cue.text)}`,cue.start,cue.end,3);
      if(cue.translation)add(translationRow(cue.translation,w,y+31,portrait,style,theme,themeBand),cue.start,cue.end,3);
    }
  }
  if(project.aiLabel)add(textRow(english?'AI-generated':'AI 生成 / 演绎',w-29,25,19,'EBE2D8',9),0,seconds,3);
  const font=process.env.AVATAR_FONT||'Microsoft YaHei UI';
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${w}\nPlayResY: ${h}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Studio,${font},28,&H00FFFFFF,&H00FFFFFF,&H601D1C24,&H40000000,0,0,0,0,100,100,0,0,1,1,0,7,24,24,24,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${rows.join('\n')}\n`;
}
export function sizeFor(mode,format){
  const size=format==='portrait'?MOBILE_OUTPUT:mode==='talk'&&format!=='wide'?NATIVE_AVATAR:WIDE_OUTPUT;
  return [size.width,size.height];
}
// Compute the composition after HTML capture. The source graphic remains on
// the scene for provenance and editing, but it must not render a second time.
export function compositionPlan(scene,project){
  const camera=scene.layout!=='board';
  const explainer=project.explainer?.version===EXPLAINER_VERSION;
  const cornerOnly=project.presentationComposition===PRESENTATION_COMPOSITION;
  const v2=project.presentation&&(cornerOnly||project.presentationComposition===PREVIOUS_PRESENTATION_COMPOSITION);
  const studioHtml=project.presentation?.mode==='studio'&&scene.animationHtml;
  if(studioHtml&&(!v2||!scene.animation||!scene.broll))
    throw Object.assign(Error('找不到已渲染的 HTML 动画。'),{uiId:'animation.sourceMissing'});
  const animationOverlay=Boolean((explainer||studioHtml)&&scene.layout==='layered'&&scene.animation&&scene.broll);
  const alpha=animationOverlay&&scene.animation.layer==='transparent';
  const layered=(v2||explainer)&&scene.layout==='layered'&&!animationOverlay;
  const compositionLayout=animationOverlay&&!alpha?'host':explainer&&camera?'layered':scene.layout;
  return {camera,explainer,cornerOnly,v2,animationOverlay,alpha,layered,compositionLayout};
}
export async function renderScene(cwd,scene,project,timing,{output,anchorFrame,layoutResult,savedLayout,designOverride}={}){
  const {frames,seconds,aligned}=timing;
  const {nativeAspect}=project;
  const nativeFrame=nativeAspect==='16:9'||nativeAspect==='9:16'?nativeWindow(nativeAspect):null;
  const trimEdge=nativeFrame?`crop=${nativeFrame.width}:${nativeFrame.height}:${nativeFrame.x}:${nativeFrame.y},`:'';
  const [w,h]=sizeFor(project.mode,project.outputFormat),out=output||`take-${scene.id}.mp4`,txt=out.replace(/\.mp4$/u,'.ass');
  if(!/^take-\d\d(?:-a\d\d)?\.mp4$/u.test(out))throw Error('片段输出名无效');
  const {camera,explainer,cornerOnly,v2,animationOverlay,alpha,layered,compositionLayout}=compositionPlan(scene,project);
  const visualFile=scene.broll||((project.presentation||explainer)&&scene.graphic&&!layered?
    await graphicTake(cwd,{...scene.graphic,chartBeats:chartBeats(scene,seconds),graphicStyle:project.graphicStyle,
      language:contentLanguage(scene.language,scene.text)},frames,out.slice(0,-4)):'');
  const hasAux=Boolean(visualFile)&&project.mode==='lecture';
  if(camera){
    const p=(await probe(cwd,scene.avatar)).streams.find(s=>s.codec_type==='video');
    const {width,height}=nativeVideoSize(nativeAspect);
    const n=Number(p?.nb_frames),duration=Number(p?.duration);
    if(!p||p.width!==width||p.height!==height||p.avg_frame_rate!=='24/1'||(Number.isFinite(n)?n<frames:!Number.isFinite(duration)||duration<seconds-.042))
      throw Error(`片段 ${scene.id}：口播素材必须是 ${width}×${height} / 24 fps，且覆盖整条音轨 / Shot ${scene.id}: use a ${width}×${height} presenter clip at 24 fps covering the entire narration.`);
  }
  const editorial=usesNativeGraphics(project.graphicStyle);
  const theme=(v2||explainer)?showTheme(project):undefined;
  const layout=(v2||explainer)?(savedLayout||await layoutFor(cwd,{visual:visualFile,avatar:scene.avatar,anchor:anchorFrame,layout:compositionLayout,frames,captions:project.captions,corner:scene.corner,layered:layered||alpha||(explainer&&camera&&!animationOverlay),cornerOnly,tightInset:editorial,nativeAspect})):null;
  if(theme&&compositionLayout==='split'&&(!layout.slide||!layout.presenter)){
    const slide=(await probe(cwd,visualFile)).streams.find(s=>s.codec_type==='video');
    Object.assign(layout,themedSplit(slide.width,slide.height,presenterSideFor(project.presentation)));
    if(nativeFrame)layout.presenter=fitInsideSlot(layout.presenter,nativeFrame.width/nativeFrame.height);
  }
  if(layered&&(!scene.graphic||!layout.left&&!layout.right))throw overlayNoSpace();
  if(animationOverlay&&!alpha&&!layout.slot)throw Object.assign(Error('找不到不挡住人物的动画位置，请改用全屏图解'),{uiId:'animation.noSlot'});
  if(layout&&layoutResult)Object.assign(layoutResult,layout);
  // An explicit post-production revision wins. Keep existing Folio/Editorial
  // projects on their original motion path; new collections own their callouts.
  const design=designOverride||(!theme&&!isCollectionStyle(project.graphicStyle)&&project.presentation?.design);
  const repeat=alpha&&scene.animation.fit!=='loop'?[]:['-stream_loop','-1'];
  const arg=hasAux?[...repeat,'-i',visualFile]:['-f','lavfi','-i',`color=c=0x1a2632:s=${w}x${h}:r=24`];
  if(camera)arg.push('-i',scene.avatar);
  arg.push('-i',aligned);
  const styled=layered&&scene.graphic&&design;
  const motion=layered&&scene.graphic?.chartVersion===1?await editorialLayer(scene,layout,seconds,project.graphicStyle,design)
    :styled?await renderMotionLayer(cwd,{graphic:scene.graphic,layout,seconds,design,spoken:scene.text,stem:scene.id})
    :layered&&editorial?await editorialLayer(scene,layout,seconds,project.graphicStyle):null;
  if(motion)arg.push('-i',motion.path);
  let chrome;
  try{
  if(theme)chrome=await packageLayer(project,scene,compositionLayout,layout,seconds);
  if(chrome)arg.push('-i',chrome.path);
  await writeFile(join(cwd,txt),ass(scene,project,w,h,seconds,motion?null:layout,
    !!chrome&&['split','stack'].includes(compositionLayout)),'utf8');
  const stage=`[0:v]fps=24,scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,setpts=PTS-STARTPTS[deck]`;
  const fitted=(width,height)=>`fps=24,trim=end_frame=${frames},setpts=PTS-STARTPTS,${trimEdge}scale=${width}:${height}${nativeFrame?':flags=lanczos':''},setsar=1`;
  // Browser capture can produce full-range 601 while H3 emits limited-range
  // 709. Convert actual samples, not just H.264 tags, before stream-copy joins.
  const deliver=`scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=range=limited:colorspace=bt709,subtitles=${txt}[v]`;
  let filter;
  if(project.presentation||explainer){
    filter=v2||explainer?deckCompositionV2(compositionLayout,layout,seconds,{presenterSide:presenterSideFor(project.presentation),nativeAspect,
      animation:animationOverlay?scene.animation:null,theme:chrome?theme:null}):deckComposition(scene.layout,scene.corner,project.captions,undefined,nativeAspect);
    let base='composed',index=camera?3:2;
    if(motion){
      filter+=`;[composed][${index++}:v]overlay=x=${motion.x}:y=${motion.y}:alpha=straight:format=auto[motion]`;
      base='motion';
    }
    if(chrome){
      filter+=`;[${base}][${index}:v]overlay=x=0:y=${chrome.y}:alpha=straight:format=auto:eof_action=repeat[themed]`;
      base='themed';
    }
    filter+=`;[${base}]${deliver}`;
  }
  else if(!camera)filter=`${stage};[deck]${deliver}`;
  else if(nativeFrame&&(project.mode==='talk'||scene.layout==='host'&&!hasAux)){
    filter=`[1:v]${fitted(w,h)},${deliver}`;
  }
  else if(project.mode==='talk'&&project.outputFormat==='portrait'){
    const crop=portraitCrop(project.portraitAlign,project.portraitFraming);
    filter=`[1:v]fps=24,trim=end_frame=${frames},setpts=PTS-STARTPTS,crop=${crop.width}:${crop.height}:${crop.left}:${crop.top},scale=${w}:${h}:flags=lanczos,setsar=1,${deliver}`;
  }
  else if(project.mode==='talk'&&project.outputFormat==='wide'){
    const start=`[1:v]fps=24,trim=end_frame=${frames},setpts=PTS-STARTPTS`;
    if(project.wideCropTop!==undefined){
      if(!validWideTop(project.wideCropTop))throw Error('宽屏裁切位置无效 / Invalid widescreen crop offset');
      filter=`${start},crop=iw:${WIDE_CROP_HEIGHT}:0:${project.wideCropTop},scale=${w}:${h}:flags=lanczos,setsar=1,${deliver}`;
    }else{
      // The sharp layer always retains the whole frame. Blur the background
      // only, before the overlay, and burn captions once on the final canvas.
      filter=`${start},split[plate][host];[plate]scale=${w}:-2,crop=${w}:${h},setsar=1,gblur=sigma=30:steps=2[soft];`+
        `[host]scale=-2:${h}:flags=lanczos,setsar=1[sharp];[soft][sharp]overlay=(W-w)/2:0:shortest=1,${deliver}`;
    }
  }
  else if(project.mode==='talk')filter=`[1:v]${fitted(w,h)},${deliver}`;
  else if(scene.layout==='key'){
    // Use the approved native-resolution key, despill and alpha handling.
    const {hex}=await sampleGreen((args,opts)=>ff(cwd,args,opts),scene.avatar,[0.1,seconds/2,seconds-.18],['44:44:6:6','44:44:iw-50:6']);
    const place=nativeFrame?[864,486,416,234]:[882,662,422,58];
    filter=`${stage};${keyedOverlay({frames,hex,place}).replace('[0:v]','[deck]').replace('[1:v]trim',`[1:v]fps=24,${trimEdge}trim`)},${deliver}`;
  }else{
    const [sw,sh,x,y]=scene.layout==='host'?[902,676,12,22]:scene.layout==='split'?[636,477,24,105]:[320,240,922,382];
    const slot=nativeFrame?fitInsideSlot({x,y,w:sw,h:sh},nativeFrame.width/nativeFrame.height):{x,y,w:sw,h:sh};
    filter=`${stage};[1:v]${fitted(slot.w,slot.h)}[person];[deck][person]overlay=x=${slot.x}:y=${slot.y}:shortest=1,${deliver}`;
  }
  const pending=`render-${randomBytes(6).toString('hex')}.partial.mp4`;
  await ff(cwd,[...arg,'-filter_complex_threads','2','-filter_complex',filter,'-map','[v]','-map',`${camera?2:1}:a:0`,
    '-frames:v',String(frames),'-c:v','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p','-threads','4',
    '-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','iec61966-2-1',
    '-ar','48000','-ac','1','-c:a','aac','-b:a','160k','-movflags','+faststart',pending]);
  await rename(join(cwd,pending),join(cwd,out));
  return out;
  }finally{await Promise.all([motion?.close(),chrome?.close()]);}
}
export async function finish(cwd,files,timings,mode,{output='final.mp4',outputFormat,onVerify}={}){
  if(!/^final(?:-r\d{2,3})?\.mp4$/u.test(output))throw Error('成片输出名无效');
  const concat=files.map((f,i)=>`file '${f}'\nduration ${(timings[i].frames/24).toFixed(8)}`).join('\n');
  const audio=timings.map(t=>`file '${t.aligned}'`).join('\n');
  await writeFile(join(cwd,'video.ffconcat'),`ffconcat version 1.0\n${concat}\n`);
  await writeFile(join(cwd,'audio.ffconcat'),`ffconcat version 1.0\n${audio}\n`);
  const start=performance.now();let seconds=0;
  if(!await access(join(cwd,output)).then(()=>true,()=>false)){
    const temp=`final-${randomBytes(5).toString('hex')}.mp4`;
    await ff(cwd,['-f','concat','-safe','1','-i','video.ffconcat','-f','concat','-safe','1','-i','audio.ffconcat',
      '-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','160k','-movflags','+faststart',temp]);
    seconds=(performance.now()-start)/1000;
    // Validate the new file before publishing it as this revision.
    await verify(temp);
    await rename(join(cwd,temp),join(cwd,output));
  }else{
    await verify(output);
  }
  return {frames:timings.reduce((n,t)=>n+t.frames,0),seconds,out:output,videoSeconds:timings.reduce((n,t)=>n+t.frames,0)/24};
  async function verify(file){
    await onVerify?.();
    const {streams}=await probe(cwd,file,true),v=streams.find(s=>s.codec_type==='video'),a=streams.find(s=>s.codec_type==='audio');
    const frames=timings.reduce((n,t)=>n+t.frames,0),[w,h]=sizeFor(mode,outputFormat),audioDuration=Number(a?.duration);
    if(v?.width!==w||v.height!==h||v.avg_frame_rate!=='24/1'||Number(v.nb_read_frames)!==frames||
      !Number.isFinite(audioDuration)||Math.abs(audioDuration-frames/24)>.05)throw Error('成片验收失败：分辨率、帧数或音画时长异常');
  }
}
