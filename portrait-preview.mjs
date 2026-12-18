// Reference-only previews. Never register these as replacement H3 anchors.
import {ff} from './render.mjs';
import {cameraWindow,roundPortrait,verticalSlots,previewFace} from './presentation-layout.mjs';
import {FINAL_FRAMING} from './profile.mjs';
import {portraitCrop} from './dist/output-options.js';
import {nativePhotoSize} from './dist/output-options.js';

export function previewPlan(framing,face){
  const {target,wideCropTop}=framing;
  if(framing.aspect&&framing.aspect!=='4:3'){
    const tall=framing.aspect==='9:16';
    return {window:{x:0,y:0,...nativePhotoSize(framing.aspect)},w:tall?720:1280,h:tall?1280:720,native:true};
  }
  const full={x:0,y:0,width:1024,height:768};
  if(target==='lecture')return {window:cameraWindow(face),w:1280,h:720};
  if(target==='portrait'){
    const {width,height,left,top}=portraitCrop(framing.align,framing.portraitSize);
    return {window:{width,height,x:left,y:top},w:720,h:1280};
  }
  if(target==='wide')return {window:wideCropTop==null?full:{...full,y:wideCropTop,height:576},w:1280,h:720,blur:wideCropTop==null};
  if(target==='stack'){
    // Slide aspect is not necessarily known at portrait time. Use a 16:9
    // placeholder and label it a framing estimate, never a rendered slide.
    const layout=verticalSlots(16,9);
    return {window:layout.crop,w:720,h:1280,layer:[720,layout.person,0,layout.page]};
  }
  if(target==='split')return {window:full,w:1280,h:720,layer:[628,472,framing.right?646:6,124]};
  if(target==='pip'){
    const {span,x,y}=roundPortrait(face?[face]:[],154);
    return {window:{width:span,height:span,x,y},w:1280,h:720,layer:[154,154,1104,440],circle:true};
  }
  return {window:full,w:1024,h:768};
}

export async function portraitPreview(dir,file,framing,stats={},save=false){
  const {target}=framing;
  const usesFace=target==='lecture'&&!framing.aspect||target==='pip';
  const geometry=usesFace?await previewFace(dir,file):null;
  const p=previewPlan(framing,geometry?.face),{x,y,width,height}=p.window;
  const crop=p.native?'[0:v]setsar=1':'[0:v]scale=1024:768:flags=lanczos,setsar=1,crop='+[width,height,x,y].join(':');
  let filter=crop+',scale='+p.w+':'+p.h+':flags=lanczos';
  if(p.blur)filter=crop+',split[plate][host];[plate]scale=1280:-2,crop=1280:720,setsar=1,gblur=sigma=30:steps=2[soft];[host]scale=960:720:flags=lanczos[sharp];[soft][sharp]overlay=(W-w)/2:0';
  if(p.layer){
    const [w,h,ox,oy]=p.layer;
    filter=crop+',scale='+w+':'+h+':flags=lanczos';
    if(p.circle)filter+=",format=gbrp,geq=r='if(lt(hypot(X-77,Y-77),77),r(X,Y),20)':g='if(lt(hypot(X-77,Y-77),77),g(X,Y),26)':b='if(lt(hypot(X-77,Y-77),77),b(X,Y),32)'";
    filter+=',pad='+[p.w,p.h,ox,oy].join(':')+':color=0x141a20';
  }
  const {stdout}=await ff(dir,['-i',file,'-filter_complex',filter+',setsar=1,format=rgb24[out]',
    '-map','[out]','-frames:v','1',...(save?['framing-preview.png']:['-f','image2pipe','-c:v','png','-'])],
    {encoding:'buffer',maxBuffer:5*1024*1024,timeout:15000});
  const faceWidth=geometry?.anchorDetected?geometry.face[0]:stats.faceWidth;
  const tight=framing.shot==='half'&&target!=='pip'&&(stats.limited||stats.sourceLimited||
    (faceWidth*(p.native?width:1024)/height>FINAL_FRAMING.maxHeadFraction));
  const headY=stats.headTop*(p.native?height:768);
  const clipped=Number.isFinite(headY)&&(headY<y+5||headY>y+height*.32);
  return {target,window:p.window,approximate:['stack','split','pip'].includes(target)||Boolean(usesFace&&!geometry.anchorDetected),
    ...(['head','bust','waist','unknown'].includes(stats.sourceFraming)?{sourceFraming:stats.sourceFraming}:{}),
    ...(['microphone','desk'].includes(stats.propOmitted)?{propOmitted:stats.propOmitted}:{}),
    tight:Boolean(tight||clipped),...(save?{}:{image:'data:image/png;base64,'+stdout.toString('base64')})};
}
