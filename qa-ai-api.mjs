import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogRows,endpoint,OFFICIAL,responseText} from './ai-api.mjs';
import {listDirectorModels,planPerformance,testDirector} from './openai-actions.mjs';
import {PERFORMANCE_SCHEMA} from './performance.mjs';

const key='qa-token-never-forward',model='vendor/voice-director:q4';
const api={provider:'api',baseUrl:'https://studio.example.invalid/proxy/v1',model,key};
const local={provider:'api',baseUrl:'http://127.0.0.1:1234/v1',model};
const beat={anchor:'两个数字',timing:'on_phrase',gaze:'none',face:'none',hand:'count_two',head:'none'};
const answer=JSON.stringify({beats:[beat]});
const chat=content=>({choices:[{message:{content},finish_reason:'stop'}]});
const output=content=>({output:[{type:'message',content:[{type:'output_text',text:content}]}]});
const errorId=id=>({uiId:'ai.'+id});

test('API boundaries: do not confuse hosted gateways with LM Studio or parse surrounding prose',()=>{
  assert.equal(endpoint({baseUrl:'https://example.test/api/v1'}).native,false);
  assert.equal(endpoint({baseUrl:'http://localhost:1234/api/v1/chat'}).native,true);
  assert.equal(responseText(chat('\n```json\n'+answer+'\n```\n')),answer);
  assert.notEqual(responseText(chat('Note: '+answer)),answer);
  assert.deepEqual(catalogRows([{id:'test-'+key}],{key}),[]);
});

// These tests never use the network, real tokens, an installed CLI or local project files.
function mock(...responses){
  const calls=[];
  const fetcher=async(url,options)=>{
    calls.push({url,...options,body:options.body&&JSON.parse(options.body)});
    const result=responses.shift();
    if(result instanceof Error)throw result;
    if(result===undefined)throw Error('Unexpected request');
    return result instanceof Response?result:Response.json(result);
  };
  return {calls,fetcher};
}

test('API discovery: one authenticated GET; return only sanitized text models and reported reasoning options',async()=>{
  const conn=mock({data:[
    {id:model,is_default:true,supported_reasoning_efforts:['low','high','high','unsupported'],default_reasoning_effort:'low',metadata:key},
    {id:model},{id:key},{id:'text-embedding-3-small'},{id:'dall-e-3'},{id:'private',type:'embedding'},
    {id:'bad id'},{id:'<script>'},null,{id:'unrecognized-model'},
  ]});
  const result=await listDirectorModels({...api,baseUrl:api.baseUrl+'/chat/completions/'},conn);
  assert.equal(conn.calls.length,1);
  const [call]=conn.calls;
  assert.equal(call.url,api.baseUrl+'/models');
  assert.equal(call.method,'GET');
  assert.equal(call.body,undefined);
  assert.equal(call.headers.Authorization,'Bearer '+key);
  assert.equal(call.cache,'no-store');
  assert.equal(call.redirect,'error');
  assert.equal(result.source,'api');
  assert.deepEqual(result.models,[
    {id:model,isDefault:true,confidence:'reported',efforts:['low','high'],defaultEffort:'low'},
    {id:'unrecognized-model',isDefault:false,confidence:'unknown',efforts:[]},
  ]);
  assert.ok(!JSON.stringify(result).includes(key));
});

test('API capabilities: explicit metadata beats family hints and unsupported defaults are not advertised',()=>{
  const [hint,disabled,reported,custom]=catalogRows([
    {id:'gpt-5.2'},{id:'gpt-5.2-mini',supports_reasoning:false},
    {id:'gpt-5.2-custom',supportedReasoningEfforts:[{reasoningEffort:'medium'},{id:'low'}],defaultReasoningEffort:'xhigh'},
    {id:'local-v2',capabilities:{reasoning:{allowed_options:['off','on'],default:'off'}}},
  ]);
  assert.equal(hint.confidence,'hint');
  assert.ok(hint.efforts.includes('low'));
  assert.equal(disabled.confidence,'reported');
  assert.deepEqual(disabled.efforts,[]);
  assert.deepEqual(reported.efforts,['medium','low']);
  assert.equal(reported.defaultEffort,undefined);
  assert.deepEqual(custom.efforts,['off','on']);
  assert.equal(custom.defaultEffort,'off');
});

test('Reject invalid URL, key, model, effort or protocol before any network call',async()=>{
  assert.equal(endpoint({key}).base,OFFICIAL);
  assert.equal(endpoint({baseUrl:'http://[::1]:1234'}).base,'http://[::1]:1234/v1');
  assert.equal(endpoint({baseUrl:'https://proxy.invalid/base/v1/responses'}).base,'https://proxy.invalid/base/v1');
  const conn=mock();
  for(const baseUrl of ['file:///local','http://remote.invalid','http://127.example.invalid','http://169.254.1.1',
    'https://name:password@proxy.invalid','https://proxy.invalid?key=secret','https://proxy.invalid/#secret',
    'https://proxy.invalid/a/../b','https://proxy.invalid/%2f', 'https://proxy.invalid/\\bad']){
    await assert.rejects(listDirectorModels({...api,baseUrl},conn),errorId('badUrl'));
  }
  for(const [overrides,id] of [
    [{baseUrl:OFFICIAL,key:''},'badKey'],[{key:'one\ntwo'},'badKey'],[{key:'a'.repeat(2049)},'badKey'],
    [{model:key},'badModel'],[{model:'invalid model'},'badModel'],[{model:''},'badModel'],
    [{apiProtocol:'unknown'},'badProtocol'],[{apiEffort:'unknown'},'badEffort'],
    [{apiProtocol:'lmstudio',apiEffort:'xhigh'},'badEffort'],
  ])await assert.rejects(testDirector({...api,...overrides},conn),errorId(id));
  assert.equal(conn.calls.length,0);
});

test('Local auto discovery uses the LM Studio model list on port 1234 without loading a model',async()=>{
  const conn=mock({models:[
    {key:model,type:'llm',loaded_instances:[{id:'loaded'}],capabilities:{reasoning:{allowed_options:['low','high'],default:'low'}}},
    {key:'another',type:'llm',loaded_instances:[]},{key:'vector',type:'embedding'},
  ]});
  const result=await listDirectorModels(local,conn);
  assert.deepEqual(conn.calls.map(c=>[c.method,c.url]),[['GET','http://127.0.0.1:1234/api/v1/models']]);
  assert.equal(conn.calls[0].headers.Authorization,undefined);
  assert.equal(result.source,'lmstudio');
  assert.deepEqual(result.models.map(m=>[m.id,m.loaded]),[[model,true],['another',false]]);
  assert.deepEqual(result.models[0].efforts,['low','high']);
  assert.equal(result.models[0].defaultEffort,'low');
});

test('Discovery falls back on an absent native route, not on a failed login or explicit native choice',async()=>{
  const conn=mock(new Response(null,{status:404}),{data:[{id:model}]});
  assert.equal((await listDirectorModels(local,conn)).source,'api');
  assert.deepEqual(conn.calls.map(c=>c.url),['http://127.0.0.1:1234/api/v1/models',local.baseUrl+'/models']);
  for(const [apiProtocol,status,id] of [['auto',401,'auth'],['auto',403,'forbidden'],['lmstudio',404,'missing']]){
    const refused=mock(new Response(null,{status}));
    await assert.rejects(listDirectorModels({...local,apiProtocol},refused),errorId(id));
    assert.equal(refused.calls.length,1);
  }
  await assert.rejects(listDirectorModels(api,mock({data:[]})),errorId('noModels'));
  await assert.rejects(listDirectorModels(api,mock({unexpected:[]})),errorId('invalidReply'));
});

test('Chat defaults to strict schema for a custom address and tests only the synthetic performance fixture',async()=>{
  const conn=mock(chat(answer));
  const result=await testDirector({...api,text:'private-dialogue',preference:'private-brief',audio:'private-audio',
    images:['private-image'],language:'en',hasVideo:true,codexModel:'private-model',codexEffort:'xhigh'},conn);
  assert.equal(result.ok,true);
  assert.equal(result.protocol,'chat');
  assert.equal(conn.calls.length,1);
  const [{body,url,headers,method,redirect,cache}]=conn.calls;
  assert.equal(url,api.baseUrl+'/chat/completions');
  assert.equal(headers.Authorization,'Bearer '+key);
  assert.equal(method,'POST');
  assert.equal(redirect,'error');
  assert.equal(cache,'no-store');
  assert.equal(body.model,model);
  assert.equal(body.reasoning_effort,undefined);
  assert.deepEqual(body.response_format,{type:'json_schema',json_schema:{name:'avatar_performance',strict:true,schema:PERFORMANCE_SCHEMA}});
  assert.deepEqual(body.messages.map(m=>m.role),['system','user']);
  assert.deepEqual(JSON.parse(body.messages[1].content),{text:'先看这两个数字，再比较它们的变化。',language:'zh',hasVideo:false});
  assert.doesNotMatch(JSON.stringify({result,body}),/private-|qa-token-never-forward|xhigh/u);
});

test('Compatibility mode embeds the schema in the prompt; real shot planning still validates returned beats',async()=>{
  const conn=mock(chat('```json\n'+answer+'\n```'));
  const config={...api,apiProtocol:'compat',apiEffort:'high',text:'注意这两个数字。',language:'zh'};
  const result=await planPerformance(config,conn);
  assert.deepEqual(result.plan.beats,[beat]);
  const [{body,url}]=conn.calls;
  assert.equal(url,api.baseUrl+'/chat/completions');
  assert.equal(body.reasoning_effort,'high');
  assert.equal(body.response_format,undefined);
  assert.ok(body.messages[0].content.includes(JSON.stringify(PERFORMANCE_SCHEMA)));
  assert.equal(JSON.parse(body.messages[1].content).text,config.text);
  await assert.rejects(planPerformance({...config,text:'没有这个锚点。'},mock(chat(answer))),/原句片段/u);
});

test('LM Studio native chat uses the origin-scoped endpoint and native reasoning parameter',async()=>{
  const conn=mock({output:[{type:'reasoning',content:'ignore'},{type:'message',content:answer}]});
  const result=await testDirector({...local,apiProtocol:'lmstudio',apiEffort:'on'},conn);
  assert.equal(result.protocol,'lmstudio');
  const [{url,body}]=conn.calls;
  assert.equal(url,'http://127.0.0.1:1234/api/v1/chat');
  assert.equal(body.reasoning,'on');
  assert.equal(body.store,false);
  assert.equal(body.reasoning_effort,undefined);
  assert.equal(body.model,model);
  assert.ok(body.system_prompt.includes(JSON.stringify(PERFORMANCE_SCHEMA)));
  assert.equal(JSON.parse(body.input).language,'zh');
});

test('Responses keeps strict output, honors explicit default/high and preserves legacy low only for old clients',async()=>{
  for(const [settings,expected] of [[{},'low'],[{apiEffort:'default'},undefined],[{apiEffort:'high'},'high']]){
    const conn=mock(output(answer));
    const result=await testDirector({provider:'api',key,...settings},conn);
    const [{url,body}]=conn.calls;
    assert.equal(url,OFFICIAL+'/responses');
    assert.equal(result.protocol,'responses');
    assert.deepEqual(body.reasoning,expected?{effort:expected}:undefined);
    assert.equal(body.store,false);
    assert.deepEqual(body.text.format,{type:'json_schema',name:'avatar_performance',strict:true,schema:PERFORMANCE_SCHEMA});
  }
  const conn=mock(output(answer));
  await testDirector({...api,apiProtocol:'responses',apiEffort:'medium'},conn);
  assert.equal(conn.calls[0].url,api.baseUrl+'/responses');
  assert.deepEqual(conn.calls[0].body.reasoning,{effort:'medium'});
});

test('Test connection rejects non-JSON, semantically illegal plans and malformed replies across protocols',async()=>{
  for(const bad of ['hello','{}',JSON.stringify({beats:[{...beat,anchor:'虚构台词'}]}),
    JSON.stringify({beats:[{...beat,hand:'count_three'}]}),JSON.stringify({beats:[beat,beat]})]){
    await assert.rejects(testDirector(api,mock(chat(bad))),errorId('invalidTest'));
  }
  for(const [data,id] of [
    [{status:'incomplete'},'incomplete'],[{choices:[{finish_reason:'length'}]},'incomplete'],
    [{stats:{stop_reason:'max_predicted_tokens'}},'incomplete'],[{choices:[{message:{refusal:'no'}}]},'refused'],
    [{output:[{type:'message',content:[{type:'refusal'}]}]},'refused'],[{output:[{type:'reasoning',content:answer}]},'invalidReply'],
  ])assert.throws(()=>responseText(data),errorId(id));
});

test('Bounded responses and stable errors: no redirects, upstream messages, addresses or credentials in errors',async()=>{
  const secret='upstream-detail '+key+' '+api.baseUrl;
  for(const [reply,id] of [
    [new Error(secret),'network'],[new DOMException(secret,'TimeoutError'),'timeout'],
    [new Response(secret),'invalidReply'],[new Response('x'.repeat(4*1024*1024+1)),'invalidReply'],
    ...[[302,'upstream'],[400,'incompatible'],[401,'auth'],[403,'forbidden'],[404,'missing'],[422,'incompatible'],[429,'limit'],[500,'upstream']]
      .map(([status,name])=>[new Response(secret,{status,headers:{location:'https://wrong.invalid/'}}),name]),
  ]){
    const conn=mock(reply);
    await assert.rejects(testDirector(api,conn),e=>{
      assert.equal(e.uiId,'ai.'+id);
      assert.doesNotMatch(e.message+' '+JSON.stringify(e),/upstream-detail|qa-token-never-forward|studio\.example|wrong\.invalid/u);
      return true;
    });
    assert.equal(conn.calls.length,1);
    assert.equal(conn.calls[0].redirect,'error');
  }
});
