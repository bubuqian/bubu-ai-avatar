// These are fixed boundaries in the *bundled* Kit22 v1 drawings, never input
// HTML. Keep precomputed textures outside seek(), and omit all sample wording,
// fixed-count layouts and mock broadcasts. A changed plate needs a new adapter.
export function boardArt(key,source){
  function cut(from,to){
    const start=source.indexOf(from),end=source.indexOf(to,start+from.length);
    if(start<0||end<0)throw Error('模板绘图版本不匹配 / Incompatible template drawing: '+key);
    return source.slice(start,end);
  }
  const factory=(frame,init='')=>
    'function artwork(c,copy,title,id){\n'+init+'\nreturn function(t,focus){\n'+frame+'\n}}';
  switch(key){
    case 'press':
      return factory(
        cut('const settle=ease','print(t);')+
        'return {oval,grain,finish(){'+cut("c.save();c.globalCompositeOperation='overlay'","window.avatarAnimation")+'};',
        cut("const ink='#36211a'","const text=(s,x,y"));
    case 'orbit':
      return factory('const ctx=c;'+cut('ctx.drawImage(backdrop.canvas','ctx.save();ctx.translate(0,16+')+
        'return {stops};',
        'const ctx=c;'+cut('const {sin,cos,PI','const rows=[')+cut('function orbitLine','function seek'));
    case 'toy':
      return factory('curtains();return {star,marble,plinth,camera,board,phone,melon,grape,sea,soda,gold,cream,rim,pop};',
        cut('const tau=Math.PI*2','function heading'));
    case 'ink':
      return factory(cut('c.drawImage(paper,0,0)','lettering(t);')+
        'return {brush,kaishu,rice};',
        'const out=c;'+cut("const ink='#142520'","function vertical").replace("let c=out,seed","let seed"));
    case 'arcade':
      return factory('scene(t);return {};',
        'function scene(t){const view=c;gridPaint(view,t)} function gridPaint(view,t){const grid=document.createElement("canvas");'+
        cut('grid.width=320','function sign(t)')+
        'const tick=F(t*18)/18;sky(tick);stage(tick);'+cut('for(const x of [49,271])','view.textBaseline=')+'}');
    case 'signal':
      return factory("box(0,0,1280,720,ink);return {star,broadcast,chart,voice};",
        cut("const ink='#101015'","function crop(")+cut('function star(','function headline(')+
        cut('function broadcast(','const columns=['));
    case 'evergreen':
      return factory(cut('const pair=id===','if(pair){')+
        'local(941,350,2.45*(.95+.05*ease(t/.8)),()=>{'+
        cut('disc(0,0,111','local(0,active===')+
        'local(0,0,.8+.14*ease(focus.age*4),()=>focus.empty?glint(0,0,61):symbol(focus.index));});c.restore();return {};');
    case 'rush':
      return factory(cut('const tau=2*Math.PI','const words=String')+
        cut("const blue='#003ed2'","at(310,348,")+'return {path,grad};');
    case 'glass':
      return factory(cut('const {min,max,cos','const items=copy')+
        'const items=copy;'+cut('function colors(','const reveal=ease(')+'return {glass,icon};');
    case 'pulse':
    case 'speed':{
      const shared=cut('const {sin,cos,PI,abs}', 'const head=String')+
        cut('function group(', 'function '+key+'()');
      if(key==='pulse')return factory(shared+cut("const acid='#dbff00'",'group(41,54,')+'return {};');
      return factory(shared+cut("const red='#ff4b17'",'const index=Math.min')+
        'const index=focus.index,n=index+focus.age;if(!focus.empty){'+cut('const z=t<.9','group(86,0,')+'}return {};');
    }
    case 'quiet':
      return factory(cut('const process=id===','if(!process){')+
        'box(0,0,1280,205,red);grain();c.restore();return {illustration};');
    case 'build':
      return factory(cut("const ink='#0b213b'",'const hx=ease(').replace('if(j!==2){','if(j!==copy.length-1){')+
        'c.restore();return {styles,section,grad,floated,smallShape,snap};');
    case 'insight':
      return factory(cut('const pi=Math.PI','function host(')+
        cut("box(0,0,1280,720,'#f5f1e4'","group(915,351,")+'return {show};');
    case 'lab':
      return factory(cut('const {PI,sin,cos','const sound=')+cut('const go=','function spool(')+
        cut('box(0,0,1280,720,0,grad(0,640','const z=.86')+
        'go(640,365,-.026,()=>{'+cut('for(let j=-24;j<25','if(ledge>0)')+
        '});return {clipWire,shadow,grad};');
    case 'stage':
      return factory(cut('const alt=id===','const focused=')+cut('const local=','if(!alt){')+
        'c.restore();return {block};');
    case 'wild':
      return factory(cut("const gold='#ffcf00'","function signal(){").replace('else type(String(step+1)',"else if(!focus.empty)type(String(step+1)")+
        "rect(0,0,1280,720,radial(93,0,795,'#2f3535','#161a1b','#07090a'));optics();return {};");
    case 'world':
    case 'ticker':
      return factory('studio(c,t,id);return {};',cut('const studio=function studio',',sampleFeed=')+';');
    case 'neon':
      return factory(cut('const alt=id===','const parts=title.split')+
        cut('const view=(x,y,f)','const top=alt?').replace('else text(num(at)',"else if(focus.empty)arc(0,0,78,78,col,8);else text(num(at)")+
        'c.restore();return {headline,slash};');
    default:throw Error('未知图解模板 / Unknown board template: '+key);
  }
}
