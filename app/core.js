/* 팀 J 실험 시스템 공통 부분 (참가자 화면 experiment.html, 연구자 화면 researcher.html이 함께 씀)
 * 두 화면은 같은 브라우저의 localStorage로 실시간 연결된다(같은 PC, 같은 브라우저에서 창 두 개). 다른 컴퓨터끼리는 방 코드(app/net.js).
 *   teamj_session_v1  지금 참가자의 진행 기록. 연구자 화면이 만들고/지우고, 참가자 화면이 매 단계 저장
 *   teamj_archive_v1  지나간 참가자 기록(백업)
 *   teamj_exported_v1 세션별 JSON을 내려받은 시각
 *   teamj_ping_v1     참가자 화면이 살아 있다는 신호(2초마다)
 *   teamj_notes_v1    세션별 인터뷰 메모(연구자 화면). JSON을 내려받을 때 interview 항목으로 함께 저장
 *   teamj_config_v1   연구자 화면 '수정' 탭에서 저장한 논문·조건·AI 값·설문·인터뷰 수정본. 없으면 papers.js·survey.js 원본을 씀.
 *                     새 참가자를 시작할 때 적용되고, 그 참가자가 본 논문 정답·AI 값은 세션의 design에 함께 저장된다.
 * 주소에 ?room=코드 가 있으면 다른 컴퓨터끼리 연결한다(app/net.js). 이때 세션은 방·화면별 키(teamj_session_v1@코드_participant 등)에 따로 두어
 * 같은 브라우저에서 두 창을 열어 시험해도 섞이지 않는다.
 */
(function () {
  "use strict";
  const FIELDS = [
    ["title", "제목", "Title"],
    ["first_author", "제1저자", "First author"],
    ["corresponding_author", "교신저자", "Corresponding author"],
    ["journal", "저널명", "Journal"],
    ["year", "연도", "Year"],
    ["volume", "권", "Volume"],
    ["pages", "페이지 / 논문 번호", "Pages / No."],
    ["online_date", "온라인 게재일", "Available online"],
    ["doi", "DOI", "DOI"],
    ["issn", "ISSN", "ISSN"],
  ];
  const KEYS = { session: "teamj_session_v1", archive: "teamj_archive_v1", exported: "teamj_exported_v1", ping: "teamj_ping_v1", notes: "teamj_notes_v1", config: "teamj_config_v1" };
  const ROOM = window.TJNET && window.TJNET.room;
  if (ROOM) { KEYS.session += "@" + ROOM + "_" + (document.body.dataset.role || "page"); KEYS.ping += "@" + ROOM; }
  const SV = window.SURVEY;
  const byId = Object.fromEntries(window.PAPERS.map((p) => [p.id, p]));

  const iso = () => new Date().toISOString();
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { return function () { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function get(k, dflt = null) { try { return JSON.parse(localStorage.getItem(k) || "null") ?? dflt; } catch (e) { return dflt; } }
  function put(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { console.warn(e); alert("브라우저 저장 공간에 쓰지 못했습니다: " + e.message); } }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  // ---------- 수정본 적용 ('수정' 탭). 원본은 BASE에 그대로 두고, 수정본이 있으면 PAPERS·SURVEY 내용을 바꿔 끼운다(같은 객체를 유지)
  const BASE = { papers: clone(window.PAPERS), survey: clone(window.SURVEY) };
  // 원본 논문 세트의 지문. papers.js를 다시 만들면(조건 재배정 등) 예전에 저장한 논문 수정본은 쓰지 않는다
  const BASE_SIG = String(hash(JSON.stringify(BASE.papers.map((p) => [p.id, p.cond, p.key, p.prefill || null]))));
  const cfgPapersOk = (cfg) => !!(cfg && cfg.papers && cfg.base_sig === BASE_SIG);
  const isAIcond = (c) => ["A0", "A3", "A5", "practice_ai"].includes(c);
  const ERR_N = { A0: 0, A3: 3, A5: 5 };
  function errorsOf(p) { return isAIcond(p.cond) ? FIELDS.map(([f]) => f).filter((f) => (p.prefill || {})[f] !== p.key[f]) : []; }
  function applyConfig() {
    const cfg = get(KEYS.config);
    const papers = clone(cfgPapersOk(cfg) ? cfg.papers : BASE.papers);
    const survey = clone(cfg && cfg.survey ? cfg.survey : BASE.survey);
    papers.forEach((p) => { if (isAIcond(p.cond) && !p.prefill) p.prefill = clone(p.key); p.errors = errorsOf(p); });
    survey.sections.forEach((s) => (s.items = s.items.filter((it) => !it.hidden)));
    window.PAPERS.length = 0; papers.forEach((p) => window.PAPERS.push(p));
    Object.keys(byId).forEach((k) => delete byId[k]); papers.forEach((p) => (byId[p.id] = p));
    Object.keys(SV).forEach((k) => delete SV[k]); Object.assign(SV, survey);
    return cfg;
  }
  // 참가자 화면: 그 세션이 정한 논문·AI 값·설문을 그대로 쓴다(다른 컴퓨터에는 연구자의 수정본이 없으므로). design이 없으면 이 브라우저의 수정본
  function applyDesign(d) {
    if (!d || !Array.isArray(d.papers) || !d.papers.length) return applyConfig();
    const baseById = Object.fromEntries(BASE.papers.map((p) => [p.id, p]));
    const papers = d.papers.map((dp) => ({ ...clone(baseById[dp.id] || {}), ...clone(dp) }));
    const survey = clone(d.survey || BASE.survey);
    survey.sections.forEach((s) => (s.items = s.items.filter((it) => !it.hidden)));
    window.PAPERS.length = 0; papers.forEach((p) => window.PAPERS.push(p));
    Object.keys(byId).forEach((k) => delete byId[k]); papers.forEach((p) => (byId[p.id] = p));
    Object.keys(SV).forEach((k) => delete SV[k]); Object.assign(SV, survey);
    return d;
  }
  function aiMatch() { // AI 묶음 9편에서 AI가 처음 채운 칸 중 정답과 같은 칸 수
    const ps = window.PAPERS.filter((p) => ["A0", "A3", "A5"].includes(p.cond));
    const tot = ps.length * FIELDS.length, bad = ps.reduce((a, p) => a + p.errors.length, 0);
    return { ok: tot - bad, tot, pct: tot ? Math.round((100 * (tot - bad)) / tot) : 0 };
  }

  function blockName(b) { return b === "manual" ? "직접 입력" : "AI 자동 채우기"; }

  // ---------- 세션 만들기
  function finalPages(blocks) { // FINAL2(직접)·FINAL3(AI) 자기추정은 각각 단독 화면, 실제 블록 순서대로
    const ids = SV.sections.find((s) => s.id === "FINAL").items.map((it) => it.id);
    const est = { manual: "FINAL2", ai: "FINAL3" };
    if (!ids.includes(est.manual) || !ids.includes(est.ai)) return [ids];
    const i = Math.min(ids.indexOf(est.manual), ids.indexOf(est.ai));
    const rest = ids.filter((x) => x !== est.manual && x !== est.ai);
    return [rest.slice(0, i), [est[blocks[0]]], [est[blocks[1]]], rest.slice(i)].filter((p) => p.length);
  }
  function buildSteps(S) {
    const blocks = S.order === "MA" ? ["manual", "ai"] : ["ai", "manual"];
    const steps = [{ t: "welcome" }, { t: "survey", sec: "PRE" }, { t: "practice_intro" },
      { t: "trial", paper: "PR_M", block: "practice", mode: "manual", i: 1, n: 2 },
      { t: "trial", paper: "PR_A", block: "practice", mode: "ai", i: 2, n: 2 }];
    blocks.forEach((b, bi) => {
      steps.push({ t: "block_intro", block: b, bi: bi + 1 });
      S.orders[b].forEach((pid, k) => steps.push({ t: "trial", paper: pid, block: b, mode: b, i: k + 1, n: S.orders[b].length, bi: bi + 1 }));
      steps.push({ t: "survey", sec: "POST", block: b, bi: bi + 1 });
    });
    finalPages(blocks).forEach((ids, k, all) => steps.push({ t: "survey", sec: "FINAL", items: ids, part: k + 1, parts: all.length }));
    steps.push({ t: "end" });
    return steps;
  }
  function newSession(pid, order, note) {
    const r = rng(hash(pid + "|teamj"));
    const manual = window.PAPERS.filter((p) => p.cond === "manual").map((p) => p.id);
    const ai = window.PAPERS.filter((p) => ["A0", "A3", "A5"].includes(p.cond)).map((p) => p.id);
    const S = { version: 2, sid: pid + "_" + Date.now().toString(36), pid, order, note, created: iso(),
      orders: { manual: shuffle(manual, r), ai: shuffle(ai, r) }, step: 0, trials: [], surveys: [], events: [{ t: iso(), e: "created" }] };
    S.steps = buildSteps(S);
    const cfg = get(KEYS.config);
    S.design = { config_saved: cfg ? cfg.saved || null : null, survey_version: SV.version || null,
      papers: window.PAPERS.map(({ id, cond, key, prefill, errors }) => ({ id, cond, key, prefill: prefill || null, errors })),
      survey: cfg && cfg.survey ? clone(SV) : null }; // 설문을 고쳤을 때만 그 참가자가 본 설문 전체를 남김
    return S;
  }
  function stepLabel(S, st) {
    st = st || S.steps[S.step];
    if (!st) return "";
    if (st.t === "trial") return st.block === "practice" ? `연습 ${st.i}/2 (${blockName(st.mode)})` : `${st.bi}번째 묶음 · ${blockName(st.block)} ${st.i}/${st.n} · ${st.paper}`;
    if (st.t === "survey") return st.sec === "POST" ? `${st.bi}번째 묶음 설문 (NASA-TLX)` : st.sec === "PRE" ? "사전 설문" : `마지막 설문 ${st.part}/${st.parts}`;
    return { welcome: "환영 화면", practice_intro: "연습 안내", block_intro: `${st.bi}번째 묶음 안내 (${blockName(st.block)})`, end: "종료" }[st.t] || st.t;
  }
  function exportName(S) { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `teamj_${S.pid}_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`; }
  // 인터뷰 메모: 이 브라우저에 적은 메모와 기록에 든 메모 중 무엇을 쓸지.
  // 이 브라우저가 진행한 기록은 이 브라우저 메모가 원본. 다른 컴퓨터가 올린 기록(팀 기록에서 엶)은 팀 기록에 든 메모가 기준이고,
  // 이 브라우저 메모는 그 기록이 팀 기록에 올라간 뒤에 고친 경우에만 쓴다(예전에 비어 있던 사본에서 생긴 빈 메모가 가리지 않게).
  function notesOf(S) {
    const loc = get(KEYS.notes, {})[S.sid] || null, rec = S.interview || null;
    if (!loc || !rec) return loc || rec;
    const st = window.TEAMJ_STORE;
    if (!(st && st.isForeign && st.isForeign(S.sid))) return loc;
    return Date.parse(loc.updated || 0) > Date.parse(S.saved_at || 0) ? loc : rec;
  }
  function exportPayload(S) { const interview = notesOf(S) || null; return { ...S, interview, exported_at: iso(), survey_version: SV.version || null }; }
  function exportData(S) {
    const payload = exportPayload(S);
    download(exportName(S), JSON.stringify(payload, null, 1));
    if (window.TEAMJ_STORE && window.TEAMJ_STORE.configured()) window.TEAMJ_STORE.upload(payload); // 팀 기록(Firebase)에도 같은 내용을 보관
    const ex = get(KEYS.exported, {}); ex[S.sid] = iso(); put(KEYS.exported, ex);
  }

  // ---------- 현장 확인용 대략 채점 (최종 채점은 tools/score.py)
  function base(s) {
    return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/[‐‑‒–—―−]/g, "-").replace(/[‘’´`]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().replace(/\.$/, "").trim();
  }
  function canon(f, v) {
    let s = base(v);
    if (f === "first_author" || f === "corresponding_author") return s.replace(/[*⁎∗†✉]/g, "").split(/,|;|\band\b|&/).map((x) => x.trim()).filter(Boolean).sort().join("|");
    if (f === "online_date") { const d = Date.parse(s); return isNaN(d) ? s : new Date(d).toDateString(); }
    if (f === "doi") s = s.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//, "").replace(/^doi:?\s*/, "");
    if (f === "pages") s = s.replace(/^(pp?\.?|pages?|article( no\.?| number)?)\s*/, "").replace(/ /g, "");
    if (["year", "volume", "issn"].includes(f)) s = s.replace(/ /g, "");
    return s;
  }
  function quickScore(t) {
    const k = t.key || byId[t.paper_id].key, inj = new Set(t.injected_fields || []);
    const r = { wrong: [], fixed: 0, missed: 0, introduced: 0 };
    FIELDS.forEach(([f]) => {
      const ok = canon(f, t.values[f]) === canon(f, k[f]);
      if (!ok) r.wrong.push(f);
      if (t.mode === "ai") { if (inj.has(f)) ok ? r.fixed++ : r.missed++; else if (!ok) r.introduced++; }
    });
    return r;
  }

  applyConfig();
  window.TJ = { FIELDS, KEYS, SV, byId, iso, esc, clone, get, put, download, blockName, newSession, stepLabel, exportData, exportPayload, notesOf, exportName, quickScore,
    BASE, BASE_SIG, cfgPapersOk, ERR_N, isAIcond, errorsOf, applyConfig, applyDesign, aiMatch, ROOM };
})();
