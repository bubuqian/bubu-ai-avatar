// Both launchers and the UI share a release policy, scoped to this installation.
// No service, scheduler registration, dependency changes or in-session installs.
import {randomUUID,createHash} from 'node:crypto';
import {lstat,mkdir,mkdtemp,readFile,rename,rm,unlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {RELEASE_VERSION} from './dist/guide.js';
import {stable,queryRelease,downloadRelease} from './update-feed.mjs';
import {extractProgram} from './update-archive.mjs';
import {upgrade} from './upgrade.mjs';

const DAY=86400000,defaults={mode:'ask',intervalDays:1};
const invalid='请检查更新设置 / Check update settings';
const busy='正在检查或更新，请稍后重试 / An update check or installation is in progress';
const incomplete='升级未完成，请用对应安装包回退 / Upgrade unfinished; use the matching package to roll back';
const stat=f=>lstat(f).catch(e=>{if(e.code!=='ENOENT')throw e;});
async function json(file,max=16384){
  const s=await stat(file);
  if(!s)return null;
  if(!s.isFile()||s.nlink!==1||s.isSymbolicLink()||s.size>max)throw Error(invalid);
  return JSON.parse(await readFile(file,'utf8'));
}
function valid(p){
  return ['ask','off','auto'].includes(p?.mode)&&[1,7,30].includes(p.intervalDays);
}
const allowedStates=['available','current','offline','unverified','failed','updated','deferred'];
const validId=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);

export function createUpdates({dir=import.meta.dirname,installed=RELEASE_VERSION,clock=Date.now,request=fetch,
  port=Number(process.env.AVATAR_STUDIO_PORT||8193)}={}){
  const base=join(dir,'.bubu-updates'),policy=join(base,'policy.json'),cache=join(base,'check.json'),
    lock=join(base,'checking'),marker=join(dir,'.upgrade-lock');
  async function edition(){
    if(await stat(marker))throw Error(incomplete);
    if(await stat(join(dir,'.git'))||await stat(join(dir,'release','layout.json')))return null;
    const index=await json(join(dir,'program-files.json'),1024*1024);
    if(index?.schema!==1||index.version!==installed||!['Clean','Share'].includes(index.edition)||
      !index.files?.['server.mjs'])return null;
    const folder=await stat(base);
    if(folder&&(!folder.isDirectory()||folder.isSymbolicLink()))throw Error(invalid);
    return index.edition;
  }
  async function load(){
    const type=await edition();
    if(!type)return {installed,supported:false,status:'unsupported',mode:'off',intervalDays:1,checkedAt:null,available:null};
    const prefs=await json(policy)??defaults;
    if(!valid(prefs))throw Error(invalid);
    const c=await json(cache).catch(()=>null);
    const fresh=c?.installed===installed&&c.edition===type&&allowedStates.includes(c.status)&&
      Number.isSafeInteger(c.time)&&c.time>0&&c.time<=clock();
    const available=fresh&&typeof c.version==='string'&&stable.test(c.version)&&validId(c.id)?c.version:null;
    return {installed,supported:true,edition:type,mode:prefs.mode,intervalDays:prefs.intervalDays,revision:prefs.revision||'initial',
      status:fresh?c.status:'unknown',checkedAt:fresh?new Date(c.time).toISOString():null,
      available,...(available?{updateId:c.id,bytes:c.bytes}:{})};
  }
  async function save(file,value){
    const temp=join(base,randomUUID()+'.tmp');
    await writeFile(temp,JSON.stringify(value)+'\n',{flag:'wx',mode:0o600,flush:true});
    try{await rename(temp,file);}
    catch(e){await unlink(temp).catch(()=>{});throw e;}
  }
  // Serialize clicks from multiple windows/agents. Never remove the separate
  // transaction journal: that one can only be cleared by a verified restore.
  async function exclusive(fn){
    if(!await edition())return load();
    await mkdir(base,{recursive:true});
    const record={key:randomUUID(),pid:process.pid};
    const existing=await stat(lock);
    if(existing){
      if(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1)throw Error(invalid);
      const old=await json(lock).catch(()=>null);
      // Probe liveness only. A crash before the transaction journal is not
      // an interrupted install. Never reclaim a live process's check lock.
      if(Number.isInteger(old?.pid)&&old.pid>0&&old.pid<2147483648){
        try{process.kill(old.pid,0);throw Error(busy);}
        catch(e){if(e.code!=='ESRCH')throw Error(busy);}
      }else if(Date.now()-existing.mtimeMs<30000)throw Error(busy);
      const current=await stat(lock);
      if(!current||current.ino!==existing.ino||current.mtimeMs!==existing.mtimeMs)throw Error(busy);
      await unlink(lock);
    }
    try{await writeFile(lock,JSON.stringify(record),{flag:'wx'});}
    catch(e){if(e.code==='EEXIST')throw Error(busy);throw e;}
    try{return await fn(await load());}
    finally{
      if((await json(lock).catch(()=>null))?.key===record.key)await unlink(lock).catch(()=>{});
    }
  }

  const due=s=>s.supported&&s.mode!=='off'&&(!s.checkedAt||
    clock()-Date.parse(s.checkedAt)>=(s.status==='offline'?3600000:DAY*s.intervalDays));
  const record=(s,status,release=null,version=installed)=>save(cache,{time:clock(),installed:version,edition:s.edition,
    status,...(release?{version:release.version,id:release.id,bytes:release.size}:{})});
  async function refresh(s){
    let release;
    try{release=await queryRelease(s.edition,installed,request);}
    catch(e){
      await record(s,e.code==='UNVERIFIED'?'unverified':'offline');
      return null;
    }
    await record(s,release?'available':'current',release);
    return release;
  }
  async function status(){
    const s=await load();
    return s.mode==='off'&&s.status==='unknown'?{...s,status:'off'}:s;
  }
  async function check(force=false){
    if(!force&&!due(await load()))return status();
    return exclusive(async s=>{
      if(force||due(s))await refresh(s);
      return status();
    });
  }
  async function configure({mode,intervalDays},expected){
    if(!valid({mode,intervalDays}))throw Error(invalid);
    return exclusive(async s=>{
      if(!s.supported||expected!==undefined&&s.revision!==expected)throw Error(invalid);
      await save(policy,{mode,intervalDays,revision:randomUUID()});
      return status();
    });
  }
  // Holding the check lock never stops an active server. The installer has
  // its own exclusive bind / journal and verifies every file before commit.
  async function apply(s,release){
    let temp;
    try{
      const archive=await downloadRelease(release,request);
      temp=await mkdtemp(join(tmpdir(),'Bubu-update-'));
      const source=await extractProgram(archive,temp);
      const index=await json(join(source,'program-files.json'),1024*1024);
      if(index.version!==release.version||index.edition!==s.edition)throw Error(invalid);
      const done=await upgrade(dir,{to:source,port,apply:true});
      await record(s,'updated',null,done.to).catch(()=>{});
      return {status:'updated',installed:done.to,previous:installed};
    }catch(err){
      if(await stat(marker))throw Error(incomplete,{cause:err});
      const status=err.code==='UNVERIFIED'?'unverified':!temp&&
        (err.name==='TimeoutError'||err instanceof TypeError||/^GitHub \d+$/.test(err.message))?'offline':'failed';
      await record(s,status).catch(()=>{});
      return {status,installed};
    }finally{
      // Only this newly created staging directory, never the installation.
      if(temp)await rm(temp,{force:true,recursive:true,maxRetries:2}).catch(()=>{});
    }
  }
  async function beforeStart({updateChoice,updateId}={}){
    if(updateChoice!==undefined||updateId!==undefined){
      if(!['install','later'].includes(updateChoice)||!validId(updateId))throw Error(invalid);
    }
    const current=await load();
    if(!current.supported||current.mode==='off'||!due(current)&&current.status!=='available')
      return {status:current.supported?current.mode==='off'?'off':'cached':'unsupported',installed};
    return exclusive(async s=>{
      if(s.mode==='off')return {status:'off',installed};
      let release;
      if(due(s)){
        release=await refresh(s);
        s=await load();
      }
      if(s.status!=='available'||!s.available)return {status:s.status,installed};
      const matched=updateId===s.updateId;
      if(matched&&updateChoice==='later'){
        await record(s,'deferred');
        return {status:'deferred',installed};
      }
      const offer=()=>({status:'available',installed,available:s.available,updateId:s.updateId,bytes:s.bytes});
      // Explicit manual rollback must not be undone by the next silent start.
      const held=(await json(join(base,'rollback-hold.json')))?.version===s.available;
      if((s.mode!=='auto'||held||updateChoice!==undefined)&&!(matched&&updateChoice==='install'))return offer();
      // A cached offer never authorizes a different version, digest or asset.
      if(!release){
        const id=s.updateId;
        release=await refresh(s);
        s=await load();
        if(!release)return {status:s.status,installed};
        if(release.id!==id)return offer();
      }
      return apply(s,release);
    });
  }
  function schedule(){
    // Defaults to one day. Check the clock only while this app is running;
    // no Windows background task, no UI prompt, no program replacement.
    const timer=setInterval(()=>{void check(false).catch(()=>{});},3600000);
    timer.unref();
    return ()=>clearInterval(timer);
  }
  return {status,check,configure,beforeStart,schedule};
}
export const updates=createUpdates();
export async function startupCheck(input={}){
  try{return await updates.beforeStart(input);}
  catch(error){
    if(error.message===busy||await stat(join(import.meta.dirname,'.upgrade-lock')))throw error;
    // An unreadable policy or a read-only installation must not turn into
    // consent to install or prevent the user from using the current app.
    return {status:'failed',installed:RELEASE_VERSION};
  }
}

export function updateRoute({instance,readBody,respond,updater=updates}){
  const secret=randomUUID();
  const token=s=>createHash('sha256').update(secret+':'+s.revision).digest('hex');
  return async(req,res)=>{
    const send=s=>respond(res,200,{...s,instance,token:token(s)});
    if(req.method==='GET')return send(await updater.status());
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
       !/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return respond(res,403,{issue:'forbidden'});
    const body=await readBody(req,1024);
    const s=await updater.status();
    if(!s.supported||body?.instance!==instance||body.token!==token(s))return respond(res,403,{issue:'stale'});
    if(body.action==='check')return send(await updater.check(true));
    if(body.action==='configure'&&valid(body))return send(await updater.configure(body,s.revision));
    return respond(res,400,{issue:'invalid'});
  };
}
