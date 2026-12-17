export const VOICE_OPTIONS=Object.freeze({
  defaults:Object.freeze({cfg:2,steps:10,seedMode:'auto',seed:22112657}),
  cfg:Object.freeze([1,1.5,2,2.5,3]),
  steps:Object.freeze([6,8,10,12,16,20]),
  seedModes:Object.freeze(['auto','fixed','random']),
  maxSeed:0xFFFFFFFF
});

export const VOICE_DELIVERY_VERSION='vox-delivery@1.1.0';
export const DEFAULT_VOICE_DELIVERY='natural';
const communitySource='https://github.com/starsFriday/ComfyUI-VoxCPM#voxcpm-controllable-cloning';
export const VOICE_DELIVERIES=Object.freeze({
  natural:Object.freeze({label:'自然原声（默认）',instruction:'',hint:'只用参考音色和台词，不额外指定语速或情绪。'}),
  steady:Object.freeze({label:'沉稳讲解 · 节奏平稳',instruction:'calm and steady narration',hint:'适合解释概念、数据和流程。',source:communitySource,sourceLabel:'社区参考 · ComfyUI-VoxCPM 可控克隆示例'}),
  gentle:Object.freeze({label:'柔和收尾 · 节奏偏慢',instruction:'emotional, softer ending, slower pace',hint:'适合总结或有情绪的短段；这是风格引导，不保证每句都变慢。',source:communitySource,sourceLabel:'社区参考 · ComfyUI-VoxCPM 可控克隆示例'}),
  upbeat:Object.freeze({label:'轻快开场 · 稍快',instruction:'slightly faster, cheerful tone',hint:'适合开场、引入问题，语气更轻快。',source:'https://github.com/OpenBMB/VoxCPM#controllable-voice-cloning'}),
  brisk:Object.freeze({label:'快速带过 · 明亮饱满',instruction:'speaking very fast, bright and full',hint:'适合简短过渡或回顾，可能明显加快；不建议整段长文用。',source:'https://voxcpm.readthedocs.io/en/latest/cookbook.html#cloning-a-masterpiece-voice-cloning'}),
  whisper:Object.freeze({label:'轻声耳语 · 一句旁白',instruction:'轻声耳语',hint:'适合一句悄声提醒或插话，不作为常规讲解语气。',source:'https://openbmb.github.io/voxcpm2-demopage/#controllable-voice-cloning-same-voice-different-styles'})
});

export function parseVoiceDelivery(id=DEFAULT_VOICE_DELIVERY){
  if(typeof id!=='string'||!Object.hasOwn(VOICE_DELIVERIES,id))throw Error('请选择支持的说话方式');
  const {label,instruction}=VOICE_DELIVERIES[id];
  return {id,label,instruction,version:VOICE_DELIVERY_VERSION};
}

export function voiceDeliveryLabel(delivery){
  return typeof delivery?.label==='string'?delivery.label.replace(/（默认）$/u,''):'';
}

export function parseVoiceOptions(raw={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('音轨生成设置无效');
  const {cfg,steps,seedMode,seed}=raw;
  const d=VOICE_OPTIONS.defaults;
  if(cfg!==undefined&&!VOICE_OPTIONS.cfg.includes(cfg))throw Error('请选择支持的引导强度（CFG）');
  if(steps!==undefined&&!VOICE_OPTIONS.steps.includes(steps))throw Error('请选择支持的推理步数');
  if(seedMode!==undefined&&!VOICE_OPTIONS.seedModes.includes(seedMode))throw Error('请选择支持的种子模式');
  if(seedMode==='fixed'&&(!Number.isInteger(seed)||seed<0||seed>VOICE_OPTIONS.maxSeed))throw Error(`固定种子需为 0–${VOICE_OPTIONS.maxSeed} 的整数`);
  return {cfg:cfg??d.cfg,steps:steps??d.steps,seedMode:seedMode??d.seedMode,seed:seedMode==='fixed'?seed:d.seed};
}

export function resolveVoiceSettings(options,{variation=false,previousSeed,randomSeed}={}){
  const {cfg,steps,seedMode,seed}=parseVoiceOptions(options);
  let actualSeed=seed;
  if(seedMode==='random'||(seedMode==='auto'&&variation)){
    do{actualSeed=randomSeed();}while(actualSeed===VOICE_OPTIONS.defaults.seed||actualSeed===previousSeed);
  }
  return {cfg,steps,seedMode,seed:actualSeed};
}

export function voiceSettingsLabel(settings){
  return Number.isFinite(settings?.cfg)&&Number.isInteger(settings.steps)&&Number.isInteger(settings.seed)?
    `CFG ${settings.cfg.toFixed(1)} · ${settings.steps} 步 · 种子 ${settings.seed}`:'';
}
