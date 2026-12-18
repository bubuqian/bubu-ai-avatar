// Ratios are the public vocabulary. Keep the editor, saved shows and renderer
// on their existing IDs: "landscape" is native 4:3 for talks but 16:9 for decks.
import {guideOptions,recommend} from './dist/guide.js';

const labels={'16:9':['宽屏','widescreen'],'4:3':['横屏','landscape'],'9:16':['竖屏','portrait']};
export const ASPECTS=Object.freeze(Object.keys(labels));
export const orientations=Object.freeze([...ASPECTS,...guideOptions.orientation]);
export const aspectLabel=(ratio,lang)=>ratio+' '+labels[ratio][lang==='zh'?0:1];
const talk=({type,mode})=>type==='manuscript'||type==='free'&&(!mode||mode==='talk');
const legacy={'16:9':'wide','4:3':'landscape','9:16':'portrait'};

export function aspectOf(options){
  const {orientation,mode}=options;
  if(ASPECTS.includes(orientation))return orientation;
  if(orientation==='portrait'||(!orientation&&mode==='vertical'))return '9:16';
  return orientation==='landscape'&&talk(options)?'4:3':'16:9';
}

function conflict(options,aspect,lang){
  if(talk(options))return '';
  const deck=options.type==='presentation';
  const allowed=deck&&options.mode==='vertical'?['9:16']:deck&&!options.mode?['16:9','9:16']:['16:9'];
  if(allowed.includes(aspect))return '';
  const zh=lang==='zh',formats=allowed.map(a=>aspectLabel(a,lang)).join(zh?'或':' or ');
  return zh?`此版式不支持 ${aspect}，请选择 ${formats}。`:
    `Orientation ${aspect} is unavailable for this layout. Choose ${formats}.`;
}

// Run before importing media. Never reinterpret an explicit 4:3 as 16:9.
export function projectOrientation(options,lang){
  const {orientation}=options;
  if(orientation===undefined)return undefined;
  if(!orientations.includes(orientation))throw Error(lang==='zh'?
    '请选择 16:9 宽屏、4:3 横屏或 9:16 竖屏。':'Choose 16:9 widescreen, 4:3 landscape or 9:16 portrait.');
  const aspect=aspectOf(options),error=conflict(options,aspect,lang);
  if(error)throw Error(error);
  return aspect==='16:9'&&!talk(options)?'landscape':legacy[aspect];
}

export function recommendFormat(input){
  const {orientation,language}=input,ratio=ASPECTS.includes(orientation);
  const choice=recommend({...input,orientation:ratio?legacy[orientation]:orientation});
  const aspect=ratio?orientation:aspectOf(choice);
  const error=conflict(choice,aspect,language);
  if(error){
    choice.notes=[error];
    choice.createDefaults=null;
    choice.next='confirm-format';
  }
  // Existing callers that omit orientation or pass legacy IDs can continue
  // forwarding the old createDefaults unchanged. Ratio clients round-trip ratios.
  if(ratio){
    choice.orientation=aspect;
    if(choice.createDefaults)choice.createDefaults.orientation=aspect;
  }
  const label=aspectLabel(aspect,language);
  return {...choice,aspect,aspectLabel:label,frame:error?label:choice.frame};
}
