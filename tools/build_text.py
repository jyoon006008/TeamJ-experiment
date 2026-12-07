"""논문 이미지 위에 겹칠 '글자 레이어'(드래그·더블클릭 선택, 복사용) → app/textlayers.js

  python tools/build_text.py "<Final project 폴더>"

- 글자가 들어 있는 PDF: PDF의 글자 위치를 그대로 쓴다(PDF 뷰어에서 복사하는 것과 같은 글자).
- 스캔 PDF(글자 없음, M4·A0_2): 단어 위치·띄어쓰기는 data/ocr/<id>.json(Windows OCR, tools/ocr_windows.ps1),
  글자는 data/ocr/<id>_rapid.json(RapidOCR 글자별 위치, 없으면 pip install rapidocr_onnxruntime 후 자동 생성)에서 가져온다.
  (이 PC의 Windows OCR은 한국어 엔진뿐이라 영어 글자를 자주 틀리고, RapidOCR은 글자는 정확하지만 띄어쓰기를 자주 빠뜨림)
  OCR이 잘못 읽은 글자 중 서지 정보 10칸에 해당하는 단어는 정답 값으로 바로잡는다.
  남는 수정은 data/ocr_fixes.json({"<id>": {"OCR 단어": "바른 단어"}})에 적는다.
마지막에 정답 10칸이 글자 레이어에서 그대로 복사 가능한지 검사해 표로 보여 준다.
"""
import difflib, json, re, sys, unicodedata
from pathlib import Path
import fitz

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
WIDTH = 2000
FIELDS = ['title', 'first_author', 'corresponding_author', 'journal', 'year', 'volume', 'pages', 'online_date', 'doi', 'issn']


def load_papers():
    s = (ROOT / 'app' / 'papers.js').read_text(encoding='utf-8')
    return json.loads(s[s.index('['):s.rindex(']') + 1])


def pdf_spans(page, z):
    flags = fitz.TEXT_PRESERVE_WHITESPACE | fitz.TEXT_MEDIABOX_CLIP  # 합자(ﬁ)는 풀어서 fi로
    out = []
    for b in page.get_text('dict', flags=flags)['blocks']:
        for ln in b.get('lines', []):
            if abs(ln['dir'][0] - 1) > 0.01:  # 세로 글자는 건너뜀
                continue
            spans = [s for s in ln['spans'] if s['text'].strip()]
            for i, s in enumerate(spans):
                x0, y0, x1, y1 = s['bbox']
                t = s['text']
                if i + 1 < len(spans) and spans[i + 1]['bbox'][0] - x1 > 0.15 * s['size'] and not t.endswith(' '):
                    t += ' '
                out.append([x0 * z, y0 * z, (x1 - x0) * z, (y1 - y0) * z, t, int(i == len(spans) - 1)])
    return out


def rapid_chars(pid):
    f = ROOT / 'data' / 'ocr' / f'{pid}_rapid.json'
    if not f.exists():
        from rapidocr_onnxruntime import RapidOCR
        res, _ = RapidOCR()(str(ROOT / 'images' / f'{pid}.jpg'), return_word_box=True)
        f.write_text(json.dumps([[r[1], r[3]] for r in res], ensure_ascii=False, default=float), encoding='utf-8')
    out = []
    for txt, boxes in json.loads(f.read_text(encoding='utf-8')):
        if len(boxes) != len(txt):
            continue
        for ch, b in zip(txt, boxes):
            if ch.strip():
                xs, ys = [q[0] for q in b], [q[1] for q in b]
                out.append(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, unicodedata.normalize('NFKC', ch)))
    return out


def ocr_spans(pid, key):
    words = json.loads((ROOT / 'data' / 'ocr' / f'{pid}.json').read_text(encoding='utf-8-sig'))
    chars = rapid_chars(pid)
    for w in words:  # Windows OCR 단어 상자 안에 들어오는 RapidOCR 글자로 단어 글자를 바꾼다
        inside = sorted((c for c in chars if w['x'] - 2 <= c[0] <= w['x'] + w['w'] + 2 and w['y'] - 3 <= c[1] <= w['y'] + w['h'] + 3), key=lambda c: c[0])
        if inside:
            w['t'] = ''.join(c[2] for c in inside)
    fixes = json.loads((ROOT / 'data' / 'ocr_fixes.json').read_text(encoding='utf-8')).get(pid, {}) if (ROOT / 'data' / 'ocr_fixes.json').exists() else {}
    vocab = set()
    for f in FIELDS:
        vocab.update(re.split(r'[\s,]+', key[f]))
    vocab.update(['https://doi.org/' + key['doi'], f"{key['issn']}/©", 'Available', 'online', 'Journal', 'of', 'Contents', 'lists', 'available', 'at'])
    vocab = {v for v in vocab if v}
    low = {v.lower(): v for v in vocab}

    def fix(w):
        if w in fixes:
            return [fixes[w]]
        core, tail = re.match(r'^(.*?)([,.;:]*)$', w).groups()
        tail = tail[:1]  # '::' 같은 중복 문장부호 정리
        if core in vocab:
            return [core + tail]
        for k in range(2, len(core) - 1):  # 붙어 버린 두 단어: 'ofthermal' → 'of thermal'
            a, b = core[:k].lower(), core[k:].lower()
            if a in low and b in low:
                return [low[a], low[b] + tail]
        if core.lower() in low:
            return [low[core.lower()] + tail]
        best = max(vocab, key=lambda v: difflib.SequenceMatcher(None, core.lower(), v.lower()).ratio())
        if len(core) >= 3 and difflib.SequenceMatcher(None, core.lower(), best.lower()).ratio() >= 0.8:
            return [best + ('' if tail and best.endswith(tail) else tail)]
        core = re.sub(r'(?<=[a-z])I(?=[a-z]|$)', 'l', core)  # 'COIIege'·'MechanicaI'류: 소문자 사이 I → l
        core = re.sub(r'(?<=[a-z])II(?=[a-z])', 'll', core)
        core = re.sub(r'^l(?=[nmst][a-z])', 'I', core)  # 'lnstitution' → 'Institution'
        return [core + tail]

    lines = {}
    for w in words:
        lines.setdefault(w['line'], []).append(w)
    out = []
    for ws in lines.values():
        ws.sort(key=lambda w: w['x'])
        for i, w in enumerate(ws):
            parts = fix(w['t'])
            n = sum(len(p) for p in parts)
            x = w['x']
            for j, ptxt in enumerate(parts):
                pw = w['w'] * len(ptxt) / n
                last = i == len(ws) - 1 and j == len(parts) - 1
                out.append([x, w['y'], pw, w['h'], ptxt + ('' if last else ' '), int(last)])
                x += pw
    return out


def norm(s):
    s = unicodedata.normalize('NFKC', s).lower()
    s = re.sub(r'[‐‑‒–—―−]', '-', s)
    return re.sub(r'\s+', ' ', s).strip()


def main():
    papers = load_papers()
    layers, report = {}, []
    for p in papers:
        doc = fitz.open(SRC / p['source_pdf'])
        page = doc[0]
        z = WIDTH / page.rect.width
        spans = pdf_spans(page, z)
        src = 'pdf'
        if len(spans) < 50:
            spans, src = ocr_spans(p['id'], p['key']), 'ocr'
        h = round(page.rect.height * z)
        layers[p['id']] = {'w': WIDTH, 'h': h, 'src': src, 'spans': [[round(a, 1), round(b, 1), round(c, 1), round(d, 1), t, e] for a, b, c, d, t, e in spans]}
        full = norm(''.join(s[4] + (' ' if s[5] else '') for s in spans))
        miss = []
        for f in FIELDS:
            v = p['key'][f]
            parts = [x.strip() for x in v.split(',')] if f in ('first_author', 'corresponding_author') else [v]
            if not all(norm(x) in full for x in parts):
                miss.append(f)
        report.append((p['id'], src, len(spans), miss))
    js = '// tools/build_text.py가 만든 파일 (논문 이미지 위 글자 레이어: [x, y, 폭, 높이, 글자, 줄끝])\nwindow.TEXTLAYERS = ' + json.dumps(layers, ensure_ascii=False, separators=(',', ':')) + ';\n'
    (ROOT / 'app' / 'textlayers.js').write_text(js, encoding='utf-8')
    print(f'{len(layers)}편 → app/textlayers.js ({len(js) // 1024} KB)')
    print('정답 10칸이 그대로 복사 가능한지 (그대로 찾을 수 없는 칸):')
    for pid, src, n, miss in report:
        print(f'  {pid:5} {src:3} 글자조각 {n:4}  {", ".join(miss) or "모두 찾음"}')


if __name__ == '__main__':
    main()
