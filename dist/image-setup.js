import {uiLanguage,t} from './ui-language.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
const labels={
  listed:['已列出','Listed'], 'not-listed':['未列出','Not listed'],unknown:['未核实','Unverified']
};
const names=['background','image','sceneAnchor'];
const source='https://huggingface.co/Comfy-Org/MiniMax-H3-Image';
const license='https://huggingface.co/MiniMaxAI/MiniMax-H3-Image/blob/main/LICENSE';
const title=()=>tr('配置 H3 Image','Set up H3 Image');
const size=bytes=>(bytes/1e9).toFixed(2)+' GB';
const node=(tag,text='',cls='')=>{
  const el=document.createElement(tag);
  el.textContent=text;if(cls)el.className=cls;return el;
};
const button=(id,text,action,css='secondary')=>{
  const el=node('button',text,css);el.type='button';el.id='h3-'+id;el.onclick=action;return el;
};
function link(label,url){
  const el=node('a',label);el.href=url;el.target='_blank';el.rel='noopener noreferrer';return el;
}
const ready=c=>c?.status==='api-verified'&&!c.missing?.length&&!c.invalid?.length;
const listed=model=>tr(...(labels[model.status]||labels.unknown));

// The handoff contains no project, private paths, addresses, media or free-form
// strings from the ComfyUI API. Model names come from the shipped manifest.
export function handoff(report,route){
  const models=report?.imageSetup?.models||[];
  const task=names.includes(route)?t('jobs.probe.'+route):tr('可选生图工作流','optional image workflows');
  return [
    tr('请在本机为 Bubu AI Avatar 按需配置 H3 Image：','Help me set up H3 Image locally for Bubu AI Avatar: ')+task+'.',
    tr('先定位当前工作室目录，读 SYSTEM-REQUIREMENTS.md 和 model-manifest.json，只核对 optional=h3-image。只复用现有的通用 ComfyUI 和实际模型目录。先只读检查接口、节点、已有文件及可用空间；未列出不代表没有，请先排查服务、目录、名称和模型列表刷新。','Locate this Studio installation, read SYSTEM-REQUIREMENTS.md and model-manifest.json, and inspect only optional=h3-image. Reuse the existing shared ComfyUI and its real model folders. First check connectivity, nodes, local files and free space read-only. Not listed does not mean missing: check paths, names and model list refresh first.'),
    ...models.map(m=>'- models/'+m.path+' · '+size(m.bytes)+' · '+listed(m)),
    tr('请先逐项报告缺什么、来源、许可、预计下载量、目标和影响，逐项等我明确同意后再操作。仅补缺项；不覆盖已有文件、不另装实例、不改视频权重或驱动，不上传肖像或执行生成。不打断队列，重启前先征得我同意。','List gaps, sources, license, download sizes, destinations and effects. Ask for my explicit approval for each change. Only add missing components. Do not overwrite files, install a second instance, change video weights or drivers, upload portraits or render. Do not interrupt jobs. Ask before restarting.'),
    source,license,
    tr('配置后复查当前应用指向的 ComfyUI，确认需要的工作流节点和三个模型选项；明确区分接口通过与实际生成。','Recheck the instance configured for this app, including the requested nodes and all three model selectors. Distinguish API checks from a real render.'),
    'node setup-windows.mjs -CheckOnly -IncludeH3Image'
  ].join('\n');
}

let running;
export function openImageSetup({request,route,alternative,onVerified}){
  if(running?.open)return;
  if(!document.getElementById('h3-styles')){
    const css=node('link');css.id='h3-styles';css.rel='stylesheet';css.href='/image-setup.css';document.head.append(css);
  }
  const dialog=running=node('dialog');dialog.id='image-setup';dialog.setAttribute('aria-labelledby','h3-title');
  const head=node('div','','section-head'),heading=node('h2',title());heading.id='h3-title';
  const dismiss=()=>dialog.close();
  head.append(heading,button('close',tr('关闭','Close'),dismiss,'text-button'));
  const intro=node('p',tr('仅在生成新背景或重绘人物时使用。只换背景、复用定妆照、生成口播和首尾帧都可以跳过。','Only for generating a new scene or redrawing a presenter. Skip it for cutouts, saved portraits, speech video and first/last frames.'));
  const info=node('section'),details=node('div'),actions=node('div','','row');
  info.setAttribute('role','status');info.id='h3-status';
  dialog.append(head,intro,info,details,actions);
  document.body.append(dialog);
  dialog.onclose=()=>dialog.remove();
  let checking=false;
  async function check(){
    if(checking)return;checking=true;
    info.replaceChildren(node('p',tr('正在核对本机 ComfyUI，只检查接口，不下载、不生成…','Checking the local ComfyUI API. No downloads or generation…')));
    details.replaceChildren();actions.replaceChildren();
    let report;
    try{report=await request('/api/preflight?scope=stills');}catch{report=null;}
    checking=false;
    if(!dialog.open)return;
    const models=report?.imageSetup?.models||[];
    const targets=names.includes(route)?[route]:names;
    const ok=targets.every(k=>ready(report?.[k]));
    const unknown=targets.some(k=>!report?.[k]||report[k].status==='unverified');
    const missing=models.filter(m=>m.status==='not-listed');
    const bytes=missing.reduce((n,m)=>n+m.bytes,0);
    const caption=ok?tr('接口已匹配 · 尚未试生成','API matched · no render yet'):
      unknown?tr('尚未核实 · 先检查连接','Not verified · check the connection'):
        tr('当前生图工作流还不能使用','Image workflow needs setup');
    const next=ok?tr('无需重复安装。关闭面板后，手动点击原来的生成按钮。','No reinstall needed. Close this panel and click Generate when ready.'):
      unknown?tr('先启动已配置的 ComfyUI 并确认地址、节点和模型列表可读取，再重新检测。现在不能确定缺少文件。','Start your configured ComfyUI, check its address, nodes and model lists, then recheck. Missing files cannot be confirmed yet.'):
      bytes?tr('未列出的文件共约 ','Unlisted files total about ')+size(bytes)+tr('。请先核对现有文件、名称和目录，不要直接重下。','; verify existing files, names and folders before downloading.'):
        tr('先检查工作流节点和版本兼容性，不要重复下载权重。','Check node availability and version compatibility before downloading any weights.');
    info.dataset.state=ok?'ready':'check';
    info.replaceChildren(node('strong',caption),node('p',next));
    if(ok)onVerified?.(route);
    const workflows=node('div','','h3-workflows');
    for(const k of names){
      const result=report?.[k];
      const status=ready(result)?tr('已匹配','Matched'):result?.status==='incomplete'?tr('待配置','Needs setup'):tr('未核实','Unverified');
      const label=node('span',t('jobs.probe.'+k)+' · '+status);
      if(k===route)label.className='chosen';
      workflows.append(label);
    }
    details.append(workflows);
    const nodes=new Set(targets.flatMap(k=>report?.[k]?.missing||[]));
    if(nodes.size)details.append(node('p',tr('未识别的节点：','Unavailable nodes: ')+[...nodes].join(', '),'h3-nodes'));
    if(!ok){
      const hand=node('section','','h3-handoff');
      hand.append(node('h3',tr('交给本机 Agent','Use your local agent')),
        node('p',tr('复制指令发给你的 Agent。它应先检查，列出来源、许可、磁盘占用和改动，逐项等你确认。此处不会自动安装。','Send the instructions to your agent. It should first report sources, license, storage and changes for your approval, item by item. Nothing installs automatically.')));
      const task=handoff(report,route);
      const field=node('textarea');field.readOnly=true;field.rows=5;field.value=task;field.hidden=true;
      field.setAttribute('aria-label',tr('本机配置指令','Agent setup instructions'));
      const copy=button('copy',tr('复制配置指令','Copy setup instructions'),async()=>{
        try{await navigator.clipboard.writeText(task);copy.textContent=tr('已复制，粘贴给 Agent','Copied · paste into your agent');}
        catch{field.hidden=false;field.select();copy.textContent=tr('请手动复制','Copy the selected text');}
      },'primary');
      const toggle=button('view',tr('查看指令','View instructions'),()=>{
        field.hidden=!field.hidden;toggle.textContent=field.hidden?tr('查看指令','View instructions'):tr('收起','Hide');
      },'text-button');
      hand.append(copy,toggle,field);details.append(hand);
    }
    const manual=node('details');manual.id='h3-manual';
    manual.append(node('summary',tr('手动配置与文件清单','Manual setup and file list')),
      node('p',tr('完整生图权重约 68.54 GB。先核对许可和磁盘，再把确实缺少的文件放入现有 ComfyUI 的模型目录。不要替换视频编码器。','Full image weights: about 68.54 GB. Check the license and storage first. Place only missing files in the existing ComfyUI models directory. Keep the video encoder.')));
    for(const model of models){
      const row=node('div','','h3-model');
      row.append(node('code','models/'+model.path),node('span',size(model.bytes)+' · '+listed(model)));
      manual.append(row);
    }
    if(!models.length)manual.append(node('p',tr('请参考安装目录的 model-manifest.json 中 optional=h3-image 的三项。','See the three optional=h3-image entries in model-manifest.json.')));
    manual.append(node('p',tr('按 SYSTEM-REQUIREMENTS.md 核对 MiniMaxH3ImageConditioning 节点，刷新模型列表。若需重启 ComfyUI，请先确认所有任务已结束。回到此处点「重新检测」。','Use SYSTEM-REQUIREMENTS.md to check MiniMaxH3ImageConditioning. Refresh the model list. Restart ComfyUI only when idle if needed, then return here and click Recheck.')),
      link(tr('模型文件与说明 ↗','Model files ↗'),source),' · ',link(tr('模型许可 ↗','License ↗'),license));
    details.append(manual);
    if(!ok&&alternative){
      const hint=node('p',tr('保留原照片中的人物。跳过安装只会切换制作方式，选好背景后再点「'+t('anchor.compose')+'」。',
        'Keep the person in your photo. Skipping setup only switches modes. Choose a background, then click “'+t('anchor.compose')+'”.'));
      hint.id='h3-alternative-hint';
      const skip=button('alternative',tr('跳过安装，给原照片换背景','Skip setup and change the background'),()=>{dismiss();alternative();});
      skip.setAttribute('aria-describedby',hint.id);
      details.append(hint);actions.append(skip);
    }
    actions.append(button('check',tr('重新检测','Recheck'),check),button('return',tr('返回','Back'),dismiss,ok?'primary':'secondary'));
  }
  dialog.showModal();void check();
}
