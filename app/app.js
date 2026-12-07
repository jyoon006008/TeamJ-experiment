/* 팀 J 실험 시스템 — 참가자 화면 (experiment.html)
 * 참가자에게는 '직접 입력' 블록과 'AI 자동 채우기' 블록만 보인다. 오류 0/3/5 조건은 연구자 화면에만 보인다.
 * 시작·다음 참가자는 연구자 화면(researcher.html)에서 누르고, 이 화면은 localStorage 변경을 받아 바로 따라간다.
 */
(function () {
  "use strict";
  const { FIELDS, KEYS, SV, byId, iso, esc, get, put, blockName } = window.TJ;
  const SPAN = { year: 2, volume: 2, pages: 2, doi: 4, issn: 2 }; // 6칸 격자에서 차지하는 폭
  const TLX_NAME = { TLX1: "정신적 요구", TLX2: "신체적 요구", TLX3: "시간적 압박", TLX4: "수행 정도", TLX5: "노력", TLX6: "좌절감" };
  const LAYERS = window.TEXTLAYERS || {};
  const app = document.getElementById("app");
  let S = null;
  const now = () => performance.now();

  const NET = window.TJNET && window.TJNET.on ? window.TJNET : null; // 다른 컴퓨터의 연구자 화면과 방 코드로 연결된 경우
  function save() { put(KEYS.session, S); if (NET && S) NET.queueSession(S); }
  function next() { S.step++; S.step_t = iso(); save(); render(); }
  function confirmModal(text, yes = "제출", no = "돌아가기") {
    return new Promise((res) => {
      const m = document.getElementById("modal");
      document.getElementById("modal-text").textContent = text;
      document.getElementById("modal-yes").textContent = yes;
      document.getElementById("modal-no").textContent = no;
      m.classList.remove("hidden");
      const done = (v) => { m.classList.add("hidden"); res(v); };
      document.getElementById("modal-yes").onclick = () => done(true);
      document.getElementById("modal-no").onclick = () => done(false);
    });
  }

  // ---------- 연구자 화면과 연결
  function adopt(n) { // 연구자가 새 참가자를 시작함: 그 세션이 정한 논문·AI 값·설문으로 바꿔 끼우고 첫 화면부터
    window.TJ.applyDesign(n.design); S = n; render();
  }
  function goWaiting() { S = null; put(KEYS.session, null); waiting(); }
  function boot() {
    S = get(KEYS.session);
    if (S && !S.steps) S = null;
    if (NET) { waiting(); bootNet(); return; }
    if (S) { window.TJ.applyDesign(S.design); S.events.push({ t: iso(), e: "participant_screen_loaded", step: S.step }); save(); render(); } else waiting();
  }
  // 같은 컴퓨터: localStorage 'storage' 이벤트
  window.addEventListener("storage", (e) => {
    if (NET || e.key !== KEYS.session) return;
    const n = get(KEYS.session);
    if (!n) { S = null; waiting(); return; }
    if (!S || n.sid !== S.sid) { adopt(n); return; }
    if (n.step !== S.step) { // 연구자가 관제에서 '다음 단계로'/'이전 단계로'를 누름. 지금 화면에서 제출하지 않은 입력은 버림
      S = n;
      document.getElementById("modal").classList.add("hidden");
      render();
    }
  });
  // 다른 컴퓨터: 방의 start(새 참가자)·cmd(단계 이동)를 받음. 기록(session)은 이 화면만 쓴다
  function bootNet() {
    let wasOnline = false, bootVersion = 0;
    NET.onState((st) => {
      if (st.online && !wasOnline) NET.dropOnDisconnect("ping");
      if (sentPending && !st.pending) ping(); // 전송이 끝나면 연구자 화면의 '전송 대기' 표시를 바로 지움
      wasOnline = st.online;
      if (!S) waiting();
    });
    NET.watch("start", async (st) => {
      const version = ++bootVersion;
      if (!st) { NET.acceptSession(null); if (S) { put(KEYS.session + ":recovered:" + S.sid, S); goWaiting(); } return; }
      const remote = await NET.get("session"); // 이 컴퓨터에 기록이 없을 때(다른 브라우저로 다시 연 경우) 방에 남은 기록에서 이어감
      if (version !== bootVersion) return;
      const pending = NET.pendingSession(st.sid);
      const n = pending || (remote && remote.sid === st.sid ? remote : st);
      if (n !== st) n.events.push({ t: iso(), e: "participant_screen_loaded", step: n.step, from: "room" });
      NET.acceptSession(st.sid);
      adopt(n); save();
    });
    NET.watch("cmd", (c) => {
      if (!c || !S || c.sid !== S.sid || (S.cmd_done || []).includes(c.id)) return;
      S.cmd_done = (S.cmd_done || []).concat(c.id);
      const label = (i) => window.TJ.stepLabel(S, S.steps[i]);
      if (c.type !== "jump" || S.step !== c.from || c.to < 0 || c.to >= S.steps.length) { // 그 사이 참가자가 넘어감: 옮기지 않음
        S.events.push({ t: iso(), e: "researcher_jump_ignored", cmd: c.id, from: c.from, to: c.to, at_step: S.step }); save(); return;
      }
      S.events.push({ t: iso(), e: "researcher_jump", cmd: c.id, from: c.from, to: c.to, from_label: label(c.from), to_label: label(c.to) });
      S.step = c.to; S.step_t = iso();
      document.getElementById("modal").classList.add("hidden");
      save(); render();
    });
  }
  // 같은 단계를 다시 하면(연구자가 되돌린 경우) 앞선 기록은 S.redone으로 옮기고 새 기록만 남긴다
  function keep(list, rec, same) {
    const old = list.filter(same);
    if (old.length) { S.redone = (S.redone || []).concat(old.map((r) => ({ ...r, kind: list === S.trials ? "trial" : "survey", replaced_at: iso() }))); }
    const rest = list.filter((r) => !same(r));
    rest.push(rec);
    return rest;
  }
  // pending: 서버로 못 보낸 기록이 3초 넘게 이 컴퓨터에 남아 있음 (보통 전송은 1초 안에 끝나므로 그때만 연구자에게 알림)
  let pendingSince = null, sentPending = false;
  const ping = () => {
    const pend = !!(NET && NET.state.pending);
    if (!pend) pendingSince = null; else if (pendingSince === null) pendingSince = Date.now();
    sentPending = pend && Date.now() - pendingSince > 3000;
    const v = { t: Date.now(), sid: S ? S.sid : null, step: S ? S.step : null, pending: sentPending };
    if (NET) NET.set("ping", v); else put(KEYS.ping, v);
  };
  setInterval(ping, 2000); ping();
  // 예비용: 참가자 컴퓨터에서 Ctrl+Shift+S를 누르면 이 화면이 가진 기록을 JSON으로 내려받음 (연결이 끊겼을 때)
  document.addEventListener("keydown", (e) => {
    if (S && e.ctrlKey && e.shiftKey && (e.key === "S" || e.key === "s")) { e.preventDefault(); window.TJ.download(window.TJ.exportName(S).replace(".json", "_participant.json"), JSON.stringify({ ...S, exported_at: iso(), from: "participant_screen" }, null, 1)); }
  });

  function waiting() {
    window.onresize = null;
    let foot = "";
    if (NET) foot = `<p class="netline">연구자 화면과 ${NET.state.error ? "연결 안 됨: " + esc(NET.state.error) : NET.state.online ? "연결됨" : "연결 중…"}</p>`;
    // 연구자용: 연구자 브라우저가 바뀌었을 때 이 컴퓨터를 대기 목록으로 되돌림 (실험 중에는 보이지 않음)
    if (NET) foot += `<p class="small muted" style="margin-top:40px"><button class="btn ghost sm" id="leave-room">연구자용 · 이 컴퓨터 연결 해제</button></p>`;
    app.innerHTML = `<div class="page center"><h1>잠시 기다려 주세요</h1><p class="muted">연구자가 곧 시작합니다.</p>${foot}</div>`;
    const leave = document.getElementById("leave-room");
    if (leave) leave.onclick = async () => {
      if (!(await confirmModal("연구자용 기능입니다. 이 컴퓨터와 지금 연구자 화면의 연결을 끊고 대기 목록으로 돌아갈까요? 다시 쓰려면 연구자가 연구자 화면에서 이 컴퓨터를 다시 선택해야 합니다.", "연결 해제", "취소"))) return;
      try { await NET.leave(); location.replace(NET.url("experiment.html", null)); }
      catch (e) { await confirmModal("연결을 해제하지 못했습니다: " + e.message, "확인", "닫기"); }
    };

  }

  function render() {
    window.scrollTo(0, 0);
    window.onresize = null;
    const st = S.steps[S.step];
    ({ welcome, survey, practice_intro: practiceIntro, block_intro: blockIntro, trial, end }[st.t])(st);
  }

  // ---------- 안내 화면
  function simplePage(html, btn, onNext, cls = "") {
    app.innerHTML = `<div class="page ${cls}">${html}</div><div class="bar"><button class="btn" id="go">${btn}</button></div>`;
    document.getElementById("go").onclick = onNext || next;
  }
  function welcome() {
    simplePage(`<h1>실험에 참여해 주셔서 감사합니다</h1>
      <p>이 실험에서는 논문 첫 페이지를 보고, 서지 정보 10가지를 입력합니다. 입력 방식은 두 가지입니다.</p>
      <div class="box"><p style="margin:0"><b>직접 입력</b> · 빈 칸에 정보를 직접 입력합니다.<br><b>AI 자동 채우기</b> · AI가 채운 값을 확인하고, 필요하면 수정한 뒤 제출합니다.</p></div>
      <p>정확하게, 평소 작업하는 속도로 진행해 주세요. 먼저 간단한 설문에 답해 주세요.</p>`, "다음");
  }
  function practiceIntro() {
    simplePage(`<h1>연습</h1><p>본 실험 전에 두 편으로 연습합니다. 연습은 결과에 들어가지 않습니다.</p>
      <ul><li>첫 번째는 <b>직접 입력</b>, 두 번째는 <b>AI 자동 채우기</b>입니다.</li>
      <li>왼쪽 논문에서 글자를 <b>드래그하거나 더블클릭</b>해 선택하고, 복사(Ctrl+C)·붙여넣기(Ctrl+V)할 수 있습니다. 직접 타이핑해도 됩니다.</li>
      <li>논문은 <b>＋ / －</b> 버튼이나 Ctrl + 마우스 휠로 확대합니다. 논문과 입력 칸 사이의 경계선을 끌어 폭을 바꿀 수 있습니다.</li>
      <li>칸 사이는 Tab 키 또는 Enter 키로 이동합니다.</li>
      <li>모두 입력했으면 오른쪽 아래 <b>제출</b>을 누릅니다. 제출한 뒤에는 돌아갈 수 없습니다.</li></ul>
      ${fieldGuide()}`, "연습 시작", null, "wide"); // 위치 안내 그림을 크게 보이려고 이 화면만 본문 폭을 넓힘
  }
  const GUIDE_FIGS = `<div class="guide"><figure><img src="images/guide_top.jpg" alt="논문 위쪽: 저널 정보 줄, 제목, 저자" title="눌러서 크게 보기"><figcaption>논문 위쪽: ① 저널·권·연도·페이지 줄 ② 제목 ③ 제1저자 ④ 교신저자(*)</figcaption></figure>
        <figure><img src="images/guide_bottom.jpg" alt="논문 아래쪽 각주: DOI, 온라인 게재일, ISSN" title="눌러서 크게 보기"><figcaption>논문 맨 아래 각주: ⑤ DOI ⑥ 온라인 게재일(Available online) ⑦ ISSN</figcaption></figure></div>`;
  // 과제 화면의 ? 버튼: 안내 화면에서 본 위치 그림을 다시 보여 줌
  function openHelp(onClose) {
    const m = document.createElement("div");
    m.className = "help-pop";
    m.innerHTML = `<div class="help-box" role="dialog" aria-label="정보 위치 안내"><div class="help-top"><b>어디에 있나요?</b><button type="button" class="help-x" title="닫기 (Esc)">✕</button></div>
      <p class="small muted" style="margin:0 0 12px">모든 논문이 같은 형식입니다. 위쪽에 저널·권·연도·제목·저자, 맨 아래 각주에 DOI·게재일·ISSN이 있습니다. 그림을 누르면 크게 볼 수 있습니다.</p>${GUIDE_FIGS}</div>`;
    const close = () => { m.remove(); document.removeEventListener("keydown", onKey); if (onClose) onClose(); };
    const onKey = (ev) => { if (ev.key === "Escape" && !document.querySelector(".zoom")) close(); };
    m.onclick = (ev) => { if (ev.target === m) close(); };
    m.querySelector(".help-x").onclick = close;
    document.addEventListener("keydown", onKey);
    document.body.appendChild(m);
  }
  function fieldGuide() {
    return `<h2>어디에 있나요?</h2>
      <p class="small muted">모든 논문이 같은 형식(Elsevier)입니다. 위쪽에 저널·권·연도·제목·저자, 맨 아래 각주에 DOI·게재일·ISSN이 있습니다.</p>
      <p class="small muted">이미지를 누르면 크게 볼 수 있습니다 (다시 누르거나 Esc로 닫기).</p>
      ${GUIDE_FIGS}
      <h2>입력 규칙</h2><table class="mini">
      <tr><th>칸</th><th>입력할 내용</th></tr>
      <tr><td>제1저자</td><td>저자 목록의 첫 번째 사람. 공동 제1저자가 표시돼 있으면 모두 쉼표로 구분해 입력</td></tr>
      <tr><td>교신저자</td><td>이름 옆에 * 표시가 있는 사람. 여러 명이면 모두 쉼표로 구분해 입력</td></tr>
      <tr><td>저널명 · 연도 · 권</td><td>맨 위 저널 정보 줄 (예: <b>Journal of Power Sources 489 (2021)</b> 229496 → 저널명, 권 489, 연도 2021)</td></tr>
      <tr><td>페이지 / 논문 번호</td><td>같은 줄의 마지막 값. 논문 번호(예: 229496) 또는 페이지 범위(예: 246–267)</td></tr>
      <tr><td>온라인 게재일</td><td>맨 아래 각주의 "Available online" 뒤 날짜를 보이는 그대로 (예: 23 January 2021)</td></tr>
      <tr><td>DOI</td><td>맨 아래 각주의 https://doi.org/ 로 시작하는 줄 (예: 10.1016/j.jpowsour.2020.229496)</td></tr>
      <tr><td>ISSN</td><td>맨 아래 각주 마지막 줄 맨 앞의 8자리 숫자 (예: <b>0378-7753</b>/© 2021 Elsevier …)</td></tr></table>`;
  }
  // 위치 안내 그림: 누르면 화면 가득 크게
  document.addEventListener("click", (e) => {
    const img = e.target.closest && e.target.closest(".guide img");
    if (!img) return;
    const z = document.createElement("div");
    z.className = "zoom";
    z.innerHTML = `<img src="${esc(img.getAttribute("src"))}" alt="${esc(img.alt)}"><div class="zoom-hint">누르거나 Esc를 누르면 닫힙니다</div>`;
    const close = () => { z.remove(); document.removeEventListener("keydown", onKey); };
    const onKey = (ev) => { if (ev.key === "Escape") close(); };
    z.onclick = close; document.addEventListener("keydown", onKey);
    document.body.appendChild(z);
  });
  function blockIntro(st) {
    const ai = st.block === "ai";
    simplePage(`<h1>${st.bi}번째 묶음 · ${blockName(st.block)}</h1>
      <p>논문 ${S.orders[st.block].length}편을 차례로 입력합니다.</p>
      <div class="box"><p style="margin:0">${ai ? "<b>AI가 채운 값을 확인하고, 필요하면 수정한 뒤 제출하세요.</b>" : "<b>빈 칸에 정보를 직접 입력한 뒤 제출하세요.</b>"}</p></div>
      <p>정확하게, 평소 작업하는 속도로 진행해 주세요.</p>`, "시작");
  }
  function end() {
    app.innerHTML = `<div class="page center"><h1>모든 과제가 끝났습니다</h1><p>수고하셨습니다. 연구자에게 알려 주세요.</p></div>`;
  }

  // ---------- 글자 레이어 (PDF처럼 드래그·더블클릭 선택, 복사)
  const measure = document.createElement("canvas").getContext("2d");
  function textLayerHtml(id) {
    const L = LAYERS[id];
    if (!L) return "";
    return L.spans.map(([x, y, w, h, t, eol]) => {
      const fs = h * 0.85;
      measure.font = `${fs}px Arial, sans-serif`;
      const mw = measure.measureText(t.replace(/\s+$/, "")).width || 1;
      const sx = (w / mw).toFixed(3);
      return `<span style="left:${(x / L.w * 100).toFixed(3)}%;top:${(y / L.h * 100).toFixed(3)}%;font-size:calc(var(--k) * ${fs.toFixed(1)}px);transform:scaleX(${sx})">${esc(t)}</span>${eol ? "<br>" : ""}`;
    }).join("");
  }

  // ---------- 논문 한 편
  function trial(st) {
    const p = byId[st.paper];
    const ai = st.mode === "ai";
    const head = st.block === "practice" ? `연습 · ${blockName(st.mode)}` : `${blockName(st.mode)}`;
    const split = get("teamj_split_v1") || 0.58;
    app.innerHTML = `<div class="trial">
      <div class="trial-head"><span class="mode">${head}</span><span class="head-r"><span class="count">${st.i} / ${st.n}</span><button type="button" class="help-btn" id="help" title="정보 위치 안내 (어디에 있나요?)" aria-label="정보 위치 안내">?</button></span></div>
      <div class="trial-main" id="tm">
        <div class="viewer" id="viewer" style="width:${(split * 100).toFixed(2)}%"><div class="viewer-tools"><button id="zout" title="축소">－</button><button id="zin" title="확대">＋</button><button id="zfit">폭에 맞춤</button><span class="muted small" id="zlab"></span><span class="muted small tip">글자를 드래그·더블클릭해 복사할 수 있습니다</span></div>
          <div class="viewer-scroll" id="vs"><div class="pagewrap" id="pw"><img id="pg" alt="논문 첫 페이지" draggable="false"><div class="tl" id="tl">${textLayerHtml(p.id)}</div></div></div></div>
        <div class="splitter" id="splitter" title="끌어서 폭 조정" role="separator" aria-orientation="vertical"></div>
        <form class="form" id="frm" autocomplete="off" onsubmit="return false">
          <div class="form-scroll">
            <div class="form-note">${ai ? '<span class="ai-tag">AI가 채운 값</span>확인하고, 필요하면 수정한 뒤 제출하세요.' : "논문을 보고 각 칸을 입력한 뒤 제출하세요."}</div>
            <div class="fgrid">${FIELDS.map(([k, ko, en]) => `<div class="f${ai ? " ai" : ""} s-${SPAN[k] || 6}" id="w_${k}"><label for="i_${k}">${ko} <span class="en">${en}</span></label>
              ${k === "title" ? `<textarea id="i_${k}" rows="3"` : `<input type="text" id="i_${k}"`} name="x${Math.random().toString(36).slice(2)}" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">${k === "title" ? "</textarea>" : ""}</div>`).join("")}</div>
          </div>
          <div class="form-foot"><button type="button" class="btn" id="sub">제출</button></div>
        </form></div></div>`;
    const rec = { pid: S.pid, order: S.order, block: st.block, block_no: st.bi || 0, trial_no: st.i, paper_id: p.id, cond: p.cond, mode: st.mode,
      prefill: ai ? { ...p.prefill } : null, injected_fields: ai ? (p.errors || []) : [], key: { ...p.key }, values: {}, changed: {}, inputs: {}, focus_ms: {},
      pastes: {}, paste_log: [], copies: 0, copy_log: [], zoom_events: 0, split_events: 0, help_opens: 0, help_log: [] };
    FIELDS.forEach(([k]) => { rec.inputs[k] = 0; rec.focus_ms[k] = 0; rec.pastes[k] = 0; });
    const inputs = FIELDS.map(([k]) => document.getElementById("i_" + k));
    if (ai) FIELDS.forEach(([k], j) => { inputs[j].value = p.prefill[k]; });
    let t0 = null, focusK = null, focusT = 0;
    const rel = () => (t0 === null ? null : Math.round(now() - t0));
    inputs.forEach((el, j) => {
      const k = FIELDS[j][0];
      const mark = () => { if (ai) document.getElementById("w_" + k).classList.toggle("edited", el.value !== p.prefill[k]); };
      el.addEventListener("input", () => { rec.inputs[k]++; mark(); });
      el.addEventListener("focus", () => { focusK = k; focusT = now(); });
      el.addEventListener("blur", () => { if (focusK === k) { rec.focus_ms[k] += now() - focusT; focusK = null; } });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !(e.shiftKey && el.tagName === "TEXTAREA")) { e.preventDefault(); (inputs[j + 1] || document.getElementById("sub")).focus(); }
      });
      el.addEventListener("paste", (e) => { // 줄바꿈은 띄어쓰기 하나로 (PDF에서 여러 줄을 복사해도 한 줄로 들어가게)
        const raw = (e.clipboardData || window.clipboardData).getData("text");
        const txt = raw.replace(/\s*[\r\n]+\s*/g, " ");
        e.preventDefault();
        if (!document.execCommand("insertText", false, txt)) { el.setRangeText(txt, el.selectionStart, el.selectionEnd, "end"); el.dispatchEvent(new Event("input")); }
        rec.pastes[k]++; rec.paste_log.push({ field: k, ms: rel(), text: raw.slice(0, 300) });
      });
    });
    document.getElementById("help").onclick = () => { // 위치 안내 팝업 (연 시각·보고 있던 시간 기록)
      const at = now(); rec.help_opens++; const h = { ms: rel(), open_ms: null }; rec.help_log.push(h);
      openHelp(() => { h.open_ms = Math.round(now() - at); });
    };
    // 논문 보기: 확대·축소
    const img = document.getElementById("pg"), vs = document.getElementById("vs"), pw = document.getElementById("pw");
    let zoom = 1; // 1 = 폭에 맞춤
    const apply = () => {
      const w = Math.max(200, Math.round((vs.clientWidth - 24) * zoom));
      pw.style.width = w + "px"; pw.style.setProperty("--k", (w / ((LAYERS[p.id] || {}).w || 2000)).toFixed(5));
      document.getElementById("zlab").textContent = Math.round(zoom * 100) + "%";
    };
    const setZoom = (z) => { zoom = Math.min(4, Math.max(0.5, z)); rec.zoom_events++; apply(); };
    document.getElementById("zin").onclick = () => setZoom(zoom * 1.25);
    document.getElementById("zout").onclick = () => setZoom(zoom / 1.25);
    document.getElementById("zfit").onclick = () => setZoom(1);
    vs.addEventListener("wheel", (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } }, { passive: false });
    document.getElementById("tl").addEventListener("copy", () => {
      const txt = String(window.getSelection());
      rec.copies++; rec.copy_log.push({ ms: rel(), text: txt.slice(0, 300) });
    });
    // 논문 | 입력 칸 경계선 끌기
    const tm = document.getElementById("tm"), viewer = document.getElementById("viewer"), sp = document.getElementById("splitter");
    sp.addEventListener("pointerdown", (e) => {
      e.preventDefault(); sp.setPointerCapture(e.pointerId); sp.classList.add("drag");
      const box = tm.getBoundingClientRect();
      const move = (ev) => {
        const r = Math.min(box.width - 340, Math.max(320, ev.clientX - box.left)) / box.width;
        viewer.style.width = (r * 100).toFixed(2) + "%"; apply();
      };
      const up = () => {
        sp.removeEventListener("pointermove", move); sp.removeEventListener("pointerup", up); sp.classList.remove("drag");
        const r = viewer.getBoundingClientRect().width / box.width; put("teamj_split_v1", +r.toFixed(4)); rec.split_events++;
      };
      sp.addEventListener("pointermove", move); sp.addEventListener("pointerup", up);
    });
    window.onresize = apply;
    img.onload = () => { apply(); t0 = now(); rec.t_start = iso(); inputs[0].focus(); };
    img.onerror = () => { app.insertAdjacentHTML("afterbegin", `<p class="err">이미지를 불러오지 못했습니다: ${esc(p.image)}</p>`); };
    img.src = p.image;
    document.getElementById("sub").onclick = async () => {
      if (t0 === null) return;
      const tSubmitClick = now();
      const empty = inputs.filter((el) => !el.value.trim()).length;
      if (empty) {
        rec.empty_warning = (rec.empty_warning || 0) + 1;
        if (!(await confirmModal(`빈 칸이 ${empty}개 있습니다. 그래도 제출할까요?`))) return;
      }
      if (focusK) rec.focus_ms[focusK] += now() - focusT;
      rec.duration_ms = Math.round((empty ? tSubmitClick : now()) - t0);
      rec.t_submit = iso();
      FIELDS.forEach(([k], j) => { rec.values[k] = inputs[j].value; rec.changed[k] = ai ? inputs[j].value !== p.prefill[k] : null; rec.focus_ms[k] = Math.round(rec.focus_ms[k]); });
      window.onresize = null;
      S.trials = keep(S.trials, rec, (r) => r.paper_id === rec.paper_id && r.block === rec.block);
      next();
    };
  }

  // ---------- 설문
  function survey(st) {
    const sec = SV.sections.find((s) => s.id === st.sec);
    const items = st.items ? st.items.map((id) => sec.items.find((it) => it.id === id)) : sec.items;
    const title = (st.sec === "POST" ? `${st.bi}번째 묶음에 대한 질문` : sec.title_ko) + (st.parts > 1 ? ` (${st.part}/${st.parts})` : "");
    const intro = (st.sec === "POST" ? `방금 끝낸 ${st.bi}번째 묶음(${blockName(st.block)})을 떠올리며 답해 주세요. ` : "") + (!st.part || st.part === 1 ? sec.intro_ko || "" : "")
      + (st.parts > 1 && st.part === 1 ? " 한 화면씩 넘어가며, 지난 화면으로는 돌아갈 수 없습니다." : "")
      + (st.sec === "POST" ? ` 문항은 모두 ${items.length}개입니다. 각 척도에서 가장 가까운 눈금을 클릭해 주세요.` : "");
    app.innerHTML = `<div class="page"><h1>${esc(title)}</h1><p class="muted">${esc(intro)}</p>
      ${items.map(qHtml).join("")}</div><div class="bar"><button class="btn" id="go">다음</button></div>`;
    const t0 = now();
    items.forEach(wire);
    document.getElementById("go").onclick = () => {
      let bad = null;
      const ans = {};
      items.forEach((it) => {
        const v = readQ(it);
        const ok = !(it.required !== false) || (v !== null && v !== "" && !(Array.isArray(v) && !v.length));
        document.getElementById("e_" + it.id).textContent = ok ? "" : "답해 주세요.";
        if (!ok && !bad) bad = it.id;
        ans[it.id] = v;
      });
      if (bad) { document.getElementById("q_" + bad).scrollIntoView({ behavior: "smooth", block: "center" }); return; }
      const srec = { pid: S.pid, section: st.sec, part: st.part || null, block: st.block || null, block_no: st.bi || null, t_submit: iso(), duration_ms: Math.round(now() - t0), answers: ans };
      S.surveys = keep(S.surveys, srec, (r) => r.section === srec.section && r.part === srec.part && r.block === srec.block);
      next();
    };
  }
  const anc = (a) => String(a).replace(/^\s*\d+\s*=\s*/, ""); // '1 = 전혀…' → '전혀…' (숫자는 따로 표시)
  const isPct = (it) => (it.anchors || []).some((a) => a.includes("%"));
  function qHtml(it) {
    const req = it.required !== false ? '<span class="req">*</span>' : "";
    let body = "";
    const nm = "n_" + it.id;
    if (it.type === "likert7") {
      body = `<div class="likert">${[1, 2, 3, 4, 5, 6, 7].map((v) => `<label><input type="radio" name="${nm}" value="${v}">${v}</label>`).join("")}</div>
        <div class="anchors"><span>1 · ${esc(anc(it.anchors[0]))}</span><span>${esc(anc(it.anchors[1]))} · 7</span></div>`;
    } else if (it.type === "slider100") {
      // NASA-TLX 원 양식: 21개 눈금(5점 간격)이 있는 선, 가운데 눈금이 더 김, 색 채움·기본 위치 없음. 클릭한 눈금에 표시
      const pct = isPct(it);
      body = `<div class="scale${pct ? " pct" : ""}" id="sc_${it.id}" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="100" aria-label="${esc(it.text_ko)}">
          <div class="scale-track">${Array.from({ length: 21 }, (_, i) => `<i class="${i === 10 ? "mid" : i % 20 === 0 ? "end" : ""}" style="left:${i * 5}%"></i>`).join("")}<b class="scale-mark hidden"></b></div>
          ${pct ? `<div class="scale-nums">${Array.from({ length: 11 }, (_, i) => `<span style="left:${i * 10}%">${i * 10}%</span>`).join("")}</div>` : ""}
        </div>
        <div class="anchors"><span>${esc(anc(it.anchors[0]))}</span>${pct ? `<span class="scale-val" id="sv_${it.id}">선택: —</span>` : ""}<span>${esc(anc(it.anchors[1]))}</span></div>`;
    } else if (it.type === "single" || it.type === "multi") {
      const tp = it.type === "single" ? "radio" : "checkbox";
      body = `<div class="opts">${it.options.map((o) => `<label><input type="${tp}" name="${nm}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div>`;
    } else if (it.type === "number") {
      body = `<input type="number" id="in_${it.id}" min="0" max="99" style="max-width:160px">`;
    } else {
      body = `<textarea id="in_${it.id}" rows="3"></textarea>`;
    }
    const name = TLX_NAME[it.id] ? `<div class="qname">${TLX_NAME[it.id]}</div>` : "";
    return `<div class="q" id="q_${it.id}">${name}<div class="qt">${esc(it.text_ko)}${req}</div>${body}<div class="err" id="e_${it.id}"></div></div>`;
  }
  function wire(it) {
    if (it.type === "slider100") {
      const sc = document.getElementById("sc_" + it.id), tr = sc.querySelector(".scale-track"), mk = sc.querySelector(".scale-mark");
      const set = (v) => {
        v = Math.max(0, Math.min(100, Math.round(v / 5) * 5));
        sc.dataset.v = v; sc.setAttribute("aria-valuenow", v);
        mk.style.left = v + "%"; mk.classList.remove("hidden");
        const sv = document.getElementById("sv_" + it.id); if (sv) sv.textContent = `선택: ${v}%`;
      };
      const fromX = (x) => { const r = tr.getBoundingClientRect(); set(((x - r.left) / r.width) * 100); };
      sc.addEventListener("pointerdown", (e) => {
        sc.setPointerCapture(e.pointerId); fromX(e.clientX);
        const mv = (ev) => fromX(ev.clientX), up = () => { sc.removeEventListener("pointermove", mv); sc.removeEventListener("pointerup", up); };
        sc.addEventListener("pointermove", mv); sc.addEventListener("pointerup", up);
      });
      sc.addEventListener("keydown", (e) => {
        const v = sc.dataset.v === undefined ? null : +sc.dataset.v;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); set(v === null ? 50 : v + 5); }
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); set(v === null ? 50 : v - 5); }
        if (e.key === "Home") set(0);
        if (e.key === "End") set(100);
      });
    }
    if (it.type === "multi" && it.exclusive_options) { // '없음'·'기억나지 않음'은 다른 선택지와 함께 고를 수 없음
      const boxes = [...document.querySelectorAll(`input[name="n_${it.id}"]`)];
      boxes.forEach((b) => b.addEventListener("change", () => {
        if (!b.checked) return;
        const ex = it.exclusive_options.includes(b.value);
        boxes.forEach((o) => { if (o !== b && (ex || it.exclusive_options.includes(o.value))) o.checked = false; });
      }));
    }
    if (it.type === "likert7") {
      document.querySelectorAll(`input[name="n_${it.id}"]`).forEach((r) => r.addEventListener("change", () => {
        document.querySelectorAll(`input[name="n_${it.id}"]`).forEach((x) => x.parentElement.classList.toggle("on", x.checked));
      }));
    }
  }
  function readQ(it) {
    if (it.type === "likert7") { const c = document.querySelector(`input[name="n_${it.id}"]:checked`); return c ? +c.value : null; }
    if (it.type === "slider100") { const v = document.getElementById("sc_" + it.id).dataset.v; return v === undefined ? null : +v; }
    if (it.type === "single") { const c = document.querySelector(`input[name="n_${it.id}"]:checked`); return c ? c.value : null; }
    if (it.type === "multi") return [...document.querySelectorAll(`input[name="n_${it.id}"]:checked`)].map((c) => c.value);
    const v = document.getElementById("in_" + it.id).value.trim();
    return it.type === "number" ? (v === "" ? null : +v) : v;
  }

  window.addEventListener("beforeunload", (e) => { if (S && S.step > 0 && S.step < S.steps.length - 1) { e.preventDefault(); e.returnValue = ""; } });
  window.TEAMJ = { get state() { return S; } }; // 테스트·디버그용
  boot();
})();
