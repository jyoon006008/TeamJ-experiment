const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../app/teamstore.js'),'utf8');
const tick=()=>new Promise(r=>setTimeout(r,5));
// 가짜 GitHub contents API: path -> {sha, text}
function fakeGitHub({isPrivate=true,token='good'}={}){
  const files=new Map(),calls=[];let n=0;
  const res=(status,body,raw)=>({ok:status<300,status,json:async()=>body,text:async()=>raw!=null?raw:JSON.stringify(body)});
  async function fetch(url,opt={}){
    const u=new URL(url),m=u.pathname.match(/^\/repos\/([^/]+\/[^/]+)(?:\/contents\/(.*))?$/);calls.push({method:opt.method||'GET',path:u.pathname});
    if(opt.headers.Authorization!=='Bearer '+token)return res(401,{message:'Bad credentials'});
    if(!m||m[1]!=='team/data')return res(404,{message:'Not Found'});
    const p=m[2];
    if(p==null)return res(200,{private:isPrivate,permissions:{push:true}});
    if((opt.method||'GET')==='PUT'){
      const b=JSON.parse(opt.body),cur=files.get(p);
      if(cur&&b.sha!==cur.sha)return res(409,{message:'sha mismatch'});
      if(!cur&&b.sha)return res(422,{message:'sha given for new file'});
      const sha='s'+(++n);files.set(p,{sha,text:Buffer.from(b.content,'base64').toString('utf8')});
      return res(cur?200:201,{content:{sha,path:p}});
    }
    if(p==='sessions'){const list=[...files].filter(([k])=>k.startsWith('sessions/')).map(([k,v])=>({type:'file',name:k.split('/')[1],path:k,sha:v.sha}));return list.length?res(200,list):res(404,{message:'Not Found'});}
    const f=files.get(p);if(!f)return res(404,{message:'Not Found'});
    return opt.headers.Accept.includes('raw')?res(200,null,f.text):res(200,{sha:f.sha,path:p});
  }
  return {fetch,files,calls};
}
function load(gh,storage=new Map()){
  const localStorage={getItem:k=>storage.has(k)?storage.get(k):null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  const win={};vm.runInNewContext(source,{window:win,localStorage,fetch:gh.fetch,TextEncoder,btoa:s=>Buffer.from(s,'binary').toString('base64'),console,URL});
  return {store:win.TEAMJ_STORE,storage};
}
const rec=(sid,pid,end=true)=>({sid,pid,created:'2026-12-08T01:00:00Z',step:end?1:0,steps:[{t:'welcome'},{t:'end'}],trials:[],surveys:[],interview:{memo:'한글 메모 ✓'}});

test('nothing is uploaded until the repository is confirmed private',async()=>{
  const gh=fakeGitHub({isPrivate:false});const {store}=load(gh);
  store.setConfig('team/data','good');assert.equal(store.configured(),false);
  await assert.rejects(store.check(),/공개/);assert.equal(store.configured(),false);
  assert.equal(await store.upload(rec('P01_a','P01')),false);assert.equal(gh.files.size,0);
});
test('upload stores UTF-8 JSON and re-upload overwrites the same file',async()=>{
  const gh=fakeGitHub();const {store}=load(gh);store.setConfig('https://github.com/team/data','good');await store.check();
  assert.equal(await store.upload(rec('P01_a','P01')),true);
  const f=gh.files.get('sessions/P01_a.json');assert.equal(JSON.parse(f.text).interview.memo,'한글 메모 ✓');
  assert.equal(await store.upload({...rec('P01_a','P01'),extra:1}),true);
  assert.equal(gh.files.size,1);assert.equal(JSON.parse(gh.files.get('sessions/P01_a.json').text).extra,1);
  assert.ok(store.uploadedAt('P01_a'));
});
test('another computer lists completed and stopped records and fetches one',async()=>{
  const gh=fakeGitHub();
  const a=load(gh);a.store.setConfig('team/data','good');await a.store.check();
  await a.store.upload(rec('P01_a','P01'));await a.store.upload(rec('P02_b','P02',false));
  const b=load(gh);b.store.setConfig('team/data','good');await b.store.check();await b.store.refresh();
  const list=b.store.state.list;assert.deepEqual(JSON.parse(JSON.stringify(list.map(x=>[x.pid,x.done]).sort())),[['P01',true],['P02',false]]);
  const full=await b.store.fetchRecord(list.find(x=>x.pid==='P01').path);assert.equal(full.sid,'P01_a');
});
test('wrong token reports a readable error and nothing is written',async()=>{
  const gh=fakeGitHub();const {store}=load(gh);store.setConfig('team/data','bad');
  await assert.rejects(store.check(),/토큰/);assert.equal(gh.files.size,0);
});
test('upload made while another is in flight is sent afterwards, newest content wins',async()=>{
  const gh=fakeGitHub();const {store}=load(gh);store.setConfig('team/data','good');await store.check();
  const p1=store.upload({...rec('P03_c','P03'),v:1});const p2=store.upload({...rec('P03_c','P03'),v:2});
  await p1;await p2;await tick();
  assert.equal(JSON.parse(gh.files.get('sessions/P03_c.json').text).v,2);
});
