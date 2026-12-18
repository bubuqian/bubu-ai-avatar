import {createHash,randomBytes} from 'node:crypto';
import {mkdir,readFile,readdir,rename,unlink,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {hasProjectType,inferProjectType,PROJECT_ID,PROJECT_TYPES} from './dist/project-types.js';
import {PRESENTATION_MODES} from './dist/presentation-options.js';
import {hasApprovedAudio,voiceCandidates,voiceContext} from './dist/audio-review.js';
import {estimateFor,pictureChoice,takeFingerprint} from './dist/edit-state.js';
import {projectHistory} from './project-history.mjs';

export class ProjectError extends Error{constructor(message,http=400){super(message);this.http=http;}}
const unreadable=()=>Object.assign(new ProjectError('项目文件无法读取，请检查文件或从备份恢复。',422),{uiId:'project.unreadable'});
export function assertPresentationMode(record,requested){
  const locked=record?.type==='presentation'&&record.draft.presentation?.mode;
  if(locked&&Object.hasOwn(PRESENTATION_MODES,locked)&&requested!==locked)
    throw Object.assign(new ProjectError('制作模式已锁定。要换模式，请新建演示项目。',409),{uiId:'deck.modeLocked'});
}
import {projectFrameTarget} from './dist/output-options.js';
export function editorDraft(input,type,profile){
  if(!input||typeof input!=='object'||input.profile!==profile||!Array.isArray(input.scenes)||!input.scenes.length||input.scenes.length>30||
    input.scenes.some(s=>!s||typeof s!=='object'||Array.isArray(s))||!['talk','lecture'].includes(input.mode))throw new ProjectError('项目版本或片段结构不兼容');
  const {apiKey,api_key,key,token,directorKey,openaiKey,projectId,projectType,...draft}=input;
  const title=String(draft.title||'').replace(/[\u0000-\u001f\u007f]/gu,' ').trim().slice(0,60)||'未命名项目';
  // This is an editor draft, not the normalized, immutable production recipe.
  // Keep candidate assets, incomplete scenes and per-segment approvals intact.
  const mode=type==='free'?draft.mode:PROJECT_TYPES[type].mode;
  return {...draft,title,mode};
}
const card=({draft,backup,...fields})=>({...fields,title:draft.title,scenes:draft.scenes.length});
const jobKey=/^j-[0-9a-f]{16}$/u;
const posterKey=/^a-[a-f0-9]{16}\.(png|jpg|webp)$/u;
const positive=v=>Number.isFinite(v)&&v>0&&v<86400;
function runningTime(scene){
  if(hasApprovedAudio(scene)){
    const track=voiceCandidates(scene).find(v=>v?.asset===scene.audio);
    const recorded=[scene.audioApproval?.seconds,track?.seconds,track?.stats?.seconds].find(positive);
    if(recorded)return recorded;
  }
  return estimateFor(scene);
}

async function libraryContext(options){
  const owned=new Map();
  const [jobs,profiles]=await Promise.allSettled([options.jobs?.(),options.looks?.()]);
  if(jobs.status==='fulfilled'&&Array.isArray(jobs.value))for(const job of jobs.value){
    if(!PROJECT_ID.test(job?.projectId)||!jobKey.test(job.id))continue;
    if(!owned.has(job.projectId))owned.set(job.projectId,new Set());
    owned.get(job.projectId).add(job.id);
  }
  return {...options,owned,looks:profiles.status==='fulfilled'&&Array.isArray(profiles.value?.looks)?profiles.value.looks:[]};
}

// Return summaries, never full drafts, spoken text, thumbnails as bytes or task snapshots.
export const queuedDraftHash=draft=>createHash('sha256').update(JSON.stringify(draft)).digest('hex');
async function libraryCard(record,{owned,looks,active,statusFile,selected,queued}){
  const {draft,id}=record,scenes=draft.scenes,ids=owned.get(id)||new Set(),cache=new Map();
  async function status(key){
    if(!ids.has(key))return null;
    if(!cache.has(key)){
      const job=await statusFile(key).catch(()=>null);
      cache.set(key,job?.id===key&&job.projectId===id?job:null);
    }
    return cache.get(key);
  }
  // Bound optional history reads per project. Always check current timeline references.
  const activeJob=await status(active);
  let latest=null,queuedJob=null;
  // The queue does not edit the user's timeline. Project a full run onto
  // this card only while its immutable submission revision is still current.
  const matchingQueue=job=>job?.kind==='full'&&!job.partial&&
    ((job.queuedRevision??queued?.get(job.id))===record.rev||
      Boolean(job.queuedDraftHash&&job.queuedDraftHash===queuedDraftHash(draft)));
  for(const key of Array.from(ids).slice(0,6)){
    const job=await status(key);
    if(!queuedJob&&matchingQueue(job))queuedJob=job;
    if(job?.kind==='full'&&!job.partial&&job.status==='done'&&job.output){latest=job;break;}
  }
  let done=0,review=false,stale=false,failed=false,running=Boolean(activeJob),exact=true;
  let clipJob=null;
  for(const [index,s] of scenes.entries()){
    const take=queuedJob?{id:queuedJob.id,scene:String(index+1).padStart(2,'0')}:s.timelineTake;
    const task=queuedJob||await status(take?.id);
    failed||=Boolean(s.voiceError)&&!hasApprovedAudio(s);
    if(!task||!/^(\d\d)$/u.test(take.scene)){exact=false;continue;}
    const row=task.quality?.rows?.[take.scene];
    if(task.status==='running'&&task.id===active)running=true;
    if(!queuedJob&&(!take.inputs||take.inputs!==takeFingerprint(draft,s))){stale=true;exact=false;continue;}
    if(task.status==='error'||task.status==='paused'||task.status==='running'&&active!==task.id)failed=true;
    if(row?.selected){
      done++;
      if(task.kind==='full'&&!task.partial&&task.status==='done'&&(!clipJob||task.id===clipJob.id)&&take.scene===String(index+1).padStart(2,'0'))clipJob=task;
      else exact=false;
    }else{
      if(task.status==='review')review=true;
      exact=false;
    }
  }
  latest||=clipJob;
  const approved=draft.anchorApproved&&posterKey.test(draft.anchor)?draft.anchor:'';
  const cover=approved||scenes.find(s=>posterKey.test(s.broll))?.broll||'';
  const matching=approved?looks.filter(row=>row?.anchor===approved&&!row.archived&&row.voiceRef===(draft.voiceRef||'')):[];
  const look=matching.length===1?[matching[0].name,matching[0].look].filter(v=>typeof v==='string').join(' · ').slice(0,100):'';
  const primary=record.type==='presentation'&&!draft.presentation||record.type==='explainer'&&!draft.explainer;
  const needsPortrait=scenes.some(s=>!(draft.mode==='lecture'&&s.layout==='board')&&pictureChoice(s)==='new');
  const count=scenes.length,voiced=scenes.filter(hasApprovedAudio).length;
  const state=running?'running':failed?'error':review?'review':primary?'plan':
    scenes.some(s=>!voiceContext(s).text)?'script':stale?'stale':
    done===count?'done':voiced<count?'audio':needsPortrait&&!approved?'portrait':
    !draft.consent?'consent':done?'partial':'ready';
  const lengths=scenes.map(runningTime);
  const measured=Boolean(exact&&clipJob&&positive(clipJob.stats?.videoSeconds)&&Object.keys(clipJob.quality.rows).length===count);
  const seconds=measured?clipJob.stats.videoSeconds:lengths.every(positive)?lengths.reduce((a,b)=>a+b,0):null;
  let movie='';
  if(latest){
    const prefix='/media/'+latest.id+'/';
    if(typeof latest.output==='string'&&latest.output.startsWith(prefix)&&/^final(?:-r\d{2,3})?\.mp4$/u.test(latest.output.slice(prefix.length)))movie=latest.output;
    if(selected&&latest.presentationMode==='studio'){
      const chosen=await selected(id,latest.id).catch(()=>null);
      const revisionPrefix='/studio-media/'+id+'/'+latest.id+'/';
      if(typeof chosen==='string'&&(chosen.startsWith(revisionPrefix)&&/^v-[a-f0-9]{16}\/final\.mp4$/u.test(chosen.slice(revisionPrefix.length))||
          chosen.startsWith(prefix)&&/^final(?:-r\d{2,3})?\.mp4$/u.test(chosen.slice(prefix.length))))movie=chosen;
    }
  }
  if(!movie&&/^a-[a-f0-9]{16}\.mp4$/u.test(draft.portableMedia?.final))movie='/assets/'+draft.portableMedia.final;
  return {...card(record),overview:{done,voiced,state,seconds,measured,cover,look,portrait:Boolean(approved),movie}};
}

export async function openProjectStore(dir,profile){
  await mkdir(dir,{recursive:true});
  let writes=Promise.resolve();
  const serialized=task=>{const result=writes.then(task);writes=result.catch(()=>{});return result;};
  const file=id=>join(dir,`${id}.json`);
  async function read(id){
    if(typeof id!=='string'||!PROJECT_ID.test(id))throw new ProjectError('项目编号无效');
    try{
      const record=JSON.parse(await readFile(file(id),'utf8'));
      // Check the storage envelope before sorting cards or writing anything back.
      if(record?.id!==id||!hasProjectType(record.type)||!Number.isSafeInteger(record.rev)||record.rev<1||
        typeof record.updated!=='string'||!Number.isFinite(Date.parse(record.updated))||typeof record.draft?.title!=='string')throw unreadable();
      editorDraft(record.draft,record.type,profile);
      return record;
    }catch(e){
      if(e.code==='ENOENT')throw new ProjectError('找不到这个项目',404);
      if(e instanceof SyntaxError||e instanceof ProjectError)throw unreadable();
      throw e;
    }
  }
  async function commit(record){
    const temp=`${file(record.id)}.${randomBytes(6).toString('hex')}.tmp`;
    try{
      await writeFile(temp,JSON.stringify(record,null,2)+'\n',{encoding:'utf8',flag:'wx'});
      // Windows readers can momentarily hold the destination. Never remove the old draft to force the replace.
      for(let attempt=0;;attempt++){
        try{await rename(temp,file(record.id));break;}
        catch(error){
          if(process.platform!=='win32'||!['EPERM','EBUSY'].includes(error.code)||attempt>=4)throw error;
          await delay(25*(attempt+1));
        }
      }
    }
    finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
    return record;
  }
  const iso=()=>new Date().toISOString();
  const history=projectHistory({dir,read,commit,normalize:(input,type)=>editorDraft(input,type,profile),
    checkMode:assertPresentationMode,ErrorType:ProjectError});
  return {
    read,
    history:(id,input,options)=>serialized(()=>history.run(id,input,options)),
    async list(options){
      const items=(await readdir(dir)).filter(name=>name.endsWith('.json')&&PROJECT_ID.test(name.slice(0,-5)));
      const context=options&&await libraryContext(options),cards=[];
      for(let i=0;i<items.length;i+=12)cards.push(...await Promise.all(items.slice(i,i+12).map(async name=>{
        const id=name.slice(0,-5);
        let record;
        try{record=await read(id);}
        catch{return {id,title:id,updated:'',scenes:0,unavailable:true};}
        if(!context)return card(record);
        try{return await libraryCard(record,context);}
        catch{return card(record);} // Bad optional metadata cannot hide a valid editor draft.
      })));
      return cards.sort((a,b)=>b.updated.localeCompare(a.updated)||a.id.localeCompare(b.id));
    },
    create({type,draft,legacy=false,backup},prepare){return serialized(async()=>{
      if(legacy)type=inferProjectType(draft||{});
      if(!hasProjectType(type))throw new ProjectError('请选择项目类型');
      const editor=editorDraft(draft,type,profile),before=backup?editorDraft(backup,'free',profile):null;
      // A browser can safely retry an interrupted first migration; never overwrite a saved project.
      const id='p-'+(legacy?createHash('sha256').update(JSON.stringify(editor)).digest('hex').slice(0,24):randomBytes(12).toString('hex'));
      if(legacy){try{return await read(id);}catch(e){if(e.http!==404)throw e;}}
      const prepared=prepare?editorDraft(await prepare(editor,id),type,profile):editor;
      const at=iso();
      return commit({id,type,created:at,updated:at,archivedAt:null,rev:1,draft:prepared,backup:before});
    });},
    // Only the pristine, one-use Agent placeholder (create + job receipt)
    // can change type. Never match a project by title, date, or image hash.
    continuePortrait(id,{rev,jobId,type,draft},{statusFile,busy}){return serialized(async()=>{
      const old=await read(id),source=old.draft;
      const conflict=()=>{throw new ProjectError('定妆草稿已改变或不匹配。请先查看原项目，勿重复新建。 / Portrait draft changed or mismatched. Inspect the original project before retrying.',409);};
      if(rev!==old.rev||old.rev!==2||old.type!=='free'||old.archivedAt||old.trashedAt||old.backup||busy()||
        source.agentPortraitDraft!==true||source.consent!==true||source.anchorApproved||source.anchor||
        source.scenes.length!==1||source.scenes[0].text!==''||!['cutout','h3'].includes(source.anchorMethod)||
        typeof jobId!=='string'||!jobKey.test(jobId)||source.stillTasks?.anchor?.id!==jobId||
        !hasProjectType(type)||draft?.consent!==true||draft?.anchorApproved!==true||
        draft?.anchorApprovedMethod!==source.anchorMethod||!posterKey.test(draft?.anchor))conflict();
      const job=await statusFile(jobId);
      if(job?.id!==jobId||job.projectId!==id||job.status!=='done'||job.reviewRejected||job.kind!=='anchor'||
        job.anchorMethod!==source.anchorMethod||(job.anchorMethod==='h3'&&job.extendBody!==true)||
        job.asset!==draft.anchor||job.anchorStage!==draft.stage||
        draft.stage!==source.stage||draft.deckWork?.mode==='vertical'&&job.framing?.position!=='center')conflict();
      // Never orphan manual checkpoints by changing their owner's type.
      if((await history.run(id,{action:'list',rev})).total||busy())conflict();
      const next=editorDraft(draft,type,profile);
      if(job.framing?.aspect&&(
        (source.portraitIntent?.type&&source.portraitIntent.type!==type)||
        job.framing.target!==projectFrameTarget(next)||
        job.framing.aspect!==(next.nativeAspect??'4:3')))
        throw new ProjectError('制作类型或镜位已变化，请先重新确认定妆。 / Project or camera changed; reframe and review the portrait.',409);
      for(const key of ['photo','anchorFraming','anchorMethod','draftStage','backgroundMode','backdropId','backgroundUpload'])
        if(source[key]!==undefined)next[key]=source[key];
      delete next.agentPortraitDraft;
      next.anchorTab='existing';
      next.stillTasks={anchor:{...source.stillTasks.anchor,status:'done'}};
      next.anchorApprovedPosition=job.framing?.position||source.anchorFraming?.position;
      next.anchorApprovedShot=job.framing?.shot||source.anchorFraming?.shot;
      return commit({...old,type,rev:old.rev+1,updated:iso(),draft:next});
    });},
    save(id,{rev,draft,backup}){return serialized(async()=>{
      const old=await read(id);
      if(old.trashedAt)throw new ProjectError('项目已移入回收站，请先恢复',409);
      if(old.archivedAt)throw new ProjectError('项目已归档，请先恢复',409);
      if(rev!==old.rev)throw Object.assign(new ProjectError('这个项目在另一窗口已更新；本页没有覆盖磁盘版本',409),{uiId:'project.newerRevision'});
      const next=editorDraft(draft,old.type,profile),before=backup?editorDraft(backup,'free',profile):old.backup;
      assertPresentationMode(old,next.presentation?.mode);
      if(JSON.stringify(next)===JSON.stringify(old.draft)&&JSON.stringify(before)===JSON.stringify(old.backup))return old;
      // Follow the editor's explicit pre-edit backup, including edits still in
      // its debounce window. Ordinary typing must not create a version per key.
      if(backup||old.draft.scenes.length!==next.scenes.length||old.draft.anchor&&old.draft.anchor!==next.anchor||
         !old.draft.presentation&&next.presentation||!old.draft.explainer&&next.explainer)
        await history.checkpoint(old,'edit','',backup?before:old.draft);
      return commit({...old,rev:old.rev+1,updated:iso(),draft:next,backup:before});
    });},
    archive(id,archived){return serialized(async()=>{
      if(typeof archived!=='boolean')throw new ProjectError('项目归档状态无效');
      const old=await read(id);
      if(old.trashedAt)throw new ProjectError('项目已移入回收站，请先恢复',409);
      if(Boolean(old.archivedAt)===archived)return card(old);
      const at=iso();return card(await commit({...old,rev:old.rev+1,updated:at,archivedAt:archived?at:null}));
    });},
    trash(id,{trashed,rev}){return serialized(async()=>{
      if(typeof trashed!=='boolean'||!Number.isSafeInteger(rev))throw new ProjectError('回收站操作或项目版本无效');
      const old=await read(id);
      if(rev!==old.rev)throw new ProjectError('项目在另一窗口发生了变更；请刷新项目库后重试',409);
      if(Boolean(old.trashedAt)===trashed)return card(old);
      const at=iso();
      return card(await commit({...old,rev:old.rev+1,updated:at,trashedAt:trashed?at:null}));
    });},
  };
}
