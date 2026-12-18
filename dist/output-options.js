// Historical shots keep their 4:3 plate. Only an explicitly bound new portrait
// opts into a different inference raster. Leave this absent on old snapshots.
export const NATIVE_FRAMING_VERSION='avatar-native-frame@1';
const frames=Object.freeze({
  '4:3':[1024,768,1536,1152],
  '16:9':[1184,672,1536,864],
  '9:16':[672,1184,864,1536]
});
function raster(aspect='4:3'){
  if(typeof aspect!=='string'||!Object.hasOwn(frames,aspect))throw Error('不支持的人物比例 / Unsupported presenter aspect');
  return frames[aspect];
}
export function nativeVideoSize(aspect){const [width,height]=raster(aspect);return {width,height};}
export function nativePhotoSize(aspect){const [,,width,height]=raster(aspect);return {width,height};}
// T8 accepts multiples of 32. 6 pixels of overscan keep all three rasters
// within 1.2% of the 1024×768 compute budget; align the top-left to chroma.
export function nativeWindow(aspect){
  const {width,height}=nativeVideoSize(aspect);
  const x=aspect==='9:16'?2:0,y=aspect==='16:9'?2:0;
  return {x,y,width:width-(x?6:0),height:height-(y?6:0)};
}
export function frameAspect(target){
  return ({wide:'16:9',lecture:'16:9',portrait:'9:16'})[target]??'4:3';
}
export function anchorAspect(width,height){
  return Object.keys(frames).find(key=>Math.abs(width/height-frames[key][2]/frames[key][3])<=(key==='4:3' ? .025 : .002));
}
export function projectFrameTarget(draft){
  const presentation=draft.presentation??draft.deckWork;
  if(presentation)return ({slides:'pip',vertical:'stack','side-by-side':'split'})[presentation.mode]||'lecture';
  if(draft.explainer||draft.mode==='lecture')return 'lecture';
  return draft.outputFormat==='portrait'?'portrait':draft.outputFormat==='wide'?'wide':'native';
}
export const MOBILE_OUTPUT=Object.freeze({id:'avatar-mobile-layout@1.0.0',width:720,height:1280});
export const NATIVE_AVATAR=Object.freeze({width:1024,height:768});
// Wide is a delivery choice only. Never infer it from a missing field:
// legacy takes and imported projects without a format are native 4:3.
export const WIDE_OUTPUT=Object.freeze({id:'avatar-wide-layout@1.0.0',width:1280,height:720});
export const WIDE_CROP_HEIGHT=NATIVE_AVATAR.width*WIDE_OUTPUT.height/WIDE_OUTPUT.width;
export const WIDE_MAX_TOP=NATIVE_AVATAR.height-WIDE_CROP_HEIGHT;
export const validWideTop=y=>Number.isInteger(y)&&y>=0&&y<=WIDE_MAX_TOP&&y%2===0;
export const talkFormat=draft=>['wide','portrait'].includes(draft?.outputFormat)?draft.outputFormat:'landscape';
export const PORTRAIT_ALIGN=Object.freeze({
  center:Object.freeze({label:'居中（推荐）',center:.5}),
  left:Object.freeze({label:'人物偏左',center:.38}),
  right:Object.freeze({label:'人物偏右',center:.62}),
});
export const PORTRAIT_FRAMING=Object.freeze({
  full:Object.freeze({label:'保留全高（稳妥）',height:768}),
  compact:Object.freeze({label:'紧凑中景（减少头顶留白）',height:640}),
});
export const portraitAlignFor=draft=>Object.hasOwn(PORTRAIT_ALIGN,draft?.portraitAlign)?draft.portraitAlign:
  Object.hasOwn(PORTRAIT_ALIGN,draft?.anchorApprovedPosition)?draft.anchorApprovedPosition:'center';
export const portraitFramingFor=draft=>Object.hasOwn(PORTRAIT_FRAMING,draft?.portraitFraming)?draft.portraitFraming:
  draft?.anchorApprovedShot==='wide'?'compact':'full';
export function portraitCrop(align,framing){
  const {width,height}=NATIVE_AVATAR;
  const target=PORTRAIT_FRAMING[portraitFramingFor({portraitFraming:framing})].height;
  const size=target*MOBILE_OUTPUT.width/MOBILE_OUTPUT.height;
  const p=portraitAlignFor({portraitAlign:align});
  const left=Math.round(Math.max(0,Math.min(width-size,width*PORTRAIT_ALIGN[p].center-size/2))/2)*2;
  return {width:size,height:target,left,top:height-target};
}
export const VERTICAL_DECK=Object.freeze({pageTop:24,pageHeight:550,personTop:596,personHeight:540,captionY:1202});
export const STACK_V2_CAPTION_HEIGHT=90;
