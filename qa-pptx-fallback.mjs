import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename,dirname} from 'node:path';
import {Readable} from 'node:stream';
import {crc32} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {presentationSources} from './presentation-source.mjs';
import {presentationInput} from './presentation-plan.mjs';
import {officeNotes} from './deck-pptx.mjs';
import {selectUiLanguage,t as message} from './dist/ui-language.js';

// Small in-memory OOXML package. No external ZIP utility or Office dependency.
function fixture(parts={}){
  const local=[],central=[];
  let offset=0;
  const files={
    'ppt/presentation.xml':'<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels':'<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>',
    'ppt/slides/slide1.xml':'<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>第一张 Slide A</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame/></p:spTree></p:cSld></p:sld>',
    ...parts,
  };
  for(const [name,content] of Object.entries(files)){
    const p=Buffer.from(name),b=Buffer.from(content),crc=crc32(b),a=Buffer.alloc(30),c=Buffer.alloc(46);
    a.writeUInt32LE(0x04034b50);a.writeUInt32LE(crc,14);a.writeUInt32LE(b.length,18);a.writeUInt32LE(b.length,22);a.writeUInt16LE(p.length,26);
    c.writeUInt32LE(0x02014b50);c.writeUInt32LE(crc,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(p.length,28);c.writeUInt32LE(offset,42);
    local.push(a,p,b);central.push(c,p);offset+=a.length+p.length+b.length;
  }
  const end=Buffer.alloc(22),body=Buffer.concat(central),count=Object.keys(files).length;
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(count,8);end.writeUInt16LE(count,10);end.writeUInt32LE(body.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,body,end]);
}

async function importer(t,overrides={}){
  const root=await mkdtemp(join(tmpdir(),'avatar-pptx-'));
  // node -v stands in for a successful version check only. All parsing,
  // FFmpeg rendering, registration, probing and re-opening are real.
  const vars={AVATAR_POWERPOINT_EXPORT:'0',AVATAR_SOFFICE:join(root,'missing-office'),
    AVATAR_PDFINFO:process.execPath,AVATAR_PDFTOPPM:process.execPath,...overrides};
  for(const [name,value] of Object.entries(vars)){
    const prev=process.env[name];
    t.after(()=>{if(prev===undefined)delete process.env[name];else process.env[name]=prev;});
    process.env[name]=value===null?join(root,'absent-'+name):value;
  }
  const registered=[];
  const store=await presentationSources(root,async p=>{
    registered.push(p);
    await copyFile(p,join(root,'preview.png'));
    return 'preview.png';
  });
  const add=(ext='.pptx',data=fixture())=>store.add('project',{ext,name:'课件 A'+ext,stream:Readable.from([data])});
  return {root,store,registered,add};
}
for(const [scenario,vars,reason] of [
  ['no Office selected',{AVATAR_SOFFICE:''},undefined],
  ['missing pdfinfo',{AVATAR_PDFINFO:null},'poppler'],
  ['missing pdftoppm',{AVATAR_PDFTOPPM:null},'poppler'],
  ['unavailable office converter',{},'converter'],
]){
  test('PPTX preview and project reopen: '+scenario,async t=>{
    const {root,store,registered,add}=await importer(t,vars);
    const deck=await add();
    assert.equal(deck.approximation,true);
    assert.equal(deck.limited,true);
    assert.equal(deck.fallback,reason);
    assert.equal(registered.length,1);
    assert.equal(basename(dirname(registered[0])),reason?'basic':deck.id);
    assert.deepEqual(await store.read(deck.id,'project'),deck);
    assert.equal(deck.pages[0].text,'第一张 Slide A');
    assert.equal(deck.pages[0].width/deck.pages[0].height,4/3);
    const png=await readFile(join(root,deck.pages[0].asset));
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert(png.length>1500);
  });
}
test('legacy PPT and invalid PPTX are not presented as successful slides',async t=>{
  const {add,registered}=await importer(t,{AVATAR_PDFINFO:null});
  await assert.rejects(add('.ppt'),/LibreOffice/u);
  await assert.rejects(add('.pptx',Buffer.from('invalid PPTX')),/PPTX/u);
  assert.equal(registered.length,0);
});
const slide=shapes=>'<p:sld><p:cSld><p:spTree>'+shapes+'</p:spTree></p:cSld></p:sld>';
const frame=data=>'<p:graphicFrame><p:xfrm><a:off x="914400" y="685800"/><a:ext cx="7315200" cy="5486400"/></p:xfrm><a:graphic><a:graphicData>'+data+'</a:graphicData></a:graphic></p:graphicFrame>';
const cell=(text,span='')=>'<a:tc '+span+'><a:txBody><a:p><a:r><a:rPr sz="2600"/><a:t>'+text+'</a:t></a:r></a:p></a:txBody></a:tc>';
const table=rows=>frame('<a:tbl><a:tblGrid><a:gridCol w="1"/><a:gridCol w="1"/></a:tblGrid>'+
  rows.map(r=>'<a:tr h="1">'+r+'</a:tr>').join('')+'</a:tbl>');
test('native tables map rows, spans and actual glyphs to the slide PNG; notes remain opt-in',async t=>{
  const {store,add,registered}=await importer(t,{AVATAR_SOFFICE:''});
  const note=(type,text)=>'<p:sp><p:nvSpPr><p:nvPr><p:ph type="'+type+'"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>'+text+'</a:t></a:r></a:p></p:txBody></p:sp>';
  const doc=fixture({
    'ppt/slides/slide1.xml':slide(table([cell('Visitors','gridSpan="2"')+cell('','hMerge="1"'),
      cell('A 版')+cell('B 版'),cell('760 / 1000，76%')+cell('490 / 1000，49%')])),
    'ppt/slides/_rels/slide1.xml.rels':'<Relationships><Relationship Id="n" Target="../notesSlides/notesSlide7.xml"/></Relationships>',
    'ppt/notesSlides/notesSlide7.xml':slide(note('dt','private date')+note('body','南门 Entrance')+note('sldNum','p3')),
  });
  const deck=await add('.pptx',doc),[p]=deck.pages;
  assert.equal(deck.limited,false);
  assert.equal(p.tableCount,1);
  assert.equal(p.issues,undefined);
  assert.match(p.text,/A 版 \| B 版 ; 760 \/ 1000，76% \| 490 \/ 1000，49%/u);
  assert.equal(p.speakerNotes,'南门 Entrance');
  const input=presentationInput(deck,{mode:'director',pages:[1],runtime:60,language:'zh'});
  assert.doesNotMatch(JSON.stringify(input),/南门|Entrance|private date/u);
  assert.deepEqual(await store.read(deck.id,'project'),deck);
  const source=join(dirname(registered[0]),'source.pptx'),native={total:1,pages:[{n:1}]};
  await officeNotes(source,native);
  assert.equal(native.pages[0].speakerNotes,p.speakerNotes);
  const misaligned={total:2,pages:[{n:1}]};
  await officeNotes(source,misaligned);
  assert.equal(misaligned.pages[0].speakerNotes,undefined);
  // Inspect decoded interior pixels, not just the text layer or the file size.
  const {stdout}=await promisify(execFile)(process.env.AVATAR_FFMPEG||'ffmpeg',
    ['-v','error','-i',registered[0],'-pix_fmt','gray','-f','rawvideo','-frames:v','1','pipe:1'],
    {encoding:'buffer',maxBuffer:4*1024*1024,windowsHide:true});
  const pixel=(x,y)=>stdout[p.width*y+x];
  assert(pixel(30,30)>235);
  assert(pixel(720,140)<95); // merged header should have no center divider
  for(const left of [151,727]){
    let ink=0;
    for(let y=794;y<862;y++)for(let x=left;x<left+460;x++)if(pixel(x,y)<110)ink++;
    assert(ink>250,'missing bottom row value in rendered cell at x='+left);
  }
});
test('partial PPTX import marks the affected page and keeps sparse chart cache pairs, never formulas',async t=>{
  const {add}=await importer(t,{AVATAR_SOFFICE:''});
  const pt=(i,v)=>'<c:pt idx="'+i+'"><c:v>'+v+'</c:v></c:pt>';
  const doc=fixture({
    'ppt/slides/slide1.xml':slide(table([cell('broken')])+frame('<c:chart r:id="chart1"/>')),
    'ppt/slides/_rels/slide1.xml.rels':'<Relationships><Relationship Id="chart1" Target="/ppt/charts/chart1.xml"/></Relationships>',
    'ppt/charts/chart1.xml':'<c:chartSpace><c:chart><c:plotArea><c:barChart><c:ser><c:tx><c:v>Visits</c:v></c:tx>'+
      '<c:cat><c:strRef><c:f>private-sheet-name</c:f><c:strCache>'+pt(0,'Mon')+pt(1,'Tue')+'</c:strCache></c:strRef></c:cat>'+
      '<c:val><c:numRef><c:numCache>'+pt(1,34)+'</c:numCache></c:numRef></c:val></c:ser></c:barChart></c:plotArea></c:chart></c:chartSpace>',
  });
  const deck=await add('.pptx',doc),[page]=deck.pages;
  assert.equal(deck.limited,true);
  assert.deepEqual(page.issues,['table','chart']);
  assert.match(page.text,/Visits · Tue: 34/u);
  assert.doesNotMatch(page.text,/private-sheet-name|Mon/u);
});
test('long notes are review-only and clipped at a safe Unicode boundary',async t=>{
  const {add}=await importer(t,{AVATAR_SOFFICE:''});
  const intro='a'.repeat(1599);
  const doc=fixture({
    'ppt/slides/_rels/slide1.xml.rels':'<Relationships><Relationship Id="n" Target="../notesSlides/notesSlide1.xml"/></Relationships>',
    'ppt/notesSlides/notesSlide1.xml':slide('<p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>'+intro+'🌍</a:t></a:r></a:p></p:txBody></p:sp>'),
  });
  const [page]=(await add('.pptx',doc)).pages;
  assert.equal(page.speakerNotes,intro);
  assert.equal(page.speakerNotesTruncated,true);
  assert(!page.text.includes(intro));
});
test('fallback notes explain the approximation in both interface languages',()=>{
  for(const lang of ['en','zh']){
    selectUiLanguage(lang,{remember:false});
    for(const id of ['deck.popplerFallback','deck.converterFallback','deck.pptSource','deck.exactPDF']){
      const text=message(id);
      assert(text.length>12);
      assert.equal(/\p{Script=Han}/u.test(text),lang==='zh');
    }
  }
});
