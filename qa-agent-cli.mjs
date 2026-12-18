import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {recommend,RELEASE_VERSION} from './dist/guide.js';
import {validate,toolsFor} from './agent-contract.mjs';
const run=(args,input='')=>spawnSync(process.execPath,['agent.mjs',...args],{cwd:import.meta.dirname,windowsHide:true,encoding:'utf8',input,timeout:12000});
test('localized CLI displays the public brand while preserving the installed Skill path',()=>{
 for(const lang of ['zh','en']){
  const result=run(['help','--language',lang]);
  assert.equal(result.status,0,result.stderr);
  const help=JSON.parse(result.stdout),brand=lang==='zh'?'布布 AI 数字人':'Bubu AI Avatar';
  assert(help.usage.includes(brand));
  assert.equal(help.version,RELEASE_VERSION);
  assert.equal(help.guide,'skills/avatar-studio/SKILL.md');
  assert(help.commands.find(t=>t.name==='avatar_start').description.includes(brand));
 }
});
test('four types, six modes, bilingual and format conflicts',()=>{
 for(const language of ['zh','en']){
  for(const [material,goal,type] of [['notes','explain','explainer'],['none','explain','explainer'],['script','talk','manuscript'],['clips','manual','free']]){
    const g=recommend({material,goal,language});
    assert.equal(g.type,type);assert.equal(/\p{Script=Han}/u.test(g.reason),language==='zh');
    validate('create',{...g.createDefaults,title:'Test',consent:false,anchorApproved:false});
  }
  for(const [goal,mode] of Object.entries({host:'presenter',split:'side-by-side',dynamic:'director',redesign:'studio',preserve:'slides'})){
    assert.equal(recommend({material:'deck',goal,language}).mode,mode);
  }
  const conflict=recommend({material:'notes',orientation:'portrait',goal:'explain',language});
  assert.equal(conflict.createDefaults,null);assert.equal(conflict.next,'confirm-format');
  assert.equal(recommend({material:'deck',orientation:'portrait',language}).mode,'vertical');
 }
});
test('new-video intake asks for a presenter first without implying authorization or suppressing format checks',()=>{
 const starts=[{}, {material:'notes',topic:'Tea'}, {material:'script',goal:'talk'},
   {material:'clips',goal:'manual'}, {material:'deck',orientation:'portrait'},
   ...['preserve','host','split','dynamic','redesign'].map(goal=>({material:'deck',goal}))];
 for(const ui of ['zh','en']){
   for(const input of starts){
     const g=recommend({...input,language:ui});
     assert.equal(g.next,'presenter');
     const known=recommend({...input,language:ui,presenter:true});
     assert.deepEqual(g.missing.slice(1),known.missing);
     assert.equal(known.next,known.missing[0]||'review');
     assert.deepEqual(known.createDefaults,g.createDefaults);
     assert.equal(known.createDefaults.consent,undefined);
     assert.equal(known.createDefaults.anchorApproved,undefined);
   }
   for(const presenter of [false,true]){
     const out=run(['guide','-'],JSON.stringify({ui,material:'deck',goal:'redesign',presenter}));
     assert.equal(out.status,0,out.stderr);
     const result=JSON.parse(out.stdout);
     assert.equal(result.next,presenter?'review':'presenter');
     if(presenter)assert.equal(result.portrait,undefined);
     else assert.match(result.portrait.question,ui==='zh'?/半身照.*已有数字人/u:/photo.*saved presenter/u);
   }
 }
});
test('CLI rejects unknown fields and accepts Unicode on stdin',()=>{
 const bad=run(['render','{"approval":true}']);assert.equal(bad.status,1);
 const good=run(['guide','-'],JSON.stringify({material:'none',topic:'关于设计',ui:'zh'}));
 assert.equal(good.status,0);assert.equal(JSON.parse(good.stdout).type,'explainer');
 assert.throws(()=>validate('render',{projectId:'p-'+'a'.repeat(24),rev:1,regenerate:'yes'}));
 assert.throws(()=>validate('create',{title:'test',type:'manuscript',consent:true,anchorApproved:true,scenes:[{text:'aa',prompt:'extra'}]}));
});
test('CLI and MCP: prefer final aspect ratios, preserve legacy guide responses, never substitute a conflicting format',()=>{
 const cli=input=>{
   const child=run(['guide','-'],JSON.stringify(input));
   assert.equal(child.status,0,child.stdout);
   return JSON.parse(child.stdout);
 };
 assert.equal(cli({material:'script'}).createDefaults.orientation,'wide');
 assert.equal(cli({material:'notes'}).createDefaults.orientation,'landscape');
 const old=cli({material:'script',orientation:'landscape'});
 assert.equal(old.createDefaults.orientation,'landscape');
 assert.equal(old.aspect,'4:3');
 for(const ui of ['zh','en']){
   const requests=[
     {ui,material:'script',orientation:'4:3'},
     {ui,material:'notes',orientation:'16:9'},
     {ui,material:'clips',orientation:'16:9'},
     {ui,material:'deck',orientation:'9:16'},
     {ui,material:'deck',orientation:'4:3'},
     {ui,material:'notes',orientation:'9:16'}
   ];
   const messages=[{method:'initialize'},{method:'tools/list'},...requests.map(args=>({
     method:'tools/call',params:{name:'avatar_guide',arguments:args}}))];
   const mcp=run(['mcp'],messages.map((msg,id)=>JSON.stringify({jsonrpc:'2.0',id,...msg})).join('\n')+'\n');
   assert.equal(mcp.status,0,mcp.stderr);
   const [,list,...results]=mcp.stdout.trim().split(/\r?\n/u).map(line=>JSON.parse(line).result);
   for(const name of ['avatar_guide','avatar_create']){
     const schema=list.tools.find(t=>t.name===name).inputSchema.properties.orientation;
     assert.deepEqual(new Set(schema.enum),new Set(['4:3','16:9','9:16','landscape','wide','portrait']));
   }
   assert.equal(results.length,requests.length);
   for(const [i,res] of results.entries()){
     const args=requests[i],g=JSON.parse(res.content[0].text);
     assert.equal(res.isError,false);
     assert.equal(g.missing[0],'presenter');
     assert.ok(g.portrait.question);
     if(i<4)assert.equal(g.next,'presenter');
     assert.equal(g.aspect,args.orientation);
     assert.ok(g.aspectLabel.startsWith(args.orientation));
     assert.equal(/\p{Script=Han}/u.test(g.aspectLabel),ui==='zh');
     if(i===1)assert.deepEqual(g,cli(args));
     if(i===3)assert.equal(g.mode,'vertical');
     if(i<4){
       assert.equal(g.createDefaults.orientation,args.orientation);
       validate('create',{...g.createDefaults,title:'Test',consent:true,anchorApproved:true});
     }else{
       assert.equal(g.next,'confirm-format');assert.equal(g.createDefaults,null);
       assert.match(g.notes[0],/16:9/u);
     }
   }
 }
});
test('MCP newline framing, bilingual schema, notifications and recovery',()=>{
 const messages=[
  {id:1,method:'initialize',params:{protocolVersion:'2025-06-18'}},
  {method:'notifications/initialized'},{id:2,method:'tools/list'},
  {id:3,method:'tools/call',params:{name:'avatar_guide',arguments:{goal:'anything'}}},
  {id:4,method:'tools/call',params:{name:'avatar_guide',arguments:{material:'deck',goal:'split'}}}
 ];
 const child=run(['mcp'],messages.map(m=>JSON.stringify({jsonrpc:'2.0',...m})).join('\n')+'\n');
 assert.equal(child.status,0);
 const out=child.stdout.trim().split(/\r?\n/).map(l=>JSON.parse(l));
 assert.deepEqual(out.map(r=>r.id),[1,2,3,4]);
 assert.equal(out[0].result.serverInfo.name,'avatar-studio');
 assert.equal(out[0].result.serverInfo.title,'Bubu AI Avatar');
 assert.equal(out[0].result.serverInfo.version,RELEASE_VERSION);
 assert.equal(out[1].result.tools.length,toolsFor().length);
 assert.equal(out[2].result.isError,true);
 assert.equal(JSON.parse(out[3].result.content[0].text).mode,'side-by-side');
});
