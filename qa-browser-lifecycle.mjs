import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EventEmitter,once} from 'node:events';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {basename,isAbsolute,join} from 'node:path';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {firstWorkingBrowser,inspectMotion} from './motion-check.mjs';
import {studioMotionStatus,studioRuntime,renderMotionLayer} from './studio-motion.mjs';

// No OS PID: even if disposal is broken, a mock can never target a real process.
function fixture(mode='normal'){
  const child=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null,killed:false});
  const calls={launch:0,close:0,kill:0};
  function exit(signal){
    child.exitCode=signal?null:0;
    child.signalCode=signal;
    child.emit('exit',child.exitCode,signal);
    child.emit('close',child.exitCode,signal);
  }
  child.kill=()=>{
    calls.kill++;
    child.killed=true; // kill requested does not mean exit confirmed
    if(mode!=='stuck')setTimeout(()=>exit('SIGKILL'),10);
    return true;
  };
  const browser=Object.assign(new EventEmitter(),{
    process:()=>child,
    version:async()=>{if(mode==='invalid')throw Error('version unavailable');return 'Test/1.0';},
    async close(){
      calls.close++;
      if(mode==='hang')return new Promise(()=>{});
      if(mode==='reject'||mode==='stuck')throw Error('connection lost');
      if(mode!=='silent')exit(null);
    },
  });
  const driver={async launch(){
    calls.launch++;
    if(mode==='launch-error')throw Error('synthetic launch failure');
    return browser;
  }};
  return {driver,calls,child,exit};
}
const dispose=b=>closeManaged(b,{timeout:100});

test('concurrent and repeated close requests release a managed browser only once',async()=>{
  const {driver,calls}=fixture();
  const browser=await launchManaged(driver,{headless:true});
  await Promise.all([dispose(browser),dispose(browser)]);
  await dispose(browser);
  assert.deepEqual(calls,{launch:1,close:1,kill:0});
});

for(const failure of ['reject','hang','silent']){
  test('browser close: '+failure+' must wait for actual child exit after fallback',{timeout:5000},async()=>{
    const {driver,calls,child}=fixture(failure);
    const browser=await launchManaged(driver,{headless:true});
    await dispose(browser);
    assert.equal(child.signalCode,'SIGKILL');
    assert.deepEqual(calls,{launch:1,close:1,kill:1});
  });
}

test('a kill request without a confirmed exit fails rather than claiming cleanup',{timeout:5000},async()=>{
  const {driver,child,calls,exit}=fixture('stuck');
  const browser=await launchManaged(driver,{headless:true});
  try{
    await assert.rejects(()=>dispose(browser));
    assert(calls.kill>0);
    assert.equal(child.signalCode,null);
  }finally{exit(null);}
});

test('a launch failure never closes an unrelated browser',async()=>{
  const first=fixture(),failed=fixture('launch-error');
  const browser=await launchManaged(first.driver,{headless:true});
  try{
    await assert.rejects(()=>launchManaged(failed.driver,{headless:true}));
    assert.deepEqual(failed.calls,{launch:1,close:0,kill:0});
    assert.deepEqual(first.calls,{launch:1,close:0,kill:0});
  }finally{await dispose(browser);}
});

test('browser probe releases even an invalid candidate before moving on',async()=>{
  const invalid=fixture('invalid'),good=fixture();
  const selected=await firstWorkingBrowser(['bad','ok'],{launch:async({executablePath})=>{
    if(executablePath==='bad')return invalid.driver.launch();
    assert.equal(invalid.child.exitCode,0);
    return good.driver.launch();
  }});
  assert.equal(selected,'ok');
  assert.equal(good.child.exitCode,0);
});

test('reading /api/config uses static discovery, never an asynchronous launch probe',async()=>{
  // Guard the actual route without listening on a port or running a server.
  const server=await readFile(new URL('./server.mjs',import.meta.url),'utf8');
  const route=server.match(/if\(path==='\/api\/config'\)(.*?)if\(path==='\/api\/health'\)/su)?.[1];
  assert.match(route,/studioMotionStatus\(\)/u);
  for(const code of [route,studioMotionStatus.toString(),inspectMotion.toString()])
    assert.doesNotMatch(code,/\b(?:await|detectMotion|studioRuntime|launchManaged|firstWorkingBrowser|launch)\b/u);
  assert.match(studioMotionStatus.toString(),/\binspectMotion\(/u);
  // No previous real probes in this worker: a path is not a verified browser.
  for(let i=0;i<3;i++)assert.equal(studioMotionStatus().studioMotionVerified,false);
});

// Optional real integration tests. AVATAR_QA_EDGE must name the actual executable.
// Never target an existing user profile or infer ownership from a browser's name.
const edge=process.env.AVATAR_QA_EDGE;
function edgeDriverPath(){
  assert.equal(process.platform,'win32');
  assert(isAbsolute(edge)&&basename(edge).toLowerCase()==='msedge.exe');
  return process.env.AVATAR_QA_PUPPETEER||process.env.AVATAR_HTML_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core');
}
// msedge.exe can hand off to a new PID and exit before DevTools connects.
// Verify the actual browser process, not a launcher's ChildProcess handle.
async function edgeProcess(browser){
  const session=await browser.target().createCDPSession();
  try{
    const {arguments:spawnargs}=await session.send('Browser.getBrowserCommandLine');
    const {processInfo}=await session.send('SystemInfo.getProcessInfo');
    return {pid:processInfo.find(p=>p.type==='browser')?.id,spawnargs};
  }finally{await session.detach();}
}
function identity({pid,spawnargs}){
  const flag=spawnargs.find(a=>a.startsWith('--bubu-avatar-managed='));
  const profile=spawnargs.find(a=>a.startsWith('--user-data-dir='));
  assert(Number.isInteger(pid)&&pid>0);
  assert.match(flag,/^--bubu-avatar-managed=[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/iu);
  assert(spawnargs.includes('--remote-debugging-port=0'));
  assert(profile,'expected an isolated user data directory');
  const key=basename(profile.slice('--user-data-dir='.length).replaceAll('"',''));
  assert.match(key,/^bubu-avatar-edge-[a-z0-9]{6}$/iu);
  return {pid,flag,key};
}
function observeEdge(owned,{failConnect=false}={}){
  const driver=createRequire(import.meta.url)(edgeDriverPath());
  return {
    defaultArgs:driver.defaultArgs.bind(driver),
    // No implicit fallback that might start an unmanaged browser.
    launch:async()=>{throw Error('Edge must be supervised');},
    async connect(options){
      const browser=await driver.connect(options);
      try{
        owned.push(identity(await edgeProcess(browser)));
        if(failConnect)throw Error('injected driver.connect failure');
        return browser;
      }catch(error){
        // Simulate loss of the transport. Do not close the browser here:
        // it is the supervisor's responsibility to reap an incomplete launch.
        await browser.disconnect();
        throw error;
      }
    },
  };
}
async function ownedPids(owned){
  // A crash handler or renderer may outlive the root PID for a moment. Match
  // these exact disposable profiles as well. The query returns PIDs only.
  const query=[
    "$ErrorActionPreference='Stop'",
    '$keys=$env:BUBU_EDGE_QA_KEYS -split ","',
    "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe'\" -Property ProcessId,CommandLine | ForEach-Object {",
    '  foreach($key in $keys){if($_.CommandLine -and $_.CommandLine.Contains($key)){$_.ProcessId;break}}',
    '}',
  ].join('\n');
  const options={windowsHide:true,timeout:15000,env:{...process.env,
    BUBU_EDGE_QA_KEYS:owned.flatMap(o=>[o.flag,o.key]).join(',')}};
  const {stdout}=await promisify(execFile)('powershell.exe',['-NoProfile','-NonInteractive','-Command',query],options);
  return stdout.trim().split(/\s+/).filter(Boolean).map(Number);
}
async function assertReleased(owned){
  const deadline=Date.now()+25000;
  for(;;){
    const pids=await ownedPids(owned);
    if(!pids.length)return;
    if(Date.now()>=deadline)assert.fail('Test Edge processes survived: '+pids+'; roots: '+owned.map(o=>o.pid));
    await delay(400);
  }
}
if(edge){
  test('Edge renders a real two-second transparent GSAP chart, revealing both bars',{timeout:95000},async t=>{
    const old=process.env.AVATAR_HYPERFRAMES_BROWSER;
    edgeDriverPath();
    process.env.AVATAR_HYPERFRAMES_BROWSER=edge;
    t.after(()=>{if(old===undefined)delete process.env.AVATAR_HYPERFRAMES_BROWSER;else process.env.AVATAR_HYPERFRAMES_BROWSER=old;});
    assert.equal((await studioRuntime())?.browser,edge);
    const work=await mkdtemp(join(tmpdir(),'bubu-chart-qa-'));
    const layer=await renderMotionLayer(work,{
      graphic:{kind:'bars',title:'演示',items:[{label:'起点',value:'3'},{label:'终点',value:'5'}]},
      layout:{left:{safe:true,x:32,y:48,w:320,h:176}},seconds:2,design:{},spoken:'先看起点，再看终点。',stem:'01'
    });
    t.after(()=>layer.close());
    const {stdout}=await promisify(execFile)(process.env.AVATAR_FFMPEG||'ffmpeg',
      ['-v','error','-i',layer.path,'-vf','alphaextract','-pix_fmt','gray','-f','rawvideo','-'],
      {windowsHide:true,encoding:'buffer',maxBuffer:5000000});
    const size=320*176;
    assert.equal(stdout.length,size*48);
    const amounts=[0,20,47].map(i=>stdout.subarray(size*i,size*(i+1)).reduce((a,b)=>a+b,0));
    assert(amounts[0]<amounts[1]&&amounts[1]<amounts[2],amounts.join(','));
  });

  test('Windows: three real Edge probes close the browser and its profile workers',{timeout:85000},async()=>{
    const owned=[],observer=observeEdge(owned);
    for(let i=0;i<3;i++){
      assert.equal(await firstWorkingBrowser([edge],observer),edge);
      assert.equal(owned.length,i+1);
    }
    assert.equal(new Set(owned.map(o=>o.key)).size,3);
    assert.equal(new Set(owned.map(o=>o.flag)).size,3);
    await assertReleased(owned);
  });

  test('Windows: a failed driver.connect releases Edge even without a returned browser',{timeout:70000},async()=>{
    const owned=[],driver=observeEdge(owned,{failConnect:true});
    await assert.rejects(()=>launchManaged(driver,{executablePath:edge,headless:true,timeout:12000,
      args:['--disable-gpu','--disable-background-networking','--no-first-run']}));
    assert.equal(owned.length,1,'the test must reach a real browser before injecting failure');
    await assertReleased(owned);
  });

  test('Windows: abrupt loss of the owning Node worker leaves no Edge behind',{timeout:85000},async()=>{
    const driver=edgeDriverPath();
    const code=[
      "import {launchManaged} from './browser-lifecycle.mjs';",
      "import {createRequire} from 'node:module';",
      "const driver=createRequire(import.meta.url)(process.env.BUBU_EDGE_QA_DRIVER);",
      "const browser=await launchManaged(driver,{executablePath:process.env.AVATAR_QA_EDGE,headless:true,",
      "  timeout:12000,args:['--disable-gpu','--disable-background-networking','--no-first-run']});",
      "await browser.version();",
      'const inspect=('+edgeProcess.toString()+');',
      'process.send(await inspect(browser));',
    ].join('\n');
    const worker=spawn(process.execPath,['--input-type=module','-e',code],{
      cwd:import.meta.dirname,windowsHide:true,stdio:['ignore','ignore','inherit','ipc'],
      env:{...process.env,BUBU_EDGE_QA_DRIVER:driver},
    });
    const done=once(worker,'close');
    let owned;
    try{
      const [message]=await Promise.race([
        once(worker,'message',{signal:AbortSignal.timeout(20000)}),
        done.then(()=>{throw Error('test worker exited before launching Edge');}),
      ]);
      owned=identity(message);
      // A query lacking access to the command line must not produce a false pass.
      assert((await ownedPids([owned])).includes(owned.pid),'could not observe the owned browser');
      assert.equal(worker.exitCode,null);
      assert.notEqual(owned.pid,worker.pid);
    }finally{
      // Only this newly spawned Node fixture, by its own child handle. It
      // deliberately cannot run normal cleanup hooks on abrupt termination.
      if(worker.exitCode===null&&worker.signalCode===null)worker.kill('SIGKILL');
      await done;
    }
    await assertReleased([owned]);
  });
}
