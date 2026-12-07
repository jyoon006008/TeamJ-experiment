"""참가자 JSON → 채점 → jamovi용 CSV

  python tools/score.py <참가자 JSON 폴더> [<출력 폴더>]

출력
  trials_long.csv       논문 × 칸 한 줄: 정답, AI가 채운 값, 최종값, 채점, 결과(놓침/고침/새로 만든 오류 …)
  trials.csv            논문 한 줄: 시간(초), 틀린 칸 수, 놓친 오류, 고친 오류, 새로 만든 오류
  participants_wide.csv 참가자 한 줄 (jamovi 반복측정 분석용): 조건별 평균 시간·오류, 발견율, 블록별 NASA-TLX·설문, 사전·최종 설문
연습 논문(PR_M, PR_A)은 제외한다.

채점 규칙 (미리 고정)
  strict : 대소문자, 앞뒤·중복 공백, 대시 종류(– — ‐), 악센트(ö→o), 끝의 마침표, 따옴표 종류는 무시.
           날짜는 형식이 달라도 같은 날이면 정답(23 January 2021 = 2021-01-23 = Jan 23, 2021).
           DOI는 https://doi.org/ · doi: 접두어 무시. 페이지/논문 번호는 'pp.', 'Article' 같은 말 무시.
           이름 칸은 쉼표·and·; 로 나눈 이름 집합이 정답 집합과 같아야 정답(순서 무관). 교신저자 표시(* ⁎ † ✉)는 무시.
  lenient: strict에 더해 모든 문장부호·공백 무시, 이름은 가운데 이니셜 무시, 이름 칸은 정답 이름의 일부만 있어도(틀린 이름 없이) 정답.
주 분석은 strict, lenient는 민감도 확인용.
"""
import csv, json, re, sys, unicodedata
from datetime import datetime
from pathlib import Path
from statistics import mean

FIELDS = ['title', 'first_author', 'corresponding_author', 'journal', 'year', 'volume', 'pages', 'online_date', 'doi', 'issn']
NAME_FIELDS = {'first_author', 'corresponding_author'}
COND_ORDER = ['manual', 'A0', 'A3', 'A5']
COND_LABEL = {'manual': 'M', 'A0': 'A0', 'A3': 'A3', 'A5': 'A5'}


def base(s):
    s = unicodedata.normalize('NFKD', str(s or ''))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.replace('ß', 'ss').lower()
    s = re.sub(r'[‐‑‒–—―−]', '-', s)
    s = re.sub(r'[‘’´`]', "'", s)
    s = re.sub(r'[“”]', '"', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s.rstrip('.').strip()


def parse_date(s):
    s = base(s).replace(',', ' ')
    s = re.sub(r'\s+', ' ', s).strip()
    for fmt in ('%d %B %Y', '%d %b %Y', '%B %d %Y', '%b %d %Y', '%Y-%m-%d', '%Y.%m.%d', '%Y/%m/%d', '%Y. %m. %d', '%d.%m.%Y'):
        try:
            return datetime.strptime(s.title() if '%B' in fmt or '%b' in fmt else s, fmt).date().isoformat()
        except ValueError:
            pass
    return s


def names(s, lenient=False):
    s = re.sub(r'[*⁎∗†✉]', '', base(s))
    s = re.sub(r'\(.*?\)', '', s)
    parts = [p.strip() for p in re.split(r',|;|\band\b|&', s) if p.strip()]
    out = set()
    for p in parts:
        if lenient:
            p = re.sub(r'\b[a-z]\.?(?=\s)', '', p)  # 가운데 이니셜
            p = re.sub(r'[^a-z]', '', p)
        else:
            p = re.sub(r'\s+', ' ', p)
        out.add(p)
    return out


def canon(field, v, lenient=False):
    if field == 'online_date':
        return parse_date(v)
    s = base(v)
    if field == 'doi':
        s = re.sub(r'^(https?://)?(dx\.)?doi\.org/', '', s)
        s = re.sub(r'^doi:?\s*', '', s)
    if field == 'pages':
        s = re.sub(r'^(pp?\.?|pages?|article( no\.?| number)?)\s*', '', s)
        s = s.replace(' ', '')
    if field in ('year', 'volume', 'issn'):
        s = s.replace(' ', '').upper()
    if lenient:
        s = re.sub(r'[^0-9a-z]', '', s.lower())
    return s


def correct(field, given, key, lenient=False):
    if field in NAME_FIELDS:
        g, k = names(given, lenient), names(key, lenient)
        if not lenient:
            return g == k
        return bool(g) and g <= k
    return canon(field, given, lenient) == canon(field, key, lenient)


def load_keys(root):
    s = (root / 'app' / 'papers.js').read_text(encoding='utf-8')
    return {p['id']: p for p in json.loads(s[s.index('['):s.rindex(']') + 1])}


def main():
    root = Path(__file__).resolve().parent.parent
    src = Path(sys.argv[1])
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else src / 'scored'
    out.mkdir(parents=True, exist_ok=True)
    keys = load_keys(root)
    files = sorted(src.glob('*.json'))
    sessions = {}
    for f in files:
        d = json.loads(f.read_text(encoding='utf-8'))
        if 'trials' not in d:
            continue
        old = sessions.get(d['pid'])
        if not old or len(d['trials']) + len(d['surveys']) > len(old['trials']) + len(old['surveys']):
            sessions[d['pid']] = d  # 같은 참가자 파일이 여러 개면 가장 많이 진행된 것
    long_rows, trial_rows, wide = [], [], []
    for pid, d in sorted(sessions.items()):
        per = {}
        for t in d['trials']:
            if t['block'] == 'practice':
                continue
            k = t.get('key') or keys[t['paper_id']]['key']  # '수정' 탭에서 정답을 고친 경우 그 참가자가 받은 정답을 씀
            ai = t['mode'] == 'ai'
            inj = set(t.get('injected_fields') or [])
            tr = {'pid': pid, 'order': d['order'], 'block': t['block'], 'block_no': t['block_no'], 'trial_no': t['trial_no'],
                  'paper_id': t['paper_id'], 'cond': t['cond'], 'time_s': round(t['duration_ms'] / 1000, 2),
                  'errors_strict': 0, 'errors_lenient': 0, 'missed': '', 'corrected': '', 'introduced': '', 'fields_edited': '',
                  'pastes': sum((t.get('pastes') or {}).values()), 'copies': t.get('copies', 0)}
            if ai:
                tr.update(missed=0, corrected=0, introduced=0, fields_edited=0)
            for fld in FIELDS:
                val = t['values'].get(fld, '')
                cs, cl = correct(fld, val, k[fld]), correct(fld, val, k[fld], True)
                tr['errors_strict'] += not cs
                tr['errors_lenient'] += not cl
                outcome = ''
                if ai:
                    pre = t['prefill'][fld]
                    edited = val != pre
                    tr['fields_edited'] += edited
                    if fld in inj:
                        outcome = 'corrected' if cs else ('missed' if not edited else 'edited_still_wrong')
                        tr['corrected' if cs else 'missed'] += 1
                    else:
                        outcome = 'kept_correct' if cs else 'introduced'
                        tr['introduced'] += not cs
                else:
                    outcome = 'correct' if cs else 'wrong'
                long_rows.append({'pid': pid, 'paper_id': t['paper_id'], 'cond': t['cond'], 'field': fld, 'key': k[fld],
                                  'prefill': t['prefill'][fld] if ai else '', 'injected': int(fld in inj), 'final': val,
                                  'correct_strict': int(cs), 'correct_lenient': int(cl), 'outcome': outcome,
                                  'inputs': t['inputs'].get(fld, 0), 'pastes': (t.get('pastes') or {}).get(fld, 0), 'focus_ms': t['focus_ms'].get(fld, 0)})
            trial_rows.append(tr)
            per.setdefault(t['cond'], []).append(tr)
        w = {'pid': pid, 'order': d['order'], 'n_trials': sum(len(v) for v in per.values())}
        for c in COND_ORDER:
            L = COND_LABEL[c]
            rows = per.get(c, [])
            w[f'time_{L}'] = round(mean(r['time_s'] for r in rows), 2) if rows else ''
            w[f'err_{L}'] = round(mean(r['errors_strict'] for r in rows), 3) if rows else ''
            w[f'errlen_{L}'] = round(mean(r['errors_lenient'] for r in rows), 3) if rows else ''
        ai_rows = [r for c in ('A0', 'A3', 'A5') for r in per.get(c, [])]
        man = per.get('manual', [])
        w['time_manual_block'] = round(mean(r['time_s'] for r in man), 2) if man else ''
        w['time_ai_block'] = round(mean(r['time_s'] for r in ai_rows), 2) if ai_rows else ''
        w['err_manual_block'] = round(mean(r['errors_strict'] for r in man), 3) if man else ''
        w['err_ai_block'] = round(mean(r['errors_strict'] for r in ai_rows), 3) if ai_rows else ''
        w['pastes_manual_block'] = sum(r['pastes'] for r in man)  # 붙여넣기 횟수 합 (복사·붙여넣기를 얼마나 썼나)
        w['pastes_ai_block'] = sum(r['pastes'] for r in ai_rows)
        for c, n_inj in (('A3', 9), ('A5', 15)):
            rows = per.get(c, [])
            w[f'detect_{c}'] = round(sum(r['corrected'] for r in rows) / n_inj, 3) if rows else ''
        for c in ('A0', 'A3', 'A5'):
            rows = per.get(c, [])
            w[f'introduced_{c}'] = sum(r['introduced'] for r in rows) if rows else ''
        for sv in d['surveys']:  # FINAL은 여러 화면으로 나뉘어 저장되지만 문항 ID가 겹치지 않아 그대로 합친다
            if sv['section'] == 'POST':
                tag = 'manual' if sv['block'] == 'manual' else 'ai'
                tlx = [v for q, v in sv['answers'].items() if q.startswith('TLX') and isinstance(v, (int, float))]
                w[f'TLX_raw_{tag}'] = round(mean(tlx), 2) if tlx else ''
                for q, v in sv['answers'].items():
                    w[f'{q}_{tag}'] = v if not isinstance(v, list) else '; '.join(v)
            else:
                for q, v in sv['answers'].items():
                    w[q] = v if not isinstance(v, list) else '; '.join(v)
        wide.append(w)

    def write(name, rows):
        if not rows:
            return
        cols = []
        for r in rows:
            cols += [c for c in r if c not in cols]
        with (out / name).open('w', newline='', encoding='utf-8-sig') as f:
            wr = csv.DictWriter(f, fieldnames=cols)
            wr.writeheader()
            wr.writerows(rows)
    write('trials_long.csv', long_rows)
    write('trials.csv', trial_rows)
    write('participants_wide.csv', wide)
    print(f'{len(sessions)}명, 논문 {len(trial_rows)}건 → {out}')


if __name__ == '__main__':
    main()
