import {UI_MESSAGES} from './ui-messages.js';

// Also imported in Node. Select a locale explicitly, never from browser state.
export const staleProgressSeconds=120;
// A late client can see an older server's last known ETA or a rounded
// percentage. Use the same display limits in the web views, CLI and MCP.
export function progressMetrics(task,now){
  const {phase,status,reason}=task;
  const waiting=task.kind==='queue'||status==='queued'||reason==='waiting'||['waiting','queued'].includes(phase);
  const reconnect=phase==='reconnect'||reason==='reconnect';
  const finishing=reason==='finishing'||phase==='joining'||task.stepId==='jobs.verifyFinal'||phase==='checking'&&task.kind==='studio';
  const stalled=status==='running'&&!waiting&&!reconnect&&Boolean(task.stalled||reason==='stalled'||now-task.updatedAt>staleProgressSeconds*1000);
  const reliable=status==='running'&&!waiting&&!reconnect&&!stalled&&!finishing&&!reason;
  const etaSeconds=(reliable&&Number.isFinite(task.etaSeconds)&&task.etaSeconds>0)||(status==='done'&&task.etaSeconds===0)?task.etaSeconds:null;
  const percent=Number.isFinite(task.percent)?Math.min(status==='done'?100:99,Math.max(0,task.percent)):null;
  return {waiting,reconnect,stalled,finishing,etaSeconds,percent};
}
const requestNames={
  seriesExport:['导出栏目版','Exporting series edition'],
  upload:['上传素材','Asset upload'],preflight:['兼容性检查','Compatibility check'],
  reference:['提取视频参考','Reference extraction'],portrait:['核对原照','Portrait check'],
  audio:['分析音轨','Audio analysis'],video:['分析视频','Video analysis'],
  actions:['校验动作','Action validation'],translate:['翻译表演指令','Direction translation'],
  performance:['AI 表演编排','AI performance planning'],manuscript:['讲稿分段','Script segmentation'],
  explainer:['讲解分镜','Explainer storyboard'],validate:['校验分镜','Storyboard validation'],
  models:['读取模型列表','Model discovery'],testAI:['AI 连接测试','AI connection test'],
  animation:['读取 HTML 动画','HTML animation import'],preview:['渲染动画预览','Animation preview'],
  align:['对齐字幕','Caption alignment'],subtitles:['导出字幕','Subtitle export'],
  report:['制作预检','Production check'],seams:['检查接缝','Cut check'],
  importDeck:['导入演示文稿','Slide import'],deck:['读取演示文稿','Loading slides'],
  presentation:['讲解编排','Presentation planning'],unpack:['导入项目包','Package import'],
  pack:['打包项目','Project packaging'],presenter:['更新数字人库','Presenter library update'],
  operations:['运行中心操作','Operations'],adopt:['切换成片版本','Version change'],
  submit:['登记任务','Job submission'],compile:['编译制作方案','Plan compilation'],
  guide:['Agent 制作建议','Agent guidance']
};
const phases={
  preparing:['准备中','Preparing'],rendering:['合成片段','Compositing segments'],
  animating:['准备动画素材','Preparing animation'],
  generating:['正在生成','Generating'],checking:['正在验收','Verifying output'],
  waiting:['等待共享 ComfyUI 空闲','Waiting for shared ComfyUI'],
  queued:['已提交到 ComfyUI，等待开始','Queued in ComfyUI'],
  joining:['正在拼接成片','Joining segments'],saving:['保存结果','Saving output'],
  reconnect:['正在重新连接 ComfyUI','Reconnecting to ComfyUI'],
  retry:['正在重试','Retrying'],running:['处理中','Processing'],
  done:['已完成','Complete'],review:['待人工复核','Needs review'],
  error:['任务失败','Failed'],paused:['已暂停','Paused']
};
const queue={
  running:['正在核对执行状态','Checking production status'],
  cancelled:['排队已取消','Queue entry cancelled'],
  blocked:['预检未通过，请查看运行中心','Preflight blocked · check Operations'],
  changed:['项目已变动，请重新确认','Project changed · confirm again'],
  checked:['已人工核实，请查看任务记录','Checked manually · see job history'],
  waiting:['已排队，等待调度','Waiting in the production queue'],
  held:['重启后待确认，请查看运行中心','Restarted · confirm in Operations'],
  dispatch:['正在提交制作任务','Submitting production job'],
  uncertain:['提交状态待核实，请查看运行中心','Submission unclear · check Operations']
};
const pick=(pair,language)=>pair[language==='en'?1:0];
export function requestName(type,language){
  return pick(Object.hasOwn(requestNames,type)?requestNames[type]:['应用请求','App request'],language);
}
export function progressLabel(task,language='zh'){
  const {kind,status,phase,stepId,queueState,stepArgs={}}=task;
  const msg=id=>UI_MESSAGES[id]?.[language==='en'?'en':'zh'];
  if(kind==='queue'&&status==='paused'&&Object.hasOwn(queue,queueState))return pick(queue[queueState],language);
  if(status==='error'||status==='paused')return pick(phases[status],language);
  if(status==='done'||status==='review'){
    if(!['jobs.videoReady','jobs.qualityPending','jobs.qualityDone','jobs.anchorReady',
      'jobs.cutoutReady','jobs.backgroundReady','jobs.voiceReady','jobs.audioBatchReady',
      'jobs.audioBatchNeedsReview','jobs.sceneCandidate'].includes(stepId))return pick(phases[status],language);
  }else{
    if(phase==='reconnect'||task.reason==='reconnect')return pick(phases.reconnect,language);
    if(kind==='queue')return pick(Object.hasOwn(queue,queueState)?queue[queueState]:queue.waiting,language);
    if(kind==='request')return requestName(task.requestType,language);
    if(phase==='waiting'||phase==='queued')return pick(phases[phase],language);
  }
  const template=msg(stepId);
  if(template){
    const params={...stepArgs};
    if(stepId==='jobs.audioBatchStep')params.label=msg(params.labelId)||msg('jobs.running');
    if(stepId==='jobs.qualityPending')params.suffix=params.previous?msg('jobs.qualityPrevious'):'';
    return template.replace(/\{(\w+)\}/gu,(_,name)=>String(params[name]??'—'));
  }
  return pick(Object.hasOwn(phases,phase)?phases[phase]:phases.running,language);
}
