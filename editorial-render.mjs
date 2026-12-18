import {mkdtemp,rmdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {FOLIO_STYLE,usesNativeGraphics,isCollectionStyle,visualTemplate,overlayNoSpace} from './dist/presentation-options.js';
import {studioPalette,studioDesign} from './dist/studio-design.js';
import {chartPage} from './dist/chart-art.js';
import {templateBoardPage} from './template-board.mjs';
import {templateLayerPage} from './template-layer.mjs';
import {folioLayerPage} from './folio-layer.mjs';
import {folioBoardPage} from './folio-board.mjs';
import {renderTemplateCanvas} from './animation-html.mjs';
import {calloutModel,calloutPage,chartBeats} from './editorial-layer.mjs';
import {boardPage} from './editorial-board.mjs';

// Native templates are an enhancement. The built-in subtitle renderer is still
// available on machines without the optional offline browser runtime.
async function render(options,still=false){
  try{await renderTemplateCanvas(options,still);return true;}
  catch(error){
    if(error.uiId==='animation.htmlRuntime')return false;
    throw error;
  }
}
export async function editorialGraphic(graphic,path,seconds,still=false){
  if(graphic.chartVersion===1){
    // A list of subtitles cannot faithfully replace a chart. Surface the
    // bilingual HTML runtime diagnosis instead of silently dropping geometry.
    const style=visualTemplate(graphic.graphicStyle)||visualTemplate(FOLIO_STYLE);
    const {html}=chartPage(graphic,style,seconds,{still,times:graphic.chartBeats});
    await renderTemplateCanvas({html,output:resolve(path),seconds,width:1280,height:720},still);
    return true;
  }
  if(!usesNativeGraphics(graphic.graphicStyle))return false;
  const page=graphic.graphicStyle===FOLIO_STYLE?folioBoardPage:boardPage;
  const html=isCollectionStyle(graphic.graphicStyle)
    ?templateBoardPage(graphic,seconds,{still,corner:graphic.corner})
    :page(graphic,{seconds,still,corner:graphic.corner});
  return render({html,output:resolve(path),seconds,width:1280,height:720},still);
}
function structuredLayer(scene,model,style,design){
  const {slots,seconds}=model;
  const still=design?.motion==='still'||scene.graphic.animation==='still';
  const rows=scene.graphic.items.length;
  if(slots.some(slot=>slot.h<86)||still&&(slots.length===1?
    slots[0].h<Math.max(86,Math.ceil(26*rows)):slots[1].h<Math.ceil(20*rows)))throw overlayNoSpace();
  let theme=visualTemplate(style)||visualTemplate(FOLIO_STYLE);
  if(design){
    const {paper,ink,accent,font,radius}=studioPalette(design);
    theme={...theme,colors:[paper,ink,accent],font,radius,opacity:studioDesign(design).opacity};
  }
  return chartPage(scene.graphic,theme,seconds,{slots,times:chartBeats(scene,seconds),still:design?.motion==='still'});
}
export async function editorialLayer(scene,layout,seconds,style,design){
  const model=calloutModel(scene,layout,seconds);
  if(!model&&scene.graphic.chartVersion===1)throw overlayNoSpace();
  if(!model)return null;
  const structured=scene.graphic.chartVersion===1;
  const {height,html}=structured?structuredLayer(scene,model,style,design):isCollectionStyle(style)?templateLayerPage(model,style):
    style===FOLIO_STYLE?folioLayerPage(model):calloutPage(model);
  const dir=await mkdtemp(join(tmpdir(),'bubu-card-'));
  const path=join(dir,'layer.mov');
  const close=async()=>{
    await unlink(path).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  };
  try{
    const options={html,output:path,alpha:true,width:1280,height,seconds};
    if(structured)await renderTemplateCanvas(options);
    if(structured||await render(options))return {path,x:0,y:0,close};
  }catch(error){await close();throw error;}
  await close();return null;
}
