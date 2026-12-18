// Shared by the local and the Windows-native launchers. The supervisor only
// waits for its own foreground server. It neither polls nor restarts a crash.
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {client} from './agent-client.mjs';
import {RELEASE_VERSION} from './dist/guide.js';
import {createInterface} from 'node:readline/promises';

async function checkBeforeLaunch(tr){
  const {startupCheck}=await import('./updates.mjs');
  let result=await startupCheck();
  if(result.status==='available'&&process.stdin.isTTY&&process.stdout.isTTY){
    const terminal=createInterface({input:process.stdin,output:process.stdout});
    const size=(result.bytes/1048576).toFixed(1)+' MB',version=result.available;
    let answer;
    try{
      answer=await terminal.question(tr(
        'GitHub 正式版 '+version+'（'+size+'）。只更新程序，不动项目和模型。现在下载更新再启动？[y/N] ',
        'Stable '+version+' on GitHub ('+size+'). Only program files change, not projects or models. Update before launch? [y/N] '));
    }finally{terminal.close();}
    result=await startupCheck({updateChoice:/^(?:y|yes|是)$/iu.test(answer.trim())?'install':'later',updateId:result.updateId});
  }
  if(result.status==='updated'&&result.previous)
    console.log(tr('已更新至 ','Updated to ')+result.installed);
  if(['failed','unverified'].includes(result.status))
    console.warn(tr('未能验证或安装更新，继续使用当前版本。','Could not verify or install the update. Starting the current version.'));
}

export async function launchStudio({env,open,language='zh',announce}){
  const agent=client(language),tr=(zh,en)=>language==='en'?en:zh;
  function reuse(){
    console.log(tr('工作室已运行，直接打开现有实例：','Studio is already running. Reusing: ')+agent.base);
    if(agent.serverVersion()!==RELEASE_VERSION)console.warn(tr(
      '当前运行的版本不同。先保存项目，确认空闲后重启工作室。无需停止 ComfyUI。',
      'A different version is running. Save projects, wait for idle, then restart Studio only.'));
    if(open)void open();
    if(process.env.BUBU_LAUNCHER_WORKER==='1'&&process.connected)process.send('studio-listening',()=>{});
  }
  if(await agent.identity())return reuse();

  if(process.send&&process.env.BUBU_LAUNCHER_WORKER==='1'){
    announce();
    try{
      await import('./server.mjs');
    }catch(e){
      // Another double-click may have won the bind after the identity check.
      if(e.code!=='EADDRINUSE'||!await agent.identity())throw e;
    }
    if(process.connected)process.send('studio-listening',()=>{});
    return;
  }

  // Agent already made its decision before spawning us. Never prompt on
  // a hidden stdin, apply twice or update during a UI-requested restart.
  if(process.env.BUBU_AGENT_LAUNCH!=='1')await checkBeforeLaunch(tr);
  // Re-read the installer config and all modules on each approved restart.
  // Keep the same terminal for desktop users; hidden Agent launches stay hidden.
  let show=open;
  for(;;){
    const worker=fork(new URL('./setup-windows.mjs',import.meta.url),['--launch-no-browser'],{
      env:{...env,BUBU_LAUNCHER_WORKER:'1'},windowsHide:true,execArgv:[],
      stdio:['inherit','inherit','inherit','ipc']
    });
    let restart=false;
    worker.on('message',event=>{
      if(event==='studio-listening'&&show){void show();show=null;}
      if(event==='studio-restart')restart=true;
    });
    const [code,signal]=await once(worker,'close');
    if(!restart||code!==0||signal){
      process.exitCode=code??1;
      return;
    }
  }
}
