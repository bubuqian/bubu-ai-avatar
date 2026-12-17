// On-demand and read-only. Return aggregates, never paths, raw metadata or
// suggested deletion targets. This index is not an authorization to remove files.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {lstat,readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {gunzip} from 'node:zlib';
import {PROJECT_ID} from './dist/project-types.js';

const unpack=promisify(gunzip);
const asset=/^a-[a-f0-9]{16}\.(?:png|jpg|webp|wav|mp3|m4a|mp4|mov|webm)$/u;
const MiB=1024*1024;
const amount=()=>({files:0,bytes:0});
function add(group,bytes){group.files++;group.bytes+=bytes;}

export async function storageAnalysis(root){
  const groups=Object.fromEntries(['shared','archived','trash','unmatched','voices','alternates','duplicates','checkpoints']
    .map(name=>[name,amount()]));
  const result={groups,skipped:0,unhashed:0,partial:false};
  const owners=new Map(),refs=new Map(),voices=new Set(),adopted=new Set(),sizes=new Map();
  let metadata=128*MiB,budget=256*MiB,steps=30000;
  const unknown=()=>{result.skipped++;result.partial=true;};
  async function entries(dir){
    if(steps<=0){unknown();return [];}
    try{
      const info=await lstat(dir);
      if(!info.isDirectory()||info.isSymbolicLink()){unknown();return [];}
      const items=await readdir(dir,{withFileTypes:true});
      if(items.length>steps)unknown();
      const page=items.slice(0,steps);steps-=page.length;
      return page.filter(e=>{if(!e.isSymbolicLink())return true;unknown();return false;});
    }catch(e){if(e.code!=='ENOENT')unknown();return [];}
  }
  async function file(path){
    try{
      const stat=await lstat(path);
      if(stat.isFile()&&!stat.isSymbolicLink())return stat;
    }catch{/* A partial inventory must never imply safe removal. */}
    unknown();
  }
  async function load(path,compressed=false){
    const stat=await file(path);
    if(!stat)return;
    if(stat.size>8*MiB||stat.size>metadata||metadata<=0){unknown();return;}
    try{
      const data=await readFile(path);
      const json=compressed?await unpack(data,{maxOutputLength:Math.min(8*MiB,metadata)}):data;
      metadata-=json.length;
      const record=JSON.parse(json.toString('utf8'));
      if(!record||typeof record!=='object')throw Error('record');
      if(compressed)add(groups.checkpoints,stat.size);
      return record;
    }catch{unknown();}
  }
  function collect(value,owner){
    if(typeof value==='string'&&asset.test(value)){
      const set=refs.get(value)||new Set();set.add(owner);refs.set(value,set);
    }else if(value&&typeof value==='object'){
      const stack=[value];
      while(stack.length){
        const obj=stack.pop();
        for(const item of Object.values(obj)){
          if(item&&typeof item==='object')stack.push(item);
          else if(typeof item==='string')collect(item,owner);
        }
      }
    }
  }
  function scanDraft(obj,id){
    if(!obj)return;
    collect(obj,id);
    if(!Array.isArray(obj.scenes)){unknown();return;}
    for(const scene of obj.scenes){
      if(scene?.audio)adopted.add(scene.audio);
      if(Array.isArray(scene?.voiceDrafts))for(const candidate of scene.voiceDrafts){
        if(asset.test(candidate?.asset))voices.add(candidate.asset);
      }
    }
  }

  const projects=join(root,'projects'),projectFiles=await entries(projects);
  for(const item of projectFiles){
    const id=item.name.slice(0,-5);
    if(!item.isFile()||!PROJECT_ID.test(id)||!item.name.endsWith('.json'))continue;
    const record=await load(join(projects,item.name));
    if(record?.id!==id||!record.draft){unknown();continue;}
    owners.set(id,record.trashedAt?'trash':record.archivedAt?'archived':'active');
    scanDraft(record.draft,id);scanDraft(record.backup,id);
  }
  const versions=join(projects,'history');
  const historyFolders=projectFiles.some(e=>e.isDirectory()&&e.name==='history')?await entries(versions):[];
  for(const owner of historyFolders){
    if(!owner.isDirectory()||!PROJECT_ID.test(owner.name))continue;
    const dir=join(versions,owner.name);
    for(const item of await entries(dir)){
      if(!item.isFile()||!item.name.endsWith('.gz'))continue;
      const v=await load(join(dir,item.name),true);
      if(v?.owner!==owner.name||!v.draft){unknown();continue;}
      scanDraft(v.draft,owner.name);
    }
  }
  for(const key of ['presenters','shows','animation-previews']){
    const dir=join(root,key);
    for(const item of await entries(dir))if(item.isFile()&&item.name.endsWith('.json'))
      collect(await load(join(dir,item.name)),key);
  }
  const decks=join(root,'decks');
  for(const deck of await entries(decks)){
    if(!deck.isDirectory()||!/^deck-[a-f0-9]{20}$/u.test(deck.name))continue;
    const dir=join(decks,deck.name);
    if(!(await entries(dir)).some(v=>v.name==='deck.json'&&v.isFile())){unknown();continue;}
    const d=await load(join(dir,'deck.json'));collect(d,d?.projectId||'decks');
  }
  const jobs=join(root,'jobs');
  for(const item of await entries(jobs)){
    if(!item.isDirectory()||!/^j-[a-f0-9]{16}$/u.test(item.name))continue;
    const dir=join(jobs,item.name),list=await entries(dir);
    async function record(name){
      if(!list.some(e=>e.isFile()&&e.name===name)){unknown();return;}
      return load(join(dir,name));
    }
    const s=await record('status.json'),recipe=await record('project.json');
    const id=s?.projectId||recipe?.projectId||'jobs';
    collect(s,id);collect(recipe,id);
    if(Array.isArray(recipe?.plan?.scenes))for(const scene of recipe.plan.scenes)if(scene?.audio)adopted.add(scene.audio);
    if(s?.status!=='done'||s.id!==item.name||!s.quality?.rows||!Array.isArray(s.quality.revisions))continue;
    // Count only actual alternate files of known completed attempts; all
    // attempts used by older assembled versions are excluded, not just today's.
    if(!s.quality.revisions.every(r=>r?.selections&&typeof r.selections==='object'))continue;
    for(const entry of list){
      if(!entry.isFile())continue;
      const m=/^(?:take-(\d\d)(?:-a(\d\d))?|scene-(\d\d)(?:-a(\d\d))?-raw)\.mp4$/u.exec(entry.name);
      if(!m)continue;
      const key=m[1]||m[3],n=Number(m[2]||m[4]||1),row=s.quality.rows[key];
      if(!Number.isInteger(row?.selected)||row.selected===n||!Array.isArray(row.attempts)||
        !row.attempts.some(a=>a?.n===n)||s.quality.revisions.some(r=>Number(r.selections[key])===n))continue;
      const stat=await file(join(dir,entry.name));
      if(stat)add(groups.alternates,stat.size);
    }
  }
  const assets=join(root,'assets');
  for(const entry of await entries(assets)){
    if(!entry.isFile()||!asset.test(entry.name))continue;
    const path=join(assets,entry.name),stat=await file(path);if(!stat)continue;
    const count=refs.get(entry.name);
    if(!count)add(groups.unmatched,stat.size);
    else if(count.size>1)add(groups.shared,stat.size);
    else{
      const state=owners.get(count.values().next().value);
      if(state==='archived'||state==='trash')add(groups[state],stat.size);
    }
    if(voices.has(entry.name)&&!adopted.has(entry.name))add(groups.voices,stat.size);
    if(stat.nlink!==1||!stat.size)continue;
    const bucket=sizes.get(stat.size)||[];bucket.push({path,stat});sizes.set(stat.size,bucket);
  }
  // Equal size alone is not a duplicate. Exclude hard links and files that
  // changed during the scan. Cap reads to keep this user action bounded.
  for(const [size,items] of sizes){
    if(items.length<2)continue;
    const found=new Set();
    for(const {path,stat} of items){
      if(size>budget){result.unhashed++;continue;}
      budget-=size;
      try{
        const hash=createHash('sha256');
        for await(const chunk of createReadStream(path,{end:size-1}))hash.update(chunk);
        const after=await lstat(path);
        if(!after.isFile()||after.ino!==stat.ino||after.size!==size||after.mtimeMs!==stat.mtimeMs||after.nlink!==1){unknown();continue;}
        const key=hash.digest('hex');
        if(found.has(key))add(groups.duplicates,size);else found.add(key);
      }catch{unknown();}
    }
  }
  if(result.partial)for(const key of ['archived','trash','unmatched','voices'])groups[key]=null;
  return result;
}
