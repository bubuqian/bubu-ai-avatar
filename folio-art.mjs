// First-party cut-paper props. Pure Canvas2D and an absolute clock; no SVG,
// external font, browser animation loop or pre-rendered artwork is required.
export function drawProp(c,subject,t,progress){
  const ink='#171c30',paper='#fffaf0',blue='#3348ff',red='#ff522c',lilac='#c2b6ff',yellow='#ffda49',mint='#87f0c4';
  const tau=Math.PI*2, bob=Math.sin(t*2.34);
  function group(x,y,angle,draw){
    c.save();c.translate(x,y);c.rotate(angle);draw();c.restore();
  }
  function grad(x,y,u,v,...colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));return g;
  }
  function fill(color,border,w=2){
    if(color){c.fillStyle=color;c.fill()}
    if(border){c.lineWidth=w;c.strokeStyle=border;c.stroke()}
  }
  function box(x,y,w,h,r,color,border,weight){
    c.beginPath();c.roundRect(x,y,w,h,r);fill(color,border,weight);
  }
  function disc(x,y,r,color,border,weight){
    c.beginPath();c.arc(x,y,r,0,tau);fill(color,border,weight);
  }
  function path(d,color,border,width){
    c.beginPath();d.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
    if(color)c.closePath();fill(color,border,width);
  }
  function star(x,y,r,color){
    group(x,y,t*.85,()=>{const points=[];
      for(let i=0;i<8;i++){const a=i*tau/8,d=i%2?r*.26:r;points.push([Math.cos(a)*d,Math.sin(a)*d])}
      path(points,color);
    });
  }
  function sticker(x,y,r,color,body){
    group(x,y,.12*bob,()=>{
      disc(0,4,r+1,ink);disc(0,0,r+2,paper);disc(0,0,r,color);body();
    });
  }
  function click(x,y){
    group(x,y,-.35+.1*bob,()=>{
      const outline=[[0,0],[6,40],[15,31],[23,45],[31,41],[23,27],[37,26]];
      path(outline,ink,paper,4);path(outline,ink);
    });
  }
  function face(x,y,r,color){
    group(x,y,-.12,()=>{
      disc(0,0,r,color,ink,2.5);
      for(const x of [-.23,.23])box(r*x-r*.05,-r*.36,r*.12,r*.36,r*.06,ink);
      c.beginPath();c.arc(0,r*.01,r*.55,.2,Math.PI-.2);fill(null,ink,3);
    });
  }
  function page(x,y,angle,width,height,color){
    group(x,y,angle,()=>{
      box(-width/2,-height/2,width,height,8,color,ink);
      for(let i=0;i<4;i++)box(-width*.36,-height*.32+12*i,width*(i===3?.36:.7),4,2,ink);
    });
  }
  c.save();c.lineJoin=c.lineCap='round';
  c.translate(160,98+3*bob);c.rotate((1-progress)*-.18);
  const metal=grad(-24,0,20,0,'#8492ab','#fcffff','#a4b6ca','#566580');
  if(subject==='person'||subject==='photo'){
    // Two offset prints; the front image tips out of the stack.
    group(-34,-1,.23+.036*bob,()=>{
      box(-65,-70,130,144,6,blue,ink,3);
      box(-55,-60,110,102,2,lilac);disc(-30,-38,12,paper);
      path([[-55,24],[-30,-9],[0,16],[18,-17],[55,19],[55,42],[-55,42]],ink);
    });
    group(20-16*(1-progress),-3,-.13-.04*bob,()=>{
      box(-63,-71,126,146,5,paper,ink,3);
      box(-53,-60,106,103,1,grad(0,-65,0,44,'#ffb572',red));
      c.save();c.clip();
      disc(0,70,47,ink);disc(0,-15,33,ink);
      face(1,-9,27,yellow);
      c.restore();
      box(-40,56,57,4,2,ink);box(25,56,10,4,2,red);
    });
    sticker(77+4*bob,33,31,blue,()=>path([[-7,-13],[14,0],[-7,13]],paper));
    star(-111,-45,18,yellow);star(100,-52,13,paper);
  }else if(subject==='compute'){
    group(-7,-9,-.052+.018*bob,()=>{
      box(-28,25,56,51,5,metal,ink);
      box(-58,71,116,10,5,paper,ink);
      box(-99,-62,202,120,13,ink);
      box(-102,-66,202,120,13,paper,ink,3);
      box(-93,-56,184,94,8,grad(-40,-50,60,40,'#19268c','#4955ff','#beaaff'),ink);
      c.save();c.clip();
      for(let i=0;i<12;i++){
        c.beginPath();c.ellipse(68,-28+i*7,115,32+Math.sin(t+i*.1)*15,-.45,0,tau);fill(null,'#ffffff68',1.3);
      }
      c.restore();
      disc(-1,46,3,ink);
      group(-11,-10,-.04*bob,()=>{
        box(-48,-29,98,59,8,paper,ink);box(-48,-29,98,11,[8,8,0,0],ink);
        for(let i=0;i<3;i++)disc(-38+i*7,-24,2,[red,yellow,mint][i]);
        box(-37,-5,71,14,7,'#d4d9f3');
        box(-37,-5,15+53*(.5-.5*Math.cos(2.2*t)),14,7,red);
        box(-36,16,42,3,1,ink);
      });
      click(34+bob*12,3+4*Math.sin(4*t));
    });
    star(-119,-31,16,paper);star(109,-56,18,yellow);
  }else if(subject==='voice'){
    group(0,-6,-.16+.045*bob,()=>{
      box(-8,19,16,63,6,metal,ink);
      box(-41,71,82,13,7,ink);box(-38,70,76,8,4,paper,ink);
      for(const [w,color] of [[14,ink],[8,paper]]){
        c.beginPath();c.moveTo(-54,-18);c.lineTo(-54,1);c.arc(0,1,54,Math.PI,0,true);c.lineTo(54,-18);fill(null,color,w);
      }
      box(-39,-71,78,109,39,grad(-40,-1,39,0,'#ff3b13','#ff9574','#ff5d21','#da200c'),ink,3);
      for(let i=-2;i<3;i++)box(-24,-31+i*10,48,5,3,ink);
      disc(0,12,6,mint,ink);
      for(const x of [-54,54])disc(x,-13,9,yellow,ink,2.5);
    });
    for(const side of [-1,1])for(let i=0;i<6;i++){
      const a=5+(24-i*3)*(.55+.45*Math.cos(t*8+side+i));
      box(side*(79+i*10)-3,-a,6,2*a,3,i%2?paper:blue,ink,1);
    }
    star(-83,-60,16,yellow);star(91,51,15,paper);
  }else if(subject==='edit'){
    group(0,0,-.16,()=>{
      for(const side of [-1,1])group(side*(62+Math.cos(t*3.2)*5),0,side*.07,()=>{
        box(-54,-46,108,92,5,ink,paper,2);
        box(-47,-29,94,58,3,side===1?lilac:yellow);
        for(const y of [33,-41])for(let i=-4;i<5;i++)box(i*11-3,y,7,7,1,paper);
        path([[-9,-15],[14,0],[-9,15]],ink);
      });
    });
    group(1,20+10*bob,.26,()=>{
      for(const side of [-1,1])group(0,0,side*(.31+.17*Math.cos(6*t)),()=>{
        path([[-7,26],[-5,-60],[2,-74],[6,-34],[6,25]],metal,ink);
        disc(0,36,18,red,ink,3);disc(0,36,8,paper,ink);
      });
      disc(0,0,6,yellow,ink);
    });
    star(104,-65,12,red);star(-113,50,14,paper);
  }else if(subject==='link'){
    const a=-27*Math.sin(t*1.5);
    for(const [x,y,r] of [[-91,-34+a,0],[89,28-a,1],[-75,49+a*.5,2],[66,-50-a*.38,3]]){
      c.setLineDash([6,7]);c.lineDashOffset=-t*22;
      path([[0,0],[x,y]],null,ink,3);c.setLineDash([]);
      disc(x,y,21,paper,ink);disc(x,y,13,[yellow,lilac,blue,red][r],ink);
    }
    group(0,-3,bob*.1,()=>{
      path([[0,-28],[0,-53]],null,ink,4);disc(0,-57,8,yellow,ink);
      box(-57,-27,114,71,25,ink);box(-56,-32,112,70,25,paper,ink,3);
      box(-45,-21,90,46,19,blue);
      const v=Math.abs(Math.cos(t*1.5))<.1?3:20;
      for(const x of [-20,20])box(x-5+3*bob,2-v/2,10,v,5,paper);
    });
  }else if(subject==='question'||subject==='example'){
    group(-20,-8,-.08+.045*bob,()=>{
      box(-85,-54,143,94,33,blue,ink,3);
      path([[-54,37],[-57,63],[-27,36]],blue);
      for(let i=0;i<3;i++)disc(-46+31*i,-4+5*Math.sin(i*1.2-t*5),8,paper);
    });
    sticker(56,19,50,yellow,()=>{
      if(subject==='example')path([[-12,-22],[22,0],[-12,22]],ink);
      else{c.textAlign='center';c.textBaseline='middle';c.font='900 78px "Segoe UI",sans-serif';c.fillStyle=ink;c.fillText('?',0,-4)}
    });
    star(84,-46,17,paper);star(-123,6,14,red);
  }else{
    // A field notebook is a neutral illustration for an unclassified subject.
    page(16,-3,.23+.04*bob,117,120,blue);
    page(-15,-1,-.14+.02*bob,117,126,paper);
    group(20,23-bob*7,.79,()=>{
      box(-10,-75,20,114,4,yellow,ink);
      box(-10,-72,20,15,3,red,ink);
      path([[-10,37],[0,58],[10,37]],paper,ink);path([[-4,49],[0,58],[4,49]],ink);
    });
    star(-95,-40,22,red);star(88,21,13,paper);
  }
  c.restore();
}
