import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {createInterface} from 'node:readline';
import {requireCodex,missingCodex} from './codex-runtime.mjs';

const modelId=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(value);
const effortIds=new Set(['none','minimal','low','medium','high','xhigh','max','ultra','persistent']);

// Add only explicit overrides. Keep CLI defaults, permissions and tool policy independent.
export function codexModelArgs(model='',effort='default'){
  if(model!==''&&!modelId(model))throw Error('Codex CLI 模型名无效');
  if(effort!=='default'&&!effortIds.has(effort))throw Error('Codex CLI 推理强度只支持列表中的档位');
  return [...(model?['--model',model]:[]),
    ...(effort==='default'?[]:['-c',`model_reasoning_effort="${effort}"`])];
}

function collect(rows,models){
  for(const row of rows){
    const id=row?.model??row?.id;
    if(!modelId(id)||row.hidden||models.has(id))continue;
    const entries=Array.isArray(row.supportedReasoningEfforts)?row.supportedReasoningEfforts:[];
    const efforts=[...new Set(entries.map(v=>v?.reasoningEffort??v).filter(v=>effortIds.has(v)))];
    const def=row.defaultReasoningEffort;
    models.set(id,{id,efforts,...(efforts.includes(def)?{defaultEffort:def}:{}),isDefault:row.isDefault===true});
  }
}

// Stdio only: no listener, persistent daemon, conversation, generation or direct auth-file access.
// app-server lacks exec's --ignore-user-config; isolate cwd, select the standard provider and
// disable external integrations. Never return the initialize response, arbitrary errors or stderr.
export async function codexCatalog({launch=spawn,resolveBin=requireCodex}={}){
  const bin=await resolveBin();
  const args=['--no-daemon','app-server','--listen','stdio://','--disable','apps','--disable','plugins',
    '--disable','hooks','--disable','shell_tool','-c','mcp_servers={}','-c','model_provider="openai"'];
  const failure=()=>Error('无法读取 Codex CLI 模型列表，请确认安装版本和登录状态');
  let child;
  try{
    child=launch(bin,args,
      {cwd:tmpdir(),windowsHide:true,shell:false,stdio:['pipe','pipe','ignore']});
  }catch(e){throw e.code==='ENOENT'?missingCodex():failure();}
  return new Promise((resolve,reject)=>{
    const models=new Map(),lines=createInterface({input:child.stdout,crlfDelay:Infinity});
    let id=1,size=0,complete=false,stopped=false;
    const timer=setTimeout(()=>stop(Object.assign(Error('读取 Codex CLI 模型超时，请稍后重试。'),{uiId:'ai.cliTimeout'})),12000);
    function stop(cause){
      if(stopped)return;
      stopped=true;
      clearTimeout(timer);
      lines.close();
      child.kill();
      reject(cause?.code==='ENOENT'?missingCodex():cause?.uiId==='ai.cliTimeout'?cause:failure());
    }
    child.on('error',stop);
    lines.on('error',stop);
    child.stdin.on('error',stop);
    child.stdout.on('error',stop);
    child.stdout.on('data',chunk=>{if((size+=chunk.length)>2*1024*1024)stop();});
    child.on('close',code=>{
      clearTimeout(timer);
      if(stopped)return;
      stopped=true;
      if(code!==0||!complete||!models.size)return reject(failure());
      resolve({source:'cli',models:[...models.values()]});
    });
    const send=message=>child.stdin.write(JSON.stringify(message)+'\n');
    function next(cursor){
      send({id:++id,method:'model/list',params:{limit:100,includeHidden:false,...(cursor?{cursor}:{})}});
    }
    lines.on('line',line=>{
      if(stopped||complete)return;
      let reply;
      try{reply=JSON.parse(line);}catch{return;}
      if(reply?.id!==id||reply.method)return;
      if(reply.error||!reply.result)return stop();
      if(id===1){
        send({method:'initialized',params:{}});
        return next();
      }
      const {data,nextCursor}=reply.result;
      if(!Array.isArray(data))return stop();
      collect(data,models);
      if(nextCursor){
        if(typeof nextCursor!=='string'||id>=21)return stop();
        return next(nextCursor);
      }
      complete=true;
      child.stdin.end();
    });
    send({id,method:'initialize',params:{clientInfo:{name:'avatar_studio',title:'Bubu AI Avatar',version:'1.0.0'}}});
  });
}
