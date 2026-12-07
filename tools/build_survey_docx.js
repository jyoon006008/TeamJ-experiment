// 설문 JSON → 연구자용 설문·인터뷰 문서(.docx, A4)
const fs = require("fs");
const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle,
  LevelFormat, Footer, PageNumber, AlignmentType } = require("docx");
// node tools/build_survey_docx.js 설문토론/final_survey.json 설문_인터뷰.docx 설문토론/문서_메모.txt app/papers.js  (docx 패키지 필요)
const [, , JSONF, OUT, NOTEF, PAPERSF] = process.argv;
const sv = JSON.parse(fs.readFileSync(JSONF, "utf8"));
const FONT = { ascii: "Arial", hAnsi: "Arial", eastAsia: "Malgun Gothic", cs: "Arial" };
const INK = "1A2233", MUTED = "6A7282";
const W = 9638; // A4 폭 - 여백 (DXA)
const p = (text, o = {}) => new Paragraph({ ...o, children: Array.isArray(text) ? text : [new TextRun(text)] });
const r = (text, o = {}) => new TextRun({ text, ...o });
const border = { style: BorderStyle.SINGLE, size: 4, color: "D9DDE3" };
const cell = (text, w, head) => new TableCell({
  width: { size: w, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 90, right: 90 },
  borders: { top: border, bottom: border, left: border, right: border },
  shading: head ? { type: ShadingType.CLEAR, color: "auto", fill: "F4F6F9" } : undefined,
  children: String(text).split("\n").map((t) => p([r(t, { bold: !!head, size: 18 })])),
});
const TYPE = { likert7: "7점 척도", slider100: "21눈금 척도 (0–100, 5 간격; NASA-TLX 원 양식)", single: "하나 선택", multi: "여러 개 선택", text: "서술", number: "숫자" };
const children = [];
children.push(p([r("설문 문항과 인터뷰 질문", { bold: true, size: 36, color: INK })], { spacing: { after: 60 } }));
children.push(p([r("팀 J · AI 자동 채우기 vs 수동 입력 실험 · 연구자용", { color: MUTED })], { spacing: { after: 120 } }));
if (NOTEF && fs.existsSync(NOTEF)) fs.readFileSync(NOTEF, "utf8").split(/\r?\n/).filter(Boolean).forEach((l) => children.push(p([r(l, { size: 19, color: MUTED })], { spacing: { after: 60 } })));
for (const s of sv.sections) {
  children.push(p(`${s.title_ko} (${s.id}) — ${s.when || ""}`, { heading: HeadingLevel.HEADING_1 }));
  if (s.intro_ko) children.push(p([r("참가자 안내: ", { bold: true }), r(s.intro_ko)]));
  const cw = [640, 3200, 980, 1818, 3000];
  const rows = [new TableRow({ tableHeader: true, children: ["ID", "문항 (참가자용) / English", "형식", "앵커 · 선택지", "쓰임 (재는 것 → 분석)"].map((t, i) => cell(t, cw[i], true)) })];
  for (const it of s.items) {
    const opt = (it.anchors ? `${it.anchors[0]} ↔ ${it.anchors[1]}` : "") + (it.options ? it.options.join("\n") : "");
    rows.push(new TableRow({ children: [cell(it.id, cw[0]), cell(`${it.text_ko}\n${it.text_en || ""}`, cw[1]), cell(TYPE[it.type] || it.type, cw[2]), cell(opt || "–", cw[3]),
      cell(`${it.measures || ""} → ${it.analysis || ""}${it.source ? `\n출처: ${it.source}` : ""}`, cw[4])] }));
  }
  children.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows }));
}
children.push(p("인터뷰 (5~7분, 녹음)", { heading: HeadingLevel.HEADING_1 }));
for (const q of sv.interview || []) {
  children.push(p([r(`${q.id}. ${q.question_ko}`, { bold: true, color: INK })], { spacing: { before: 160, after: 40 }, keepNext: true }));
  if (q.question_en) children.push(p([r(q.question_en, { italics: true, color: MUTED, size: 19 })], { keepNext: true }));
  for (const pr of q.probes || []) children.push(p([r(pr)], { numbering: { reference: "probe", level: 0 } }));
  if (q.purpose) children.push(p([r("목적: ", { bold: true, size: 19, color: MUTED }), r(q.purpose, { size: 19, color: MUTED })]));
}
children.push(p("디브리핑 (인터뷰 뒤에 읽기)", { heading: HeadingLevel.HEADING_1 }));
children.push(p(sv.debrief_ko || ""));
// 부록: 논문 배정과 AI 값에 넣은 오류 (app/papers.js 기준, 연구자용 — 참가자에게 보이지 않게)
if (PAPERSF && fs.existsSync(PAPERSF)) {
  const js = fs.readFileSync(PAPERSF, "utf8");
  const papers = JSON.parse(js.slice(js.indexOf("["), js.lastIndexOf("]") + 1));
  const FN = { title: "제목", first_author: "제1저자", corresponding_author: "교신저자", journal: "저널명", year: "연도", volume: "권", pages: "페이지/번호", online_date: "온라인 게재일", doi: "DOI", issn: "ISSN" };
  const CN = { manual: "직접 입력", A0: "AI 오류 0", A3: "AI 오류 3", A5: "AI 오류 5", practice_manual: "연습 · 직접", practice_ai: "연습 · AI" };
  const folder = (s) => s.replace(/\\/g, "/").split("/").slice(0, -1).join("/").replace("Back up_papers", "예비 논문");
  children.push(p("부록 · 논문 배정과 AI 값의 오류 (연구자용)", { heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
  children.push(p([r("조건마다 제목 글자 수 평균을 맞춘 배정입니다 (data/assignment.csv). '받은 폴더'는 동욱님이 정리한 PDF 폴더이고, 실험에서는 '번호'와 '조건'을 씁니다. 틀린 값은 AI 조건에서 그 칸에 미리 채워지는 값입니다.", { size: 19, color: MUTED })]));
  const sum = ["manual", "A0", "A3", "A5"].map((c) => { const ps = papers.filter((x) => x.cond === c); return `${CN[c]} ${ps.length}편 평균 ${(ps.reduce((a, x) => a + x.key.title.length, 0) / ps.length).toFixed(2)}자`; }).join(" · ");
  children.push(p([r("제목 글자 수 평균: ", { bold: true, size: 19 }), r(sum, { size: 19 })]));
  const cw = [760, 1100, 640, 3138, 1500, 2500];
  const rows = [new TableRow({ tableHeader: true, children: ["번호", "조건", "제목 글자", "제목", "받은 폴더", "AI 값에 넣은 오류 (칸: 틀린 값)"].map((t, i) => cell(t, cw[i], true)) })];
  for (const x of papers) {
    const errs = (x.errors || []).map((f) => `${FN[f]}: ${x.prefill[f]}`).join("\n");
    rows.push(new TableRow({ cantSplit: true, children: [cell(x.id, cw[0]), cell(CN[x.cond] || x.cond, cw[1]), cell(x.key.title.length, cw[2]), cell(x.key.title, cw[3]),
      cell(`${folder(x.source_pdf)}${x.orig_id && x.orig_id !== x.id ? `\n(원래 ${x.orig_id})` : ""}`, cw[4]), cell(errs || "–", cw[5])] }));
  }
  children.push(new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: cw, rows }));
}
const doc = new Document({
  creator: "Team J", title: "설문 문항과 인터뷰 질문",
  numbering: { config: [{ reference: "probe", levels: [{ level: 0, format: LevelFormat.BULLET, text: "↳", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 500, hanging: 300 } } } }] }] },
  styles: {
    default: { document: { run: { font: FONT, size: 21, color: "222A38" }, paragraph: { spacing: { line: 288, after: 80 } } } },
    paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 26, bold: true, color: INK },
      paragraph: { spacing: { before: 320, after: 120 }, keepNext: true, outlineLevel: 0, border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "D9DDE3", space: 3 } } } }],
  },
  sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [PageNumber.CURRENT], size: 16, color: MUTED })] })] }) },
    children }],
});
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(OUT, b); console.log("wrote", OUT); });
