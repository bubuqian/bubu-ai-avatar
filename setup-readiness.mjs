// Translate the existing setup probes, without running jobs, contacting an AI
// provider, or including paths, credentials or arbitrary API responses in text.
export function setupReadiness(report){
  const en=report.language==='en', t=(zh,english)=>en?english:zh;
  const {ffmpeg:media,pdf,motion,voice,matte,qc,comfy}=report;
  const rows=[],counts={available:0,blocked:0,untested:0};
  const labels={available:t('可用','Available'),blocked:t('需处理','Blocked'),untested:t('待实测','Untested')};
  function add(id,label,checks,detail,verified=false,optional=false){
    const blockers=checks.filter(Boolean);
    const status=blockers.length?(optional?'optional':'blocked'):verified?'available':'untested';
    rows.push({id,label,status,blockers,detail:blockers.length?blockers.join(t('；','; ')):detail});
    counts[status]++;
  }
  const mediaIssue=!media.ready&&t('补齐 FFmpeg / ffprobe','Complete FFmpeg / ffprobe setup');
  const probeIssue=media.missing.includes('ffprobe')&&t('补齐 ffprobe','Install ffprobe');
  const offline=!comfy.chosen&&t('启动并选择本机 ComfyUI','Start and select local ComfyUI');
  const python=probe=>probe.status!=='python-runtime-verified'&&t('修复 Python 运行库','Check Python runtime');
  const model=probe=>probe.integrity==='mismatch'?t('权重校验失败','Weights failed verification'):
    !probe.filesFound&&t('补齐模型文件','Add model files');
  const [major,minor]=report.node.version.replace(/^v/u,'').split('.').map(Number);
  const compatible=major>22||(major===22&&minor>=19);
  add('node',t('启动环境','Launcher'),[!compatible&&t('需要 Node.js 22.19+','Requires Node.js 22.19+')],'Node.js '+report.node.version,true);
  add('media',t('视频合成工具','Media tools'),[mediaIssue&&mediaIssue+': '+media.missing.join(', ')],
    t('字幕、抠像、H.264、ffprobe 检查通过','Subtitles, chroma key, H.264 and ffprobe checked'),true);
  add('pdf',t('PDF 页面','PDF pages'),[!pdf.canRender&&'Poppler: pdfinfo / pdftoppm'],t('渲染工具可用','Rendering tools found'),true);
  add('pdfText',t('PDF 文字','PDF text'),[!pdf.canExtractText&&'Poppler: pdftotext'],t('文字提取工具可用','Text utility found'),true);
  const office=report.office&&pdf.canRender;
  add('pptx',t('PPTX 导入','PPTX import'),[!office&&mediaIssue],
    office?t('已找到 LibreOffice 和 PDF 工具，请核对原页','LibreOffice and PDF tools found; check slide fidelity'):
      t('基础读取，复杂版式请核对或改用 PDF','Basic import; check complex layouts or use PDF'));
  add('motion',t('动效与 HTML 录制','Motion and HTML capture'),[mediaIssue,
    (!motion.cli||!motion.gsap)&&'HyperFrames / GSAP',
    !motion.browser&&'Edge / Chrome',!motion.found&&motion.browser&&motion.cli&&motion.gsap&&t('无法启动浏览器','Browser launch failed')],
    t('浏览器检查通过，请试渲染','Browser checked; render a sample'));
  add('voice',t('VoxCPM2 配音','VoxCPM2 voice'),[mediaIssue,python(voice),model(voice),offline],
    t('共享队列空闲时再试音','Preview when the shared queue is idle'));
  add('matte',t('BiRefNet HR 抠图','BiRefNet HR matting'),[probeIssue,python(matte),model(matte)],
    t('请试抠一张照片','Test with a portrait'));
  add('alpha',t('透明 PNG 合成','Transparent PNG'),[probeIssue,!matte.alphaReady&&'Python: NumPy / Pillow'],
    t('无须抠图模型','No matting model needed'),true);
  add('qc',t('人脸质检工具','Face check tools'),[probeIssue,python(qc)&&'Python: OpenCV / NumPy'],
    t('人脸检测器检查通过','Detector checked'),true);
  const detector=matte.deskDetector;
  add('deskFace',t('桌前机位人脸定位','Desk portrait positioning'),[
    !matte.alphaReady&&'Python: NumPy / Pillow',
    detector!=='matte'&&detector!=='qc'&&t('未验证人脸定位；使用轮廓估算时请检查构图和麦克风位置。可补装人脸质检工具。',
      'Face detection not verified; check estimated framing and mic placement. Install face checks if needed.')],
    detector==='qc'?t('复用人脸质检环境','Using the face check runtime'):t('抠图环境可定位人脸','Using the matting runtime'),true);
  add('comfy','ComfyUI API',[offline],t('本机接口已响应','Local API responded'),true);
  const graphs={
    video:t('FastH3 基础口播','FastH3 presenter'),
    tailVideo:t('FastH3 首尾帧','FastH3 first/last frames'),
    motion:t('FastH3 动作参考','FastH3 motion reference')
  };
  let note=t('可用仅指所列工具通过检测，非整片验收。','Available applies to the listed tools only, not to the finished video.');
  if(comfy.includeH3Image){
    counts.optional=0;
    labels.optional=t('按需配置','Optional setup');
    graphs.image=t('选装 H3 Image · 人物重绘','Optional H3 Image · portrait redraw');
    graphs.sceneAnchor=t('选装 H3 Image · 带背景重绘','Optional H3 Image · redraw with scene');
    graphs.background=t('选装 H3 Image · 空背景生成','Optional H3 Image · generate backdrop');
    note+='\n'+t('本次额外检查了选装的 H3 Image，不会下载模型，也不会更改下次检查的范围。',
      'This check includes optional H3 Image. It does not download models or change the next check’s scope.');
  }
  for(const [name,label] of Object.entries(graphs)){
    const image=['image','sceneAnchor','background'].includes(name);
    const graph=comfy.graphs?.[name];
    const mediaCheck=name==='background'?false:['image','sceneAnchor'].includes(name)?probeIssue:mediaIssue;
    const invalid=graph?.status==='incomplete'&&t('节点或模型选项不匹配','Node or model options mismatch');
    const detail=graph?.status==='api-verified'?
      t('节点和选项匹配，尚未生成','Nodes and options match; not rendered'):
      t('工作流检查无结果，请重新检查','Workflow not verified; repeat setup check');
    add(name==='motion'?'motionVideo':name,label,[offline,invalid,mediaCheck],detail,false,image);
  }
  const title=t('布布 AI 数字人 · 功能检查结果','Bubu AI Avatar · Feature checks');
  const next=t('本次未执行 GPU 生成。使用 Start-Bubu-AI-Avatar.bat 打开应用，先试做一段短样片。',
               'No GPU generation was run. Open Start-Bubu-AI-Avatar.bat and test one short clip first.');
  return {title,labels,counts,rows,note,next};
}

export function formatReadiness({title,labels,counts,rows,note,next}){
  const summary=Object.keys(counts).map(k=>labels[k]+' '+counts[k]).join(' / ');
  return [title+' · '+summary,...rows.map(r=>'['+labels[r.status]+'] '+r.label+': '+r.detail),note,next].join('\n');
}

// The console should explain the next step for a first presenter video. The
// complete setup report still distinguishes each mode, tool and optional extra.
export function presenterChecklist(report){
  const en=report.language==='en', t=(zh,english)=>en?english:zh;
  const {ffmpeg,comfy,voice,matte}=report;
  const todo=[];
  if(!ffmpeg.ready)todo.push(t('补齐视频合成工具','finish setting up media tools'));
  if(!comfy.chosen)todo.push(t('启动并连接 ComfyUI','start and connect ComfyUI'));
  else if(['video','tailVideo'].some(id=>comfy.graphs?.[id]?.status!=='api-verified'))
    todo.push(t('核对 ComfyUI 的口播模型和工作流','check the presenter models and workflows in ComfyUI'));
  const needsSetup=item=>item.status!=='python-runtime-verified'||!item.filesFound||item.integrity==='mismatch';
  if(needsSetup(voice))todo.push(t('配置配音或使用自己的录音','set up voice synthesis or use your own recording'));
  if(needsSetup(matte))todo.push(t('配置抠图或使用现成定妆照','set up portrait cutout or use a finished presenter photo'));
  if(todo.length)return t('可先编辑项目。首次制作前还需：','You can edit projects now. Before making your first video: ')+todo.join(t('；','; '))+t('。','.');
  return t('基础检查通过。建议先试做一小段。','Basic checks passed. Try a short clip first.');
}
