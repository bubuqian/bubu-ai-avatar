// Shared by the local and the Windows-native launchers. The supervisor only
// waits for its own foreground server. It neither polls nor restarts a crash.
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {client} from './agent-client.mjs';
import {RELEASE_VERSION} from './dist/guide.js';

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
