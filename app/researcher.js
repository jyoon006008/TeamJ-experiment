/* 팀 J 실험 시스템 — 연구자 화면 (관제, researcher.html)
 * 같은 브라우저에서 experiment.html(참가자 화면)과 함께 연다. 여기서 시작·다음 참가자를 누르면 참가자 화면이 바로 바뀌고,
 * 참가자가 제출할 때마다 이 화면의 기록이 바로 갱신된다(localStorage 'storage' 이벤트).
 * 끝난 기록(인터뷰 메모 포함)은 팀 기록에 자동 보관된다. 위쪽 '전체 데이터 내려받기'는 팀 기록에서 P01~P16 중 완료된 참가자만
 * '전체 데이터 폴더를 담은 zip(전체 데이터.zip)으로 내려받는다(분석용: python tools/score.py "전체 데이터").
 */
(function () {
  "use strict";
  const { FIELDS, KEYS, SV, iso, esc, get, put, download, blockName, newSession, stepLabel, exportData, exportPayload, notesOf, quickScore } = window.TJ;
  const STORE = window.TEAMJ_STORE || null; // 팀 기록 자동 보관 (teamstore.js)
  const autoSent = new Set();
  const teamUpload = (s) => { if (STORE && STORE.configured() && s) STORE.upload(exportPayload(s)); }; // 팀 Firebase에 자동 보관
  const $ = (id) => document.getElementById(id);
  let S = get(KEYS.session);
  let shownSid, ivSid;
  let viewSid = null; // 보관된 기록에서 누른 지난 참가자 (null이면 현재 참가자)
  let view = "ctrl";
  let allBusy = false; // 전체 데이터 내려받는 중
  const NET = window.TJNET && window.TJNET.on ? window.TJNET : null; // 다른 컴퓨터의 참가자 화면과 방 코드로 연결된 경우
  let lastPing = null, lastPingAt = 0, pendingJump = null;
  let netRestored = !NET;
  let devices = {}, deviceUid = null, pairing = false;
  const FNAME = Object.fromEntries(FIELDS.map(([k, ko]) => [k, ko]));
  const COND = { manual: "M", A0: "A0", A3: "A3", A5: "A5", practice_manual: "연습", practice_ai: "연습 AI" };

  function modal(text, yes = "확인", no = "취소") {
    return new Promise((res) => {
      $("modal-text").textContent = text; $("modal-yes").textContent = yes; $("modal-no").textContent = no;
      $("modal").classList.remove("hidden");
      const done = (v) => { $("modal").classList.add("hidden"); res(v); };
      $("modal-yes").onclick = () => done(true); $("modal-no").onclick = () => done(false);
    });
  }
  const isEnd = (s) => s && s.steps[s.step] && s.steps[s.step].t === "end";
  const exported = (s) => !!(s && get(KEYS.exported, {})[s.sid]);
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const p2 = (n) => String(n).padStart(2, "0");
  const hm = (t) => { const d = new Date(t), h = d.getHours(); return `${h < 12 ? "오전" : "오후"} ${p2(h % 12 || 12)}:${p2(d.getMinutes())}`; };
  function archive(s) {
    const a = get(KEYS.archive, {});
    a[s.sid] = s;
    try { localStorage.setItem(KEYS.archive, JSON.stringify(a)); }
    catch (e) { // 저장 공간이 차면 가장 오래된 백업부터 지움
      const ids = Object.keys(a).filter((k) => k !== s.sid).sort((x, y) => (a[x].created < a[y].created ? -1 : 1));
      while (ids.length) { delete a[ids.shift()]; try { localStorage.setItem(KEYS.archive, JSON.stringify(a)); return; } catch (e2) { /* 계속 */ } }
    }
  }

  // ---------- 위쪽 관제 바
  function renderTower() {
    if (!allBusy) { $("dl").disabled = false; $("dl").textContent = "전체 데이터 내려받기"; }
  }
  function setView(v) {
    view = v;
    ["ctrl", "iv", "ed"].forEach((x) => { $("v-" + x).classList.toggle("hidden", v !== x); $("tab-" + x).classList.toggle("on", v === x); });
    if (v === "iv") renderInterview(true);
    if (v === "ed" && window.TEAMJ_ED) window.TEAMJ_ED.render();
    window.scrollTo(0, 0);
  }
  $("tab-ctrl").onclick = () => setView("ctrl");
  $("tab-iv").onclick = () => setView("iv");
  $("tab-ed").onclick = () => setView("ed");
  $("dl").onclick = () => downloadAll();
  $("next").onclick = async () => {
    if (!S) { setView("ctrl"); const el = $("pid"); if (el) el.focus(); return; }
    // 참가자 컴퓨터에 아직 서버로 못 보낸 기록이 있으면, 지금 넘어가면 그 기록은 이 JSON에 들어가지 않는다
    if (NET && lastPing && lastPing.pending && Date.now() - lastPingAt < 6000 && !(await modal(`참가자 컴퓨터에 아직 서버로 보내지 못한 기록이 있습니다. 지금 넘어가면 그 기록은 이 JSON에 빠집니다. 위쪽 상태가 '참가자 화면 연결됨'으로 바뀔 때까지 기다린 뒤 다시 누르는 것을 권합니다.`, "그래도 넘어가기", "기다리기"))) return;
    if (!isEnd(S) && !(await modal(`${S.pid}는 아직 끝나지 않았습니다 (${stepLabel(S)}). 기록을 보관하고 참가자 화면을 대기 상태로 바꿀까요?`, "끝내고 다음으로"))) return;
    if (!exported(S)) {
      const r = await modal(`${S.pid}의 JSON을 아직 내려받지 않았습니다. 지금 내려받을까요? (인터뷰 메모 포함)`, "내려받기", "내려받지 않고 넘어가기");
      if (r) exportData(S);
    }
    archive(S); teamUpload(S); // 인터뷰 메모까지 포함해 다시 보관
    if (NET) {
      try { await NET.reset(); }
      catch (e) { await modal("방 초기화가 완료되지 않았습니다: " + e.message, "확인", "닫기"); return; }
    }
    S = null; put(KEYS.session, null);
    setView("ctrl"); update();
    renderNet();
    const el = $("pid"); if (el) el.focus();
  };
  $("openp").onclick = () => window.open(NET ? "experiment.html" : "experiment.html?local=1", "teamj_participant");

  // ---------- 관제: 왼쪽
  function renderCtrl() {
    if (!S) {
      $("ctrl").innerHTML = `<div class="card"><h2>새 참가자</h2>
        <div class="field-line"><label>참가자 번호</label><input id="pid" type="text" placeholder="예: P01" autocomplete="off"></div>
        <div class="field-line"><label>블록 순서</label><select id="order"><option value="MA">직접 입력 → AI 자동 채우기</option><option value="AM">AI 자동 채우기 → 직접 입력</option></select>
          <p class="small muted">번호를 넣으면 자동 선택: 홀수는 직접 입력 먼저, 짝수는 AI 먼저.</p></div>
        <div class="field-line"><label>메모 (선택)</label><input id="note" type="text" autocomplete="off"></div>
        <button class="btn" id="start">시작 (참가자 화면에 환영 화면 표시)</button></div>`;
      const pidEl = $("pid"), orderEl = $("order");
      pidEl.oninput = () => { const n = parseInt((pidEl.value.match(/\d+/) || [""])[0], 10); if (n) orderEl.value = n % 2 ? "MA" : "AM"; };
      $("start").onclick = async () => {
        if (!netRestored) { await modal("기존 원격 기록을 확인 중입니다. 연결 상태를 확인해 주세요.", "확인", "닫기"); return; }
        if (NET && (!deviceUid || !lastPing || Date.now()-lastPingAt>6000)) { await modal("먼저 대기 중인 참가자 컴퓨터를 연결하고, 화면 연결됨 표시를 확인해 주세요.", "확인", "닫기"); return; }
        const pid = pidEl.value.trim();
        if (!pid) { pidEl.focus(); return; }
        const used = Object.values(get(KEYS.archive, {})).some((s) => s.pid === pid) || ((STORE && STORE.state.list) || []).some((m) => m.pid === pid);
        if (used && !(await modal(`${pid} 기록이 이미 있습니다. 같은 번호로 새로 시작할까요?`, "새로 시작"))) return;
        const fresh = newSession(pid, orderEl.value, $("note").value.trim());
        fresh.step_t = iso();
        if (NET) {
          $("start").disabled = true;
          try { await NET.start(fresh); }
          catch (e) { await modal("시작 정보를 보내지 못했습니다: " + e.message, "확인", "닫기"); $("start").disabled = false; return; }
        }
        S = fresh;
        put(KEYS.session, S);
        if (NET) {
          try { const remote = await NET.get("session"); if (remote && remote.sid === S.sid) { S = remote; put(KEYS.session, S); } }
          catch (e) { console.warn("시작 후 기록 확인 재시도는 실시간 구독에서 처리합니다.", e); }
        }
        update();
      };
    } else {
      $("ctrl").innerHTML = `<div class="card"><h2>${esc(S.pid)} <span class="muted small">${S.order === "MA" ? "직접 → AI" : "AI → 직접"}</span></h2>
        <p class="small muted" style="margin:0">시작 ${esc(clock(S.created))}${S.note ? " · " + esc(S.note) : ""}</p>
        <p class="small" style="margin:8px 0 0">AI 묶음 순서: ${S.orders.ai.map((x) => `${x}`).join(" → ")}</p></div>`;
    }
  }
  function renderArchive() {
    const a = get(KEYS.archive, {});
    if (S) a[S.sid] = S;
    const list = Object.values(a).sort((x, y) => (x.created < y.created ? 1 : -1));
    if (!list.length) { $("arch").innerHTML = ""; return; }
    const day = (t) => { const d = new Date(t); return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`; };
    $("arch").innerHTML = `<div class="card"><h2>이 브라우저에 보관된 기록</h2><table class="mini arch">${list.map((s) => {
      const st = isEnd(s) ? `<span class="pill done">완료</span>` : `<span class="pill live">진행중</span><div class="small muted">${esc(stepLabel(s))}</div>`;
      const sel = viewSid ? s.sid === viewSid : S && s.sid === S.sid;
      return `<tr class="pick${sel ? " sel" : ""}" data-view="${esc(s.sid)}" title="눌러서 이 참가자 기록 보기"><td><b>${esc(s.pid)}</b>${S && s.sid === S.sid ? '<div class="small muted">현재</div>' : STORE && STORE.isForeign(s.sid) ? '<div class="small muted">팀 기록에서 엶</div>' : ""}</td><td class="small">${day(s.created)}<div>${hm(s.created)}</div></td><td>${st}</td><td><button class="btn ghost sm" data-sid="${esc(s.sid)}">JSON</button></td></tr>`;
    }).join("")}</table><p class="small muted">줄을 누르면 그 참가자의 기록이 오른쪽에 보입니다. 백업용입니다. 분석용 데이터는 위쪽 '전체 데이터 내려받기'로 받으세요.</p></div>`;
    $("arch").querySelectorAll("button[data-sid]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); exportData(a[b.dataset.sid]); update(); }));
    $("arch").querySelectorAll("tr[data-view]").forEach((tr) => (tr.onclick = () => {
      viewSid = S && tr.dataset.view === S.sid ? null : tr.dataset.view;
      if (view !== "ctrl") setView("ctrl");
      update(); window.scrollTo(0, 0);
    }));
  }

  // ---------- 관제: 오른쪽
  function renderBody() {
    const past = viewSid && (!S || viewSid !== S.sid) ? get(KEYS.archive, {})[viewSid] || null : null;
    if (!past) viewSid = null;
    const R = past || S;
    if (!R) {
      ["prog", "sum", "trials", "surveys", "events"].forEach((id) => ($(id).innerHTML = ""));
      $("prog").innerHTML = `<div class="card"><p style="margin:0">진행 중인 참가자가 없습니다. 참가자 화면은 '잠시 기다려 주세요'를 보여 줍니다. 왼쪽에서 새 참가자를 시작하거나, '이 브라우저에 보관된 기록'에서 참가자를 눌러 지난 기록을 보세요.</p></div>`;
      return;
    }
    if (past) {
      const nt = notesOf(past); // 팀 기록에서 가져온 기록은 팀 기록에 든 메모를 보여 줌
      const memo = nt ? (SV.interview || []).filter((q) => (nt.q || {})[q.id] && (nt.q[q.id].asked || nt.q[q.id].memo)).map((q) => `<div><b>${esc(q.id)}</b>${nt.q[q.id].asked ? "" : ' <span class="muted">(안 물음)</span>'} ${esc(nt.q[q.id].memo || "")}</div>`).join("") + (nt.memo ? `<div><b>전체</b> ${esc(nt.memo)}</div>` : "") : "";
      $("prog").innerHTML = `<div class="viewing"><div><b>지난 참가자 기록 보기 · ${esc(past.pid)}</b> <span class="small">${past.order === "MA" ? "직접 → AI" : "AI → 직접"} · 시작 ${esc(new Date(past.created).toLocaleString())} · ${isEnd(past) ? "완료" : "중간에 끝남 (" + esc(stepLabel(past)) + ")"}${exported(past) ? " · JSON 받음" : ""}</span></div>
        <span class="row" style="gap:6px"><button class="btn ghost sm" id="pastiv">${esc(past.pid)} 인터뷰 →</button><button class="btn sm" id="backcur">${S ? `현재 참가자(${esc(S.pid)})로 돌아가기` : "닫기"}</button></span></div>
        <div class="card"><h2 style="margin:0 0 6px">인터뷰 메모</h2>${memo ? `<div class="small evlog">${memo}</div>` : '<p class="small muted" style="margin:0">메모 없음</p>'}
        <p class="small muted" style="margin:8px 0 0">AI 묶음 순서: ${esc((past.orders && past.orders.ai || []).join(" → "))}</p></div>`;
      $("backcur").onclick = () => { viewSid = null; update(); window.scrollTo(0, 0); };
      $("pastiv").onclick = () => setView("iv");
    } else {
      const pct = Math.round((S.step / (S.steps.length - 1)) * 100);
      $("prog").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><b class="now">지금: ${esc(stepLabel(S))}</b>
        <span class="muted small" id="elapsed"></span></div>
        <div class="pbar"><div style="width:${pct}%"></div></div>
        <div class="row jump"><button class="btn ghost sm" id="jprev" ${S.step === 0 ? "disabled" : ""}>◀ 이전 단계로${S.step > 0 ? ` <span class="muted">(${esc(stepLabel(S, S.steps[S.step - 1]))})</span>` : ""}</button>
          <button class="btn ghost sm" id="jnext" ${isEnd(S) ? "disabled" : ""}>다음 단계로${!isEnd(S) ? ` <span class="muted">(${esc(stepLabel(S, S.steps[S.step + 1]))})</span>` : ""} ▶</button>
          <span class="small muted">참가자 화면이 바로 바뀝니다 (강제 이동)</span>
          <button class="btn ${isEnd(S) ? "" : "ghost "}sm iv-go" id="jiv" title="${esc(S.pid)} 인터뷰 화면으로">인터뷰 <span class="iv-arrow">→</span></button></div>
        ${isEnd(S) ? (STORE && STORE.configured() ? `<p class="ok" style="margin:8px 0 0">완료 · 기록은 팀 기록에 자동 보관됩니다(인터뷰 메모도 입력하는 대로 보관). 오른쪽 '인터뷰'를 눌러 인터뷰를 진행하세요.</p>` : `<p class="warn" style="margin:8px 0 0">완료 · 왼쪽 '이 브라우저에 보관된 기록'의 JSON 버튼으로 저장하세요. 인터뷰 메모까지 담으려면 인터뷰 뒤에 내려받으세요.</p>`) : ""}</div>`;
      renderElapsed();
      $("jprev").onclick = () => jump(-1);
      $("jnext").onclick = () => jump(1);
      $("jiv").onclick = () => setView("iv");
    }
    const rows = R.trials.map((t) => ({ t, q: quickScore(t) }));
    const main = rows.filter((r) => r.t.block !== "practice");
    const avg = (xs) => (xs.length ? (xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    const f1 = (v, d = 1) => (v === null ? "–" : v.toFixed(d));
    const by = (c) => main.filter((r) => (c === "AI" ? r.t.mode === "ai" : r.t.cond === c));
    const inj = (c) => by(c).reduce((a, r) => a + r.q.fixed + r.q.missed, 0), fixed = (c) => by(c).reduce((a, r) => a + r.q.fixed, 0);
    $("sum").innerHTML = `<div class="stats">${[["직접 입력", "manual"], ["AI 전체", "AI"], ["AI 오류0", "A0"], ["AI 오류3", "A3"], ["AI 오류5", "A5"]].map(([lab, c]) => {
      const rs = by(c);
      return `<div class="stat"><div class="small muted">${lab} · ${rs.length}편</div><div class="big">${f1(avg(rs.map((r) => r.t.duration_ms / 1000)))}<span class="small">초</span></div>
        <div class="small">틀린 칸 평균 ${f1(avg(rs.map((r) => r.q.wrong.length)), 2)}${c === "A3" || c === "A5" ? ` · 오류 고침 ${fixed(c)}/${inj(c)}` : ""}</div></div>`;
    }).join("")}</div>`;
    $("trials").innerHTML = rows.length ? `<table class="mini log"><tr><th>#</th><th>블록</th><th>논문</th><th>조건</th><th>시간(초)</th><th>틀린 칸 (대략)</th><th>AI 오류 고침</th><th>새로 만든 오류</th><th>붙여넣기</th><th>복사</th><th>제출</th></tr>${rows.map(({ t, q }, i) =>
      `<tr class="pick ${t.block === "practice" ? "prac" : ""} ${i === rows.length - 1 ? "new" : ""}" data-ti="${i}" title="눌러서 입력 칸 보기"><td>${i + 1}</td><td>${t.block === "practice" ? "연습" : `${t.block_no}. ${blockName(t.block)}`} ${t.trial_no}</td><td>${esc(t.paper_id)}</td><td>${COND[t.cond] || t.cond}</td>
      <td>${(t.duration_ms / 1000).toFixed(1)}</td><td>${q.wrong.length}${q.wrong.length ? ` <span class="small muted">(${q.wrong.map((f) => FNAME[f]).join(", ")})</span>` : ""}</td>
      <td>${t.mode === "ai" ? `${q.fixed}/${q.fixed + q.missed}` : ""}</td><td>${t.mode === "ai" ? q.introduced : ""}</td>
      <td>${Object.values(t.pastes || {}).reduce((a, b) => a + b, 0)}</td><td>${t.copies || 0}</td><td class="small">${esc(new Date(t.t_submit).toLocaleTimeString())}</td></tr>`).join("")}</table>` : `<p class="muted small">아직 제출한 논문이 없습니다.</p>`;
    $("trials").querySelectorAll("tr[data-ti]").forEach((tr) => (tr.onclick = () => showTrial(R, +tr.dataset.ti)));
    $("surveys").innerHTML = R.surveys.length ? `<table class="mini log"><tr><th>설문</th><th>응답</th><th>소요</th></tr>${R.surveys.map((s) =>
      `<tr><td>${s.section === "POST" ? `${s.block_no}번째 묶음 후 (${blockName(s.block)})` : s.section === "PRE" ? "사전" : `마지막 ${s.part || ""}`}</td>
      <td class="small">${Object.entries(s.answers).map(([k, v]) => `<b>${esc(k)}</b> ${esc(Array.isArray(v) ? v.join(", ") : v)}`).join(" · ")}</td><td class="small">${Math.round(s.duration_ms / 1000)}초</td></tr>`).join("")}</table>` : `<p class="muted small">아직 없습니다.</p>`;
    const ev = [...R.events.map((e) => ({ t: e.t, x: e.e === "researcher_jump" ? `연구자가 단계 이동 (${e.to > e.from ? "다음" : "이전"}): ${e.from_label} → ${e.to_label}` : { created: "세션 시작", participant_screen_loaded: "참가자 화면 다시 열림(새로고침)" }[e.e] || e.e })),
      ...R.trials.map((t) => ({ t: t.t_submit, x: `논문 제출 · ${t.paper_id} (${COND[t.cond]}) ${(t.duration_ms / 1000).toFixed(1)}초` })),
      ...R.surveys.map((s) => ({ t: s.t_submit, x: `설문 제출 · ${s.section}${s.part ? " " + s.part : ""}` }))].sort((a, b) => (a.t < b.t ? 1 : -1)).slice(0, 40);
    $("events").innerHTML = `<div class="evlog">${ev.map((e) => `<div><span class="muted">${esc(new Date(e.t).toLocaleTimeString())}</span> ${esc(e.x)}</div>`).join("")}</div>`;
  }
  // 논문별 기록 한 줄을 누르면: 참가자가 본 입력 칸 모양 그대로, 칸마다 맞음/틀림과 정답·AI 값을 보여 줌
  const SPAN = { year: 2, volume: 2, pages: 2, doi: 4, issn: 2 };
  function showTrial(R, i) {
    const t = R.trials[i]; if (!t) return;
    const q = quickScore(t), wrong = new Set(q.wrong), inj = new Set(t.injected_fields || []);
    const p = window.TJ.byId[t.paper_id] || {};
    const key = t.key || p.key || {};
    const ai = t.mode === "ai";
    const verdict = (f) => {
      const ok = !wrong.has(f), val = (t.values || {})[f] ?? "", pre = ai ? (t.prefill || {})[f] : null, edited = ai && val !== pre;
      if (!ai) return { ok, tag: ok ? "맞음" : "틀림" };
      if (inj.has(f)) return { ok, tag: ok ? "AI 오류 고침" : edited ? "AI 오류를 고쳤지만 틀림" : "AI 오류 놓침" };
      return { ok, tag: ok ? (edited ? "고쳐 씀 · 맞음" : "AI 값 그대로 · 맞음") : "새로 만든 오류" };
    };
    const cell = (f, ko, en) => {
      const v = verdict(f), val = (t.values || {})[f] ?? "", pre = ai ? (t.prefill || {})[f] : null;
      const meta = [`입력 ${(t.inputs || {})[f] || 0}회`, `붙여넣기 ${(t.pastes || {})[f] || 0}회`, `머문 시간 ${(((t.focus_ms || {})[f] || 0) / 1000).toFixed(1)}초`].join(" · ");
      return `<div class="f tm-f ${v.ok ? "ok" : "no"} ${inj.has(f) ? "inj" : ""} s-${SPAN[f] || 6}"><label>${esc(ko)} <span class="en">${esc(en)}</span></label>
        ${f === "title" ? `<textarea rows="3" readonly>${esc(val)}</textarea>` : `<input type="text" readonly value="${esc(val)}" title="${esc(val)}">`}
        <div class="tm-v"><b>${v.ok ? "✓" : "✗"} ${esc(v.tag)}</b>${val === "" ? " <span class='muted'>(빈 칸)</span>" : ""}</div>
        ${!v.ok ? `<div class="tm-k">정답: ${esc(key[f] ?? "")}</div>` : ""}
        ${ai && (inj.has(f) || val !== pre) ? `<div class="tm-a">AI가 채운 값: ${esc(pre ?? "")}${inj.has(f) ? " <span class='pill bad'>넣은 오류</span>" : ""}</div>` : ""}
        <div class="tm-m">${meta}</div></div>`;
    };
    $("tm-head").innerHTML = `<b>${esc(R.pid)} · ${t.block === "practice" ? "연습" : `${t.block_no}. ${esc(blockName(t.block))}`} ${t.trial_no} · ${esc(t.paper_id)} (${COND[t.cond] || esc(t.cond)})</b>
      <span class="small">시간 ${(t.duration_ms / 1000).toFixed(1)}초 · <b class="${q.wrong.length ? "warn" : "ok"}">틀린 칸 ${q.wrong.length}/10</b>${ai ? ` · AI 오류 고침 ${q.fixed}/${q.fixed + q.missed} · 새로 만든 오류 ${q.introduced}` : ""} · 붙여넣기 ${Object.values(t.pastes || {}).reduce((a, b) => a + b, 0)} · 복사 ${t.copies || 0}</span>
      <span class="small muted">◀ ▶ 키로 앞뒤 논문</span>`;
    $("tm-body").innerHTML = `<div class="tm-img">${p.image ? `<img src="${esc(p.image)}" alt="${esc(t.paper_id)} 첫 페이지">` : ""}</div>
      <div class="tm-form"><div class="form-note">${ai ? '<span class="ai-tag">AI 자동 채우기</span> 참가자가 최종 제출한 값' : "직접 입력 · 참가자가 최종 제출한 값"} <span class="muted">(현장 확인용 대략 채점, 최종은 tools/score.py)</span></div>
        <div class="fgrid">${FIELDS.map(([k, ko, en]) => cell(k, ko, en)).join("")}</div></div>`;
    const m = $("tmodal"); m.classList.remove("hidden");
    const close = () => { m.classList.add("hidden"); document.removeEventListener("keydown", key2); };
    const key2 = (e) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight" && i < R.trials.length - 1) { close(); showTrial(R, i + 1); }
      else if (e.key === "ArrowLeft" && i > 0) { close(); showTrial(R, i - 1); }
    };
    document.addEventListener("keydown", key2);
    $("tm-x").onclick = close;
    m.onclick = (e) => { if (e.target === m) close(); };
  }
  // 관제에서 참가자 단계를 강제로 앞/뒤로 옮김. 참가자 화면은 storage 이벤트로 바로 그 단계를 다시 그린다
  async function jump(d) {
    const cur = get(KEYS.session) || S;
    if (!cur || cur.sid !== S.sid) return;
    const from = cur.step, to = from + d;
    if (to < 0 || to > cur.steps.length - 1) return;
    const st = cur.steps[from];
    const unsent = st.t === "trial" || st.t === "survey";
    const msg = d > 0
      ? `'${stepLabel(cur, st)}' → '${stepLabel(cur, cur.steps[to])}'로 넘깁니다.` + (unsent ? " 참가자가 지금 화면에서 제출하지 않은 입력은 저장되지 않습니다(이 논문·설문 기록 없음)." : "")
      : `'${stepLabel(cur, st)}' → '${stepLabel(cur, cur.steps[to])}'로 되돌립니다.` + (["trial", "survey"].includes(cur.steps[to].t) ? " 그 단계를 다시 제출하면 새 기록이 앞선 기록을 대신합니다(앞선 기록은 JSON의 redone에 남음)." : "");
    if (!(await modal(msg, d > 0 ? "다음 단계로" : "이전 단계로"))) return;
    if (NET) { // 다른 컴퓨터: 명령만 보내고, 참가자 화면이 옮긴 뒤 보내 주는 기록으로 확인
      if (!S || S.sid !== cur.sid) return;
      if (S.step !== from) { await modal(`그 사이 참가자가 '${stepLabel(S)}'로 넘어가서 옮기지 않았습니다. 다시 눌러 주세요.`, "확인", "닫기"); return; }
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      pendingJump = { id, to, at: Date.now() };
      try { await NET.set("cmd", { id, type: "jump", sid: S.sid, from, to, t: iso() }); }
      catch(e) { pendingJump = null; await modal("단계 이동 명령을 보내지 못했습니다: " + e.message, "확인", "닫기"); }
      update(); return;
    }
    const s2 = get(KEYS.session);
    if (!s2 || s2.sid !== cur.sid) return;
    if (s2.step !== from) { await modal(`그 사이 참가자가 '${stepLabel(s2)}'로 넘어가서 옮기지 않았습니다. 다시 눌러 주세요.`, "확인", "닫기"); S = s2; update(); return; }
    s2.step = to; s2.step_t = iso();
    s2.events.push({ t: iso(), e: "researcher_jump", from, to, from_label: stepLabel(s2, s2.steps[from]), to_label: stepLabel(s2, s2.steps[to]) });
    S = s2; put(KEYS.session, S); update();
  }
  function renderElapsed() {
    const el = $("elapsed");
    if (!el || !S) return;
    const since = S.step_t ? Math.round((Date.now() - Date.parse(S.step_t)) / 1000) : null;
    el.textContent = `${S.step + 1} / ${S.steps.length} 단계` + (since !== null && !isEnd(S) ? ` · 이 단계 ${Math.floor(since / 60)}분 ${since % 60}초째` : "");
  }

  const IV = () => { // 인터뷰·기록이 보여 주는 참가자: 보관된 기록에서 고른 지난 참가자, 아니면 현재 참가자
    const past = viewSid && (!S || viewSid !== S.sid) ? get(KEYS.archive, {})[viewSid] || null : null;
    return past || S;
  };
  const stampDay = (t) => { const d = new Date(t); return `${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())}`; };
  // ---------- 인터뷰 페이지
  const notesAll = () => get(KEYS.notes, {});
  function myNotes() {
    const n = notesOf(IV());
    return n ? JSON.parse(JSON.stringify(n)) : { pid: IV().pid, timer_start: null, timer_end: null, q: {}, debrief_read: false, memo: "" };
  }
  // 메모는 이 브라우저에 바로 저장하고, 이 브라우저가 진행한 기록이면 팀 기록에도 올린다(입력 중엔 잠깐 모았다가, 저장 버튼은 바로).
  // 그래서 시크릿 창을 닫거나 다른 컴퓨터에서 열어도 메모가 남는다. 다른 컴퓨터가 올린 기록은 덮어쓰지 않는다(규칙상 불가).
  const ivUpTimers = {};
  const ivForeign = (sid) => !!(STORE && STORE.isForeign(sid));
  function ivUpload(sid, now) {
    if (!STORE || !STORE.configured() || ivForeign(sid)) return;
    clearTimeout(ivUpTimers[sid]);
    ivUpTimers[sid] = setTimeout(() => {
      delete ivUpTimers[sid];
      const s = S && S.sid === sid ? S : get(KEYS.archive, {})[sid];
      if (s) Promise.resolve(STORE.upload(exportPayload(s))).then(() => { if (view === "iv" && IV() && IV().sid === sid) renderIvSide(); });
    }, now ? 0 : 1500);
  }
  function saveNotes(n, now) { const sid = IV().sid, all = notesAll(); n.updated = iso(); all[sid] = n; put(KEYS.notes, all); ivUpload(sid, now); }
  function renderInterview(force) {
    if (!force && ivSid === (IV() ? IV().sid : null)) { renderIvSide(); return; }
    ivSid = IV() ? IV().sid : null;
    const n = IV() ? myNotes() : null;
    const dis = IV() ? "" : "disabled";
    const R = IV(), past = R && (!S || R.sid !== S.sid);
    const all = get(KEYS.archive, {}); if (S) all[S.sid] = S;
    const list = Object.values(all).sort((x, y) => (x.created < y.created ? 1 : -1));
    const lab = (s) => `${s.pid} · ${stampDay(s.created)} ${hm(s.created)} · ${isEnd(s) ? "완료" : "진행중"}${S && s.sid === S.sid ? " (현재)" : ""}`;
    $("iv-qs").innerHTML = `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">인터뷰 ${R ? `· ${esc(R.pid)}` : ""} <span class="muted small">(5~7분, 녹음)</span></h2>
        ${list.length ? `<label class="row small" style="gap:6px">참가자 <select id="ivpick" style="width:auto">${list.map((s) => `<option value="${esc(s.sid)}" ${R && s.sid === R.sid ? "selected" : ""}>${esc(lab(s))}</option>`).join("")}</select></label>` : ""}</div>
      ${past ? `<div class="viewing" style="margin:10px 0 0"><span class="small"><b>지난 참가자 인터뷰 보기</b> · ${ivForeign(R.sid) ? "다른 컴퓨터가 진행한 기록이라 여기서 고친 메모는 이 브라우저에만 남습니다. 파일로 남기려면 오른쪽 버튼을 누르세요." : `여기서 고친 메모는 ${esc(R.pid)} 기록과 팀 기록에 저장됩니다.`}</span>
        <span class="row" style="gap:6px"><button class="btn ghost sm" id="ivdl">${esc(R.pid)} JSON 내려받기${exported(R) ? " ✓" : ""}</button>${S ? `<button class="btn sm" id="ivcur">현재 참가자(${esc(S.pid)})로</button>` : ""}</span></div>` : ""}
      <p class="small muted" style="margin:0">참가자가 이미 말한 내용은 꼬리 질문으로 다시 묻지 않습니다. 꼬리 질문(↳)은 적힌 조건이 맞을 때만 씁니다. 메모는 자동 저장되고 JSON에 함께 들어갑니다.</p>
      ${R ? "" : `<p class="warn" style="margin:8px 0 0">진행 중인 참가자가 없습니다. 지난 참가자를 보려면 위 목록에서 고르세요.</p>`}</div>`
      + (SV.interview || []).map((q) => {
        const qn = (n && n.q[q.id]) || {};
        return `<div class="card ivq${qn.asked ? " asked" : ""}" id="ivc_${q.id}">
          <div class="row" style="justify-content:space-between;align-items:flex-start"><h3>${esc(q.id)}. ${esc(q.question_ko)}</h3>
          <label class="chk"><input type="checkbox" data-q="${q.id}" class="ivask" ${qn.asked ? "checked" : ""} ${dis}> 물음</label></div>
          ${(q.probes || []).map((p) => `<p class="probe">↳ ${esc(p)}</p>`).join("")}
          ${q.purpose ? `<p class="small muted">목적: ${esc(q.purpose)}</p>` : ""}
          <textarea class="ivmemo" data-q="${q.id}" rows="3" placeholder="메모 (핵심 발언, 시간 표시 등)" ${dis}>${esc(qn.memo || "")}</textarea></div>`;
      }).join("")
      + `<div class="card"><h3>전체 메모</h3><textarea id="ivmemo_all" rows="3" ${dis}>${esc(n ? n.memo : "")}</textarea></div>
      <div class="card debrief"><div class="row" style="justify-content:space-between"><h3>디브리핑 (인터뷰 뒤에 읽기)</h3>
        <label class="chk"><input type="checkbox" id="ivdeb" ${n && n.debrief_read ? "checked" : ""} ${dis}> 읽음</label></div>
        <p>${esc(SV.debrief_ko || "")}</p></div>`;
    if ($("ivpick")) $("ivpick").onchange = (e) => { viewSid = S && e.target.value === S.sid ? null : e.target.value; update(); renderInterview(true); };
    if ($("ivdl")) $("ivdl").onclick = () => { exportData(R); update(); renderInterview(true); };
    if ($("ivcur")) $("ivcur").onclick = () => { viewSid = null; update(); renderInterview(true); };
    if (IV()) {
      document.querySelectorAll(".ivask").forEach((c) => (c.onchange = () => {
        const m = myNotes(); m.q[c.dataset.q] = { ...(m.q[c.dataset.q] || {}), asked: c.checked, asked_at: c.checked ? iso() : null }; saveNotes(m);
        $("ivc_" + c.dataset.q).classList.toggle("asked", c.checked); renderIvSide();
      }));
      document.querySelectorAll(".ivmemo").forEach((t) => (t.oninput = () => { const m = myNotes(); m.q[t.dataset.q] = { ...(m.q[t.dataset.q] || {}), memo: t.value }; saveNotes(m); }));
      $("ivmemo_all").oninput = () => { const m = myNotes(); m.memo = $("ivmemo_all").value; saveNotes(m); };
      $("ivdeb").onchange = () => { const m = myNotes(); m.debrief_read = $("ivdeb").checked; m.debrief_at = $("ivdeb").checked ? iso() : null; saveNotes(m); };
    }
    renderIvSide();
  }
  function realMatch() { // 이 참가자가 받은 AI 값 기준 (없으면 지금 설정 기준)
    const ps = IV() && IV().design ? IV().design.papers.filter((p) => ["A0", "A3", "A5"].includes(p.cond)) : null;
    if (!ps) return window.TJ.aiMatch().pct;
    const tot = ps.length * FIELDS.length, bad = ps.reduce((a, p) => a + (p.errors || []).length, 0);
    return tot ? Math.round((100 * (tot - bad)) / tot) : 0;
  }
  function timerText(n) {
    const sec = n.timer_start ? Math.round(((n.timer_end ? Date.parse(n.timer_end) : Date.now()) - Date.parse(n.timer_start)) / 1000) : 0;
    return `${p2(Math.floor(sec / 60))}:${p2(sec % 60)}`;
  }
  function ivTeamLine(sid) { // 메모가 팀 기록에 들어갔는지
    if (!STORE || !STORE.configured()) return `<p class="small muted" style="margin:8px 0 0">입력하는 동안 이 브라우저에 자동 저장됩니다. 파일로 남기려면 왼쪽 보관 기록의 JSON 버튼을 누르세요(메모 포함).</p>`;
    if (ivForeign(sid)) return `<p class="small warn" style="margin:8px 0 0">다른 컴퓨터가 진행한 기록입니다. 여기서 고친 메모는 이 브라우저에만 남고 팀 기록에는 올라가지 않습니다. 남기려면 노란 띠의 'JSON 내려받기'를 누르세요.</p>`;
    const busy = STORE.state.busy[sid] || ivUpTimers[sid], err = STORE.state.error[sid], at = STORE.uploadedAt(sid);
    return `<p class="small ${err ? "warn" : busy ? "muted" : at ? "ok" : "muted"}" style="margin:8px 0 0">${err ? "팀 기록에 올리지 못했습니다 (" + esc(err) + "). 인터넷 연결을 확인하고 '인터뷰 메모 저장'을 다시 누르세요." : busy ? "팀 기록에 올리는 중…" : at ? "입력한 메모는 팀 기록에 자동 보관됩니다 · 마지막 반영 " + esc(hm(at)) : "입력한 메모는 이 브라우저와 팀 기록에 자동 보관됩니다."}</p>`;
  }
  function renderIvSide() {
    if (!IV()) { $("iv-side").innerHTML = ""; return; }
    const n = myNotes();
    const run = n.timer_start && !n.timer_end;
    const asked = (SV.interview || []).filter((q) => (n.q[q.id] || {}).asked).length;
    // 인터뷰 참고: 참가자 응답과 실제 기록 비교 (연구자만 봄)
    const ans = Object.assign({}, ...IV().surveys.filter((s) => s.section !== "POST").map((s) => s.answers));
    const post = (b) => (IV().surveys.find((s) => s.section === "POST" && s.block === b) || {}).answers;
    const tlx = (a) => { if (!a) return "–"; const v = Object.entries(a).filter(([k]) => k.startsWith("TLX")).map(([, x]) => x); return v.length ? (v.reduce((p, c) => p + c, 0) / v.length).toFixed(1) : "–"; };
    const main = IV().trials.filter((t) => t.block !== "practice");
    const acc = (mode) => { const ts = main.filter((t) => t.mode === mode); if (!ts.length) return null; return Math.round(100 * ts.reduce((a, t) => a + 10 - quickScore(t).wrong.length, 0) / (ts.length * 10)); };
    const sec2 = (mode) => { const ts = main.filter((t) => t.mode === mode); return ts.length ? (ts.reduce((a, t) => a + t.duration_ms, 0) / ts.length / 1000).toFixed(1) + "초" : "–"; };
    const pastes = (mode) => main.filter((t) => t.mode === mode).reduce((a, t) => a + Object.values(t.pastes || {}).reduce((x, y) => x + y, 0), 0);
    const v = (k, suf = "") => (ans[k] === undefined || ans[k] === null ? "–" : esc(Array.isArray(ans[k]) ? ans[k].join(", ") : ans[k]) + suf);
    const am = acc("manual"), aa = acc("ai");
    $("iv-side").innerHTML = `<div class="card"><h2>인터뷰 시간</h2><div class="big timer">${timerText(n)}</div>
        <div class="row"><button class="btn sm" id="tstart">${run ? "멈춤" : n.timer_start ? "다시 시작" : "시작"}</button><span class="small muted">질문 ${asked}/${(SV.interview || []).length} 물음${n.debrief_read ? " · 디브리핑 읽음" : ""}</span></div></div>
      <div class="card"><div class="row" style="justify-content:space-between"><button class="btn" id="ivsave">인터뷰 메모 저장</button>
        <span class="small ${n.saved_at ? "ok" : "muted"}" id="ivsaved">${n.saved_at ? "저장됨 " + esc(hm(n.saved_at)) : "아직 저장 버튼을 누르지 않음"}</span></div>
        ${ivTeamLine(IV().sid)}</div>
      <div class="card"><h2>인터뷰 참고 <span class="small muted">(연구자만)</span></h2><table class="mini">
        <tr><th></th><th>직접 입력</th><th>AI 자동 채우기</th></tr>
        <tr><td>평균 시간</td><td>${sec2("manual")}</td><td>${sec2("ai")}</td></tr>
        <tr><td>실제 정확도</td><td>${am === null ? "–" : am + "%"}</td><td>${aa === null ? "–" : aa + "%"}</td></tr>
        <tr><td>자기추정 정확도</td><td>${v("FINAL2", "%")}</td><td>${v("FINAL3", "%")}</td></tr>
        <tr><td>Raw TLX</td><td>${tlx(post("manual"))}</td><td>${tlx(post("ai"))}</td></tr>
        <tr><td>붙여넣기</td><td>${pastes("manual")}회</td><td>${pastes("ai")}회</td></tr></table>
        <p class="small" style="margin:10px 0 0">선호 FINAL1: <b>${v("FINAL1")}</b> <span class="muted">(1 직접 ↔ 7 AI, 4 같음)</span><br>
        AI 초깃값 신뢰 FINAL4: <b>${v("FINAL4")}</b> · 일치율 추정 FINAL5: <b>${v("FINAL5", "%")}</b> <span class="muted">(실제 ${realMatch()}%)</span><br>
        전수 대조한 편수 FINAL6: <b>${v("FINAL6")}</b><br>끝까지 대조 안 한 칸 FINAL7: <b>${v("FINAL7")}</b></p></div>`;
    $("tstart").onclick = () => {
      const m = myNotes();
      if (m.timer_start && !m.timer_end) m.timer_end = iso();
      else if (m.timer_end) { m.timer_start = new Date(Date.now() - (Date.parse(m.timer_end) - Date.parse(m.timer_start))).toISOString(); m.timer_end = null; }
      else m.timer_start = iso();
      saveNotes(m); renderIvSide();
    };
    $("ivsave").onclick = () => {
      // 화면에 있는 값을 한 번 더 모두 모아 저장 (자동 저장이 놓친 것이 없게)
      const m = myNotes();
      document.querySelectorAll(".ivmemo").forEach((t) => { m.q[t.dataset.q] = { ...(m.q[t.dataset.q] || {}), memo: t.value }; });
      document.querySelectorAll(".ivask").forEach((c) => { const o = m.q[c.dataset.q] || {}; m.q[c.dataset.q] = { ...o, asked: c.checked, asked_at: c.checked ? o.asked_at || iso() : null }; });
      if ($("ivmemo_all")) m.memo = $("ivmemo_all").value;
      if ($("ivdeb")) { m.debrief_read = $("ivdeb").checked; m.debrief_at = m.debrief_read ? m.debrief_at || iso() : null; }
      m.saved_at = iso(); saveNotes(m, true); renderIvSide();
    };
  }

  function renderConn() {
    const p = NET ? lastPing : get(KEYS.ping);
    const alive = NET ? !!(p && Date.now() - lastPingAt < 6000) : p && Date.now() - p.t < 6000;
    const c = $("conn");
    if (NET && (NET.state.error || !NET.state.online)) { c.className = "conn off"; c.textContent = NET.state.error ? "원격 연결 안 됨" : NET.state.ever ? "인터넷 연결 끊김 · 다시 연결 중" : "원격 연결 중…"; return; }
    c.className = "conn " + (alive && !p.pending ? "on" : "off");
    c.textContent = alive ? (p.pending ? "참가자 화면 연결됨 · 기록 서버 전송 대기" : S && p.sid === S.sid ? "참가자 화면 연결됨" : S ? "참가자 화면 연결됨 (불러오는 중)" : "참가자 화면 연결됨 · 대기") : NET ? "참가자 화면 응답 없음 (꺼짐·인터넷 끊김)" : "참가자 화면 꺼짐";
  }
  function tick() {
    renderConn(); renderElapsed();
    if (pendingJump && Date.now() - pendingJump.at > 6000) { pendingJump = null; modal("참가자 화면이 6초 안에 응답하지 않아 단계를 옮겼는지 확인하지 못했습니다. 위쪽 연결 상태를 보고 다시 눌러 주세요.", "확인", "닫기"); }
    if (view === "iv" && IV()) { const n = myNotes(); if (n.timer_start && !n.timer_end) { const el = document.querySelector("#iv-side .timer"); if (el) el.textContent = timerText(n); } }
  }

  function update() {
    if ((S ? S.sid : null) !== shownSid) { shownSid = S ? S.sid : null; renderCtrl(); }
    if (S && isEnd(S)) archive(S); // 끝나면 브라우저에 백업 (JSON 내려받기는 버튼으로)
    if (S && isEnd(S) && STORE && STORE.configured() && !STORE.uploadedAt(S.sid) && !autoSent.has(S.sid)) { autoSent.add(S.sid); teamUpload(S); } // 끝나면 자동 보관
    renderTower(); renderBody(); renderArchive(); renderConn(); renderNet(); renderTeam();
    if (view === "iv") renderInterview(false);
    if (view === "ed" && window.TEAMJ_ED) window.TEAMJ_ED.lock();
  }
  window.addEventListener("storage", (e) => {
    if (e.key === KEYS.session) { S = get(KEYS.session); update(); }
    else if (e.key === KEYS.ping) renderConn();
    else if (e.key === KEYS.exported || e.key === KEYS.archive) update();
  });
  // ---------- 팀 기록: 참가자가 끝나면 팀 Firebase(records/)에 자동 보관. 설정 없음. 목록은 모든 연구자 화면에 보임
  function renderTeam() {
    const el = $("team"); if (!el || !STORE || !STORE.configured()) { if (el) el.innerHTML = ""; return; }
    const st = STORE.state;
    const cur = !S ? "" : st.busy[S.sid] ? "보관 중…" : st.error[S.sid] ? `<span class="warn">보관하지 못함: ${esc(st.error[S.sid])}</span>` : STORE.uploadedAt(S.sid) ? `보관됨 ${hm(STORE.uploadedAt(S.sid))}` : "끝나면 자동으로 보관합니다";
    const busyOther = Object.keys(st.busy).filter((sid) => !S || sid !== S.sid).length;
    const failed = Object.keys(st.error).filter((sid) => !S || sid !== S.sid);
    const list = st.list || [];
    const day = (t) => { if (!t) return ""; const d = new Date(t); return isNaN(d) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${hm(t)}`; };
    el.innerHTML = `<div class="card"><h2>팀 기록 <span class="small muted">자동 보관 · ${list.length}명</span></h2>
      ${S ? `<p class="small" style="margin:0 0 6px">현재 ${esc(S.pid)}: ${cur}${st.error[S.sid] ? ' <button class="btn ghost sm" id="ts-retry">다시 보관</button>' : ""}</p>` : ""}
      ${busyOther ? `<p class="small muted">지난 기록 ${busyOther}개 보관 중…</p>` : ""}
      ${failed.length ? `<p class="small warn">보관하지 못한 기록 ${failed.length}개 · 인터넷 연결을 확인하고 <button class="btn ghost sm" id="ts-retry-all">다시 보관</button></p>` : ""}
      ${st.listError ? `<p class="small warn">목록을 불러오지 못했습니다: ${esc(st.listError)}</p>` : ""}
      ${list.length ? `<table class="mini arch">${list.map((m) => `<tr class="pick${opening === m.key ? " sel" : ""}" data-team="${esc(m.key)}" title="눌러서 이 참가자 기록 보기${STORE.unlocked() ? "" : " (처음 한 번 비밀번호)"}"><td><b>${esc(m.pid)}</b>${m.mine ? '<div class="small muted">이 브라우저</div>' : ""}</td><td class="small">${day(m.created)}</td><td>${m.done ? '<span class="pill done">완료</span>' : '<span class="pill live">중단</span>'}</td></tr>`).join("")}</table>` : `<p class="small muted">${st.loading ? "불러오는 중…" : "아직 보관된 기록이 없습니다."}</p>`}
      <p class="small muted">모든 연구자 컴퓨터의 기록이 여기 모입니다. 줄을 누르면 오른쪽에 기록이 보입니다.</p>
      <p class="small" style="margin:6px 0 0">${STORE.unlocked() ? `🔓 이 컴퓨터에서 열림 · ${list.length ? '<button class="btn ghost sm" id="ts-all" title="테스트 기록까지 모두 한 파일로 (split_records.py용)">모든 기록 한 파일로</button> ' : ""}<button class="btn ghost sm" id="ts-lock">이 컴퓨터 잠그기</button>` : "🔒 잠김 · 처음 한 번 비밀번호를 넣으면 이 컴퓨터는 기억합니다"}</p></div>`;
    el.querySelectorAll("tr[data-team]").forEach((tr) => (tr.onclick = () => openTeam(list.find((m) => m.key === tr.dataset.team))));
    if ($("ts-lock")) $("ts-lock").onclick = async () => { if (await modal("이 컴퓨터가 기억한 팀 기록 비밀번호를 지웁니다. 다시 열려면 비밀번호를 넣어야 합니다. (이미 열어 본 기록은 '이 브라우저에 보관된 기록'에 남습니다.)", "잠그기")) STORE.lock(); };
    if ($("ts-all")) $("ts-all").onclick = downloadTeam;
    if ($("ts-retry")) $("ts-retry").onclick = () => teamUpload(S);
    if ($("ts-retry-all")) $("ts-retry-all").onclick = () => failed.forEach((sid) => { const s = get(KEYS.archive, {})[sid]; if (s) teamUpload(s); });
  }
  let opening = null;
  const teamKey = (sid) => String(sid).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
  function askPassword() { // 비밀번호 팝업. 맞으면 true, 취소하면 false
    return new Promise((res) => {
      const m = $("pwmodal"), inp = $("pw-in"), err = $("pw-err"), yes = $("pw-yes");
      inp.value = ""; err.textContent = ""; m.classList.remove("hidden"); setTimeout(() => inp.focus(), 0);
      const done = (v) => { m.classList.add("hidden"); document.removeEventListener("keydown", onKey); res(v); };
      const tryIt = async () => {
        if (!inp.value) { err.textContent = "비밀번호를 넣어 주세요."; return; }
        yes.disabled = true; err.textContent = "확인 중…";
        const ok = await STORE.unlock(inp.value).catch(() => false);
        yes.disabled = false;
        if (ok) done(true); else { err.textContent = "비밀번호가 맞지 않습니다."; inp.select(); }
      };
      const onKey = (e) => { if (e.key === "Escape") done(false); else if (e.key === "Enter" && !yes.disabled) tryIt(); };
      document.addEventListener("keydown", onKey);
      yes.onclick = tryIt; $("pw-no").onclick = () => done(false);
      m.onclick = (e) => { if (e.target === m) done(false); };
    });
  }
  async function openTeam(m) { // 팀 기록 한 줄 → 오른쪽에 그 참가자 기록
    if (!m || opening) return;
    const all = get(KEYS.archive, {}); if (S) all[S.sid] = S;
    let s = m.mine ? Object.values(all).find((x) => teamKey(x.sid) === m.key) : null; // 이 브라우저 것은 여기 있는 최신본
    if (!s) {
      if (!STORE.unlocked() && !(await askPassword())) return;
      opening = m.key; renderTeam();
      try { s = await STORE.fetchRecord(m.key); }
      catch (e) { opening = null; renderTeam(); await modal("기록을 열지 못했습니다: " + e.message, "확인", "닫기"); return; }
      opening = null;
      const mine = all[s.sid]; if (!mine || STORE.isForeign(s.sid)) archive(s); // 받아 온 기록은 이 브라우저 목록에도 둔다
    }
    viewSid = S && s.sid === S.sid ? null : s.sid;
    if (view !== "ctrl") setView("ctrl");
    shownSid = undefined; ivSid = undefined; update(); window.scrollTo(0, 0);
  }
  async function downloadTeam() {
    const list = STORE.state.list || [], out = {}, bad = [];
    if (!STORE.unlocked() && !(await askPassword())) return;
    const b = $("ts-all"); if (b) { b.disabled = true; b.textContent = "내려받는 중…"; }
    for (const m of list) { try { const s = await STORE.fetchRecord(m.key); out[s.sid] = s; } catch (e) { bad.push(m.pid + ": " + e.message); } }
    const d = new Date(), z = (n) => String(n).padStart(2, "0");
    download(`teamj_team_records_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.json`, JSON.stringify(out, null, 1));
    renderTeam();
    if (bad.length) await modal(`${Object.keys(out).length}명은 내려받았고, ${bad.length}명은 열지 못했습니다: ${bad.join(" / ")}`, "확인", "닫기");
  }
  // ---------- 전체 데이터 내려받기: P01~P16 중 완료된 참가자 → '전체 데이터' 폴더에 P01.json … (테스트·중단 기록은 뺌)
  const ALL_MAX = 16, ALL_DIR = "전체 데이터";
  const allPid = (pid) => { const m = /^P(\d{2})$/i.exec(String(pid || "").trim()); return m && +m[1] >= 1 && +m[1] <= ALL_MAX ? "P" + m[1] : null; };
  async function downloadAll() {
    if (allBusy) return;
    const team = !!(STORE && STORE.configured());
    // 후보: 팀 기록(모든 연구자 컴퓨터). Firebase가 없으면 이 브라우저 보관 기록
    const cands = team ? (STORE.state.list || []).map((m) => ({ pid: m.pid, created: m.created || "", done: !!m.done, key: m.key }))
      : Object.values(get(KEYS.archive, {})).map((x) => ({ pid: x.pid, created: x.created || "", done: !!isEnd(x), rec: x }));
    if (team && STORE.state.loading) { await modal("팀 기록 목록을 불러오는 중입니다. 잠시 뒤 다시 눌러 주세요.", "확인", "닫기"); return; }
    const pick = {}, dup = {}, open = new Set(); let other = 0;
    for (const c of cands) {
      const p = allPid(c.pid);
      if (!p) { other++; continue; }
      if (!c.done) { open.add(p); continue; }
      if (pick[p]) { dup[p] = (dup[p] || 1) + 1; if (c.created < pick[p].created) continue; } // 같은 번호가 둘 이상이면 가장 늦게 시작한 것
      pick[p] = c;
    }
    const pids = Object.keys(pick).sort();
    if (!pids.length) { await modal(`내려받을 기록이 없습니다. P01~P${ALL_MAX} 중 완료된 참가자가 아직 없습니다.`, "확인", "닫기"); return; }
    if (team && !STORE.unlocked() && !(await askPassword())) return;
    // 브라우저는 다운로드 폴더에 폴더를 직접 만들 수 없다(폴더 고르기 창도 다운로드·문서 폴더는 막음).
    // 그래서 '전체 데이터' 폴더를 담은 '전체 데이터.zip' 하나로 내려받는다. 압축을 풀면 전체 데이터/P01.json …
    allBusy = true; const b = $("dl"); b.disabled = true; b.textContent = "내려받는 중…";
    const files = [], bad = [];
    try {
      for (const p of pids) {
        b.textContent = `내려받는 중… ${files.length + bad.length + 1}/${pids.length}`;
        try { const s = team ? await STORE.fetchRecord(pick[p].key) : exportPayload(pick[p].rec); files.push({ name: p + ".json", text: JSON.stringify(s, null, 1) }); }
        catch (e) { bad.push(p + ": " + (e.message || e)); }
      }
      if (!files.length) throw new Error(bad.join(" / "));
      const enc = new TextEncoder();
      const a = document.createElement("a"); a.href = URL.createObjectURL(zipBlob(files.map((f) => ({ name: ALL_DIR + "/" + f.name, data: enc.encode(f.text) }))));
      a.download = ALL_DIR + ".zip"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      const got = files.map((f) => f.name.replace(".json", ""));
      const missing = []; for (let i = 1; i <= ALL_MAX; i++) { const p = "P" + String(i).padStart(2, "0"); if (!pick[p]) missing.push(p + (open.has(p) ? "(중단됨)" : "")); }
      const lines = [`다운로드 폴더에 '${ALL_DIR}.zip'으로 ${got.length}명을 저장했습니다.`, got.join(", "), "", `zip을 마우스 오른쪽 → '압축 풀기'를 누르면 '${ALL_DIR}' 폴더 안에 P01.json … 이 있습니다.`];
      if (missing.length) lines.push("", `빠진 번호: ${missing.join(", ")}`);
      if (Object.keys(dup).length) lines.push("", `같은 번호가 여러 개: ${Object.entries(dup).map(([p, n]) => `${p}(${n}개)`).join(", ")} → 가장 늦게 시작한 완료 기록을 넣었습니다.`);
      if (other) lines.push("", `테스트 등 P01~P${ALL_MAX}이 아닌 기록 ${other}개는 넣지 않았습니다.`);
      if (bad.length) lines.push("", `열지 못한 기록: ${bad.join(" / ")}`);
      await modal(lines.join("\n"), "확인", "닫기");
    } catch (e) { await modal("저장하지 못했습니다: " + (e.message || e), "확인", "닫기"); }
    finally { allBusy = false; renderTower(); }
  }
  function zipBlob(files) { // [{name, data: Uint8Array}] → 압축 없이 묶은 zip (한글 파일 이름: UTF-8 표시)
    const T = zipBlob.t || (zipBlob.t = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }));
    const crc = (d) => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = T[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const enc = new TextEncoder(), now = new Date(), parts = [], cen = []; let off = 0, csize = 0;
    const tm = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dt = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    for (const f of files) {
      const nm = enc.encode(f.name), c = crc(f.data), n = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, c, 4], [18, n, 4], [22, n, 4], [26, nm.length, 2], [28, 0, 2]].forEach(([o, v, z]) => (z === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
      parts.push(h.buffer, nm, f.data);
      const e = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, c, 4], [20, n, 4], [24, n, 4], [28, nm.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, z]) => (z === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true)));
      cen.push(e.buffer, nm); csize += 46 + nm.length; off += 30 + nm.length + n;
    }
    const end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, csize, 4], [16, off, 4]].forEach(([o, v, z]) => (z === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
    return new Blob([...parts, ...cen, end.buffer], { type: "application/zip" });
  }
  if (STORE && STORE.configured()) { // 지난번에 보관을 못 끝낸 기록이 있으면 다시 보냄
    STORE.onChange(renderTeam);
    STORE.pendingSids().forEach((sid) => { const s = S && S.sid === sid ? S : get(KEYS.archive, {})[sid]; if (s) teamUpload(s); });
  }

  // ---------- 다른 컴퓨터 연결 (방 코드)
  function renderNet() {
    const el = $("net"); if (!el) return;
    const T = window.TJNET;
    if (!NET) {
      el.innerHTML = `<div class="card net-card"><h2>참가자 화면 연결</h2><p class="small muted" style="margin:0 0 8px">지금은 <b>같은 컴퓨터</b>의 창 두 개로 연결됩니다.</p>
        <button class="btn ghost sm" id="mkroom">원격 연결로 전환</button>
        ${T && T.configured ? "" : `<p class="small muted" style="margin:8px 0 0">Firebase 설정이 필요합니다 — 원격_연결_설정.md</p>`}</div>`;
      $("mkroom").onclick = async () => {
        if (!T || !T.configured) { await modal("다른 컴퓨터와 연결하려면 먼저 Firebase 설정이 필요합니다. 폴더의 '원격_연결_설정.md'를 따라 app/firebase-config.js를 채워 주세요.", "확인", "닫기"); return; }
        if (S && !isEnd(S) && !(await modal("진행 중인 참가자가 있습니다. 방을 만들면 이 페이지를 새로 엽니다(진행 중 기록은 보관된 기록에 남음). 계속할까요?", "방 만들기"))) return;
        if (S) archive(S);
        location.href = T.url("researcher.html", null);
      };
      return;
    }
    const available = Object.entries(devices).filter(([uid,d])=>Date.now()-d.updated<45000);
    el.innerHTML = `<div class="card net-card"><h2>참가자 컴퓨터 연결</h2>
      ${deviceUid ? `<p><b>${esc(NET.deviceLabel(deviceUid))}</b>에 연결되어 있습니다.</p><p class="small muted">다음 참가자도 이 컴퓨터에서 이어서 진행합니다. 참가자 번호는 아래에서 연구자가 입력하세요.</p><button class="btn ghost sm" id="disconnect-device" ${S?'disabled':''}>컴퓨터 연결 해제</button>` : `<p class="small muted">참가자 컴퓨터에서 고정된 참가자 페이지를 열어 두세요. 화면에 표시된 이름을 아래에서 선택하면 됩니다.</p><div id="device-list">${available.length?available.map(([uid,d])=>`<div class="row" style="justify-content:space-between;margin:8px 0"><b>${esc(d.label)}</b><button class="btn sm" data-device="${esc(uid)}" ${pairing?'disabled':''}>이 컴퓨터 연결</button></div>`).join(''):'<p>대기 중인 참가자 컴퓨터가 없습니다.</p>'}</div>`}
      <p class="small muted">링크 전달·방 코드·참가자 측 번호 입력은 필요 없습니다.</p>
      ${NET.state.error?`<p class="warn">${esc(NET.state.error)}</p>`:''}</div>`;
    el.querySelectorAll('[data-device]').forEach(button=>button.onclick=async()=>{
      pairing=true;renderNet();
      try{await NET.pair(button.dataset.device);}
      catch(e){await modal('컴퓨터를 연결하지 못했습니다: '+e.message,'확인','닫기');}
      finally{pairing=false;renderNet();}
    });
    const disconnect=$('disconnect-device');
    if(disconnect)disconnect.onclick=async()=>{
      try{await NET.unpair();lastPing=null;renderConn();}
      catch(e){await modal(e.message,'확인','닫기');}
    };
  }

  if (NET) {
    NET.onState(() => { renderNet(); renderConn(); });
    NET.listDevices(d=>{devices=d;renderNet();});
    NET.watchDevice(uid=>{deviceUid=uid;renderNet();});
    NET.watch("ping", (p) => { lastPing = p; if (p) lastPingAt = Date.now(); renderConn(); });
    (async () => {
      try {
        if (!await NET.init()) return;
        const initial = await NET.get("start"), current = await NET.get("session");
        S = initial ? (current && current.sid === initial.sid ? current : initial) : null;
        put(KEYS.session, S); netRestored = true; shownSid = undefined; update();
      } catch(e) { await modal("기록 복원 실패: " + e.message, "확인", "닫기"); return; }
      NET.watch("session", (n) => { // 참가자 화면이 보낸 기록. 지금 참가자 것만 받음
      if (!n || !S || n.sid !== S.sid) return;
      S = n; put(KEYS.session, S);
      if (pendingJump && (n.cmd_done || []).includes(pendingJump.id)) {
        const pj = pendingJump; pendingJump = null;
        if (n.events.some((e) => e.e === "researcher_jump_ignored" && e.cmd === pj.id)) modal(`그 사이 참가자가 '${stepLabel(n)}'로 넘어가서 옮기지 않았습니다. 다시 눌러 주세요.`, "확인", "닫기");
      }
      update();
      });
    })();
  }
  renderNet();
  setInterval(tick, 1000);
  if(NET)setInterval(renderNet,10000);
  update();
  window.TEAMJ_R = { get state() { return S; }, get busy() { return !!(S && !isEnd(S)); }, refresh() { shownSid = undefined; ivSid = undefined; update(); } };
})();
