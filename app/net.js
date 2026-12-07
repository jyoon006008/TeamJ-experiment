/* Remote transport v2: anonymous identities, role permissions, durable outbox. */
(function () {
  'use strict';
  const ALPHA='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const norm=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const valid=s=>new RegExp('^['+ALPHA+']{20}$').test(s);
  const room=norm(new URLSearchParams(location.search).get('room'))||null;
  const role=document.body.dataset.role, cfg=window.TEAMJ_FIREBASE;
  const configured=!!(window.TEAMJ_NET_BACKEND||(cfg&&cfg.apiKey&&cfg.databaseURL));
  const SDK='https://www.gstatic.com/firebasejs/10.12.2/';
  const state={online:false,ever:false,ready:false,error:null,pending:false,savedAt:null,notOwner:false};
  const listeners=[];
  let be,ready,backendPromise,flight=false,approvedSid=null;
  const outboxKey='teamj_outbox_v2@'+room+'_'+role;
  const full=p=>'rooms/'+room+'/'+p;
  const enc=v=>v==null?null:{sid:v.sid||'',payload:JSON.stringify(v)};
  const dec=v=>{try{return v?JSON.parse(v.payload):null;}catch(_){return null;}};
  const emit=()=>listeners.forEach(f=>{try{f(state);}catch(e){console.error(e);}});
  const fail=e=>{state.error=e.message||String(e);emit();};
  const loadPending=()=>{try{return JSON.parse(localStorage.getItem(outboxKey)||'null');}catch(_){return null;}};
  const loadScript=src=>new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=src;s.onload=resolve;
    s.onerror=()=>reject(new Error('Firebase 연결 모듈을 불러오지 못했습니다.'));document.head.appendChild(s);
  });
  async function firebaseBackend(){
    await loadScript(SDK+'firebase-app-compat.js');
    await loadScript(SDK+'firebase-auth-compat.js');
    await loadScript(SDK+'firebase-database-compat.js');
    const app=firebase.initializeApp(cfg,'teamj-'+role),auth=app.auth();
    await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    await new Promise(resolve=>{const off=auth.onAuthStateChanged(()=>{off();resolve();});});
    if(!auth.currentUser)await auth.signInAnonymously();
    const db=app.database();
    return {
      uid:auth.currentUser.uid,set:(p,v)=>db.ref(p).set(v),update:(p,v)=>(p?db.ref(p):db.ref()).update(v),
      get:p=>db.ref(p).get().then(s=>s.val()),
      claim:(p,v)=>db.ref(p).transaction(old=>old||v).then(r=>r.snapshot.val()),
      on:(p,f,error)=>{const ref=db.ref(p),cb=s=>f(s.val());ref.on('value',cb,error);return()=>ref.off('value',cb);},
      connected:f=>db.ref('.info/connected').on('value',s=>f(!!s.val())),
      onDisconnectRemove:p=>db.ref(p).onDisconnect().remove()
    };
  }
  function connect(){
    if(!backendPromise)backendPromise=(window.TEAMJ_NET_BACKEND?window.TEAMJ_NET_BACKEND():firebaseBackend()).then(b=>(be=b));
    return backendPromise;
  }
  async function init(){
    if(!room)return false;if(ready)return ready;
    ready=(async()=>{
      if(!valid(room))throw new Error('새 버전의 방 링크로 접속해 주세요. 기존 6자리 방은 사용할 수 없습니다.');
      if(!configured)throw new Error('Firebase 프로젝트 설정이 필요합니다.');
      be=await connect();
      if(role==='researcher'){
        // 다른 브라우저가 만든 방(북마크·동기화된 ?room= 주소 등)이면 쓰기 전에 알아낸다. 쓰려고 하면 규칙이 permission_denied로 막음
        const current=await be.get(full('owner'));
        if(current&&current!==be.uid){state.notOwner=true;throw new Error('다른 연구자 브라우저가 만든 방입니다. 이 브라우저의 방으로 이동합니다.');}
        const owner=await be.claim(full('owner'),be.uid);
        if(owner!==be.uid){state.notOwner=true;throw new Error('이 방을 만든 연구자 브라우저에서 열어 주세요. 다른 연구자는 새 방을 만드세요.');}
      }else{
        if(!await be.get(full('owner')))throw new Error('방이 없습니다. 연구자가 방을 먼저 열어야 합니다.');
        const member=await be.claim(full('participant'),be.uid);
        if(member!==be.uid)throw new Error('이미 다른 참가자가 연결된 방입니다. 새 방 링크를 요청하세요.');
      }
      state.ready=true;
      be.connected(on=>{state.online=on;if(on)state.ever=true;emit();if(on&&role==='participant')flush();});
      emit();return true;
    })().catch(e=>{fail(e);return false;});
    return ready;
  }
  async function flush(){
    if(flight||!state.ready||!state.online||!approvedSid)return;
    const p=loadPending();if(!p||p.sid!==approvedSid)return;
    flight=true;
    try{
      await be.set(full('session'),enc(p.data));
      const latest=loadPending();
      if(latest&&latest.id===p.id)localStorage.removeItem(outboxKey);
      state.error=null;state.savedAt=new Date().toISOString();
    }catch(e){fail(e);}
    finally{flight=false;state.pending=!!loadPending();emit();}
    const next=loadPending();if(next&&next.id!==p.id)flush();
  }
  function queueSession(v){
    try{
      const data=JSON.parse(JSON.stringify(v));
      localStorage.setItem(outboxKey,JSON.stringify({id:crypto.randomUUID(),sid:v.sid,data}));
      state.pending=true;emit();init().then(ok=>{if(ok)flush();});return true;
    }catch(e){fail(new Error('이 기기에 기록을 저장하지 못했습니다. 연구자에게 알려 주세요. '+e.message));return false;}
  }
  async function command(values){
    if(!await init())throw new Error(state.error||'연결할 수 없습니다.');
    if(!state.online)throw new Error('인터넷 연결 후 다시 시도해 주세요.');
    try{await be.update(full(''),values);state.error=null;emit();}catch(e){fail(e);throw e;}
  }
  window.TJNET={
    room,role,configured,valid,norm,state,on:!!room,init,connect,
    deviceLabel(uid){return '화면 '+uid.slice(-6).toUpperCase();},
    async listDevices(f){if(await init())return be.on('waiting',v=>f(v||{}),fail);},
    async watchDevice(f){if(await init())return be.on(full('participant'),v=>f(v||null),fail);},
    async pair(uid){
      if(!await init()||!state.online)throw new Error('연결 상태를 확인해 주세요.');
      if(await be.get(full('start')))throw new Error('현재 참가자를 마친 뒤 컴퓨터를 변경하세요.');
      if(await be.get(full('participant')))throw new Error('기존 컴퓨터의 연결을 먼저 해제하세요.');
      const reserved=await be.claim(full('device'),uid);
      if(reserved!==uid)throw new Error('이미 다른 컴퓨터에 연결 중입니다.');
      try{
        const claimed=await be.claim('bindings/'+uid,{owner:be.uid,room});
        if(!claimed||claimed.owner!==be.uid||claimed.room!==room)throw new Error('다른 연구자가 먼저 연결한 컴퓨터입니다.');
      }catch(e){await be.set(full('device'),null);throw e;}
      return true;
    },
    async unpair(){
      if(!await init()||!state.online)throw new Error('연결 상태를 확인해 주세요.');
      if(await be.get(full('start')))throw new Error('먼저 다음 참가자를 눌러 현재 기록을 마쳐 주세요.');
      const uid=await be.get(full('participant'))||await be.get(full('device'));if(!uid)return;
      const binding=await be.get('bindings/'+uid);
      const patch={[full('participant')]:null,[full('ping')]:null,[full('device')]:null};
      if(binding&&binding.owner===be.uid&&binding.room===room)patch['bindings/'+uid]=null;
      await be.update('',patch);
    },
    async leave(){ // 참가자 컴퓨터가 스스로 연결을 푼다(연구자 브라우저가 바뀐 경우). 진행 중인 실험이 있으면 막는다
      if(!room||role!=='participant')return;
      be=await connect();
      if(await be.get(full('start')))throw new Error('진행 중인 실험이 있어 해제할 수 없습니다. 연구자 화면에서 다음 참가자를 먼저 눌러 주세요.');
      const [binding,member,device]=await Promise.all([be.get('bindings/'+be.uid),be.get(full('participant')),be.get(full('device'))]);
      const patch={};
      if(binding)patch['bindings/'+be.uid]=null;
      if(member===be.uid){patch[full('participant')]=null;patch[full('ping')]=null;}
      if(device===be.uid)patch[full('device')]=null;
      if(Object.keys(patch).length)await be.update('',patch);
    },
    newRoom(){const a=new Uint8Array(20);crypto.getRandomValues(a);return[...a].map(n=>ALPHA[n%ALPHA.length]).join('');},
    onState(f){listeners.push(f);f(state);},
    queueSession,
    pendingSession(sid){const p=loadPending();return p&&p.sid===sid?p.data:null;},
    acceptSession(sid){
      approvedSid=sid;const p=loadPending();
      if(p&&p.sid!==sid){
        localStorage.setItem(outboxKey+':recovered:'+p.sid,JSON.stringify(p.data));
        localStorage.removeItem(outboxKey);
      }
      state.pending=!!loadPending();emit();flush();
    },
    start:v=>command({start:enc(v),session:null,cmd:null}),
    reset:()=>command({start:null,session:null,cmd:null}),
    async set(p,v){
      if(p==='session')return queueSession(v);
      if(p==='cmd')return command({cmd:enc(v)});
      if(p==='ping'&&await init()&&state.online){try{await be.set(full(p),enc(v));}catch(e){fail(e);}}
    },
    async get(p){if(!await init())throw new Error(state.error);return dec(await be.get(full(p)));},
    async watch(p,f){if(await init())be.on(full(p),v=>{Promise.resolve().then(()=>f(dec(v))).catch(fail);},fail);},
    async dropOnDisconnect(p){if(await init()){try{await be.onDisconnectRemove(full(p));}catch(e){fail(e);}}},
    url(page,code){const u=new URL(page,location.href);u.search=code?'?room='+code:'';return u.href;}
  };
  if(room&&role==='participant'){
    const box=document.createElement('div');box.id='sync-status';box.setAttribute('role','status');document.body.appendChild(box);
    window.TJNET.onState(s=>{
      box.textContent=s.error?'저장/연결 확인 필요 — 연구자에게 알려 주세요':!s.ready?'실험 연결 중…':s.pending?'이 기기에 저장됨 · 서버 전송 대기':s.online?(s.savedAt?'서버 전송 완료':'실험 연결됨'):'인터넷 연결 끊김';
      box.className=s.error||s.pending||!s.online?'sync-warning':'sync-ok';
    });
    setInterval(flush,5000);
    window.addEventListener('beforeunload',e=>{if(state.pending){e.preventDefault();e.returnValue='';}});
  }
})();

