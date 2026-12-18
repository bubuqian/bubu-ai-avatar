import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {VISUAL_TEMPLATES,FOLIO_STYLE,PRESENTATION_MODES} from './dist/presentation-options.js';
import {BACKDROPS} from './dist/backdrops.js';
import {settingsFromDraft} from './dist/show-ui.js';
import {episodeInput,showSettings} from './show-shelf.mjs';
import {normalizePlan,PROFILE,sha} from './profile.mjs';
import {pipeline} from './agent-pipeline.mjs';
import {validate} from './agent-contract.mjs';

const ids=VISUAL_TEMPLATES.map(t=>t.id);
const create={title:'Demo',type:'explainer',consent:true,anchorApproved:true,language:'en',
  anchorAsset:'a-1234567890abcdef.png',scenes:[{text:'The short route starts here.',kind:'board',title:'Route'}]};
// A zero port makes even constructing a client fail: discovery must be entirely local.
function run(args,input,status=0,prelude){
  const options=prelude?['--import','data:text/javascript,'+encodeURIComponent(prelude)]:[];
  const env={...process.env,AVATAR_STUDIO_DATA:import.meta.dirname,AVATAR_STUDIO_PORT:prelude?'1':'0'};
  const child=spawnSync(process.execPath,[...options,'agent.mjs',...args],{cwd:import.meta.dirname,windowsHide:true,
    env,input,encoding:'utf8',timeout:15000,maxBuffer:4*1024*1024});
  assert.equal(child.status,status,child.stderr||child.stdout);
  return child.stdout.trim().split(/\r?\n/u).map(line=>JSON.parse(line));
}
const cli=(cmd,input,status)=>run([cmd,'-'],JSON.stringify(input),status)[0];
const sample=variant=>readFileSync(new URL('./visual-templates/'+variant,import.meta.url),'utf8');
test('CLI: offline bilingual discovery, source study and handoff to create',()=>{
  assert.equal(ids.length,22);
  for(const ui of ['zh','en']){
    const {templates,themeScopes,themeUsage,presentationModes}=cli('templates',{ui});
    assert.deepEqual(themeScopes,['show','graphics']);
    assert.deepEqual(presentationModes,Object.keys(PRESENTATION_MODES));
    assert.match(themeUsage,ui==='zh'?/不重绘原页/u:/without redrawing slides/u);
    assert.deepEqual(templates.map(t=>t.id),ids);
    for(const [i,t] of templates.entries()){
      assert.equal(t.name,VISUAL_TEMPLATES[i][ui]);
      assert.equal(t.guide,VISUAL_TEMPLATES[i][ui+'Guide']);
      assert.equal(t.html,undefined);
    }
    const graphicStyle='glass-v1',themeScope='graphics',selection=cli('guide',{ui,material:'deck',goal:'redesign',graphicStyle,themeScope});
    assert.equal(selection.createDefaults.graphicStyle,graphicStyle);
    assert.equal(selection.styleChoice,undefined);
    assert.equal(selection.createDefaults.themeScope,themeScope);
    const guide=cli('creative_guide',{ui,type:selection.director.type,graphicStyle:selection.director.graphicStyle,themeScope:selection.director.themeScope});
    assert.equal(guide.graphicStyle,graphicStyle);
    assert.equal(guide.themeScope,themeScope);
    assert.equal(guide.workflow[0],'templates');
    const art=cli(guide.template.command,guide.template.input);
    assert.equal(art.html,sample(guide.template.defaultVariant));
    assert.equal(art.apply.graphicStyle,graphicStyle);
    assert.equal(art.template.name,guide.template.name);
  }
  assert.equal(cli('guide',{material:'notes'}).createDefaults.graphicStyle,FOLIO_STYLE);
  assert.equal(cli('guide',{material:'script'}).createDefaults.graphicStyle,undefined);
  assert.equal(cli('guide',{material:'deck',goal:'split',themeScope:'show'}).createDefaults.themeScope,'show');
  assert.match(cli('guide',{material:'script',themeScope:'show'},1).error,/themeScope/u);
  assert.match(cli('create',{...create,type:'free',themeScope:'graphics'},1).error,/themeScope/u);
  assert.match(cli('create',{...create,themeScope:'bad'},1).error,/themeScope/u);
  assert.match(cli('create',{...create,graphicStyle:'unknown'},1).error,/graphicStyle/u);
  assert.match(cli('create',{...create,type:'manuscript',graphicStyle:'glass-v1'},1).error,/graphicStyle/u);
});

function mcp(calls,prelude){
  const messages=[{method:'initialize',params:{protocolVersion:'2025-06-18'}},{method:'tools/list'},
    ...calls.map(([name,args])=>({method:'tools/call',params:{name:'avatar_'+name,arguments:args}}))];
  const lines=messages.map((m,id)=>JSON.stringify({...m,jsonrpc:'2.0',id})).join('\n');
  const [init,list,...responses]=run(['mcp'],lines+'\n',0,prelude);
  assert.match(init.result.instructions,/avatar_templates/u);
  assert.equal(responses.length,calls.length);
  const tool=name=>list.result.tools.find(t=>t.name==='avatar_'+name);
  assert.equal(tool('templates').annotations.readOnlyHint,true);
  assert.equal(tool('templates').annotations.openWorldHint,false);
  assert.deepEqual(tool('templates').inputSchema.properties.id.enum,ids);
  assert.equal(tool('templates').inputSchema.properties.gallery.type,'boolean');
  assert.equal(tool('backdrops').annotations.readOnlyHint,true);
  assert.equal(tool('backdrops').annotations.openWorldHint,false);
  assert.deepEqual(tool('portrait').inputSchema.properties.backdropId.enum,BACKDROPS.map(b=>b.id));
  for(const cmd of ['create','guide','creative_guide']){
    assert.deepEqual(tool(cmd).inputSchema.properties.graphicStyle.enum,ids);
    assert.deepEqual(tool(cmd).inputSchema.properties.themeScope.enum,['show','graphics']);
  }
  return responses.map(({id,result},i)=>{
    assert.equal(id,i+2);
    assert.equal(result.isError,calls[i][2]===true,result.content[0].text);
    const answer=JSON.parse(result.content[0].text);
    if(calls[i][0]==='templates'&&calls[i][1].gallery===true&&!result.isError){
      assert.equal(result.content.length,answer.gallery.length+1);
      for(const [n,{file}] of answer.gallery.entries()){
        const image=result.content[n+1];
        assert.equal(image.type,'image');
        assert.equal(image.mimeType,'image/jpeg');
        assert.ok(Buffer.from(image.data,'base64').equals(readFileSync(file)));
      }
    }else assert.equal(result.content.length,1);
    return answer;
  });
}
test('Offline gallery is opt-in, bilingual and complete, preserving non-contiguous printed numbers',()=>{
  for(const ui of ['zh','en']){
    const [choice]=mcp([['guide',{ui,material:'notes'}]]);
    const {command,input}=choice.styleChoice.gallery;
    assert.equal(command,'templates');
    assert.deepEqual(input,{ui,gallery:true});
    const [gallery]=mcp([[command,input],['templates',{...input,id:ids[0]},true],
      ['templates',{...input,source:true},true],['templates',{...input,gallery:'true'},true]]);
    assert.deepEqual(gallery,cli(command,input));
    assert.deepEqual(gallery.templates,VISUAL_TEMPLATES.map(t=>({id:t.id,number:t.number,name:t[ui]})));
    assert.deepEqual(gallery.gallery.flatMap(p=>p.numbers),VISUAL_TEMPLATES.map(t=>t.number));
    assert.equal(gallery.gallery.length,2);
    for(const {file,page} of gallery.gallery){
      assert.ok(file.endsWith('gallery-'+ui+'-'+page+'.jpg'));
      const data=readFileSync(file);
      assert.equal(data.readUInt16BE(0),0xffd8);
      assert.equal(data.readUInt16BE(data.length-2),0xffd9);
      assert.ok(data.length>10000&&data.length<1024*1024);
    }
  }
});
test('Offer styles only to eligible projects and bind the portrait request to the chosen format',()=>{
  const cases=[{material:'notes'},...['preserve','host','split','dynamic','redesign'].map(goal=>({material:'deck',goal})),
    {material:'deck',orientation:'9:16'},{material:'script'}, {material:'script',orientation:'4:3'},
    {material:'script',orientation:'9:16'},{material:'clips'},{material:'notes',orientation:'9:16'}];
  const guides=mcp(cases.map(input=>['guide',input]));
  assert.deepEqual(guides.filter(g=>g.type==='presentation').map(g=>g.mode).sort(),Object.keys(PRESENTATION_MODES).sort());
  for(const [i,g] of guides.entries()){
    if(g.next==='confirm-format'){
      assert.equal(g.styleChoice,undefined);
      assert.equal(g.portraitDefaults,undefined);
      continue;
    }
    if(['presentation','explainer'].includes(g.type)){
      assert.deepEqual(g.styleChoice.options,['auto','gallery','custom']);
      assert.equal(g.styleChoice.default,'auto');
    }else assert.equal(g.styleChoice,undefined);
    const {type,mode}=g.createDefaults;
    assert.deepEqual(g.portraitDefaults,{type,...(mode?{mode}:{}),orientation:cases[i].orientation||'16:9'});
    const photo={...g.portraitDefaults,photo:'original.png',consent:true,backdropId:'creator'};
    validate('portrait',photo);
    validate('extend_portrait',{...photo,needsBody:true,editor:'local-only',redrawApproved:true});
  }
});
test('CLI and MCP: discover the local cutout route and all backgrounds offline, reject mixed sources before connecting',()=>{
  const args={photo:'portrait.png',consent:true,backdropId:'study'};
  const invalid=[{...args,background:'custom.png'},{...args,stage:'green'},{...args,backdropId:'../study'},
    {...args,backdropId:'desk',deskY:0.6},{...args,backdropId:'creator',autoMic:true}];
  for(const ui of ['zh','en']){
    const [library,guide,...errors]=mcp([['backdrops',{ui}],['guide',{ui,material:'notes'}],
      ...invalid.map(v=>['portrait',{...v,ui},true])]);
    assert.deepEqual(library,cli('backdrops',{ui}));
    assert.deepEqual(library.backdrops.map(b=>b.id),['study','tech','news','desk','reading','creator']);
    assert.deepEqual(library.backdrops,BACKDROPS.map(b=>({id:b.id,name:b[ui],hint:b[ui+'Hint'],
      deskForeground:['desk','reading'].includes(b.id),autoMic:b.id==='creator'})));
    assert.deepEqual(guide.portrait,library.portrait);
    assert.equal(guide.portrait.method,'cutout');
    assert.equal(guide.portrait.requiresH3Image,false);
    assert.ok(guide.portrait.policy.every(s=>/\p{Script=Han}/u.test(s)===(ui==='zh')));
    assert.ok(guide.portrait.policy.some(s=>s.includes('creator')&&s.includes('autoMic:true')&&
      (ui==='zh'?s.includes('嘴位'):s.includes('mouth position'))));
    assert.match(errors[0].error,/backdropId/u);
    assert.match(errors[1].error,/studio/u);
    assert.match(errors[2].error,/backdropId/u);
    assert.match(errors[3].error,/deskY/u);
    assert.match(errors[4].error,/autoMic/u);
  }
});
test('MCP: list each style and read only its actual bundled HTML variants; recover from bad inputs',()=>{
  const id='glass-v1';
  const invalid=[{source:true},{variant:'11-mint.html'},{id,source:'yes'},{id,source:true,variant:'../agent.mjs'},
    {id,source:true,variant:'01-folio.html'},{id:'constructor'},{id,source:true,path:'sample.html'}];
  const replies=mcp([...invalid.map(args=>['templates',args,true]),['create',{...create,graphicStyle:'bad'},true],
    ['creative_guide',{type:'presentation',graphicStyle:'neon-v1'}],...ids.map(id=>['templates',{id}])]);
  const [guide,...details]=replies.slice(invalid.length+1);
  assert.equal(guide.template.input.id,'neon-v1');
  assert.equal(guide.themeScope,'show');
  const requests=details.flatMap(({template,html,variants},i)=>{
    assert.equal(template.id,ids[i]);
    assert.equal(html,undefined);
    assert.ok(variants.includes(template.defaultVariant));
    return variants.map(variant=>['templates',{id:template.id,variant,source:true}]);
  });
  assert.ok(requests.length>ids.length);
  for(const [i,result] of mcp(requests).entries()){
    const {id,variant}=requests[i][1];
    assert.equal(result.template.id,id);
    assert.equal(result.variant,variant);
    assert.match(variant,/^[\w-]+\.html$/u);
    assert.equal(result.html,sample(variant));
  }
});

test('MCP: negotiate templates and packaging independently before uploading any media',()=>{
  function stub(identity){
    const scopes=[];
    let checks=0;
    process.on('exit',()=>{
      const expected=2+(identity.visualTemplates?1:0)+(identity.themePackaging?2:0);
      if(checks!==expected||scopes.length!==expected||!identity.themePackaging&&scopes.some(s=>s!==undefined))process.exitCode=1;
    });
    globalThis.fetch=async(url,options)=>{
      switch(new URL(url).pathname){
        case '/api/agent/identity':return Response.json(identity);
        case '/api/anchor/check':checks++;return Response.json({width:1024,height:768});
        case '/api/projects':{
          const body=JSON.parse(options.body);
          scopes.push(body.draft.themeScope);
          return Response.json({...body,id:'p-'+'e'.repeat(24),rev:1});
        }
        default:throw Error('Unexpected request');
      }
    };
  }
  const studio=fileURLToPath(new URL('.',import.meta.url));
  for(const [visualTemplates,themePackaging,deskRig] of [[undefined,undefined],[1,undefined],[1,1],[1,1,1]]){
    const identity={protocol:1,profile:PROFILE.id,instance:sha(studio+'\n'+import.meta.dirname),visualTemplates,themePackaging,
      backdrops:themePackaging?1:undefined,deskRig,nativePortrait:deskRig};
    const prelude='('+stub.toString()+')('+JSON.stringify(identity)+');';
    const [server,old,fresh,graphics,zh,en]=mcp([['capabilities',{}],['create',{...create,graphicStyle:'editorial-v1'}],
      ['create',{...create,graphicStyle:'neon-v1'},!visualTemplates],['create',{...create,themeScope:'graphics'}],
      ...['zh','en'].map(ui=>['create',{...create,ui,themeScope:'show'},!themePackaging])],prelude);
    assert.equal(server.visualTemplates,visualTemplates??0);
    assert.equal(server.themePackaging,themePackaging??0);
    assert.equal(server.backdrops.count,BACKDROPS.length);
    assert.equal(server.backdrops.serverReady,identity.backdrops===1);
    assert.equal(server.backdrops.deskRig,deskRig??0);
    assert.equal(server.nativePortrait,identity.nativePortrait??0);
    assert.equal(server.templates.gallery,true);
    assert.deepEqual(server.templates.themeScopes,themePackaging?['show','graphics']:['graphics']);
    assert.equal(server.templates.count,ids.length);
    assert.equal(old.graphicStyle,'editorial-v1');
    assert.equal(old.themeScope,themePackaging?'show':'graphics');
    assert.equal(server.templates.defaultThemeScope,old.themeScope);
    assert.equal(graphics.themeScope,'graphics');
    if(themePackaging){
      assert.equal(zh.themeScope,'show');
      assert.equal(en.themeScope,'show');
    }else{
      assert.match(zh.error,/整片主题.*尚未上传素材/u);
      assert.match(en.error,/whole-video themes.*No media uploaded/u);
    }
    if(visualTemplates)assert.equal(fresh.graphicStyle,'neon-v1');
    else assert.match(fresh.error,/Restart Studio when idle/u);
  }
});

test('project pipeline: selected graphics survive planning, inspect and the two-step deck import',async()=>{
  const projectId='p-'+'f'.repeat(24),route='projects/'+projectId;
  const deck={id:'deck-'+'1'.repeat(20),pages:[{n:1,title:'Route',text:create.scenes[0].text,asset:create.anchorAsset}]};
  let project;
  const ctx={lang:'en',themePackaging:()=>1,deck:async()=>deck,api:async(path,body)=>{
    if(path==='anchor/check')return {width:1024,height:768};
    if(path==='projects')project={id:projectId,rev:1,...body};
    else if(path===route&&body)project={...project,rev:project.rev+1,draft:body.draft};
    else if(path.startsWith('presentation/'))return deck;
    else if(path.startsWith('progress?'))return {tasks:[]};
    else if(path==='director/brief')return {briefId:'fixture'};
    else assert.equal(path,route);
    return structuredClone(project);
  }};
  const act=(cmd,args)=>pipeline(cmd,args,ctx);
  await assert.rejects(act('create',{...create,graphicStyle:'unknown'}),/graphicStyle/u);
  await assert.rejects(act('create',{...create,type:'free',graphicStyle:FOLIO_STYLE}),/graphicStyle/u);
  assert.equal(project,undefined);
  for(const graphicStyle of ids){
    const state=await act('create',{...create,graphicStyle});
    assert.equal(state.graphicStyle,graphicStyle);
    assert.equal(state.themeScope,'show');
    assert.equal(normalizePlan(project.draft).graphicStyle,graphicStyle);
    assert.equal(normalizePlan(project.draft).themeScope,'show');
    for(const cmd of ['inspect','next_step','scene_brief']){
      const result=await act(cmd,{projectId,rev:state.rev,scene:1});
      assert.equal(result.graphicStyle,graphicStyle);
      assert.equal(result.themeScope,'show');
    }
  }
  await assert.rejects(pipeline('render',{projectId,rev:project.rev},{...ctx,themePackaging:()=>0}),/Restart Studio/u);
  assert.equal((await act('create',{...create,themeScope:'graphics'})).themeScope,'graphics');
  assert.equal(project.draft.themeScope,'graphics');
  assert.equal(normalizePlan(project.draft).themeScope,undefined);
  assert.equal((await act('create',create)).graphicStyle,FOLIO_STYLE);
  delete project.draft.themeScope;
  assert.equal((await act('inspect',{projectId})).themeScope,'graphics');
  assert.equal(project.draft.themeScope,undefined);
  delete project.draft.graphicStyle; // Old projects used legacy rendering.
  assert.equal(Object.hasOwn(await act('inspect',{projectId}),'graphicStyle'),false);
  const graphicStyle='neon-v1';
  for(const mode of Object.keys(PRESENTATION_MODES)){
    const state=await act('create',{...create,scenes:undefined,type:'presentation',mode,deck:'lesson.html',graphicStyle,centered:true});
    assert.equal(state.next,'apply');
    assert.equal(state.graphicStyle,graphicStyle);
    assert.equal(state.themeScope,'show');
    const scene={text:create.scenes[0].text,page:1,quote:'short route'};
    if(mode==='studio')scene.graphic={kind:'card',title:'Route'};
    const applied=await act('apply',{projectId,rev:state.rev,scenes:[scene]});
    assert.equal(applied.graphicStyle,graphicStyle);
    assert.equal(applied.themeScope,'show');
    assert.equal(normalizePlan(project.draft).graphicStyle,graphicStyle);
    assert.equal(normalizePlan(project.draft).themeScope,'show');
    if(mode==='side-by-side'){
      const job={id:'j-'+'d'.repeat(16),kind:'full',projectId,status:'done',output:'final.mp4'};
      const s=project.draft.scenes[0];
      s.audio='a-0123456789abcdef.wav';
      s.audioApproval={asset:s.audio,text:s.text,language:s.language};
      s.timelineTake={id:job.id,scene:'01'};
      const plan=normalizePlan({...project.draft,voiceApproved:true});
      plan.scenes[0].pageHeading=deck.pages[0].title;
      const report=()=>pipeline('report',{projectId,rev:applied.rev},{...ctx,snapshot:async()=>({projectId,plan}),
        api:async path=>path==='production/report'?{rows:[{mode:'new',errors:[]}],problems:[]}:
          path.startsWith('jobs?')?{items:[job],total:1}:ctx.api(path)});
      assert.equal((await report()).reused,true);
      assert.equal(s.pageHeading,undefined);
      project.draft.themeScope='graphics';
      assert.notEqual((await report()).reused,true);
    }
  }
});

test('series settings: preserve style and scope together, inherit or explicitly override on agent creation',()=>{
  const name='Weekly',graphicStyle='glass-v1';
  for(const type of ['explainer','presentation']){
    const old=showSettings({name,type});
    assert.equal(old.themeScope,'graphics');
    assert.equal(episodeInput(old,{type}).themeScope,'graphics');
    for(const themeScope of ['show','graphics']){
      const draft={graphicStyle,themeScope};
      const saved=showSettings({...settingsFromDraft(type,draft,[]),name});
      const update=showSettings({name,type},saved);
      assert.equal(update.graphicStyle,graphicStyle);
      assert.equal(update.themeScope,themeScope);
      const inherited=episodeInput(update,{type});
      assert.equal(inherited.graphicStyle,graphicStyle);
      assert.equal(inherited.themeScope,themeScope);
      const override=episodeInput(update,{type,graphicStyle:FOLIO_STYLE,themeScope:'graphics'});
      assert.equal(override.graphicStyle,FOLIO_STYLE);
      assert.equal(override.themeScope,'graphics');
    }
    assert.throws(()=>showSettings({name,type,graphicStyle:'unknown'}),{uiId:'shows.invalid'});
    assert.throws(()=>showSettings({name,type,themeScope:'invalid'}),{uiId:'shows.invalid'});
    assert.equal(settingsFromDraft(type,{graphicStyle},[]).themeScope,'graphics');
  }
});
