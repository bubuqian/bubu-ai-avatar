import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkGraphic,numerals,parsePresentation,presentationInput,validateStudioEvidence,
} from './presentation-plan.mjs';

const page={n:1,title:'新人首轮通过率',text:'新人首轮通过率 旧版 760 / 1000，76% 新版 490 / 1000，49%。',asset:'a-1234567812345678.png'};
const deck={id:'deck-aabbccddeeff11223344',pages:[page]};
const input=presentationInput(deck,{mode:'studio',language:'zh',runtime:15,pages:[1]});
const graphic={kind:'bars',title:'首轮结果',summary:'',unit:'%',animation:'reveal',
  items:[{label:'旧版',value:'76'},{label:'新版',value:'49'}]};
const scene={layout:'board',motion:'steady',pages:[1],evidence:[{page:1,quote:page.text}],
  text:'首轮结果：旧版通过率是 76%，新版是 49%。',graphic};
const parse=(s,planning=true)=>parsePresentation({title:'试用结果',outline:'看看两版数据',segments:[s]},input,deck,{planning}).scenes[0];

test('only complete thousands groups are folded, never Chinese list separators',()=>{
  assert.deepEqual(numerals(page.text),['760','1000','76%','490','1000','49%']);
  assert.deepEqual(numerals('１，２３４；1,234,567.89，98.5％；−34，−3.25 ‰。'),['1','234','1234567.89','98.5%','-34','-3.25‰']);
  assert.deepEqual(numerals('1,000 people,  1000,76%, 20,30, 10, 11.0 %'),['1000','1000','76%','20','30','10','11.0%']);
});

test('explicit spoken rates normalize without interpreting ordinary Chinese numbers',()=>{
  assert.deepEqual(numerals('第三轮，两个版本，新老各占一半。'),[]);
  assert.deepEqual(numerals('百分之零、百分之十、百分之十二、百分之七十六、百分之百、百分之一百零三、百分之一百二十'),
    ['0%','10%','12%','76%','100%','103%','120%']);
  assert.deepEqual(numerals('负百分之零点五，百分之负十七，千分之五，百分之３.２。'),
    ['-0.5%','-17%','5‰','3.2%']);
  assert.deepEqual(numerals('百分之一百二'),['百分之一百二']); // do not silently choose 102 or 120
});

test('spoken percentages are checked against Arabic figures and vice versa',()=>{
  const spoken={...scene,text:'试用结果是旧版百分之七十六，新版百分之四十九。'};
  const approved=parse(spoken);
  assert.equal(approved.text,spoken.text);
  validateStudioEvidence(approved,deck);
  for(const wrong of ['百分之七十七','千分之七十六','负百分之七十六','百分之七十六点五','百分之一百二']){
    const claim={...spoken,text:spoken.text.replace('百分之七十六',wrong)};
    assert.throws(()=>parse(claim),/unsupported figure/u);
    assert.throws(()=>validateStudioEvidence(claim,deck),{uiId:'animation.studioEvidence'});
  }
  const sentence='旧版百分之七十六，新版百分之四十九。';
  checkGraphic(graphic,[sentence]);
  assert.throws(()=>checkGraphic({...graphic,unit:'‰'},[sentence]),/数据未见/u);
  assert.throws(()=>checkGraphic({...graphic,summary:'最高百分之九十'},[sentence]),/unsourced/u);
  assert.throws(()=>checkGraphic(graphic,['旧版七十六人，新版四十九人。']),/数据未见/u);
});

test('both initial planning and later animation validation use the same source numbers',()=>{
  const planned=parse(scene);
  assert.deepEqual(planned.graphic.items,graphic.items);
  assert.deepEqual(validateStudioEvidence(planned,deck),scene.evidence);
  for(const value of ['100076%','77%','−76%','76‰','76']){
    const wrong={...scene,text:scene.text.replace('76%',value)};
    assert.throws(()=>parse(wrong),/Segment 1.*unsupported figure/u);
    assert.throws(()=>validateStudioEvidence(wrong,deck),{uiId:'animation.studioEvidence'});
  }
  assert.throws(()=>parse({...scene,evidence:[{page:1,quote:'并不存在的原文'}]}),/未匹配/u);
  assert.throws(()=>validateStudioEvidence(planned,deck,{1:'替换原文后本页没有数据。'}),{uiId:'animation.studioEvidence'});
});

test('a missing title can reuse selected wording only in the automatic draft',()=>{
  const draft={...scene,graphic:{...graphic,title:''}};
  assert.equal(parse(draft).graphic.title,page.title);
  assert.equal(draft.graphic.title,'');
  assert.throws(()=>parse(draft,false),/Segment 1 graphic.*title/u);
  const compare={...graphic,kind:'compare',title:''};
  assert.equal(parse({...scene,graphic:compare}).graphic.title,'旧版 / 新版');
  for(const kind of ['org','branch']){
    assert.throws(()=>parse({...scene,graphic:{...compare,kind}}),/title/u);
  }
  const unsafe={...scene,graphic:{...graphic,title:'虚构 999 人'}};
  assert.throws(()=>parse(unsafe),/unsourced/u);
});

test('do not append category names to prose or remove a real or disputed measurement',()=>{
  const flow={...graphic,kind:'flow',unit:'测试阶段',items:[
    {label:'初次测试',value:'先看旧版'},{label:'对照测试',value:'新版达到49%'}]};
  const planned=parse({...scene,graphic:flow});
  assert.equal(planned.graphic.unit,'');
  assert.deepEqual(planned.graphic.items,flow.items);
  validateStudioEvidence(planned,deck);
  assert.throws(()=>parse({...scene,graphic:flow},false),/exact unit/u);
  assert.throws(()=>parse({...scene,graphic:{...flow,items:[flow.items[0],{label:'新版',value:'新版达到55%'}]}}),/数据未见/u);
  const compare={...graphic,kind:'compare',unit:'千克',items:[
    {label:'旧版',value:'760'},{label:'新版',value:'490'}]};
  assert.throws(()=>parse({...scene,graphic:compare}),/exact unit/u);
  assert.throws(()=>parse({...scene,graphic:{...graphic,unit:'千克'}}),/数据未见/u);
});

test('numbers and measurement suffixes cannot be assembled across sources',()=>{
  const metric=(value,unit)=>({...graphic,kind:'number',items:[{label:'实测',value}],unit});
  checkGraphic(metric('1234.5','kg'),['Weight: 1,234.5 kg.']);
  checkGraphic(metric('45','%'),['人数 900，45％。']);
  assert.throws(()=>checkGraphic(metric('90045','%'),['人数 900，45％。']));
  assert.throws(()=>checkGraphic(metric('1234','kg'),['1，234 kg。']));
  assert.throws(()=>checkGraphic(metric('45','%'),['实测 45','% of the team']));
  assert.throws(()=>checkGraphic(metric('45','kg'),['实测 45','kg/m²']));
  assert.throws(()=>checkGraphic(metric('45','m'),['实测 45 ms']));
});
