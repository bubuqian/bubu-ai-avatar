export const EXPLAINER_VERSION='avatar-explainer@0.1.0';
export const EXPLAINER_LAYOUTS=Object.freeze({host:'host',overlay:'layered',board:'board'});

// Keep only preceding editorial information. Never forward code, paths,
// audio, screenshots, notes or the next shot's answer as continuity.
export const CONTINUITY_SHOTS=2;
export function directorTiming(scenes){
  let total=0,board=0,run=0,longest=0,custom=0;
  for(const s of scenes){
    const duration=s.estimateSeconds||0;
    total+=duration;
    if(s.kind==='board'){board+=duration;run+=duration;longest=Math.max(longest,run);}
    else run=0;
    if(s.kind!=='host'&&!s.graphic)custom++;
  }
  return {seconds:+total.toFixed(1),presenterPercent:total?Math.round(100*(total-board)/total):0,
    longestBoard:+longest.toFixed(1),custom};
}
export function previousBeats(scenes,index){
  const str=(v,n)=>typeof v==='string'?v.slice(0,n):'';
  if(index<=0)return [];
  return scenes.slice(Math.max(0,index-CONTINUITY_SHOTS),index).map((s,i)=>{
    const chart=s.graphic;
    return {
      scene:Math.max(0,index-CONTINUITY_SHOTS)+i+1,
      narration:str(s.text,240),direction:str(s.directorBrief,800),
      title:str(chart?.title||s.visual?.title,48),
      ...(Array.isArray(chart?.items)?{unit:str(chart.unit,12),items:chart.items.slice(0,6)
        .map(item=>({label:str(item?.label,22),value:str(item?.value,22)}))}:{})
    };
  });
}
