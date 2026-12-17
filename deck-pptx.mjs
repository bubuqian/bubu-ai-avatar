import {inflateRawSync} from 'node:zlib';
import {readFile,writeFile} from 'node:fs/promises';
import {join,posix} from 'node:path';
import {ff} from './render.mjs';
import {P_LIMIT} from './dist/presentation-options.js';

// Only read small, known-format entries; never unpack paths supplied by a deck.
export function zipParts(buf){
  const EOCD=0x06054b50,CENTRAL=0x02014b50,LOCAL=0x04034b50;
  let e=buf.length-22;for(;e>=Math.max(0,buf.length-65557)&&buf.readUInt32LE(e)!==EOCD;e--){}
  if(e<0||e<buf.length-65557)throw Error('不是可读取的 PPTX 文件');
  const count=buf.readUInt16LE(e+10);let i=buf.readUInt32LE(e+16),decoded=0;
  if(count>9000||i>e)throw Error('该 PPTX 超出安全读取范围');
  const index=new Map();
  for(let j=0;j<count;j++){
    if(i+46>e||buf.readUInt32LE(i)!==CENTRAL)throw Error('PPTX 索引损坏');
    const method=buf.readUInt16LE(i+10),bytes=buf.readUInt32LE(i+20),size=buf.readUInt32LE(i+24),offset=buf.readUInt32LE(i+42);
    const n=buf.readUInt16LE(i+28),extra=buf.readUInt16LE(i+30),comment=buf.readUInt16LE(i+32);
    if(i+46+n+extra+comment>e)throw Error('PPTX 索引长度异常');
    const name=buf.toString('utf8',i+46,i+46+n);
    index.set(name,{method,bytes,size,offset});i+=46+n+extra+comment;
  }
  return name=>{
    const v=index.get(name);if(!v)return null;
    const {size,offset,bytes,method}=v;
    if(offset+30>e||size>16*1024*1024||buf.readUInt32LE(offset)!==LOCAL)throw Error('PPTX 内嵌资源过大或损坏');
    const begin=offset+30+buf.readUInt16LE(offset+26)+buf.readUInt16LE(offset+28);
    if(begin+bytes>e||(decoded+=size)>96*1024*1024)throw Error('PPTX 资源超过读取预算');
    const compressed=buf.subarray(begin,begin+bytes);
    const raw=method===0?compressed:method===8?inflateRawSync(compressed,{maxOutputLength:Math.max(1,size)}):null;
    if(!raw||raw.length!==size)throw Error('PPTX 资源格式不受支持');
    return raw;
  };
}
const char=s=>s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/giu,(_,e)=>{
  if(e[0]==='#'){const cp=e[1]==='x'?parseInt(e.slice(2),16):Number(e.slice(1));return cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):' ';}
  return ({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"})[e]||' ';
});
function tree(bytes){
  const doc={n:'root',a:{},c:[],text:''};if(!bytes)return doc;
  const src=bytes.toString('utf8');
  if(/<!DOCTYPE|<!ENTITY/iu.test(src))throw Error('不读取含外部实体的文稿');
  const stack=[doc];let tokens=0;
  for(const m of src.matchAll(/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[^>]+>|[^<]+/gu)){
    if(++tokens>80000)throw Error('PPTX 页面结构过复杂');
    const t=m[0],parent=stack.at(-1);
    if(t.startsWith('</')){if(stack.length>1)stack.pop();}
    else if(t.startsWith('<')){
      const head=/^<([\w:.-]+)/u.exec(t);if(!head)continue;
      const node={n:head[1].split(':').at(-1),a:Object.fromEntries([...t.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)].map(a=>[a[1],char(a[2]??a[3])])),c:[],text:''};
      parent.c.push(node);if(!t.endsWith('/>'))stack.push(node);if(stack.length>70)throw Error('PPTX XML 嵌套超出范围');
    }else parent.text+=char(t);
  }
  return doc;
}
const kids=(e,n)=>(e?.c||[]).filter(x=>x.n===n);
const child=(e,n)=>kids(e,n)[0];
function deep(e,n){if(!e)return [];const found=e.n===n?[e]:[];for(const c of e.c)found.push(...deep(c,n));return found;}
function links(get,name){
  const rel=posix.join(posix.dirname(name),'_rels',posix.basename(name)+'.rels');
  return new Map(deep(tree(get(rel)),'Relationship').filter(r=>r.a.TargetMode!=='External'&&r.a.Target)
    .map(r=>[r.a.Id,posix.normalize(r.a.Target.startsWith('/')?r.a.Target.slice(1):posix.join(posix.dirname(name),r.a.Target))]));
}
const hex=(s,def)=>/^[a-f0-9]{6}$/iu.test(s??'')?s:def;
const bgr=c=>c.slice(4)+c.slice(2,4)+c.slice(0,2);
const txt=v=>String(v||'').replace(/[{}\r\n\\]/gu,' ').trim();
const range=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const color=(node,def)=>hex(deep(node,'srgbClr')[0]?.a.val,def);
function wrap(s,budget){
  const out=[];let line='',used=0;
  for(const c of txt(s)){
    const n=/[\u2e80-\uffef]/u.test(c)?2:1;
    if(used+n>budget){out.push(line.trim());line='';used=0;}
    line+=c;used+=n;
  }if(line.trim())out.push(line.trim());return out;
}
export async function basicPptx(file,dir){
  const get=zipParts(await readFile(file)),presentation='ppt/presentation.xml',root=tree(get(presentation)),rel=links(get,presentation);
  const list=deep(root,'sldId').map(n=>rel.get(n.a['r:id'])).filter(n=>typeof n==='string'&&/^ppt\/slides\/[^/]+\.xml$/u.test(n));
  if(!list.length)throw Error('PPTX 没有可读取的幻灯片；请从 PowerPoint 导出 PDF');
  const extent=deep(root,'sldSz')[0]?.a||{},cx=Number(extent.cx)||12192000,cy=Number(extent.cy)||6858000;
  if(cx<=0||cy<=0||cx/cy>6||cy/cx>6)throw Error('PPTX 页面比例超出支持范围');
  const fit=1440/Math.max(cx,cy),w=Math.round(cx*fit/2)*2,h=Math.round(cy*fit/2)*2,pages=[];
  let limited=false;
  for(const [i,part] of list.slice(0,P_LIMIT.pages).entries()){
    const id=i+1,slide=tree(get(part)),body=deep(slide,'spTree')[0];
    if(!body)throw Error('读取不到第 '+id+' 页');
    const rows=[],images=[],plain=[],refs=links(get,part);let title='',fallbackY=44;
    const add=(layer,str)=>rows.push('Dialogue: '+layer+',0:00:00.00,0:00:01.00,Slide,,0,0,0,,'+str);
    function box(shape){
      const f=deep(child(shape,'spPr'),'xfrm')[0],off=child(f,'off')?.a,ext=child(f,'ext')?.a;
      const bounded=off&&ext&&[off.x,off.y,ext.cx,ext.cy].every(v=>Number.isFinite(Number(v)));
      if(!bounded){const y=fallbackY;fallbackY+=Math.max(68,h*.17);return {x:43,y,sx:w-86,sy:Math.max(62,h-y-24)};}
      const x=range(Math.round(Number(off.x)*fit),0,w-2),y=range(Math.round(Number(off.y)*fit),0,h-2);
      return {x,y,sx:range(Math.round(Number(ext.cx)*fit),2,w-x),sy:range(Math.round(Number(ext.cy)*fit),2,h-y)};
    }
    for(const shape of body.c){
      if(shape.n==='pic'){
        const src=refs.get(deep(shape,'blip')[0]?.a['r:embed']),media=src&&/^ppt\/media\/[^/]+\.(png|jpe?g)$/iu.test(src)?get(src):null;
        if(!media||images.length>=20){limited=true;continue;}
        const ext=src.toLowerCase().endsWith('.png')?'png':'jpg',name='page-'+id+'-image-'+images.length+'.'+ext;
        await writeFile(join(dir,name),media,{flag:'wx'});images.push({...box(shape),name});continue;
      }
      if(shape.n!=='sp'){
        if(['graphicFrame','grpSp','cxnSp'].includes(shape.n)){
          limited=true;plain.push(...deep(shape,'t').map(n=>n.text.trim()).filter(Boolean));
        }
        continue;
      }
      const sp=child(shape,'spPr'),shapeColor=color(child(sp,'solidFill'),''),b=box(shape);
      if(shapeColor)add(1,'{\\an7\\pos('+b.x+','+b.y+')\\p1\\1c&H'+bgr(shapeColor)+'&}m 0 0 l '+b.sx+' 0 l '+b.sx+' '+b.sy+' l 0 '+b.sy+'{\\p0}');
      const role=deep(shape,'ph')[0]?.a.type,paragraphs=kids(child(shape,'txBody'),'p');
      let y=b.y+7;
      for(const p of paragraphs){
        const content=deep(p,'t').map(r=>r.text).join('').trim();
        if(!content)continue;
        if(!title&&(['title','ctrTitle'].includes(role)||plain.length===0))title=content;
        plain.push(content);
        const style=deep(p,'rPr')[0]||child(child(p,'pPr'),'defRPr');
        const fs=range(Math.round((Number(style?.a.sz)||(['title','ctrTitle'].includes(role)?3000:1800))/100*12700*fit),15,82);
        const fg=bgr(color(child(style,'solidFill'),'172235'));
        for(const row of wrap(content,Math.max(8,Math.floor((b.sx-15)/fs*1.9)))){
          if(y+fs>b.y+b.sy||y+fs>h)break;
          add(2,'{\\an7\\pos('+(b.x+7)+','+y+')\\fs'+fs+'\\1c&H'+fg+'&}'+row);y+=Math.ceil(fs*1.18);
        }
      }
    }
    const bg=color(deep(slide,'bg')[0],'FFFFFF'),ass='pptx-'+id+'.ass',out='page-'+id+'.png';
    const label=String(process.env.AVATAR_PRESENTATION_FONT||process.env.AVATAR_FONT||'Microsoft YaHei UI').replace(/[,\r\n]/gu,'');
    await writeFile(join(dir,ass),'[Script Info]\nScriptType: v4.00+\nPlayResX: '+w+'\nPlayResY: '+h+'\nWrapStyle: 2\n[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Slide,'+label+',18,&H00000000,&H00000000,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n[Events]\nFormat: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n'+rows.join('\n')+'\n','utf8');
    const args=['-f','lavfi','-i','color=c=0x'+bg+':s='+w+'x'+h+':r=24'],filters=[];
    images.forEach(({name,x,y,sx,sy},j)=>{
      args.push('-i',name);filters.push('['+(j+1)+':v]scale='+sx+':'+sy+':force_original_aspect_ratio=decrease[im'+j+']');
      filters.push((j?'[bg'+(j-1)+']':'[0:v]')+'[im'+j+']overlay='+x+':'+y+'[bg'+j+']');
    });
    filters.push((images.length?'[bg'+(images.length-1)+']':'[0:v]')+'subtitles='+ass+'[out]');
    await ff(dir,[...args,'-filter_complex_threads','2','-filter_complex',filters.join(';'),'-map','[out]','-frames:v','1','-threads','1',out]);
    pages.push({n:id,title,text:plain.join(' ')});
  }
  return {total:list.length,pages,approximation:true,limited};
}
