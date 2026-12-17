// Translate the existing setup probes, without running jobs, contacting an AI
// provider, or including paths, credentials or arbitrary API responses in text.
export function setupReadiness(report){
  const en=report.language==='en', t=(zh,english)=>en?english:zh;
  const {ffmpeg:media,pdf,motion,voice,matte,qc,comfy}=report;
  const rows=[],counts={available:0,blocked:0,untested:0,optional:0};
  const labels={available:t('可用','Available'),blocked:t('需处理','Blocked'),untested:t('待实测','Untested'),optional:t('按需配置','Optional setup')};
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
  add('ai',t('智能编排','AI planning'),[],report.codexExe?
    t('检测到 Codex CLI，请在设置中验证登录和模型','Codex CLI found; check login and model in Settings'):
    t('请在设置中验证 Codex CLI 或兼容 API','Test Codex CLI or a compatible API in Settings'));
  add('voice',t('VoxCPM2 配音','VoxCPM2 voice'),[mediaIssue,python(voice),model(voice),offline],
    t('共享队列空闲时再试音','Preview when the shared queue is idle'));
  add('matte',t('BiRefNet HR 抠图','BiRefNet HR matting'),[probeIssue,python(matte),model(matte)],
    t('请试抠一张照片','Test with a portrait'));
  add('alpha',t('透明 PNG 合成','Transparent PNG'),[probeIssue,!matte.alphaReady&&'Python: NumPy / Pillow'],
    t('无须抠图模型','No matting model needed'),true);
  add('qc',t('人脸质检工具','Face check tools'),[probeIssue,python(qc)&&'Python: OpenCV / NumPy'],
    t('人脸检测器检查通过','Detector checked'),true);
  add('comfy','ComfyUI API',[offline],t('本机接口已响应','Local API responded'),true);
  const graphs={
    video:t('FastH3 基础口播','FastH3 presenter'),
    tailVideo:t('FastH3 首尾帧','FastH3 first/last frames'),
    motion:t('FastH3 动作参考','FastH3 motion reference'),
    image:t('选装 H3 Image · 人物重绘','Optional H3 Image · portrait redraw'),
    sceneAnchor:t('选装 H3 Image · 带背景重绘','Optional H3 Image · redraw with scene'),
    background:t('选装 H3 Image · 空背景生成','Optional H3 Image · generate backdrop')
  };
  for(const [name,label] of Object.entries(graphs)){
    const image=['image','sceneAnchor','background'].includes(name);
    if(image&&!comfy.includeH3Image)continue;
    const graph=comfy.graphs?.[name];
    const mediaCheck=name==='background'?false:['image','sceneAnchor'].includes(name)?probeIssue:mediaIssue;
    const invalid=graph?.status==='incomplete'&&t('节点或模型选项不匹配','Node or model options mismatch');
    const detail=graph?.status==='api-verified'?
      t('节点和选项匹配，尚未生成','Nodes and options match; not rendered'):
      t('工作流检查无结果，请重新检查','Workflow not verified; repeat setup check');
    add(name==='motion'?'motionVideo':name,label,[offline,invalid,mediaCheck],detail,false,image);
  }
  const title=t('布布 AI 数字人 · 功能检查结果','Bubu AI Avatar · Feature checks');
  const note=t('可用仅指所列工具通过检测，非整片验收。原照抠图搭配内置或自带背景、复用定妆照、口播生成均不依赖 H3 Image。',
               'Available applies to the listed tools only. Cutouts with built-in or custom backgrounds, approved portraits and talking-head videos do not require H3 Image.');
  const imageScope=comfy.includeH3Image?
    t('本次额外检查了选装的 H3 Image，不会下载模型，也不会更改下次检查的范围。',
      'This check includes optional H3 Image. It does not download models or change the next check’s scope.'):
    t('已跳过选装的 H3 Image。仅在需要文生背景或重绘人物时，进入工作室的定妆区按需配置。只检查：node setup-windows.mjs -CheckOnly -IncludeH3Image',
      'Optional H3 Image skipped. Only for text-to-background or portrait redraw, open H3 Image setup in the portrait editor. Check only: node setup-windows.mjs -CheckOnly -IncludeH3Image');
  const next=t('本次未执行 GPU 生成。使用 Start-Bubu-AI-Avatar.bat 打开应用，先试做一段短样片。',
               'No GPU generation was run. Open Start-Bubu-AI-Avatar.bat and test one short clip first.');
  return {title,labels,counts,rows,note:note+'\n'+imageScope,next};
}

export function formatReadiness({title,labels,counts,rows,note,next}){
  const summary=Object.keys(counts).map(k=>labels[k]+' '+counts[k]).join(' / ');
  return [title+' · '+summary,...rows.map(r=>'['+labels[r.status]+'] '+r.label+': '+r.detail),note,next].join('\n');
}
