import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {codexCatalog,codexModelArgs} from './codex-catalog.mjs';

test('Codex model and reasoning are independent, explicit and cannot inject switches or TOML',()=>{
  assert.deepEqual(codexModelArgs(),[]);
  assert.deepEqual(codexModelArgs('gpt-6.2-sol'),['--model','gpt-6.2-sol']);
  assert.deepEqual(codexModelArgs('','high'),['-c','model_reasoning_effort="high"']);
  assert.deepEqual(codexModelArgs('gpt-6.3-astra','max'),
    ['--model','gpt-6.3-astra','-c','model_reasoning_effort="max"']);
  for(const model of ['--help','x\n-y',null,{},'x y','a'.repeat(129)])assert.throws(()=>codexModelArgs(model));
  for(const effort of ['HIGH','low"\nsandbox="other',true,'',null,{}])assert.throws(()=>codexModelArgs('',effort),/只支持/u);
});

function fixture(pages){
  const requests=[];
  function launch(bin,args,opts){
    assert.equal(opts.shell,false);
    assert.equal(opts.stdio[2],'ignore');
    assert.equal(args[args.indexOf('--listen')+1],'stdio://');
    assert.ok(args.includes('--no-daemon'));
    const child=new EventEmitter();
    child.stdout=new PassThrough();
    child.kill=()=>{child.stdout.end();child.emit('close',1);};
    child.stdin=new Writable({
      write(chunk,encoding,done){
        const msg=JSON.parse(chunk);
        requests.push(msg);
        if(msg.id)queueMicrotask(()=>{
          child.stdout.write('{"method":"unrelated"}\n');
          const reply=msg.id===1?{result:{codexHome:'private-path'}}:pages.shift();
          child.stdout.write(JSON.stringify({id:msg.id,...reply})+'\n');
        });
        done();
      },
      final(done){child.stdout.end();done();queueMicrotask(()=>child.emit('close',0));},
    });
    return child;
  }
  return {launch,requests,resolveBin:async()=>'fixture-cli'};
}

test('Codex stdio catalog paginates and exposes only visible executable model IDs and supported efforts',async()=>{
  const calls=fixture([
    {result:{nextCursor:'next',data:[
      {id:'hidden',hidden:true},{id:'--switch'},{id:'alias',model:'gpt-real',description:'private',
        supportedReasoningEfforts:[{reasoningEffort:'low'},'low','ultra','persistent','unknown'],
        defaultReasoningEffort:'low',isDefault:true},
    ]}},
    {result:{data:[{model:'gpt-real'},{id:'gpt-b',defaultReasoningEffort:'unknown'}]}},
  ]);
  const result=await codexCatalog(calls);
  assert.deepEqual(calls.requests.map(r=>r.method),['initialize','initialized','model/list','model/list']);
  assert.equal(calls.requests.at(-1).params.cursor,'next');
  assert.deepEqual(result,{source:'cli',models:[
    {id:'gpt-real',efforts:['low','ultra','persistent'],defaultEffort:'low',isDefault:true},
    {id:'gpt-b',efforts:[],isDefault:false},
  ]});
});

test('Codex catalog errors and empty results never echo CLI details',async()=>{
  for(const page of [{error:{message:'private'}},{result:{}},{result:{data:[]}}]){
    await assert.rejects(codexCatalog(fixture([page])),e=>/Codex CLI/u.test(e.message)&&!e.message.includes('private'));
  }
});
