export const PROJECT_TYPES=Object.freeze({
  manuscript:Object.freeze({label:'稿件口播',description:'从写好的发言稿出发，自动分段、编排表演，生成纯数字人口播。',mode:'talk'}),
  presentation:Object.freeze({label:'演示讲解',description:'从 PPT、PDF 或网页导入内容，选择固定版式或智能编排，制作数字人讲解视频。',mode:'lecture'}),
  explainer:Object.freeze({label:'知识讲解',description:'从原稿与参考笔记出发，规划人物口播、叠层及全屏图解。',mode:'lecture'}),
  free:Object.freeze({label:'自由编排',description:'自己添加片段、选择素材和版式，适合逐段调试或混合剪辑。',mode:'talk'}),
});
export const PROJECT_ID=/^p-[a-f0-9]{24}$/u;
const JOB_ID=/^j-[a-f0-9]{16}$/u;
export const hasProjectType=value=>Object.hasOwn(PROJECT_TYPES,value);
export const inferProjectType=draft=>draft.mode==='talk'&&
  (String(draft.manuscriptText||'').trim()||draft.scenes?.some(s=>s.manuscriptKey))?'manuscript':'free';
export function editorJobIds(draft){
  return [...new Set([draft.voiceBatch?.id,draft.anchorCandidateJob,draft.backgroundCandidate?.id,
    ...Object.values(draft.stillTasks||{}).map(j=>j?.id),...(draft.scenes||[]).flatMap(s=>[s.voicePending?.id,s.timelineTake?.id,s.timelineTake?.basis?.id])]
    .filter(id=>typeof id==='string'&&JOB_ID.test(id)))];
}
