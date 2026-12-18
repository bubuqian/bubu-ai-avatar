import {motionReferenceFor,videoPrompt,videoPromptVersionFor} from './profile.mjs';

export function sameNarration(a,b){
  return a.audio===b.audio&&a.language===b.language&&a.text===b.text;
}

// Compare the user's recipe, not the temporary audio/video IDs assigned by post-production.
export function samePresenter(source,a,next,b){
  if((source.nativeAspect??'4:3')!==(next.nativeAspect??'4:3'))return false;
  if(!a||a.layout==='board'||b.layout==='board'||!sameNarration(a,b))return false;
  if((a.avatar||'')!==(b.avatar||'')||source.anchor!==next.anchor||source.stage!==next.stage||
      source.motionRef!==next.motionRef||Boolean(source.tailAnchor)!==Boolean(next.tailAnchor))return false;
  const version=videoPromptVersionFor(source);
  const prompt=(plan,scene)=>videoPrompt(scene,{version,motionReference:motionReferenceFor(plan,scene)});
  return prompt(source,a)===prompt(next,b);
}

export function validateReuse(source,next,quality){
  return next.scenes.map((b,i)=>{
    const a=source.scenes[i];
    const reject=()=>{throw Object.assign(Error('第 '+(i+1)+' 段的原始素材或表演不匹配，请重新生成。'),
      {uiId:'jobs.reuseMismatch',uiArgs:{number:i+1}});};
    if(!a||!sameNarration(a,b))reject();
    if(b.layout==='board')return '';
    if(!samePresenter(source,a,next,b))reject();
    const row=quality?.rows?.[a.id],used=row?.attempts?.find(t=>t.n===row.selected);
    if(!used?.rawAsset||(a.avatar&&a.avatar!==used.rawAsset))reject();
    return used.rawAsset;
  });
}
