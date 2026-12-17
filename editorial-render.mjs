import {mkdtemp,rmdir,unlink} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {FOLIO_STYLE,usesNativeGraphics,isCollectionStyle} from './dist/presentation-options.js';
import {templateBoardPage} from './template-board.mjs';
import {templateLayerPage} from './template-layer.mjs';
import {folioLayerPage} from './folio-layer.mjs';
import {folioBoardPage} from './folio-board.mjs';
import {renderTemplateCanvas} from './animation-html.mjs';
import {calloutModel,calloutPage} from './editorial-layer.mjs';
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
  if(!usesNativeGraphics(graphic.graphicStyle))return false;
  const page=graphic.graphicStyle===FOLIO_STYLE?folioBoardPage:boardPage;
  const html=isCollectionStyle(graphic.graphicStyle)
    ?templateBoardPage(graphic,seconds,{still,corner:graphic.corner})
    :page(graphic,{seconds,still,corner:graphic.corner});
  return render({html,output:resolve(path),seconds,width:1280,height:720},still);
}
export async function editorialLayer(scene,layout,seconds,style){
  const model=calloutModel(scene,layout,seconds);
  if(!model)return null;
  const {height,html}=isCollectionStyle(style)?templateLayerPage(model,style):
    style===FOLIO_STYLE?folioLayerPage(model):calloutPage(model);
  const dir=await mkdtemp(join(tmpdir(),'bubu-card-'));
  const path=join(dir,'layer.mov');
  const close=async()=>{
    await unlink(path).catch(()=>{});
    await rmdir(dir).catch(()=>{});
  };
  try{
    if(await render({html,output:path,alpha:true,width:1280,height,seconds}))return {path,x:0,y:0,close};
  }catch(error){await close();throw error;}
  await close();return null;
}
