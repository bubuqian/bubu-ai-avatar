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
function wrap(s,budget,keepNumbers=false){
  const out=[];let line='',used=0;
  const tokens=keepNumbers?(txt(s).match(/[+\-−]?\d+(?:[.,]\d+)*[%‰]?|./gu)||[]):txt(s);
  for(const c of tokens){
    const n=/[\u2e80-\uffef]/u.test(c)?2:c.length;
    if(keepNumbers&&n>budget)return null;
    if(used+n>budget){out.push(line.trim());line='';used=0;}
    line+=c;used+=n;
  }if(line.trim())out.push(line.trim());return out;
}
function presentationParts(bytes){
  const get=zipParts(bytes),presentation='ppt/presentation.xml',root=tree(get(presentation)),rel=links(get,presentation);
  const list=deep(root,'sldId').map(n=>rel.get(n.a['r:id'])).filter(n=>typeof n==='string'&&/^ppt\/slides\/[^/]+\.xml$/u.test(n));
  return {get,root,list};
}
const texts=node=>kids(child(node,'txBody'),'p').map(p=>deep(p,'t').map(n=>n.text).join('').trim()).filter(Boolean);
// Notes are private. Return a separate local field, never append it to page
// evidence. Only the body placeholder counts, not dates, footers or page numbers.
function noteBody(get,refs){
  const key=[...refs.values()].find(n=>/^ppt\/notesSlides\/[^/]+\.xml$/u.test(n));
  if(!key)return {};
  const shapes=deep(tree(get(key)),'sp');
  const body=shapes.filter(s=>deep(child(s,'nvSpPr'),'ph')[0]?.a.type==='body')
    .flatMap(texts).join(' ').replace(/[\s\x00-\x1f\x7f]+/gu,' ').trim();
  if(!body)return {};
  const speakerNotes=body.slice(0,P_LIMIT.pageText).replace(/[\ud800-\udbff]$/u,'');
  return {speakerNotes,...(speakerNotes.length<body.length?{speakerNotesTruncated:true}:{})};
}
// Some Office converters omit hidden slides. Do not associate a private note
// with the wrong page, or let optional metadata break a successful native export.
export async function officeNotes(file,deck){
  const {get,list}=presentationParts(await readFile(file));
  if(list.length!==deck.total||deck.pages.some((p,i)=>p.n!==i+1))return;
  const notes=deck.pages.map(({n})=>noteBody(get,links(get,list[n-1])));
  notes.forEach((body,i)=>Object.assign(deck.pages[i],body));
}

// Read cached points only. Never dereference spreadsheets, formulae or external
// links. Join by OOXML point index (sparse caches must not shift a series).
function chartEvidence(get,part){
  if(!/^ppt\/charts\/[^/]+\.xml$/u.test(part||''))return '';
  const chart=deep(tree(get(part)),'chart')[0];
  const points=node=>new Map(deep(node,'pt').map(p=>[p.a.idx,child(p,'v')?.text.trim()])
    .filter(([idx,v])=>/^\d+$/u.test(idx)&&v));
  const rows=[deep(child(chart,'title'),'t').map(t=>t.text).join('')];
  for(const series of deep(child(chart,'plotArea'),'ser')){
    const title=deep(child(series,'tx'),'v')[0]?.text?.trim();
    const labels=points(child(series,'cat')||child(series,'xVal'));
    const data=child(series,'val')||child(series,'yVal');
    const format=deep(data,'formatCode')[0]?.text;
    const values=[];
    for(const [id,value] of points(data)){
      const label=labels.get(id);
      // Preserve the stored numbers (not guessed/scaled percentages).
      if(label&&values.length<100)values.push(label.slice(0,120)+': '+value.slice(0,80));
    }
    if(values.length)rows.push([title,format&&format.includes('%')?'% (raw)':'',values.join(' | ')].filter(Boolean).join(' · '));
  }
  return rows.filter(Boolean).join(' ; ');
}
const enabled=v=>v==='1'||v==='true';
function dark(fill){
  const [r,g,b]=fill.match(/../gu).map(v=>parseInt(v,16));
  return r*.30+g*.59+b*.11<140;
}
function rectangle(x,y,w,h,fill){
  return '{\\an7\\pos('+x+','+y+')\\p1\\1c&H'+bgr(fill)+'&}m 0 0 l '+w+' 0 l '+w+' '+h+' l 0 '+h+'{\\p0}';
}
// DrawingML uses relative column/row sizes; align every edge to the frame,
// including the final one. A span owner consumes its continuation cells.
function edges(sizes,start,length){
  const sum=sizes.reduce((a,b)=>a+b,0);
  let offset=0;
  return [start,...sizes.map(n=>start+Math.round((offset+=n)/sum*length))];
}
function tableSlide(table,b,fit,add,issues){
  const rows=kids(table,'tr'),columns=kids(child(table,'tblGrid'),'gridCol');
  const cells=rows.map(row=>kids(row,'tc'));
  const paragraphs=cells.map(row=>row.map(texts));
  const text=paragraphs.some(row=>row.some(lines=>lines.length))
    ?paragraphs.map(row=>row.map(lines=>lines.join(' ')).join(' | ')).join(' ; '):'';
  const cols=columns.length||cells[0]?.length;
  // Prevent malformed spans or giant tables from inflating the ASS/FFmpeg job.
  if(!rows.length||!cols||rows.length*cols>640||cells.some(row=>row.length!==cols)){
    issues.add('table');return text;
  }
  const weight=n=>Number(n)>0&&Number(n)<1e10?Number(n):1;
  const x=edges(cells[0].map((_,j)=>weight(columns[j]?.a.w)),b.x,b.sx);
  const y=edges(rows.map(row=>weight(row.a.h)),b.y,b.sy);
  const occupied=cells.map(()=>Array(cols).fill(false));
  add(1,rectangle(b.x,b.y,b.sx,b.sy,'8492A1'));
  for(const [i,row] of cells.entries())for(const [j,cell] of row.entries()){
    const content=paragraphs[i][j],continuation=enabled(cell.a.hMerge)||enabled(cell.a.vMerge);
    if(occupied[i][j]){
      if(!continuation||content.length)issues.add('table');
      continue;
    }
    if(continuation)issues.add('table');
    const span=(raw,max)=>{
      if(!raw)return 1;
      const n=Number(raw);
      if(!Number.isInteger(n)||n<1||n>max){issues.add('table');return 1;}
      return n;
    };
    const endRow=i+span(cell.a.rowSpan,rows.length-i),endCol=j+span(cell.a.gridSpan,cols-j);
    for(let r=i;r<endRow;r++){
      if(occupied[r].slice(j,endCol).some(Boolean))issues.add('table');
      occupied[r].fill(true,j,endCol);
    }
    const width=x[endCol]-x[j],height=y[endRow]-y[i];
    if(width<3||height<3){issues.add('table');continue;}
    const p=child(child(cell,'txBody'),'p'),pr=child(p,'pPr');
    const style=deep(p,'rPr')[0]||child(pr,'defRPr');
    const ink=color(child(style,'solidFill'),'');
    // Theme fills may be absent. Keep an explicit ink color readable instead
    // of blindly putting e.g. dark header text on a dark fallback background.
    const darkBackground=ink?!dark(ink):i===0;
    const fill=color(child(child(cell,'tcPr'),'solidFill'),darkBackground?'20354B':i%2?'FFFFFF':'ECF2F7');
    add(1,rectangle(x[j]+1,y[i]+1,width-2,height-2,fill));
    if(!content.length)continue;
    const fg=bgr(ink||(dark(fill)?'FFFFFF':'142031')),bold=enabled(style?.a.b)||(!style?.a.b&&i===0);
    const pad=Math.max(3,Math.min(10,Math.floor(width*.05)));
    const usable=width-2*pad,alignment=pr?.a.algn;
    const anchor=alignment==='ctr'?5:alignment==='r'?6:4;
    const left=x[j]+(anchor===5?Math.round(width/2):anchor===6?width-pad:pad);
    let fs=range(Math.round((Number(style?.a.sz)||1650)/100*12700*fit),13,60);
    let lines,step;
    if(content.join('').length>1024){issues.add('table');continue;}
    for(;fs>=12;fs--){
      const budget=Math.floor(usable/(fs*(bold?0.67:0.62)));
      if(budget<2)continue;
      // A number split across lines can be misread as two separate values.
      // Shrink the text before wrapping, and never split a numeric token.
      lines=content.flatMap(str=>wrap(str,budget,true));
      if(lines.includes(null))continue;
      step=Math.ceil(fs*1.22);
      if(lines.length*step<=height-4)break;
    }
    if(fs<12||!lines?.length){issues.add('table');continue;}
    const mid=y[i]+(height-(lines.length-1)*step)/2;
    lines.forEach((str,k)=>add(2,'{\\an'+anchor+'\\pos('+left+','+Math.round(mid+k*step)+')\\fs'+fs+'\\b'+Number(bold)+'\\1c&H'+fg+'&}'+str));
  }
  return text;
}
export async function basicPptx(file,dir){
  const {get,list,root}=presentationParts(await readFile(file));
  if(!list.length)throw Error('PPTX 没有可读取的幻灯片；请从 PowerPoint 导出 PDF');
  const extent=deep(root,'sldSz')[0]?.a||{},cx=Number(extent.cx)||12192000,cy=Number(extent.cy)||6858000;
  if(cx<=0||cy<=0||cx/cy>6||cy/cx>6)throw Error('PPTX 页面比例超出支持范围');
  const fit=1440/Math.max(cx,cy),w=Math.round(cx*fit/2)*2,h=Math.round(cy*fit/2)*2,pages=[];
  let limited=false;
  for(const [i,part] of list.slice(0,P_LIMIT.pages).entries()){
    const id=i+1,slide=tree(get(part)),body=deep(slide,'spTree')[0];
    if(!body)throw Error('读取不到第 '+id+' 页');
    const rows=[],images=[],plain=[],refs=links(get,part),issues=new Set();let title='',fallbackY=44,tableCount=0;
    const add=(layer,str)=>rows.push('Dialogue: '+layer+',0:00:00.00,0:00:01.00,Slide,,0,0,0,,'+str);
    function box(shape){
      const f=child(shape,'xfrm')||deep(child(shape,'spPr'),'xfrm')[0],off=child(f,'off')?.a,ext=child(f,'ext')?.a;
      const bounded=off&&ext&&[off.x,off.y,ext.cx,ext.cy].every(v=>Number.isFinite(Number(v)));
      if(shape.n==='graphicFrame'&&(!bounded||Number(f.a.rot)||Number(ext.cx)<=0||Number(ext.cy)<=0))issues.add('table');
      if(!bounded){const y=fallbackY;fallbackY+=Math.max(68,h*.17);return {x:43,y,sx:w-86,sy:Math.max(62,h-y-24)};}
      const x=range(Math.round(Number(off.x)*fit),0,w-2),y=range(Math.round(Number(off.y)*fit),0,h-2);
      return {x,y,sx:range(Math.round(Number(ext.cx)*fit),2,w-x),sy:range(Math.round(Number(ext.cy)*fit),2,h-y)};
    }
    for(const shape of body.c){
      if(shape.n==='pic'){
        const src=refs.get(deep(shape,'blip')[0]?.a['r:embed']),media=src&&/^ppt\/media\/[^/]+\.(png|jpe?g)$/iu.test(src)?get(src):null;
        if(!media||images.length>=20){issues.add('object');continue;}
        const ext=src.toLowerCase().endsWith('.png')?'png':'jpg',name='page-'+id+'-image-'+images.length+'.'+ext;
        await writeFile(join(dir,name),media,{flag:'wx'});images.push({...box(shape),name});continue;
      }
      if(shape.n==='graphicFrame'){
        const data=child(child(shape,'graphic'),'graphicData'),table=child(data,'tbl'),chart=child(data,'chart');
        if(table){
          tableCount++;
          plain.push(tableSlide(table,box(shape),fit,add,issues));continue;
        }
        if(chart){
          issues.add('chart');
          try{plain.push(chartEvidence(get,refs.get(chart.a['r:id'])));}catch{/* Keep unrelated content available. */}
          continue;
        }
      }
      if(shape.n!=='sp'){
        if(['graphicFrame','grpSp','cxnSp'].includes(shape.n)){
          issues.add('object');plain.push(...deep(shape,'t').map(n=>n.text.trim()).filter(Boolean));
        }
        continue;
      }
      const sp=child(shape,'spPr'),shapeColor=color(child(sp,'solidFill'),''),b=box(shape);
      if(shapeColor)add(1,rectangle(b.x,b.y,b.sx,b.sy,shapeColor));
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
          if(y+fs>b.y+b.sy||y+fs>h){issues.add('text');break;}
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
    let notes={};
    try{notes=noteBody(get,refs);}catch{/* Optional notes are not slide evidence. */}
    const text=plain.join(' ');
    if(text.length>P_LIMIT.pageText)issues.add('text');
    if(issues.size)limited=true;
    pages.push({n:id,title,text,...(tableCount?{tableCount}:{}),...notes,
      ...(issues.size?{issues:[...issues]}:{})});
  }
  return {total:list.length,pages,approximation:true,limited};
}
