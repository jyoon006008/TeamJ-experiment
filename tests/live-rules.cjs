// Explicit opt-in integration test against configured Firebase; uses synthetic data only.
// Creates three disposable anonymous identities and a random QA room; resets payloads afterward.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
if(process.env.TEAMJ_LIVE_TEST!=='1')throw Error('Set TEAMJ_LIVE_TEST=1 to run the live integration check.');
const ctx={window:{}};vm.runInNewContext(fs.readFileSync('app/firebase-config.js','utf8'),ctx);
const cfg=ctx.window.TEAMJ_FIREBASE;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const room=[...randomBytes(20)].map(n=>alphabet[n%32]).join('');
async function identity(){
 const r=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+cfg.apiKey,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
 if(!r.ok)throw Error('Anonymous auth failed: '+r.status+' '+await r.text());return r.json();
}
async function req(user,path,method='GET',value){
 const target=path.startsWith('/')?path.slice(1):'rooms/'+room+'/'+path;
 const url=cfg.databaseURL+'/'+target+'.json'+(user?'?auth='+encodeURIComponent(user.idToken):'');
 const r=await fetch(url,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(value)})});
 const data=await r.json();return {status:r.status,data};
}
const env=(sid,v)=>({sid,payload:JSON.stringify({sid,...v})});
(async()=>{
 const [owner,participant,outsider]=await Promise.all([identity(),identity(),identity()]);
 let checks=0;
 const ok=(r)=>{assert.equal(r.status,200,JSON.stringify(r.data));checks++;};
 const denied=(r)=>{assert.ok(r.status===401||r.status===403,JSON.stringify(r));checks++;};
 try{
  ok(await req(owner,'owner','PUT',owner.localId));
  denied(await req(outsider,'owner','PUT',outsider.localId));
  const devicePath='/waiting/'+participant.localId,bindingPath='/bindings/'+participant.localId;
  denied(await req(outsider,devicePath,'PUT',{label:'TEST',updated:Date.now()}));
  ok(await req(participant,devicePath,'PUT',{label:'TEST_DEVICE',updated:Date.now()}));
  ok(await req(owner,'device','PUT',participant.localId));
  ok(await req(owner,bindingPath,'PUT',{owner:owner.localId,room}));
  denied(await req(outsider,bindingPath,'PUT',{owner:outsider.localId,room}));
  denied(await req(outsider,'participant','PUT',outsider.localId));
  ok(await req(participant,'participant','PUT',participant.localId));
  denied(await req(outsider,'participant','PUT',outsider.localId));
  ok(await req(owner,'start','PUT',env('qa-session',{pid:'TEST_RULES'})));
  denied(await req(owner,bindingPath,'DELETE'));
  denied(await req(owner,'participant','DELETE'));
  denied(await req(participant,bindingPath,'DELETE'));
  denied(await req(participant,'device','DELETE'));
  ok(await req(participant,'start'));
  denied(await req(null,'start'));denied(await req(outsider,'start'));
  denied(await req(participant,'start','PUT',env('bad',{})));
  denied(await req(participant,'cmd','PUT',env('qa-session',{type:'jump'})));
  ok(await req(owner,'cmd','PUT',env('qa-session',{type:'jump'})));
  ok(await req(participant,'session','PUT',env('qa-session',{trials:[{sample:true}]})));
  const actual=await req(owner,'session');ok(actual);assert.equal(JSON.parse(actual.data.payload).trials[0].sample,true);
  denied(await req(outsider,'session'));denied(await req(outsider,'session','PUT',env('qa-session',{})));
  denied(await req(participant,'session','PUT',env('old-session',{})));
  ok(await req(owner,'','PATCH',{start:null,session:null,cmd:null}));
  denied(await req(participant,'session','PUT',env('qa-session',{})));
  const bindingAfterReset=await req(owner,bindingPath);ok(bindingAfterReset);assert.equal(bindingAfterReset.data.room,room);
  ok(await req(owner,'start','PUT',env('second-session',{pid:'TEST_SECOND'})));
  denied(await req(participant,'session','PUT',env('qa-session',{old:true})));
  ok(await req(participant,'session','PUT',env('second-session',{fresh:true})));
  ok(await req(owner,'','PATCH',{start:null,session:null,cmd:null}));
  const unbind={['bindings/'+participant.localId]:null,['rooms/'+room+'/participant']:null,['rooms/'+room+'/device']:null,['rooms/'+room+'/ping']:null};
  denied(await req(outsider,bindingPath,'DELETE'));denied(await req(outsider,'device','DELETE'));denied(await req(outsider,'participant','DELETE'));
  ok(await req(participant,'/','PATCH',unbind)); // participant computer releases itself when no session is active
  ok(await req(owner,'device','PUT',participant.localId));ok(await req(owner,bindingPath,'PUT',{owner:owner.localId,room}));
  ok(await req(owner,'/','PATCH',unbind));
  ok(await req(participant,devicePath,'DELETE'));
  // team records: anyone signed in may file a sealed (encrypted) record under their own id; signed-in readers get only ciphertext; the small index is readable
  const recPath='/records/'+room+'_qa',idxPath='/recordIndex/'+room+'_qa';
  const recVal=u=>({by:u.localId,payload:'E1.AAAA.BBBB.CCCC',saved_at:Date.now()});
  const idxVal=u=>({by:u.localId,pid:'TEST_RULES',created:'2026-12-08T00:00:00Z',done:true,saved_at:Date.now()});
  ok(await req(owner,recPath,'PUT',recVal(owner)));ok(await req(owner,idxPath,'PUT',idxVal(owner)));
  ok(await req(owner,recPath));ok(await req(outsider,recPath));denied(await req(null,recPath));
  denied(await req(owner,recPath,'PUT',{...recVal(owner),payload:JSON.stringify({sid:'qa',pid:'TEST_RULES'})})); // plain (unsealed) records are refused
  ok(await req(outsider,idxPath));denied(await req(null,idxPath));
  denied(await req(outsider,recPath,'PUT',recVal(outsider)));denied(await req(outsider,recPath,'DELETE'));denied(await req(outsider,idxPath,'DELETE'));
  denied(await req(outsider,'/records/'+room+'_spoof','PUT',recVal(owner)));
  denied(await req(owner,'/records/'+room+'_bad','PUT',{...recVal(owner),extra:1}));
  ok(await req(owner,recPath,'PUT',recVal(owner)));
  ok(await req(owner,recPath,'DELETE'));ok(await req(owner,idxPath,'DELETE'));
  console.log(JSON.stringify({passed:checks,description:'live Firebase role permissions, relay, stale-session rejection and reset'}));
 }finally{
  await req(owner,'','PATCH',{start:null,session:null,cmd:null});
  await req(owner,'/bindings/'+participant.localId,'DELETE');
  await req(owner,'/records/'+room+'_qa','DELETE');await req(owner,'/recordIndex/'+room+'_qa','DELETE');
  await req(participant,'/waiting/'+participant.localId,'DELETE');
  // Remove only identities created by this test. Empty room identity metadata remains.
  await Promise.all([owner,participant,outsider].map(u=>fetch('https://identitytoolkit.googleapis.com/v1/accounts:delete?key='+cfg.apiKey,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:u.idToken})})));
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
