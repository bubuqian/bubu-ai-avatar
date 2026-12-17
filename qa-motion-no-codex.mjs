// Manual smoke test: run in a clean fixture after Setup-Bubu-AI-Avatar.bat -InstallMotion.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {motionCli,motionHome} from './motion-runtime-paths.mjs';
import {renderMotionLayer,studioRuntime} from './studio-motion.mjs';

assert.notEqual(spawnSync('where.exe',['$PATH:codex.exe']).status,0,'use a test process without Codex on PATH');
assert.notEqual(spawnSync('where.exe',['$PATH:codex.cmd']).status,0,'use a test process without Codex on PATH');
assert.equal((await studioRuntime())?.cli,motionCli(motionHome(process.env)),'must use the managed renderer');
const work=await mkdtemp(join(tmpdir(),'avatar-motion-smoke-'));
const layer=await renderMotionLayer(work,{
  graphic:{kind:'bars',title:'编排验收',items:[{label:'试玩',value:'3'},{label:'反馈',value:'5'}]},
  layout:{left:{safe:true,x:32,y:48,w:320,h:176}},seconds:2,design:{},spoken:'试玩之后再看反馈。',stem:'smoke',
}).catch(error=>{throw new Error(`${error.message} Test directory: ${work}`,{cause:error});});
assert(layer);
assert((await stat(layer.path)).size>1000);
const run=(bin,args)=>{
  const result=spawnSync(bin,args,{encoding:'utf8',windowsHide:true,timeout:30000});
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  return result.stdout;
};
const inspect=path=>JSON.parse(run(process.env.AVATAR_FFPROBE||'ffprobe.exe',[
  '-v','error','-select_streams','v:0','-show_entries','stream=codec_name,pix_fmt,width,height,nb_frames','-of','json',path,
])).streams[0];
try{
  const video=inspect(layer.path);
  assert.deepEqual([video.codec_name,video.width,video.height,Number(video.nb_frames)],['prores',320,176,48]);
  assert.match(video.pix_fmt,/^yuva/u);
  const final=join(work,'final.mp4');
  run(process.env.AVATAR_FFMPEG||'ffmpeg.exe',[
    '-v','error','-f','lavfi','-i','color=c=0x25384d:s=640x360:r=24:d=2','-i',layer.path,
    '-filter_complex','[0:v][1:v]overlay=32:48:shortest=1,format=yuv420p','-an','-c:v','libx264',final,
  ]);
  const output=inspect(final);
  assert.deepEqual([output.codec_name,output.width,output.height,Number(output.nb_frames)],['h264',640,360,48]);
  assert((await stat(final)).size>1000);
  console.log(JSON.stringify({codexOnPath:false,renderer:await studioRuntime(),video,output,final}));
}finally{await layer.close();}
