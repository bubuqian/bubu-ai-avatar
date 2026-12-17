export const STILL_KINDS=Object.freeze(['background','anchor']);
export const generatedAnchorCandidate=project=>Boolean(project.anchorCandidateJob);
export function candidateBackgroundStage(project,job){
  const stage=generatedAnchorCandidate(project)&&job?.id===project.anchorCandidateJob?job.anchorStage:project.candidateStage;
  return ['studio','green','plain'].includes(stage)?stage:'studio';
}
export const stillTask=(project,kind)=>project.stillTasks?.[kind];
export function trackStillTask(project,job){
  if(!STILL_KINDS.includes(job?.kind)||!job.id)return;
  project.stillTasks={...project.stillTasks,[job.kind]:{id:job.id,created:job.created}};
}
export function receiveStillTask(project,job){
  const task=stillTask(project,job?.kind);
  if(!task||task.id!==job.id||task.status||job.status==='running')return false;
  task.status=job.status;
  if(job.status==='done'&&job.asset&&!job.reviewRejected){
    if(job.kind==='background')project.backgroundCandidate=backgroundCandidateOf(job);
    if(job.kind==='anchor'){
      project.anchorCandidate=job.asset;
      project.anchorCandidateJob=job.id;
      project.anchorCandidateMethod=job.anchorMethod==='cutout'?'cutout':'h3';
      project.anchorImagePrompt=job.imagePrompt||'';
      project.candidateStage=job.anchorStage||'studio';
      project.anchorCandidateFraming=job.framing||null;
      project.anchorCandidateStyle=job.photoStyle||'';
    }
  }else{
    task.error=job.error||job.step||'任务未完成，请重试。';
  }
  return true;
}
export const backgroundCandidateOf=job=>({asset:job.asset,id:job.id,brief:job.backgroundBrief||'',prompt:job.imagePrompt||'',photoStyle:job.photoStyle||'',seconds:job.stats?.modelSeconds});
