import {join} from 'node:path';

export const HYPERFRAMES_VERSION='0.10.4';
export const GSAP_VERSION='3.13.0';
export const MOTION_REGISTRY='https://registry.npmjs.org';
const pinnedMotion=[
  ['hyperframes',HYPERFRAMES_VERSION,'sha512-g8GQ7k/bzrSuj6nsK8eE9bdBjmm4GWip7bNLlR3bzHtW0o1xqY3sbg1IBwe5aE058rjFIAOBvAZBOzCSkoXQsQ=='],
  ['gsap',GSAP_VERSION,'sha512-QL7MJ2WMjm1PHWsoFrAQH/J8wUeqZvMtHO58qdekHpCfhvhSL4gSiz6vJf5EeMP0LOn3ZCprL2ki/gjED8ghVw=='],
];
export function validMotionLock(manifest,lock){
  const packages=lock?.packages;
  return lock?.lockfileVersion===3&&pinnedMotion.every(([name,version,integrity])=>{
    const pkg=packages?.['node_modules/'+name];
    return manifest?.dependencies?.[name]===version&&packages?.['']?.dependencies?.[name]===version&&
      pkg?.version===version&&pkg?.integrity===integrity&&pkg?.resolved===`${MOTION_REGISTRY}/${name}/-/${name}-${version}.tgz`;
  })&&Object.entries(packages).every(([name,pkg])=>!name||(
    pkg?.resolved?.startsWith(MOTION_REGISTRY+'/')&&/^sha512-[A-Za-z0-9+/]{86}==$/u.test(pkg?.integrity||'')
  ));
}
export const motionHome=env=>env.LOCALAPPDATA?join(env.LOCALAPPDATA,'AvatarStudio','BundledMotion',`hf-${HYPERFRAMES_VERSION}-gsap-${GSAP_VERSION}`):'';
export const motionCli=home=>home?join(home,'node_modules','hyperframes','bin','hyperframes.mjs'):'';
export const motionGsap=home=>home?join(home,'node_modules','gsap','dist','gsap.min.js'):'';
