import {GRAPHIC_KINDS,graphicLabel} from './graphic-options.js';
export const PRESENTATION_VERSION='avatar-presentation@1.0.0';
// Stamp only newly created explainers and presentations. Absence selects legacy graphics.
export const EDITORIAL_STYLE='editorial-v1';
export const FOLIO_STYLE='folio-v2';
// IDs are persisted in projects, episode snapshots, CLI and MCP. Never reuse a retired ID.
// Compact registry only: the HTML sources are loaded separately, one style at a time.
export const VISUAL_TEMPLATES=Object.freeze([
  {"id":"folio-v2","key":"folio","number":"01","seconds":5,"zh":"Folio · 杂志拼贴","en":"Folio · Collage","colors":["#fffaec","#171922","#ff502d"],"zhGuide":"将主论点排成杂志大标题，剪纸、票签和手画线只标出一处重点。","enGuide":"Lead with a magazine headline; use one torn label or hand-drawn underline for emphasis."},
  {"id":"editorial-v1","key":"editorial","number":"02","seconds":5,"zh":"Editorial · 简约深色","en":"Editorial · Dark","colors":["#073137","#f8fcf6","#79f4d3"],"zhGuide":"用深青底和浅色细线组织层级，适合连续图表与务实解说。","enGuide":"Use fine mint rules on dark teal to lead the eye through data and explanations."},
  {"id":"press-v1","key":"press","number":"03","seconds":5,"zh":"Press · 艺术月刊","en":"Press · Art journal","colors":["#f6e6cf","#36211a","#a73b21"],"zhGuide":"用暖色纸张、衬线体和错位栏距表现叙事转折，留足呼吸。","enGuide":"Build a narrative turn with warm paper, serif headlines and offset columns."},
  {"id":"orbit-v1","key":"orbit","number":"04","seconds":5,"zh":"Orbit · 光轨","en":"Orbit · Light trails","colors":["#080b20","#efffff","#87e9ff"],"zhGuide":"用光弧组织相互关联的节点，短标签依次亮起，避免铺满粒子。","enGuide":"Connect related points with arcs. Light up short labels in order, not a wall of particles."},
  {"id":"toy-v1","key":"toy","number":"05","seconds":5,"zh":"Toy · 立体玩具","en":"Toy · Sculpted","colors":["#fff9ed","#27224a","#ff785c"],"zhGuide":"给步骤分配圆角体块和软投影，轻弹一次再停稳。","enGuide":"Give each step a rounded volume and a soft shadow; bounce once, then settle."},
  {"id":"ink-v1","key":"ink","number":"06","seconds":5,"zh":"Ink · 水墨","en":"Ink · Brushwork","colors":["#faf9ed","#142520","#b43c25"],"zhGuide":"以留白区分主次，毛笔笔触渐显，朱色只点出关键结论。","enGuide":"Let whitespace lead; reveal brush strokes gradually and save vermilion for the takeaway."},
  {"id":"arcade-v1","key":"arcade","number":"07","seconds":5,"zh":"Arcade · 像素街机","en":"Arcade · Pixel","colors":["#212052","#fffbe2","#b6eeff"],"zhGuide":"像素阶梯边与有限色板适合关卡或流程，使用分步跳变。","enGuide":"Stage progress with pixel steps, limited colors and deliberate stepped motion."},
  {"id":"signal-v1","key":"signal","number":"08","seconds":5,"zh":"Signal · 撞色海报","en":"Signal · Poster","colors":["#3038fa","#fffae9","#daff00"],"zhGuide":"用钴蓝和荧光黄的强反差、粗黑体与斜切条表达简短对比。","enGuide":"Contrast short claims in bold type with diagonal lime cuts on cobalt."},
  {"id":"evergreen-v1","key":"evergreen","number":"09","seconds":6,"zh":"白刻绿 · 深绿白字","en":"Evergreen · White relief","colors":["#006241","#ffffff","#c8efd9"],"zhGuide":"铺深绿大底，白色饱满粗字配负形刻线图标；图标应来自本期主题。","enGuide":"Set bold white type and negative-space emblems on deep green. Derive icons from this topic."},
  {"id":"rush-v1","key":"rush","number":"10","seconds":6,"zh":"钴蓝快切","en":"Rush · Cobalt","colors":["#0032c9","#ffffff","#9fe4ff"],"zhGuide":"以整块钴蓝、白色斜体大字和切速线区分短促的要点。","enGuide":"Cut between concise claims with white italic type and speed lines across cobalt fields."},
  {"id":"glass-v1","key":"glass","number":"11","seconds":6,"zh":"液态玻璃 · 薄荷 C","en":"Glass · Mint C","colors":["#c7f9ef","#103d47","#06bab5"],"zhGuide":"以薄荷青渐变托起半透明浮层，边缘有折射高光，保证深色正文对比。","enGuide":"Float refractive panels over mint gradients. Keep highlights at the rim and text dark."},
  {"id":"pulse-v1","key":"pulse","number":"12","seconds":6,"zh":"律动 · 酸绿","en":"Pulse · Rhythm","colors":["#101010","#ffffff","#28f499"],"zhGuide":"用酸绿、亮紫、波形和粗短字打拍，不必引入音乐题材。","enGuide":"Punctuate beats with acid green, lilac waves and compact bold type; keep the actual subject."},
  {"id":"speed-v1","key":"speed","number":"13","seconds":6,"zh":"竞速 · 橙黑","en":"Speed · Kinetic","colors":["#101010","#f4f1e5","#ff4b17"],"zhGuide":"用斜切边、紧凑重字和橙红冲刺线强调变化或结果。","enGuide":"Use clipped edges, heavy condensed type and orange sprints to emphasize a change."},
  {"id":"quiet-v1","key":"quiet","number":"14","seconds":6,"zh":"原色纸 · 无印","en":"Quiet · Natural paper","colors":["#f3efe5","#27221c","#7f0019"],"zhGuide":"自然纸底配酒红小色块、克制的标签排版与细分隔线，少动效。","enGuide":"Use warm stock, oxblood labels and hairline dividers; keep movement restrained."},
  {"id":"build-v1","key":"build","number":"16","seconds":6,"zh":"拼色积木","en":"Build · Color blocks","colors":["#ffd31b","#0b213b","#e60020"],"zhGuide":"用红黄蓝积木式色块表示组件关系，随说明逐件扣合。","enGuide":"Snap primary-color blocks together as the explanation assembles a system."},
  {"id":"insight-v1","key":"insight","number":"17","seconds":8.708333333333334,"zh":"拆解 · 口播旁注","en":"Insight · Host notes","colors":["#fffdf3","#132335","#e64830"],"zhGuide":"贴着讲解节奏出关键词，黄底划线、手写红圈或箭头只强调转折。","enGuide":"Time margin notes to speech. Reserve yellow highlights and red circles for the pivot."},
  {"id":"lab-v1","key":"lab","number":"18","seconds":8.708333333333334,"zh":"实验室 · 交互","en":"Lab · Interaction","colors":["#fffbee","#182435","#1646b4"],"zhGuide":"像做实物演示那样聚焦单个控件，光标引导、对齐线与状态变换前后呼应。","enGuide":"Focus one control at a time and tie pointer motion, guides and state changes to a demo."},
  {"id":"stage-v1","key":"stage","number":"20","seconds":6,"zh":"立体舞台字","en":"Stage · Dimensional","colors":["#190505","#fffefa","#eb2417"],"zhGuide":"深色舞台、红色立体字和聚光留白服务一句有力结论。","enGuide":"Spotlight a single statement in dimensional red lettering on a dark stage."},
  {"id":"wild-v1","key":"wild","number":"21","seconds":6,"zh":"黄框图解","en":"Field · Yellow frame","colors":["#060809","#fffaf0","#ffcf00"],"zhGuide":"黄色标题和竖向框线标出观察对象，白色小字作说明，避免题材化装饰。","enGuide":"Frame the subject with a yellow keyline and headline. Add small white notes, not stock motifs."},
  {"id":"world-v1","key":"world","number":"22","seconds":8.708333333333334,"zh":"BBA · 综合新闻","en":"BBA · News","colors":["#aa1325","#ffffff","#ffddc2"],"zhGuide":"用台标、标题条和滚动新闻形成播报层级，只播用户给出的事实；无来源不显示实时信息。","enGuide":"Build a newsroom hierarchy with a bug, lower third and ticker. Only supplied facts; no simulated live reports."},
  {"id":"ticker-v1","key":"ticker","number":"23","seconds":8.708333333333334,"zh":"BubuAvatar · 财经","en":"BubuAvatar · Markets","colors":["#111d31","#ffffff","#ff9d2e"],"zhGuide":"深蓝底、橙色栏目头与数据条分层。只用提供的数字、单位与时间，缺项不编造。","enGuide":"Use navy, orange section headers and a data strip. Never invent values, units, timestamps or quotes."},
  {"id":"neon-v1","key":"neon","number":"26","seconds":6,"zh":"霓虹终端 · 赛博朋克","en":"Neon · Cyber terminal","colors":["#050b16","#32fff6","#fff316"],"zhGuide":"在暗底上用荧光黄、青色切角和少量洋红故障线，短促扫描后让正文静止。","enGuide":"Cut cyan corners into a dark surface, punctuate with yellow and magenta glitches, then hold text steady."},
].map(t=>Object.freeze({...t,colors:Object.freeze(t.colors)})));
const templatesById=new Map(VISUAL_TEMPLATES.map(t=>[t.id,t]));
export const visualTemplate=id=>templatesById.get(id);
export function usesNativeGraphics(id){return templatesById.has(id);}
export const isCollectionStyle=id=>usesNativeGraphics(id)&&id!==FOLIO_STYLE&&id!==EDITORIAL_STYLE;
export const PREVIOUS_PRESENTATION_COMPOSITION='avatar-presentation-composition@2.0.0';
export const PRESENTATION_COMPOSITION='avatar-presentation-composition@2.1.0';
export const HORIZONTAL_SPLIT_MODE='side-by-side';
export const PRESENTER_SIDES=Object.freeze({left:'人物在左，PPT 在右',right:'PPT 在左，人物在右'});
export const presenterSideFor=p=>p?.mode===HORIZONTAL_SPLIT_MODE&&p.presenterSide==='right'?'right':'left';
export const PRESENTATION_MODES=Object.freeze({
  slides:{label:'PPT 主画面',description:'原页全屏；圆形头颈头像只在四角找留白。都有内容时，选遮挡最少的一角。',layout:'pip'},
  presenter:{label:'数字人主画面',description:'数字人画面全屏，PPT 在不遮人物的空位等比叠放，不切左右栏。',layout:'host'},
  director:{label:'智能版式编排',description:'保留原页，可选全屏人物＋浮层、幻灯片＋圆形头像、左右各半分屏和纯幻灯片。'},
  studio:{label:'智能自由编排',description:'按讲解节奏，在数字人周围分批叠加关键词、数字、流程和比较元素；需要时才切图解。'},
  [HORIZONTAL_SPLIT_MODE]:{label:'横屏左右分屏',description:'全片固定左右各半，原比例显示 PPT。人物与 PPT 可互换位置。',layout:'split'},
  vertical:{label:'竖屏上下分屏',description:'720 × 1280；原比例幻灯片在上，居中人物裁到贴合下半屏。无中间黑条，底部单列字幕。',layout:'stack',outputFormat:'portrait'},
});
export const verticalPresentationSelected=draft=>(draft?.presentation?.mode??draft?.deckWork?.mode)==='vertical';
export const offCenterAnchor=position=>position==='left'||position==='right';
export function verticalAnchorIssue(draft){
  if(!draft?.anchor||!draft.anchorApproved)return '竖屏上下分屏请先验收一张人物居中的 4:3 定妆照。';
  if(offCenterAnchor(draft.anchorApprovedPosition))return '当前定妆照人物偏左或偏右，请换一张居中定妆照；系统不会裁切或移动人物。';
  if(draft.verticalAnchorChecked!==draft.anchor)return '请在「人物定妆」预览当前照片，并确认人物居中。';
  return '';
}
export const PRESENTATION_LAYOUTS=Object.freeze({pip:'PPT 主画面 · 四角圆形头像',host:'全屏人物 · 幻灯片浮层',split:'左右各半 · 人物与幻灯片',board:'纯幻灯片 / 图解',stack:'竖屏 · 上方幻灯片，下方人物',layered:'全屏人物 · 动态图文叠层'});
export const CORNERS=Object.freeze({auto:'自动选择遮挡最少的一角','bottom-right':'同等留白时优先右下','top-right':'同等留白时优先右上','bottom-left':'同等留白时优先左下','top-left':'同等留白时优先左上'});
export const GRAPHICS=Object.freeze({original:'原始页',...Object.fromEntries(GRAPHIC_KINDS.map(k=>[k,graphicLabel(k)]))});
// A studio animation is a reversible alternative to a sourced graphic, never
// a replacement for a slide. The server rechecks the source before rendering.
export function studioAnimationRole(draft,scene){
  if(draft?.mode!=='lecture'||draft.presentation?.mode!=='studio'||!Array.isArray(scene?.pages)||!scene.pages.length||
    !Array.isArray(scene.evidence)||!scene.pages.every(n=>scene.evidence.some(e=>e?.page===n&&typeof e.quote==='string'&&e.quote.trim()))||
    scene.broll||!Object.hasOwn(GRAPHICS,scene.graphic?.kind)||scene.graphic.kind==='original')return '';
  return scene.layout==='layered'?'overlay':scene.layout==='board'?'board':'';
}
export const P_LIMIT=Object.freeze({pages:30,selected:20,upload:48*1024*1024,sections:30,pageText:1600,language:['zh','en']});

// Planning, previews and both compositors must use the same displayed figure.
export function graphicValue(item,unit){
  const value=String(item?.value??'').trim(),suffix=String(unit??'').trim();
  if(!value||!suffix)return value;
  const normalized=value.normalize('NFKC'),token=suffix.normalize('NFKC');
  if(normalized.endsWith(token))return value;
  if(/^\p{Sc}$/u.test(token))return normalized.startsWith(token)?value:suffix+value;
  return value+(/^\p{Script=Latin}/u.test(token)?' ':'')+suffix;
}
export const graphicSlots=layout=>[layout?.left,layout?.right]
  .filter(s=>s?.safe&&s.w>=144&&s.h>=50).sort((a,b)=>b.w-a.w);
export const overlayNoSpace=()=>Object.assign(
  Error('没有足够的安全空间完整展示叠层图解，请改为全屏图解或调整定妆构图。'),
  {uiId:'deck.overlayNoSpace'});
