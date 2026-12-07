/* 팀 기록 자동 보관: 연구자 화면이 참가자 기록(JSON, 인터뷰 메모 포함)을 팀 Firebase의 records/ 에 자동 저장한다.
 * - 설정·토큰 없음. 이미 쓰는 Firebase 익명 로그인으로 저장한다.
 * - records/<sid>     : 기록 전체. 팀 공개키(teamkey.js)로 잠가서 저장하므로 비밀번호 없이는 아무도 내용을 읽을 수 없다.
 *                       저장할 때는 비밀번호가 필요 없다(자동 보관 그대로). 열 때만 비밀번호.
 * - recordIndex/<sid> : 참가자 번호·시작 시각·완료 여부만. 다른 컴퓨터의 연구자 화면이 '팀 기록' 목록과 번호 중복 확인에 쓴다.
 * - 비밀번호를 한 번 맞게 넣은 컴퓨터는 여는 열쇠를 이 브라우저에 기억한다('이 컴퓨터 잠그기'로 지움).
 * - 같은 기록은 저장한 그 브라우저만 다시 저장(인터뷰 메모 갱신)할 수 있다. 다른 컴퓨터에서 연 기록은 다시 올리지 않는다.
 */
(function () {
  'use strict';
  const PEND = 'teamj_records_pending_v1', DONE = 'teamj_records_saved_v1', UNLOCK = 'teamj_team_unlock_v1', FOREIGN = 'teamj_records_foreign_v1';
  const T = window.TJNET, KEY = window.TEAMJ_KEY || null;
  const C = window.crypto && window.crypto.subtle;
  const listeners = [];
  const state = { busy: {}, error: {}, list: null, listError: null, loading: true };
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 저장 공간 부족 */ } };
  const emit = () => listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } });
  const key = (sid) => String(sid).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 100);
  const isEnd = (s) => !!(s && s.steps && s.steps[s.step] && s.steps[s.step].t === 'end');
  const configured = () => !!(T && T.configured && KEY && C);
  let bePromise = null;
  const backend = () => bePromise || (bePromise = T.connect());

  // ---------- 암호 (WebCrypto). 기록 = AES-GCM(무작위 키), 그 키 = RSA-OAEP(팀 공개키)
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  let pubKey = null, privKey = null;
  const getPub = async () => pubKey || (pubKey = await C.importKey('spki', unb64(KEY.pub), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']));
  const importPriv = (pkcs8) => C.importKey('pkcs8', pkcs8, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['decrypt']);
  async function seal(text) {
    const aes = await C.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await C.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(text)));
    const wrapped = new Uint8Array(await C.encrypt({ name: 'RSA-OAEP' }, await getPub(), new Uint8Array(await C.exportKey('raw', aes))));
    return 'E1.' + b64(wrapped) + '.' + b64(iv) + '.' + b64(ct);
  }
  async function open(sealed) {
    const [tag, w, iv, ct] = String(sealed).split('.');
    if (tag !== 'E1') return String(sealed); // (암호화 이전 형식)
    const raw = await C.decrypt({ name: 'RSA-OAEP' }, privKey, unb64(w));
    const aes = await C.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    return new TextDecoder().decode(await C.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, aes, unb64(ct)));
  }
  const unlocked = () => !!privKey;
  async function restore() { // 이 컴퓨터가 기억한 열쇠
    const saved = read(UNLOCK, null);
    if (saved && saved.pub === KEY.pub) { try { privKey = await importPriv(unb64(saved.k)); } catch (_) { localStorage.removeItem(UNLOCK); } }
    else if (saved) localStorage.removeItem(UNLOCK); // 키가 바뀜
  }
  async function unlock(pw) {
    const p = KEY.priv;
    const base = await C.importKey('raw', new TextEncoder().encode(String(pw)), 'PBKDF2', false, ['deriveKey']);
    const k = await C.deriveKey({ name: 'PBKDF2', salt: unb64(p.salt), iterations: p.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let pkcs8;
    try { pkcs8 = new Uint8Array(await C.decrypt({ name: 'AES-GCM', iv: unb64(p.iv) }, k, unb64(p.ct))); } catch (_) { return false; }
    privKey = await importPriv(pkcs8);
    write(UNLOCK, { pub: KEY.pub, k: b64(pkcs8), at: Date.now() });
    emit(); return true;
  }
  function lock() { privKey = null; localStorage.removeItem(UNLOCK); emit(); }
  async function fetchRecord(k) { // 다른 컴퓨터가 보관한 기록도 열 수 있다(비밀번호를 넣은 컴퓨터에서만)
    if (!privKey) throw new Error('잠겨 있습니다');
    const be = await backend();
    const rec = await be.get('records/' + key(k));
    if (!rec || !rec.payload) throw new Error('기록을 찾지 못했습니다');
    const data = JSON.parse(await open(rec.payload));
    if (rec.by !== be.uid) { const f = read(FOREIGN, {}); f[data.sid] = rec.by; write(FOREIGN, f); }
    return data;
  }

  async function save(data) {
    const be = await backend(), now = Date.now(), k = key(data.sid);
    const full = { ...data, saved_at: new Date(now).toISOString() };
    await be.update('', {
      ['records/' + k]: { by: be.uid, payload: await seal(JSON.stringify(full)), saved_at: now },
      ['recordIndex/' + k]: { by: be.uid, pid: String(data.pid || '').slice(0, 40), created: String(data.created || '').slice(0, 40), done: isEnd(data), saved_at: now },
    });
    const done = read(DONE, {}); done[data.sid] = full.saved_at; write(DONE, done);
    const pend = read(PEND, {}); delete pend[data.sid]; write(PEND, pend);
  }
  function upload(payload) {
    if (!configured() || !payload || !payload.sid) return Promise.resolve(false);
    if (read(FOREIGN, {})[payload.sid]) return Promise.resolve(false); // 다른 컴퓨터가 보관한 기록: 원본은 그 컴퓨터 것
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
  const ready = configured() ? restore().then(emit) : Promise.resolve();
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
    state, configured, upload, ready, unlocked, unlock, lock, fetchRecord,
    isForeign: (sid) => !!read(FOREIGN, {})[sid],
    uploadedAt: (sid) => read(DONE, {})[sid] || null,
    pendingSids: () => Object.keys(read(PEND, {})),
    onChange(f) { listeners.push(f); },
  };
})();
