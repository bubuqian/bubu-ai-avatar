import {preflightReport} from './preflight.mjs';

// Opt in for this check only. Do not infer intent from which models happen to be installed.
const includeH3Image=process.argv.slice(2).some(arg=>/^-IncludeH3Image$/iu.test(arg));
const {motionVideo:motion,imageSetup,...checks}=await preflightReport(includeH3Image?'all':'video');
console.log(JSON.stringify({...checks,motion}));
