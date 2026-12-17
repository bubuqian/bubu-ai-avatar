import {uiLanguage,setText,bindAttr} from './ui-language.js';
import {voiceContext} from './audio-review.js';

// Shared with the server. All cue times are integer milliseconds relative to
// the adopted audio, never wall-clock times or offsets into the joined film.
export const captureContext=(scene,portrait)=>({...voiceContext(scene),audio:scene.audio,portrait});
export const matchingTrack=(track,context)=>Boolean(context.audio&&track?.audio===context.audio&&
  track.text===context.text&&track.language===context.language&&track.portrait===context.portrait);
const presets=['classic','warm','contrast'];
const clusters=new Intl.Segmenter('en',{granularity:'grapheme'});
function lineWidth(text){
  let width=0;
  for(const {segment} of clusters.segment(text))width+=/[\u2e80-\uffef]|\p{Extended_Pictographic}/u.test(segment)?2:1;
  return width;
}
const fitsLine=(value,limit)=>typeof value==='string'&&value.length<=100&&
  !/[\u0000-\u001f\u007f\u0085\u2028\u2029]/u.test(value)&&lineWidth(value.trim())<=limit;
export function captionIssue(track){
  if(track?.v!==1||!presets.includes(track.style)||!Number.isSafeInteger(track.durationMs)||
    track.durationMs<1||track.durationMs>15000||!Array.isArray(track.cues)||
    !track.cues.length||track.cues.length>64)return 'invalid';
  let previous=0;
  for(const cue of track.cues){
    if(!cue||!Number.isSafeInteger(cue.start)||!Number.isSafeInteger(cue.end)||
      cue.start<previous||cue.end>track.durationMs||cue.end-cue.start<50)return 'timing';
    if(!fitsLine(cue.text,track.portrait?32:44)||!cue.text.trim())return 'long';
    if(cue.translation!==undefined&&!fitsLine(cue.translation,track.portrait?44:64))return 'translationLong';
    previous=cue.end;
  }
  return '';
}

function timestamp(value){
  const field=(n,size=2)=>String(Math.floor(n)).padStart(size,'0');
  return field(value/3600000)+':'+field(value/60000%60)+':'+field(value/1000%60)+','+field(value%1000,3);
}
export function toSrt(cues){
  const line=s=>s.trim().replaceAll('<','&lt;').replaceAll('>','&gt;');
  return cues.map(({start,end,text,translation},i)=>(i+1)+'\r\n'+timestamp(start)+' --> '+timestamp(end)+'\r\n'+
    line(text)+(translation?.trim()?'\r\n'+line(translation):'')+'\r\n\r\n').join('');
}

const labels={
  title:['逐句字幕与时间','Caption text & timing'],
  outdated:['待重新对齐','Realign to apply'],
  check:['请检查字幕','Check captions'],
  enable:['先采用本段音轨，再按停顿对齐。','Adopt the audio for this segment first.'],
  intro:['默认按字数分配时间。可根据录音的停顿辅助对齐，再逐句听校；不是逐字语音识别。','By default, timing follows text length. Use pauses in the recording to estimate cue boundaries, then review by ear. This is not word recognition.'],
  align:['按音轨停顿对齐','Align to pauses'],
  reAlign:['重新对齐','Realign'],
  measuring:['正在分析本段音轨…','Analyzing the recording…'],
  aligned:['处停顿用于调整句界','pause boundaries used'],
  noSnap:['未匹配到合适的句间停顿，按实际有声区间估算。','No matching pause. Timing is estimated across the audible span.'],
  reset:['恢复默认字幕','Restore automatic captions'],
  undo:['撤销上次重置或对齐','Undo last reset or alignment'],
  failed:['无法分析，请检查音轨是否有效且包含声音。','Unable to analyze the audio. Check that the file contains audible speech.'],
  invalid:['此字幕轨无法读取，请重新对齐。','Unreadable caption track. Align again.'],
  timing:['起止时间须在音轨内，至少相隔 0.05 秒，各句不可重叠。','Use times within the recording. Cues must last at least 0.05 s and cannot overlap.'],
  long:['请填写单行文字。横屏每句最多 22 个汉字或 44 个半角字符，竖屏 16 个或 32 个。','Enter one line per cue. Limit: 44 Latin or 22 CJK characters, 32 or 16 in portrait.'],
  translationLong:['译文只能写一行。横屏最多 32 个汉字或 64 个半角字符，竖屏 22 个或 44 个。','Use one line for the translation: up to 64 Latin or 32 CJK characters, 44 or 22 in portrait.'],
  translation:['译文（可选）','Translation (optional)'],
  translationHelp:['填写译文后，画面和 SRT 会在原字幕下方同步显示第二行。留空只显示原字幕。','Add a translation for a second line in the video and SRT. Leave it blank for a single line.'],
  start:['开始（秒）','Start (s)'],end:['结束（秒）','End (s)'],cue:['字幕','Caption'],
  listen:['从这里听','Play from here'],playError:['试听失败，请检查音轨。','Could not play this recording.'],
  style:['本段样式','Segment style'],classic:['经典白字','Classic white'],warm:['暖黄强调','Warm yellow'],contrast:['粗体高对比','Bold contrast'],
  stale:['音轨、台词或画幅已变，之前的逐句字幕不会套用。','Audio, dialogue or format changed. Previous caption edits will not be applied.'],
  off:['已关闭画面字幕，仍可编辑和导出 SRT。','Captions are off in the video. You can still edit and export SRT.'],
  subtitleOnly:['只修改字幕，口播原文和声音不变。重新合成后生效。音轨时长：','Changes affect captions only, not speech. Recompose to see them in the video. Recording:'],
  seconds:['秒','s'],download:['本段 SRT','Segment SRT'],job:['导出视频字幕 SRT','Download video SRT'],
  noFile:['无法导出字幕，请检查任务的片段和音轨记录。','Cannot export captions. Check that the job has segment and audio timing records.']
};
export function captionLabel(key,lang=uiLanguage()){return labels[key][lang==='en'?1:0];}
const word=key=>()=>captionLabel(key);
function element(tag,label,classes=''){
  const node=document.createElement(tag);
  if(label)setText(node,typeof label==='string'?word(label):label);
  if(classes)node.className=classes;
  return node;
}
function button(label,run){
  const control=element('button',label,'secondary');
  control.type='button';control.onclick=run;
  return control;
}
function download(content,filename){
  const link=element('a');
  link.href=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'application/x-subrip;charset=utf-8'}));
  link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
export function captionDownload(job,{req,say,filename}){
  const link=button('job',async()=>{
    link.disabled=true;
    try{
      const {srt}=await req('/api/jobs/'+encodeURIComponent(job.id)+'/srt',{});
      if(!srt)throw Error();
      download(srt,filename?.()||'avatar-'+job.id+'.srt');
    }catch{say(word('noFile'),true);}
    finally{link.disabled=false;}
  });
  link.className='text-button';
  return link;
}

// One live editor, mounted only for the current scene. No audio decoding or
// additional media elements until the user asks for alignment or playback.
export function mountCaptionTools(host,{scene,project,req,save,approved,locked=()=>false,pending=()=>{}}){
  const context=()=>captureContext(scene,project.mode==='talk'?project.outputFormat==='portrait':project.presentation?.mode==='vertical');
  const panel=element('details',null,'caption-tools'),summary=element('summary','title');
  const help=element('p',null,'quiet'),off=element('small','off'),tools=element('div',null,'row');
  const note=element('p',null,'quiet'),editor=element('div');
  note.setAttribute('role','status');
  let running=false,previous=null,drawn=null,player=null,message=null;
  const align=button('align',analyze);
  const reset=button('reset',()=>replace(null));
  const undo=button('undo',()=>{
    if(!previous)return;
    const {track}=previous;previous=null;replace(track,false);
  });
  const exportButton=button('download',()=>{
    const track=scene.captionTrack;
    if(matchingTrack(track,context())&&!captionIssue(track))download(toSrt(track.cues),'segment.srt');
  });
  tools.append(align,reset,undo,exportButton);
  panel.append(summary,help,off,tools,note,editor);host.append(panel);
  panel.ontoggle=()=>{if(!panel.open)player?.pause();};
  function replace(track,remember=true){
    if(locked()||running)return;
    if(remember)previous={track:scene.captionTrack};
    if(track)scene.captionTrack=track;else delete scene.captionTrack;
    message=null;save();refresh();
  }
  async function analyze(){
    if(running||locked()||!approved())return;
    const basis=context();
    running=true;pending(true);message=null;refresh();
    let result;
    try{result=await req('/api/captions/align',basis);}
    catch{message=word('failed');}
    finally{running=false;pending(false);}
    if(!host.isConnected)return;
    if(result&&approved()&&matchingTrack(result.track,context())&&!locked()){
      const prior=scene.captionTrack;
      if(presets.includes(prior?.style))result.track.style=prior.style;
      else if(presets.includes(project.showDefaults?.caption))result.track.style=project.showDefaults.caption;
      // Keep reviewed bilingual pairs together when only their timings are being
      // recalculated. Never carry translations over to a different recording.
      if(matchingTrack(prior,basis)&&Array.isArray(prior.cues)&&prior.cues.length===result.track.cues.length&&
        prior.cues.some(c=>typeof c?.translation==='string'&&c.translation.trim())){
        for(const [i,cue] of result.track.cues.entries()){
          const old=prior.cues[i];
          if(typeof old?.text==='string'&&old.text.trim())cue.text=old.text;
          if(typeof old?.translation==='string'&&old.translation.trim())cue.translation=old.translation;
        }
      }
      replace(result.track);
      message=result.snaps?()=>result.snaps+' '+captionLabel('aligned'):word('noSnap');
    }
    refresh();
  }
  function edit(){message=null;save();refresh();}
  function draw(track){
    player?.pause();player=null;editor.replaceChildren();drawn=track;
    if(!track||captionIssue(track)==='invalid'||track.cues.some(c=>!c||typeof c!=='object'))return;
    const style=element('select'),styleLabel=element('label','style');
    for(const key of presets){const item=element('option',key);item.value=key;style.add(item);}
    style.value=track.style;style.onchange=()=>{track.style=style.value;edit();};styleLabel.append(style);
    editor.append(element('small',()=>captionLabel('subtitleOnly')+' '+(track.durationMs/1000).toFixed(3)+' '+captionLabel('seconds')),styleLabel,
      element('p','translationHelp','quiet'));
    const playback=element('div');editor.append(playback);
    for(const [i,cue] of track.cues.entries()){
      const fields=element('div',null,'row caption-cue'),lines=element('div',null,'caption-lines');
      for(const key of ['start','end','text','translation']){
        const isTime=key==='start'||key==='end',input=element('input'),title=()=>captionLabel(key==='text'?'cue':key)+' '+(i+1);
        const label=element('label',title);
        input.dataset.captionField=key;
        input.type=isTime?'number':'text';
        if(isTime){
          input.min='0';input.max=String(track.durationMs/1000);input.step='0.001';
          input.value=Number.isFinite(cue[key])?(cue[key]/1000).toFixed(3):'';
        }else{input.maxLength=100;input.value=cue[key]??'';}
        input.oninput=()=>{
          if(isTime)cue[key]=Number.isFinite(input.valueAsNumber)?Math.round(input.valueAsNumber*1000):null;
          else if(key==='translation'&&!input.value.trim())delete cue.translation;
          else cue[key]=input.value;
          edit();
        };
        label.append(input);(isTime?fields:lines).append(label);
      }
      fields.append(lines);
      const listen=button('listen',async()=>{
        if(!Number.isFinite(cue.start)||cue.start<0||cue.start>=track.durationMs)return;
        if(!player){
          player=element('audio');player.controls=true;player.preload='none';
          player.src='/assets/'+encodeURIComponent(scene.audio);
          playback.append(player);
        }
        try{player.currentTime=cue.start/1000;await player.play();}
        catch{if(host.isConnected&&drawn===track){message=word('playError');refresh();}}
      });
      bindAttr(listen,'aria-label',()=>captionLabel('listen')+' '+(i+1));fields.append(listen);
      editor.append(fields);
    }
  }
  function refresh(){
    const ready=approved(),stale=Boolean(scene.captionTrack&&!matchingTrack(scene.captionTrack,context()));
    const track=ready&&!stale?scene.captionTrack:null;
    const issue=track?captionIssue(track):'';
    const blocked=running||locked();
    if(stale||!ready)message=null;
    setText(summary,()=>captionLabel('title')+(issue||stale?' · '+captionLabel(issue?'check':'outdated'):''));
    summary.classList.toggle('error',Boolean(issue));
    if(drawn!==track)draw(track);
    off.hidden=project.captions!==false;
    align.disabled=!ready||blocked;
    setText(align,()=>captionLabel(running?'measuring':track?'reAlign':'align'));
    reset.hidden=!scene.captionTrack;reset.disabled=blocked;
    undo.hidden=!previous;undo.disabled=blocked;
    exportButton.hidden=!track;exportButton.disabled=Boolean(issue)||running;
    for(const el of editor.querySelectorAll('select,input,button'))el.disabled=blocked;
    setText(help,word(!ready?'enable':stale?'stale':'intro'));
    setText(note,running?word('measuring'):issue?word(issue):message||'');
    note.className=issue?'error':'quiet';note.hidden=!running&&!issue&&!message;
  }
  refresh();
  return {refresh};
}
