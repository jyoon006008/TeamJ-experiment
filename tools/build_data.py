"""정답 txt(동욱님 폴더) + data/errors.csv + data/practice_keys.json → app/papers.js 와 images/*.jpg 를 만든다.

  python tools/build_data.py "<Final project 폴더>"

errors.csv를 고치면 이 스크립트를 다시 실행하면 된다(이미지는 이미 있으면 건너뜀).
이미지는 PDF 첫 페이지를 폭 2000px로 렌더링한다. 그다음 tools/build_text.py로 복사용 글자 레이어를 만든다.
"""
import csv, difflib, glob, json, os, re, sys, unicodedata
from pathlib import Path
import fitz
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
KEYS = ['title', 'first_author', 'corresponding_author', 'journal', 'year', 'volume', 'pages', 'online_date', 'doi', 'issn']
GROUPS = [('M', 'Manual', 'Manual/Manual.txt'), ('A0', 'Automation/Error_0', 'Automation/Error_0/Error_0.txt'),
          ('A3', 'Automation/Error_3', 'Automation/Error_3/Error_3.txt'), ('A5', 'Automation/Error_5', 'Automation/Error_5/Error_5.txt')]
WIDTH = 2000
FORCE = '--force-images' in sys.argv


def norm(s):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKC', s).lower())


def clean(k, v):
    v = re.sub(r'\s*\((Article number|Pages|co-first authors)\)\s*$', '', v.strip())
    return v


def save_jpg(src_png=None, pdf=None, out=None):
    if out.exists() and not FORCE:
        return
    if src_png:
        im = Image.open(src_png).convert('RGB')
    else:
        page = fitz.open(pdf)[0]
        pix = page.get_pixmap(matrix=fitz.Matrix(WIDTH / page.rect.width, WIDTH / page.rect.width))
        im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
    h = round(im.height * WIDTH / im.width)
    im.resize((WIDTH, h), Image.LANCZOS).save(out, 'JPEG', quality=90)


# 조건 배정: data/assignment.csv (받은 폴더 번호 orig_id → 실험에서 쓰는 번호 new_id·조건).
# 조건마다 제목 글자 수 평균이 같도록 2026-12-07에 다시 배정함(받은 PDF 폴더는 그대로 둠).
ASSIGN = {r['orig_id']: (r['new_id'], r['cond']) for r in csv.DictReader((ROOT / 'data' / 'assignment.csv').open(encoding='utf-8'))}
assert len({v[0] for v in ASSIGN.values()}) == len(ASSIGN), '새 번호가 겹침'

papers = []
for g, folder, txt in GROUPS:
    raw = (SRC / txt).read_text(encoding='utf-8-sig')
    pdfs = glob.glob(str(SRC / folder / '*.pdf'))
    for i, b in enumerate(re.split(r'\[논문 \d+\]', raw)[1:], 1):
        key = {}
        for line in b.strip().splitlines():
            m = re.match(r'\s*(\d+)\.\s*[^:]*:\s*(.*)', line)
            if m:
                k = KEYS[int(m.group(1)) - 1]
                key[k] = clean(k, m.group(2))
        pdf = max(pdfs, key=lambda f: difflib.SequenceMatcher(None, norm(key['title']), norm(Path(f).stem.replace('Review_', ''))).ratio())
        orig = f'M{i}' if g == 'M' else f'{g}_{i}'  # 받은 폴더(Manual, Error_0/3/5) 기준 번호
        new_id, cond = ASSIGN[orig]
        save_jpg(pdf=pdf, out=ROOT / 'images' / f'{new_id}.jpg')  # PDF에서 직접 렌더링해야 글자 레이어(복사용)와 위치가 맞는다
        papers.append({'id': new_id, 'orig_id': orig, 'cond': cond, 'source_pdf': str(Path(pdf).relative_to(SRC)), 'key': key})

for p in json.loads((ROOT / 'data' / 'practice_keys.json').read_text(encoding='utf-8')):
    save_jpg(pdf=SRC / p['pdf'], out=ROOT / 'images' / f"{p['id']}.jpg")
    papers.append({'id': p['id'], 'cond': 'practice_manual' if p['id'] == 'PR_M' else 'practice_ai', 'source_pdf': p['pdf'], 'key': p['key']})

errs = list(csv.DictReader((ROOT / 'data' / 'errors.csv').open(encoding='utf-8')))
by = {p['id']: p for p in papers}
for p in papers:
    if p['cond'] in ('A0', 'A3', 'A5', 'practice_ai'):
        p['prefill'] = dict(p['key'])
        p['errors'] = []
for e in errs:
    p = by[e['paper_id']]
    assert e['field'] in KEYS, e
    assert e['wrong_value'] != p['key'][e['field']], e
    p['prefill'][e['field']] = e['wrong_value']
    p['errors'].append(e['field'])
for p in papers:
    want = {'A0': 0, 'A3': 3, 'A5': 5, 'practice_ai': 1}.get(p['cond'])
    if want is not None:
        assert len(p['errors']) == want, (p['id'], p['errors'])
for c, n in {'manual': 9, 'A0': 3, 'A3': 3, 'A5': 3}.items():
    ps = [p for p in papers if p['cond'] == c]
    assert len(ps) == n, (c, len(ps))
    print(f"{c:7s} 제목 글자 수 {[len(p['key']['title']) for p in ps]} 평균 {sum(len(p['key']['title']) for p in ps) / n:.2f}")
order = {'manual': 0, 'A0': 1, 'A3': 2, 'A5': 3, 'practice_manual': 4, 'practice_ai': 5}
papers.sort(key=lambda p: (order[p['cond']], p['id']))
for p in papers:
    p['image'] = f"images/{p['id']}.jpg"
js = "// build_data.py가 만든 파일. 직접 고치지 말고 data/errors.csv를 고친 뒤 다시 실행하세요.\nwindow.PAPERS = " + json.dumps(papers, ensure_ascii=False, indent=1) + ";\n"
(ROOT / 'app' / 'papers.js').write_text(js, encoding='utf-8')
print(len(papers), 'papers;', sum(len(p.get('errors', [])) for p in papers), 'injected errors')
for p in papers:
    print(p['id'], p['cond'], p.get('errors', ''), p['source_pdf'][:70])
