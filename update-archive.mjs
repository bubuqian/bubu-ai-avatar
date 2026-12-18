// Only the single-root ZIP format produced by release/build.mjs (Windows tar).
// The caller checks the GitHub asset digest first. Never run an archive's code.
import {lstat,mkdir,readdir,realpath,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {crc32,inflateRawSync} from 'node:zlib';

const prefix='Bubu-AI-Avatar/',indexName='program-files.json',MiB=1024*1024;
export const MAX_UPDATE_BYTES=64*MiB;
const invalid='更新包不完整或格式不受支持 / Incomplete or unsupported update ZIP';
const unsafe='更新包包含不安全或冲突的路径 / Unsafe or conflicting update ZIP path';
const oversized='更新包超出大小限制 / Update ZIP exceeds size limits';
const check=(ok,message=invalid)=>{if(!ok)throw Error(message);};

// Reject aliases rather than normalizing them. Explicit directory entries
// must precede children, with identical spelling even on case-insensitive FS.
function safeName(name,directory,dirs,seen){
  check(name.startsWith(prefix)&&name.endsWith('/')===directory,unsafe);
  const path=name.slice(prefix.length,directory?-1:undefined);
  const key=path.toLowerCase();
  check(!seen.has(key)&&path.length<=200,unsafe);
  seen.add(key);
  if(!path){check(name===prefix&&seen.size===1,unsafe);return path;}
  const parts=path.split('/');
  check(parts.every(part=>/^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*|\.(?:github|gitattributes|gitignore))$/.test(part)&&
    !part.endsWith('.')&&!/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)&&
    !/^(?:local-data|node_modules)$/i.test(part)),unsafe);
  check(dirs.has(parts.slice(0,-1).join('/')),unsafe);
  return path;
}

function unpack(bytes){
  check(Buffer.isBuffer(bytes)&&bytes.length>=22);
  check(bytes.length<=MAX_UPDATE_BYTES,oversized);
  const end=bytes.length-22,u=i=>bytes.readUInt16LE(i),w=i=>bytes.readUInt32LE(i);
  check(w(end)===0x06054b50&&w(end+4)===0&&u(end+20)===0);
  const count=u(end+10),central=w(end+16);
  check(u(end+8)===count&&count<=2400&&central+w(end+12)===end);
  let c=central,local=0,total=0;
  const dirs=new Set(),files=new Map(),seen=new Set();
  for(let i=0;i<count;i++){
    check(c+46<=end&&w(c)===0x02014b50&&u(c+34)===0&&u(c+32)===0);
    const n=u(c+28),next=c+46+n+u(c+30),flags=u(c+8),method=u(c+10);
    const checksum=w(c+16),packed=w(c+20),size=w(c+24),attrs=w(c+38);
    check(next<=end&&n<=prefix.length+201&&u(c+6)<=20);
    const directory=(attrs>>>28)===4;
    // Unix regular files and directories only. Never follow Unix links or
    // Windows reparse points and never restore any metadata or permissions.
    check(bytes[c+5]===3&&(directory||(attrs>>>28)===8)&&!(attrs&0x400),unsafe);
    const path=safeName(bytes.toString('utf8',c+46,c+46+n),directory,dirs,seen);
    check((flags&~0x800)===(directory?0:8)&&method===(directory?0:8));
    check(size<=32*MiB&&(total+=size)<=128*MiB,oversized);
    // Require contiguous data in archive order, with matching names, flags,
    // sizes and data descriptors. Extra fields are ignored, never interpreted.
    check(w(c+42)===local&&local+30<=central&&w(local)===0x04034b50);
    check(u(local+4)===u(c+6)&&u(local+6)===flags&&u(local+8)===method&&u(local+26)===n);
    const start=local+30+n+u(local+28),tail=start+packed;
    check(tail<=central&&bytes.subarray(local+30,local+30+n).equals(bytes.subarray(c+46,c+46+n)));
    check(w(local+14)===0&&w(local+18)===0&&(w(local+22)===0||w(local+22)===size));
    if(directory){
      check(!size&&!packed&&!checksum);
      dirs.add(path);local=tail;
    }else{
      check(tail+16<=central&&w(tail)===0x08074b50&&w(tail+4)===checksum&&w(tail+8)===packed&&w(tail+12)===size);
      const raw=inflateRawSync(bytes.subarray(start,tail),{info:true,maxOutputLength:Math.max(1,size)});
      check(raw.engine.bytesWritten===packed&&raw.buffer.length===size&&crc32(raw.buffer)===checksum);
      files.set(path,raw.buffer);local=tail+16;
    }
    c=next;
  }
  check(local===central&&c===end&&files.size>1&&files.get(indexName)?.length<=MiB);
  const listed=JSON.parse(files.get(indexName).toString('utf8'))?.files;
  check(listed&&typeof listed==='object'&&!Array.isArray(listed)&&!Object.hasOwn(listed,indexName));
  const paths=Object.keys(listed);
  check(paths.length===files.size-1&&paths.every(path=>files.has(path)));
  return {dirs,files};
}

export async function extractProgram(bytes,emptyDir){
  // Validate all content before creating a single file. The caller owns and
  // disposes of this private temporary directory even after disk errors.
  let archive;
  try{archive=unpack(bytes);}
  catch(error){
    if([invalid,oversized,unsafe].includes(error.message))throw error;
    throw Error(invalid,{cause:error});
  }
  const dir=await lstat(emptyDir);
  check(dir.isDirectory()&&!dir.isSymbolicLink()&&!(await readdir(emptyDir)).length,unsafe);
  const root=join(await realpath(emptyDir),'Bubu-AI-Avatar');
  for(const path of archive.dirs)await mkdir(join(root,path),{mode:0o700});
  for(const [path,body] of archive.files)await writeFile(join(root,path),body,{flag:'wx',mode:0o600});
  return root;
}
