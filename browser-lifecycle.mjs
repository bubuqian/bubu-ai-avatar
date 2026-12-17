import {randomUUID} from 'node:crypto';
import {fork} from 'node:child_process';
import {basename} from 'node:path';

// Only child handles from our own launch are eligible for forced cleanup.
// Never look up a process by name, profile path or a previously saved PID.
const sessions=new WeakMap();
const stopped=child=>child.exitCode!=null||child.signalCode!=null;
function before(promise,ms,message){
  let timer;
  return Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(Error(message)),ms);
  })]).finally(()=>clearTimeout(timer));
}
async function waitForExit(child,ms){
  if(stopped(child))return true;
  let finish;
  const exit=new Promise(resolve=>{finish=()=>resolve(true);child.once('exit',finish);});
  try{return await before(exit,ms,'timeout');}
  catch{return stopped(child);}
  finally{child.off('exit',finish);}
}

async function launchEdge(driver,options){
  const marker='--bubu-avatar-managed='+randomUUID();
  const args=await driver.defaultArgs({...options,headless:true,args:[...(options.args||[]),marker]});
  const timeout=options.timeout||12000;
  const owner=fork(new URL('./edge-owner.mjs',import.meta.url),[],{
    // Do not let Windows terminate the supervisor together with a crashed
    // Node worker: it needs the IPC disconnect event to close relaunched Edge.
    detached:true,windowsHide:true,execArgv:[],stdio:['ignore','ignore','ignore','ipc']
  });
  const done=new Promise(resolve=>{
    owner.once('exit',code=>resolve(code===0));owner.once('error',()=>resolve(false));
  });
  let stopping;
  const stop=()=>stopping??=(async()=>{
    if(owner.connected)owner.disconnect();
    if(!await before(done,timeout+11000,'Edge 回收超时 / Edge shutdown timed out.'))
      throw Error('Edge 浏览器未正常退出 / Edge did not exit cleanly.');
  })();
  const endpoint=new Promise((resolve,reject)=>{
    owner.once('message',m=>m.error?reject(Error('Edge 启动失败 / Edge startup failed: '+m.error)):resolve(m.url));
    done.then(()=>reject(Error('Edge 未启动 / Edge did not start.')));
  });
  try{
    owner.send({executablePath:options.executablePath,marker,args,timeout});
    const url=await before(endpoint,timeout,'Edge 启动超时 / Edge startup timed out.');
    const browser=await before(driver.connect({browserWSEndpoint:url,protocolTimeout:options.protocolTimeout||12000}),
      timeout,'连接 Edge 超时 / Edge connection timed out.');
    sessions.set(browser,{stop});
    return browser;
  }catch(e){
    await stop().catch(()=>{});
    throw e;
  }
}

export async function launchManaged(driver,options={}){
  const args=options.args||[];
  if(options.userDataDir||options.debuggingPort!=null||args.some(a=>/^--(?:user-data-dir|remote-debugging-(?:port|pipe)|bubu-avatar-managed)(?:=|$)/.test(a)))
    throw Error('需要独立的临时浏览器 / A private temporary browser is required.');
  if(process.platform==='win32'&&basename(options.executablePath||'').toLowerCase()==='msedge.exe'&&
     driver.defaultArgs&&driver.connect)return launchEdge(driver,options);
  // A private pipe dies with its Node owner, even when a test worker is
  // terminated without running finally. Do not use a shared debugging port.
  const abort=new AbortController();
  const signal=options.signal?AbortSignal.any([abort.signal,options.signal]):abort.signal;
  const pending=Promise.resolve().then(()=>driver.launch({
    ...options,signal,headless:true,pipe:true,args:[...args,'--bubu-avatar-managed='+randomUUID()]
  })).then(browser=>{
    sessions.set(browser,{child:browser.process?.(),abort});
    return browser;
  });
  try{
    return await before(pending,(options.timeout||30000)+1000,'启动浏览器超时 / Browser launch timed out.');
  }catch(error){
    abort.abort();
    // A slow or injected driver may still resolve after the caller timed out.
    void pending.then(browser=>closeManaged(browser)).catch(()=>{});
    throw error;
  }
}

async function dispose(browser,{child,abort,stop},timeout){
  if(stop){
    try{await before(Promise.resolve().then(()=>browser.disconnect()),timeout,'disconnect');}
    catch{/* The independent owner still closes the same Edge instance. */}
    return stop();
  }
  const error='无法确认浏览器已退出 / Browser shutdown could not be confirmed.';
  try{
    await before(Promise.resolve().then(()=>browser.close()),timeout,error);
    if(!child||await waitForExit(child,timeout))return;
  }catch(cause){
    if(!child)throw cause;
    if(stopped(child))return;
  }
  // A resolved close(), .killed, or a disconnected transport alone is not
  // proof of OS process exit. Abort the owned launch, then verify its handle.
  abort.abort();
  if(!stopped(child)){
    try{child.kill('SIGKILL');}catch{ /* exit may have raced this request */ }
  }
  if(!await waitForExit(child,timeout))throw Error(error);
}

export function closeManaged(browser,{timeout=2500}={}){
  const session=sessions.get(browser);
  if(!session)return Promise.reject(Error('浏览器不属于本次启动 / Browser not owned by this launcher.'));
  return session.closing??=dispose(browser,session,timeout);
}
