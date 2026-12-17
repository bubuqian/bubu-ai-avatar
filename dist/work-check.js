// H3 workflow requirements for the current render, not optional asset preparation.
// Frame-plan fallback may select base video on just one segment of a longer project.
export const graphs=['video','tailVideo','motionVideo','image','sceneAnchor','background'];
export function graphNeeds(plan,rows){
  const required=new Set();
  for(const [index,scene] of plan.scenes.entries()){
    const row=rows?.[index];
    const reuse=scene.videoSource==='reuse'||(!scene.videoSource&&scene.avatar);
    if(row?row.mode!=='new':reuse||plan.mode==='lecture'&&scene.layout==='board')continue;
    required.add(plan.motionRef?'motionVideo':plan.tailAnchor!==false&&!row?.fallback?'tailVideo':'video');
  }
  return [...required];
}
export function assessGraphs(checks,required){
  const unmet=[],optional=[],unknown=[];
  for(const key of graphs){
    const check=checks?.[key];
    if(check?.status==='api-verified'&&!check.invalid?.length&&!check.missing?.length)continue;
    if(!required.includes(key)){
      if(check)optional.push(key);
    }
    else if(!check||check.status==='unverified')unknown.push(key);
    else unmet.push(key);
  }
  return {required,unmet,optional,unknown,compatible:!unmet.length&&!unknown.length};
}
export function workBudget(rows){
  const tally=kind=>rows.filter(r=>r.mode===kind).length;
  return {fresh:tally('new'),reuse:tally('reuse'),graphics:tally('board'),
    audioMissing:rows.filter(r=>r.audioState==='missing').length,
    audioReview:rows.filter(r=>r.audioState==='review').length};
}
