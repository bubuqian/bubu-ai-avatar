import {preflightReport} from './preflight.mjs';

// Opt in for this check only. Do not infer intent from which models happen to be installed.
const includeH3Image=process.argv.slice(2).some(arg=>/^-IncludeH3Image$/iu.test(arg));
const {video,tailVideo,motionVideo:motion,image,sceneAnchor,background}=await preflightReport(includeH3Image?'all':'video');
console.log(JSON.stringify({video,tailVideo,motion,...(includeH3Image?{image,sceneAnchor,background}:{})}));
