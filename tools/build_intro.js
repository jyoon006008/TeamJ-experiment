// 참가자 안내 슬라이드 (실험 전) — 13.333" x 7.5", px 좌표(1920x1080) → 144 px = 1 in
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.argv[3]);
// node tools/build_intro.js <출력.pptx> <pptx 스킬>/scripts/apply_theme.js images images  (pptxgenjs 필요)
const OUT = process.argv[2];
const SHOTS = process.argv[4];
const GUIDE = process.argv[5];
const P = (v) => v / 144;
const F = "Malgun Gothic";
const INK = "1A2233", BODY = "333B4A", MUTED = "6A7282", LINE = "D9DDE3", PANEL = "F4F6F9", ACCENT = "2557C7", AI = "F3F0FB", AILINE = "C9BFE8", AIINK = "5B45A8";
const THEME = { name: "Team J participant briefing", headFontFace: F, bodyFontFace: F,
  colors: { dk1: INK, lt1: "FFFFFF", dk2: BODY, lt2: PANEL, accent1: ACCENT, accent2: AIINK, accent3: AILINE, accent4: AI, accent5: MUTED, accent6: LINE, hlink: ACCENT, folHlink: MUTED } };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.title = "논문 정보 입력 실험 안내";
pres.author = "Team J";
pres.theme = { headFontFace: F, bodyFontFace: F };
pres.defineSlideMaster({
  title: "CONTENT", background: { color: "FFFFFF" },
  objects: [
    { line: { x: P(128), y: P(198), w: P(1664), h: 0, line: { color: INK, width: 1 } } },
    { text: { text: "논문 정보 입력 실험 · ID502 연구방법론 팀 J", options: { x: P(128), y: P(962), w: P(1200), h: P(40), fontFace: F, fontSize: 11, color: "8A919E", margin: 0, valign: "middle" } } },
    { placeholder: { options: { name: "title", type: "title", x: P(128), y: P(96), w: P(1664), h: P(84), fontFace: F, fontSize: 28, bold: true, color: INK, align: "left", valign: "bottom", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: P(1692), y: P(962), w: P(100), h: P(40), fontFace: F, fontSize: 11, color: "8A919E", align: "right", margin: 0 },
});
pres.defineSlideMaster({
  title: "COVER", background: { color: "FFFFFF" },
  objects: [{ placeholder: { options: { name: "title", type: "title", x: P(128), y: P(360), w: P(1500), h: P(140), fontFace: F, fontSize: 44, bold: true, color: INK, align: "left", valign: "top", margin: 0 }, text: "" } }],
});
const T = (s, text, x, y, w, h, o = {}) => s.addText(text, { x: P(x), y: P(y), w: P(w), h: P(h), fontFace: F, fontSize: 16, color: BODY, margin: 0, valign: "top", isTextBox: true, ...o });
const R = (s, x, y, w, h, fill, line, name) => s.addShape(pres.shapes.RECTANGLE, { x: P(x), y: P(y), w: P(w), h: P(h), fill: { color: fill }, line: line ? { color: line, width: 0.75 } : { type: "none" }, objectName: name });
const bullets = (items, after = 10) => items.map((it, i) => {
  const runs = Array.isArray(it) ? it : [{ text: it }];
  return runs.map((r, j) => ({ text: r.text, options: { ...(r.bold ? { bold: true, color: INK } : {}), ...(j === 0 ? { bullet: { indent: 20 }, paraSpaceAfter: after } : {}), ...(j === runs.length - 1 && i < items.length - 1 ? { breakLine: true } : {}) } }));
}).flat();
const add = (sec, m) => pres.addSlide({ masterName: m || "CONTENT", sectionTitle: sec });
const S1 = "안내", S2 = "진행 방법", S3 = "시작 전";

// 1 cover
pres.addSection({ title: S1 });
let s = add(S1, "COVER");
T(s, "연구 참여 안내", 128, 300, 800, 40, { fontSize: 14, color: MUTED });
s.addText("논문 정보 입력 실험", { placeholder: "title" });
s.addShape(pres.shapes.LINE, { x: P(128), y: P(540), w: P(640), h: 0, line: { color: INK, width: 1 } });
T(s, "ID502 연구방법론 · 팀 J (김동욱, 윤준우)", 128, 566, 1200, 44, { bold: true, color: INK });
T(s, "소요 시간 약 30분", 128, 616, 800, 40, { fontSize: 14, color: MUTED });
s.addNotes("참여해 주셔서 감사합니다. 시작하기 전에 몇 분 동안 오늘 하실 일을 설명드리겠습니다. 전체 약 30분 걸립니다.");

// 2 what you do
s = add(S1);
s.addText("오늘 하실 일", { placeholder: "title" });
T(s, "논문 첫 페이지를 보고, 서지 정보 10가지를 입력합니다.", 128, 250, 1664, 60, { fontSize: 24, color: INK });
T(s, "입력 방식은 두 가지이고, 방식마다 논문 9편씩 입력합니다.", 128, 320, 1664, 50, { fontSize: 18 });
[["직접 입력", "빈 칸에 정보를 직접 입력한 뒤 제출합니다.", "FFFFFF", LINE, INK],
 ["AI 자동 채우기", "AI가 채운 값을 확인하고, 필요하면 수정한 뒤 제출합니다.", AI, AILINE, AIINK]].forEach(([h, t, f, l, c], i) => {
  const x = 128 + i * 842;
  R(s, x, 430, 822, 300, f, l, `mode-${i}`);
  T(s, h, x + 40, 470, 740, 56, { fontSize: 24, bold: true, color: c });
  T(s, t, x + 40, 540, 740, 120, { fontSize: 18 });
});
T(s, "두 방식 모두 정확하게, 평소 작업하는 속도로 진행해 주세요.", 128, 790, 1664, 50, { fontSize: 18, bold: true, color: INK });
s.addNotes("오늘은 논문 첫 페이지를 보고 서지 정보 10가지를 입력하시게 됩니다. 방식은 두 가지입니다. 하나는 빈 칸에 직접 입력하는 방식이고, 다른 하나는 AI가 미리 채운 값을 확인하고 필요하면 고친 뒤 제출하는 방식입니다. 방식마다 9편씩 하시고, 어떤 방식을 먼저 하실지는 미리 정해져 있습니다. 두 방식 모두 정확하게, 평소 작업하시는 속도로 해 주시면 됩니다.");

// 3 screen
pres.addSection({ title: S2 });
s = add(S2);
s.addText("화면 구성", { placeholder: "title" });
s.addImage({ path: SHOTS + "/slide_screen_ai.png", x: P(128), y: P(238), w: P(1120), h: P(630), altText: "실험 화면: 왼쪽 논문 첫 페이지, 오른쪽 입력 칸 10개" });
s.addShape(pres.shapes.RECTANGLE, { x: P(128), y: P(238), w: P(1120), h: P(630), fill: { type: "none" }, line: { color: LINE, width: 0.75 }, objectName: "screen-border" });
T(s, bullets([
  [{ text: "왼쪽 ", bold: true }, { text: "논문 첫 페이지. ＋ / － 버튼이나 Ctrl + 마우스 휠로 확대합니다." }],
  [{ text: "복사·붙여넣기 ", bold: true }, { text: "PDF처럼 글자를 드래그하거나 더블클릭해 복사(Ctrl+C)하고 붙여넣을(Ctrl+V) 수 있습니다. 직접 타이핑해도 됩니다." }],
  [{ text: "가운데 경계선", bold: true }, { text: "을 끌면 논문과 입력 칸의 폭이 바뀝니다." }],
  [{ text: "오른쪽 ", bold: true }, { text: "입력 칸 10개. Tab 또는 Enter로 다음 칸으로 갑니다." }],
  [{ text: "AI 자동 채우기", bold: true }, { text: "에서는 칸이 연보라색으로 채워져 있습니다. 고친 칸은 흰색으로 바뀝니다." }],
  [{ text: "제출", bold: true }, { text: "을 누르면 다음 논문으로 넘어갑니다. 돌아갈 수 없습니다." }],
], 12), 1300, 240, 492, 640, { fontSize: 14 });
s.addNotes("화면은 이렇게 생겼습니다. 왼쪽에 논문 첫 페이지가 있고, 확대가 필요하면 위의 플러스 버튼이나 Ctrl과 마우스 휠을 쓰시면 됩니다. 논문의 글자는 PDF에서처럼 드래그하거나 더블클릭해서 복사하고, 입력 칸에 붙여넣으실 수 있습니다. 물론 직접 타이핑하셔도 됩니다. 가운데 경계선을 끌면 양쪽 폭을 조절할 수 있습니다. 오른쪽에 입력 칸이 10개 있고, Tab이나 Enter로 다음 칸으로 넘어갑니다. AI 자동 채우기에서는 칸이 연보라색으로 미리 채워져 있고, 고친 칸은 흰색으로 바뀝니다. 다 됐으면 오른쪽 아래 제출을 누르시면 되고, 제출한 논문으로는 돌아갈 수 없습니다.");

// 4 fields & rules
s = add(S2);
s.addText("입력할 10가지와 규칙", { placeholder: "title" });
const hb = { type: "solid", pt: 0.75, color: LINE }, nb = { type: "none" }, cb = { type: "solid", pt: 0.75, color: "EEF0F3" };
const rows = [
  ["제목", "논문 제목 전체"],
  ["제1저자", "저자 목록의 첫 번째 사람. 공동 제1저자가 표시돼 있으면 모두 쉼표로 구분"],
  ["교신저자", "이름 옆에 * 표시가 있는 사람. 여러 명이면 모두 쉼표로 구분"],
  ["저널명", "저널 이름"],
  ["연도 · 권", "맨 위 저널 정보 줄의 값  예) Journal of Power Sources 489 (2021) 229496 → 연도 2021, 권 489"],
  ["페이지 / 논문 번호", "같은 줄의 마지막 값. 논문 번호(229496) 또는 페이지 범위(246–267)"],
  ["온라인 게재일", "맨 아래 각주의 \"Available online\" 뒤 날짜를 보이는 그대로  예) 23 January 2021"],
  ["DOI", "맨 아래 각주의 https://doi.org/ 로 시작하는 줄  예) 10.1016/j.jpowsour.2020.229496"],
  ["ISSN", "맨 아래 각주 마지막 줄 맨 앞의 8자리  예) 0378-7753/© 2021 Elsevier … → 0378-7753"],
];
s.addTable([[{ text: "칸", options: { bold: true, color: INK, border: [nb, nb, hb, nb] } }, { text: "입력할 내용", options: { bold: true, color: INK, border: [nb, nb, hb, nb] } }],
  ...rows.map((r) => r.map((t, i) => ({ text: t, options: { border: [nb, nb, cb, nb], ...(i === 0 ? { bold: true, color: INK } : {}) } })))],
  { x: P(128), y: P(230), w: P(1664), colW: [P(1664) * 0.2, P(1664) * 0.8], fontFace: F, fontSize: 14, color: BODY, margin: [5, 8, 5, 8], valign: "middle" });
T(s, "어디에 있는지는 다음 장의 그림으로 보여 드립니다. 연습 화면에서도 다시 보여 드립니다.", 128, 880, 1664, 40, { fontSize: 14, color: MUTED });
s.addNotes("입력하실 10가지와 규칙입니다. 헷갈리기 쉬운 것만 짚겠습니다. 교신저자는 이름 옆에 별표가 있는 분입니다. 연도와 권은 맨 위 저널 정보 줄에서 가져옵니다. 온라인 게재일 연도와 다를 수 있으니 주의해 주세요. 페이지나 논문 번호는 같은 줄의 마지막 값입니다. 날짜는 보이는 그대로 입력하시면 됩니다. DOI와 ISSN은 맨 아래 각주에 있는데, 위치는 다음 장에서 그림으로 보여 드리겠습니다.");

// 4b where
s = add(S2);
s.addText("어디에 있나요?", { placeholder: "title" });
s.addImage({ path: GUIDE + "/guide_top.jpg", x: P(128), y: P(226), w: P(1180), h: P(1180 * 787 / 2000), altText: "논문 위쪽: ① 저널명·권·연도·페이지 줄, ② 제목, ③ 제1저자, ④ 교신저자(* 표시)" });
s.addImage({ path: GUIDE + "/guide_bottom.jpg", x: P(128), y: P(226 + 1180 * 787 / 2000 + 24), w: P(1180), h: P(1180 * 329 / 2000), altText: "논문 맨 아래 각주: ⑤ DOI, ⑥ 온라인 게재일, ⑦ ISSN" });
T(s, bullets([
  [{ text: "위쪽 ", bold: true }, { text: "맨 위 한 줄에 저널명, 권, 연도, 페이지가 함께 있습니다. 그 아래 제목과 저자." }],
  [{ text: "맨 아래 각주 ", bold: true }, { text: "DOI, 온라인 게재일, ISSN은 첫 페이지 맨 아래에 작게 있습니다." }],
  [{ text: "ISSN", bold: true }, { text: "은 마지막 줄 맨 앞, '/©' 앞의 8자리입니다." }],
  [{ text: "모든 논문이 같은 형식", bold: true }, { text: "이라 위치가 같습니다." }],
  [{ text: "연습 안내 화면", bold: true }, { text: "에서 이 그림을 다시 볼 수 있고, 이미지를 누르면 크게 보입니다." }],
], 14), 1340, 240, 452, 660, { fontSize: 15 });
s.addNotes("각 정보가 어디 있는지 그림으로 보여 드리겠습니다. 실험에 쓰지 않는 논문입니다. 맨 위 한 줄에 저널 이름, 권, 괄호 안의 연도, 페이지나 논문 번호가 함께 있습니다. 그 아래가 제목과 저자이고, 별표가 붙은 분이 교신저자입니다. DOI, 온라인 게재일, ISSN은 첫 페이지 맨 아래 각주에 작게 있습니다. ISSN은 마지막 줄 맨 앞, 슬래시와 저작권 표시 앞의 여덟 자리입니다. 모든 논문이 같은 출판사 형식이라 위치가 같습니다. 이 그림은 연습 시작 전 안내 화면에도 나오고, 이미지를 누르면 크게 볼 수 있습니다.");

// 5 procedure
s = add(S2);
s.addText("진행 순서 (약 30분)", { placeholder: "title" });
const steps = [["사전 설문", "2분"], ["연습", "2편"], ["1번째 묶음", "9편"], ["짧은 설문", "2분"], ["2번째 묶음", "9편"], ["짧은 설문", "2분"], ["마지막 설문", "3분"], ["인터뷰", "5분"]];
steps.forEach(([a, b], i) => {
  const x = 128 + i * 208, main = a.includes("묶음");
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: P(x), y: P(300), w: P(196), h: P(150), rectRadius: 0.06, fill: { color: main ? "E1EAFB" : PANEL }, line: { type: "none" }, objectName: `step-${i}` });
  T(s, [{ text: a, options: { bold: true, color: INK, breakLine: true } }, { text: b, options: { color: MUTED, fontSize: 14 } }], x, 300, 196, 150, { fontSize: 17, align: "center", valign: "middle" });
});
T(s, bullets([
  "두 묶음 중 하나는 직접 입력, 하나는 AI 자동 채우기입니다. 순서는 사람마다 미리 정해져 있습니다.",
  "묶음 사이에 쉬고 싶으면 언제든 말씀해 주세요.",
  "인터뷰는 녹음합니다. 녹음은 분석에만 쓰고 분석 후 삭제합니다.",
], 12), 128, 520, 1664, 300, { fontSize: 17 });
s.addNotes("순서는 이렇습니다. 짧은 사전 설문, 연습 두 편, 그리고 묶음 두 개를 하시는데, 묶음마다 끝나고 짧은 설문이 있습니다. 마지막 설문과 5분 정도의 인터뷰로 끝납니다. 묶음 사이에 쉬고 싶으시면 언제든 말씀해 주세요. 인터뷰는 녹음하며, 분석에만 쓰고 분석 후 삭제합니다.");

// 6 please
pres.addSection({ title: S3 });
s = add(S3);
s.addText("부탁드리는 점", { placeholder: "title" });
T(s, bullets([
  [{ text: "정확하게, 평소 속도로. ", bold: true }, { text: "서두르실 필요도, 일부러 천천히 하실 필요도 없습니다." }],
  [{ text: "제출한 논문은 다시 고칠 수 없습니다. ", bold: true }, { text: "제출 전에 마음껏 확인하세요." }],
  [{ text: "입력 시간과 입력 내용이 기록됩니다. ", bold: true }, { text: "이름 대신 참가자 번호로만 저장합니다." }],
  [{ text: "점수나 정답은 실험 중에 알려 드리지 않습니다.", bold: true }],
  [{ text: "언제든 그만두실 수 있습니다. ", bold: true }, { text: "그만두셔도 불이익은 없고, 원하시면 데이터를 삭제합니다." }],
], 22), 128, 250, 1664, 560, { fontSize: 19 });
s.addNotes("몇 가지 부탁드립니다. 정확하게, 평소 속도로 해 주세요. 제출한 논문은 다시 고칠 수 없으니 제출 전에 충분히 확인하세요. 입력 시간과 입력하신 내용이 기록되지만 이름이 아니라 참가자 번호로만 저장합니다. 점수나 정답은 실험 중에 알려 드리지 않습니다. 언제든 그만두실 수 있고, 불이익은 없습니다.");

// 7 questions
s = add(S3);
s.addText("궁금한 점이 있으신가요?", { placeholder: "title" });
T(s, "질문이 없으시면 동의서를 작성한 뒤 사전 설문과 연습부터 시작하겠습니다.", 128, 260, 1664, 60, { fontSize: 22, color: INK });
T(s, "연습에서는 연구자가 옆에서 사용법을 함께 보여 드립니다.", 128, 340, 1664, 50, { fontSize: 18, color: MUTED });
s.addNotes("궁금하신 점 있으신가요? (질문에 답한 뒤) 그럼 동의서를 작성해 주시고, 사전 설문과 연습부터 시작하겠습니다. 연습에서는 제가 옆에서 사용법을 같이 보여 드리겠습니다. [연구자 메모: 연습 AI 논문에는 '권' 칸에 틀린 값이 하나 있습니다. 참가자가 스스로 찾게 두고, 끝까지 못 찾으면 '값을 논문과 대조해 보세요'라고만 말합니다. 오류가 몇 개 있는지는 말하지 않습니다.]"
  + " [진행 순서(연구자 페이지): ① 연구자 페이지에서 '참가자 화면 열기' → 참가자 모니터로 옮기고 F11, 왼쪽 위 '참가자 화면 연결됨' 확인. ② 관제 탭에 참가자 번호(영문 입력 상태 확인, 예: P01) → 시작. ③ 참가자가 막히거나 화면을 넘겨야 하면 관제 진행 카드의 '이전 단계로 / 다음 단계로' (앞으로 넘기면 제출하지 않은 입력은 저장 안 됨). ④ 끝나면 인터뷰 탭: 타이머 시작, 질문마다 '물음'·메모, 디브리핑 읽음 → '인터뷰 메모 저장'. ⑤ 위쪽 '데이터 내려받기 (JSON)' (메모 포함) → '다음 참가자'.]");

(async () => { await pres.writeFile({ fileName: OUT }); await applyTheme(OUT, THEME); console.log("wrote", OUT); })();
