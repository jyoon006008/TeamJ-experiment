/* 팀 기록 자동 보관: 연구자 화면이 참가자 기록(JSON, 인터뷰 메모 포함)을 팀 Firebase의 records/ 에 자동 저장한다.
 * - 설정·토큰 없음. 이미 쓰는 Firebase 익명 로그인으로 저장한다.
 * - records/<sid>     : 기록 전체. 사이트에서는 아무도 읽을 수 없다(쓰기만). 내용은 Firebase 콘솔에서 보거나 내보낸다.
 * - recordIndex/<sid> : 참가자 번호·시작 시각·완료 여부만. 다른 컴퓨터의 연구자 화면이 '팀 기록' 목록과 번호 중복 확인에 쓴다.
 * - 같은 기록은 저장한 그 브라우저만 다시 저장(인터뷰 메모 갱신)할 수 있다.
 */
(function () {
  'use strict';
  const PEND = 'teamj_records_pending_v1', DONE = 'teamj_records_saved_v1';
  const T = window.TJNET;
  const listeners = [];
  const state = { busy: {}, error: {}, list: null, listError: null, loading: true };
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 저장 공간 부족 */ } };
  const emit = () => listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } });
  const key = (sid) => String(sid).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100);
  const isEnd = (s) => !!(s && s.steps && s.steps[s.step] && s.steps[s.step].t === 'end');
  const configured = () => !!(T && T.configured);
  let bePromise = null;
  const backend = () => bePromise || (bePromise = T.connect());

  async function save(data) {
    const be = await backend(), now = Date.now(), k = key(data.sid);
    const full = { ...data, saved_at: new Date(now).toISOString() };
    await be.update('', {
      ['records/' + k]: { by: be.uid, payload: JSON.stringify(full), saved_at: now },
      ['recordIndex/' + k]: { by: be.uid, pid: String(data.pid || '').slice(0, 40), created: String(data.created || '').slice(0, 40), done: isEnd(data), saved_at: now },
    });
    const done = read(DONE, {}); done[data.sid] = full.saved_at; write(DONE, done);
    const pend = read(PEND, {}); delete pend[data.sid]; write(PEND, pend);
  }
  function upload(payload) {
    if (!configured() || !payload || !payload.sid) return Promise.resolve(false);
    const sid = payload.sid;
    const pend = read(PEND, {}); pend[sid] = Date.now(); write(PEND, pend); // 새로고침돼도 다시 보낼 수 있게 표시
    if (state.busy[sid]) { state.busy[sid].again = payload; return state.busy[sid].p; }
    const job = { again: null };
    job.p = (async () => {
      state.busy[sid] = job; delete state.error[sid]; emit();
      try { let d = payload; do { job.again = null; await save(d); d = job.again; } while (d); return true; }
      catch (e) { state.error[sid] = e.message || String(e); return false; }
      finally { delete state.busy[sid]; emit(); }
    })();
    return job.p;
  }
  if (configured()) {
    backend().then((be) => {
      be.on('recordIndex', (v) => {
        state.list = Object.entries(v || {}).map(([k, m]) => ({ ...m, key: k, mine: m.by === be.uid }))
          .sort((a, b) => ((a.created || '') < (b.created || '') ? 1 : -1));
        state.loading = false; state.listError = null; emit();
      }, (e) => { state.listError = e.message || String(e); state.loading = false; emit(); });
    }).catch((e) => { state.listError = e.message || String(e); state.loading = false; emit(); });
  } else state.loading = false;
  window.TEAMJ_STORE = {
    state, configured, upload,
    uploadedAt: (sid) => read(DONE, {})[sid] || null,
    pendingSids: () => Object.keys(read(PEND, {})),
    onChange(f) { listeners.push(f); },
  };
})();
