import {frameAspect} from './output-options.js';
export const ANCHOR_FRAMING=Object.freeze({
  // Legacy jobs without framing must keep their original H3 prompt.
  defaultShot:'medium',defaultPosition:'center',
  shots:Object.freeze({
    half:Object.freeze({label:'半身 · 默认',hint:'保留到腰部和两侧的手势空间。',prompt:'Frame the presenter waist-up. Keep the head modest in size, both arms visible and room for hand gestures on both sides.'}),
    wide:Object.freeze({label:'偏远 · 留更多环境',hint:'人物目标约占画高 55–65%，适合留出更多环境。',prompt:'Use a wider waist-up view; aim for the visible person to occupy about 55–65% of the frame height.'}),
    medium:Object.freeze({label:'中景 · 常规口播',hint:'人物目标约占画高 65–75%，兼顾五官和动作。',prompt:'Use a medium waist-up view; aim for the visible person to occupy about 65–75% of the frame height.'}),
    close:Object.freeze({label:'偏近 · 突出五官',hint:'人物目标约占画高 80–88%，更突出五官，手势空间较少。',prompt:'Use a tighter chest-up view; aim for the visible person to occupy about 80–88% of the frame height.'})
  }),
  positions:Object.freeze({
    center:Object.freeze({label:'居中',hint:'推荐常规口播。',prompt:'Place the center of the head and torso at the horizontal center of the image.'}),
    left:Object.freeze({label:'偏左 · 右侧留白',hint:'为右侧信息卡或字幕留位。',prompt:'Place the center of the head and torso slightly left of center, at about 38% of the frame width; leave open space on the right.'}),
    right:Object.freeze({label:'偏右 · 左侧留白',hint:'为左侧信息卡或字幕留位。',prompt:'Place the center of the head and torso slightly right of center, at about 62% of the frame width; leave open space on the left.'})
  })
});

export const DEFAULT_ANCHOR_STYLE='studio-soft';
export const ANCHOR_STYLES=Object.freeze({
  'studio-soft':Object.freeze({label:'中性柔光口播（默认）',hint:'柔和正面光、自然哑光肤质，尽量不让背景暖色和逆光染到脸上。',portrait:
    'Natural educational talking-head camera still with soft, diffused neutral front light. Preserve natural matte skin detail with subdued reflections, bright facial midtones and gentle shadows. Keep the location layout, but light the face separately: no amber cast, hard backlight, oily highlights, HDR look or beauty smoothing.',
    roomZh:'白天，整个空间被均匀的漫射自然光照亮。桌椅、墙面和前景清晰明亮，室内有柔和补光，室内外曝光平衡。以自然明亮的中间调为主，保留暗部细节和亮部纹理，不压黑或过曝。',
    roomEn:'A well-lit interior in soft, diffused daylight with gentle foreground fill and balanced indoor and outdoor exposure. Bright neutral midtones, visible textures in the shadows, and preserved highlights without clipping.'}),
  'natural-location':Object.freeze({label:'明亮实景 · 保留环境色',hint:'保留地点本来的环境色和光向，脸部仍补柔光，适合有明确氛围的实景。',portrait:
    'Photorealistic on-location camera still. Retain the room palette and direction of light, with gentle frontal fill on the face. Natural matte skin detail, subdued reflections, clean facial midtones and balanced contrast. No oily highlights, crushed blacks, hard backlight, HDR look or beauty smoothing.',
    roomZh:'保留场景本来的色彩与材质。环境光柔和自然，前景清楚明亮，窗内外不过分反差，保留暗部和亮部细节。',
    roomEn:'Preserve the natural palette and materials of the location. Soft available light, a clearly exposed foreground, balanced contrast at windows, and visible shadow and highlight detail.'})
});

export function normalizeAnchorStyle(id=DEFAULT_ANCHOR_STYLE){
  if(typeof id!=='string'||!Object.hasOwn(ANCHOR_STYLES,id))throw Error('请选择支持的定妆拍摄风格');
  return id;
}

export const framingTargets=Object.freeze(['lecture','native','wide','portrait','stack','split','pip','16:9','4:3','9:16']);
export function normalizeAnchorFraming(raw={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('定妆构图设置无效');
  const {shot=ANCHOR_FRAMING.defaultShot,position=ANCHOR_FRAMING.defaultPosition}=raw;
  if(typeof shot!=='string'||!Object.hasOwn(ANCHOR_FRAMING.shots,shot))throw Error('请选择支持的人物景别');
  if(typeof position!=='string'||!Object.hasOwn(ANCHOR_FRAMING.positions,position))throw Error('请选择支持的人物位置');
  if(raw.target===undefined&&shot!=='half'&&raw.zoom===undefined&&raw.wideCropTop===undefined&&raw.aspect===undefined)return {shot,position};
  const {zoom=100,wideCropTop}=raw;
  if(!framingTargets.includes(raw.target??'lecture')||!Number.isInteger(zoom)||zoom<85||zoom>115)
    throw Error('请确认成片画幅和缩放范围 / Check framing target and scale (85–115%).');
  const target=({'16:9':'lecture','4:3':'native','9:16':'portrait'})[raw.target]||raw.target||'lecture';
  if(raw.aspect!==undefined&&(raw.aspect!==frameAspect(target)||wideCropTop!==undefined))
    throw Error('定妆比例与镜位不一致 / Portrait and delivery framing do not match');
  if(wideCropTop!==undefined&&(target!=='wide'||!Number.isInteger(wideCropTop)||wideCropTop<0||wideCropTop>192||wideCropTop%2))
    throw Error('宽屏裁切位置无效 / Invalid widescreen crop offset');
  const crop=target==='portrait'?{
    align:Object.hasOwn(ANCHOR_FRAMING.positions,raw.align)?raw.align:position,
    portraitSize:raw.portraitSize==='compact'||(!raw.portraitSize&&shot==='wide')?'compact':'full'}:{};
  return {shot,position:target==='stack'?'center':position,target,zoom,...crop,...(raw.aspect?{aspect:raw.aspect}:{}),...(target==='split'&&raw.right===true?{right:true}:{}),...(wideCropTop!==undefined?{wideCropTop}:{})};
}

export function anchorFramingPrompt(raw){
  const {shot,position,target,wideCropTop,aspect}=normalizeAnchorFraming(raw);
  if(aspect&&aspect!=='4:3')return `${ANCHOR_FRAMING.shots[shot].prompt} ${ANCHOR_FRAMING.positions[position].prompt} Compose one full-bleed ${aspect} photograph. Keep the entire head, shoulders and gesture space inside this frame. No borders or blurred side panels.`;
  const safe=shot!=='half'?'':target==='lecture'||wideCropTop!==undefined?' Allow the waist and head to fit inside the final horizontal 16:9 crop. Leave extra space above the hair.':
    target==='portrait'||target==='stack'?' Keep the arms close to the torso for a narrow vertical crop.':'';
  return `${ANCHOR_FRAMING.shots[shot].prompt} ${ANCHOR_FRAMING.positions[position].prompt} Keep the entire head and both shoulders visible in a landscape 4:3 photograph.${safe}`;
}
