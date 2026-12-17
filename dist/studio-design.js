export const STUDIO_THEMES=Object.freeze({
  editorial:{label:'游戏编辑风',paper:'#142235',ink:'#ffffff',accent:'#81efff',radius:13},
  coast:{label:'海岸落日',paper:'#212547',ink:'#fff3fa',accent:'#ff9ba6',radius:19},
  blush:{label:'粉色清新',paper:'#ffe6ef',ink:'#471d39',accent:'#a22e65',radius:22},
  magazine:{label:'现代杂志',paper:'#191d2c',ink:'#fff7e8',accent:'#f9c86f',radius:5},
  mint:{label:'薄荷实验室',paper:'#e2f7ed',ink:'#103c37',accent:'#006056',radius:11},
  ink:{label:'水墨信笺',paper:'#faf7ea',ink:'#2d2b29',accent:'#98372d',radius:3},
  signal:{label:'霓虹电台',paper:'#221642',ink:'#fcf4ff',accent:'#89ffc3',radius:16},
  sun:{label:'杏黄手帐',paper:'#fff0c9',ink:'#431f09',accent:'#993100',radius:20},
});
export const studioText=(value,max=240)=>[...String(typeof value==='string'?value:'').normalize('NFKC').replace(/[\x00-\x1f\x7f]/gu,' ').trim()].slice(0,max).join('');
const hex=v=>typeof v==='string'&&/^#[a-f\d]{6}$/iu.test(v)?v.toLowerCase():'';
export const STUDIO_BORDERS=Object.freeze({sharp:4,soft:13,rounded:24});
export const STUDIO_TYPES=Object.freeze({
  sans:'"Microsoft YaHei UI","Noto Sans CJK SC",sans-serif',
  serif:'"Songti SC","SimSun","Noto Serif CJK SC",serif',
  mono:'Consolas,"Microsoft YaHei UI","Noto Sans Mono CJK SC",monospace',
});
const luminance=hexColor=>hexColor.slice(1).match(/../gu).map(s=>Number.parseInt(s,16)/255)
  .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
function contrast(a,b){const levels=[luminance(a),luminance(b)];return (Math.max(...levels)+.05)/(Math.min(...levels)+.05);}
export function studioAppearance(raw){
  const paper=hex(raw?.paper),ink=hex(raw?.ink);
  if(!paper||!ink||!Object.hasOwn(STUDIO_BORDERS,raw?.border)||!Object.hasOwn(STUDIO_TYPES,raw?.type))return null;
  return {paper,ink:contrast(paper,ink)>=4?ink:contrast(paper,'#ffffff')>=contrast(paper,'#111111')?'#ffffff':'#111111',border:raw.border,type:raw.type};
}
export function studioDesign(raw={}){
  const appearance=studioAppearance(raw?.appearance);
  return {theme:Object.hasOwn(STUDIO_THEMES,raw?.theme)?raw.theme:'editorial',
    opacity:Number.isInteger(raw?.opacity)?Math.max(0,Math.min(100,raw.opacity)):82,
    motion:raw?.motion==='still'?'still':'reveal',
    accent:hex(raw?.accent),...(appearance?{appearance}:{})};
}
export function studioPalette(raw){
  const {theme,accent,appearance}=studioDesign(raw),preset=STUDIO_THEMES[theme];
  const palette=appearance?{...preset,...appearance,radius:STUDIO_BORDERS[appearance.border]}:preset;
  return {...palette,accent:accent||palette.accent,font:STUDIO_TYPES[appearance?.type||'sans'],
    shadow:luminance(palette.ink)<.3?'#fff7':'#000b'};
}
export function studioDraftStyle(draft={}){
  if(!draft)return '';
  if(Object.hasOwn(draft,'style'))return typeof draft.style==='string'?draft.style:'';
  return [Object.hasOwn(STUDIO_THEMES,draft.theme)?STUDIO_THEMES[draft.theme].label:'',studioText(draft.visual)].filter(Boolean).join('，');
}
export function studioPresetText(text,theme){
  if(!Object.hasOwn(STUDIO_THEMES,theme))return studioText(text);
  const current=studioText(text),preset=STUDIO_THEMES[theme].label;
  const old=Object.values(STUDIO_THEMES).find(t=>current===t.label||current.startsWith(t.label+',')||current.startsWith(t.label+'、'));
  const rest=old?current.slice(old.label.length).replace(/^[,、\s]+/u,''):current;
  return [...[preset,rest].filter(Boolean).join('，')].slice(0,240).join('');
}
const themes=[['mint',/薄荷实验室|mint lab/iu],['ink',/水墨信笺|ink on paper/iu],['signal',/霓虹电台|neon radio/iu],['sun',/杏黄手帐|apricot journal/iu],['blush',/粉色清新|粉色系|粉色|blush/iu],['coast',/gta\s*6|海岸(?:落日)?|coast/iu],['magazine',/现代杂志(?:风格|风)?|杂志风|magazine/iu],['editorial',/游戏编辑(?:风格|风)?|editorial/iu]];
export function studioStyle(text,base){
  const design=studioDesign(base);
  let remaining=studioText(text),matched=[],explicit=new Set();
  const use=(rule,apply)=>{remaining=remaining.replace(rule,(...m)=>{apply(...m);matched.push(m[0]);return ' ';});};
  const set=(key,value)=>{design[key]=value;explicit.add(key);};
  for(const [theme,pattern] of themes)use(pattern,()=>{set('theme',theme);design.accent='';delete design.appearance;});
  use(/(?:底板|底色|背景板)?(?:不透明度)(?:调到|设为|为|到|\s|:)*(\d{1,3})\s*%/u,(_,v)=>set('opacity',Number(v)));
  use(/(?:底板|底色|背景板)?(?:透明度)(?:调到|设为|为|到|\s|:)*(\d{1,3})\s*%/u,(_,v)=>set('opacity',100-Number(v)));
  use(/(?:底板|底色|底)(?:再)?(?:更|稍微)?透明(?:一?点|一些)?|(?:再|更)?透明一?点/u,()=>set('opacity',design.opacity-15));
  use(/(?:底板|底色)(?:更实|更不透明)(?:一些|一点)?/u,()=>set('opacity',design.opacity+15));
  use(/(?:强调色|点缀色|主色)(?:改成|换成|用|设为|为|\s|:)*(#[a-f\d]{6})\b/iu,(_,v)=>set('accent',v));
  use(/(?:取消|关闭|不要)动效|静态展示/u,()=>set('motion','still'));
  use(/(?:开启|恢复)动效|逐个揭示|依次出现/u,()=>set('motion','reveal'));
  remaining=remaining.replace(/(?:请把|调整为|改成|换成|设置为|设为|麻烦|希望|想要|风格|画风|一点|一些|类似|保持|然后|以及)/gu,' ').replace(/[\s，。！？；、,:;.!?()]+/gu,'');
  return {design:studioDesign(design),matched,remaining,explicit:[...explicit]};
}
