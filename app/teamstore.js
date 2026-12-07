/* 팀 기록: 연구자 화면이 참가자 기록(JSON, 인터뷰 메모 포함)을 팀의 '비공개' GitHub 저장소에 올리고,
 * 다른 컴퓨터의 연구자 화면에서 그 목록을 본다.
 * - 저장소 이름과 토큰은 각 연구자가 자기 브라우저에 직접 넣는다(localStorage). 사이트 코드에는 없다.
 * - 토큰은 그 저장소 하나에 Contents 읽기/쓰기만 허용한 fine-grained 토큰을 쓴다.
 * - 파일 위치: sessions/<sid>.json (같은 참가자를 다시 올리면 덮어씀)
 */
(function () {
  'use strict';
  const CFG = 'teamj_team_store_v1', DONE = 'teamj_team_uploaded_v1', META = 'teamj_team_meta_v1';
  const API = 'https://api.github.com';
  const listeners = [];
  const state = { busy: {}, error: {}, list: null, listError: null, loading: false };
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* 저장 공간 부족: 표시만 못 함 */ } };
  const emit = () => listeners.forEach((f) => { try { f(state); } catch (e) { console.error(e); } });
  const cfg = () => read(CFG, null);
  const repoOk = (r) => /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r || '');
  const safe = (sid) => String(sid).replace(/[^A-Za-z0-9_.-]/g, '_');
  function b64(text) {
    const bytes = new TextEncoder().encode(text); let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function why(status, body) {
    if (status === 401) return '토큰이 맞지 않거나 만료되었습니다. 설정에서 토큰을 다시 넣어 주세요.';
    if (status === 403) return '토큰에 이 저장소 쓰기 권한(Contents: Read and write)이 없습니다.' + (body && /rate limit/i.test(body) ? ' (요청 한도 초과: 잠시 뒤 다시)' : '');
    if (status === 404) return '저장소를 찾지 못했습니다. 저장소 이름(owner/name)과 토큰의 저장소 선택을 확인해 주세요.';
    return 'GitHub 응답 ' + status;
  }
  async function gh(path, opt = {}) {
    const c = cfg(); if (!c || !c.token || !repoOk(c.repo)) throw new Error('팀 기록 저장소가 설정되지 않았습니다.');
    const r = await fetch(API + '/repos/' + c.repo + path, {
      ...opt,
      headers: { Authorization: 'Bearer ' + c.token, Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    if (r.status === 404 && opt.allow404) return null;
    if (!r.ok) { const t = await r.text().catch(() => ''); const e = new Error(why(r.status, t)); e.status = r.status; throw e; }
    return opt.raw ? r.text() : r.json();
  }
  const metaOf = (s) => ({ sid: s.sid, pid: s.pid, created: s.created, done: !!(s.steps && s.steps[s.step] && s.steps[s.step].t === 'end'), at: s.uploaded_at || s.exported_at || null });

  async function upload(payload) {
    if (!configured() || !payload || !payload.sid) return false;
    const sid = payload.sid, path = '/contents/sessions/' + safe(sid) + '.json';
    if (state.busy[sid]) { state.busy[sid].again = payload; return state.busy[sid].p; }
    const run = async (data) => {
      const body = { ...data, uploaded_at: new Date().toISOString() };
      const text = JSON.stringify(body, null, 1);
      for (let attempt = 0; attempt < 2; attempt++) {
        const cur = await gh(path, { allow404: true });
        try {
          const res = await gh(path, { method: 'PUT', body: JSON.stringify({ message: 'record ' + data.pid + ' (' + sid + ')', content: b64(text), ...(cur && cur.sha ? { sha: cur.sha } : {}) }) });
          const done = read(DONE, {}); done[sid] = body.uploaded_at; write(DONE, done);
          const meta = read(META, {}); if (res && res.content) meta[res.content.sha] = metaOf(body); write(META, meta);
          return true;
        } catch (e) { if (attempt === 0 && (e.status === 409 || e.status === 422)) continue; throw e; } // 그 사이 다른 컴퓨터가 올림: 최신 sha로 다시
      }
    };
    const job = { again: null };
    job.p = (async () => {
      state.busy[sid] = job; delete state.error[sid]; emit();
      try {
        let data = payload;
        do { job.again = null; await run(data); data = job.again; } while (data);
        return true;
      } catch (e) { state.error[sid] = e.message; return false; }
      finally { delete state.busy[sid]; emit(); refresh(); }
    })();
    return job.p;
  }
  async function refresh() {
    if (!configured()) { state.list = null; emit(); return; }
    if (state.loading) return; state.loading = true; emit();
    try {
      const files = (await gh('/contents/sessions', { allow404: true })) || [];
      const meta = read(META, {}), out = [];
      for (const f of files.filter((x) => x.type === 'file' && /\.json$/.test(x.name))) {
        if (!meta[f.sha]) {
          try { meta[f.sha] = metaOf(JSON.parse(await gh('/contents/' + f.path, { raw: true }))); }
          catch (e) { meta[f.sha] = { sid: f.name.replace(/\.json$/, ''), pid: f.name, created: null, done: false, broken: true }; }
        }
        out.push({ ...meta[f.sha], path: f.path });
      }
      write(META, meta);
      state.list = out.sort((a, b) => ((a.created || '') < (b.created || '') ? 1 : -1)); state.listError = null;
    } catch (e) { state.listError = e.message; }
    finally { state.loading = false; emit(); }
  }
  async function fetchRecord(path) { return JSON.parse(await gh('/contents/' + path, { raw: true })); }
  function configured() { const c = cfg(); return !!(c && c.token && repoOk(c.repo) && c.verified); } // 비공개·쓰기 권한 확인을 통과해야 올림
  function setConfig(repo, token) {
    repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
    if (!repoOk(repo)) throw new Error('저장소는 owner/name 형식으로 넣어 주세요. 예: jyoon006008/TeamJ-data');
    if (!String(token || '').trim()) throw new Error('토큰을 넣어 주세요.');
    write(CFG, { repo, token: String(token).trim(), verified: false }); localStorage.removeItem(META); state.list = null;
  }
  async function check() { // 설정 직후: 저장소가 비공개이고 쓰기 권한이 있는지 확인
    const info = await gh('');
    if (!info.private) throw new Error('이 저장소는 공개(public)입니다. 참가자 기록은 비공개(private) 저장소에만 올려 주세요.');
    if (info.permissions && !info.permissions.push) throw new Error('이 토큰으로는 저장소에 쓸 수 없습니다.');
    write(CFG, { ...cfg(), verified: true }); emit();
    return info;
  }
  function clearConfig() { localStorage.removeItem(CFG); localStorage.removeItem(META); state.list = null; state.listError = null; emit(); }
  window.TEAMJ_STORE = {
    state, configured, setConfig, clearConfig, check, upload, refresh, fetchRecord,
    repo: () => (cfg() || {}).repo || null,
    uploadedAt: (sid) => read(DONE, {})[sid] || null,
    onChange(f) { listeners.push(f); },
  };
})();
