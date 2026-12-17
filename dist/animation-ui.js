import {uiLanguage} from './ui-language.js';

const videoPattern=/\.(mp4|webm|mov)$/iu;
const htmlPattern=/\.html?$/iu;
const previewPath=/^\/(?:assets\/a-[a-f0-9]{16}\.(?:mp4|webm|mov)|animation-preview\/preview-[a-f0-9]{24}\.mp4)$/iu;
const PREVIEW_LIMIT=15,HTML_LIMIT=300,MIN_PREVIEW=.25,FRAME=1/24,EPS=1e-5,MAX_HTML_BYTES=2*1024*1024;
const defaultRange=()=>({start:0,end:null,fit:'hold'});
const COPY={
  heading:['动画素材与截取范围','Animation source and trim'],
  intro:['使用视频，或上传本地 HTML。先预览，再确定使用哪几秒；音轨仍使用本段旁白。','Use a video or upload local HTML. Preview it, then select a range. The scene keeps its narration.'],
  choose:['上传视频或 HTML','Upload video or HTML'],
  studioChoose:['上传 HTML 动画','Upload HTML animation'],
  studioOverlay:['可选：用透明 HTML 替代原图解。保留人物和旁白，为脸部、手势与字幕留空。','Optional: replace the graphic with transparent HTML. Keep the presenter and voice; leave room for the face, hands and captions.'],
  studioBoard:['可选：用全屏 HTML 替代原图解。保留旁白、原始数据和引用。','Optional: show full-screen HTML instead of the graphic. Keep the narration, source data and citations.'],
  studioRemove:['恢复原图解','Restore original graphic'],
  studioType:['请选择自包含的 HTML 动画文件。','Select a self-contained HTML animation.'],
  empty:['尚未选择动画素材。','No animation source selected.'],
  html:['HTML 动画','HTML animation'],video:['视频素材','Video source'],
  duration:['素材 {seconds} 秒','{seconds} s source'],
  unknown:['总时长未知，可指定预览窗口。','Unknown total duration. Choose a preview window.'],
  full:['从开始使用，结束位置自动确定','From the start, ending automatically'],
  start:['素材开始（秒）','Source start (s)'],end:['素材结束（秒，留空自动）','Source end (s; blank = auto)'],
  fit:['画面短于旁白时','If shorter than narration'],hold:['停在最后一帧','Hold last frame'],loop:['循环所选区间','Loop selected range'],
  placement:['在本段中显示','Show in this segment'],
  layer:['叠加方式','Placement'],
  auto:['自动避开人物','Auto · beside presenter'],
  transparent:['全画幅透明叠加','Full-frame alpha'],
  at:['入场（秒）','Show from (s)'],until:['消失（秒）','Hide at (s)'],toEnd:['留空到片尾','Blank = segment end'],
  sceneRange:['从本段开头计时 · 旁白 {seconds} 秒','Timed from the start of this segment · {seconds} s narration'],
  scenePending:['从本段开头计时。采用音轨后可核对时长。','Times are relative to this segment. Choose a track to check the duration.'],
  layerTip:['按 1280 × 720 全画幅叠加。HTML 要有透明背景，并由你为人脸和字幕留空。素材预览用棋盘格表示透明区域。','Fills the 1280 × 720 frame. Use HTML with a transparent background and leave room for the face and captions. The source preview shows transparency on a checkerboard.'],
  showing:['本段第 {at}–{until} 秒显示，共 {duration} 秒。','Visible from {at} to {until} s in this segment ({duration} s).'],
  showingToEnd:['本段第 {at} 秒开始显示，持续到片尾。','Visible from {at} s to the end of this segment.'],
  windowCut:['只显示窗口内的部分，播放速度不变。','Only the part that fits is shown. Playback speed is unchanged.'],
  placementRange:['入场和消失时间须在 0–3600 秒内，至少相隔一帧。','Use times from 0 to 3600 s. Leave at least one frame between showing and hiding.'],
  placementEnd:['请在旁白结束前留出至少一帧，消失时间不能超过 {seconds} 秒。','Leave at least one frame before the narration ends. Hide no later than {seconds} s.'],
  resetPlacement:['恢复整段显示','Show for full segment'],
  named:['选择动画的预设区间','Named HTML ranges'],noNamed:['选择一个区间…','Choose a range…'],
  previewStart:['从素材第几秒录预览','Preview from source time (s)'],
  play:['预览素材','Preview source'],reload:['重新渲染预览','Render preview again'],
  markIn:['设为开始','Set start'],markOut:['设为结束','Set end'],
  now:['素材第 {seconds} 秒','Source time: {seconds} s'],
  window:['预览覆盖素材第 {start}–{end} 秒。时间轴显示该预览片段的相对时间。','Preview covers {start}–{end} s in the source. The player shows time relative to this preview.'],
  selected:['已选第 {start}–{end} 秒（共 {seconds} 秒）','Selected {start}–{end} s ({seconds} s total)'],
  automatic:['从第 {start} 秒起，结束自动确定','From {start} s, ending automatically'],
  fullReset:['恢复默认区间','Reset range'],remove:['不用这份动画','Detach animation'],
  uploading:['正在准备素材…','Preparing source…'],rendering:['正在渲染预览…','Rendering preview…'],
  range:['开始不能为负数；结束必须比开始至少晚一帧。','Start must be nonnegative; end must be at least one frame after start.'],
  bounds:['所选时间不能超出素材时长。','The selected time is outside the source duration.'],
  overNarration:['所选素材比本段旁白长。请缩短区间，素材不会被自动截断或加速。','The selected material is longer than this scene’s narration. Shorten the range; it will not be silently trimmed or accelerated.'],
  elapsedLimit:['没有声明时间轴的 HTML 只能从第 0–15 秒开始录制预览。','HTML without a declared timeline can only start preview recording between 0 and 15 s.'],
  tooShort:['剩余区间不足 0.25 秒，不能录制预览。','Less than 0.25 s remain in this preview range.'],
  minimumHtml:['HTML 动画的有效区间须至少 0.25 秒；没有保存这次改动。','The HTML animation range must be at least 0.25 s. The change was not saved.'],
  htmlSize:['请上传不超过 2 MB 的自包含 HTML。','Upload a self-contained HTML file no larger than 2 MB.'],
  renderTimeout:['预览渲染超时。可以尝试从更早的位置开始，或者缩短你的 HTML 动画。','Preview rendering timed out. Try an earlier starting point or a shorter HTML animation.'],
  fileType:['请选择 MP4、WebM、MOV 或 HTML 文件。','Choose an MP4, WebM, MOV, or HTML file.'],
  failure:['无法预览或保存动画：{detail}','Unable to preview or save the animation: {detail}'],
  unsupported:['浏览器无法直接播放这个视频文件。','This browser cannot play the video file.'],
  details:['截取范围与预览','Preview and trim']
};
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
const control=type=>{const node=el('input');node.type=type;return node;};
const button=(handler,className)=>{const node=el('button','',className);node.type='button';node.onclick=handler;return node;};
const positive=value=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:null;
const seconds=(value,empty)=>value===''?empty:Number(value);
const round=value=>Math.round(value*100)/100;
const format=value=>String(round(value));

function cleanMeta(asset,fileName,raw){
  const duration=positive(raw?.duration);
  const windows=(Array.isArray(raw?.windows)?raw.windows:[]).slice(0,24).filter(w=>
    typeof w?.title==='string'&&Number.isFinite(w.start)&&w.start>=0&&positive(w.end)&&w.end>w.start&&(!duration||w.end<=duration)
  ).map(w=>({title:w.title.slice(0,120),start:w.start,end:w.end}));
  return {asset,name:String(fileName??'').slice(0,180),duration,windows};
}

/** The browser plays local video only, never uploaded HTML source. HTML previews are rendered by the isolated backend. */
export function attachAnimationUI({root,scene,upload,request,t,onChange,onUploadPending=()=>{},enabled=true,isActive=()=>true,approvedSeconds,studioRole=''}){
  const message=(key,params={})=>t(`animation.${key}`,params,COPY[key][uiLanguage()==='en'?1:0]);
  const box=el('div','','scene-input animation-ui'),heading=el('strong'),intro=el('p','','quiet');
  const uploadRow=el('div','','row'),label=el('label','','file'),fileText=el('span'),picker=control('file');
  picker.accept=studioRole?'.html,.htm':'.mp4,.webm,.mov,.html,.htm';label.append(fileText,picker);
  const remove=button(detach,'text-button'),sourceStatus=el('p','','asset-state'),notice=el('p','','message');
  notice.setAttribute('role','status');uploadRow.append(label,remove);
  const editing=el('div'),fields=el('div','','fields'),namedRow=el('div','','row'),named=el('select');
  function labeled(node){const wrap=el('label'),text=el('span');wrap.append(text,node);return {wrap,text};}
  const number=()=>{const node=control('number');node.min='0';node.step='any';node.inputMode='decimal';return node;};
  const start=number(),end=number(),fit=el('select'),previewStart=number();
  start.value='0';previewStart.value='0';
  const options=['hold','loop'].map(key=>{const option=el('option');option.value=key;fit.append(option);return option;});
  const startLabel=labeled(start),endLabel=labeled(end),fitLabel=labeled(fit),namedLabel=labeled(named),previewStartLabel=labeled(previewStart);
  fields.append(startLabel.wrap,endLabel.wrap,fitLabel.wrap);namedRow.append(namedLabel.wrap);
  const selected=el('p','','quiet'),actions=el('div','','row'),reset=button(resetSelection,'text-button'),preview=button(openPreview);
  actions.append(reset,previewStartLabel.wrap,preview);
  const playback=el('div','','video-preview'),marker=el('div','','row'),markIn=button(()=>mark(start)),markOut=button(()=>mark(end)),now=el('output');
  const windowStatus=el('p','','quiet');marker.append(markIn,markOut,now);
  editing.append(fields,namedRow,selected,actions,windowStatus,playback,marker);
  const overlay=studioRole==='overlay'||scene.explainerKind==='overlay'&&scene.layout==='layered';
  const placement=el('fieldset','','animation-placement'),legend=el('legend'),reference=el('p','','quiet');
  const placementFields=el('div','','animation-placement-fields'),at=number(),until=number(),layer=el('select');
  const atLabel=labeled(at),untilLabel=labeled(until),layerLabel=labeled(layer);
  at.dataset.animation='at';until.dataset.animation='until';layer.dataset.animation='layer';
  const layerOptions=['auto','transparent'].map(key=>{const option=el('option');option.value=key;layer.append(option);return option;});
  const rail=el('div','','animation-rail'),span=el('div'),caption=el('p','','quiet'),tip=el('p','','quiet animation-layer-tip');
  const showAll=button(()=>{at.value='0';until.value='';commit();},'text-button');
  if(overlay){
    placementFields.append(atLabel.wrap,untilLabel.wrap,layerLabel.wrap);
    rail.setAttribute('aria-hidden','true');rail.append(span);
    const summary=el('div','','animation-summary');summary.append(caption,showAll);
    placement.append(legend,reference,placementFields,rail,summary,tip);
    editing.insertBefore(placement,actions);
  }
  box.append(heading,intro,uploadRow,sourceStatus,notice,editing);root.append(box);
  box.hidden=!enabled;

  let destroyed=false,source='',busy='',problem=null,player=null,offset=0,coverage=null,meta=null,namedKey='',previewSerial=0,invalidRange=false,placementError='';
  const currentSource=()=>scene.animationHtml||(videoPattern.test(scene.broll??'')?scene.broll:'');
  const hasHtml=()=>Boolean(scene.animationHtml)&&source===scene.animationHtml;
  const active=()=>!destroyed&&isActive();
  const narrationSeconds=()=>positive(typeof approvedSeconds==='function'?approvedSeconds():approvedSeconds);
  const isTransparent=()=>overlay&&hasHtml()&&scene.animation?.layer==='transparent';
  function paintPlacement(range,narration,selectedLength){
    if(!overlay)return;
    const begin=range?.at??0,to=range?.until??narration;
    legend.textContent=message('placement');
    atLabel.text.textContent=message('at');untilLabel.text.textContent=message('until');until.placeholder=message('toEnd');
    layerLabel.wrap.hidden=!hasHtml()||Boolean(studioRole);layerLabel.text.textContent=message('layer');
    layerOptions.forEach(option=>option.textContent=message(option.value));
    reference.textContent=narration?message('sceneRange',{seconds:format(narration)}):message('scenePending');
    const invalid=Boolean(placementError);
    const outside=narration&&(begin+FRAME>narration+EPS||to>narration+EPS);
    rail.hidden=!narration||invalid||outside;
    if(!rail.hidden){
      span.style.marginLeft=100*begin/narration+'%';
      span.style.width=100*(to-begin)/narration+'%';
    }
    caption.classList.toggle('error',Boolean(invalid||outside));
    caption.textContent=invalid?message(placementError,{seconds:format(narration)}):
      outside?message('placementEnd',{seconds:format(narration)}):
      to==null?message('showingToEnd',{at:format(begin)}):
      message('showing',{at:format(begin),until:format(to),duration:format(to-begin)})+
        (selectedLength>to-begin+EPS&&(!narration||selectedLength<=narration+EPS)?' '+message('windowCut'):'');
    showAll.textContent=message('resetPlacement');showAll.hidden=!invalid&&begin===0&&range?.until==null;
    tip.hidden=!isTransparent();tip.textContent=message('layerTip');
  }
  function stop(){
    if(player){player.pause();player.removeAttribute('src');player.load();player.remove();player=null;}
    offset=0;coverage=null;marker.hidden=true;
  }
  function paint(){
    heading.textContent=message('heading');intro.textContent=message(studioRole?overlay?'studioOverlay':'studioBoard':'intro');
    fileText.textContent=message(studioRole?'studioChoose':'choose');
    remove.textContent=message(studioRole?'studioRemove':'remove');remove.hidden=!source;picker.disabled=remove.disabled=Boolean(busy);
    editing.hidden=!source;previewStartLabel.wrap.hidden=!hasHtml();namedRow.hidden=!meta?.windows?.length;
    startLabel.text.textContent=message('start');endLabel.text.textContent=message('end');fitLabel.text.textContent=message('fit');
    namedLabel.text.textContent=message('named');previewStartLabel.text.textContent=message('previewStart');
    options.forEach(option=>option.textContent=message(option.value));reset.textContent=message('fullReset');
    preview.textContent=message(busy==='rendering'?'rendering':hasHtml()&&player?'reload':'play');preview.disabled=Boolean(busy);
    markIn.textContent=message('markIn');markOut.textContent=message('markOut');
    const duration=meta?.duration;
    sourceStatus.textContent=source?[meta?.name||message(hasHtml()?'html':'video'),duration?message('duration',{seconds:format(duration)}):hasHtml()?message('unknown'):''].filter(Boolean).join(' · '):message('empty');
    const range=scene.animation,begin=range?.start??0,to=range?.end;
    selected.textContent=to!=null?message('selected',{start:format(begin),end:format(to),seconds:format(to-begin)}):begin?message('automatic',{start:format(begin)}):message('full');
    const narration=source&&narrationSeconds(),selectedLength=(to??duration??begin)-begin;
    paintPlacement(range,narration,selectedLength);
    notice.textContent=busy?message(busy):problem?message(problem.key,problem.params):narration&&selectedLength>narration+EPS?message('overNarration'):'';
    notice.classList.toggle('error',!busy&&Boolean(problem));
    windowStatus.textContent=coverage?message('window',{start:format(coverage.start),end:format(coverage.end)}):'';
    windowStatus.hidden=!coverage;
    if(named.options[0])named.options[0].textContent=message('noNamed');
    paintClock();
  }
  function setProblem(key,params){problem=key?{key,params}:null;paint();}
  function populate(){
    invalidRange=false;placementError='';
    const range=scene.animation;
    start.value=String(range?.start??0);end.value=range?.end==null?'':String(range.end);fit.value=range?.fit==='loop'?'loop':'hold';
    at.value=String(range?.at??0);until.value=range?.until==null?'':String(range.until);layer.value=isTransparent()?'transparent':'auto';
    previewStart.value=start.value;
    for(const input of [start,end,at,until])input.removeAttribute('aria-invalid');
  }
  function populateNamed(){
    const key=JSON.stringify(meta?.windows??[]);if(namedKey===key)return;namedKey=key;
    named.replaceChildren(new Option(message('noNamed'),''));
    for(const [index,range] of (meta?.windows??[]).entries())named.append(new Option(`${range.title} · ${format(range.start)}–${format(range.end)}`,String(index)));
  }
  function refresh(){
    const next=currentSource();
    if(source!==next){stop();source=next;problem=null;populate();}
    meta=scene.animationMeta?.asset===source?cleanMeta(source,scene.animationMeta.name,scene.animationMeta):null;
    populateNamed();paint();
  }
  function detach(){
    if(!active()||busy||!source)return;
    if(studioRole&&!confirm(t('animation.studioReturn')))return;
    if(hasHtml())delete scene.animationHtml;else if(scene.broll===source)scene.broll='';
    delete scene.animationMeta;delete scene.animation;refresh();onChange();
  }
  picker.onchange=async()=>{
    const file=picker.files?.[0];picker.value='';if(!file||!active()||busy)return;
    const html=htmlPattern.test(file.name);
    if(studioRole&&!html){setProblem('studioType');return;}
    if(!html&&!videoPattern.test(file.name)){setProblem('fileType');return;}
    if(html&&file.size>MAX_HTML_BYTES){setProblem('htmlSize');return;}
    if(studioRole&&source&&!confirm(t('animation.studioReplace')))return;
    busy='uploading';problem=null;onUploadPending(true);paint();
    try{
      const result=html?await request('/api/animations/html',{html:await file.text()}):{asset:await upload(file)};
      if(!active())return;
      const info=html?result.meta:await request('/api/animations/video-info',{asset:result.asset});
      if(!active())return;
      if(html&&positive(info?.duration)&&info.duration<MIN_PREVIEW-EPS){setProblem('minimumHtml');return;}
      if(html){scene.animationHtml=result.asset;scene.broll='';}else{scene.broll=result.asset;delete scene.animationHtml;}
      scene.animationMeta=cleanMeta(result.asset,file.name,info);scene.animation=defaultRange();
      if(studioRole==='overlay')scene.animation.layer='transparent';
      stop();refresh();populate();named.value='';onChange();
    }catch(error){if(active())problem={key:'failure',params:{detail:error.message}};}
    finally{busy='';onUploadPending(false);if(active())paint();}
  };
  function commit(){
    if(!active()||!source)return false;
    const begin=seconds(start.value,0),to=seconds(end.value,null);
    const bad=!start.checkValidity()||!end.checkValidity()||!Number.isFinite(begin)||begin<0||to!=null&&(!Number.isFinite(to)||to-begin+EPS<FRAME);
    const limit=hasHtml()?HTML_LIMIT:3600;
    const exceeds=!bad&&(begin>limit||to!=null&&to>limit||meta?.duration&&(begin>=meta.duration||to!=null&&to>meta.duration+EPS));
    const sourceEnd=to??meta?.duration,shortHtml=hasHtml()&&sourceEnd!=null&&sourceEnd-begin+EPS<MIN_PREVIEW;
    const enter=seconds(at.value,0),leave=seconds(until.value,null),narration=narrationSeconds();
    const badPlacement=overlay&&(!at.checkValidity()||!until.checkValidity()||!Number.isFinite(enter)||enter<0||enter+FRAME>3600+EPS||
      leave!=null&&(!Number.isFinite(leave)||leave>3600||leave-enter+EPS<FRAME));
    const pastEnd=overlay&&narration&&(enter+FRAME>narration+EPS||leave!=null&&leave>narration+EPS);
    placementError=badPlacement?'placementRange':pastEnd?'placementEnd':'';
    const sourceError=bad?'range':exceeds?'bounds':shortHtml?'minimumHtml':'';
    invalidRange=Boolean(sourceError||placementError);
    for(const input of [start,end])if(sourceError)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    for(const input of [at,until])if(placementError)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
    if(invalidRange){setProblem(sourceError);return false;}
    const fitMode=fit.value==='loop'?'loop':'hold';
    const range={start:begin,end:to,fit:fitMode};
    if(overlay){
      if(enter>0)range.at=enter;
      if(leave!=null)range.until=leave;
      if(hasHtml()&&(studioRole==='overlay'||layer.value==='transparent'))range.layer='transparent';
    }
    if(isTransparent()!==(range.layer==='transparent')){previewSerial++;stop();}
    scene.animation=range;
    previewStart.value=start.value;setProblem(null);onChange();return true;
  }
  start.onchange=end.onchange=fit.onchange=at.onchange=until.onchange=layer.onchange=commit;
  function resetSelection(){
    if(!active()||!source)return;
    start.value='0';end.value='';fit.value='hold';named.value='';commit();
  }
  named.onchange=()=>{
    const range=named.value!==''&&meta?.windows[Number(named.value)];
    if(range){start.value=String(range.start);end.value=String(range.end);commit();}
  };
  function paintClock(){
    const ready=player?.readyState>=1&&!player.seeking;
    marker.hidden=!player;markIn.disabled=markOut.disabled=!ready;
    now.textContent=ready?message('now',{seconds:format(player.currentTime+offset)}):'';
  }
  function mark(field){
    if(player?.readyState>=1&&!player.seeking){
      const at=Math.min(meta?.duration??Infinity,Math.round((player.currentTime+offset)*10000)/10000);
      field.value=String(at);commit();
    }
  }
  function mountVideo(url,previewFrom=0,duration=null){
    const target=new URL(url,location.origin);
    if(target.origin!==location.origin||!previewPath.test(target.pathname)||target.search||target.hash)throw Error('Preview is not a local video file.');
    stop();offset=previewFrom;coverage=duration==null?null:{start:offset,end:offset+duration};
    const video=el('video');player=video;video.controls=true;video.muted=true;video.preload='metadata';video.playsInline=true;
    video.onloadedmetadata=()=>{
      if(!active()||player!==video)return;
      if(!hasHtml()&&!meta?.duration&&positive(video.duration)){
        scene.animationMeta=cleanMeta(source,meta?.name,{duration:video.duration});refresh();onChange();
      }
      paintClock();
    };
    video.ontimeupdate=video.onseeking=video.onseeked=paintClock;
    video.onerror=()=>{if(active()&&player===video)setProblem('unsupported');};
    playback.append(video);video.src=target.href;paint();
  }
  async function openPreview(){
    if(!active()||!source||busy)return;
    if(!hasHtml()){
      try{setProblem(null);mountVideo(`/assets/${encodeURIComponent(source)}`);}catch(error){setProblem('failure',{detail:error.message});}
      return;
    }
    const from=seconds(previewStart.value,0),duration=meta?.duration;
    if(!previewStart.checkValidity()||!Number.isFinite(from)||from<0){setProblem('range');return;}
    if(from>HTML_LIMIT||duration&&from>=duration){setProblem('bounds');return;}
    if(!duration&&from>PREVIEW_LIMIT){setProblem('elapsedLimit');return;}
    const length=Math.min(PREVIEW_LIMIT,duration?duration-from:Math.max(MIN_PREVIEW,narrationSeconds()??8));
    if(length<MIN_PREVIEW){setProblem('tooShort');return;}
    stop();busy='rendering';problem=null;paint();
    try{
      const asset=source,attempt=++previewSerial,result=await request('/api/animations/preview',{
        asset,start:from,seconds:length,...(isTransparent()?{layer:'transparent'}:{})});
      if(active()&&attempt===previewSerial&&asset===currentSource())mountVideo(result.url,result.start,positive(result.duration));
    }catch(error){if(active())problem=/超时|time(?:d?\s*)out/iu.test(error.message)||error.name==='TimeoutError'?
      {key:'renderTimeout'}:{key:'failure',params:{detail:error.message}};}
    finally{busy='';if(active())paint();}
  }
  document.addEventListener('avatar-ui-language',paint);
  refresh();
  return {refresh,get invalidRange(){return invalidRange;},pause(){previewSerial++;player?.pause();},destroy(){destroyed=true;stop();document.removeEventListener('avatar-ui-language',paint);box.remove();}};
}
