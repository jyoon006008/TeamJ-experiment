/* Fixed entry URLs. Participants never enter IDs, room codes, or invitation links. */
(async function(){
  'use strict';
  const T=window.TJNET,role=document.body.dataset.role;
  const local=new URLSearchParams(location.search).get('local')==='1'||!T.configured;
  const esc=window.TJ.esc;
  const show=(message,label='')=>{
    const target=document.getElementById('app')||document.getElementById('net');
    target.innerHTML=`<div class="page center"><h1>잠시 기다려 주세요</h1><p>${esc(message)}</p>${label?`<p class="muted small">${esc(label)} · 연구자가 연결할 화면을 확인하는 표시입니다.</p>`:''}</div>`;
  };
  const script=src=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>reject(Error('화면을 불러오지 못했습니다. 새로고침해 주세요.'));document.body.appendChild(s);});
  try{
    if(!local&&!T.room){
      if(role==='researcher'){
        const saved=localStorage.getItem('teamj_researcher_room_v3');
        location.replace(T.url('researcher.html',T.valid(saved)?saved:T.newRoom()));return;
      }
      show('연구자가 이 컴퓨터에 연결하면 자동으로 시작합니다.');
      const be=await T.connect(),label=T.deviceLabel(be.uid);
      let bound=false,timer=null;
      const announce=async()=>{if(!bound)try{await be.set('waiting/'+be.uid,{label,updated:Date.now()});}catch(e){show('대기 연결 실패: '+e.message,label);}};
      show('연구자가 이 컴퓨터에 연결하면 자동으로 시작합니다.',label);
      be.on('bindings/'+be.uid,async binding=>{
        if(binding&&T.valid(binding.room)){
          bound=true;clearInterval(timer);
          try{await be.set('waiting/'+be.uid,null);}catch(_){}
          location.replace(T.url('experiment.html',binding.room));
        }else if(!timer){await announce();timer=setInterval(announce,10000);}
      },e=>show('연결 확인 필요: '+e.message,label));
      be.connected(async online=>{
        if(online){try{show('연구자가 이 컴퓨터에 연결하면 자동으로 시작합니다.',label);await be.onDisconnectRemove('waiting/'+be.uid);await announce();}catch(e){show(e.message,label);}}
        else show('인터넷 연결을 확인하고 잠시 기다려 주세요.',label);
      });
      return;
    }
    if(!local&&role==='participant'){
      // 이 방에 연결된 컴퓨터일 때만 실험 화면을 연다. 연결이 없거나 다른 방이면(복원된 옛 탭 등) 고정 대기 화면으로 돌아간다
      show('실험 연결을 확인하고 있습니다…');
      const be=await T.connect();
      await new Promise(resolve=>{
        let checked=false;
        be.on('bindings/'+be.uid,binding=>{
          if(binding&&binding.room===T.room){if(!checked){checked=true;resolve();}}
          else location.replace(T.url('experiment.html',null));
        },e=>{console.error(e);if(!checked){checked=true;resolve();}});
      });
    }
    if(role==='researcher'){
      await script('app/researcher.js');await script('app/editor.js');
      if(!local){
        if(await T.init())localStorage.setItem('teamj_researcher_room_v3',T.room);
        else if(T.state.notOwner){ // 다른 브라우저의 방 주소로 들어옴 → 이 브라우저의 방(없으면 새 방)으로
          if(localStorage.getItem('teamj_researcher_room_v3')===T.room)localStorage.removeItem('teamj_researcher_room_v3');
          sessionStorage.setItem('teamj_room_moved',T.room);location.replace(T.url('researcher.html',null));return;
        }
        const moved=sessionStorage.getItem('teamj_room_moved');
        if(moved){sessionStorage.removeItem('teamj_room_moved');const n=document.createElement('div');n.className='card';n.style.cssText='margin:12px 24px;padding:12px 16px;border-left:4px solid #d97706';
          n.textContent='다른 브라우저에서 만든 방 주소('+moved.slice(0,6)+'…)로 열려서 이 브라우저의 방으로 옮겼습니다. 북마크는 ?room= 없는 고정 주소(researcher.html)로 저장하세요.';
          n.onclick=()=>n.remove();document.body.insertBefore(n,document.body.children[1]||null);}
      }
    }else await script('app/app.js');
  }catch(e){show('연결 확인 필요: '+e.message);}
})();
