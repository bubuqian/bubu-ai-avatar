// Studio owns this HTTP server only. No process discovery, no ComfyUI
// cancellation and no system-wide commands are permitted on this route.
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {RELEASE_VERSION} from './dist/guide.js';

const pending=new Set(['waiting','held','dispatch','running','uncertain']);
const launcher=()=>process.connected&&process.env.BUBU_LAUNCHER_WORKER==='1';

export async function installedVersion(){
  // Read, don't import/execute, the current on-disk release marker.
  try{
    const src=await readFile(new URL('./dist/guide.js',import.meta.url),'utf8');
    return src.match(/^export const RELEASE_VERSION=['"]([a-zA-Z0-9.-]{1,60})['"];/mu)?.[1]||null;
  }catch{return null;}
}

export function serviceControl({instance,operations,localBusy,backendIdle,motionStatus,checkMotion,server,readBody,respond}){
  const token=randomUUID();
  let draining=false,checking=false,writes=0,transfers=0;
  function beginTransfer(){
    transfers++;
    return ()=>{transfers--;};
  }
  function beginWrite(){
    writes++;
    return ()=>{writes--;};
  }
  async function state(){
    const queue=await operations.handle({action:'list'});
    const broken=Boolean(queue.broken||!Array.isArray(queue.items));
    const pendingCount=broken?null:queue.items.filter(q=>pending.has(q.state)).length;
    const busy=Boolean(localBusy()||checking||writes||queue.busy);
    return {busy,broken,pendingCount,reason:draining?'closing':broken?'broken':transfers?'streaming':busy?'busy':pendingCount?'queued':null};
  }
  async function route(req,res){
    const send=(code,body)=>respond(res,code,body);
    if(req.method==='GET'){
      const disk=await installedVersion();
      return send(200,{...await state(),version:RELEASE_VERSION,disk,token,instance,managed:Boolean(launcher()),
        node:process.versions.node,...motionStatus()});
    }
    // Require an explicit same-origin JSON request bound to this server
    // session. A link, form post or stale request cannot trigger shutdown.
    if(req.method!=='POST'||req.headers.origin!=='http://'+req.headers.host||
      req.headers['x-bubu-service']!==token||!/^application\/json(?:;|$)/iu.test(req.headers['content-type']||''))
      return send(403,{issue:'forbidden'});
    if(!instance||req.headers['x-bubu-instance']!==instance)return send(403,{issue:'foreign'});
    const input=await readBody(req,512);
    const action=input?.action;
    if(!['motion','restart','stop'].includes(action)||input.confirm!==action)return send(400,{issue:'confirm'});
    if(action==='motion'){
      if(checking||draining)return send(409,{issue:'busy'});
      checking=true;
      try{
        const verified=Boolean(await checkMotion().catch(()=>null));
        return send(200,{verified});
      }finally{checking=false;}
    }
    if(action==='restart'&&(!launcher()||!await installedVersion()))return send(409,{issue:'manual'});
    const initial=await state();
    if(initial.reason)return send(409,{issue:initial.reason});
    try{
      if(!await backendIdle())return send(409,{issue:'comfyBusy'});
    }catch(e){
      // A stopped local backend does not prevent closing the editor.
      // An ambiguous queue response must never be mistaken for an idle one.
      if(e.cause?.code!=='ECONNREFUSED')return send(409,{issue:'queueUnknown'});
    }
    // Another client could have started work while the queue check ran.
    const current=await state();
    if(current.reason)return send(409,{issue:current.reason});
    if(transfers)return send(409,{issue:'streaming'});
    if(draining||writes||checking||localBusy())return send(409,{issue:'busy'});
    if(action==='restart'&&!launcher())return send(409,{issue:'manual'});
    draining=true;
    operations.close();
    res.setHeader('Connection','close');
    send(202,{accepted:action});
    // Let open streams finish. The launcher must see both this message and
    // the server's normal exit before it starts a new copy.
    server.close(()=>{
      if(action==='restart'&&launcher())process.send('studio-restart',()=>{});
    });
  }
  async function launcherClosed(){
    // Closing the launch window may not send Ctrl+C to a hidden Windows
    // child. Release the listener if idle. Never terminate ongoing work.
    if((await state()).reason||draining||writes||checking||transfers||localBusy())return;
    draining=true;
    operations.close();
    server.close();
  }
  return {route,beginWrite,beginTransfer,closing:()=>draining,launcherClosed};
}
