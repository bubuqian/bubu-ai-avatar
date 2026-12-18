import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import {basename,dirname,join} from 'node:path';
import test from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {PROFILE} from './profile.mjs';
import {streamVoiceBatch} from './voice-progress.mjs';

const items=[{id:'01'},{id:'03'}];
const worker=String.raw`
  const send=(scene,model_reused)=>console.log('AVATAR_VOICE_RESULT:'+JSON.stringify({
    scene,report:{model_reused,load_seconds:model_reused?0:1,synth_seconds:2}
  }));
  console.log('runtime diagnostics');
  console.log('AVATAR_VOICE_PHASE:load');
  console.log('AVATAR_VOICE_PHASE:synth');
  console.log('AVATAR_VOICE_PHASE:save');
  send('01',false);
  process.stdin.once('data',data=>{
    if(String(data)!=='+')process.exit(3);
    console.log('AVATAR_VOICE_PHASE:synth');
    console.log('AVATAR_VOICE_PHASE:save');
    send('03',true);
    process.exit(0);
  });
`;
const run=(args={},src=worker)=>streamVoiceBatch(process.execPath,['-e',src,'--'],{
  items,phase:()=>{},commit:()=>{},checkNext:()=>{},timeout:3000,...args
});

test('line progress resets without repeating load, and persistence precedes queue recheck',async()=>{
  const events=[];
  await run({phase:(stage,label,i)=>events.push(stage+i),checkNext:()=>events.push('queue'),
    commit:async item=>{await delay(10);events.push(item.id);}});
  assert.deepEqual(events,['load0','synth0','save0','01','queue','synth1','save1','03']);
});
test('abort, timeout, write failure and an unexpected report stop and reap the batch',async()=>{
  const abort=new AbortController();
  await assert.rejects(run({signal:abort.signal,phase:()=>abort.abort()}),{name:'AbortError'});
  await assert.rejects(run({timeout:100},'setInterval(()=>{},1000)'),/timed out/);
  await assert.rejects(run({commit:()=>{throw Error('cannot persist');}}),/cannot persist/);
  await assert.rejects(run({},worker.replace("send('01'","send('03'")),/Unexpected/);
  await assert.rejects(run({},'process.exit(0)'),/interrupted/);
});

// Only standard Python is needed: replace CUDA, inference and file encoding
// locally. Never import the actual runtime or touch a real model directory.
const stubs={
  'model.safetensors':'fixture',
  'torch.py':`from types import SimpleNamespace
cuda = SimpleNamespace(is_available=lambda: True, synchronize=lambda: None)
seed = None
def manual_seed(n):
    global seed
    seed = n
`,
  'numpy.py':`from types import SimpleNamespace
from builtins import max
def abs(x): return x
def isfinite(x): return SimpleNamespace(all=lambda: True)
`,
  'soundfile.py':`from pathlib import Path
def write(stream, wave, sample_rate, format, subtype):
    assert (sample_rate, format, subtype) == (48000, "WAV", "PCM_16")
    stream.write(Path("voice-reference.wav").read_bytes())
`,
  'voxcpm.py':`from pathlib import Path
import json, torch
def log(**row):
    with Path(__file__).with_name("calls.jsonl").open("a", encoding="utf8") as f:
        print(json.dumps(row), file=f)
class Wave:
    def squeeze(self, dim):
        assert dim == 0
        return self
    def cpu(self): return self
    def numpy(self): return [0.5] * 240000
class TTS:
    sample_rate = 48000
    cache = None
    def build_prompt_cache(self, *, reference_wav_path):
        assert self.cache is None and Path(reference_wav_path).is_file()
        self.cache = dict(mode="reference", ref_audio_feat=object())
        self.cold = self.cache.copy()
        self.reference = reference_wav_path
        log(cache=True, seed=torch.seed)
        torch.seed = None
        return self.cache
    def generate_with_prompt_cache(self, *, target_text, prompt_cache, cfg_value, inference_timesteps, **options):
        assert prompt_cache is self.cache and prompt_cache == self.cold
        assert options == dict(min_len=2, max_len=4096, retry_badcase=True,
                               retry_badcase_max_times=3, retry_badcase_ratio_threshold=6.0)
        log(method="cached", text=target_text, seed=torch.seed, reference_wav_path=self.reference,
            cfg_value=cfg_value, inference_timesteps=inference_timesteps)
        torch.seed = None
        return Wave(), None, None
class VoxCPM:
    def __init__(self, model, **options):
        assert options == dict(enable_denoiser=False, optimize=False, device="cuda")
        self.tts_model = TTS()
        log(load=True)
    def generate(self, **kwargs):
        assert self.tts_model.cache is None
        assert kwargs.pop("denoise") is False and kwargs.pop("normalize") is False
        log(method="single", seed=torch.seed, **kwargs)
        torch.seed = None
        return [0.5] * 240000
`
};

test('offline job API: queue interruption, checkpoint, resume, reuse, separate styled audition',
  {skip:!process.env.AVATAR_QA_PYTHON,timeout:30000},async t=>{
  const root=await mkdtemp(join(tmpdir(),'bubu-voice-'));
  let probes=0;
  const backend=createServer((req,res)=>{
    assert.equal(req.url,'/queue');assert.equal(req.method,'GET');
    res.end(JSON.stringify({queue_running:[],queue_pending:++probes===2?[[1]]:[]}));
  });
  backend.listen(0,'127.0.0.1');
  await once(backend,'listening');
  await Promise.all(Object.entries(stubs).map(([name,src])=>writeFile(join(root,name),src)));
  const env={...process.env,AVATAR_STUDIO_DATA:root,AVATAR_STUDIO_PORT:'0',
    AVATAR_COMFY_URL:'http://127.0.0.1:'+backend.address().port,AVATAR_VOX_NATIVE:'1',
    AVATAR_VOX_PYTHON:process.env.AVATAR_QA_PYTHON,AVATAR_VOX_RUNTIME:root,AVATAR_VOX_MODEL:root,
    AVATAR_ENGINE_ROOT:root,PYTHONDONTWRITEBYTECODE:'1'};
  const child=spawn(process.execPath,['server.mjs'],{cwd:import.meta.dirname,env,windowsHide:true});
  const closed=once(child,'close');
  t.after(async()=>{
    backend.close();
    if(child.exitCode===null)child.kill();
    await closed;
    assert.equal(dirname(root),dirname(join(tmpdir(),'check')));
    assert.match(basename(root),/^bubu-voice-[a-z0-9]{6}$/i);
    await rm(root,{recursive:true,force:true,maxRetries:3});
  });
  const base=await new Promise((yes,no)=>{
    let log='';
    child.stderr.on('data',s=>log+=s);
    child.on('error',no);child.once('exit',()=>no(Error(log)));
    child.stdout.on('data',s=>{const m=String(s).match(/http:\/\/127\.0\.0\.1:\d+/u);if(m)yes(m[0]);});
  });
  const post=async(path,body)=>{
    const res=await fetch(base+'/api/jobs'+path,{method:'POST',body:JSON.stringify(body)});
    const job=await res.json();
    assert.equal(res.status,202,JSON.stringify(job));
    for(let n=0;n<300;n++){
      await delay(30);
      const status=JSON.parse(await readFile(join(root,'jobs',job.id,'status.json'),'utf8'));
      if(status.status!=='running')return status;
    }
    assert.fail('Job did not finish');
  };
  const voiceRef='a-1111111111111111.wav';
  execFileSync(env.AVATAR_FFMPEG||'ffmpeg',['-v','error','-nostdin','-n','-f','lavfi','-i',
    'anullsrc=r=48000:cl=mono','-t','5',join(root,'assets',voiceRef)],{windowsHide:true});
  const texts=['第一句。','Do not generate.','第三句。','Final line!'];
  const plan={profile:PROFILE.id,mode:'talk',stage:'studio',consent:true,voiceRef,
    scenes:texts.map((text,i)=>({text,language:i%2?'en':'zh'}))};
  const partial=await post('',{kind:'voice-batch',plan,voiceBatchScenes:['01','03','04']});
  assert.equal(partial.status,'error');assert.match(partial.error,/ComfyUI/);
  assert.deepEqual(Object.keys(partial.tracks),['01']);
  const done=await post('/'+partial.id+'/resume',{});
  assert.equal(done.status,'done',done.error);
  assert.deepEqual(done.tracks['01'],partial.tracks['01']);
  assert.deepEqual(Object.keys(done.tracks),['01','03','04']);
  for(const [id,{stats,seconds}] of Object.entries(done.tracks)){
    assert.equal(seconds,5);assert.equal(stats.model_reused,id==='04');
    assert.equal(stats.load_seconds===0,id==='04');assert.ok(stats.synth_seconds>0);
  }
  const single=await post('',{kind:'voice',plan:{...plan,scenes:[plan.scenes[0]]},voiceDelivery:'steady',
    voiceOptions:{seedMode:'fixed',seed:42,cfg:2.5,steps:12}});
  assert.equal(single.status,'done',single.error);
  const calls=async()=>(await readFile(join(root,'calls.jsonl'),'utf8')).trim().split(/\r?\n/).map(JSON.parse);
  const log=await calls();
  assert.deepEqual(log.map(x=>x.method||(x.cache?'cache':'load')),
    ['load','cache','cached','load','cache','cached','cached','load','single']);
  assert.deepEqual(log.filter(x=>x.cache).map(x=>x.seed),[22112657,22112657]);
  const lines=log.filter(x=>x.method);
  assert.deepEqual(lines.map(x=>x.text),[texts[0],texts[2],texts[3],'(calm and steady narration)'+texts[0]]);
  assert.equal(lines[1].reference_wav_path,lines[2].reference_wav_path);
  assert.deepEqual(lines.map(x=>[x.seed,x.cfg_value,x.inference_timesteps]),[
    [22112657,2,10],[22112657,2,10],[22112657,2,10],[42,2.5,12]]);

  // Exercise the Windows entry directly as well, with the same isolated stubs.
  const source=join(import.meta.dirname,'release','windows','voice.py');
  const script=existsSync(source)?source:join(import.meta.dirname,'voice.py');
  const reference=join(root,'voice-reference.wav'),manifest=join(root,'voice-lines.json');
  await writeFile(reference,await readFile(join(root,'assets',voiceRef)));
  await writeFile(manifest,JSON.stringify([{id:'01',text:'A  B\nC.'},{id:'03',text:'第二句。'}]));
  const style='calm and steady narration';
  const native=spawn(env.AVATAR_VOX_PYTHON,[script,root,reference,manifest,root,'7','1.5','8',
    Buffer.from(style).toString('base64'),'--batch'],{cwd:root,env,windowsHide:true,timeout:5000});
  let output='',errors='';
  native.stderr.on('data',s=>errors+=s);
  native.stdout.on('data',s=>output+=s);
  native.stdin.write('+');
  assert.equal((await once(native,'close'))[0],0,errors);
  assert.equal(output.match(/AVATAR_VOICE_RESULT:/gu)?.length,2);
  const extra=(await calls()).slice(log.length);
  assert.deepEqual(extra.slice(0,2),[{load:true},{cache:true,seed:7}]);
  assert.deepEqual(extra.slice(2),['A B C.','第二句。'].map(text=>({method:'cached',reference_wav_path:reference,
    text:'('+style+')'+text,seed:7,cfg_value:1.5,inference_timesteps:8})));
});
