"""'어디에 있나요?' 안내 그림 → images/guide_top.jpg, images/guide_bottom.jpg

  python tools/make_guide.py "<Final project 폴더>"

실험에 쓰지 않는 예비 논문(Back up_papers의 Chemical Engineering Journal 논문) 첫 페이지에
10칸이 어디 있는지 상자와 이름표를 그린다. 연습 화면과 참가자 안내 슬라이드에서 쓴다.
"""
import sys
from pathlib import Path
import fitz
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
PDF = SRC / 'Back up_papers' / 'Comprehensive thermal-kinetic uncertainty quantification of lithium-ion battery thermal runaway via bayesian chemical reaction neural networks.pdf'
W = 2000
BLUE, INK = (37, 87, 199), (26, 34, 51)
FONT = ImageFont.truetype('C:/Windows/Fonts/malgunbd.ttf', 30)

page = fitz.open(PDF)[0]
z = W / page.rect.width
pix = page.get_pixmap(matrix=fitz.Matrix(z, z))
im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
d = ImageDraw.Draw(im)


WORDS = page.get_text('words')  # (x0, y0, x1, y1, 단어, ...)


def find(text, near_y=None):
    """연속된 단어들이 text와 같은 곳의 상자 (search_for는 이 PDF에서 위치가 어긋나 단어 위치로 찾는다)"""
    toks = text.split()
    hits = []
    for i in range(len(WORDS) - len(toks) + 1):
        ws = WORDS[i:i + len(toks)]
        if all(w[4] == t or (j == len(toks) - 1 and w[4].startswith(t)) for j, (w, t) in enumerate(zip(ws, toks))):
            r = fitz.Rect(ws[0][:4])
            for w in ws[1:]:
                r |= fitz.Rect(w[:4])
            if toks[-1] != ws[-1][4]:  # 마지막 단어의 앞부분만 (예: '1385-8947/©' 중 '1385-8947')
                r.x1 = ws[-1][0] + (ws[-1][2] - ws[-1][0]) * len(toks[-1]) / len(ws[-1][4])
            hits.append(r)
    assert hits, text
    if near_y is not None:
        hits.sort(key=lambda r: abs(r.y0 - near_y))
    return hits[0]


def box(r, pad=3):
    d.rectangle([(r.x0 - pad) * z, (r.y0 - pad) * z, (r.x1 + pad) * z, (r.y1 + pad) * z], outline=BLUE, width=5)


def tag(label, x, y, line_from=None):
    tw = d.textlength(label, font=FONT)
    x0, y0 = x * z, y * z
    if line_from:
        d.line([line_from[0] * z, line_from[1] * z, x0, y0 + 22], fill=BLUE, width=3)
    d.rounded_rectangle([x0, y0, x0 + tw + 24, y0 + 44], radius=8, fill=BLUE)
    d.text((x0 + 12, y0 + 3), label, font=FONT, fill=(255, 255, 255))


# 위쪽: 저널 정보 줄, 제목, 저자
hdr = find('Chemical Engineering Journal 507 (2025) 160402')
title = find('Comprehensive thermal-kinetic') | find('battery thermal runaway via bayesian chemical reaction neural networks') | find('quantification of lithium-ion')
fa = find('Benjamin C. Koenig')
ca = find('Sili Deng a ,∗', 205)
for r in (hdr, title, fa, ca):
    box(r)
tag('① 저널명 · 권 · (연도) · 페이지/논문 번호', 392, 30, (hdr.x1 + 3, hdr.y0 + 6))
tag('② 제목', 478, 175, (title.x1 + 3, title.y0 + 13))
tag('③ 제1저자', 60, 236, (fa.x0 + 30, fa.y1 + 3))
tag('④ 교신저자 (* 표시)', 300, 236, (ca.x0 + 15, ca.y1 + 3))
im.crop((0, int(18 * z), W, int(252 * z))).save(ROOT / 'images' / 'guide_top.jpg', quality=90)

# 아래쪽 각주: DOI, 온라인 게재일, ISSN
im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
d = ImageDraw.Draw(im)
doi = find('https://doi.org/10.1016/j.cej.2025.160402')
onl = find('Available online 15 February 2025')
issn = find('1385-8947')
for r in (doi, onl, issn):
    box(r, 2)
tag('⑤ DOI (https://doi.org/ 뒤)', 190, 694, (doi.x1 + 2, doi.y0 + 4))
tag('⑥ 온라인 게재일 (Available online 뒤)', 380, 712, (onl.x1 + 2, onl.y0 + 5))
tag('⑦ ISSN (마지막 줄 맨 앞 8자리)', 60, 742, (issn.x0 + 15, issn.y1 + 2))
im.crop((0, int(662 * z), W, int(760 * z))).save(ROOT / 'images' / 'guide_bottom.jpg', quality=90)
print('images/guide_top.jpg, images/guide_bottom.jpg')
