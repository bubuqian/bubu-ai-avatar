// One wire format for the web editor, structured planning, CLI/MCP and the
// compositor. Types express relationships; a theme never changes the data.
const definitions={
  card:     ['要点卡','Key points',0,4],
  number:   ['数字卡','Key number',1,1],
  compare:  ['对比图','Comparison',2,4],
  bars:     ['柱状图','Bars',2,4,true],
  line:     ['折线图','Trend line',2,4,true],
  pie:      ['饼图','Pie',2,4,true],
  progress: ['进度图','Progress',1,4,true],
  flow:     ['流程图','Flow',2,6],
  diagram:  ['关系示意','Relationships',2,4],
  org:      ['组织结构','Organization',2,4],
  branch:   ['分支与汇合','Branch and merge',2,4],
  timeline: ['时间轴','Timeline',2,6],
  steps:    ['步骤拆解','Steps',2,6],
  highlight:['重点标注','Spotlight',1,4],
};
export const GRAPHIC_KINDS=Object.freeze(Object.keys(definitions));
export const graphicLabel=(kind,lang='zh')=>Object.hasOwn(definitions,kind)?definitions[kind][lang==='en'?1:0]:'';
export function graphicRule(kind){
  if(!Object.hasOwn(definitions,kind))return null;
  const [,,min,max,numeric=false]=definitions[kind];
  return {min,max,numeric};
}
export function normalizeGraphic(g,lang='zh'){
  const check=(valid,zh,en)=>{if(!valid)throw Error(lang==='en'?en:zh);};
  function field(v,max,required=false){
    const s=typeof v==='string'?v.trim():'';
    check(typeof v==='string'&&(!required||s)&&Array.from(s).length<=max&&!/[<>\\{}\x00-\x1f]/u.test(v),
      '请用纯文本填写标题和条目，检查空白内容或过长文字（上限 '+max+' 字）。',
      'Use plain text. Check required labels and length (limit '+max+' characters).');
    return s;
  }
  const {kind,animation='reveal',items=[]}=g??{};
  const rule=typeof kind==='string'&&graphicRule(kind);
  check(rule&&['still','reveal'].includes(animation)&&[undefined,1].includes(g.chartVersion),
    '图解类型、版本或动效无效。','Invalid graphic type, version or animation.');
  const title=field(g.title,38,true),summary=field(g.summary??'',84);
  let unit=field(g.unit??'',12);
  const {min,max,numeric}=rule;
  const count=min===max?String(min):min+'–'+max;
  check(Array.isArray(items)&&items.length>=min&&items.length<=max,
    graphicLabel(kind)+'需要 '+count+' 项。',graphicLabel(kind,'en')+' requires '+count+' item(s).');
  const rows=items.map(i=>({label:field(i?.label,22,true),value:field(i?.value??'',22,numeric||kind==='number')}));
  if(numeric){
    check(rows.every(i=>/^\d+(?:\.\d+)?$/u.test(i.value)&&Number(i.value)<=1e12),
      '每项请输入非负数字，单位请单独填写。','Use nonnegative numbers. Put units in the unit field.');
    const total=rows.reduce((n,r)=>n+Number(r.value),0);
    if(kind==='pie'||kind==='bars')check(total>0,'至少有一项须大于零。','At least one value must be positive.');
    if(kind==='pie'&&unit.normalize('NFKC')==='%')check(Math.abs(total-100)<1e-8,
      '百分比饼图各项合计须为 100%。','Pie percentages must add up to 100%.');
    if(kind==='progress'){
      check((!unit||unit.normalize('NFKC')==='%')&&rows.every(i=>Number(i.value)<=100),
        '进度仅接受 0–100 的百分数。','Progress requires a percentage between 0 and 100.');
      unit='%';
    }
  }
  return {kind,title,summary,unit,items:rows,animation,...(kind==='card'?{}:{chartVersion:1})};
}
