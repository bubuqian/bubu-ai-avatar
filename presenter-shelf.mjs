import {mkdir,readFile,readdir,writeFile,rename,access} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {join} from 'node:path';
import {ANCHOR_FRAMING} from './dist/anchor-options.js';
import {STAGE,MOTION,PROFILE} from './profile.mjs';

const image=/\.((?:png|jpg|webp))$/u,sound=/\.(wav|mp3|m4a)$/u,clip=/\.(mp4|mov|webm)$/u;
const key=/^person-[a-f0-9]{24}$/u;
const pick=(set,v,fallback)=>Object.hasOwn(set,v)?v:fallback;
function problem(code){
  return Object.assign(Error('数字人资料不完整，或已在另一窗口修改。'),{uiId:'shelf.'+code});
}
const clean=v=>typeof v==='string'?v.replace(/[\x00-\x1f]/gu,' ').trim().slice(0,48):'';

// Each look is an independent, version-checked reference set; no project text or
// consent is inherited. Archiving a look never edits or deletes its source assets.
export function createPresenterShelf({root,requireAsset,checkAnchor}){
  const dir=join(root,'presenters');
  const load=async id=>{
    if(!key.test(id))throw problem('changed');
    const row=JSON.parse(await readFile(join(dir,id+'.json'),'utf8'));
    if(row.id!==id||!Number.isSafeInteger(row.rev))throw problem('changed');
    return row;
  };
  async function verify(item){
    try{
      const {width,height}=await checkAnchor(await requireAsset(item.anchor,image,'定妆照'));
      if(item.voiceRef)await requireAsset(item.voiceRef,sound,'音色');
      if(item.motionRef)await requireAsset(item.motionRef,clip,'动作');
      return width+'×'+height;
    }catch{throw problem('missing');}
  }
  let tail=Promise.resolve();
  async function act(body){
    if(body.action==='list'){
      const files=await readdir(dir).catch(e=>{if(e.code==='ENOENT')return [];throw e;});
      const looks=[];let damaged=0;
      for(const name of files){
        if(!name.endsWith('.json')||!key.test(name.slice(0,-5)))continue;
        try{
          const row=await load(name.slice(0,-5));
          const refs=[row.anchor,row.voiceRef,row.motionRef].filter(Boolean);
          const missing=await Promise.all(refs.map(async id=>!/^a-[0-9a-f]{16}\.[a-z0-9]+$/u.test(id)||
            await access(join(root,'assets',id)).then(()=>false,()=>true)));
          looks.push({...row,missing:missing.some(Boolean)});
        }catch{damaged++;}
      }
      looks.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));
      return {looks,damaged};
    }
    let next;
    if(body.action==='add'){
      if(!clean(body.name)||!clean(body.look)||body.anchorApproved!==true||body.consent!==true)throw problem('required');
      next={id:'person-'+randomBytes(12).toString('hex'),rev:1,name:clean(body.name),look:clean(body.look),
        anchor:body.anchor,stage:pick(STAGE,body.stage,'studio'),
        method:['import','cutout','h3'].includes(body.method)?body.method:'',
        position:pick(ANCHOR_FRAMING.positions,body.position,''),shot:pick(ANCHOR_FRAMING.shots,body.shot,''),
        motion:pick(MOTION,body.motion,'steady'),voiceRef:body.voiceRef||'',motionRef:body.motionRef||'',
        motionSeconds:Number.isFinite(body.motionSeconds)?body.motionSeconds:null,
        profile:PROFILE.id,tailAnchor:body.tailAnchor!==false,archived:false};
      next.size=await verify(next);
    }else{
      const row=await load(body.id);
      if(body.rev!==row.rev)throw problem('changed');
      if(body.action==='select'&&!row.archived&&row.profile===PROFILE.id)return {...row,size:await verify(row)};
      if(body.action!=='archive'||typeof body.archived!=='boolean')throw problem('changed');
      next={...row,rev:row.rev+1,archived:body.archived};
    }
    next.updated=new Date().toISOString();
    await mkdir(dir,{recursive:true});
    const tmp=join(dir,next.id+'.'+randomBytes(8).toString('hex')+'.tmp');
    await writeFile(tmp,JSON.stringify(next),{flag:'wx'});
    await rename(tmp,join(dir,next.id+'.json'));
    return next;
  }
  return input=>{
    const result=tail.then(()=>act(input));
    tail=result.catch(()=>{});
    return result;
  };
}
