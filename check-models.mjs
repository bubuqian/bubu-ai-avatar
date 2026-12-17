import {createReadStream} from 'node:fs';
import {readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [comfy,vox,...args]=process.argv.slice(2);
if(!comfy||!vox)throw Error('node check-models.mjs <ComfyUI/models> <VoxCPM2> [--sha256]');
const manifest=JSON.parse(await readFile(new URL('./model-manifest.json',import.meta.url),'utf8'));
const report=[];
for(const item of manifest.artifacts){
  const file=join(item.group==='comfy'?comfy:vox,item.path);
  let data;try{data=await stat(file);}catch{};
  const ok=Boolean(data?.isFile()&&data.size===item.bytes);
  const row={file:`${item.group}/${item.path}`,expected:item.bytes,actual:data?.size??null,ok};
  if(ok&&args.includes('--sha256')){
    const hash=createHash('sha256');for await(const chunk of createReadStream(file,{highWaterMark:8*1024*1024}))hash.update(chunk);
    row.sha256=hash.digest('hex');
  }
  report.push(row);
}
console.log(JSON.stringify(report,null,2));
if(report.some(x=>!x.ok))process.exitCode=1;
