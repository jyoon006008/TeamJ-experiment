const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app/teamstore.js'),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,5));
// 가짜 Firebase: 경로 -> 값. update('', {path: value}) 만 흉내. offline이면 update가 연결될 때까지 기다린다(실제 SDK처럼)
function fakeDb(){
  const db=new Map(),subs=[];let online=true,waiters=[];
  const fire=()=>subs.forEach(({p,f})=>{const out={};for(const [k,v] of db)if(k.startsWith(p+'/'))out[k.slice(p.length+1)]=v;f(Object.keys(out).length?out:null);});
  const backend=uid=>({uid,
    update:async(_,patch)=>{if(!online)await new Promise(r=>waiters.push(r));for(const [k,v] of Object.entries(patch))v==null?db.delete(k):db.set(k,JSON.parse(JSON.stringify(v)));fire();},
    on:(p,f)=>{subs.push({p,f});fire();return()=>{};}});
  return {db,backend,offline(){online=false;},online(){online=true;waiters.splice(0).forEach(r=>r());}};
}
function load(fake,uid,storage=new Map()){
  const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  const win={TJNET:{configured:true,connect:async()=>fake.backend(uid)}};
  vm.runInNewContext(source,{window:win,localStorage,console});
  return {store:win.TEAMJ_STORE,storage};
}
const rec=(sid,pid,end=true,extra={})=>({sid,pid,created:'2026-12-08T01:00:00Z',step:end?1:0,steps:[{t:'welcome'},{t:'end'}],trials:[],surveys:[],interview:{memo:'한글 메모 ✓'},...extra});

test('finished record is saved in full plus a small index entry, with no setup',async()=>{
  const f=fakeDb();const {store}=load(f,'researcherA');
  assert.equal(await store.upload(rec('P01_a','P01')),true);
  const full=f.db.get('records/P01_a');assert.equal(full.by,'researcherA');
  assert.equal(JSON.parse(full.payload).interview.memo,'한글 메모 ✓');
  assert.deepEqual({...f.db.get('recordIndex/P01_a'),saved_at:0},{by:'researcherA',pid:'P01',created:'2026-12-08T01:00:00Z',done:true,saved_at:0});
  assert.ok(store.uploadedAt('P01_a'));assert.deepEqual([...store.pendingSids()],[]);
});
test('another computer sees the team list, marked as not its own',async()=>{
  const f=fakeDb();const a=load(f,'A');await a.store.upload(rec('P01_a','P01'));await a.store.upload(rec('P02_b','P02',false));
  const b=load(f,'B');await tick();
  const rows=JSON.parse(JSON.stringify(b.store.state.list.map(x=>[x.pid,x.done,x.mine]).sort()));
  assert.deepEqual(rows,[['P01',true,false],['P02',false,false]]);
});
test('record saved while offline is kept as pending and resent after a reload',async()=>{
  const f=fakeDb();f.offline();const a=load(f,'A');
  a.store.upload(rec('P03_c','P03'));await tick();
  assert.deepEqual([...a.store.pendingSids()],['P03_c']);assert.equal(f.db.has('records/P03_c'),false);
  const again=load(f,'A',a.storage);assert.deepEqual([...again.store.pendingSids()],['P03_c']); // 새로고침 뒤에도 남아 있음
  f.online();const ok=await again.store.upload(rec('P03_c','P03'));assert.equal(ok,true);await tick();
  assert.ok(f.db.has('records/P03_c'));assert.deepEqual([...again.store.pendingSids()],[]);
});
test('saves made while one is in flight are sent afterwards; the newest wins',async()=>{
  const f=fakeDb();const {store}=load(f,'A');
  const p1=store.upload(rec('P04_d','P04',true,{v:1}));const p2=store.upload(rec('P04_d','P04',true,{v:2}));
  await p1;await p2;await tick();assert.equal(JSON.parse(f.db.get('records/P04_d').payload).v,2);
});
test('participant ids with unusual characters still make a valid key',async()=>{
  const f=fakeDb();const {store}=load(f,'A');await store.upload(rec('P 05/가.x','P 05'));
  assert.ok(f.db.has('records/P_05___x'));
});
