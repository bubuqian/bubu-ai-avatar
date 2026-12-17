import {checkGraph,videoGraph,imageGraph,backgroundGraph} from './comfy.mjs';
import {readFile} from 'node:fs/promises';

// Setup and the UI must probe the same production paths. No upload or inference.
export function workflowProbes(scope='all'){
  if(!['all','video','stills','image','sceneAnchor','background'].includes(scope))throw Error('Unknown check scope');
  const shot={scene:{text:'自检。',motion:'steady'},image:'placeholder.png',audio:'placeholder.wav',length:73,prefix:'AvatarStudio/probe'};
  const still={stage:'studio',photo:'placeholder.png',prefix:shot.prefix};
  const probes={};
  if(scope==='video'||scope==='all'){
    probes.video=videoGraph(shot);
    probes.tailVideo=videoGraph({...shot,tailAnchor:true});
    probes.motionVideo=videoGraph({...shot,motionClip:'placeholder.mp4'});
  }
  const stills=scope==='all'||scope==='stills';
  if(stills||scope==='image')probes.image=imageGraph(still);
  if(stills||scope==='sceneAnchor')probes.sceneAnchor=imageGraph({...still,background:'scene.png'});
  if(stills||scope==='background')probes.background=backgroundGraph({brief:'an empty room',prefix:shot.prefix});
  return probes;
}
export async function checkWorkflows(scope='all',nodes=new Map()){
  const results={};
  for(const [name,graph] of Object.entries(workflowProbes(scope))){
    try{
      const {missing,invalid}=await checkGraph(graph,nodes);
      results[name]={status:missing.length||invalid.length?'incomplete':'api-verified',missing,invalid};
    }catch(e){
      results[name]={status:'unverified',missing:[],invalid:[name+': '+String(e.message).slice(0,200)]};
    }
  }
  return results;
}

// Read only the three known selectors. A missing node or unreachable API
// is not evidence that a weight is absent from disk.
export async function preflightReport(scope='video'){
  const cache=new Map(), results=await checkWorkflows(scope,cache);
  if(scope==='video')return results;
  const selectors={
    diffusion_models:['UNETLoader','unet_name'],
    text_encoders:['CLIPLoader','clip_name'],
    vae:['VAELoader','vae_name']
  };
  const manifest=JSON.parse(await readFile(new URL('./model-manifest.json',import.meta.url),'utf8'));
  const models=[];
  for(const {path,bytes,optional} of manifest.artifacts){
    if(optional!=='h3-image')continue;
    const [folder,name]=path.split('/');
    const [node,field]=selectors[folder];
    const input=(await cache.get(node)?.catch(()=>null))?.[node]?.input;
    const spec=input?.required?.[field]??input?.optional?.[field];
    const options=Array.isArray(spec?.[0])?spec[0]:spec?.[1]?.options;
    models.push({path,bytes,status:!Array.isArray(options)?'unknown':options.includes(name)?'listed':'not-listed'});
  }
  for(const name of ['image','sceneAnchor','background']){
    if(results[name]?.status==='api-verified'&&models.some(m=>m.status==='unknown'))
      results[name].status='unverified';
  }
  return {...results,imageSetup:{models}};
}
