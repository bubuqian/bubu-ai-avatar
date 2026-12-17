import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {upgrade} from './upgrade.mjs';

test('upgrade is preview-only by default, refuses active/nested/used destinations and verifies a fresh copy',async()=>{
  const root=await mkdtemp(join(tmpdir(),'studio upgrade-'));
  const src=join(root,'V1'),to=join(root,'新版本');
  for(const d of [src,to]){
    await mkdir(join(d,'dist'),{recursive:true});
    for(const f of ['server.mjs','dist/guide.js','Start-Bubu-AI-Avatar.bat'])await writeFile(join(d,f),'stub');
  }
  await mkdir(join(src,'local-data','资料'),{recursive:true});
  const media='local-data/资料/note.txt';
  await writeFile(join(src,media),'test');
  await writeFile(join(src,'avatar-studio.local.json'),'{}');
  const before=await readdir(to);
  assert.equal((await upgrade(src,{to})).files,2);
  assert.deepEqual(await readdir(to),before);
  await assert.rejects(()=>upgrade(src,{to:src,apply:true}),/separate/);
  const listener=createServer(socket=>socket.destroy()).listen(0,'127.0.0.1');
  await once(listener,'listening');
  const opts={to,port:listener.address().port,apply:true};
  try{await assert.rejects(()=>upgrade(src,opts),/Stop/)}finally{listener.close();await once(listener,'close')}
  const results=await Promise.allSettled([upgrade(src,opts),upgrade(src,opts)]);
  assert.equal(results.filter(v=>v.value?.verified).length,1);
  assert.match(results.find(v=>v.status==='rejected').reason.message,/interrupted|already/);
  for(const dir of [src,to])assert.equal(await readFile(join(dir,media),'utf8'),'test');
  await assert.rejects(()=>upgrade(src,opts),/already/);
});
