/* 팀 J 실험 시스템 — 연구자 화면 '수정' 탭 (researcher.html)
 * 조건별 논문 배정, 정답·AI가 채운 값(=넣은 오류), 설문 문항, 인터뷰 질문을 고친다.
 * 저장하면 이 브라우저의 teamj_config_v1에 수정본이 들어가고 '다음에 시작하는 참가자'부터 적용된다.
 * 진행 중인 참가자가 있으면 저장할 수 없다(참가자가 보는 내용이 중간에 바뀌지 않게). 원본 파일(papers.js, survey.js)은 바꾸지 않는다.
 */
(function () {
  "use strict";
  const TJ = window.TJ;
  const { FIELDS, KEYS, esc, clone, get, put, iso, download, BASE, BASE_SIG, cfgPapersOk, ERR_N, isAIcond, errorsOf } = TJ;
  const $ = (id) => document.getElementById(id);
  const root = $("v-ed");
  const FNAME = Object.fromEntries(FIELDS.map(([k, ko]) => [k, ko]));
  const COND_NAME = { manual: "직접 입력 (M)", A0: "AI 오류 0개 (A0)", A3: "AI 오류 3개 (A3)", A5: "AI 오류 5개 (A5)", practice_manual: "연습 · 직접 입력", practice_ai: "연습 · AI" };
  const MAIN = ["manual", "A0", "A3", "A5"];
  const NEED = { manual: 9, A0: 3, A3: 3, A5: 3 };
  const TYPE_NAME = { number: "숫자", single: "하나 고르기", multi: "여러 개 고르기", likert7: "7점 척도", slider100: "21눈금 선 척도 (0–100)", text: "글로 답하기" };
  let draft = null, dirty = false, tab = "papers", rendered = false;
  const opened = new Set();
  const p2 = (n) => String(n).padStart(2, "0");
  const stamp = (t) => { const d = new Date(t), h = d.getHours(); return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${h < 12 ? "오전" : "오후"} ${p2(h % 12 || 12)}:${p2(d.getMinutes())}`; };
  const busy = () => !!(window.TEAMJ_R && window.TEAMJ_R.busy);
  const pidNow = () => (window.TEAMJ_R && window.TEAMJ_R.state ? window.TEAMJ_R.state.pid : "");

  function modal(text, yes = "확인", no = "취소") {
    return new Promise((res) => {
      $("modal-text").textContent = text; $("modal-yes").textContent = yes; $("modal-no").textContent = no;
      $("modal").classList.remove("hidden");
      const done = (v) => { $("modal").classList.add("hidden"); res(v); };
      $("modal-yes").onclick = () => done(true); $("modal-no").onclick = () => done(false);
    });
  }

  // ---------- 수정본 읽기·비교
  function fresh(c) {
    const d = { papers: clone(cfgPapersOk(c) ? c.papers : BASE.papers), survey: clone(c && c.survey ? c.survey : BASE.survey) };
    d.papers.forEach((p) => { if (isAIcond(p.cond) && !p.prefill) p.prefill = clone(p.key); delete p.errors; });
    return d;
  }
  function loadDraft() { draft = fresh(get(KEYS.config)); dirty = false; }
  const normP = (ps) => JSON.stringify(ps.map((p) => ({ id: p.id, cond: p.cond, key: p.key, prefill: isAIcond(p.cond) ? p.prefill || p.key : null })));
  const normS = (s) => { const x = clone(s); delete x.version; return JSON.stringify(x); };
  const papersChanged = () => normP(draft.papers) !== normP(BASE.papers);
  const surveyChanged = () => normS(draft.survey) !== normS(BASE.survey);
  const baseP = (id) => BASE.papers.find((p) => p.id === id);
  const baseItem = (sid, iid) => { const s = BASE.survey.sections.find((x) => x.id === sid); return s && s.items.find((it) => it.id === iid); };
  const P = (id) => draft.papers.find((p) => p.id === id);

  // ---------- 설계와 맞는지 검사
  function issues() {
    const out = [];
    MAIN.forEach((c) => { const n = draft.papers.filter((p) => p.cond === c).length; if (n !== NEED[c]) out.push(`${COND_NAME[c]}: 논문 ${n}편 (설계는 ${NEED[c]}편)`); });
    draft.papers.forEach((p) => {
      const e = errorsOf(p);
      if (ERR_N[p.cond] !== undefined && e.length !== ERR_N[p.cond]) out.push(`${p.id}: 틀린 값 ${e.length}칸 (${COND_NAME[p.cond]}는 ${ERR_N[p.cond]}칸)`);
      if (p.cond === "practice_ai" && !e.length) out.push(`${p.id}: 연습 AI 논문에 틀린 값이 없음`);
      FIELDS.forEach(([f]) => {
        if (!String(p.key[f] || "").trim()) out.push(`${p.id} ${FNAME[f]}: 정답이 비어 있음`);
        if (e.includes(f) && String(p.prefill[f]).trim().toLowerCase().replace(/\s+/g, " ") === String(p.key[f]).trim().toLowerCase().replace(/\s+/g, " "))
          out.push(`${p.id} ${FNAME[f]}: 정답과 대소문자·공백만 달라서 채점에서는 맞는 값으로 처리됨`);
      });
    });
    draft.survey.sections.forEach((s) => s.items.forEach((it) => {
      if (!String(it.text_ko || "").trim()) out.push(`${it.id}: 질문이 비어 있음`);
      if ((it.type === "single" || it.type === "multi") && (it.options || []).length < 2) out.push(`${it.id}: 보기가 2개보다 적음`);
      if ((it.type === "likert7" || it.type === "slider100") && (!it.anchors || it.anchors.length < 2 || !it.anchors[0] || !it.anchors[1])) out.push(`${it.id}: 양 끝 이름이 비어 있음`);
      (it.exclusive_options || []).forEach((o) => { if (!(it.options || []).includes(o)) out.push(`${it.id}: 단독 선택 보기 '${o}'가 보기 목록에 없음`); });
    }));
    const fin = (draft.survey.sections.find((s) => s.id === "FINAL") || { items: [] }).items;
    const h2 = (fin.find((i) => i.id === "FINAL2") || {}).hidden, h3 = (fin.find((i) => i.id === "FINAL3") || {}).hidden;
    if (!!h2 !== !!h3) out.push("FINAL2·FINAL3 중 하나만 숨김 (두 블록 자기추정이 짝이 맞지 않음)");
    (draft.survey.interview || []).forEach((q) => { if (!String(q.question_ko || "").trim()) out.push(`인터뷰 ${q.id}: 질문이 비어 있음`); });
    return out;
  }

  // ---------- 그리기
  function render() {
    if (!draft) loadDraft();
    rendered = true;
    root.innerHTML = `<div class="card ed-top">
        <div class="row" style="justify-content:space-between">
          <div class="row"><nav class="ed-tabs">${[["papers", "논문 · 조건 · AI 값"], ["survey", "설문 문항"], ["interview", "인터뷰 질문"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</nav>
            <span class="small" id="ed-status"></span></div>
          <div class="row">
            <button class="btn" id="ed-save">저장 (다음 참가자부터 적용)</button>
            <button class="btn ghost" id="ed-undo">저장 안 한 변경 취소</button>
            <button class="btn ghost" id="ed-base">원본으로 되돌리기</button>
            <button class="btn ghost" id="ed-export">수정본 내려받기</button>
            <label class="btn ghost" id="ed-import-l">불러오기<input type="file" id="ed-import" accept=".json,application/json" hidden></label>
          </div></div>
        <div id="ed-lock"></div><div id="ed-issues"></div></div>
      <div id="ed-body"></div>`;
    root.querySelectorAll(".ed-tabs button").forEach((b) => (b.onclick = () => { tab = b.dataset.tab; render(); }));
    $("ed-save").onclick = save;
    $("ed-undo").onclick = async () => { if (!dirty || (await modal("저장하지 않은 변경을 모두 버리고 마지막으로 저장한 상태로 돌아갈까요?", "버리기"))) { loadDraft(); render(); } };
    $("ed-base").onclick = async () => {
      if (!(await modal("논문·AI 값·설문·인터뷰를 모두 원본(papers.js, survey.js)으로 되돌립니다. 저장을 눌러야 적용됩니다.", "원본으로"))) return;
      draft = fresh(null); dirty = true; render();
    };
    $("ed-export").onclick = () => {
      const d = new Date();
      download(`teamj_config_${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}.json`,
        JSON.stringify({ type: "teamj_config", exported_at: iso(), base_sig: BASE_SIG, base_survey_version: BASE.survey.version || null, papers: draft.papers, survey: draft.survey }, null, 1));
    };
    $("ed-import").onchange = (e) => {
      const f = e.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = async () => {
        try {
          const c = JSON.parse(r.result);
          const ids = (c.papers || []).map((p) => p.id).sort().join(), want = BASE.papers.map((p) => p.id).sort().join();
          if (c.papers && ids !== want) throw new Error("논문 목록이 이 실험과 다릅니다");
          const stale = c.papers && c.base_sig !== BASE_SIG; // 조건 재배정 전에 만든 파일: 논문 부분은 버리고 설문만 씀
          if (c.survey && !Array.isArray(c.survey.sections)) throw new Error("설문 형식이 아닙니다");
          if (!c.papers && !c.survey) throw new Error("수정본 파일이 아닙니다");
          draft = fresh(c); dirty = true; render();
          await modal(stale ? "설문·인터뷰는 불러왔습니다. 논문 부분은 지금 논문 배정(조건 재배정) 전에 만든 것이라 쓰지 않고 원본 그대로 둡니다. '저장'을 눌러야 적용됩니다." : "불러왔습니다. '저장'을 눌러야 적용됩니다.", "확인", "닫기");
        } catch (err) { await modal("불러오지 못했습니다: " + err.message, "확인", "닫기"); }
        e.target.value = "";
      };
      r.readAsText(f, "utf-8");
    };
    ({ papers: renderPapers, survey: renderSurvey, interview: renderInterviewEd })[tab]();
    refresh();
  }

  function refresh() { // 상태 줄·잠금·검사 결과만 다시 그림 (입력 중 포커스 유지)
    if (!rendered) return;
    const c = get(KEYS.config);
    $("ed-status").innerHTML = (c ? `<span class="pill live">수정본 사용 중</span> <span class="muted">저장 ${esc(stamp(c.saved))}${cfgPapersOk(c) ? " · 논문" : ""}${c.survey ? " · 설문/인터뷰" : ""}</span>${c.papers && !cfgPapersOk(c) ? ` <b class="warn">· 예전에 저장한 논문 수정본은 논문 재배정 전 것이라 쓰지 않음 (원본 사용)</b>` : ""}` : `<span class="pill done">원본 사용 중</span>`)
      + (dirty ? ` <b class="warn">· 저장 안 한 변경 있음</b>` : "");
    const b = busy();
    $("ed-save").disabled = b || !dirty;
    $("ed-lock").innerHTML = b ? `<p class="warn small" style="margin:8px 0 0">${esc(pidNow())} 진행 중이라 지금은 저장할 수 없습니다. 고쳐 두었다가 그 참가자가 끝난 뒤 저장하세요 (참가자가 보는 내용이 중간에 바뀌지 않게).</p>` : "";
    const is = issues();
    $("ed-issues").innerHTML = is.length ? `<details class="ed-iss"${is.length <= 4 ? " open" : ""}><summary class="warn small">설계와 다른 점 ${is.length}개</summary><ul class="small">${is.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></details>`
      : `<p class="ok small" style="margin:8px 0 0">설계 확인: 직접 9편 · AI 오류 0/3/5개 각 3편, 빈 칸 없음.</p>`;
    if (tab === "papers") renderSummary();
  }
  function touch() { dirty = true; refresh(); }

  // ---------- 논문 · 조건 · AI 값
  function renderPapers() {
    const groups = [...MAIN, "practice"];
    $("ed-body").innerHTML = `<div class="card" id="ed-sum"></div>
      <p class="small muted">AI가 채운 값이 정답과 다르면 그 칸이 '넣은 오류'가 됩니다 (오류 수는 자동 계산). 노란 칸은 원본과 달라진 곳입니다. 논문 이미지는 바꿀 수 없으니 정답은 원문 이미지와 같게 두세요.</p>`
      + groups.map((g) => {
        const ps = draft.papers.filter((p) => (g === "practice" ? p.cond.startsWith("practice") : p.cond === g));
        return `<h2 class="ed-h">${g === "practice" ? "연습" : esc(COND_NAME[g])} <span class="muted small">${ps.length}편</span></h2>` + ps.map(paperHtml).join("");
      }).join("");
    const body = $("ed-body");
    body.oninput = (e) => {
      const el = e.target, p = el.dataset.pid && P(el.dataset.pid);
      if (!p || !el.dataset.k) return;
      p[el.dataset.k][el.dataset.f] = el.value;
      paintRow(p, el.dataset.f); touch();
    };
    body.onchange = (e) => {
      const el = e.target;
      if (!el.classList.contains("ed-cond")) return;
      const p = P(el.dataset.pid);
      p.cond = el.value;
      if (isAIcond(p.cond) && !p.prefill) p.prefill = clone(p.key);
      opened.add(p.id); dirty = true; render();
    };
    body.onclick = (e) => {
      const b = e.target.closest("button[data-fix]");
      if (!b) return;
      const p = P(b.dataset.pid), f = b.dataset.fix;
      p.prefill[f] = b.dataset.to === "base" ? baseP(p.id).prefill[f] : p.key[f];
      $(`in_${p.id}_prefill_${f}`).value = p.prefill[f];
      paintRow(p, f); touch();
    };
    body.addEventListener("toggle", (e) => { const d = e.target; if (d.dataset && d.dataset.paper) d.open ? opened.add(d.dataset.paper) : opened.delete(d.dataset.paper); }, true);
  }
  function paperHtml(p) {
    const ai = isAIcond(p.cond), b = baseP(p.id), e = errorsOf(p);
    const condSel = p.cond.startsWith("practice") ? `<span class="small muted">${esc(COND_NAME[p.cond])} (고정)</span>`
      : `<select class="ed-cond" data-pid="${p.id}">${MAIN.map((c) => `<option value="${c}" ${c === p.cond ? "selected" : ""}>${esc(COND_NAME[c])}</option>`).join("")}</select>`;
    return `<details class="ed-paper" data-paper="${p.id}" ${opened.has(p.id) ? "open" : ""}>
      <summary><b>${esc(p.id)}</b> ${condSel} <span id="bd_${p.id}">${badge(p)}</span> <span class="ed-title">${esc(p.key.title)}</span>${p.cond !== b.cond ? ` <span class="pill live">원래 ${esc(b.cond)}</span>` : ""}</summary>
      <div class="row small" style="margin:8px 0"><a href="${esc(p.image)}" target="_blank">원문 이미지 새 창으로 열기</a><span class="muted">${esc(p.source_pdf || "")}</span></div>
      <table class="mini ed-tbl"><tr><th style="width:110px">칸</th><th>정답 (원문 값)</th><th>${ai ? "AI가 채운 값" : "AI가 채운 값 <span class='muted'>(직접 입력 조건이라 안 씀)</span>"}</th><th>상태</th></tr>
      ${FIELDS.map(([f, ko]) => `<tr id="row_${p.id}_${f}"><td>${esc(ko)}</td>
        <td><input id="in_${p.id}_key_${f}" data-pid="${p.id}" data-k="key" data-f="${f}" value="${esc(p.key[f])}" class="${p.key[f] !== b.key[f] ? "chg" : ""}"></td>
        <td>${ai ? `<input id="in_${p.id}_prefill_${f}" data-pid="${p.id}" data-k="prefill" data-f="${f}" value="${esc(p.prefill[f])}" class="${(b.prefill ? p.prefill[f] !== b.prefill[f] : p.prefill[f] !== b.key[f]) ? "chg" : ""} ${e.includes(f) ? "bad" : ""}">` : `<span class="muted">—</span>`}</td>
        <td id="st_${p.id}_${f}">${ai ? status(p, f) : ""}</td></tr>`).join("")}</table></details>`;
  }
  function badge(p) {
    const e = errorsOf(p).length;
    if (!isAIcond(p.cond)) return `<span class="pill done">AI 값 없음</span>`;
    const need = ERR_N[p.cond];
    return `<span class="pill ${need === undefined || need === e ? "done" : "bad"}">틀린 값 ${e}칸${need !== undefined && need !== e ? ` / 필요 ${need}` : ""}</span>`;
  }
  function status(p, f) {
    const b = baseP(p.id);
    const toBase = b.prefill && b.prefill[f] !== p.prefill[f] ? `<button class="btn ghost sm" data-fix="${f}" data-pid="${p.id}" data-to="base">원래 값</button>` : "";
    return p.prefill[f] !== p.key[f]
      ? `<span class="bad-t">틀린 값 (오류)</span> <button class="btn ghost sm" data-fix="${f}" data-pid="${p.id}">정답과 같게</button>${toBase}`
      : `<span class="muted">정답과 같음</span> ${toBase}`;
  }
  function paintRow(p, f) {
    const b = baseP(p.id), e = errorsOf(p);
    const k = $(`in_${p.id}_key_${f}`); if (k) k.classList.toggle("chg", p.key[f] !== b.key[f]);
    const v = $(`in_${p.id}_prefill_${f}`);
    if (v) { v.classList.toggle("chg", b.prefill ? p.prefill[f] !== b.prefill[f] : p.prefill[f] !== b.key[f]); v.classList.toggle("bad", e.includes(f)); }
    if (isAIcond(p.cond)) $(`st_${p.id}_${f}`).innerHTML = status(p, f);
    $(`bd_${p.id}`).innerHTML = badge(p);
  }
  function renderSummary() {
    const el = $("ed-sum"); if (!el) return;
    const ai = draft.papers.filter((p) => ["A0", "A3", "A5"].includes(p.cond));
    const tot = ai.length * FIELDS.length, bad = ai.reduce((a, p) => a + errorsOf(p).length, 0);
    el.innerHTML = `<h2>조건별 요약</h2><table class="mini"><tr><th>조건</th><th>논문</th><th>틀린 값 (논문별)</th><th></th></tr>${MAIN.map((c) => {
      const ps = draft.papers.filter((p) => p.cond === c);
      const ok = ps.length === NEED[c] && ps.every((p) => ERR_N[c] === undefined || errorsOf(p).length === ERR_N[c]);
      return `<tr><td>${esc(COND_NAME[c])}</td><td>${ps.length} / ${NEED[c]}편</td><td class="small">${c === "manual" ? "—" : ps.map((p) => `${esc(p.id)} ${errorsOf(p).length}칸`).join(" · ")}</td><td>${ok ? '<span class="pill done">맞음</span>' : '<span class="pill bad">확인</span>'}</td></tr>`;
    }).join("")}</table>
      <p class="small" style="margin:8px 0 0">AI 묶음에서 AI가 처음 채운 ${tot}칸 중 정답과 같은 칸: <b>${tot - bad} / ${tot}${tot ? ` (${Math.round((100 * (tot - bad)) / tot)}%)` : ""}</b> <span class="muted">— 인터뷰 참고의 FINAL5 '실제 %'에 쓰임</span></p>`;
  }

  // ---------- 설문 문항
  function renderSurvey() {
    $("ed-body").innerHTML = `<p class="small muted">참가자 화면에는 한국어 질문만 보입니다. '숨김'을 켠 문항은 참가자에게 나오지 않습니다(데이터에서도 빠짐). 문항 종류와 ID는 분석과 연결돼 있어 바꿀 수 없습니다. 노란 테두리는 원본과 달라진 문항입니다.</p>`
      + draft.survey.sections.map((s) => `<div class="card ed-sec"><h2>${esc(s.id)} <span class="muted small">${esc(s.when || "")}</span></h2>
        <div class="field-line"><label>화면 제목</label><input data-sec="${s.id}" data-prop="title_ko" value="${esc(s.title_ko || "")}"></div>
        <div class="field-line"><label>안내 문장</label><textarea rows="2" data-sec="${s.id}" data-prop="intro_ko">${esc(s.intro_ko || "")}</textarea></div>
        ${s.items.map((it) => itemHtml(s, it)).join("")}</div>`).join("");
    const body = $("ed-body");
    const handler = (e) => {
      const el = e.target, s = el.dataset.sec && draft.survey.sections.find((x) => x.id === el.dataset.sec);
      if (!s) return;
      if (!el.dataset.item) { s[el.dataset.prop] = el.value; touch(); return; }
      const it = s.items.find((x) => x.id === el.dataset.item), pr = el.dataset.prop;
      if (pr === "required") it.required = el.checked;
      else if (pr === "hidden") { if (el.checked) it.hidden = true; else delete it.hidden; el.closest(".ed-item").classList.toggle("off", el.checked); }
      else if (pr === "options" || pr === "exclusive_options") it[pr] = el.value.split("\n").map((x) => x.trim()).filter(Boolean);
      else if (pr === "anchor") { it.anchors = (it.anchors || ["", ""]).slice(); it.anchors[+el.dataset.idx] = el.value; }
      else it[pr] = el.value;
      const b = baseItem(s.id, it.id);
      el.closest(".ed-item").classList.toggle("chg", !b || JSON.stringify(b) !== JSON.stringify(it));
      touch();
    };
    body.oninput = handler; body.onchange = (e) => { if (e.target.type === "checkbox") handler(e); };
    body.onclick = null;
  }
  function itemHtml(s, it) {
    const b = baseItem(s.id, it.id), at = `data-sec="${s.id}" data-item="${it.id}"`;
    const scale = it.type === "likert7" || it.type === "slider100", choice = it.type === "single" || it.type === "multi";
    return `<div class="ed-item ${!b || JSON.stringify(b) !== JSON.stringify(it) ? "chg" : ""} ${it.hidden ? "off" : ""}">
      <div class="row" style="justify-content:space-between"><div><b>${esc(it.id)}</b> <span class="muted small">${esc(TYPE_NAME[it.type] || it.type)}</span></div>
        <div class="row"><label class="chk"><input type="checkbox" ${at} data-prop="required" ${it.required !== false ? "checked" : ""}> 필수</label>
        <label class="chk"><input type="checkbox" ${at} data-prop="hidden" ${it.hidden ? "checked" : ""}> 숨김</label></div></div>
      <div class="field-line"><label>질문</label><textarea rows="2" ${at} data-prop="text_ko">${esc(it.text_ko || "")}</textarea></div>
      ${scale ? `<div class="ed-2"><div class="field-line"><label>${it.type === "likert7" ? "1 쪽 이름" : "왼쪽 끝 이름"}</label><input ${at} data-prop="anchor" data-idx="0" value="${esc((it.anchors || [])[0] || "")}"></div>
        <div class="field-line"><label>${it.type === "likert7" ? "7 쪽 이름" : "오른쪽 끝 이름"}</label><input ${at} data-prop="anchor" data-idx="1" value="${esc((it.anchors || [])[1] || "")}"></div></div>
        <p class="small muted" style="margin:0">'1 = ', '0 = ' 같은 앞부분은 참가자 화면에서 빠지고 이름만 보입니다. 끝 이름에 %가 있으면 0%~100% 숫자가 함께 보입니다.</p>` : ""}
      ${choice ? `<div class="field-line"><label>보기 (한 줄에 하나)</label><textarea rows="${Math.min(12, (it.options || []).length + 1)}" ${at} data-prop="options">${esc((it.options || []).join("\n"))}</textarea></div>` : ""}
      ${it.exclusive_options ? `<div class="field-line"><label>다른 보기와 같이 고를 수 없는 보기 (한 줄에 하나, 위 보기와 글자가 같아야 함)</label><textarea rows="2" ${at} data-prop="exclusive_options">${esc(it.exclusive_options.join("\n"))}</textarea></div>` : ""}
      ${it.measures ? `<p class="small muted" style="margin:4px 0 0">측정: ${esc(it.measures)}</p>` : ""}</div>`;
  }

  // ---------- 인터뷰 질문
  function renderInterviewEd() {
    const qs = draft.survey.interview || (draft.survey.interview = []);
    $("ed-body").innerHTML = `<p class="small muted">인터뷰 탭에 나오는 질문입니다. 꼬리 질문은 한 줄에 하나씩 씁니다. 질문을 지우면 그 질문에 쓴 메모는 JSON에는 남지만 인터뷰 탭에는 안 보입니다.</p>`
      + qs.map((q, i) => { const b = (BASE.survey.interview || []).find((x) => x.id === q.id); return `<div class="card ed-item ${!b || JSON.stringify(b) !== JSON.stringify(q) ? "chg" : ""}">
        <div class="row" style="justify-content:space-between"><b>${esc(q.id)}</b><div class="row">
          <button class="btn ghost sm" data-mv="-1" data-i="${i}" ${i === 0 ? "disabled" : ""}>▲ 위로</button><button class="btn ghost sm" data-mv="1" data-i="${i}" ${i === qs.length - 1 ? "disabled" : ""}>▼ 아래로</button>
          <button class="btn ghost sm" data-del="${i}">삭제</button></div></div>
        <div class="field-line"><label>질문</label><textarea rows="2" data-i="${i}" data-prop="question_ko">${esc(q.question_ko || "")}</textarea></div>
        <div class="field-line"><label>꼬리 질문 (한 줄에 하나)</label><textarea rows="${Math.max(2, (q.probes || []).length + 1)}" data-i="${i}" data-prop="probes">${esc((q.probes || []).join("\n"))}</textarea></div>
        <div class="field-line"><label>목적 (연구자만 봄)</label><textarea rows="2" data-i="${i}" data-prop="purpose">${esc(q.purpose || "")}</textarea></div></div>`; }).join("")
      + `<button class="btn ghost" id="ed-addq">+ 질문 추가</button>
      <div class="card" style="margin-top:14px"><h2>디브리핑 (인터뷰 뒤에 읽는 글)</h2><textarea rows="6" data-prop="debrief_ko">${esc(draft.survey.debrief_ko || "")}</textarea></div>`;
    const body = $("ed-body");
    body.oninput = (e) => {
      const el = e.target, pr = el.dataset.prop; if (!pr) return;
      if (pr === "debrief_ko") draft.survey.debrief_ko = el.value;
      else { const q = qs[+el.dataset.i]; q[pr] = pr === "probes" ? el.value.split("\n").map((x) => x.trim()).filter(Boolean) : el.value; }
      touch();
    };
    body.onchange = null;
    body.onclick = async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.id === "ed-addq") {
        const n = Math.max(0, ...qs.map((q) => parseInt((q.id.match(/\d+/) || ["0"])[0], 10))) + 1;
        qs.push({ id: "I" + n, question_ko: "", question_en: "", purpose: "", probes: [] });
      } else if (b.dataset.mv) { const i = +b.dataset.i, j = i + +b.dataset.mv; [qs[i], qs[j]] = [qs[j], qs[i]]; }
      else if (b.dataset.del !== undefined) { const q = qs[+b.dataset.del]; if (!(await modal(`인터뷰 질문 ${q.id}를 지울까요?`, "지우기"))) return; qs.splice(+b.dataset.del, 1); }
      else return;
      dirty = true; render();
    };
  }

  // ---------- 저장
  async function save() {
    if (busy()) return;
    const is = issues();
    if (is.length && !(await modal(`설계와 다른 점이 ${is.length}개 있습니다:\n· ${is.slice(0, 6).join("\n· ")}${is.length > 6 ? "\n…" : ""}\n그래도 저장할까요? 다음 참가자부터 이 내용이 쓰입니다.`, "그래도 저장"))) return;
    const pc = papersChanged(), sc = surveyChanged();
    if (!pc && !sc) put(KEYS.config, null);
    else {
      const d = new Date();
      const survey = sc ? { ...clone(draft.survey), version: `${BASE.survey.version || "survey"}-edit-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}` } : null;
      put(KEYS.config, { saved: iso(), base_sig: BASE_SIG, base_survey_version: BASE.survey.version || null, papers: pc ? clone(draft.papers) : null, survey });
    }
    TJ.applyConfig();
    loadDraft();
    if (window.TEAMJ_R) window.TEAMJ_R.refresh();
    render();
  }

  window.addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });
  window.TEAMJ_ED = { render, lock: refresh, get draft() { return draft; }, get dirty() { return dirty; } };
})();
