// Fixed public release channel. Never accept a source URL or credentials from
// a project, an agent, the settings API, or a cached record.
import {createHash} from 'node:crypto';
import {MAX_UPDATE_BYTES} from './update-archive.mjs';
import {newer} from './upgrade.mjs';

const repo='bubuqian/bubu-ai-avatar';
const latest='https://api.github.com/repos/'+repo+'/releases/latest';
const headers={'User-Agent':'Bubu-AI-Avatar-updater','Accept-Encoding':'identity'};
const cdn=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com','github-releases.githubusercontent.com']);
export const stable=/^(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})\.(?:0|[1-9]\d{0,8})$/;
const sha=b=>createHash('sha256').update(b).digest('hex');
const invalid=()=>{throw Object.assign(Error('无法验证正式发行包 / Release not verified'),{code:'UNVERIFIED'})};
async function read(response,limit){
  if(response.status!==200||!response.body)throw Error('GitHub '+response.status);
  const chunks=[];
  let received=0;
  for await(const chunk of response.body){
    if((received+=chunk.length)>limit)invalid();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,received);
}
export async function queryRelease(edition,installed,request=fetch){
  const res=await request(latest,{redirect:'error',signal:AbortSignal.timeout(4000),
    headers:{...headers,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
  if(res.status===404){await res.body?.cancel();return null;}
  const info=JSON.parse((await read(res,1024*1024)).toString('utf8'));
  if(info.draft===true||info.prerelease===true)return null;
  if(info.draft!==false||info.prerelease!==false||typeof info.tag_name!=='string'||!info.published_at)invalid();
  const version=info.tag_name.replace(/^v/,'');
  if(!stable.test(version)||!newer(version,installed))return null;
  const name='Bubu-AI-Avatar-'+edition+'-Windows-Bilingual.zip';
  const matches=info.assets?.filter(a=>a.name===name);
  if(matches?.length!==1)invalid();
  const {size,digest,state,browser_download_url:url}=matches[0];
  if(state!=='uploaded'||!Number.isSafeInteger(size)||size<1||size>MAX_UPDATE_BYTES||
    typeof digest!=='string'||!/^sha256:[a-f0-9]{64}$/.test(digest)||
    url!=='https://github.com/'+repo+'/releases/download/'+info.tag_name+'/'+name)invalid();
  return {version,size,digest,url,id:sha([installed,url,digest,size].join('\n'))};
}
export async function downloadRelease(release,request=fetch){
  // Only pass the result of a live query. GitHub redirects the asset to its CDN.
  const options={headers:{...headers,Accept:'application/octet-stream'},redirect:'manual',signal:AbortSignal.timeout(60000)};
  let res=await request(release.url,options);
  if([301,302,303,307,308].includes(res.status)){
    await res.body?.cancel();
    const target=new URL(res.headers.get('location'));
    if(target.protocol!=='https:'||target.port||target.username||target.password||!cdn.has(target.hostname))invalid();
    res=await request(target.href,options);
  }
  const bytes=await read(res,release.size);
  if(bytes.length!==release.size||'sha256:'+sha(bytes)!==release.digest)invalid();
  return bytes;
}
