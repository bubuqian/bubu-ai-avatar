import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,mkdir,mkdtemp,readFile,readdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localComfyOrigin} from './comfy.mjs';
import {isNativePath,nativeSetting,pythonFor} from './runtime-paths.mjs';
import {validMotionLock} from './motion-runtime-paths.mjs';
import {eligibleNvidia,installModelFile,modelURL,nativeRuntimeStatus,winsupport} from './setup-native.mjs';

test('the shared Windows build uses native Python for all three helper modules',()=>{
  for(const kind of ['vox','matte','qc']){
    assert.equal(pythonFor(kind,{platform:'win32',env:{AVATAR_WSL_DISTRO:'Example'}}),'python.exe');
  }
  const exe='D:/Speech Env/Scripts/python.exe';
  assert.equal(pythonFor('vox',{platform:'win32',env:{AVATAR_VOX_PYTHON:exe}}),exe);
});
test('Windows requires native executable and model paths, not shell scripts or Unix paths',()=>{
  for(const value of ['/opt/python/bin/python','relative/python.exe','D:/runtime/python.cmd']){
    assert.throws(()=>pythonFor('matte',{platform:'win32',env:{AVATAR_MATTE_PYTHON:value}}),/Windows/u);
  }
  assert(isNativePath('D:\\Models\\VoxCPM2','win32'));
  assert.throws(()=>nativeSetting('AVATAR_VOX_MODEL',{AVATAR_VOX_MODEL:'/mnt/models/voice'},'win32'),/绝对路径/u);
});
test('the ComfyUI endpoint accepts only a bare local HTTP origin',()=>{
  assert.equal(localComfyOrigin('http://127.0.0.1:8000/'),'http://127.0.0.1:8000');
  for(const bad of ['https://127.0.0.1:8188','http://example.invalid','http://user@localhost:8188','http://localhost/path','http://localhost/?q=x'])
    assert.throws(()=>localComfyOrigin(bad),/本机 ComfyUI/u);
});
test('motion packages use trusted registry pins, not packaged archives or unchecked dependencies',async()=>{
  const vendor=new URL('./vendor/motion/',import.meta.url);
  const manifest=JSON.parse(await readFile(new URL('package.json',vendor),'utf8'));
  const lock=JSON.parse(await readFile(new URL('package-lock.json',vendor),'utf8'));
  assert(validMotionLock(manifest,lock));
  assert(!(await readdir(vendor)).some(name=>/\.(?:tgz|mp3)$/iu.test(name)));
  for(const [name,change] of [
    ['hyperframes',{resolved:'file:hyperframes-0.10.4.tgz'}],
    ['gsap',{integrity:'sha512-'+Buffer.alloc(64).toString('base64')}],
    ['acorn',{resolved:'https://example.invalid/acorn.tgz'}],
  ]){
    const mutated=structuredClone(lock);
    Object.assign(mutated.packages['node_modules/'+name],change);
    assert(!validMotionLock(manifest,mutated));
  }
});
test('managed GPU install rejects unsupported architectures or host drivers without selecting a second ComfyUI',()=>{
  assert(winsupport({PROCESSOR_ARCHITECTURE:'AMD64'}));
  assert(!winsupport({PROCESSOR_ARCHITECTURE:'AMD64',PROCESSOR_ARCHITEW6432:'ARM64'}));
  assert(eligibleNvidia('610.88, 12.0'));
  for(const value of ['','535.00, 12.0','610.88, 7.5','999.10, 13.0'])assert(!eligibleNvidia(value));
});
test('Python discovery does not certify a broken native runtime or a CPU-only voice installation',()=>{
  for(const feature of ['vox','matte','qc','alpha','comfyMatte']){
    const info=(_exe,args)=>args[3].includes('find_spec')?'[]':'';
    assert.equal(nativeRuntimeStatus(feature,'python.exe',info).status,'python-runtime-failed');
    const ready=(_exe,args)=>{
      if(args[3].includes('find_spec'))return '[]';
      if(feature==='vox')assert.match(args[3],/device="cuda"/u);
      if(feature==='qc')assert.match(args[3],/CascadeClassifier/u);
      return 'AVATAR_NATIVE_OK';
    };
    assert.equal(nativeRuntimeStatus(feature,'python.exe',ready).status,'python-runtime-verified');
    assert.equal(nativeRuntimeStatus(feature,'python.exe',()=>'["numpy"]').status,'python-dependencies-missing');
  }
});
test('managed model discovery and reinstall both reject a same-length corrupted cache without overwriting it',async()=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-managed-integrity-'));
  for(const name of ['setup-native.mjs','setup-language.mjs'])await cp(join(import.meta.dirname,name),join(root,name));
  const file='birefnet.py',content=Buffer.from('# fixture\n');
  const digest='blob:'+createHash('sha1').update('blob '+content.length+'\0').update(content).digest('hex');
  const source={repository:'qa/fixture',revision:'c'.repeat(40),files:[[file,content.length,digest]]};
  await writeFile(join(root,'native-model-sources.json'),JSON.stringify({matte:source}));
  const runtime=await import(pathToFileURL(join(root,'setup-native.mjs')));
  await writeFile(join(root,file),content);
  assert.equal((await runtime.modelStatus('matte',root,root)).integrity,'verified');
  const replaced=Buffer.alloc(content.length,32);
  await writeFile(join(root,file),replaced);
  assert.equal(runtime.modelFilesPresent('matte',root),true);
  assert.deepEqual(await runtime.modelStatus('matte',root,root),{filesFound:false,integrity:'mismatch',failedFile:file});
  assert.equal((await runtime.modelStatus('matte',root,join(root,'another'))).integrity,'external');
  assert.deepEqual(await readFile(join(root,file)),replaced);
  if(runtime.winsupport()){
    const paths={root,cpuEnv:root,cpu:process.execPath,matte:root};
    const fail=()=>assert.fail('no installation or download permitted');
    const info=(_exe,args)=>args.at(-1).includes('AVATAR_TORCH_OK')?'AVATAR_TORCH_OK':'AVATAR_NATIVE_OK';
    await assert.rejects(runtime.installNative('matte',{paths,py:'fixture',info,run:fail,notify:()=>{}}),/不会覆盖/u);
    assert.deepEqual(await readFile(join(root,file)),replaced);
  }
});
test('native model fetch verifies size and checksum and never overwrites existing files',async()=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-model-test-'));
  const source={repository:'publisher/model',revision:'a'.repeat(40)};
  const blob=Buffer.from('verified mock contents');
  const sha='sha256:'+createHash('sha256').update(blob).digest('hex');
  const item=['model.safetensors',blob.length,sha];
  await assert.rejects(installModelFile(source,item,root,{fetcher:()=>new Response(Buffer.alloc(blob.length))}),/校验值/u);
  assert.deepEqual(await readdir(root),[]);
  let fetched=0;
  const fetcher=url=>{assert.equal(url,modelURL(source,item[0]));fetched++;return new Response(blob);};
  assert.equal(await installModelFile(source,item,root,{fetcher}),'installed');
  assert.equal(await installModelFile(source,item,root,{fetcher}),'reused');
  assert.equal(fetched,1);
  const replacement=Buffer.alloc(blob.length,5);
  await writeFile(join(root,item[0]),replacement);
  await assert.rejects(installModelFile(source,item,root,{fetcher}),/不会覆盖/u);
  assert.deepEqual(await readFile(join(root,item[0])),replacement);
  assert.throws(()=>modelURL(source,'../some.json'),/格式/u);
});
test('model loaders recheck managed scripts before evaluating them',{skip:!process.env.AVATAR_QA_PYTHON},async()=>{
  const root=await mkdtemp(join(tmpdir(),'avatar-cache-loader-'));
  const folder=join(root,'AvatarStudio','Models','BiRefNet-HR-5d6b6f8');
  await mkdir(folder,{recursive:true});
  await cp(join(import.meta.dirname,'native_integrity.py'),join(root,'native_integrity.py'));
  const content=Buffer.from('# inert fixture\n'),name='birefnet.py';
  const digest='blob:'+createHash('sha1').update('blob '+content.length+'\0').update(content).digest('hex');
  await writeFile(join(root,'native-model-sources.json'),JSON.stringify({matte:{files:[[name,content.length,digest]]}}));
  const run=()=>spawnSync(process.env.AVATAR_QA_PYTHON,['-I','-B','-c',
    'import sys; from pathlib import Path; sys.path.insert(0,sys.argv[1]); from native_integrity import check_managed_model; check_managed_model("matte",Path(sys.argv[2]))',root,folder],
    {timeout:5000,windowsHide:true,encoding:'utf8',env:{...process.env,LOCALAPPDATA:root,PYTHONIOENCODING:'utf-8'}});
  await writeFile(join(folder,name),content);
  const good=run();
  assert.equal(good.status,0,good.stderr);
  await writeFile(join(folder,name),Buffer.alloc(content.length,32));
  const bad=run();
  assert.notEqual(bad.status,0);
  assert.match(bad.stderr,/Managed model verification failed/u);
});
