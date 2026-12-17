import {t,setText,uiLocale,bindAttr} from './ui-language.js';
import {videoFilename} from './edit-state.js';
const $=id=>document.getElementById('studio-'+id);
const node=(tag,value)=>setText(document.createElement(tag),value);
const date=value=>new Date(value).toLocaleString(uiLocale(),{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
export function makeStudioVersionsUI({request,getProject,runtime}){
  const panel=$('versions'),source=$('source'),base=$('base'),scope=$('scope'),progress=$('progress'),player=$('version-player');
  let pid='',job='',sources=[],data=null,timer,inFlight=false,preview=null,queued='',refreshToken=0;
  const route=(suffix='')=>'/api/studio-versions/'+pid+(job?'/'+job:'')+suffix;
  const message=(msg,error=false)=>{const target=$('edition-status');setText(target,msg);target.classList.toggle('error',error);};
  const button=(label,act)=>{const btn=node('button',label);btn.type='button';btn.className='secondary';btn.onclick=act;return btn;};
  const select=(el,items,wanted)=>{const value=wanted??el.value;if(el.options.length!==items.length||items.some(([id],i)=>el.options[i]?.value!==id)){
    el.replaceChildren(...items.map(([value])=>new Option('',value)));
  }items.forEach(([,label],i)=>setText(el.options[i],label));
  if([...el.options].some(o=>o.value===value))el.value=value;};
  function play(url,label){if(player.getAttribute('src')!==url)player.src=url;player.hidden=false;setText($('now-playing'),label);}
  function clearPlayer(){player.pause();player.removeAttribute('src');player.load();player.hidden=true;setText($('now-playing'),'');}
  const statusLabel=r=>t(r.mode==='preview'?'editions.preview':'editions.revision',{clip:r.changed[0]||''});
  function draw(){
    if(!data)return;
    const running=data.versions.find(v=>v.status==='running'),busy=Boolean(inFlight||running);
    const scenes=data.scenes.filter(s=>s.eligible);
    $('edition-controls').hidden=!scenes.length;
    source.disabled=inFlight;
    select(base,[['original',()=>t('editions.original')],...data.versions.filter(v=>v.mode==='full'&&v.status==='done').map(v=>[v.id,()=>date(v.created)+' · '+v.brief])]);
    select(scope,[['all',()=>t('editions.all')],...scenes.map(s=>[s.id,()=>t('scene.index',{p0:s.id})+' · '+s.text.slice(0,28)])]);
    [base,scope,$('feedback')].forEach(el=>el.disabled=busy);
    $('preview').disabled=$('render').disabled=busy||!runtime||!$('feedback').value.trim();
    progress.hidden=!busy;
    if(running){
      if(running.completed>=running.changed.length||['joining','checking'].includes(running.phase)){
        progress.removeAttribute('value');
        message(()=>t(running.phase==='checking'||running.mode==='preview'?'jobs.verifyFinal':'jobs.joining'));
      }else{
        progress.max=running.changed.length;progress.value=running.completed;
        message(()=>t('editions.working',{current:running.completed,total:running.changed.length}));
      }
    }
    else if(inFlight)progress.removeAttribute('value');
    const list=$('version-list');
    function card({id,output,status,kind,info,brief}){
      const div=node('article',''), desc=node('div','');
      desc.append(node('strong',()=>kind()+(id===data.adopted?' · '+t('editions.current'):'')),node('small',brief));div.append(desc);
      const actions=node('div','');actions.className='row';
      if(output){
        actions.append(button(()=>t('editions.play'),()=>play(output,()=>kind()+(brief?' · '+brief:''))));
        const download=node('a',()=>t('editions.download'));download.href=output;
        const original=sources.find(item=>item.id===job);
        const file={...original,id:job,output,kind:status==='sample'?'test':'full'};
        bindAttr(download,'download',()=>videoFilename(file,getProject()?.title));actions.append(download);
      }
      if(status==='done'&&id!==data.adopted){const adopt=button(()=>t(id==='original'?'editions.revert':'editions.use'),()=>mutate('/adopt',{id},()=>t('editions.switched')));adopt.disabled=busy;actions.append(adopt);}
      if(info)actions.append(node('small',info));div.append(actions);return div;
    }
    list.replaceChildren(card({id:'original',output:data.original.output,status:'done',kind:()=>t('editions.original'),brief:''}),...data.versions.map(r=>card({
      id:r.id,output:r.output,status:r.mode==='preview'?'sample':r.status,kind:()=>statusLabel(r)+' · '+date(r.created),brief:r.brief,
      info:r.status==='failed'?r.error:r.status==='running'?()=>t('editions.rendering'):r.status==='done'?()=>[
        t('editions.renderCount',{count:r.rendered}),r.reusedPreview?t('editions.reused',{count:r.reusedPreview}):'',
        Number.isFinite(r.postSeconds)?t('editions.postTime',{seconds:r.postSeconds.toFixed(1)}):''].filter(Boolean).join(' · '):'',
    })));
    clearTimeout(timer);
    if(running&&panel.open&&!panel.hidden)timer=setTimeout(()=>void load(),1600);
  }
  async function load(initial=false){
    const token=++refreshToken;clearTimeout(timer);
    try{
      if(initial){
        const list=await request('/api/studio-versions/'+pid);
        if(token!==refreshToken)return;
        sources=list;
        select(source,list.map(s=>[s.id,()=>s.title+' · '+date(s.created)]),job);job=source.value;
        if(!job){$('edition-controls').hidden=true;message(()=>t('editions.empty'));return;}
      }
      if(!job)return;
      const next=await request(route());
      if(token!==refreshToken)return;
      const last=queued||data?.versions.find(v=>v.status==='running')?.id;
      data=next;const after=last&&next.versions.find(v=>v.id===last);
      if(initial||!inFlight&&!after)message(()=>t(!next.scenes.some(s=>s.eligible)?'editions.noSafe':!runtime?'editions.noRuntime':'editions.choose'));
      if(after?.status==='done'){queued='';message(()=>t(after.mode==='preview'?'editions.previewDone':'editions.renderDone'));play(after.output,()=>statusLabel(after));}
      if(after?.status==='failed'){queued='';message(after.error,true);}
      if(initial){base.value=next.adopted;if(!after)clearPlayer();}
      draw();
      if(initial)base.value=next.adopted;
    }catch(e){if(token===refreshToken)message(e.message,true);}
  }
  async function mutate(path,body,done){
    const wantedPid=pid,wantedJob=job;
    if(inFlight)return;
    inFlight=true;message(()=>t('editions.submitting'));draw();
    try{
      const result=await request(route(path),body);
      if(pid!==wantedPid||job!==wantedJob)return;
      if(path==='/render')queued=result.id;
      if(path==='/render'&&body.mode==='preview')preview={id:result.id,brief:body.brief,scene:body.scene,from:body.from};
      if(path==='/adopt')base.value=result.id;
      await load();if(done)message(done);
    }catch(e){if(pid===wantedPid&&job===wantedJob)message(e.message,true);}
    finally{inFlight=false;draw();}
  }
  const render=mode=>{
    const brief=$('feedback').value.trim(),scene=scope.value,from=base.value;
    return mutate('/render',{mode,brief,scene,from,...(mode==='full'&&preview?.brief===brief&&preview.scene===scene&&preview.from===from?{preview:preview.id}:{})});
  };
  source.onchange=()=>{job=source.value;data=null;preview=null;queued='';clearPlayer();$('version-list').replaceChildren();$('edition-controls').hidden=true;void load(true);};
  panel.ontoggle=()=>{if(panel.open&&pid)void load(true);else clearTimeout(timer);};
  $('feedback').oninput=()=>{const disable=!runtime||!$('feedback').value.trim()||inFlight||data?.versions.some(v=>v.status==='running');$('preview').disabled=$('render').disabled=Boolean(disable);};
  $('preview').onclick=()=>void render('preview');
  $('render').onclick=()=>void render('full');
  function sync(show){
    const id=show&&getProject()?.id||'';
    panel.hidden=!id;
    if(id===pid)return;
    pid=id;job='';data=null;preview=null;queued='';refreshToken++;clearTimeout(timer);clearPlayer();
    source.replaceChildren();$('version-list').replaceChildren();$('edition-controls').hidden=true;$('feedback').value='';
    if(pid&&panel.open)void load(true);
  }
  return {sync};
}
