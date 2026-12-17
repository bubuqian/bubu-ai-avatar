// Creation, owner and original job type are stable. Always re-read the status of displayed
// and timeline-tracked jobs; never cache active progress or a full history of media.
export function createJobIndex(read){
  const cards=new Map();
  async function list(names){
    const present=new Set(names);
    for(const key of cards.keys())if(!present.has(key))cards.delete(key);
    const fresh=names.filter(id=>!cards.has(id));
    for(let i=0;i<fresh.length;i+=16){
      await Promise.all(fresh.slice(i,i+16).map(async id=>{
        try{
          const job=await read(id);
          if(job?.id===id&&typeof job.created==='string'&&!cards.has(id))
            cards.set(id,{id,projectId:job.projectId,created:job.created,full:job.kind==='full'&&!job.partial});
        }catch{/* An incomplete or damaged job must not disable the project. */}
      }));
    }
    return names.map(id=>cards.get(id)).filter(Boolean).sort((a,b)=>b.created.localeCompare(a.created)||a.id.localeCompare(b.id));
  }
  function attach(id,projectId){
    const card=cards.get(id);
    if(card)card.projectId=projectId;
  }
  async function load(rows,active){
    const data=await Promise.all(rows.map(async row=>{
      try{
        const j=await read(row.id);
        if(j.id!==row.id||j.projectId!==row.projectId){cards.delete(row.id);return null;}
        if(j.id!==active&&j.status==='running'){
          Object.assign(j,{status:'paused',step:'应用已重启，请核对任务状态。',stepId:'jobs.interrupted',stepArgs:{}});
        }
        return j;
      }catch{cards.delete(row.id);return null;}
    }));
    return data.filter(Boolean);
  }
  return {list,attach,load};
}
