import test from 'node:test';
import assert from 'node:assert/strict';
import {copyFile,mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,basename,dirname} from 'node:path';
import {Readable} from 'node:stream';
import {crc32} from 'node:zlib';
import {presentationSources} from './presentation-source.mjs';
import {selectUiLanguage,t as message} from './dist/ui-language.js';

// Small in-memory OOXML package. No external ZIP utility or Office dependency.
function fixture(){
  const local=[],central=[];
  let offset=0;
  const files={
    'ppt/presentation.xml':'<p:presentation><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
    'ppt/_rels/presentation.xml.rels':'<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/></Relationships>',
    'ppt/slides/slide1.xml':'<p:sld><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>第一张 Slide A</a:t></a:r></a:p></p:txBody></p:sp><p:graphicFrame/></p:spTree></p:cSld></p:sld>',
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
