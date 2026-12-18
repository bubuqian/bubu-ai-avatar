import {join} from 'node:path';
import {writeFile} from 'node:fs/promises';
import {editorialGraphic} from './editorial-render.mjs';
import {ff} from './render.mjs';
import {overlayWindow} from './animation-clip.mjs';
import {CORNERS,graphicValue,graphicSlots,overlayNoSpace} from './dist/presentation-options.js';
import {MOBILE_OUTPUT,VERTICAL_DECK,nativeWindow} from './dist/output-options.js';
import {contentLanguage,wrapText} from './render-text.mjs';

const font=()=>String(process.env.AVATAR_PRESENTATION_FONT||process.env.AVATAR_FONT||'Microsoft YaHei UI').replace(/[,\r\n]/gu,'');
const safe=v=>String(v||'').replace(/[{}\\\r\n]/gu,' ').trim();
const clock=t=>{const cs=Math.round(Math.max(0,t)*100);return '0:'+String(Math.floor(cs/6000)).padStart(2,'0')+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');};
const palette={paper:'201A14',ink:'F8F1E7',accent:'9FDEC7',muted:'AFC3C8',card:'40342A',bar:'A4E1CD',dim:'585047'};
const rect=(x,y,w,h,c)=>'{\\an7\\pos('+x+','+y+')\\p1\\1c&H'+c+'&}m 0 0 l '+w+' 0 l '+w+' '+h+' l 0 '+h+'{\\p0}';
const line=(text,x,y,size,c=palette.ink,anchor=7)=>'{\\an'+anchor+'\\pos('+x+','+y+')\\fs'+size+'\\1c&H'+c+'&}'+safe(text);
const wrap=(input,budget)=>wrapText(safe(input),budget);
export function graphicAss(visual,seconds){
  const rows=[],length=Math.max(1,seconds);
  const add=(str,layer=0,at=0)=>rows.push('Dialogue: '+layer+','+clock(at)+','+clock(length)+',Deck,,0,0,0,,'+str);
  const words=(value,x,y,size,step,width,max,color,at=0,anchor=7)=>wrap(value,width).slice(0,max)
    .forEach((part,i)=>add(line(part,x,y+i*step,size,color,anchor),2,at));
  const type=visual.kind,items=visual.items||[];
  const reveal=i=>visual.animation==='reveal'?Math.min(1.8,length*.45)*i/Math.max(1,items.length-1):0;
  add(rect(56,60,8,100,palette.accent));
  const english=contentLanguage(visual.language,[visual.title,visual.summary].join(' '))==='en';
  const badge=type==='source'?(english?'Web content':'网页正文'):(english?'Visual guide':'演示图解');
  add(line(badge,84,55,22,palette.accent),2);
  words(visual.title,84,96,46,53,46,2,palette.ink);
  if(type==='source'){
    words(visual.summary,86,230,31,50,68,9,palette.ink);
  }else if(type==='bars'){
    const max=Math.max(1,...items.map(i=>Number(i.value))),span=690;
    items.forEach((item,i)=>{
      const y=220+i*87,t=reveal(i),width=Math.max(2,Math.round(span*Number(item.value)/max));
      words(item.label,81,y,25,27,19,2,palette.ink,t);
      add(rect(376,y+8,span,26,palette.dim),0,t);
      add(rect(376,y+8,width,26,palette.bar),1,t);
      add(line(graphicValue(item,visual.unit),1194,y+1,28,palette.accent,9),2,t);
    });
  }else if(type==='number'){
    const item=items[0]||{};
    words(graphicValue(item,visual.unit),640,240,104,105,22,2,palette.accent,0,8);
    words(item.label,640,442,37,43,48,2,palette.ink,0,8);
  }else if(type==='compare'){
    items.forEach((i,n)=>{
      const x=80+(n%2)*570,y=225+Math.floor(n/2)*160,t=reveal(n);
      add(rect(x,y,530,120,palette.card),0,t);
      words(i.label,x+22,y+16,31,35,30,2,palette.ink,t);
      words(graphicValue(i,visual.unit),x+22,y+83,22,25,35,1,palette.accent,t);
    });
  }else if(type==='flow'||type==='diagram'){
    const count=items.length,w=Math.min(320,Math.floor((1120-24*(count-1))/count)),width=w*count+24*(count-1),start=(1280-width)/2;
    items.forEach((i,n)=>{
      const x=Math.round(start+n*(w+24)),y=276+(type==='diagram'&&n%2?38:0),t=reveal(n);
      add(rect(x,y,w,135,palette.card),0,t);
      words([i.label,graphicValue(i,visual.unit)].filter(Boolean).join(' · '),x+Math.round(w/2),y+31,29,38,Math.floor(w/17),2,palette.ink,t,8);
      if(n)add(line(type==='flow'?'→':'↔',x-12,y+55,24,palette.accent,8),2,t);
    });
  }else{
    items.forEach((i,n)=>{
      const y=230+n*80,t=reveal(n);add(rect(84,y+12,9,9,palette.accent),0,t);
      words([i.label,graphicValue(i,visual.unit)].filter(Boolean).join(' · '),109,y,40,45,46,1,palette.ink,t);
    });
  }
  if(type!=='source')words(visual.summary,84,594,28,36,71,2,palette.muted);
  return '[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n'+
    '[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\n'+
    'Style: Deck,'+font()+',32,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n\n'+
    '[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n'+rows.join('\n')+'\n';
}

export async function graphicPoster(dir,g,out){
  if(!/^(page|graphic)-\d{1,3}\.png$/u.test(out))throw Error('图解文件名无效');
  const sub=out.replace(/\.png$/u,'.ass');
  if(await editorialGraphic(g,join(dir,out),1,true))return;
  await writeFile(join(dir,sub),graphicAss({...g,animation:'still'},1),'utf8');
  await ff(dir,['-f','lavfi','-i','color=c=0x141a20:s=1280x720:r=24','-vf','subtitles='+sub,'-frames:v','1','-threads','1',out]);
}
export async function graphicTake(dir,g,frames,stem){
  if(!/^take-\d{2}(?:-a\d{2})?$/u.test(stem))throw Error('图解片段名无效');
  const sub=stem+'-graphic.ass',out=stem+'-graphic.mp4';
  const nonce=(await import('node:crypto')).randomBytes(4).toString('hex');
  const pending=stem+'-graphic-'+nonce;
  if(!await editorialGraphic(g,join(dir,pending+'.mp4'),frames/24)){
    await writeFile(join(dir,sub),graphicAss(g,frames/24),'utf8');
    await ff(dir,['-f','lavfi','-i','color=c=0x141a20:s=1280x720:r=24','-vf','subtitles='+sub,
      '-frames:v',String(frames),'-c:v','libx264','-preset','ultrafast','-crf','17','-pix_fmt','yuv420p','-threads','2',pending+'.mp4']);
  }
  await (await import('node:fs/promises')).rename(join(dir,pending+'.mp4'),join(dir,out));return out;
}

// Source decks are fitted rather than stretched in every presentation layout.
export function deckComposition(layout,corner='bottom-right',captions=false,presenterSide='left',nativeAspect){
  const fit=(width,height,color='0x141a20')=>'fps=24,scale='+width+':'+height+':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+width+':'+height+':(ow-iw)/2:(oh-ih)/2:color='+color+',setsar=1,setpts=PTS-STARTPTS';
  const frame=nativeAspect==='16:9'?nativeWindow(nativeAspect):null;
  // An occasional split in a wide show must not stretch the same presenter
  // into a 4:3 slot. Keep the full approved camera, fitting it into the slot.
  const p=(w,h)=>frame?
    `[1:v]fps=24,crop=${frame.width}:${frame.height}:${frame.x}:${frame.y},scale=${w}:-2:flags=lanczos,setsar=1,setpts=PTS-STARTPTS[person]`:
    '[1:v]fps=24,scale='+w+':'+h+',setsar=1,setpts=PTS-STARTPTS[person]';
  if(layout==='stack'){
    const {width:w,height:h}=MOBILE_OUTPUT,{pageTop,pageHeight,personTop,personHeight}=VERTICAL_DECK;
    const color='0x141a20';
    return '[0:v]'+fit(w,pageHeight,color)+',pad='+w+':'+personTop+':0:'+pageTop+':color='+color+'[deck];'+
      '[1:v]'+fit(w,personHeight,color)+'[person];[deck][person]vstack=inputs=2:shortest=1,pad='+w+':'+h+':0:0:color='+color+'[composed]';
  }
  if(layout==='board')return '[0:v]'+fit(1280,720)+'[composed]';
  if(layout==='pip'){
    const c=Object.hasOwn(CORNERS,corner)?corner:'bottom-right';
    const x=c.endsWith('left')?32:992,y=c.startsWith('top')?31:captions?435:497;
    return '[0:v]'+fit(1280,720)+'[deck];'+p(256,192)+';[deck][person]overlay='+x+':'+y+':shortest=1[composed]';
  }
  if(layout==='host'||layout==='split'){
    const host=layout==='host',w=host?830:640,side=1280-w,h=720,personW=host?824:628,personH=host?618:472;
    const right=!host&&presenterSide==='right';
    const canvas='[deck]pad=1280:720:'+(right?0:w)+':0:color=0x141a20[stage]';
    return '[0:v]'+fit(side,h)+'[deck];'+canvas+';'+p(personW,personH)+';[stage][person]overlay='+(right?646:6)+':'+(frame?'(H-h)/2':Math.round((720-personH)/2))+':shortest=1[composed]';
  }
  throw Error('演示版式不支持');
}

// The v1 graph stays available for old snapshots and their quality reruns.
export function deckCompositionV2(layout,plan,seconds,{presenterSide,animation,theme,nativeAspect}={}){
  const start='fps=24,setsar=1,setpts=PTS-STARTPTS';
  const fit=(w,h,color='0x141a20',x='(ow-iw)/2')=>`${start},scale=${w}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${w}:${h}:${x}:(oh-ih)/2:color=${color},setsar=1`;
  const crop=p=>`crop=${p.width}:${p.height}:${p.x}:${p.y}`;
  if(layout==='split'&&theme){
    const {presenter:p,slide:s}=plan;
    const paper='0x'+theme.colors[0].slice(1);
    return `[0:v]${fit(s.w,s.h,paper)},pad=1280:720:${s.x}:${s.y}:color=${paper}[deck];`+
      `[1:v]${start},${nativeAspect==='16:9'?crop(nativeWindow(nativeAspect))+',':''}scale=${p.w}:${p.h}:flags=lanczos,setsar=1[person];`+
      `[deck][person]overlay=${p.x}:${p.y}:shortest=1[composed]`;
  }
  if(layout==='board'||layout==='split')return deckComposition(layout,undefined,undefined,presenterSide,nativeAspect);
  if(layout==='stack'){
    const {width,page,person,captionTop,out}=plan;
    return `[0:v]${fit(width,page,'white')}[deck];[1:v]${start},${crop(plan.crop)},scale=${width}:${person}:flags=lanczos,setsar=1[person];`+
      `[deck][person]vstack=inputs=2:shortest=1,pad=${width}:${out}:0:0:color=0x141a20[composed]`;
  }
  if(layout==='pip'){
    const {x,y,d,paper,crop:region,deckWidth}=plan;
    const deck=deckWidth?fit(deckWidth,720,paper)+`,pad=1280:720:0:0:color=${paper}`:fit(1280,720,paper);
    const alpha="format=yuva444p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='255*clip((W/2-hypot(X-(W-1)/2,Y-(H-1)/2))*1.45,0,1)'";
    return `[0:v]${deck}[deck];[1:v]${start},crop=${region.span}:${region.span}:${region.x}:${region.y},scale=${d}:${d}:flags=lanczos,${alpha}[badge];`+
      `[deck][badge]overlay=${x}:${y}:shortest=1[composed]`;
  }
  const stage=`[1:v]${start},${crop(plan.cam)},scale=1280:720:flags=lanczos,setsar=1`;
  if(animation&&(animation.layer==='transparent'||animation.at||animation.until!=null)){
    const {startFrame,endFrame}=overlayWindow(animation,seconds);
    const alpha=animation.layer==='transparent';
    const {x,y,w,h}=alpha?{x:0,y:0}:plan.slot;
    const layer=alpha?`${start},format=rgba`:`${fit(w,h,'white')},pad=${w+4}:${h+4}:2:2:color=0xddd9ce`;
    // Delay the source itself as well as its visibility. Otherwise the entrance animation is skipped.
    return `${stage}[base];[0:v]${layer},settb=1/24,setpts=N+${startFrame}[deck];`+
      `[base][deck]overlay=${x}:${y}:alpha=straight:eof_action=repeat:enable='gte(n,${startFrame})*lt(n,${endFrame})'[composed]`;
  }
  if(layout==='layered')return stage+'[composed]';
  if(layout==='host'){
    if(!plan.slot)return `${stage}[base];[0:v]${fit(1280,720)}[deck];[base][deck]overlay=0:0:shortest=1:enable='gte(t,${Math.max(1,seconds-1.6).toFixed(3)})'[composed]`;
    const {x,y,w,h}=plan.slot;
    if(theme){
      // The framed slide fades into its measured, unoccluded slot, never
      // traveling over the face or resampling the presenter video.
      return `${stage}[base];[0:v]${fit(w,h,'white')},format=yuva444p,fade=in:d=0.22:alpha=1[deck];[base][deck]overlay=${x}:${y}:shortest=1[composed]`;
    }
    return `${stage}[base];[0:v]${fit(w,h,'white')},pad=${w+4}:${h+4}:2:2:color=0xddd9ce[deck];[base][deck]overlay=${x}:${y}:shortest=1[composed]`;
  }
  throw Error('演示版式不支持');
}

export function studioOverlay(graphic,sceneText,slots,seconds,add){
  const entries=graphic.items?.length?graphic.items:[{label:graphic.summary||graphic.title,value:''}];
  const safeSlots=graphicSlots(slots);
  if(!safeSlots.length)throw overlayNoSpace();
  const primary=safeSlots[0],contrast=graphic.kind==='compare'&&safeSlots.length===2;
  const metric=graphic.kind==='number';
  const theme={surface:'28313B',paper:'F4F3FA',dark:'232529',ink:'F7F6F1',accent:'9DE5FF',blue:'884836',neutral:'DDDDD5'};
  const shrink=s=>Math.max(19,Math.min(34,Math.floor(s.w/10)));
  const labelText=(s,x,y,fs,c,from,to,layer=2,drift=8)=>{
    add(`{\\an7\\move(${x+drift},${y},${x},${y},0,260)\\fad(210,100)\\fs${fs}\\bord0\\shad0\\1c&H${c}&}${safe(s)}`,from,to,layer);
  };
  const card=(x,y,w,h,from,to,base=theme.surface)=>add(rect(x,y,w,h,base).replace('\\p1','\\p1\\bord0\\shad0\\1a&H12&\\fad(210,120)'),from,to,1);
  const speech=String(sceneText||''),usable=Math.max(.6,seconds-.5);
  const offsets=entries.map((item,i)=>{
    const raw=speech.indexOf(item.label);
    const candidate=raw<0?(i*.68/Math.max(1,entries.length-1)):(raw/Math.max(1,speech.length));
    return Math.round((.25+Math.min(.81,candidate)*usable)*100)/100;
  });
  for(let i=1;i<offsets.length;i++)offsets[i]=Math.min(seconds-.45,Math.max(offsets[i],offsets[i-1]+.4));
  if(metric){
    const item=entries[0],fs=shrink(primary),{x,y,w,h}=primary;
    const from=Math.min(offsets[0],seconds-.6),digits=graphicValue(item,graphic.unit);
    card(x,y,w,Math.min(149,h),from,seconds,theme.paper);
    labelText(wrap(item.label,Math.floor(w/(fs*.55))).slice(0,1)[0]||'',x+15,y+13,fs,theme.dark,from,seconds);
    labelText(digits,x+15,y+55,Math.round(Math.max(28,Math.min(68,Math.floor(w/Math.max(3,[...digits].length))*.93))),theme.blue,from+.08,seconds);
    return;
  }
  const columns=contrast?safeSlots: [primary];
  entries.forEach((item,i)=>{
    const spot=columns[i%columns.length],index=Math.floor(i/columns.length),count=Math.ceil(entries.length/columns.length),fs=shrink(spot);
    const pathway=graphic.kind==='flow'||graphic.kind==='diagram';
    const boxH=Math.min(contrast?84:68,Math.max(39,Math.floor((spot.h-3)/count)-5));
    const x=spot.x,y=spot.y+index*(boxH+5),start=offsets[i];
    if(index*(boxH+5)+boxH>spot.h)throw overlayNoSpace();
    const suffix=item.value&&graphic.kind!=='bars'?' · '+graphicValue(item,graphic.unit):'';
    const offset=pathway?42:16;
    const width=Math.floor((spot.w-offset-11)/(fs*.54));
    const lines=wrap(item.label+suffix,width).slice(0,boxH>=54?2:1);
    card(x,y,spot.w,boxH,start,seconds,contrast?theme.paper:theme.surface);
    const marker=contrast?(spot.side==='left'?'C47751':'537BC8'):theme.accent;
    add(rect(x+1,y+6,4,boxH-12,marker).replace('\\p1','\\p1\\bord0\\shad0\\fad(180,110)'),start,seconds,2);
    if(pathway)labelText(String(i+1).padStart(2,'0'),x+11,y+10,17,marker,start,seconds,3,3);
    lines.forEach((str,k)=>labelText(str,x+offset,y+(boxH-lines.length*(fs+3))/2+2+k*(fs+3),fs,contrast?theme.dark:theme.ink,start,seconds));
    if(graphic.kind==='bars'){
      const max=Math.max(1,...entries.map(t=>Number(t.value))),bar=Math.round((spot.w-48)*Number(item.value)/max);
      const by=y+boxH-10;
      add(rect(x+14,by,bar,5,theme.accent).replace('\\p1','\\p1\\bord0\\shad0\\fscx0\\t(0,450,\\fscx100)'),start,seconds,2);
      labelText(graphicValue(item,graphic.unit),x+spot.w-52,y+6,Math.max(14,fs-6),theme.accent,start,seconds);
    }
  });
}
