// This short-lived Windows helper owns one isolated headless Edge. Its IPC
// channel also closes when a test or server is terminated without JS cleanup.
// The launcher may exit with code 0 and hand off to a DIFFERENT browser PID.
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

async function endpoint(dir,until){
  while(Date.now()<until){
    const value=await readFile(join(dir,'DevToolsActivePort'),'utf8').catch(()=>'');
    const [port,path]=value.trim().split(/\r?\n/);
    if(/^\d{1,5}$/.test(port)&&Number(port)>0&&Number(port)<65536&&
      /^\/devtools\/browser\/[\da-f-]{36}$/i.test(path))return 'ws://127.0.0.1:'+port+path;
    await delay(80);
  }
  throw Error('Edge did not start');
}

// Only browser metadata and shutdown; no page access. Confirm our unique
// marker, as well as the one-off profile, before asking the browser to close.
function request(ws,id,method){
  return new Promise((res,rej)=>{
    const finish=(value)=>{
      clearTimeout(timer);ws.removeEventListener('message',message);ws.removeEventListener('close',closed);
      if(value)res(value);else rej(Error('Edge did not respond'));
    };
    const closed=()=>finish(null);
    const message=e=>{
      const reply=JSON.parse(e.data);
      if(reply.id===id)finish(reply.result);
    };
    const timer=setTimeout(closed,2500);
    ws.addEventListener('message',message);ws.addEventListener('close',closed);
    if(ws.readyState===1)ws.send(JSON.stringify({id,method}));else closed();
  });
}
function alive(pid){
  try{process.kill(pid,0);return true;}catch(e){return e.code!=='ESRCH';}
}

async function supervise({executablePath,args,marker,timeout}){
  if(process.platform!=='win32'||basename(executablePath).toLowerCase()!=='msedge.exe'||
     !/^--bubu-avatar-managed=[0-9a-f-]{36}$/.test(marker)||!args.includes(marker)||
     args.some(a=>/^--(?:user-data-dir|remote-debugging-)/.test(a)))throw Error('Invalid launch');
  const root=resolve(tmpdir()),dir=await mkdtemp(join(root,'bubu-avatar-edge-'));
  let finish,ws,pid,verified=false;
  const stop=new Promise(done=>{finish=done;});
  const stopNow=()=>finish();
  process.on('message',stopNow);process.once('disconnect',stopNow);
  if(!process.connected){
    if(dirname(dir)===root&&/^bubu-avatar-edge-[a-z0-9]{6}$/i.test(basename(dir)))
      await rm(dir,{recursive:true,force:true});
    return;
  }
  const launched=spawn(executablePath,[...args,'--user-data-dir='+dir,'--remote-debugging-port=0'],{
    windowsHide:true,stdio:'ignore'
  });
  let failed=false;
  launched.on('error',()=>{failed=true;finish();});
  launched.unref();
  try{
    // Keep waiting even on an early disconnect: the relaunch may still be in flight.
    const url=await endpoint(dir,Date.now()+timeout+2500);
    ws=new WebSocket(url);
    ws.addEventListener('error',stopNow);ws.addEventListener('close',stopNow);
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Edge connection timeout')),2500);
      ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});
      ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('Edge connection error'));},{once:true});
    });
    const command=await request(ws,1,'Browser.getBrowserCommandLine');
    const prefix='--user-data-dir=';
    if(!command.arguments.includes(marker)||!command.arguments.some(arg=>
       arg.startsWith(prefix)&&resolve(arg.slice(prefix.length).replaceAll('"','')).toLowerCase()===dir.toLowerCase()))
      throw Error('Edge instance mismatch');
    verified=true;
    const info=await request(ws,2,'SystemInfo.getProcessInfo');
    pid=info.processInfo.find(p=>p.type==='browser')?.id;
    if(!Number.isSafeInteger(pid)||pid<=0)throw Error('Missing browser PID');
    if(process.connected&&!failed){
      process.send({url},err=>{if(err)finish();});
      await stop;
    }
  }finally{
    if(verified&&ws?.readyState===1)await request(ws,3,'Browser.close').catch(()=>{});
    ws?.close();
    if(pid){
      const until=Date.now()+4500;
      while(alive(pid)&&Date.now()<until)await delay(80);
      if(alive(pid))throw Error('Edge did not exit');
    }
    if((pid||failed)&&dirname(dir)===root&&/^bubu-avatar-edge-[a-z0-9]{6}$/i.test(basename(dir)))
      await rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});
  }
}

if(process.send)process.once('message',async options=>{
  try{await supervise(options);}
  catch(error){if(process.connected)process.send({error:error.message});process.exitCode=1;}
  finally{if(process.connected)process.disconnect();}
});
