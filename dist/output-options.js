// The mobile delivery recipe is post-processing. FastH3 keeps its native 4:3 framing.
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
