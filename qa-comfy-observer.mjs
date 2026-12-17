import assert from 'node:assert/strict';
import test from 'node:test';
import {compute,videoGraph,imageGraph,ORIGIN} from './comfy.mjs';

const id='this-prompt',idle={queue_pending:[],queue_running:[]};
const file={filename:'take.mp4',type:'output'};
const success={[id]:{status:{status_str:'success',messages:[
  ['execution_start',{timestamp:1000}],['execution_success',{timestamp:4000}],
]},outputs:{92:{videos:[file]}}}};
const video=videoGraph({scene:{text:'进度测试。',motion:'steady'},image:'i.png',audio:'a.wav',length:56,prefix:'test'});

// No real sockets, queue, files or model. Only the HTTP script can finish a job.
function fixture(t,replies,{unsupported=false,broken=false}={}){
  const sockets=[],posts=[],original=globalThis.WebSocket;
  t.after(()=>{globalThis.WebSocket=original;});
  globalThis.WebSocket=unsupported?undefined:class{
    constructor(url){
      if(broken)throw Error('WS unavailable');
      this.url=new URL(url);
      this.closed=0;
      sockets.push(this);
    }
    emit(type,data){this.onmessage({data:JSON.stringify({type,data:{prompt_id:id,...data}})});}
    close(){this.closed++;}
  };
  t.mock.method(globalThis,'setTimeout',cb=>queueMicrotask(cb));
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    const [path,body]=replies.shift()||[];
    assert.equal(url,ORIGIN+path);
    assert.equal(options.method??'GET',path==='/prompt'?'POST':'GET');
    if(path==='/prompt')posts.push(JSON.parse(options.body));
    if(body instanceof Error)throw body;
    return Response.json(typeof body==='function'?body(sockets[0]):body);
  });
  t.after(()=>assert.equal(replies.length,0));
  return {sockets,posts};
}
const submitted=['/prompt',{prompt_id:id}],done=['/history/'+id,success];
test('video reports only the active sampler of the acknowledged prompt, without changing the graph',async t=>{
  const events=[],states=[],original=structuredClone(video);
  const {sockets,posts}=fixture(t,[
    ['/queue',{...idle,queue_running:[[0,'other']]}],['/queue',idle],
    ['/prompt',socket=>{
      socket.emit('executing',{node:'125'});
      socket.emit('progress',{node:'125',value:1,max:8});
      return {prompt_id:id};
    }],
    ['/history/'+id,{}],['/queue',{...idle,queue_pending:[[1,id]]}],
    ['/history/'+id,new TypeError('offline')],
    ['/history/'+id,{}],['/queue',{...idle,queue_running:[[1,id]]}],
    done,
  ]);
  const result=await compute(video,{
    onWait(){assert.equal(sockets.length,0);states.push('waiting');},
    onSubmit(prompt){assert.equal(prompt,id);states.push('submitted');},
    onSample:sample=>events.push(sample),
    onState(state){
      states.push(state);
      if(state!=='generating')return;
      const ws=sockets[0],progress=(value,extra={})=>ws.emit('progress',{node:'125',max:8,value,...extra});
      ws.onmessage({data:new Uint8Array([1])});
      ws.onmessage({data:'not json'});
      ws.emit('executing',{node:'125',prompt_id:'other'});
      progress(1);
      ws.emit('executing',{node:'125'});
      progress(1,{prompt_id:'other'});
      progress(1,{prompt_id:undefined});
      progress(1,{node:undefined});
      progress(1,{node:'122'});
      for(const value of [-1,9,2.5,'1',null])progress(value);
      for(const max of [0,-1,2,8.5,'8',Number.MAX_SAFE_INTEGER+1])progress(1,{max});
      assert.deepEqual(events,[]);
      progress(0);
      progress(3);
      progress(3);
      progress(2);
      ws.emit('executing',{node:'122',prompt_id:'other'});
      ws.emit('execution_error',{prompt_id:'other'});
      progress(8);
      ws.emit('executing',{node:'122'});
      progress(5);
      progress(6,{node:'122'});
      assert.deepEqual(events,[0,3,8].map(value=>({node:'125',value,max:8})).concat(null));
    },
  });
  assert.deepEqual(states,['waiting','submitted','queued','reconnect','generating']);
  assert.deepEqual(result,{id,file,seconds:3});
  assert.equal(sockets.length,1);
  const [ws]=sockets,client=ws.url.searchParams.get('clientId');
  assert(client);
  assert.equal(ws.url.href,ORIGIN.replace(/^http/u,'ws')+'/ws?clientId='+client);
  assert.deepEqual(posts,[{prompt:original,client_id:client}]);
  assert.deepEqual(video,original);
  assert.equal(ws.closed,1);
});

test('image sampler clears on disconnect; late events and callback failures cannot affect polling',async t=>{
  const events=[];
  const {sockets,posts}=fixture(t,[['/queue',idle],submitted,done]);
  const result=await compute(imageGraph({stage:'studio',photo:'test.png',prefix:'test'}),{
    onSubmit(){
      const [ws]=sockets;
      ws.emit('executing',{node:'6'});
      ws.emit('progress',{node:'6',value:1,max:6});
      ws.onerror();
      ws.onclose();
      ws.emit('progress',{node:'6',value:2,max:6});
      assert.deepEqual(events,[{node:'6',value:1,max:6},null]);
    },
    onSample(sample){events.push(sample);throw Error('display failed');},
  });
  assert.deepEqual(result,{id,file,seconds:3});
  assert.equal(posts.length,1);
  assert.equal(sockets[0].closed,1);
});

test('WebSocket success cannot override an error in history or cause a retry',async t=>{
  const {sockets,posts}=fixture(t,[['/queue',idle],submitted,
    ['/history/'+id,{[id]:{status:{status_str:'error'}}}]]);
  await assert.rejects(compute(video,{
    onSample(){},
    onSubmit(){sockets[0].emit('execution_success',{});},
  }),error=>error.failedPrompt===id);
  assert.equal(posts.length,1);
  assert.equal(sockets[0].closed,1);
});

test('a failed submission closes its observer without another POST',async t=>{
  const {sockets,posts}=fixture(t,[['/queue',idle],['/prompt',new TypeError('offline')]]);
  await assert.rejects(compute(video,{onSample(){}}),/offline/u);
  assert.equal(sockets[0].closed,1);
  assert.equal(posts.length,1);
});

for(const mode of ['unsupported','broken','disabled','resume']){
  test('HTTP-only polling: '+mode,async t=>{
    const resume=mode==='resume',events=[];
    const {sockets,posts}=fixture(t,resume?[done]:[['/queue',idle],submitted,done],{[mode]:true});
    const result=await compute(video,{existing:resume?id:'',onSample:mode==='disabled'?undefined:s=>events.push(s)});
    assert.deepEqual(result,{id,file,seconds:3});
    assert.equal(posts.length,resume?0:1);
    assert.equal(sockets.length,0);
    assert.deepEqual(events,[]);
  });
}
