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
 const url=cfg.databaseURL+'/rooms/'+room+'/'+path+'.json'+(user?'?auth='+encodeURIComponent(user.idToken):'');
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
  ok(await req(participant,'participant','PUT',participant.localId));
  denied(await req(outsider,'participant','PUT',outsider.localId));
  ok(await req(owner,'start','PUT',env('qa-session',{pid:'TEST_RULES'})));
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
  console.log(JSON.stringify({passed:checks,description:'live Firebase role permissions, relay, stale-session rejection and reset'}));
 }finally{
  await req(owner,'','PATCH',{start:null,session:null,cmd:null});
  // Remove only identities created by this test. Empty room identity metadata remains.
  await Promise.all([owner,participant,outsider].map(u=>fetch('https://identitytoolkit.googleapis.com/v1/accounts:delete?key='+cfg.apiKey,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({idToken:u.idToken})})));
 }
})().catch(e=>{console.error(e.message);process.exitCode=1;});
