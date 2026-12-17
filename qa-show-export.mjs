import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn,spawnSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import {showExporter,mediaSettings} from './show-export.mjs';
import {PROFILE} from './profile.mjs';
import {requestKind} from './dist/request-kinds.js';

const jobId='j-'+'a'.repeat(16),filename='final.mp4';
const media={intro:'a-0000000000000001.mp4',outro:'a-0000000000000002.webm',logo:'a-0000000000000003.png',corner:'top-right'};
test('series branding: only allow registered asset IDs, recognized extensions and explicit rights',async()=>{
  assert.equal(mediaSettings({}),undefined);
  assert.deepEqual(mediaSettings(media),media);
  for(const item of [{intro:'file.mp4'},{logo:media.intro},{logo:media.logo,corner:'elsewhere'},{outro:'https://example.invalid/'},{intro:'../'+media.intro}])
    assert.throws(()=>mediaSettings(item),{uiId:'shows.media'});
  await assert.rejects(showExporter({})({approved:false}),{uiId:'shows.rights'});
  assert.equal(requestKind('/api/shows/export'),'seriesExport');
});

test('series edition: CLI/API isolated export, 24fps, silent intro, voiced outro, body-only logo, original stays identical',{timeout:45000},async t=>{
  const root=await mkdtemp(join(tmpdir(),'series export '));
  const env={...process.env,AVATAR_STUDIO_DATA:root,AVATAR_STUDIO_PORT:'0',AVATAR_COMFY_URL:'http://127.0.0.1:1'};
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,windowsHide:true,env});
  const done=once(child,'exit');
  t.after(async()=>{if(child.exitCode===null&&child.signalCode===null)child.kill();await done;});
  const base=await new Promise((resolve,reject)=>{
    let out='',err='';
    child.once('error',reject);child.once('exit',()=>reject(Error(err)));
    child.stderr.on('data',s=>err+=s);child.stdout.on('data',s=>{
      out+=s;const m=out.match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)resolve(m[0]);
    });
  });
  env.AVATAR_STUDIO_PORT=new URL(base).port;
  async function api(route,body,ok=true){
    const res=await fetch(base+'/api/'+route,{method:'POST',body:JSON.stringify(body)});
    const data=await res.json();assert.equal(res.ok,ok,JSON.stringify(data));return data;
  }
  const {id:projectId}=await api('projects',{type:'free',draft:{profile:PROFILE.id,title:'Example',mode:'talk',scenes:[{text:'test'}]}});
  const dir=join(root,'jobs',jobId),assets=join(root,'assets'),source=join(dir,filename);
  await mkdir(dir,{recursive:true});
  const cli=(input,code=0)=>{
    const result=spawnSync(process.execPath,['agent.mjs','show_export','-'],{cwd:import.meta.dirname,env,encoding:'utf8',
      input:JSON.stringify(input),windowsHide:true,timeout:15000});
    assert.equal(result.status,code,result.stdout+result.stderr);return JSON.parse(result.stdout);
  };
  const ff=(...args)=>execFileSync(process.env.AVATAR_FFMPEG||'ffmpeg',['-v','error','-nostdin','-n',...args],
    {cwd:root,windowsHide:true,maxBuffer:5000000});
  const fixture=(file,color,size,rate,len,pitch,codec='libx264')=>{
    const args=['-f','lavfi','-i','color=c='+color+':s='+size+':r='+rate+':d='+len];
    if(pitch)args.push('-f','lavfi','-i','sine=f='+pitch+':r=44100:d='+len);
    ff(...args,'-c:v',codec,file);
  };
  fixture(source,'black','320x180',24,1,440);
  fixture(join(assets,media.intro),'red','144x144',30,.5);
  fixture(join(assets,media.outro),'blue','320x180',24,.5,880,'libvpx-vp9');
  ff('-f','lavfi','-i','color=c=white:s=80x40','-frames:v','1',join(assets,media.logo));
  const original=await readFile(source),status={projectId,id:jobId,created:new Date().toISOString(),title:'Example',kind:'full',status:'done',output:'/media/'+jobId+'/'+filename};
  const write=async data=>writeFile(join(dir,'status.json'),JSON.stringify(data));
  await write(status);
  const show=await api('shows',{action:'add',settings:{name:'Show',type:'free',media}});
  const args={showId:show.id,showRev:show.rev,approved:true,projectId,jobId,source:status.output};
  assert.equal((await api('shows/export',{...args,source:'old'},false)).errorId,'shows.source');
  await write({...status,partial:true});assert.equal((await api('shows/export',args,false)).errorId,'shows.source');
  await write(status);
  const result=cli(args);
  assert.equal(result.frames,48);assert.equal(result.offsetSeconds,.5);
  assert.deepEqual(await readFile(result.file),Buffer.from(await (await fetch(base+result.output)).arrayBuffer()));
  const raw=ff('-i',result.file,'-vf','format=gray','-pix_fmt','gray','-f','rawvideo','-');
  assert.equal(raw.length,320*180*48);
  const px=(frame,x,y)=>raw[320*180*frame+320*y+x];
  assert(px(11,160,90)>45&&px(11,20,90)<8,'intro fit with side bars');
  assert(px(12,160,90)<8&&px(35,160,90)<8&&px(36,160,90)>12);
  assert(px(11,300,15)<20&&px(12,300,15)>240&&px(35,300,15)>240&&px(36,300,15)<100,'logo boundaries');
  assert(px(12,268,15)<10&&px(12,300,32)<10,'logo retains aspect ratio');
  const audio=ff('-i',result.file,'-ac','1','-ar','48000','-f','s16le','-');
  const samples=audio.length/2;
  assert(Math.abs(samples-96000)<1025);
  const signal=start=>{
    let positive=0;
    for(let i=start;i<start+10000;i++)if(Math.abs(audio.readInt16LE(i*2))>500)positive++;
    return positive;
  };
  assert(signal(5000)<10&&signal(30000)>6000&&signal(77000)>6000);
  const updated=await api('shows',{action:'update',id:show.id,rev:show.rev,settings:{name:'Logo',type:'free',media:{logo:media.logo}}});
  assert(cli(args,1).error);
  const second=cli({...args,showRev:updated.rev});
  assert.equal(second.frames,24);assert.equal(second.offsetSeconds,0);
  assert.notEqual(result.file,second.file);assert.deepEqual(await readFile(source),original);
  assert.deepEqual(JSON.parse(await readFile(join(dir,'status.json'),'utf8')),status);
  assert.equal((await readdir(join(root,'show-exports'))).length,2);
  const driver=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const executablePath=process.env.AVATAR_QA_BROWSER||join(process.env['ProgramFiles(x86)'],'Microsoft','Edge','Application','msedge.exe');
  const browser=await launchManaged(driver,{executablePath,headless:true,args:['--disable-gpu','--no-first-run','--disable-background-networking']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[];
  page.on('pageerror',e=>faults.push(e.message));page.setDefaultTimeout(5500);
  const click=async s=>{await page.waitForSelector(s,{visible:true});await page.click(s);};
  await page.goto(base);
  await click('#shows-open');await click('[data-show-edit]');await click('#show-branding summary');
  for(const k of ['intro','outro','logo'])await (await page.$('#show-'+k)).uploadFile(join(assets,media[k]));
  await click('#show-save');await page.waitForSelector('[data-show-use]',{visible:true});
  await page.goto(base+'/?project='+projectId);
  await page.waitForSelector('[data-series-export]');
  await page.$eval('[data-series-export]',e=>e.click());
  await click('#show-export-rights');await click('#show-export-run');
  await page.waitForSelector('#show-export video');
  assert.deepEqual(faults,[]);
  assert.equal((await readdir(join(root,'show-exports'))).length,3);
});
