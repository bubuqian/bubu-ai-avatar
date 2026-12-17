import {readFileSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';

const require=createRequire(import.meta.url);
function file(path){
  try{return Boolean(path&&statSync(path,{throwIfNoEntry:false})?.isFile());}catch{return false;}
}
const version=path=>{
  try{return JSON.parse(readFileSync(join(dirname(path),'..','package.json'),'utf8')).version;}
  catch{return '';}
};
function paths(root){
  const modules=root&&join(root,'node_modules');
  return {cli:modules&&join(modules,'hyperframes','bin','hyperframes.mjs'),
          gsap:modules&&join(modules,'gsap','dist','gsap.min.js')};
}

export function captureDriver(cli,override=process.env.AVATAR_HTML_PUPPETEER){
  if(override){try{return require(override);}catch{}}
  if(!cli)return null;
  try{return require(require.resolve('puppeteer-core',{paths:[dirname(cli)]}));}catch{return null;}
}
function ready({cli,gsap},pins){
  return file(cli)&&file(gsap)&&version(cli)===pins.hyperframes&&version(gsap)===pins.gsap&&
    typeof captureDriver(cli)?.launch==='function';
}
export function installedMotion(root,pins){
  return Boolean(root&&ready(paths(root),pins));
}

export function browserCandidates(vars){
  const names=[vars.AVATAR_HYPERFRAMES_BROWSER,process.env.CHROME_PATH];
  for(const root of [process.env['ProgramFiles(x86)'],process.env.ProgramW6432,process.env.ProgramFiles,process.env.LOCALAPPDATA]){
    if(root)names.push(join(root,'Google','Chrome','Application','chrome.exe'),join(root,'Microsoft','Edge','Application','msedge.exe'));
  }
  if(process.platform!=='win32')names.push('/usr/bin/chromium','/usr/bin/google-chrome');
  const explicit=new Set(names.slice(0,2));
  // Keep overrides first. Prefer the native Chrome CLI path over an Edge
  // launcher that can hand off to another process on Windows.
  const rank=p=>explicit.has(p)?0:/msedge\.exe$/i.test(p)?2:1;
  return [...new Set(names.filter(file))].sort((a,b)=>rank(a)-rank(b));
}

const probes=new Map();
export async function firstWorkingBrowser(candidates,driver){
  if(!driver?.launch)return '';
  for(const executablePath of candidates){
    let browser,verified=false;
    try{
      browser=await launchManaged(driver,{executablePath,headless:true,timeout:6000,protocolTimeout:5000,
        args:['--no-first-run','--disable-background-networking','--disable-component-update','--disable-sync','--disable-gpu']});
      await browser.version();
      verified=true;
    }catch{/* A browser can be installed but unable to start headless. */}
    if(browser){
      // Do not start additional browsers if the previous one may still be running.
      try{await closeManaged(browser);}catch{return '';}
    }
    if(verified)return executablePath;
  }
  return '';
}

function discoverMotion(installRoot,vars,pins){
  const managed=installedMotion(installRoot,pins);
  const override=vars.AVATAR_HYPERFRAMES_CLI;
  const earlier=process.env.LOCALAPPDATA&&join(process.env.LOCALAPPDATA,'AvatarStudio','Motion');
  const custom=override&&{cli:override,gsap:vars.AVATAR_HYPERFRAMES_GSAP||resolve(dirname(override),'../../gsap/dist/gsap.min.js')};
  const pair=managed?paths(installRoot):custom&&ready(custom,pins)?custom:installedMotion(earlier,pins)?paths(earlier):null;
  const {cli='',gsap=''}=pair||{},candidates=browserCandidates(vars);
  const key=JSON.stringify([cli,process.env.AVATAR_HTML_PUPPETEER,candidates]);
  return {managed,cli,gsap,candidates,key};
}

// The editor only needs to know whether to offer motion controls. Loading a
// project must never start a browser or wait for an in-flight render probe.
export function inspectMotion(installRoot,vars,pins){
  const {cli,candidates,key}=discoverMotion(installRoot,vars,pins);
  const entry=probes.get(key);
  const verified=entry&&entry.expires>Date.now()?entry.browser:undefined;
  return {available:Boolean(cli&&candidates.length&&verified!==''),browserVerified:Boolean(cli&&verified)};
}

export async function detectMotion(installRoot,vars,pins){
  const {managed,cli,gsap,candidates,key}=discoverMotion(installRoot,vars,pins);
  const driver=cli&&captureDriver(cli);
  let browser='';
  if(driver?.launch){
    let entry=probes.get(key);
    if(!entry||entry.expires<Date.now()){
      entry={promise:firstWorkingBrowser(candidates,driver),expires:Date.now()+300000};
      probes.set(key,entry);
    }
    browser=await entry.promise;
    if(entry.browser===undefined){
      entry.browser=browser;
      if(!browser)entry.expires=Date.now()+10000;
    }
  }
  // A browser path alone is a candidate for setup, never proof that the runtime works.
  return {cli,gsap,browser:browser||(!driver&&candidates[0])||'',browserVerified:Boolean(browser),
    installRoot,managedInstalled:managed,found:Boolean(cli&&browser)};
}
