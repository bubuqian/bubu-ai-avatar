import {request as httpRequest} from 'node:http';
import {request as httpsRequest} from 'node:https';
import {lookup} from 'node:dns/promises';
import {BlockList,isIP} from 'node:net';
import {createWriteStream} from 'node:fs';
import {mkdir,readFile,writeFile,rename,stat} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {basename,join,extname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {exec,probe} from './render.mjs';
import {graphicPoster} from './presentation-render.mjs';
import {contentLanguage} from './render-text.mjs';
import {P_LIMIT,usesNativeGraphics} from './dist/presentation-options.js';
import {basicPptx,officeNotes} from './deck-pptx.mjs';

export const DECK_ID=/^deck-[a-f0-9]{20}$/u;
export const sourceExtensions=Object.freeze(['.ppt','.pptx','.pdf','.html','.htm']);
const flatten=(v,max)=>String(v||'').replace(/[\x00-\x1f\x7f]+/gu,' ').replace(/\s+/gu,' ').trim().slice(0,max).replace(/[\ud800-\udbff]$/u,'');
const roleError=(text,http=400)=>Object.assign(Error(text),{http});
const closedNetworks=new BlockList();
for(const [address,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],
  ['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3]]){
  closedNetworks.addSubnet(address,bits,'ipv4');
}
export const publicAddress=ip=>isIP(ip)===4&&!closedNetworks.check(ip,'ipv4');
export function webSourceUrl(raw){
  if(typeof raw!=='string'||raw.length>2000)throw Error('网页地址无效');
  const u=new URL(raw.trim());
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.port||
    !u.hostname.includes('.')||u.hostname.endsWith('.local')||u.hostname.endsWith('.internal')||
    (isIP(u.hostname)&&!publicAddress(u.hostname)))throw Error('只接受无需登录的公开 HTTP(S) HTML 地址');
  u.hash='';return u;
}
async function publicDocument(raw,level=0,signal=AbortSignal.timeout(25000)){
  const u=webSourceUrl(raw);
  if(level>3)throw Error('网页重定向次数过多');
  const addresses=await Promise.race([lookup(u.hostname,{family:4,all:true}),new Promise((_,reject)=>{
    if(signal.aborted)reject(Error('读取网页超时'));else signal.addEventListener('abort',()=>reject(Error('读取网页超时')),{once:true});
  })]);
  if(!addresses.length||addresses.some(({address})=>!publicAddress(address)))throw Error('网页解析到非公开网络，未读取');
  const ip=addresses[0].address;
  return new Promise((resolve,reject)=>{
    const send=u.protocol==='https:'?httpsRequest:httpRequest;
    const req=send(u,{signal,agent:false,family:4,lookup:(_host,opt,done)=>opt.all?done(null,[{address:ip,family:4}]):done(null,ip,4),
      headers:{Accept:'text/html, application/xhtml+xml','Accept-Encoding':'identity','User-Agent':'Bubu AI Avatar Presentation Importer'}},res=>{
      res.on('error',reject);
      if([301,302,303,307,308].includes(res.statusCode)&&res.headers.location){
        res.resume();resolve(publicDocument(new URL(res.headers.location,u).href,level+1,signal));return;
      }
      if(res.statusCode!==200||!/(text\/html|application\/xhtml\+xml)/iu.test(res.headers['content-type']||'')){
        res.resume();reject(Error('网页未返回可公开读取的 HTML（HTTP '+res.statusCode+'）'));return;
      }
      const chunks=[];let size=0;
      res.on('data',chunk=>{size+=chunk.length;if(size>2*1024*1024)res.destroy(Error('网页正文超过 2 MB'));else chunks.push(chunk);});
      res.on('end',()=>{
        const bin=Buffer.concat(chunks);
        const charset=(res.headers['content-type']||'').match(/charset\s*=\s*["']?([\w-]+)/iu)?.[1]||
          bin.subarray(0,2048).toString('latin1').match(/charset\s*=\s*["']?([\w-]+)/iu)?.[1]||'utf-8';
        let html;try{html=new TextDecoder(charset).decode(bin);}catch{html=bin.toString('utf8');}
        resolve({html,name:u.hostname+u.pathname.slice(0,95)});
      });
    });req.on('error',reject);req.end();
  });
}
const entities={amp:'&',nbsp:' ',quot:'"',apos:"'",lt:'<',gt:'>',ndash:'–',mdash:'—',rsquo:'’',ldquo:'“',rdquo:'”'};
function decodeHtml(s){return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/giu,(_,code)=>{
  if(!code.startsWith('#'))return entities[code.toLowerCase()]||' ';
  const n=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):Number(code.slice(1));
  return n>=0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';
});}
export function staticHtmlPages(raw){
  const declared=/<html\b[^>]*\slang\s*=\s*["']?(en|zh)\b/iu.exec(raw)?.[1]?.toLowerCase();
  const title=/<title(?:\s[^>]*?)?>([\s\S]*?)<\/title\s*>/iu.exec(raw)?.[1];
  const stripped=raw.replace(/<!--[\s\S]*?-->/gu,' ').replace(/<(script|style|template|noscript|svg|head|nav|footer|form|iframe|object)\b[^>]*>[\s\S]*?<\/\1\s*>/giu,' ');
  const region=/<main\b[^>]*>([\s\S]*?)<\/main\s*>/iu.exec(stripped)?.[1]||/<article\b[^>]*>([\s\S]*?)<\/article\s*>/iu.exec(stripped)?.[1]||stripped;
  const blocks=region.replace(/<(h[1-4])\b[^>]*>/giu,'\n\n\u001e').replace(/<\/h[1-4]\s*>/giu,'\u001f\n')
    .replace(/<\/(?:p|div|section|li|td|tr|blockquote)\s*>|<br\b[^>]*>/giu,'\n')
    .replace(/<[^>]*>/gu,' ');
  const pages=[];
  for(const part of blocks.split('\u001e')){
    const pos=part.indexOf('\u001f');
    const text=decodeHtml(pos>=0?part.slice(pos+1):part).split(/\n+/u).map(l=>flatten(l,1700)).filter(Boolean).join(' ');
    if(text.length<8)continue;
    const language=contentLanguage(declared,text),english=language==='en';
    const heading=flatten(decodeHtml(pos>=0?part.slice(0,pos):title||(english?'Web presentation':'网页演示')),72)||(english?'Web content':'网页正文');
    const chunks=splitStaticText(text);
    const separator=/[。！？.!?]$/u.test(heading)?(english?' ':''):(english?'. ':'。');
    for(const [i,item] of chunks.entries())pages.push({n:pages.length+1,language,
      title:i?heading+(english?' (cont.)':'（续）'):heading,text:heading+separator+item,body:item});
  }
  if(!pages.length)throw Error('没找到可读的静态正文；登录页或 JavaScript 页面请先从浏览器导出 PDF');
  return pages.slice(0,P_LIMIT.pages+1);
}
function splitStaticText(text){
  const result=[];let rest=text;
  while(rest.length&&result.length<=P_LIMIT.pages){
    const sample=rest.slice(0,250);
    let cut=rest.length<=250?rest.length:Math.max(...['。','！','？','. ','; ',' '].map(c=>sample.lastIndexOf(c)+c.length));
    if(cut<100&&rest.length>250)cut=250;
    const line=rest.slice(0,cut).trim();if(line)result.push(line);
    rest=rest.slice(cut).trim();
  }
  return result;
}
async function pdfPages(file,dir){
  const {stdout}=await exec(process.env.AVATAR_PDFINFO||'pdfinfo',[file],{cwd:dir,timeout:20000,windowsHide:true});
  const total=Number(/^Pages:\s+(\d+)/mu.exec(stdout)?.[1]);
  if(!Number.isInteger(total)||total<1)throw Error('PDF 文件不可读或需要密码');
  const count=Math.min(total,P_LIMIT.pages),prefix=join(dir,'pdf-page');
  await exec(process.env.AVATAR_PDFTOPPM||'pdftoppm',['-f','1','-l',String(count),'-scale-to','1600','-png',file,prefix],{cwd:dir,timeout:180000,windowsHide:true});
  let text=[];
  try{
    const result=await exec(process.env.AVATAR_PDFTOTEXT||'pdftotext',['-f','1','-l',String(count),'-layout',file,'-'],{cwd:dir,timeout:25000,windowsHide:true,maxBuffer:2*1024*1024});
    text=result.stdout.split('\f');
  }catch(e){if(e.code!=='ENOENT'&&process.env.AVATAR_PDFTOTEXT)throw e;}
  const pages=[];
  for(let n=1;n<=count;n++){
    await rename(prefix+'-'+String(n).padStart(String(total).length,'0')+'.png',join(dir,'page-'+n+'.png'));
    pages.push({n,title:'PDF 第 '+n+' 页',text:text[n-1]||''});
  }
  return {pages,total};
}
async function officeSnapshots(file,dir,usePowerPoint){
  if(usePowerPoint){
    const script=fileURLToPath(new URL('./deck-powerpoint.ps1',import.meta.url));
    try{
      await exec('powershell.exe',['-NoProfile','-NonInteractive','-File',script,'-InputFile',file,'-OutputDir',dir,'-MaxPages',String(P_LIMIT.pages)],
        {cwd:dir,windowsHide:true,timeout:150000,maxBuffer:512*1024});
      return JSON.parse(await readFile(join(dir,'powerpoint.json'),'utf8'));
    }catch(e){throw Error('PowerPoint 未能打开或导出文稿。请确认已安装并能打开该文件；也可在 PowerPoint 导出 PDF 后上传。'+(e.killed?' 本机转换超时。':''));}
  }
  if(process.platform==='win32'&&!process.env.AVATAR_SOFFICE)throw Error('旧版 .ppt 需要本机原页转换器；可先在 PowerPoint 另存为 PPTX，或导出 PDF 保留原样。');
  try{
    await exec(process.env.AVATAR_SOFFICE||'soffice',['-env:UserInstallation='+pathToFileURL(join(dir,'office-profile')).href,
      '--headless','--convert-to','pdf','--outdir',dir,file],{cwd:dir,timeout:150000,windowsHide:true});
    return await pdfPages(join(dir,basename(file,extname(file))+'.pdf'),dir);
  }catch(e){throw Error('需要兼容的本机 LibreOffice 与 Poppler，或先把文稿导出为 PDF。');}
}
async function officePages(file,dir){
  const usePowerPoint=process.platform==='win32'&&process.env.AVATAR_POWERPOINT_EXPORT==='1'&&!process.env.AVATAR_SOFFICE;
  // Legacy PPT is not OOXML; never hand a binary presentation to the ZIP reader.
  if(extname(file)!=='.pptx')return officeSnapshots(file,dir,usePowerPoint);
  if(!usePowerPoint&&!process.env.AVATAR_SOFFICE)return basicPptx(file,dir);

  // LibreOffice exports to PDF. Check both render tools before opening the
  // document; pdftotext is optional and PowerPoint exports PNG directly.
  let fallback='poppler';
  try{
    if(!usePowerPoint){
      const tools=[process.env.AVATAR_PDFINFO||'pdfinfo',process.env.AVATAR_PDFTOPPM||'pdftoppm'];
      await Promise.all(tools.map(tool=>exec(tool,['-v'],{cwd:dir,timeout:5000,windowsHide:true})));
    }
    fallback='converter';
    const deck=await officeSnapshots(file,dir,usePowerPoint);
    await officeNotes(file,deck).catch(()=>{ /* Preserve native pages when optional note extraction fails. */ });
    return deck;
  }catch{
    // A partial native export can leave page-N.png in the deck directory.
    // Keep all fallback pages separate: FFmpeg deliberately refuses overwrites.
    const basic=join(dir,'basic');
    await mkdir(basic);
    return {...await basicPptx(file,basic),fallback};
  }
}
async function streamSource(readable,path,max){
  let size=0;
  await pipeline(readable,new Transform({transform(chunk,enc,cb){
    size+=chunk.length;cb(size>max?Error('上传文件超过 48 MB'):null,chunk);
  }}),createWriteStream(path,{flags:'wx'}));
  if(!size)throw Error('未收到演示文件');
}
export async function presentationSources(root,register){
  const records=join(root,'decks');
  await mkdir(records,{recursive:true});
  const json=id=>join(records,id,'deck.json');
  async function read(id,projectId){
    if(!DECK_ID.test(id))throw roleError('课件编号无效');
    const file=await readFile(json(id),'utf8').catch(e=>{if(e.code==='ENOENT')throw roleError('课件不存在或没有随项目迁移',404);throw e;});
    const record=JSON.parse(file);
    if(record.projectId!==projectId)throw roleError('该课件不属于当前项目',404);
    return record;
  }
  async function add(projectId,{stream,ext,name,url,graphicStyle}){
    const id='deck-'+randomBytes(10).toString('hex'),dir=join(records,id);
    if(!url&&!sourceExtensions.includes(ext))throw Error('支持 PPT、PPTX、PDF 或 HTML 文件');
    await mkdir(dir,{recursive:false});
    const source=url?join(dir,'source.html'):join(dir,'source'+ext);
    let extracted,kind;
    if(url){
      const web=await publicDocument(url);name=web.name;ext='.html';
      await writeFile(source,web.html,'utf8');
    }else await streamSource(stream,source,P_LIMIT.upload);
    if(ext==='.ppt'||ext==='.pptx'){extracted=await officePages(source,dir);kind='powerpoint';}
    if(ext==='.pdf'){extracted=await pdfPages(source,dir);kind='pdf';}
    if(ext==='.html'||ext==='.htm'){
      const size=(await stat(source)).size;
      if(size>2*1024*1024)throw Error('HTML 源文件超过 2 MB');
      const pages=staticHtmlPages(await readFile(source,'utf8'));kind='html';
      extracted={total:pages.length,pages:pages.slice(0,P_LIMIT.pages)};
      for(const p of extracted.pages){
        await graphicPoster(dir,{kind:'source',language:p.language,title:p.title,summary:p.body,items:[],animation:'still',
          ...(usesNativeGraphics(graphicStyle)?{graphicStyle,corner:true}:{})},'page-'+p.n+'.png');
      }
    }
    if(!extracted?.pages.length)throw Error('没有可用的演示页面');
    const pages=[];
    for(const p of extracted.pages){
      const rendered=join(dir,extracted.fallback?'basic':'','page-'+p.n+'.png');
      const s=(await probe(dir,rendered)).streams[0];
      if(!s?.width||!s?.height)throw Error('第 '+p.n+' 页没有可用的画面');
      const speakerNotes=flatten(p.speakerNotes,P_LIMIT.pageText);
      pages.push({n:p.n,title:flatten(p.title,72)||'第 '+p.n+' 页',text:flatten(p.text,P_LIMIT.pageText),
        ...(speakerNotes?{speakerNotes}:{}),...(p.speakerNotesTruncated?{speakerNotesTruncated:true}:{}),
        ...(p.issues?.length?{issues:p.issues}:{}),...(p.tableCount?{tableCount:p.tableCount}:{}),
        width:s.width,height:s.height,asset:await register(rendered)});
    }
    const deck={id,projectId,kind,name:flatten(name,120)||'演示文稿',total:extracted.total,pages,
      ...(extracted.approximation?{approximation:true,limited:!!extracted.limited}:{}),
      ...(extracted.fallback?{fallback:extracted.fallback}:{})};
    await writeFile(json(id),JSON.stringify(deck,null,2)+'\n',{flag:'wx',encoding:'utf8'});
    return deck;
  }
  // JSON recipes only carry references to local immutable assets. Give each
  // imported project its own deck metadata; never transfer the original owner.
  async function importRecipe(editor,projectId,sourceProjectId,readOwner){
    const work=editor.deckWork,refs=[editor.presentation,work,work?.preview].filter(ref=>ref?.deckId);
    const copies=new Map();
    for(const ref of refs){
      const id=ref.deckId;
      if(copies.has(id))continue;
      if(typeof id!=='string'||!DECK_ID.test(id))throw Error('Invalid deck ID');
      const deck=JSON.parse(await readFile(json(id),'utf8'));
      const owner=await readOwner(deck.projectId);
      if(owner.type!=='presentation'||owner.trashedAt||deck.id!==id||!deck.pages?.length||
        (sourceProjectId?sourceProjectId!==owner.id:
          ![owner.draft.presentation,owner.draft.deckWork,owner.draft.deckWork?.preview].some(r=>r?.deckId===id)))
        throw Error('Deck owner mismatch');
      for(const page of deck.pages){
        if(!/^a-[a-f0-9]{16}\.png$/u.test(page.asset)||!(await stat(join(root,'assets',page.asset))).isFile())
          throw Error('Missing slide image');
      }
      copies.set(id,{...deck,id:'deck-'+randomBytes(10).toString('hex'),projectId});
    }
    for(const deck of copies.values()){
      await mkdir(join(records,deck.id));
      await writeFile(json(deck.id),JSON.stringify(deck,null,2)+'\n',{flag:'wx',encoding:'utf8'});
    }
    if(work?.previewKey&&copies.has(work.deckId)){
      try{
        const signature=JSON.parse(work.previewKey);
        if(signature[0]===work.deckId){signature[0]=copies.get(work.deckId).id;work.previewKey=JSON.stringify(signature);}
      }catch{delete work.previewKey;}
    }
    for(const ref of refs)ref.deckId=copies.get(ref.deckId).id;
    return editor;
  }
  return {read,add,importRecipe};
}
