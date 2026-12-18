// Run from a trusted, separately extracted Windows package. The installed root
// stays put: never enumerate it or import its code. Only program files move.
import fs,{lstat,readFile,mkdir,copyFile,rename,writeFile,realpath,statfs} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,relative,isAbsolute,resolve,dirname,sep} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createServer} from 'node:net';
import {pathToFileURL} from 'node:url';

const indexName='program-files.json', history='.bubu-updates', pending='.upgrade-lock';
const check=(ok,message)=>{if(!ok)throw Error(message)};
const stat=p=>lstat(p).catch(e=>{if(e.code!=='ENOENT')throw e});
const sha=b=>createHash('sha256').update(b).digest('hex');
const separate=(a,b)=>{const rel=relative(a,b);return isAbsolute(rel)||rel.startsWith('..'+sep)};
const versionPattern=/^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/u;
const required=['agent.mjs','server.mjs','upgrade.mjs','Start-Bubu-AI-Avatar.bat','dist/guide.js'];
const invalid='不是受支持的发行包 / Invalid program manifest';
const mismatch='程序文件缺失或有本地改动 / Missing or modified program file: ';
const occupied='工作室端口正被使用，请先正常退出 / Stop Studio first; port in use';
const damaged='更新中断，请从原升级包运行 --rollback 检查 / Incomplete update; use --rollback from the same package';
export function newer(a,b){
  const parts=v=>versionPattern.exec(v).slice(1).map(n=>n===undefined?Infinity:Number(n));
  const x=parts(a),y=parts(b);
  const i=x.findIndex((v,j)=>v!==y[j]);
  return i!==-1&&x[i]>y[i];
}

// Independently reject data/config paths even if a manifest lists them.
// Names are the portable ASCII subset used by the two shipping packages.
function validatePaths(paths){
  const seen=new Set();
  check(paths.length<=2000&&required.every(f=>paths.includes(f)),invalid);
  for(const path of paths){
    check(typeof path==='string'&&path.length<=200,invalid);
    const parts=path.split('/'),key=path.toLowerCase();
    check(!seen.has(key)&&key!==indexName&&!key.endsWith('.local.json')&&
      (parts.length===1||['dist','docs','examples','setup-console','visual-templates','.github','skills','vendor'].includes(parts[0]))&&
      parts.every(p=>/^(?:[a-z0-9_-][a-z0-9_.-]*|\.(?:gitignore|gitattributes|github))$/iu.test(p)&&
        !p.endsWith('.')&&!/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(p)&&
        !/^(?:local-data|node_modules)$/i.test(p))&&
      /^(?:LICENSE|NOTICE|.*\.(?:gitattributes|gitignore|mjs|md|bat|ps1|py|json|txt|cmd|js|css|html|png|jpg|yml|webp|yaml|tgz))$/i.test(path),
      invalid+': '+path);
    seen.add(key);
  }
}
function validateIndex(m){
  check(m?.schema===1&&['Share','Clean'].includes(m.edition)&&versionPattern.test(m.version)&&
    m.files&&typeof m.files==='object'&&!Array.isArray(m.files),invalid);
  validatePaths(Object.keys(m.files));
  check(Object.values(m.files).every(h=>typeof h==='string'&&/^[a-f0-9]{64}$/.test(h)),invalid);
  return m;
}
async function safeFile(base,path){
  let at=base;
  const parts=path.split('/');
  for(const [i,name] of parts.entries()){
    at=join(at,name);
    const s=await stat(at);
    if(!s)return null;
    check(!s.isSymbolicLink()&&(i===parts.length-1?s.isFile()&&s.nlink===1:s.isDirectory()),
      '不支持链接或特殊文件 / Unsupported link or special file: '+path);
  }
  return at;
}
function digest(path,bytes){
  // Source archives and extracted official builds may differ only by CRLF.
  return sha(/\.(png|jpg|webp|tgz)$/i.test(path)?bytes:bytes.toString('utf8').replaceAll('\r\n','\n'));
}
async function hashAt(dir,path){
  const file=await safeFile(dir,path);
  return file?digest(path,await readFile(file)):null;
}
async function jsonAt(dir,path){
  const f=await safeFile(dir,path);
  if(!f)return null;
  const data=JSON.parse(await readFile(f,'utf8'));
  check(data&&typeof data==='object',invalid);
  return data;
}

// The release builder uses the same file rules and canonical hashes as upgrades.
export async function programIndex(root,edition,version,paths){
  validatePaths(paths);
  const files=Object.create(null);
  for(const path of [...paths].sort())files[path]=await hashAt(root,path);
  return validateIndex({schema:1,edition,version,files});
}
async function currentIndex(root,next){
  const found=await jsonAt(root,indexName);
  if(found)return validateIndex(found);
  // RC21 predates manifests. Reconstruct it only if the WHOLE public
  // program footprint matches the archived release, not just its version.
  const base=next.legacy;
  check(base?.version==='1.0.0-rc.21'&&Array.isArray(base.paths),invalid);
  const first=await programIndex(root,next.edition,base.version,base.paths);
  check(sha(JSON.stringify(Object.entries(first.files)))===base.root,
    '旧版与官方 RC21 不一致，未修改 / Expected an unmodified RC21 installation');
  return first;
}
async function verify(dir,m,paths=Object.keys(m.files)){
  for(const f of paths)check(await hashAt(dir,f)===(m.files[f]??null),mismatch+f);
  if(paths.includes('dist/guide.js')){
    const src=await readFile(join(dir,'dist/guide.js'),'utf8');
    check(src.includes("export const RELEASE_VERSION='"+m.version+"';"),invalid);
  }
}
const delta=(a,b)=>[...new Set([...Object.keys(a.files),...Object.keys(b.files)])]
  .filter(f=>a.files[f]!==b.files[f]);
async function reserve(port){
  check(Number.isInteger(port)&&port>0&&port<65536,'端口无效 / Invalid port');
  const guard=createServer(socket=>socket.destroy());
  await new Promise((done,fail)=>{
    guard.once('error',()=>fail(Error(occupied)));
    guard.listen({host:'127.0.0.1',port,exclusive:true},done);
  });
  return ()=>new Promise(done=>guard.close(done));
}

async function move(dir,dest,f,hash){
  check(await hashAt(dir,f)===hash&&hash&&!await safeFile(dest,f),mismatch+f);
  await mkdir(dirname(join(dest,f)),{recursive:true});
  await fs.rename(join(dir,f),join(dest,f));
}
const previous=history+'/last.json';
function changeSet(tx){
  check(/^[a-f0-9-]{36}$/.test(tx.id)&&
    (tx.oldIndex===null||/^[a-f0-9]{64}$/.test(tx.oldIndex))&&/^[a-f0-9]{64}$/.test(tx.newIndex),invalid);
  const a=validateIndex(tx.before),b=validateIndex(tx.after);
  check(a.edition===b.edition,'请使用同类型发行包 / Use the same edition (Clean or Share)');
  check(newer(b.version,a.version),'目标版本必须更高 / Select a newer release');
  const paths=delta(a,b);
  validatePaths([...new Set([...Object.keys(a.files),...Object.keys(b.files)])]);
  // On the first upgrade install the startup interlocks first; undo them last.
  const guards=['Start-Avatar-Studio.bat','Setup-Avatar-Studio.bat','agent.mjs','setup-windows.mjs','server.mjs','install.mjs'];
  paths.sort((a,b)=>Number(guards.includes(b))-Number(guards.includes(a)));
  return [...paths,indexName].map(f=>({f,
    from:f===indexName?tx.oldIndex:a.files[f]??null,
    to:f===indexName?tx.newIndex:b.files[f]??null}));
}
const backup=(tx,f)=>history+'/'+tx.id+'/old/'+f;
const staged=(tx,f)=>history+'/'+tx.id+'/new/'+f;

// An interruption can leave a path unmoved, between the two renames, or
// fully installed. Preflight the entire undo before touching anything.
async function undoPlan(root,tx,interrupted){
  const plan=[];
  for(const {f,from,to} of changeSet(tx).reverse()){
    const [live,old]=await Promise.all([hashAt(root,f),hashAt(root,backup(tx,f))]);
    if(interrupted&&live===from&&!old)continue;
    check(old===from&&(live===to||interrupted&&!live),mismatch+f);
    if(live)check(!await safeFile(root,staged(tx,f)),damaged);
    plan.push({f,old,live});
  }
  return plan;
}
async function restore(root,tx,plan){
  const folder=join(root,history,tx.id);
  for(const {f,old,live} of plan){
    if(live)await move(root,join(folder,'new'),f,live);
    if(old)await move(join(folder,'old'),root,f,old);
  }
  await verify(root,tx.before);
  check(await hashAt(root,indexName)===tx.oldIndex,damaged);
  // A rollback (including recovery from an interrupted update) must not
  // trigger an unattended reinstall of the very same release on next boot.
  const hold=join(root,history,'rollback-hold.json');
  const entry=join(folder,'hold-'+randomUUID()+'.json');
  await writeFile(entry,JSON.stringify({version:tx.after.version}),{flag:'wx',flush:true});
  await rename(entry,hold);
  await rename(join(root,pending),join(folder,'reverted.json'));
}
async function rollbackInstalled(root,source,apply){
  const interrupted=await jsonAt(root,pending);
  const tx=interrupted||await jsonAt(root,previous);
  check(tx,'没有可回退的程序版本 / No program backup');
  check(await hashAt(source,indexName)===tx.newIndex,'请使用对应升级包 / Use the matching upgrade package');
  const plan=await undoPlan(root,tx,!!interrupted);
  if(!interrupted)await verify(root,tx.after);
  else await verify(root,tx.before,Object.keys(tx.before.files).filter(f=>tx.before.files[f]===tx.after.files[f]));
  if(apply){
    if(!interrupted)await rename(join(root,previous),join(root,pending));
    await restore(root,tx,plan);
  }
  return {apply,rollback:true,from:tx.after.version,to:tx.before.version,files:delta(tx.before,tx.after).length,verified:apply};
}

async function install(root,source,apply){
  check(!await safeFile(root,pending),damaged);
  const after=validateIndex(await jsonAt(source,indexName));
  const before=await currentIndex(root,after);
  const tx={id:randomUUID(),before,after,oldIndex:await hashAt(root,indexName),newIndex:await hashAt(source,indexName)};
  const changes=changeSet(tx);
  const last=await jsonAt(root,previous);
  if(last)check(last.newIndex===tx.oldIndex&&last.after?.version===before.version,
    '上次更新记录与当前版本不符 / Previous update receipt does not match the installation');
  await verify(source,after);
  await verify(root,before);
  let bytes=0;
  for(const {f,from,to} of changes){
    if(!from)check(!await safeFile(root,f),'文件冲突 / File already exists: '+f);
    if(to)bytes+=(await lstat(join(source,f))).size;
  }
  const disk=await statfs(root);
  const summary={apply,from:before.version,to:after.version,files:changes.length-1,bytes,freeBytes:disk.bavail*disk.bsize};
  if(!apply)return summary;
  check(summary.freeBytes>bytes+10485760,'空间不足 / Not enough disk space');
  const folder=join(root,history,tx.id);
  await mkdir(join(root,history),{recursive:true});
  await mkdir(folder);
  for(const {f,to} of changes){
    if(!to)continue;
    const dest=join(root,staged(tx,f));
    await mkdir(dirname(dest),{recursive:true});
    await copyFile(join(source,f),dest,constants.COPYFILE_EXCL);
    check(await hashAt(root,staged(tx,f))===to,mismatch+f);
  }

  // Publish a complete journal before changing any installed program file.
  const journal=join(folder,'receipt.json');
  await writeFile(journal,JSON.stringify(tx),{flag:'wx',flush:true});
  check(!await safeFile(root,pending),damaged);
  await rename(journal,join(root,pending));
  try{
    for(const {f,from,to} of changes){
      if(from)await move(root,join(folder,'old'),f,from);
      if(to)await move(join(folder,'new'),root,f,to);
    }
    await verify(root,after);
    check(await hashAt(root,indexName)===tx.newIndex,damaged);
    await rename(join(root,pending),join(root,previous));
  }catch(err){
    try{await restore(root,tx,await undoPlan(root,tx,true));}
    catch(recovery){throw Error(damaged+' · '+recovery.message,{cause:err});}
    throw Error('已还原原程序 / Original program restored: '+err.message,{cause:err});
  }
  return {...summary,verified:true};
}

export async function upgrade(from,{to=import.meta.dirname,apply=false,rollback=false,port=Number(process.env.AVATAR_STUDIO_PORT||8193)}={}){
  check(from,'请指定原安装目录 / Specify an installation');
  const [root,source]=await Promise.all([realpath(from),realpath(to)]);
  check(separate(root,source)&&separate(source,root),'请在独立新版目录操作 / Use a separate new package');
  if(process.env.AVATAR_STUDIO_DATA){
    const data=resolve(process.env.AVATAR_STUDIO_DATA);
    check((separate(root,data)&&separate(data,root)||relative(root,data).split(sep)[0]==='local-data')&&
      separate(source,data)&&separate(data,source),'自定义数据与程序路径重叠 / Custom data overlaps program files');
  }
  check(!await stat(join(root,'.git'))&&!await stat(join(root,'release','layout.json')),
    '不能覆盖源码开发目录 / Do not update a development checkout');
  const release=apply?await reserve(port):null;
  try{return rollback?await rollbackInstalled(root,source,apply):await install(root,source,apply);}
  finally{if(release)await release();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const [flag,from,opt,...extra]=process.argv.slice(2);
  try{
    check(['--from','--rollback'].includes(flag)&&from&&!from.startsWith('--')&&
      (opt===undefined||opt==='--apply')&&!extra.length,
      '用法 / Usage: node upgrade.mjs --from|--rollback "INSTALLED_FOLDER" [--apply]');
    const info=await upgrade(from,{rollback:flag==='--rollback',apply:opt==='--apply'});
    console.log(info);
    console.log(info.apply?'仅更新程序，未迁移用户数据。 / Program only. User data not migrated.':
      '只读检查。确认后加 --apply。 / Preview only. Use --apply after approval.');
  }catch(e){console.error('操作未完成 / Operation failed:',e.message);process.exitCode=1;}
}
