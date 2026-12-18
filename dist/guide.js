// Pure routing shared by the website, CLI and MCP. No network or inference.
import {PROJECT_TYPES} from './project-types.js';
import {PRESENTATION_MODES} from './presentation-options.js';
// The app release is independent of saved recipes, model presets and MCP protocol versions.
export const RELEASE_VERSION='1.0.0-rc.21';
export const guideOptions=Object.freeze({
 material:['none','script','notes','deck','clips'],
 goal:['talk','explain','preserve','host','split','dynamic','redesign','manual'],
 orientation:['wide','portrait','landscape']
});
const modes={preserve:'slides',host:'presenter',split:'side-by-side',dynamic:'director',redesign:'studio'};
export function recommend(input={}){
 const {material='none',goal,language}=input;
 const tr=(zh,en)=>language==='en'?en:zh;
 for(const [key,values] of Object.entries(guideOptions))if(input[key]!==undefined&&!values.includes(input[key]))
   throw Error(tr('选项无效：','Invalid option: ')+key+' / '+values.join(', '));
 const deck=material==='deck'||Object.hasOwn(modes,goal);
 const type=goal==='manual'||material==='clips'?'free':deck?'presentation':
    goal==='talk'||(material==='script'&&!goal)?'manuscript':'explainer';
 const talk=type==='manuscript'||type==='free'&&material!=='clips';
 const orientation=input.orientation==='portrait'?'portrait':talk?(input.orientation??'wide'):'landscape';
 const portrait=orientation==='portrait';
 const mode=type==='presentation'?(portrait?'vertical':modes[goal]||'director'):null;
 const reasons={
    manuscript:tr('按原稿分段，只生成人物口播和字幕。','Split your script into presenter shots with captions.'),
    explainer:tr('先把主题或笔记整理成讲稿，再穿插要点、图解和动画。','Draft narration from the topic or notes, then mix in key points, diagrams and animation.'),
    free:tr('逐段决定用现有视频、动画还是新镜头。','Choose existing footage, animations or new takes segment by segment.'),
    slides:tr('原页全屏，圆形头像只在四角找留白。','Keep the slide full screen; place the face in the clearest corner.'),
    presenter:tr('人物全屏，原页等比放到人物旁的空位。','Keep the speaker full screen with a proportional slide inset.'),
    'side-by-side':tr('左右各占一半，人物可以换边。','Use equal halves; the presenter can switch sides.'),
    director:tr('保留原页，按讲解节奏在多种版式之间切换。','Keep the original pages and vary layouts as the story unfolds.'),
    studio:tr('按内容重组图文，动态叠加到人物身边。','Rebuild the material as animated overlays around the presenter.'),
    vertical:tr('手机竖屏：上方原页，下方居中人物，底部单列字幕。','Phone format: slide above a centered presenter, with a separate caption strip.')
 };
 const missing=[],notes=[];
 if(material==='none'&&!String(input.topic||'').trim()&&!deck)missing.push('topic');
 if(type==='presentation'&&material!=='deck')missing.push('deck');
 if(type==='free')missing.push('scenes');
 else if(material!=='script'&&type!=='presentation')missing.push('script');
 if(!input.presenter)missing.push('presenter');
 if(portrait&&!talk&&type!=='presentation')notes.push(tr('此模式不支持竖屏。请改用纯口播或演示讲解。','For portrait output choose a presenter-only video or presentation instead.'));
 if(portrait&&mode&&goal&&['host','split','redesign'].includes(goal))notes.push(tr('竖屏演示固定上下分屏，不能同时使用横屏版式。','Portrait presentations require a vertical split, not a landscape layout.'));
 if(!PROJECT_TYPES[type]||(mode&&!PRESENTATION_MODES[mode]))throw Error('Template unavailable');
 const createDefaults={type,...(mode?{mode}:type==='free'&&material==='clips'?{mode:'lecture'}:{}),orientation};
 const frame=portrait?'9:16 · 720×1280':talk&&orientation==='landscape'?'4:3 · 1024×768':'16:9 · 1280×720';
 return {...createDefaults,createDefaults:notes.length?null:createDefaults,reason:reasons[mode||type],frame,missing,notes,next:notes.length?'confirm-format':missing[0]||'review'};
}
