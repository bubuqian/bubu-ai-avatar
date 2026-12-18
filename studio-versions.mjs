import {copyFile,link,mkdir,readFile,readdir,rename,stat,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {ff,probe,renderScene} from './render.mjs';
import {studioStyle,studioText} from './dist/studio-design.js';
import {PRESENTATION_COMPOSITION,PREVIOUS_PRESENTATION_COMPOSITION} from './dist/presentation-options.js';

export const STUDIO_JOB=/^j-[a-f0-9]{16}$/u;
export const STUDIO_REV=/^v-[a-f0-9]{16}$/u;
const takePattern=/^take-\d\d(?:-a\d\d)?\.mp4$/u;
const assetPattern=/^a-[a-f0-9]{16}\.(mp4|webm|mov)$/u;
const audioPattern=/^voice-\d\d-aligned\.wav$/u;
const finalPattern=/^final(?:-r\d{2,3})?\.mp4$/u;
const json=path=>readFile(path,'utf8').then(JSON.parse);
const read=(path,fallback)=>json(path).catch(e=>{if(e.code==='ENOENT')return fallback;throw e;});
const has=path=>stat(path).then(s=>s.isFile(),()=>false);
async function write(path,value){
  const temp=path+'.'+randomBytes(8).toString('hex')+'.tmp';
  await writeFile(temp,JSON.stringify(value,null,2)+'\n',{flag:'wx'});
  // A concurrent Windows status reader may very briefly hold revision.json.
  // Preserve atomic replacement and fail normally for persistent errors.
  try{
    for(let attempt=0;;attempt++){
      try{await rename(temp,path);break;}
      catch(e){
        if(process.platform!=='win32'||!['EPERM','EBUSY'].includes(e.code)||attempt>=4)throw e;
        await delay(25*(attempt+1));
      }
    }
  }
  catch(e){await unlink(temp).catch(()=>{});throw e;}
}
const isReady=(job,pid)=>job?.projectId===pid&&!job.partial&&job.kind==='full'&&job.status==='done'&&job.presentationMode==='studio';
const same=(a,b)=>JSON.stringify(a||null)===JSON.stringify(b||null);

export function studioVersions({root,jobs,assets,statusFile,progress}){
  let active=null;
  const base=(pid,job)=>join(root,'studio-versions',pid,job);
  function busy(pid,job){return active?.pid===pid&&(!job||active.job===job);}
  async function library(pid){
    const ids=(await readdir(jobs)).filter(id=>STUDIO_JOB.test(id));
    const list=(await Promise.all(ids.map(id=>statusFile(id).catch(()=>null)))).filter(s=>isReady(s,pid));
    return list.sort((a,b)=>b.created.localeCompare(a.created)).map(({id,title,output,created})=>({id,title,output,created}));
  }
  async function source(pid,job){
    const status=await statusFile(job);
    if(!isReady(status,pid))throw Error('只能改版当前项目中已完成的智能自由编排成片。');
    const folder=join(jobs,job),snap=await json(join(folder,'project.json'));
    const plan=snap.plan;
    if(plan?.presentation?.mode!=='studio'||![PRESENTATION_COMPOSITION,PREVIOUS_PRESENTATION_COMPOSITION].includes(plan.presentationComposition))throw Error('该版本的旧素材未保存新版构图配方，不能直接做纯后期改版。');
    const final=String(status.output||'').split('/').at(-1);
    if(!finalPattern.test(final)||!await has(join(folder,final)))throw Error('原成片不存在。');
    const rows=[];
    for(const scene of plan.scenes){
      const id=scene.id,qr=status.quality?.rows?.[id],take=qr?.attempts.find(a=>a.n===qr.selected);
      if(!/^\d\d$/u.test(id)||!take||!takePattern.test(take.part)||!await has(join(folder,take.part)))throw Error('缺少第 '+id+' 段的已采用素材。');
      const detail=await json(join(folder,take.part.replace(/^take-/u,'scene-').replace(/\.mp4$/u,'.json')));
      if(!Number.isInteger(detail.frames)||!audioPattern.test(detail.aligned))throw Error('历史片段帧数或音轨无效。');
      // Restyling only interprets built-in graphics. Keep custom HTML scenes
      // byte-for-byte, including when another overlay changes in the same cut.
      const eligible=scene.layout==='layered'&&!scene.animationHtml&&Boolean(scene.graphic)&&Boolean(take.renderLayout?.cam)&&
        [take.renderLayout?.left,take.renderLayout?.right].some(s=>s?.safe&&s.w>=144&&s.h>=50)&&
        assetPattern.test(take.rawAsset)&&await has(join(assets,take.rawAsset))&&await has(join(folder,detail.aligned));
      rows.push({id,eligible,text:scene.text,frames:detail.frames,aligned:detail.aligned,part:take.part,
        ...(eligible?{raw:take.rawAsset,layout:take.renderLayout,design:plan.presentation.design||null}: {})});
    }
    return {final,rows};
  }
  async function inspect(pid,job){
    const dir=base(pid,job),pinned=await read(join(dir,'source.json'),null)||await source(pid,job);
    const adopted=await read(join(dir,'adopted.json'),{id:'original'});
    const versions=await Promise.all((await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e;})).filter(x=>STUDIO_REV.test(x)).map(async id=>{
      const rev=await read(join(dir,id,'revision.json'),null);
      if(rev?.status==='running'&&active?.id!==id){rev.status='failed';rev.error='应用已重启；可重新提交，原版未改动。';}
      return rev;
    }));
    return {original:{id:'original',output:`/media/${job}/${pinned.final}`},adopted:adopted.id,
      scenes:pinned.rows.map(({id,text,eligible,design})=>({id,text,eligible,design})),
      versions:versions.filter(Boolean).sort((a,b)=>b.created.localeCompare(a.created))};
  }
  async function start(pid,job,payload){
    if(active)throw Error('已有一个后期渲染任务，请稍后再试。');
    const id='v-'+randomBytes(8).toString('hex'),token={pid,job,id};active=token;
    const dir=base(pid,job),revDir=join(dir,id);
    try{
      const pinned=await read(join(dir,'source.json'),null)||await source(pid,job);
      const mode=payload.mode,from=payload.from||'original',scope=payload.scene||'all';
      if(!['preview','full'].includes(mode)||!(from==='original'||STUDIO_REV.test(from)))throw Error('修订设置无效。');
      const parent=from==='original'?null:await json(join(dir,from,'revision.json'));
      if(parent&&(parent.mode!=='full'||parent.status!=='done'))throw Error('只能基于原版或已完成的整片修订。');
      const candidates=pinned.rows.filter(r=>r.eligible&&(scope==='all'||scope===r.id));
      if(!candidates.length)throw Error('没有找到可改版的动效片段；原 PPT 和全屏图解保留。');
      const brief=studioText(payload.brief);
      if(!brief)throw Error('请先填写画面修改要求。');
      const designs=Object.fromEntries(pinned.rows.filter(r=>r.eligible).map(r=>[r.id,parent?.designs?.[r.id]??r.design]));
      const targets=(mode==='preview'?candidates.slice(0,1):candidates);
      const changed=targets.flatMap(row=>{
        const interpreted=studioStyle(brief,designs[row.id]);
        if(!interpreted.matched.length||interpreted.remaining)throw Error('未能完整识别修改要求。此处只支持风格预设、底板透明度、强调色和动效开关；台词、人物和编排顺序不会改动。');
        if(same(interpreted.design,designs[row.id]))return [];
        designs[row.id]=interpreted.design;return [row.id];
      });
      if(!changed.length)throw Error('要求与当前版本相同，无需重新渲染。');
      const rev={id,from,mode,scope,brief,designs,changed,status:'running',completed:0,phase:'rendering',created:new Date().toISOString()};
      await mkdir(revDir,{recursive:true});await write(join(dir,'source.json'),pinned);await write(join(revDir,'revision.json'),rev);
      void run(pid,job,rev,dir,revDir,pinned,typeof payload.preview==='string'?payload.preview:'').finally(()=>{if(active===token)active=null;});
      return rev;
    }catch(e){if(active===token)active=null;throw e;}
  }
  async function run(pid,job,rev,dir,revDir,pinned,previewId){
    const resultFile=join(revDir,'revision.json'),started=performance.now();
    const task={id:rev.id,kind:'studio',projectId:pid,status:'running'};
    progress?.begin(task,{total:rev.changed.length});
    const stage=phase=>{
      rev.phase=phase;
      progress?.change(task,{phase,completed:rev.completed,current:phase==='rendering'?Math.min(rev.completed+1,rev.changed.length):null});
    };
    stage('rendering');
    try{
      const folder=join(jobs,job),plan=(await json(join(folder,'project.json'))).plan;
      const parent=rev.from==='original'?null:await json(join(dir,rev.from,'revision.json'));
      const preview=STUDIO_REV.test(previewId)?await read(join(dir,previewId,'revision.json'),null):null;
      const adoptFile=(src,dst)=>link(src,dst).catch(e=>{if(!['EXDEV','EPERM','ENOTSUP'].includes(e.code))throw e;return copyFile(src,dst);});
      const outputs=[];
      let rendered=0,reusedPreview=0;
      for(const row of pinned.rows){
        const changed=rev.changed.includes(row.id);
        if(rev.mode==='preview'&&!changed)continue;
        const file=`take-${row.id}.mp4`,out=join(revDir,file);
        if(changed&&preview?.mode==='preview'&&preview.status==='done'&&preview.from===rev.from&&preview.changed[0]===row.id&&
          same(preview.designs[row.id],rev.designs[row.id])&&await has(join(dir,preview.id,file))){
          await adoptFile(join(dir,preview.id,file),out);reusedPreview++;
        }else if(changed){
          const scene=plan.scenes.find(s=>s.id===row.id);
          await renderScene(revDir,{...scene,avatar:join(assets,row.raw),broll:''},plan,
            {frames:row.frames,seconds:row.frames/24,aligned:join(folder,row.aligned)},
            {output:file,savedLayout:row.layout,designOverride:rev.designs[row.id]});
          rendered++;
        }else await adoptFile(parent?join(dir,parent.id,file):join(folder,row.part),out);
        if(changed){rev.completed++;progress?.checkpoint(task);stage('rendering');await write(resultFile,rev);}
        outputs.push({file,frames:row.frames});
      }
      if(rev.mode==='full'){
        stage('joining');await write(resultFile,rev);
        await writeFile(join(revDir,'video.ffconcat'),outputs.map(r=>`file '${r.file}'\nduration ${(r.frames/24).toFixed(9)}`).join('\n')+'\n');
        await ff(revDir,['-f','concat','-safe','1','-i','video.ffconcat','-i',join(folder,pinned.final),'-map','0:v:0','-map','1:a:0',
          '-c','copy','-movflags','+faststart','final.mp4']);
      }
      const file=rev.mode==='full'?'final.mp4':outputs[0].file;
      stage('checking');await write(resultFile,rev);
      const info=await probe(revDir,file,true),v=info.streams.find(s=>s.codec_type==='video'),a=info.streams.find(s=>s.codec_type==='audio');
      const frames=outputs.reduce((n,r)=>n+r.frames,0);
      if(v?.width!==1280||v.height!==720||v.avg_frame_rate!=='24/1'||Number(v.nb_read_frames)!==frames||
        !Number.isFinite(Number(a?.duration))||Math.abs(Number(a.duration)-frames/24)>.05)throw Error('画面尺寸、帧数或音画时长未通过验收。');
      Object.assign(rev,{status:'done',frames,rendered,reusedPreview,postSeconds:Math.round((performance.now()-started)/100)/10,
        output:`/studio-media/${pid}/${job}/${rev.id}/${file}`});
      await write(resultFile,rev);
      task.status='done';
    }catch(e){task.status='error';await write(resultFile,{...rev,status:'failed',error:e.message}).catch(err=>console.error(err));}
    finally{progress?.change(task,{completed:rev.completed});}
  }
  // Two tabs may choose different cuts while a render finishes. Commit in request
  // order, even when one choice needs more disk checks or an earlier choice fails.
  let adoption=Promise.resolve();
  function adopt(pid,job,id){
    const result=adoption.then(()=>commitSelection(pid,job,id));
    adoption=result.catch(()=>{});
    return result;
  }
  async function commitSelection(pid,job,id){
    if(!STUDIO_REV.test(id)&&id!=='original')throw Error('版本编号无效。');
    const dir=base(pid,job);
    if(id!=='original'){
      const member=await json(join(dir,id,'revision.json'));
      if(member.status!=='done'||member.mode!=='full'||!await has(join(dir,id,'final.mp4')))throw Error('只能采用已完成的整片版本。');
    }
    await mkdir(dir,{recursive:true});await write(join(dir,'adopted.json'),{id});
    return {id};
  }
  // A post-production revision pins an earlier stitch. Keep playback and
  // cut analysis together even after another candidate is adopted later.
  async function activeCut(pid,job){
    const dir=base(pid,job),selection=await read(join(dir,'adopted.json'),null);
    if(!selection||selection.id!=='original'&&!STUDIO_REV.test(selection.id))return null;
    const pinned=await read(join(dir,'source.json'),null);
    if(!finalPattern.test(pinned?.final))return null;
    const sourceOutput=`/media/${job}/${pinned.final}`;
    if(selection.id==='original')return {output:sourceOutput,sourceOutput};
    const item=await read(join(dir,selection.id,'revision.json'),null);
    const output=`/studio-media/${pid}/${job}/${selection.id}/final.mp4`;
    return item?.status==='done'&&item.mode==='full'&&item.output===output?{output,sourceOutput}:null;
  }
  async function activeOutput(pid,job){return (await activeCut(pid,job))?.output||'';}
  async function media(pid,job,id,file){
    const dir=join(base(pid,job),id),item=await json(join(dir,'revision.json'));
    if(item.status!=='done'||item.output!==`/studio-media/${pid}/${job}/${id}/${file}`)throw Error('此视频尚未通过验收。');
    return join(dir,file);
  }
  return {library,inspect,start,adopt,media,busy,activeOutput,activeCut,isActive:()=>Boolean(active)};
}
