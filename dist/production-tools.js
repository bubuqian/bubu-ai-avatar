import {anchorAspect,frameAspect,projectFrameTarget} from './output-options.js';
import {uiLanguage,setText,t} from './ui-language.js';

const tr=(zh,en)=>uiLanguage()==='en'?en:zh;
function el(tag,zh,en,cls){
  const node=document.createElement(tag);
  if(zh!==undefined)setText(node,en===undefined?zh:()=>tr(zh,en));
  if(cls)node.className=cls;
  return node;
}
function button(zh,en,cb,cls='secondary'){
  const b=el('button',zh,en,cls);
  b.type='button';b.onclick=cb;return b;
}
function modal(zh,en){
  const box=el('dialog'),header=el('div'),title=el('h2',zh,en),body=el('div'),status=el('p');
  header.className='section-head';
  title.id='production-title';box.setAttribute('aria-labelledby',title.id);
  box.className='production-modal';status.setAttribute('role','status');
  const close=()=>box.close();
  header.append(title,button('关闭','Close',close,'text-button'));
  box.append(header,status,body);
  box.onclose=()=>{
    for(const v of box.querySelectorAll('video,audio')){v.pause();v.removeAttribute('src');v.load();}
    box.remove();
  };
  document.body.append(box);box.showModal();
  async function run(fn){
    if(box.dataset.busy)return;
    box.dataset.busy='1';status.className='quiet';
    setText(status,()=>tr('正在处理…','Working…'));
    try{await fn();setText(status,'');}
    catch(e){status.className='error';setText(status,e.message);}
    finally{delete box.dataset.busy;}
  }
  return {body,box,close,run};
}
function label(zh,en,control){
  const wrap=el('label');wrap.append(el('span',zh,en),control);return wrap;
}
function field(zh,en){
  const input=el('input');input.maxLength=48;input.required=true;
  return [label(zh,en,input),input];
}
function check(zh,en,selected=false){
  const input=el('input'),wrap=el('label');input.type='checkbox';input.checked=selected;wrap.className='check';
  wrap.append(input,el('span',zh,en));return [wrap,input];
}
function openShelf({getData,apply,req,locked}){
  const {body,box,close,run}=modal('数字人库','Presenters'),draft=getData();
  const list=el('div'),form=el('details'),controls=el('div'),options=el('div'),nameRow=el('div');
  const [nameLabel,name]=field('人物名称','Presenter'),[lookLabel,look]=field('造型名称','Look name');
  const [archiveLabel,archive]=check('查看已归档造型','Show archived looks');
  const [motionLabel,motion]=check('附带当前动作参考视频','Include the current motion clip');
  const [useMotionLabel,useMotion]=check('应用造型的动作参考与首尾帧选项','Apply saved motion reference and tail-frame option');
  const [useGestureLabel,useGesture]=check('仅为尚未编排的空白片段设置惯用手势','Use the preferred gesture for empty, unplanned segments');
  const gesture=el('select');
  for(const [key,zh,en] of [['steady','自然演讲','Natural'],['emphasis','轻微强调','Emphasis'],['question','提问','Question'],['count','列举','Counting']]){
    const opt=el('option',zh,en);opt.value=key;gesture.append(opt);
  }
  nameRow.className='prod-fields';nameRow.append(nameLabel,lookLabel,label('惯用手势','Gesture',gesture));
  const create=button('保存为独立造型','Save as a new look',()=>run(async()=>{
    const row=await req('/api/presenters',{action:'add',name:name.value,look:look.value,
      anchor:draft.anchor,anchorApproved:draft.anchorApproved,consent:draft.consent,stage:draft.stage,
      method:draft.anchorApprovedMethod,position:draft.anchorApprovedPosition,shot:draft.anchorApprovedShot,
      voiceRef:draft.voiceRef,motionRef:motion.checked?draft.motionRef:'',motionSeconds:motion.checked?draft.motionRefSeconds:null,
      motion:gesture.value,tailAnchor:draft.tailAnchor});
    name.value=row.name;look.value='';form.open=false;archive.checked=false;await refresh();
  }),'primary');
  form.append(el('summary','保存当前已验收的定妆和音色','Save the current approved look and voice reference'),nameRow);
  if(draft.motionRef)form.append(motionLabel);
  if(!draft.consent||!draft.anchorApproved||!draft.anchor){
    create.disabled=true;form.append(el('p','请先在项目中确认授权并验收定妆照。','Confirm consent and approve the portrait first.'));
  }
  form.append(create);options.append(useMotionLabel,useGestureLabel,archiveLabel);
  controls.append(el('p','切换定妆不会重做已选音轨或视频。未保存音色的造型会清空音色参考。切换后请重新确认授权。','Existing audio and video are kept. A look without a voice clears the voice reference. Confirm consent again after switching.'));
  body.append(form,controls,options,list);
  async function select(row){
    if(locked())throw Error(t('project.busy'));
    if(!window.confirm(tr('将切换本项目的人物参考。已选的音轨不变，可能需要重新配音。继续？','Switch presenter references? Existing audio stays and may need a new recording.')))return;
    const item=await req('/api/presenters',{action:'select',id:row.id,rev:row.rev});
    if(!box.open||getData()!==draft||locked())return;
    if(useMotion.checked&&draft.motionRef!==item.motionRef&&draft.scenes.some(s=>s.performancePlan||s.actionPlan))
      throw Error(tr('已有动作编排，请取消应用动作参考，或先在项目中调整表演。','Existing performances would conflict. Uncheck the motion option or revise the performances first.'));
    const backup=structuredClone(draft);
    const aspect=anchorAspect(...String(item.size).split('×').map(Number));
    if(aspect&&aspect!=='4:3'){
      if(aspect!==frameAspect(projectFrameTarget(draft)))throw Error(t('frame.mismatch'));
      draft.nativeAspect=aspect;delete draft.wideCropTop;
    }else delete draft.nativeAspect;
    Object.assign(draft,{anchor:item.anchor,anchorApproved:true,anchorApprovedMethod:item.method,anchorApprovedPosition:item.position,
      anchorApprovedShot:item.shot,anchorSize:item.size,anchorTab:'existing',stage:item.stage,voiceRef:item.voiceRef,
      voiceVideo:'',voiceStart:0,consent:false});
    delete draft.verticalAnchorChecked;
    if(useMotion.checked)Object.assign(draft,{motionRef:item.motionRef,motionVideo:'',motionRefSeconds:item.motionSeconds,tailAnchor:item.tailAnchor});
    if(useGesture.checked)for(const s of draft.scenes){
      if(!s.text?.trim()&&!s.actionPlan&&!s.performancePlan&&!s.avatar&&!s.motionRef&&(!s.motion||s.motion==='steady'))s.motion=item.motion;
    }
    apply(backup);close();
  }
  async function refresh(){
    const {looks,damaged}=await req('/api/presenters');list.replaceChildren();list.className='prod-looks';
    if(damaged)list.append(el('p','部分造型无法读取，原文件已保留。','Some looks could not be loaded. Originals were preserved.'));
    for(const row of looks.filter(r=>r.archived===archive.checked)){
      const card=el('article'),img=el('img');img.src='/assets/'+encodeURIComponent(row.anchor);img.alt=row.look;img.loading='lazy';
      card.append(img,el('strong',row.name+' · '+row.look),el('small',row.size));
      if(row.voiceRef){const audio=el('audio');audio.src='/assets/'+encodeURIComponent(row.voiceRef);audio.preload='none';audio.controls=true;card.append(audio);}
      if(row.missing)card.append(el('small','缺少素材','Missing media'));
      const buttons=el('div');buttons.className='row';
      if(!row.archived){
        const choose=button('使用此造型','Use look',()=>run(()=>select(row)),'primary');
        choose.disabled=row.missing;buttons.append(choose);
      }
      buttons.append(button(row.archived?'恢复':'归档',row.archived?'Restore':'Archive',()=>run(async()=>{
        await req('/api/presenters',{action:'archive',id:row.id,rev:row.rev,archived:!row.archived});await refresh();
      }),'text-button'));
      card.append(buttons);list.append(card);
    }
    if(!list.childElementCount)list.append(el('p','暂无造型。','No looks yet.'));
    if(!looks.length)form.open=true;
  }
  archive.onchange=()=>run(refresh);void run(refresh);
}

const tips={
  consent:['未确认肖像和素材授权','Confirm consent'],archived:['项目已归档','Archived project'],deck:['演示文稿无法读取','Source deck unavailable'],
  recipe:['检查台词、画面或字幕设置','Review dialogue, visuals or captions'],text:['缺少台词','No script'],approve:['尚未采用音轨','Approve audio'],
  audio:['音轨不可读','Audio unreadable'],duration:['音轨不在 2–14.8 秒内','Audio must be 2–14.8 s'],
  source:['核对复用视频的分辨率、帧率或时长','Check reused clip size, FPS or length'],slide:['幻灯片与素材不匹配','Slide mismatch'],
  visual:['检查画面素材与动画时长','Check visual and animation duration'],anchor:['需要已验收且符合镜位的定妆照','Approve a portrait matching the selected camera'],
  graphicRuntime:['图解需要可用的本机浏览器和动效组件，请检查环境','Check the local browser and motion runtime required for charts'],
  center:['确认竖屏人物居中','Confirm portrait framing'],motion:['动作参考缺失','Missing motion clip'],space:['建议先腾出空间','Low disk space'],
  pose:['人物区域变化较大','Large central change'],background:['背景两侧变化较大','Background change'],
  cut:['图解切换，仅检查音频','Cutaway · audio only'],noVideo:['原片不可用，未比对画面','Video unavailable'],noAudio:['未测到音频','Audio unavailable'],
  gain:['音量变化明显','Audio level change'],pause:['检查停顿','Review pause']
};
const hint=code=>tr(...tips[code]);
function openReport({req,getData,projectsUI,jump,canPost}){
  const {body,run,box,close}=modal('生成前检查','Pre-production check');
  const plan=getData();
  void run(async()=>{
    const {deckWork,explainerDraft,...raw}=plan;
    const result=await req('/api/production/report',{projectId:projectsUI.record.id,plan:raw});
    if(!box.open||getData()!==plan)return;
    const {rows,problems,total,estimate,modelSamples,postSamples,reserveMiB,freeMiB}=result;
    const counts=kind=>rows.filter(r=>r.mode===kind).length;
    const summary=el('h3',()=>tr('新生成 '+counts('new')+' · 复用 '+counts('reuse')+' · 纯图解 '+counts('board'),
      counts('new')+' new · '+counts('reuse')+' reused · '+counts('board')+' graphics only'));
    const unknown=()=>tr('数据不足','Not enough data');
    body.append(summary,el('p',()=>[
      tr('预计成片 ','Video ')+(total?total.toFixed(1)+' s':unknown()),
      tr('预计制作 ','Production ')+(estimate?Math.ceil(estimate/60)+' min':unknown()),
      tr('建议预留 ','Reserve ')+(reserveMiB?reserveMiB+' MiB':unknown()),
      tr('可用 ','Free ')+(freeMiB!==null?(freeMiB/1024).toFixed(1)+' GiB':'—')].join(' · ')),
      el('p',()=>tr('按本机最近完成的任务估算：生成 '+modelSamples+' 条、合成 '+postSamples+' 条。未含排队、试音、重跑及外部模型缓存。仅检查素材与配方，节点和权重请用兼容性检查。',
        'History: '+modelSamples+' generation and '+postSamples+' render samples. Excludes queues, voice, retries and external caches. Run compatibility checks separately.')));
    if(result.budget){
      const {audioMissing,audioReview}=result.budget;
      body.append(el('p',()=>tr('缺音轨 '+audioMissing+' 段 · 需试听确认 '+audioReview+' 段。可自己配音，不一定需要生成。',
        audioMissing+' missing tracks · '+audioReview+' awaiting approval. You may supply your own recordings.')));
      const targets=rows.filter(r=>r.mode==='new'&&canPost?.(plan.scenes[r.index]));
      if(targets.length)body.append(el('p',()=>tr('以下片段有匹配原片，可试用「仅重做后期」减少生成人物的时间：',
        'These segments may reuse footage via Recompose. Check the originals first: ')+targets.map(r=>'#'+(r.index+1)).join(' · ')));
      const ids=result.requiredWorkflows;
      if(!ids?.length)body.append(el('p','本次不需要 H3 推理。','No H3 inference is needed for this export.'));
      else{
        const names=arr=>arr.map(k=>t('jobs.probe.'+k)).join(' · ');
        const status=el('p',()=>tr('本次需要：','Required: ')+names(ids));
        body.append(status,button('核对本次所需工作流','Check required workflows',()=>run(async()=>{
          const {assessGraphs}=await import('./work-check.js');
          const checks=await req('/api/preflight?scope=video');
          if(!box.open)return;
          const v=assessGraphs(checks,ids);
          status.className=v.compatible?'quiet':'error';
          setText(status,()=>[
            v.compatible?tr('节点与选项已匹配，仍需试片：','Matched; verify with a short take: ')+names(ids):'',
            v.unmet.length?tr('必须补齐：','Required but missing: ')+names(v.unmet):'',
            v.unknown.length?tr('未验证：','Not verified: ')+names(v.unknown):'',
            v.optional.length?tr('其他未通过项不影响本次导出：','Other checks not required: ')+names(v.optional):''
          ].filter(Boolean).join(' / '));
        })));
      }
    }
    for(const problem of problems)body.append(el('p',()=>hint(problem),undefined,'error'));
    for(const r of rows){
      const row=el('div');row.className='production-line';
      const key=String(r.index+1).padStart(2,'0');
      row.append(button('#'+key+' '+['新生成','复用','图解'][['new','reuse','board'].indexOf(r.mode)],'#'+key+' '+r.mode,()=>{
        if(getData()===plan){close();jump(r.index);}
      }),el('span',r.seconds?r.seconds.toFixed(2)+' s':'—'),el('span',()=>r.errors.length?r.errors.map(hint).join(' · '):
        r.fallback?tr('时长接近上限，使用首帧','Duration limit · start only'):tr('素材就绪','Ready'),undefined,r.errors.length?'error':'quiet'));
      body.append(row);
      if(r.mode==='new'&&!r.errors.length&&result.budget)body.append(el('small',()=>{
        const scene=plan.scenes[r.index];
        if(canPost?.(scene))return tr('只改图解、字幕或版式，可单独重做后期。','For visual or caption edits, try post-only.');
        if(scene.timelineTake)return tr('旧口播尚未核对或配方有变。检查原片、音轨、定妆与动作后再决定是否重做。','Check prior footage, audio, portrait and motion for changes before another take.');
        return tr('本段选择生成人物；已有对应口播可在画面素材中复用。','New presenter requested. Reuse matching footage in Visuals if available.');
      },undefined,'quiet'));
    }
  });
}
export function mountProductionTools(context){
  const mount=(id,b)=>document.getElementById(id).append(b);
  mount('presenters-mount',button('数字人库','Presenters',()=>openShelf(context)));
  mount('report-mount',button('检查素材与估算耗时','Check inputs & estimate',()=>openReport(context),'secondary block'));
}

export function compareTakes(row){
  return button('并排比较候选','Compare takes',()=>{
    const {body,box}=modal('片段 '+row.id+' · 候选比较','Segment '+row.id+' · Compare takes');
    const options=row.attempts.filter(a=>a.output),panes=el('div'),players=[],selectors=[];
    panes.className='prod-pair';
    const selected=options.find(take=>take.n===row.selected)||options[0];
    let linked=false,generation=0;
    const stop=()=>{generation++;linked=false;players.forEach(p=>p.pause());};
    box.addEventListener('close',stop);
    for(const take of [selected,options.findLast(v=>v!==selected)]){
      const side=el('div'),select=el('select'),player=el('video');
      player.playsInline=true;player.controls=true;player.preload='metadata';player.muted=players.length>0;
      players.push(player);selectors.push(select);
      for(const o of options){
        const option=el('option',()=>tr('候选 ','Take ')+o.n+(row.selected===o.n?tr(' · 已采用',' · Selected'):''));
        option.value=o.output;select.append(option);
      }
      select.onchange=()=>{
        stop();
        const other=players.indexOf(player)?0:1;
        if(selectors[other].value===select.value){
          // Swap rather than accidentally comparing the very same clip.
          selectors[other].value=player.getAttribute('src');players[other].src=selectors[other].value;
        }
        player.src=select.value;
      };
      select.value=take.output;player.src=take.output;
      side.append(label(players.length===1?'左侧':'右侧',players.length===1?'Left':'Right',select),player);
      panes.append(side);
    }
    const controls=el('div'),source=el('small'),error=el('p');controls.className='row';error.setAttribute('role','status');
    const audioState=()=>setText(source,()=>players[0].muted?
      (players[1].muted?tr('两侧静音','Both muted'):tr('声音：右侧','Audio: right')):tr('声音：左侧','Audio: left'));
    const align=(ref,other)=>{
      if(linked&&other.readyState&&!other.seeking&&Math.abs(other.currentTime-ref.currentTime)>2/24)
        other.currentTime=Math.min(ref.currentTime,other.duration);
    };
    players.forEach((p,i)=>{
      const other=players[1-i];
      p.onvolumechange=()=>{if(!p.muted)other.muted=true;audioState();};
      p.onseeking=()=>align(p,other);
      p.onratechange=()=>{if(linked&&other.playbackRate!==p.playbackRate)other.playbackRate=p.playbackRate;};
      p.onpause=p.onended=()=>{if(linked&&p.paused)stop();};
    });
    // While linked, correct accumulated decoder drift; never change the source files.
    players[0].ontimeupdate=()=>{if(!players.some(p=>p.seeking||p.paused))align(players[0],players[1]);};
    audioState();
    controls.append(button('同时从头播放','Play both from start',()=>{
      stop();const token=generation;setText(error,'');
      for(const p of players){p.currentTime=0;p.playbackRate=players[0].playbackRate;}
      linked=true;
      Promise.all(players.map(p=>p.play())).catch(()=>{
        if(token!==generation||!box.open)return;
        stop();setText(error,()=>tr('无法同时播放，请检查两侧素材。','Unable to start both takes. Check both clips.'));
      });
    },'primary'),button('全部暂停','Pause both',stop),button('切换声音','Switch audio',()=>{
      const left=players[0].muted;players[0].muted=!left;players[1].muted=left;audioState();
    }),source);
    body.append(panes,controls,error,el('p','此处仅比较，关闭后在原候选列表中采用。','Compare only. Close to select a take in the original list.'));
  });
}
export function seamReview(job,req){
  return button('检查接缝','Check cuts',()=>{
    const {box,body,run}=modal('接缝复核','Cut review');
    body.append(el('p','仅比较人物原片的中央与两侧亮度变化、音频电平和停顿。不是身份或口型识别，不会重生成。','Compares the center and edges of the original footage, audio levels and pauses. Does not judge identity or lip sync. No regeneration.'));
    void run(async()=>{
      const result=await req('/api/jobs/'+job.id+'/seams',{});
      if(!box.open)return;
      const player=el('video');player.controls=true;player.preload='metadata';player.src=result.output;
      let until=null;
      player.ontimeupdate=()=>{if(until!==null&&player.currentTime>=until){player.pause();until=null;}};
      body.append(player);
      for(const cut of result.cuts){
        const row=el('div');row.className='production-line';
        row.append(button(cut.from+' → '+cut.to,cut.from+' → '+cut.to,()=>{
          player.currentTime=Math.max(0,cut.at-1.3);until=cut.at+1.3;player.play().catch(()=>{});
        }),el('span',cut.at.toFixed(2)+' s'),el('span',()=>cut.flags.length?cut.flags.map(hint).join(' · '):tr('未见明显突变','No large change detected')));
        body.append(row);
      }
    });
  },'text-button');
}
