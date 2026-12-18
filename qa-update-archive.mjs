import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdir,mkdtemp,readFile,readdir,realpath,rm,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {crc32,deflateRawSync} from 'node:zlib';
import {extractProgram} from './update-archive.mjs';

const base='Bubu-AI-Avatar',index='program-files.json';
const script='throw Error("archive code executed");';
const listing=JSON.stringify({files:{'agent.mjs':'unverified','dist/guide.js':'unverified'}});

async function temp(t){
  const dir=await mkdtemp(join(tmpdir(),'Bubu 更新包-'));
  t.after(()=>rm(dir,{recursive:true,force:true,maxRetries:3}));
  const out=join(dir,'解包 test');
  await mkdir(out);
  return {dir,out};
}

// Match the descriptor-based ZIP produced by Windows tar. A variant changes
// both central and local filenames, so matching alone cannot pass path tests.
function zip({file='agent.mjs',manifest=listing,mutate=()=>{}}={}){
  const local=[],directory=[];
  let offset=0;
  for(const [path,text] of [['/'],['/dist/'],['/dist/guide.js','content'],['/'+file,script],['/'+index,manifest]]){
    const folder=text===undefined,name=Buffer.from(base+path);
    const body=Buffer.from(text??''),data=folder?body:deflateRawSync(body);
    const header=Buffer.alloc(30),entry=Buffer.alloc(46),tail=Buffer.alloc(folder?0:16);
    header.writeUInt32LE(0x04034b50);header.writeUInt16LE(20,4);
    header.writeUInt32LE(body.length,22);header.writeUInt16LE(name.length,26);
    entry.writeUInt32LE(0x02014b50);entry.writeUInt16LE(0x0314,4);entry.writeUInt16LE(20,6);
    entry.writeUInt16LE(name.length,28);entry.writeUInt16LE(folder?0x41ff:0x81b6,40);entry.writeUInt32LE(offset,42);
    if(!folder){
      header.writeUInt16LE(8,6);header.writeUInt16LE(8,8);entry.writeUInt16LE(8,8);entry.writeUInt16LE(8,10);
      entry.writeUInt32LE(crc32(body),16);entry.writeUInt32LE(data.length,20);entry.writeUInt32LE(body.length,24);
      tail.writeUInt32LE(0x08074b50);entry.copy(tail,4,16,28);
    }
    const centralName=Buffer.from(name);
    if(path==='/dist/guide.js')mutate({header,entry,name,centralName,data,tail});
    local.push(header,name,data,tail);directory.push(entry,centralName);
    offset+=header.length+name.length+data.length+tail.length;
  }
  const end=Buffer.alloc(22),central=Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(5,8);end.writeUInt16LE(5,10);
  end.writeUInt32LE(central.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,central,end]);
}

test('extract only listed files; no evaluation of package code',async t=>{
  const {out}=await temp(t);
  const root=await extractProgram(zip(),out);
  assert.equal(root,join(await realpath(out),base));
  assert.equal(await readFile(join(root,'agent.mjs'),'utf8'),script);
  assert.equal(await readFile(join(root,'dist','guide.js'),'utf8'),'content');
  assert.equal(await readFile(join(root,index),'utf8'),listing);
});

test('accept the exact Windows packaging tool used by release/build.mjs',{skip:process.platform!=='win32'},async t=>{
  const {dir,out}=await temp(t);
  const src=join(dir,base),zipFile=join(dir,'test.zip');
  await mkdir(join(src,'dist'),{recursive:true});
  await writeFile(join(src,index),listing);
  await writeFile(join(src,'agent.mjs'),script);
  await writeFile(join(src,'dist','guide.js'),'内容\r\n');
  execFileSync('tar.exe',['-a','-cf',zipFile,base],{cwd:dir,windowsHide:true});
  const root=await extractProgram(await readFile(zipFile),out);
  assert.equal(await readFile(join(root,'dist','guide.js'),'utf8'),'内容\r\n');
});

test('reject unsafe Windows paths, aliases and conflicting file names before any write',async t=>{
  const {out}=await temp(t);
  for(const file of ['../other','/drive','C:drive','test:stream','file.','file ','NUL','com1.txt','aux.md',
    'test\\dir','test\0name','dist','DIST/GUIDE.js','dist/guide.js','dist/Guide.js','dist//guide.js','local-data/x']){
    await assert.rejects(extractProgram(zip({file}),out),/Unsafe/,file);
    assert.deepEqual(await readdir(out),[]);
  }
});

for(const [name,mutate] of [
  ['symlink',({entry})=>entry.writeUInt16LE(0xa1ff,40)],
  ['reparse point',({entry})=>entry.writeUInt16LE(0x400,38)],
  ['device',({entry})=>entry.writeUInt16LE(0x21ff,40)],
  ['different local name',({name})=>name[0]++],
  ['different central name',({centralName})=>centralName[0]++],
  ['overlapping offsets',({entry})=>entry.writeUInt32LE(0,42)],
  ['oversized decompression',({entry})=>entry.writeUInt32LE(33*1024*1024,24)],
  ['deflate output exceeding declared size',({header,entry,tail})=>{
    header.writeUInt32LE(1,22);entry.writeUInt32LE(1,24);tail.writeUInt32LE(1,12);
  }],
  ['encrypted file',({header,entry})=>{header[6]++;entry[8]++;}],
  ['wrong CRC',({entry,tail})=>{entry[16]++;tail[4]++;}],
  ['corrupt descriptor',({tail})=>tail[0]++],
  ['malformed length',({entry})=>entry.writeUInt32LE(0xffffffff,20)]
])test('reject '+name+' before any write',async t=>{
  const {out}=await temp(t);
  await assert.rejects(extractProgram(zip({mutate}),out),/ZIP/);
  assert.deepEqual(await readdir(out),[]);
});

test('reject truncation, invalid JSON, missing or unlisted files',async t=>{
  const {out}=await temp(t);
  for(const body of [zip().subarray(0,-1),zip({manifest:'{'}),zip({manifest:'{"files":{}}'}),
    zip({manifest:listing.replace('agent.mjs','not-in.zip')})]){
    await assert.rejects(extractProgram(body,out),/ZIP/);
    assert.deepEqual(await readdir(out),[]);
  }
});

test('reject existing files and linked destinations',async t=>{
  const {dir,out}=await temp(t),link=join(dir,'other');
  await symlink(out,link,process.platform==='win32'?'junction':'dir');
  await assert.rejects(extractProgram(zip(),link),/Unsafe/);
  assert.deepEqual(await readdir(out),[]);
  await writeFile(join(out,'notes.txt'),'Keep this.');
  await assert.rejects(extractProgram(zip(),out),/Unsafe/);
  assert.deepEqual(await readdir(out),['notes.txt']);
  assert.equal(await readFile(join(out,'notes.txt'),'utf8'),'Keep this.');
});
