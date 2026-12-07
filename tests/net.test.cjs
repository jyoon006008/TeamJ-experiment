const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app/net.js'),'utf8');
const room='ABCDEFGHJKLMNPQRSTU2';
const tick=()=>new Promise(r=>setImmediate(r));
function harness(role='participant',storage=new Map()){
  let online, held=null; const writes=[], db=new Map();
  db.set(`rooms/${room}/owner`,'owner');
  const be={uid:role==='researcher'?'owner':'participant',
    claim:async(p,v)=>{if(!db.get(p))db.set(p,v);return db.get(p);},get:async p=>db.get(p)||null,
    set:async(p,v)=>{writes.push({p,v}); if(held)await held; db.set(p,v);},
    update:async(p,v)=>{writes.push({p,v});},on(){},onDisconnectRemove:async()=>{},
    connected:f=>{online=f;f(true);}};
  const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const win={TEAMJ_NET_BACKEND:async()=>be,addEventListener(){}};
  const ctx={window:win,location:{search:'?room='+room,href:'https://example.org/experiment.html'},document:{body:{dataset:{role},appendChild(){}},createElement:()=>({setAttribute(){}})},localStorage,crypto:webcrypto,URL,URLSearchParams,Uint8Array,console,setInterval(){}};
  vm.runInNewContext(source,ctx);
  return {net:win.TJNET,writes,storage,db,offline:()=>online(false),online:()=>online(true),hold:()=>{let release;held=new Promise(r=>release=r);return()=>{held=null;release();};}};
}
test('session waits for active sid; acknowledgement clears only the saved outbox',async()=>{
  const h=harness();await h.net.init();h.net.queueSession({sid:'one',step:2});await tick();assert.equal(h.writes.length,0);
  h.net.acceptSession('one');await tick();assert.equal(h.writes.length,1);assert.equal(h.net.state.pending,false);
  assert.equal(JSON.parse(h.writes[0].v.payload).step,2);
});
test('offline submission survives page reload and sends after session validation',async()=>{
  const h=harness();await h.net.init();h.net.acceptSession('one');h.offline();h.net.queueSession({sid:'one',step:3});await tick();
  assert.equal(h.writes.length,0);assert.equal(h.net.state.pending,true);
  const re=harness('participant',h.storage);await re.net.init();assert.equal(re.net.pendingSession('one').step,3);assert.equal(re.writes.length,0);
  re.net.acceptSession('one');await tick();assert.equal(re.writes.length,1);assert.equal(re.net.state.pending,false);
});
test('acknowledging an earlier write cannot delete a newer pending submission',async()=>{
  const h=harness();await h.net.init();h.net.acceptSession('one');const release=h.hold();
  h.net.queueSession({sid:'one',step:1});await tick();h.net.queueSession({sid:'one',step:2});await tick();release();await tick();await tick();
  assert.deepEqual(h.writes.map(x=>JSON.parse(x.v.payload).step),[1,2]);assert.equal(h.net.state.pending,false);
});
test('stale outbox is retained separately and never sent to a new session',async()=>{
  const h=harness();await h.net.init();h.offline();h.net.queueSession({sid:'old',step:9});
  h.net.acceptSession('new');h.online();await tick();assert.equal(h.writes.length,0);assert.equal(h.net.pendingSession('old'),null);
  assert.ok([...h.storage.keys()].some(k=>k.endsWith(':recovered:old')));
});
test('researcher start atomically clears stale session and command; offline commands fail',async()=>{
  const h=harness('researcher');await h.net.init();await h.net.start({sid:'new'});
  assert.equal(h.writes[0].v.start.sid,'new');assert.equal(h.writes[0].v.session,null);assert.equal(h.writes[0].v.cmd,null);
  h.offline();await assert.rejects(h.net.start({sid:'next'}),/인터넷/);
});
test('room identifiers have 100 bits of randomness and old short codes are rejected',()=>{
  const h=harness();const ids=new Set(Array.from({length:200},()=>h.net.newRoom()));assert.equal(ids.size,200);
  assert.ok([...ids].every(s=>s.length===20&&h.net.valid(s)));assert.equal(h.net.valid('ABC123'),false);
});
test('pair reserves one computer and records the owning researcher',async()=>{
  const h=harness('researcher');await h.net.init();await h.net.pair('device-one');
  assert.equal(h.db.get(`rooms/${room}/device`),'device-one');
  assert.equal(h.db.get('bindings/device-one').owner,'owner');
  assert.equal(h.db.get('bindings/device-one').room,room);
  await assert.rejects(h.net.pair('device-two'),/이미 다른/);
});
test('occupied computer cannot be stolen and failed reservation is released',async()=>{
  const h=harness('researcher');await h.net.init();h.db.set('bindings/device-one',{owner:'other-researcher',room:'other'});
  await assert.rejects(h.net.pair('device-one'),/다른 연구자/);
  assert.equal(h.db.get(`rooms/${room}/device`),null);
  assert.equal(h.db.get('bindings/device-one').owner,'other-researcher');
});
test('reset keeps device pairing; unpair is blocked while a session is active',async()=>{
  const h=harness('researcher');await h.net.init();await h.net.pair('device-one');await h.net.reset();
  assert.equal(h.db.get(`rooms/${room}/device`),'device-one');assert.ok(h.db.get('bindings/device-one'));
  h.db.set(`rooms/${room}/start`,{sid:'active'});await assert.rejects(h.net.unpair(),/현재 기록/);
});
test('participant can release its own pairing only while no session is active',async()=>{
  const h=harness();h.db.set(`rooms/${room}/participant`,'participant');h.db.set(`rooms/${room}/device`,'participant');
  h.db.set('bindings/participant',{owner:'owner',room});h.db.set(`rooms/${room}/start`,{sid:'active'});
  await assert.rejects(h.net.leave(),/진행 중인 실험/);assert.equal(h.writes.length,0);
  h.db.delete(`rooms/${room}/start`);await h.net.leave();
  assert.deepEqual(Object.keys(h.writes[0].v).sort(),['bindings/participant',`rooms/${room}/device`,`rooms/${room}/participant`,`rooms/${room}/ping`].sort());
  assert.ok(Object.values(h.writes[0].v).every(v=>v===null));
});
test('participant release never touches another computer slot',async()=>{
  const h=harness();h.db.set(`rooms/${room}/participant`,'someone-else');h.db.set(`rooms/${room}/device`,'someone-else');
  await h.net.leave();assert.equal(h.writes.length,0);
});
test('researcher opening a room made by another browser is detected before any write',async()=>{
  const h=harness('researcher');h.db.set(`rooms/${room}/owner`,'other-browser');
  assert.equal(await h.net.init(),false);assert.equal(h.net.state.notOwner,true);
  assert.equal(h.db.get(`rooms/${room}/owner`),'other-browser');assert.equal(h.writes.length,0);
});
