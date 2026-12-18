import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {win32} from 'node:path';
import {test} from 'node:test';
import {Script} from 'node:vm';
import * as language from './setup-language.mjs';

// Exercise the actual CLI, setup() and nativeOptions() entirely in memory.
// Strip imports before evaluation: the fixture has no real process, installer,
// filesystem or network access, and the VM has no dynamic import loader.
const source=await readFile(new URL('./setup-windows.mjs',import.meta.url),'utf8');
const entry=new Script(`(async()=>{
  'use strict';
  ({mediaStatus,pdfStatus,motionStatus,nativeHints,basePython311,nativeGpuLooksSuitable,
    winget,installMotion,launch}=fixture);
  ${source.replace(/^import .*$/gmu,'').replaceAll('import.meta.url',"'file:///C:/fixture/setup-windows.mjs'")}
})()`,{filename:'setup-windows.mjs'});

async function run(locale,args,{python=true,ready=false,brokenPdf=false,upgrading=false}={}){
  const calls=[],forbidden=[],out=[],err=[];
  const process={argv:['node','setup-windows.mjs','-Language',locale,...args],platform:'win32',env:{},exitCode:0};
  const block=name=>()=>{forbidden.push(name);throw Error('Unexpected '+name);};
  const status={status:ready?'python-runtime-verified':'python-not-found',filesFound:ready,alphaReady:ready};
  const fixture={
    mediaStatus:()=>({ready}),pdfStatus:()=>({ready:ready||!brokenPdf&&calls.includes('oschwartz10612.Poppler'),missing:['pdftotext']}),motionStatus:()=>({browser:ready}),
    nativeHints:()=>({voice:status,matte:status,qc:status}),
    nativeGpuLooksSuitable:()=>true,basePython311:()=>python?'fixture-python.exe':'',
    winget:id=>{calls.push(id);if(id==='Python.Python.3.11')python=true;},
    installMotion:()=>calls.push('motion'),launch:block('launch'),
  };
  await entry.runInNewContext({
    ...language,fixture,process,URL,fileURLToPath:()=>'C:/fixture',join:win32.join,resolve:win32.resolve,
    HYPERFRAMES_VERSION:'fixture',GSAP_VERSION:'fixture',
    console:{log:line=>out.push(line),error:line=>err.push(line)},
    existsSync:path=>{
      assert.equal(path,win32.join('C:/fixture','.upgrade-lock'));
      if(upgrading)assert.deepEqual(calls,[]);
      return upgrading;
    },
    statSync:()=>({isFile:()=>false,isDirectory:()=>false}),winsupport:()=>true,managedPaths:()=>({}),
    installNative:kind=>{calls.push(kind);return {};},
    AbortSignal:{timeout:()=>null},fetch:block('fetch'),spawn:block('spawn'),spawnSync:block('spawnSync'),createInterface:block('prompt'),
    readFileSync:block('read'),writeFile:block('write'),mkdir:block('mkdir'),mkdtemp:block('mkdtemp'),
    copyFile:block('copy'),rename:block('rename'),
  });
  assert.deepEqual(forbidden,[],args.join(' '));
  return {code:process.exitCode,calls,out:out.join('\n'),err:err.join('\n')};
}

const confirmed=ids=>['-InstallComponents',ids,'-ConfirmInstall'];
for(const locale of ['en','zh']){
  test(`${locale}: an unfinished upgrade prevents even confirmed component installs`,async()=>{
    await assert.rejects(run(locale,confirmed('ffmpeg'),{upgrading:true}),/升级未完成.*Upgrade unfinished/u);
  });
  test(`${locale}: reject unconfirmed, malformed or mixed component requests before installation`,async()=>{
    const valid=confirmed('ffmpeg');
    for(const args of [
      ['-InstallComponents','ffmpeg'],['-ConfirmInstall'],['-InstallComponents','-ConfirmInstall'],
      ['InstallComponents','ffmpeg','-ConfirmInstall'],['-InstallComponents','ffmpeg','ConfirmInstall'],
      confirmed(''),confirmed('ffmpeg,unknown'),confirmed('ffmpeg,,pdf'),confirmed('python,ffmpeg'),
      confirmed('h3-image'),[...valid,'-IncludeH3Image'],
      [...valid,'-UnknownOption'],
      [...valid,'-InstallComponents','pdf'],[...valid,'-ComfyUrl','http://127.0.0.1:8188'],
      ...['-CheckOnly','-SaveDetected','-InstallMotion','--launch','--launch-no-browser'].map(flag=>[flag,...valid]),
    ]){
      const r=await run(locale,args);
      assert.equal(r.code,1,args.join(' '));
      assert.deepEqual(r.calls,[],args.join(' '));
      assert.equal(r.out,'',args.join(' '));
      assert.match(r.err,locale==='en'?/Use -InstallComponents|Unknown argument/u:/单独使用|无法理解参数/u);
    }
  });
  test(`${locale}: only explicitly selected installers run; completion requests another check`,async()=>{
    for(const [ids,expected] of [
      ['ffmpeg',['Gyan.FFmpeg']],['pdf',['oschwartz10612.Poppler']],
      ['browser',['Google.Chrome']],['motion',['motion']],
      ['vox',['vox']],['matte',['matte']],['alpha',['alpha']],['qc',['qc']],
      ['pdf,alpha',['oschwartz10612.Poppler','alpha']],
    ]){
      const r=await run(locale,confirmed(ids));
      assert.equal(r.code,0,r.err);
      assert.deepEqual(r.calls,expected,ids);
      assert.match(r.out,locale==='en'?/Run --check again/u:/重新执行 --check/u);
    }
  });
  test(`${locale}: missing Python requires its own explicit selection`,async()=>{
    const missing=await run(locale,confirmed('qc'),{python:false});
    assert.equal(missing.code,1);
    assert.deepEqual(missing.calls,[]);
    assert.match(missing.err,locale==='en'?/Python 3\.11 was not found/u:/未找到原生 Python 3\.11/u);
    const allowed=await run(locale,confirmed('python,qc'),{python:false});
    assert.equal(allowed.code,0,allowed.err);
    assert.deepEqual(allowed.calls,['Python.Python.3.11','qc']);
    const ready=await run(locale,confirmed('ffmpeg,pdf,browser,python,vox,matte,alpha,qc'),{ready:true});
    assert.equal(ready.code,0,ready.err);
    assert.deepEqual(ready.calls,[]);
  });
  test(`${locale}: incomplete PDF installs stop instead of reporting success`,async()=>{
    const failed=await run(locale,confirmed('pdf'),{brokenPdf:true});
    assert.deepEqual(failed.calls,['oschwartz10612.Poppler']);
    assert.equal(failed.code,1);
    assert.match(failed.err,/pdftotext/u);
    assert.match(failed.err,locale==='zh'?/未验证/u:/not verified/u);
  });
}
