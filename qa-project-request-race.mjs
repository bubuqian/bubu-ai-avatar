// Real Chrome navigation; every request is intercepted. No server or model.
import {test} from 'node:test';
import {launchManaged,closeManaged} from './browser-lifecycle.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {PROFILE} from './profile.mjs';

const origin='http://avatar-jobs.test',A='p-'+'a'.repeat(24),B='p-'+'b'.repeat(24);
const fixture=id=>{
  const title=id===A?'Alpha':'Beta';
  return {id,rev:1,type:'free',draft:{title,profile:PROFILE.id,mode:'talk',stage:'studio',
    scenes:[1,2].map(i=>({text:title+' '+i,language:'en',motion:'steady',layout:'host',videoSource:'new'}))}};
};
const jobs=(id,offset)=>{
  const prefix=id===A?'a':id===B?'b':'c';
  const row={id:'j-'+prefix.repeat(15)+offset,kind:'test',title:prefix+' job '+offset,status:'done',step:'Finished'};
  return {items:[row],total:id===B?9:1,tracked:[],active:null};
};
const card=(id,off=0)=>'#jobs [data-job-id="'+jobs(id,off).items[0].id+'"]';

test('delayed job responses cannot change the current project, selection or jobs page',
  {skip:!process.env.AVATAR_QA_BROWSER,timeout:45000},async t=>{
  const pp=createRequire(import.meta.url)(process.env.AVATAR_QA_PUPPETEER||
    join(process.env.LOCALAPPDATA,'AvatarStudio','Motion','node_modules','puppeteer-core'));
  const browser=await launchManaged(pp,{executablePath:process.env.AVATAR_QA_BROWSER,headless:true,
    args:['--disable-gpu','--disable-background-networking','--no-first-run']});
  t.after(()=>closeManaged(browser));
  const page=await browser.newPage(),faults=[],projects=[fixture(A),fixture(B)];
  page.setDefaultTimeout(4000);
  await page.setViewport({width:1400,height:960});
  await page.setRequestInterception(true);
  page.on('pageerror',err=>faults.push(err.message));
  let hold=null;
  page.on('request',r=>{void (async()=>{
    const url=new URL(r.url()),p=url.pathname;
    if(url.origin!==origin)return r.abort();
    const reply=(data,status=200)=>r.respond({status,contentType:'application/json',body:JSON.stringify(data)});
    if(p==='/'||/^\/[\w-]+\.(js|css)$/u.test(p)){
      const file=p==='/'?'index.html':p.slice(1);
      return r.respond({contentType:p==='/'?'text/html;charset=utf-8':p.endsWith('.js')?'text/javascript':'text/css',
        body:await readFile(join(import.meta.dirname,'dist',file))});
    }
    if(p==='/api/health')return reply({online:true,idle:true});
    if(p==='/api/config')return reply({profile:PROFILE,actionPlanner:{providers:{codex:'Codex CLI'},defaultModel:'fixture'}});
    if(p==='/api/prompts/preview')return reply({prompt:'Fixture',performance:[],editRows:[]});
    if(p==='/api/projects')return reply(projects.map(({id,type,draft,rev})=>({id,type,rev,title:draft.title,scenes:2,updated:'2026-01-01T00:00:00Z'})));
    const project=projects.find(v=>p==='/api/projects/'+v.id);
    if(project){
      if(r.method()==='POST'){
        const {draft}=JSON.parse(r.postData());
        assert.equal(draft.title,project.draft.title);
        project.draft=draft;project.rev++;
      }
      return reply(project);
    }
    if(p==='/api/jobs'&&r.method()==='GET'){
      const id=url.searchParams.get('project'),offset=Number(url.searchParams.get('offset'));
      if(hold?.id===id){
        const delayed=hold;hold=null;
        delayed.resolve(fail=>fail?reply({error:'OLD JOB ERROR'},503):reply(jobs(id,offset)));
        return;
      }
      return reply(jobs(id,offset));
    }
    return reply({},404);
  })().catch(e=>{faults.push(e.message);void r.abort().catch(()=>{});});});
  const click=async selector=>{await page.waitForSelector(selector,{visible:true});await page.click(selector);};
  const delayRefresh=async id=>{
    const {promise,resolve}=Promise.withResolvers();hold={id,resolve};
    await click('#refresh');return promise;
  };
  const navigate=selector=>Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),click(selector)]);
  await page.goto(origin+'/?project='+A);
  await page.waitForSelector(card(A));
  const fromA=await delayRefresh(A);
  await navigate('#project-library-open');
  await navigate('.project-card[aria-label="Beta"] .lib-actions > button:first-child');
  await page.waitForSelector(card(B));
  await click('#scene-timeline .scene-timeline-cell:nth-child(2) .scene-timeline-card');
  await click('[data-workspace="history"]');
  // Some Chrome releases cancel the intercepted request at navigation.
  await fromA(false).catch(e=>{if(!/Invalid InterceptionId|Target closed|request is already handled/iu.test(e.message))throw e;});
  await page.waitForSelector(card(B),{visible:true});
  assert.equal(await page.$(card(A)),null);
  assert.equal(await page.$eval('#project-context-name',n=>n.textContent),'Beta');
  assert.equal(await page.$eval('#scenes textarea[data-key=text]',n=>n.value),'Beta 2');

  // Move forward during a poll. An error from page one must not replace
  // page two, nor force the user to wait for the next scheduled poll.
  const first=await delayRefresh(B);
  await click('#project-jobs-next');
  await first(true);
  await page.waitForFunction(sel=>document.querySelector(sel)||document.querySelector('#project-job-hint').textContent.includes('OLD JOB ERROR'),
    {timeout:2500},card(B,8));
  assert.doesNotMatch(await page.$eval('#project-job-hint',n=>n.textContent),/OLD JOB ERROR/u);
  await page.waitForSelector(card(B,8),{visible:true});
  assert.equal(await page.$(card(B,0)),null);
  const second=await delayRefresh(B);
  await click('#project-job-toggle');
  await second(false);
  await page.waitForSelector(card('unassigned'),{visible:true,timeout:2500});
  assert.equal(await page.$(card(B,8)),null);
  await click('#project-job-toggle');
  await page.waitForSelector(card(B),{visible:true});
  // An actual failure for this view must remain visible and recoverable.
  const current=await delayRefresh(B);
  await current(true);
  await page.waitForFunction(()=>document.querySelector('#project-job-hint').textContent.includes('OLD JOB ERROR'));
  await click('#refresh');
  await page.waitForFunction(()=>!document.querySelector('#project-job-hint').textContent.includes('OLD JOB ERROR'));
  await click('[data-workspace="edit"]');
  assert.equal(await page.$eval('#scenes textarea[data-key=text]',n=>n.value),'Beta 2');
  assert.deepEqual(faults,[]);
});
