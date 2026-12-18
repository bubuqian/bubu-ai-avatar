import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import fsp from 'node:fs/promises';
import {mkdir,mkdtemp,readFile,readdir,rename,rm,stat,symlink,unlink,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {upgrade} from './upgrade.mjs';

const index='program-files.json',project='local-data/projects/正在编辑.json';
const personal={
  [project]:'{"title":"第一稿"}',
  'local-data/assets/voice.wav':'personal recording',
  'avatar-studio.local.json':'{"uiLanguage":"zh"}',
  'avatar-node.path':'D:\\工具\\node.exe',
  'dist/my-notes.txt':'not in either manifest',
  'mine.mjs':'// user script\n'
};
const hash=body=>createHash('sha256').update(body).digest('hex');
async function put(dir,file,body){
  const path=join(dir,file);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,body);
}
async function release(dir,rc,edition='Share'){
  const version='1.0.0-rc.'+rc;
  const program={
    'Start-Bubu-AI-Avatar.bat':'@echo off\n',
    'agent.mjs':'export const agent=true;\n',
    'dist/guide.js':"export const RELEASE_VERSION='"+version+"';\n",
    [rc===22?'dist/obsolete.js':'dist/new.js']:'export const item=1;\n',
    'server.mjs':'export const build='+rc+';\n',
    'upgrade.mjs':'// fixture\n'
  };
  const files={};
  for(const [file,body] of Object.entries(program)){
    await put(dir,file,body);
    files[file]=hash(body);
  }
  program[index]=JSON.stringify({schema:1,edition,version,files})+'\n';
  await put(dir,index,program[index]);
  return program;
}
async function occupy(){
  const server=createServer(socket=>socket.destroy()).listen(0,'127.0.0.1');
  await once(server,'listening');
  return {port:server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}
async function fixture(t,{edition='Share',nested=false}={}){
  const root=await mkdtemp(join(tmpdir(),'Bubu 更新-'));
  t.after(()=>rm(root,{recursive:true,force:true,maxRetries:3}));
  const installed=join(root,'已安装 V1'),to=join(nested?installed:root,'New version');
  const old=await release(installed,22),fresh=await release(to,23,edition);
  for(const [file,body] of Object.entries(personal))await put(installed,file,body);
  const {port,close}=await occupy();await close();
  const run=options=>upgrade(installed,{to,port,...options});
  return {root,installed,to,old,fresh,run};
}
async function snapshot(dir,files){
  const out={};
  for(const name of Object.keys(files)){
    const path=join(dir,name);
    const info=await stat(path,{bigint:true}).catch(e=>{if(e.code!=='ENOENT')throw e;});
    out[name]=info?{ino:info.ino,mtimeNs:info.mtimeNs,hash:hash(await readFile(path))}:null;
  }
  return out;
}
async function checkProgram(dir,expected,other){
  for(const [name,body] of Object.entries(expected))assert.equal(await readFile(join(dir,name),'utf8'),body,name);
  for(const name of Object.keys(other))if(!Object.hasOwn(expected,name))
    await assert.rejects(stat(join(dir,name)),{code:'ENOENT'});
}
async function changeIndex(dir,edit){
  const m=JSON.parse(await readFile(join(dir,index),'utf8'));
  edit(m);
  await put(dir,index,JSON.stringify(m)+'\n');
}

test('preview is read-only; apply and rollback replace only program files in the original folder',async t=>{
  const {installed,to,old,fresh,run}=await fixture(t);
  const packageState=await snapshot(to,fresh),packageNames=await readdir(to,{recursive:true});
  const original=await snapshot(installed,{...old,...personal}),before=await snapshot(installed,personal);
  const names=await readdir(installed,{recursive:true});
  const plan=await run();
  assert.equal(plan.apply,false);assert.equal(plan.files,4);
  assert.deepEqual(await readdir(installed,{recursive:true}),names);
  assert.deepEqual(await snapshot(installed,{...old,...personal}),original);
  const applied=await run({apply:true});
  assert.equal(applied.verified,true);assert.equal(applied.files,4);
  await checkProgram(installed,fresh,old);
  assert.deepEqual(await snapshot(installed,personal),before);
  const after=await readdir(installed,{recursive:true});
  for(const file of Object.keys(personal))
    assert.equal(after.filter(p=>p.replaceAll('\\','/').endsWith(file)).length,1,'copied private file: '+file);

  // Rolling back software must not roll back a newly edited project.
  await put(installed,project,'{"title":"第二稿"}');
  const edited=await snapshot(installed,personal),current=await snapshot(installed,fresh);
  assert.equal((await run({rollback:true})).apply,false);
  assert.deepEqual(await snapshot(installed,fresh),current);
  assert.equal((await run({rollback:true,apply:true})).verified,true);
  await checkProgram(installed,old,fresh);
  assert.deepEqual(await snapshot(installed,personal),edited);
  assert.deepEqual(await readdir(to,{recursive:true}),packageNames);
  assert.deepEqual(await snapshot(to,fresh),packageState);
});

test('two successive upgrades roll back to the latest previous release, keeping current data',async t=>{
  const {root,installed,fresh,run}=await fixture(t);
  const next=join(root,'Next');
  const newest=await release(next,24);
  await run({apply:true});
  await put(installed,project,'{"revision":2}');
  const edits=await snapshot(installed,personal);
  assert((await run({to:next,apply:true})).verified);
  await checkProgram(installed,newest,fresh);
  await assert.rejects(run({rollback:true,apply:true}),/matching upgrade package/);
  assert((await run({to:next,rollback:true,apply:true})).verified);
  await checkProgram(installed,fresh,newest);
  assert.deepEqual(await snapshot(installed,personal),edits);
});

test('an occupied Studio port blocks both directions; concurrent applies cannot both commit',async t=>{
  const {installed,old,fresh,run}=await fixture(t);
  async function blocked(rollback){
    const {port,close}=await occupy();
    try{await assert.rejects(run({port,rollback,apply:true}));}finally{await close();}
  }
  await blocked(false);
  await checkProgram(installed,old,fresh);
  const results=await Promise.allSettled([run({apply:true}),run({apply:true})]);
  assert.equal(results.filter(r=>r.status==='fulfilled'&&r.value.verified).length,1);
  assert.equal(results.filter(r=>r.status==='rejected').length,1);
  await blocked(true);
  await checkProgram(installed,fresh,old);
  assert.equal((await run({rollback:true,apply:true})).verified,true);
  await checkProgram(installed,old,fresh);
});

test('reject same or nested paths and mismatched editions',async t=>{
  const {installed,run,old,fresh}=await fixture(t,{nested:true});
  await assert.rejects(run({to:installed,apply:true}));
  await assert.rejects(run({apply:true}));
  await checkProgram(installed,old,fresh);
  const other=await fixture(t,{edition:'Clean'});
  await assert.rejects(other.run({apply:true}));
  await checkProgram(other.installed,other.old,other.fresh);
});

test('rollback must not discard post-upgrade local edits to managed files',async t=>{
  const {installed,fresh,run}=await fixture(t);
  await run({apply:true});
  await put(installed,'server.mjs','// local fix\n');
  const before=await snapshot(installed,{...fresh,...personal});
  await assert.rejects(run({rollback:true,apply:true}));
  assert.deepEqual(await snapshot(installed,{...fresh,...personal}),before);
});

test('a failed publish halfway through a switch automatically restores the old program',async t=>{
  const {installed,run,old,fresh}=await fixture(t);
  const before=await snapshot(installed,{...old,...personal});
  const original=fsp.rename;
  let failed=false;
  const fault=t.mock.method(fsp,'rename',async (a,b)=>{
    if(!failed&&b.endsWith(join('已安装 V1','server.mjs'))){
      failed=true;
      throw Error('synthetic locked file');
    }
    return original(a,b);
  });
  try{await assert.rejects(run({apply:true}),/Original program restored/);}
  finally{fault.mock.restore();}
  assert(failed);
  assert.deepEqual(await snapshot(installed,{...old,...personal}),before);
  await checkProgram(installed,old,fresh);
  await assert.rejects(stat(join(installed,'.upgrade-lock')),{code:'ENOENT'});
});

test('interrupted rollback resumes from the journal only with the matching package',async t=>{
  const {installed,run,old,fresh}=await fixture(t);
  const before=await snapshot(installed,personal);
  await run({apply:true});
  const folder=join(installed,'.bubu-updates');
  const last=join(folder,'last.json'),tx=JSON.parse(await readFile(last,'utf8'));
  await rename(last,join(installed,'.upgrade-lock'));
  await rename(join(installed,index),join(folder,tx.id,'new',index));
  await rename(join(folder,tx.id,'old',index),join(installed,index));
  await rename(join(installed,'server.mjs'),join(folder,tx.id,'new','server.mjs'));
  const other=await fixture(t);
  await changeIndex(other.to,m=>{m.version='1.0.0-rc.24'});
  await assert.rejects(run({to:other.to,apply:true,rollback:true}));
  await assert.rejects(run({apply:true}));
  assert((await run({apply:true,rollback:true})).verified);
  await checkProgram(installed,old,fresh);
  assert.deepEqual(await snapshot(installed,personal),before);
});

test('reject same version, development checkouts and downgrade',async t=>{
  const {run,installed,to}=await fixture(t);
  const same=await fixture(t);
  await assert.rejects(run({to:same.installed}));
  await assert.rejects(upgrade(to,{to:installed}));
  await put(installed,'.git','gitdir: test');
  await assert.rejects(run({apply:true}));
});

for(const [name,change] of [
  ['modified installed program',f=>put(f.installed,'server.mjs','// edited locally\n')],
  ['missing installed program',f=>unlink(join(f.installed,'agent.mjs'))],
  ['unmanaged file colliding with an addition',f=>put(f.installed,'dist/new.js','// user content\n')],
  ['package digest mismatch',f=>put(f.to,'dist/new.js','// changed after packing\n')],
  ['bad manifest digest',f=>changeIndex(f.to,m=>{m.files['server.mjs']='0'.repeat(64);})],
  ['installed manifest claiming a private file as obsolete',f=>changeIndex(f.installed,m=>{
    m.files[project]=hash(personal[project]);
  })],
  ['linked program directory',async f=>{
    const external=join(f.root,'outside');
    await rename(join(f.installed,'dist'),external);
    await symlink(external,join(f.installed,'dist'),process.platform==='win32'?'junction':'dir');
  }]
]){
  test('reject '+name+' before updating any files',async t=>{
    const f=await fixture(t);await change(f);
    const files={...f.old,...f.fresh,...personal};
    const before=await snapshot(f.installed,files);
    await assert.rejects(f.run({apply:true}));
    assert.deepEqual(await snapshot(f.installed,files),before);
  });
}

for(const file of ['local-data/extra.js','avatar-studio.local.json','avatar-node.path','../outside.js','dist/../other.js']){
  test('reject even a correctly hashed forbidden manifest entry: '+file,async t=>{
    const {to,installed,old,fresh,run}=await fixture(t);
    const body='// not program data\n';
    await put(to,file,body);
    await changeIndex(to,m=>{m.files[file]=hash(body);});
    const before=await snapshot(installed,personal);
    await assert.rejects(run({apply:true}));
    assert.deepEqual(await snapshot(installed,personal),before);
    await checkProgram(installed,old,fresh);
  });
}
