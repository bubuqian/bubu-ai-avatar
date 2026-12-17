// Serialized into the preview and render page. Coordinates are in the composition's
// pixel space; only the clock and the measured placement determine the artwork.
export function drawChrome(c,t,style,layout,plan){
  if(!style||!plan||!['pip','host','split','stack'].includes(layout))return;
  const {key,colors:[paper,ink,accent]}=style;
  const {PI,sin,cos,min,max,floor}=Math,tau=2*PI;
  const wave=sin(.84*t),drift=cos(.64*t),white='#ffffff',black='#101018';
  const palette=(g,a)=>{
    a.forEach((color,i)=>g.addColorStop(i/(a.length-1),color));
    return g;
  };
  const gradient=(x,y,u,v,...a)=>palette(c.createLinearGradient(x,y,u,v),a);
  const radial=(x,y,r,...a)=>palette(c.createRadialGradient(x,y,0,x,y,r),a);
  const box=(x,y,w,h,f)=>{c.fillStyle=f;c.fillRect(x,y,w,h)};
  function path(p,f,s,width=1){
    if(typeof p==='string')p=new Path2D(p);
    if(f){c.fillStyle=f;c.fill(p)}
    if(s){c.strokeStyle=s;c.lineWidth=width;c.stroke(p)}
  }
  function local(x,y,a,fn){
    c.save();c.translate(x,y);c.rotate(a);fn();c.restore();
  }
  function line(x,y,u,v,s,width=1){
    const p=new Path2D();p.moveTo(x,y);p.lineTo(u,v);path(p,null,s,width);
  }
  function oval(x,y,rx,ry,f,s,width){
    const p=new Path2D();p.ellipse(x,y,rx,ry,0,0,tau);path(p,f,s,width);
  }
  const disc=(x,y,r,...args)=>oval(x,y,r,r,...args);
  const glow=(x,y,r,f)=>disc(x,y,r,radial(x,y,r,f,f.slice(0,7)+'00'));
  function star(x,y,r,n,f,ratio=.46,a=0,s,width){
    const p=new Path2D();
    for(let i=0;i<2*n;i++){
      const h=i%2?r*ratio:r,k=a+i*PI/n;
      p.lineTo(x+h*sin(k),y-h*cos(k));
    }
    p.closePath();path(p,f,s,width);
  }
  // The narrow inner and outer guards keep antialiasing inside the
  // circular reservation, even at the smallest 116 px portrait size.
  function rim({x,y,d}){
    if(!(d>14))return;
    const r=d/2;
    c.translate(x+r,y+r);
    const arc=(inset,width,f,start=0,end=tau)=>{
      const p=new Path2D();p.arc(0,0,r-inset,start,end);path(p,null,f,width);
    };
    const finish=(...a)=>gradient(-r,-r*.6,r,r*.6,...a);
    const bands=(n,colors,duty=.85,q=0,width=3.7)=>{
      for(let i=0;i<n;i++)arc(3.5,width,colors[i%colors.length],q+i*tau/n,q+(i+duty)*tau/n);
    };
    arc(3.5,4.9,ink);
    arc(3.5,4,paper);
    const q=.1*wave;
    switch(key){
      case 'folio':bands(7,[accent,ink,'#254cff','#b8a0ff',ink,accent,ink],.91,q);break;
      case 'editorial':arc(2,1.4,accent);arc(4.7,1,ink);arc(3.5,4,'#bdabff',3+q,4.3+q);break;
      case 'press':arc(3.5,3.6,finish(accent,'#ffc496',accent));arc(3.5,.9,paper);break;
      case 'orbit':arc(3.5,4,finish('#aa82ff',accent,white,'#fb99ff','#7d57ff'));arc(3,2,white,q,q+.6);break;
      case 'toy':bands(4,['#64e5c8','#ffbf35',accent,'#af96fc'],1,q,4.2);arc(2.1,1.2,white,3.5,4.5);break;
      case 'ink':arc(3,3.6,ink,1.5+q,5.9);arc(3.5,4,accent,.26,.84);break;
      case 'arcade':bands(24,[accent,'#ffda40','#ff96bd'],.77,floor(t*2)*tau/24);break;
      case 'signal':bands(12,[accent,accent,ink],.7);break;
      case 'evergreen':arc(3.6,1.5,ink);bands(4,[ink],.035,.4+q);break;
      case 'rush':arc(3.5,3.5,accent,1.2+q,4.4+q);bands(3,[white],.08,q);break;
      case 'glass':arc(3.5,4.9,finish('#007479',white,'#68ead0','#018b97',white,accent));arc(5.3,1,white);break;
      case 'pulse':bands(15,[accent,accent,'#cc98ff'],.88,q);break;
      case 'speed':arc(3.5,4,accent,-1.2,.82);bands(6,[ink],.11,q);break;
      case 'quiet':arc(3.5,1.2,accent);arc(3.5,4,accent,4,4.6);break;
      case 'build':bands(6,[accent,paper,'#0087ef'],.98);break;
      case 'insight':arc(3.5,3.8,'#ffdd48');arc(3.5,3,accent,.7+q,3.2);break;
      case 'lab':arc(3.5,3,accent);bands(4,[paper],.1,-.08);break;
      case 'stage':arc(3.5,4,finish('#861005',accent,'#ffba88',accent,'#8c150a'));break;
      case 'wild':arc(3.5,4.5,accent);bands(16,[black],.08,.06,1.7);break;
      case 'world':arc(3.5,4,finish('#600c1a',paper,'#ed564d',paper));arc(3.5,3.6,white,2.5,3.1);break;
      case 'ticker':arc(3.5,3,accent,-.7,2.44);arc(3.5,3,'#59bcff',2.52,5.52);break;
      case 'neon':bands(8,[ink,accent,accent,'#ff1785'],.88,.1);break;
    }
  }
  // All inset styles follow the true media box, including the fitted
  // vertical slide. The clip in the caller subtracts the original image.
  function frame({x,y,w,h},host=false){
    c.save();c.translate(x,y);
    const edge=(d,width,color,radius=0)=>{
      const p=new Path2D();
      p.roundRect(-d,-d,w+2*d,h+2*d,radius);
      path(p,null,color,width);
    };
    const shade=(...a)=>gradient(0,0,w,h,...a);
    const corners=(color,size=22,b=4)=>{
      for(const u of [0,w])for(const v of [0,h]){
        const sx=u?-1:1,sy=v?-1:1;
        box(u-b*sx,v-b*sy,b*sx,size*sy,color);
        box(u,v-b*sy,size*sx,b*sy,color);
      }
    };
    const glint=sin(t*.8)*w*.3;
    const gloss=(...a)=>gradient(glint,0,w+glint,h,...a);
    if(host){
      c.shadowColor='#07081055';c.shadowBlur=7;c.shadowOffsetY=2;
      edge(.5,2,'#151312ad');
      c.shadowColor='#00000000';
    }
    switch(key){
      case 'folio':
        box(-3,-3,w+8,h+9,ink);edge(1,3,white);
        box(-4,-5,w*.31,5,accent);box(w*.72,h,w*.25,5,'#896dff');break;
      case 'editorial':
        edge(2,4,paper);edge(3.4,1,shade(ink,accent,'#c2b6ff'));corners(accent,16,2);break;
      case 'press':
        edge(3,6,'#fff6e9');edge(4.6,1.4,accent);edge(.65,1.3,ink);
        box(w*.64,h+3.8,w*.28,2.5,accent);break;
      case 'orbit':
        edge(3,6,paper);edge(2.5,2.8,gloss('#a693ff',accent,white,'#ee99ff','#885cff'),5);
        edge(5.5,1.5,'#86d9ff76',7);break;
      case 'toy':
        edge(3.2,6.4,shade('#b2a8ff','#8275dd','#514796'),7);edge(1.8,3.6,white,4);
        box(5,h+2,w*.32,4,accent);break;
      case 'ink':
        edge(1.5,3,paper);edge(3,1,ink);
        path('M-5 -4 Q12 -6 '+w*.44+' -2 L-3 -2 L-3 '+h*.44+'Z',ink);
        box(w-25,h,20,5,accent);break;
      case 'arcade':
        edge(3,6,'#0d1039');edge(2,4,'#7b5fb7');
        box(0,-4,w,4,accent);box(0,h,w,4,'#ff9d3c');corners('#ffe778',9);break;
      case 'signal':
        edge(2,4,black);box(-3,-6,w+6,5,accent);box(-2,h+1,w*.42,4,accent);break;
      case 'evergreen':
        edge(2,4,paper);edge(3.5,1.6,ink);edge(.65,1.3,accent);break;
      case 'rush':
        edge(2,4,white);box(0,h,w,4,accent);box(w*.76,-5,w*.24,5,accent);break;
      case 'glass':
        edge(3.6,7.2,gloss('#227f80',white,'#008f92','#98f9df',white,accent),8);
        edge(5.8,1.6,'#ffffffec',8);edge(1,2,white);break;
      case 'pulse':
        edge(2,4,accent);box(w*.52,-4,w*.48,4,'#c396ff');box(-3,h,w*.4,4,'#c396ff');break;
      case 'speed':
        edge(2,4,black);box(0,-4,w*.83,4,accent);box(w*.49,h,w*.51,4,accent);
        for(let i=0;i<3;i++)line(6+i*11,h+4,11+i*11,h+1,ink,3);break;
      case 'quiet':edge(2,4,white);edge(3.4,1.2,'#625846');box(-4,-5,min(60,w/3),4,accent);break;
      case 'build':
        edge(2,4,ink);box(-4,-5,w*.67,4,accent);box(w*.67,-5,w*.33+4,4,'#0067c8');
        box(0,h+1,w,4,paper);break;
      case 'insight':
        edge(2,4,ink);box(-4,-5,w*.62,5,'#ffde40');
        path('M'+w*.44+' '+(h+4)+' q '+w*.22+' -4 '+w*.54+' -1',null,accent,3);break;
      case 'lab':edge(2,4,white);edge(2.5,1,accent);corners(accent,12);break;
      case 'stage':edge(3,6,shade('#700d0b',accent,'#430606'));edge(1,2,gloss(accent,'#ffcf96',accent));break;
      case 'wild':edge(2,4,accent);break;
      case 'world':
      case 'ticker':
        edge(2,4,shade('#8ca0b8',white,'#aab9c2',white,'#90a3ac'));
        box(-3,h+1,w+6,4,key==='world'?paper:accent);break;
      case 'neon':
        edge(2,4,paper);edge(2,1.7,ink);corners(accent,22);
        box(w*.27,h+1,w*.24,3,'#ff1299');break;
    }
    c.restore();
  }
  // The same narrow motif binds the two halves of a split, or bookends
  // the subtitles in the portrait lane. Keep its horizontal extent < 10.
  function spine(x,y,height){
    if(height<32)return;
    const r=height/2;
    local(x,y,0,()=>{
      const bar=(w,f)=>box(-w/2,-r,w,height,f);
      const lozenge=f=>star(0,0,8,4,f,.58);
      const cuts=(f,n=4)=>{for(let i=0;i<n;i++)line(-5,5+i*9-n*4,5,-2+i*9-n*4,f,3)};
      switch(key){
        case 'folio':c.setLineDash([6,5]);line(0,-r,0,r,ink+'69');disc(0,0,6,accent,ink,2);break;
        case 'editorial':bar(1,accent+'77');[-14,0,14].forEach((v,i)=>disc(0,v,3,[accent,'#ffbc91','#c2b6ff'][i]));break;
        case 'press':bar(1,accent);disc(0,0,10,paper);star(0,0,9,12,accent,.57,wave*.06);break;
        case 'orbit':bar(1,gradient(0,-r,0,r,paper,accent,paper));glow(0,8*wave,11,'#9596ff');disc(0,8*wave,2.5,white);break;
        case 'toy':for(let i=-1;i<=1;i++)disc(0,16*i,6,radial(-2,16*i-3,9,white,[accent,'#ae97f8','#37cdad'][i+1],'#514a86'));break;
        case 'ink':box(-6,-8,12,16,accent);box(-5,-6,1,11,paper);break;
        case 'arcade':for(let i=-2;i<=2;i++)box(-4,12*i-4,8,8,i===floor(t*3)%5-2?'#fbd13e':accent);break;
        case 'signal':cuts(accent,6);break;
        case 'evergreen':star(0,0,9,4,ink,.23);for(const y of [-20,20])star(0,y,5,4,ink,.3);break;
        case 'rush':cuts(ink,3);break;
        case 'glass':
          oval(0,0,6,r,gradient(-6,0,6,0,'#18b8ae77',white,'#59daca88'),white);break;
        case 'pulse':for(let i=-4;i<=4;i++){const w=2+5*(1+sin(i+t*1.7));box(-w/2,i*6-1.5,w,3,i<0?'#c396ff':accent)}break;
        case 'speed':cuts(accent);break;
        case 'quiet':bar(1,'#87746373');box(-2,-11,4,22,accent);break;
        case 'build':for(let i=-1;i<=1;i++)box(-6,i*15-6,12,12,[accent,white,'#0067c8'][1+i]);break;
        case 'insight':path('M-4 -22 Q4 -2 -3 22 M2 -20 Q7 -5 3 17',null,accent,2.3);break;
        case 'lab':c.setLineDash([2,5]);line(0,-r,0,r,accent,1);box(-4,-4,8,8,accent);box(-2,-2,4,4,white);break;
        case 'stage':bar(2,gradient(0,-r,0,r,paper,accent,paper));lozenge(accent);break;
        case 'wild':bar(2,accent);box(-5,-12,10,24,paper);box(-5,-1,10,2,accent);break;
        case 'world':bar(3,gradient(0,-r,0,r,'#ffffff22',white,'#ffffff22'));break;
        case 'ticker':bar(2,accent+'88');box(-2,-18,4,36,accent);break;
        case 'neon':cuts(ink);box(-6,21,9,2,'#ff188b');break;
      }
    });
  }
  function backdrop(){
    box(0,0,1280,720,paper);
    switch(key){
      case 'world':
      case 'ticker':{
        const news=key==='world';
        const metal=gradient(0,0,1200,0,'#9daec2','#fffefd','#aebcca',white,'#77828b');
        const stripe=news?'#e1242b':accent;
        box(0,0,1280,720,news?gradient(0,0,0,720,'#901022','#cb2638','#680b19','#ab1326'):
          gradient(0,0,1120,560,'#102845','#0c172b','#163761',paper));
        for(let i=0;i<12;i++){
          const x=i*116;
          box(x,122,114,473,gradient(x,0,x+114,0,'#0406152e','#a3d8ff27','#a3d8ff0f'));
        }
        box(0,113,1280,7,metal);box(0,109,1280,4,stripe);
        box(0,596,1280,5,metal);box(0,601,1280,4,stripe);
        box(0,708,1280,3,metal);box(0,711,1280,9,stripe);
        if(news){
          // Offset ellipses form meridians. No feed, clocks or location labels.
          local(1126,59,-.25,()=>{
            const ball=new Path2D();ball.arc(0,0,92,0,tau);
            path(ball,radial(-30,-32,119,'#ff806c','#d5182f','#660b1a'),ink,1.5);
            c.save();c.clip(ball);
            for(let i=-5;i<=5;i++){
              const a=(i+wave*.23)*.27;
              oval(sin(a)*109,0,52,111,null,'#ffffff7d',1.2);
            }
            for(let i=-3;i<=3;i++)oval(0,i*22-7,114,17,null,'#ffffff82',1);
            c.restore();
            path('M-139 19C-96 49 120 29 152 -16C124 46 -97 65 -139 19Z',white);
          });
        }else{
          for(let i=0;i<8;i++){
            const x=957+39*i;
            path('M'+x+' 105l47 -105h27l-47 105Z',
              i===2||i===3?gradient(x,0,x+5,109,'#ffd470',accent,'#b84a09'):
                gradient(x,0,x+8,109,'#124985','#67bfff','#1663aa'));
          }
          glow(1064+21*wave,75,59,'#ff8e2755');
        }
        break;
      }
      case 'neon':{
        const pink='#ff1785';
        glow(1113,75,240,'#05424b');
        for(let i=0;i<4;i++){
          const x=1003+i*57;
          path('M'+x+' 19h22l-27 44h-22Z',i===3?pink:accent);
        }
        path('M968 96H1085L1103 78H1202L1249 31',null,ink,2.4);
        path('M975 100H1087L1106 82H1207L1255 34',null,pink);
        box(1211,19,34,5,ink);box(1175,11,47,3,pink);
        for(let i=0;i<9;i++)box(974+i*29,68,23,2,i%3?ink:accent);
        if(t<1.08){
          const y=17+floor(t*14)*6;
          box(960,y,277,3,ink);box(1023,y+4,207,2,pink);
        }
        for(let i=-13;i<=13;i++)line(640+i*38,587,640+i*87,720,'#23dbc030');
        for(let i=0;i<8;i++)line(0,590+i*i*3,1280,590+i*i*3,'#41f1e923');
        path('M0 605H42L55 618H109V628H51L38 615H0Z',accent);
        path('M1280 675H1209L1183 701H1133',null,ink,3);
        path('M1280 679H1211L1185 705H1155',null,pink,2);
        break;
      }
      case 'insight':{
        box(0,0,1280,720,gradient(0,0,1280,720,'#fffdf3','#f7f2e5','#f5ecd9'));
        for(let y=116;y<720;y+=26)line(0,y,1280,y,'#395ccb20');
        line(11,125,11,720,'#d144285d');
        // A single pencil and an unclosed proofreading loop.
        local(1128,64,-.25,()=>{
          box(-97,-9,186,23,'#5c392538');box(-97,-13,172,22,'#ffbf13');
          box(-97,-10,172,8,'#ffe46a');box(-97,5,172,4,'#e39019');
          path('M-97 -13l-34 11 34 11Z','#edbe89');path('M-121 -6l-11 4 11 4Z',ink);
          box(71,-13,15,22,'#8a929d');box(71,-9,15,7,white);box(86,-13,22,22,accent);
        });
        path('M1099 78C1093 21 1240 4 1238 39S1114 102 1102 70C1098 57 1137 27 1175 24',null,accent,3.4);
        path('M22 109Q275 99 390 111L40 117Z','#ffda35');
        path('M28 111Q156 107 250 114',null,accent,2);
        break;
      }
      case 'lab':{
        box(0,0,1280,720,gradient(0,0,1210,525,paper,'#e2edf0','#c6e4ed'));
        for(let x=0;x<1280;x+=24)line(x,0,x,720,'#2461ad15');
        for(let y=0;y<720;y+=24)line(0,y,1280,y,'#2461ad15');
        const toggle=new Path2D();toggle.roundRect(1036,34,113,56,28);
        path(toggle,gradient(0,34,0,89,'#092b76',accent,'#4989d8'),white,2);
        disc(1119,65,23,'#0e164c8e');disc(1119,61,23,gradient(0,39,0,84,white,'#e6eefa','#b6cadb'));
        local(1144+drift*3,64+wave*2,-.16,()=>path('M0 0V47L11 36L19 55L28 51L20 33L36 34Z',ink,white,3));
        for(const x of [996,1221])for(const y of [28,99]){
          line(x-6,y,x+6,y,accent);line(x,y-6,x,y+6,accent);
        }
        break;
      }
      case 'stage':{
        box(0,0,1280,720,gradient(0,0,0,720,'#230808','#0c0809','#210608'));
        for(let i=0;i<52;i++){
          const x=i*25;
          box(x,0,25,603,gradient(x,0,x+25,0,'#00000055','#77140f5e','#e2504529','#00000048'));
        }
        for(const [x,a] of [[963,-.93],[1227,.61]])local(x,-20,a,()=>{
          path('M-7 0L-71 244H71L7 0Z',gradient(0,0,0,213,'#fff7c699','#fda67b26','#ff998800'));
        });
        glow(1110,92,92,'#ff3c15a1');
        oval(1116,90,95,19,gradient(0,73,0,106,'#ff5a44','#b0170c','#620503'));
        oval(1116,82,95,18,gradient(0,63,0,100,'#fb674d','#f02b1c','#ff4f34'));
        oval(640,716,707,113,gradient(0,608,0,715,'#67120e','#240607','#120408'),'#ec392c',2);
        break;
      }
      case 'wild':{
        box(0,0,1280,720,gradient(0,0,1218,730,'#2e3233','#0b0e10',paper));
        // Lens barrel: knurling, iris blades, an inner reflection and a gold glint.
        local(1129,79,0,()=>{
          disc(0,0,117,radial(0,0,114,'#354249','#0b0f11','#20272a'));
          for(let i=0;i<96;i++)local(0,0,i*tau/96,()=>line(0,99,0,i%4?104:110,i%12?'#ffffff74':accent));
          disc(0,0,95,black,'#a7a7a77d');
          for(let i=0;i<9;i++)local(0,0,i*tau/9+.06*wave,()=>{
            path('M-58 -64A86 86 0 0 1 0 -86L51 -16L29 29Z',
              gradient(-13,-78,0,-8,'#1b2021','#464c48','#0b0f10'),'#080808');
          });
          disc(0,0,39,radial(-11,-14,56,'#3b5557','#101819','#060809','#475754'),'#d7d39982');
          oval(-10,-19,17,6,'#ffffff21');
          glow(-54,-51,25,'#ffda64');star(-54,-51,11,4,white,.18);
        });
        box(0,0,1280,8,accent);box(0,712,1280,8,accent);
        box(0,0,8,720,accent);box(1272,0,8,720,accent);break;
      }
      case 'glass':{
        box(0,0,1280,720,gradient(0,0,0,720,'#fafffe','#9ff6df','#81e7df','#e9fff9'));
        glow(1128,142,264,'#16d6c9');glow(52,537,220,'#4ce5c2');
        // Alpha ramps at the rim stand in for refraction. The underlying
        // video never goes through a blur, displacement or pixel readback.
        function lens(x,y,rx,ry,a){
          local(x,y,a,()=>{
            c.scale(rx/100,ry/100);
            const glass=c.createRadialGradient(0,0,0,0,0,100);
            for(const [offset,color] of [[0,'#ffffff04'],[.65,'#edfffa3d'],[.88,'#ffffff8a'],
              [.946,'#d2fff29d'],[.978,'#068f8e80'],[.992,'#d0fff9c0'],[1,'#ffffff']])
              glass.addColorStop(offset,color);
            disc(0,0,100,glass,white,.75);
            oval(-25,-55,54,23,gradient(0,-76,0,-32,'#ffffffd9','#e2fcf200'));
          });
        }
        lens(202+14*wave,497,830,281,.22);
        lens(1032-24*wave,465,753,286,-.26);
        lens(1092,96,96,42,-.31+.03*wave);lens(1194,47+3*drift,51,51,0);
        lens(1018,36-3*drift,15,15,0);
        break;
      }
      case 'pulse':{
        const violet='#bf8bfb';
        for(let i=0;i<8;i++){
          const p=new Path2D();
          for(let x=950;x<=1290;x+=3){
            const z=(x-950)/340;
            p.lineTo(x,64+sin(z*17+i*.21+t*1.5)*sin(z*PI)*43+(i-4)*5);
          }
          path(p,null,i<4?violet:accent,2);
        }
        for(let i=0;i<16;i++){
          const x=i*8,h=14+38*(.5+.5*sin(i*.66+t*1.7));
          box(x,720-h,6,h,i<9?accent:violet);
          box(1274-x,720-h,6,h,i<9?violet:accent);
        }
        star(1010,47,30,11,accent,.45,wave*.1);
        star(1191,85,29,11,violet,.45,-wave*.1);
        break;
      }
      case 'speed':{
        box(0,0,1280,720,gradient(0,0,920,550,paper,'#201917',paper));
        for(let i=0;i<11;i++){
          const x=944+((i*51+floor(t*19))%110);
          line(x,16+i*9,x+211,8+i*9,i%3?'#efc9a349':accent,1.4);
        }
        path('M1056 0H1180L1043 180H918Z M1198 0H1212L1070 180H1056Z',accent);
        local(1230,-7,.18,()=>{
          c.transform(1,0,-.45,1,0,0);
          for(let y=0;y<8;y++)for(let x=0;x<3;x++)
            if((x+y)%2===0)box(x*17,y*17,17,17,ink);
        });
        path('M0 594H145L48 720H0Z M1280 570L1160 720H1280Z',accent);
        line(180,597,84,720,ink,6);break;
      }
      case 'quiet':{
        box(0,0,1280,720,gradient(0,0,1280,680,'#f8f5ee',paper,'#eee7d8'));
        line(24,111,1256,111,ink+'88');line(24,598,1256,598,ink+'66');
        box(1201,0,34,75,accent);
        path('M1201 75h34v16l-17 -9 -17 9Z',accent);
        for(let i=0;i<6;i++)local(1120+4*i,49+2*i,-.28+i*.065,()=>{
          const fold='M-35 -20H35V20H-35Z';
          path(fold,i===5?'#fffdf6':paper,ink+'ac');
        });
        line(1109,64,1152,64,accent);box(27,706,81,2,accent);
        break;
      }
      case 'build':{
        box(0,0,1280,720,gradient(0,0,1200,330,'#fff4aa',paper,'#ffc421'));
        function brick(x,y,w,color,side){
          local(x,y,0,()=>{
            path('M0 0l16 -9h'+w+'l-16 9Z',color);
            path('M0 0l16 -9h'+w+'l-16 9Z','#ffffff66');
            box(0,0,w,33,gradient(0,0,0,33,color,side));
            path('M'+w+' 0l16 -9v33l-16 9Z',side);
            for(let i=0;i<w/30;i++){
              box(15+i*30,-9,16,5,side);oval(23+i*30,-9,8,3,color);
              oval(23+i*30,-9,8,3,'#ffffff55');
            }
          });
        }
        brick(1000,76,90,accent,'#a90020');brick(1090,76,90,'#008afa','#05489d');
        brick(1180,76,60,'#fffbdf','#efbf66');brick(1060,33,90,'#008afa','#05489d');
        brick(1150,33,60,accent,'#a90020');
        brick(-45,689,120,'#168bfe','#1459a9');brick(1190,689,120,accent,'#aa0020');break;
      }
      case 'evergreen':{
        box(0,0,1280,720,gradient(0,0,1240,720,'#00794f',paper,'#005337'));
        local(1124,63,.04*wave,()=>{
          for(const a of [-.45,.45])local(0,0,a,()=>{
            oval(0,0,92,31,null,ink,1.3);
            path('M-91 0Q-66 -26 -21 -23Q-59 -21 -91 0Z',ink);
            path('M91 0Q59 27 21 23Q65 20 91 0Z',ink);
          });
          star(0,0,24,4,ink,.23);star(20,-10,7,4,ink,.21);
        });
        for(const x of [0,1280]){
          disc(x,720,88,null,ink,2);disc(x,720,100,null,ink);
          star(x?1234:46,674,16,4,ink,.23);
        }
        break;
      }
      case 'rush':{
        box(0,0,1280,720,gradient(0,0,1210,690,'#0022a7','#0053ed',paper));
        for(let i=0;i<12;i++)path('M'+(120+i*156)+' -20l-461 790h65l461 -790Z','#00a6ff20');
        for(let i=0;i<6;i++)path('M'+(1052+i*49)+' 0h32l-97 164h-32Z',i<2?accent:ink);
        for(let i=0;i<3;i++)path('M'+(795+28*i)+' 120l161 -14v6Z',ink);
        path('M0 589L96 587L0 717ZM1280 576L1174 720H1280Z',accent);
        path('M0 591L82 590L0 677ZM1280 596L1198 720H1280Z',white);
        break;
      }
      case 'toy':{
        box(0,0,1280,720,gradient(10,0,720,720,paper,'#ffede7','#e0dcff'));
        function bead(x,y,r,a,b){
          disc(x+2,y+r*.19,r,'#6350801a');
          disc(x,y,r,radial(x-r*.29,y-r*.46,r*1.5,white,a,b,a));
          oval(x-r*.31,y-r*.54,r*.16,r*.09,'#ffffffaa');
        }
        bead(1252,14,76,'#d8c5ff','#9785d4');bead(1053,85+4*wave,24,'#82e2d9','#2aabbe');
        bead(22,708,85,'#ffd3bd','#ff866d');bead(1277,710,102,'#87e2dc','#398fd6');
        c.lineJoin='round';
        for(let i=9;i>=0;i--)star(1134,62+3*drift+i,44,5,i?'#eb783c':gradient(0,24,0,90,'#fff4a6','#ffb234'),.59,.25,i?'#eb783c':'#ffcc52',11);
        oval(1128,38+3*drift,6,3,white);
        break;
      }
      case 'ink':{
        // Several translucent ridges, each with the same dry edge on every seek.
        let seed=917;
        const noise=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        function ridge(x,y,w,h,color){
          const p=new Path2D();p.moveTo(x,y);
          for(let i=0;i<=w;i+=3){
            const z=i/w,v=h*sin(z*PI)**2*(.8+.13*sin(z*19)+.07*sin(z*47)+.11*noise());
            p.lineTo(x+i,y-v);if(i%6===0)line(x+i,y-v,x+i-6,y-v+v*noise(),ink+'1d');
          }
          p.lineTo(x+w,y);path(p,gradient(0,y-h,0,y,color,paper+'00'));
        }
        disc(1126,57,34,gradient(0,20,0,91,'#c04a2e','#d27355'));
        ridge(861,149,375,102,'#8ba59ce0');ridge(1093,179,284,167,'#35534de6');
        ridge(870,179,300,92,'#3e5953c5');
        for(let i=0;i<4;i++)local(1018+i*18,42+sin(i*4)*8+drift,0,()=>{
          path('M-6 -2Q-2 -2 0 1Q3 -2 6 -2',null,ink,1.3);
        });
        ridge(-142,752,375,168,'#2d4e46d8');ridge(-100,746,219,138,ink);
        ridge(1020,770,391,169,'#607a70cc');ridge(1087,768,433,260,'#355049');
        break;
      }
      case 'arcade':{
        box(0,0,1280,720,gradient(0,0,0,720,paper,'#2361c2','#8ddafa','#433782',paper));
        for(let i=0;i<32;i++){
          const x=936+((i*117)%336),y=4+((i*51)%168);
          box(x,y,3,3,i%3?'#94c4ff':'#fff3bc');
        }
        const pixelCloud=(x,y)=>{
          for(let i=0;i<5;i++){
            const w=[32,72,120,152,136][i];box(x-w/2,y+i*8,w,8,['#c4e3ff','#b5d8fc','#9ab7f4','#7f9ae2','#626ed4'][i]);
          }
        };
        pixelCloud(1224,72);pixelCloud(1045,49);
        const coin=(x,y,s)=>{
          for(const [i,n] of [1,3,5,7,9,7,5,3,1].entries()){
            box(x-n*s/2,y+(i-4)*s,n*s,s,'#2f1940');
            if(i>0&&i<8){
              box(x-(n-2)*s/2,y+(i-4)*s,(n-2)*s,s,i<4?'#ffea66':'#ff9428');
              box(x-(n-2)*s/2,y+(i-4)*s,s,s,i<5?white:'#ffde38');
            }
          }
        };
        coin(1132,53+floor(wave*2)*4,9);coin(1040,84,4);coin(1228,46,5);
        for(let i=0;i<40;i++){
          const x=i*32;
          box(x,713,32,7,'#1b1732');box(x,713,30,6,'#aa5634');box(x,713,30,2,'#f0ad64');
          box(x,705,32,8,'#32875c');box(x,705,32,4,'#a9de4b');
        }
        break;
      }
      case 'signal':{
        for(let i=0;i<4;i++)path('M'+(977+i*78)+' 0h63l-83 143h-63Z',i%2?black:accent);
        disc(1141,66,56,ink);
        star(1141,66,51,16,black,.56,.06*wave);disc(1141,66,14,accent);
        path('M0 573L198 573L77 720H0Z',accent);
        path('M1280 590L1175 720H1280Z','#c1a0ff');
        for(let i=0;i<16;i++)line(13*i,712,13*i-6,720,black,6);
        box(0,111,584,6,accent);
        break;
      }
      case 'folio':{
        // Torn paper corner, offset print dots, pencil loops and a die-cut star.
        for(let x=950;x<1280;x+=9)for(let y=3;y<171;y+=9)
          if(x+y>1075)disc(x,y,1.25,'#402b6f48');
        path('M1110 0l12 7 5 -3 18 17 10 -1 20 18 6 -2 23 22 9 1 17 16 7 -3 16 13 9 3 18 13V0Z','#ab97fe');
        path('M977 42C1080 -22 1221 36 1091 73C994 106 1145 109 1191 81',null,ink,2.8);
        disc(1015,26,15,accent,ink,2);
        disc(1086,75+wave,12,'#3454ff',ink,2);
        star(1187,74,37,4,ink,.32,-.27);
        star(1186,69,37,4,white,.32,-.27,ink,2.7);
        path('M0 555L153 683L129 677L170 720H0Z','#304cff');
        path('M0 593L74 663L67 662L128 720H0Z',ink);
        path('M1127 720L1280 661V720Z',accent);
        line(57,112,580,112,ink,1.5);line(55,113,225,112,accent,5);break;
      }
      case 'editorial':{
        box(0,0,1280,720,gradient(0,0,1230,720,paper,'#082330','#0d182d'));
        glow(1122+wave*18,38,230,'#22565c');
        const wire=gradient(1018,0,1216,102,accent,'#88ccff','#c2a8ff');
        local(1115,65,-.3+.07*wave,()=>{
          for(let i=0;i<60;i++){
            const a=i*tau/60;
            local(57*cos(a),23*sin(a),a+.33*sin(3*a+t*.45),
              ()=>oval(0,0,15+3*sin(2*a+t*.6),25,null,wire,.65));
          }
        });
        line(25,110,959,110,accent+'61');
        for(const x of [32,1248])line(x,624,x,686,accent,2);
        break;
      }
      case 'press':{
        box(0,0,1280,720,gradient(0,0,1280,510,'#fff8ea',paper,'#e1bc9f'));
        // Incised terracotta arch with a recessed interior and an ivory sun.
        const arch=(r,x,f,s)=>path('M'+(x-r)+' 214V103a'+r+' '+r+' 0 0 1 '+(2*r)+' 0V214',f,s);
        arch(90,1147,gradient(1108,25,1212,170,'#d87452','#652c1f'));
        arch(90,1121,gradient(1031,0,1211,90,'#ffa770','#c95b32','#98331c'));
        for(let i=68;i<90;i+=3)arch(i,1121,null,'#70322477');
        arch(63,1121,gradient(1080,52,1146,121,'#68301f','#d2835e','#edbc98'));
        disc(1134,87+3*wave,23,radial(1127,78,38,'#fffdf2','#f9dca3','#a74725'));
        path('M940 180L1055 90H1110V180Z',gradient(0,83,0,172,'#4c2418','#aa5130'));
        for(let i=0;i<11;i++){
          const x=942+11*i,y=181-7*i;
          box(x,y,55,8,'#ad5938');box(x,y,55,3,'#fff3d7');
        }
        star(1238,38,15,13,accent,.62);
        line(27,112,900,112,accent);line(27,116,900,116,accent+'76');
        line(25,598,1255,598,ink+'7a');
        for(let i=0;i<8;i++)box(0,717-4*i,118-i*9,2,accent);
        break;
      }
      case 'orbit':{
        box(0,0,1280,720,gradient(0,0,980,750,'#080a1c','#181239','#101836'));
        glow(1111,95,306,'#52308d');glow(4,690,246,'#2d3882');
        for(let i=0;i<24;i++)disc(920+(i*133)%359,(i*43)%157,i%4?.7:1.35,ink+'aa');
        local(1121,65,.14*wave,()=>{
          const ribbon=gradient(-94,-38,94,39,'#786dff','#ff9bef','#92ddff','#e2b3ff',accent);
          for(const a of [-.43,.43])local(0,0,a,()=>{
            oval(0,0,99,30,null,'#774dff42',22);
            oval(0,0,99,30,null,ribbon,10);
            oval(0,0,101,32,null,'#ffffffd3',1.7);
            oval(0,0,96,27,null,'#ffffff85',1);
          });
          const a=t*.47,u=92*cos(a)+13*sin(a),v=-41*cos(a)+28*sin(a);
          glow(u,v,21,'#e5fcff');star(u,v,11,4,white,.18);
        });
        for(let i=0;i<3;i++)oval(641,349,697+i*22,375+i*14,null,'#859dff4d');
        break;
      }
    }
  }
  function subtract({x,y,w,h}){
    const p=new Path2D();p.rect(0,0,1280,720);p.rect(x,y,w,h);
    c.clip(p,'evenodd');
  }
  c.save();
  if(layout==='pip')rim(plan);
  if(layout==='host'&&plan.slot){
    const {x,y,w,h}=plan.slot,left=x+w/2<640;
    const p=new Path2D();p.rect(x-(left?10:4),y-10,w+14,h+20);c.clip(p);
    subtract(plan.slot);
    if(plan.presenter)subtract(plan.presenter);
    frame(plan.slot,true);
  }
  if(layout==='stack'&&plan.captionTop!=null){
    const {width=720,out=1280,captionTop}=plan,h=out-captionTop;
    c.translate(0,captionTop);
    const lane=new Path2D();lane.rect(0,0,width,h);c.clip(lane);
    box(0,0,width,h,paper);
    box(0,0,width,2,gradient(0,0,width,0,accent,ink,accent));
    spine(16,h/2,h-16);spine(width-16,h/2,h-16);
  }
  if(layout==='split'&&plan.slide&&plan.presenter){
    const {slide,presenter}=plan;
    subtract(slide);subtract(presenter);
    backdrop();
    frame(slide);frame(presenter);
    spine(640,352,344);
  }
  c.restore();
}
