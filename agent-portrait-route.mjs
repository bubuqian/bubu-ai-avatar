// Advisory: never infer a generation request from a crop estimate.
// "local-only" means a cloud editor exists but is not allowed and no local
// reference editor is available. Unknown is not evidence of missing weights.
export async function portraitRoute(input,ctx){
  const zh=ctx.lang==='zh',answer=(next,cn,en,detail={})=>({next,message:zh?cn:en,...detail});
  if(input.needsBody!==true)return answer('keep-or-reframe',
    '胸像或头像可以直接做近景。需要手势先问有没有更完整的原照；不要自动补画。',
    'Offer a close-up. For gestures ask about a wider source before suggesting any redraw.');
  if(!input.editor||input.editor==='unknown')return answer('check-editor',
    '请先核实当前助手能否基于原图向外扩展、是否需要上传。文生图不等于能编辑原照。',
    'Verify reference editing or outpainting and where it runs. Text-to-image alone is not sufficient.');
  if(['local','cloud'].includes(input.editor)){
    const cloud=input.editor==='cloud';
    return answer(cloud?'ask-before-upload':'ask-before-edit',
      (cloud?'先说明服务商及会传出的照片，单独取得上传许可。':'先确认照片只在本机处理。')+
      '征得重绘同意后，从原照向下扩到腰部，保留脸、发型和已有衣物；不要用上一张合成结果反复生成。按人物区域比例展示候选和交付取景，验收后用 create.anchor 导入成品。相似度可能变化。',
      (cloud?'Name the service and photos first. Request separate permission before upload. ':'Confirm local processing. ')+
      'Obtain redraw approval. Extend the original down to the waist once. Preserve the face, hair and visible clothing. Likeness may drift. Match the presenter area and show the actual delivery preview; only then import the approved result with create.anchor.',
      {cloud,requiresRedrawApproval:true,output:'PNG, presenter ratio, short edge ≥768 px / 人物区域比例，短边至少 768 像素'});
  }
  if(!['unavailable','local-only'].includes(input.editor))throw Error('未知编辑能力 / Unknown editor');
  if(!ctx.api)return answer('check-studio','未连接工作室，不能判断是否已安装。','Studio is offline; installation status is unknown.');
  if(ctx.bodyExtension?.()!==1)return answer('check-version',
    '当前服务未声明补全能力。先确认版本，空闲时经同意重启工作室，不要据此装模型。',
    'Check the Studio version first. Ask before restarting when idle. Do not infer missing models.');
  const route=input.withBackground?'sceneAnchor':'image';
  const report=await ctx.api('preflight?scope='+route).catch(()=>null);
  const check=report?.[route],models=report?.imageSetup?.models;
  if(!['api-verified','incomplete'].includes(check?.status)||!Array.isArray(models)||!models.length||
    models.some(m=>!['listed','not-listed'].includes(m.status)))return answer('check-connection',
    '未核实工作流或权重。请先检查当前 ComfyUI 连接和节点，不要重复下载。',
    'Could not verify the workflow or weights. Check the configured ComfyUI and its nodes first; do not download.',{route});
  const notListed=models.filter(m=>m.status==='not-listed').map(({path,bytes})=>({path,bytes}));
  if(notListed.length)return answer('review-local-setup',
    '只有确需补全才配置 H3 Image。清单未列出不代表磁盘上没有。先找已有权重，核对许可、缺项和空间，再单独询问是否安装。安装不代表同意生成。',
    'Only consider H3 Image if extension is necessary. Unlisted does not mean absent on disk. Check existing weights, terms and space. Ask separately before installation and generation.',
    {route,notListed,guide:'SYSTEM-REQUIREMENTS.md#h3-image'});
  if(check.status!=='api-verified'||check.missing?.length||check.invalid?.length)
    return answer('check-workflow','模型已列出，请核对工作流，不要重装权重。','Weights are listed. Check workflow compatibility instead of reinstalling.',{route});
  return answer('ask-local-redraw','本机 H3 Image 接口已通过检查。补画可能改变相貌，先问是否同意用原照生成一张草稿，再看图验收。',
    'Local H3 Image passed the API check. Likeness may change. Get explicit approval for one draft from the original, then show it for review.',
    {route,command:'extend_portrait'});
}
