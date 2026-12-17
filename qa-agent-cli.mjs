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
test('CLI rejects unknown fields and accepts Unicode on stdin',()=>{
 const bad=run(['render','{"approval":true}']);assert.equal(bad.status,1);
 const good=run(['guide','-'],JSON.stringify({material:'none',topic:'关于设计',ui:'zh'}));
 assert.equal(good.status,0);assert.equal(JSON.parse(good.stdout).type,'explainer');
 assert.throws(()=>validate('render',{projectId:'p-'+'a'.repeat(24),rev:1,regenerate:'yes'}));
 assert.throws(()=>validate('create',{title:'test',type:'manuscript',consent:true,anchorApproved:true,scenes:[{text:'aa',prompt:'extra'}]}));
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
