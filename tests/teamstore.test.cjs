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
    get:async p=>{const v=db.get(p);return v===undefined?null:JSON.parse(JSON.stringify(v));},
    on:(p,f)=>{subs.push({p,f});fire();return()=>{};}});
  return {db,backend,offline(){online=false;},online(){online=true;waiters.splice(0).forEach(r=>r());}};
}
// 시험용 팀 키 (실제 app/teamkey.js 와 같은 형식, 비밀번호만 시험용)
const {subtle}=globalThis.crypto,B=u=>Buffer.from(u).toString('base64');
const PW='test-password';
const KEYP=(async()=>{
  const kp=await subtle.generateKey({name:'RSA-OAEP',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['encrypt','decrypt']);
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const base=await subtle.importKey('raw',new TextEncoder().encode(PW),'PBKDF2',false,['deriveKey']);
  const k=await subtle.deriveKey({name:'PBKDF2',salt,iterations:1000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt']);
  const ct=new Uint8Array(await subtle.encrypt({name:'AES-GCM',iv},k,new Uint8Array(await subtle.exportKey('pkcs8',kp.privateKey))));
  return {v:1,pub:B(new Uint8Array(await subtle.exportKey('spki',kp.publicKey))),priv:{salt:B(salt),iv:B(iv),iter:1000,ct:B(ct)}};
})();
async function load(fake,uid,storage=new Map()){
  const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  const win={TJNET:{configured:true,connect:async()=>fake.backend(uid)},TEAMJ_KEY:await KEYP,crypto:globalThis.crypto};
  vm.runInNewContext(source,{window:win,localStorage,console,crypto:globalThis.crypto,TextEncoder,TextDecoder,atob,btoa});
  await win.TEAMJ_STORE.ready;
  return {store:win.TEAMJ_STORE,storage};
}
const rec=(sid,pid,end=true,extra={})=>({sid,pid,created:'2026-12-08T01:00:00Z',step:end?1:0,steps:[{t:'welcome'},{t:'end'}],trials:[],surveys:[],interview:{memo:'한글 메모 ✓'},...extra});

test('finished record is saved in full plus a small index entry, with no setup',async()=>{
  const f=fakeDb();const {store}=await load(f,'researcherA');
  assert.equal(await store.upload(rec('P01_a','P01')),true);
  const full=f.db.get('records/P01_a');assert.equal(full.by,'researcherA');
  assert.ok(full.payload.startsWith('E1.'));assert.ok(!full.payload.includes('interview')); // 잠겨서 저장됨: 내용이 그대로 보이지 않음
  assert.deepEqual({...f.db.get('recordIndex/P01_a'),saved_at:0},{by:'researcherA',pid:'P01',created:'2026-12-08T01:00:00Z',done:true,saved_at:0});
  assert.ok(store.uploadedAt('P01_a'));assert.deepEqual([...store.pendingSids()],[]);
});
test('another computer sees the team list, marked as not its own',async()=>{
  const f=fakeDb();const a=await load(f,'A');await a.store.upload(rec('P01_a','P01'));await a.store.upload(rec('P02_b','P02',false));
  const b=await load(f,'B');await tick();
  const rows=JSON.parse(JSON.stringify(b.store.state.list.map(x=>[x.pid,x.done,x.mine]).sort()));
  assert.deepEqual(rows,[['P01',true,false],['P02',false,false]]);
});
test('record saved while offline is kept as pending and resent after a reload',async()=>{
  const f=fakeDb();f.offline();const a=await load(f,'A');
  a.store.upload(rec('P03_c','P03'));await tick();
  assert.deepEqual([...a.store.pendingSids()],['P03_c']);assert.equal(f.db.has('records/P03_c'),false);
  const again=await load(f,'A',a.storage);assert.deepEqual([...again.store.pendingSids()],['P03_c']); // 새로고침 뒤에도 남아 있음
  f.online();const ok=await again.store.upload(rec('P03_c','P03'));assert.equal(ok,true);await tick();
  assert.ok(f.db.has('records/P03_c'));assert.deepEqual([...again.store.pendingSids()],[]);
});
test('saves made while one is in flight are sent afterwards; the newest wins',async()=>{
  const f=fakeDb();const {store}=await load(f,'A');
  const p1=store.upload(rec('P04_d','P04',true,{v:1}));const p2=store.upload(rec('P04_d','P04',true,{v:2}));
  await p1;await p2;await tick();assert.equal((await store.unlock(PW),await store.fetchRecord('P04_d')).v,2);
});
test('participant ids with unusual characters still make a valid key',async()=>{
  const f=fakeDb();const {store}=await load(f,'A');await store.upload(rec('P 05/가.x','P 05'));
  assert.ok(f.db.has('records/P_05___x'));
});
test('another computer opens the full record only with the password, and remembers it after a reload',async()=>{
  const f=fakeDb();const a=await load(f,'A');await a.store.upload(rec('P06_f','P06'));
  const b=await load(f,'B');
  await assert.rejects(b.store.fetchRecord('P06_f'));assert.equal(b.store.unlocked(),false);
  assert.equal(await b.store.unlock('wrong'),false);assert.equal(b.store.unlocked(),false);
  assert.equal(await b.store.unlock(PW),true);
  const got=await b.store.fetchRecord('P06_f');assert.equal(got.interview.memo,'한글 메모 ✓');assert.equal(got.pid,'P06');
  const b2=await load(f,'B',b.storage);assert.equal(b2.store.unlocked(),true); // 새로고침해도 다시 묻지 않음
  assert.equal((await b2.store.fetchRecord('P06_f')).sid,'P06_f');
  b2.store.lock();const b3=await load(f,'B',b.storage);assert.equal(b3.store.unlocked(),false);
});
test('a record opened from another computer is never re-uploaded from here',async()=>{
  const f=fakeDb();const a=await load(f,'A');await a.store.upload(rec('P07_g','P07'));
  const b=await load(f,'B');await b.store.unlock(PW);const got=await b.store.fetchRecord('P07_g');
  assert.equal(b.store.isForeign('P07_g'),true);
  assert.equal(await b.store.upload({...got,interview:{memo:'B가 고침'}}),false);
  assert.equal(f.db.get('records/P07_g').by,'A');assert.deepEqual([...b.store.pendingSids()],[]);
});
