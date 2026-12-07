"""설문 JSON(토론 결과 final_survey.json 등) → app/survey.js

  python tools/survey_to_js.py <survey.json> [버전이름]
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sv = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
if len(sys.argv) > 2:
    sv['version'] = sys.argv[2]
assert [s['id'] for s in sv['sections']] == ['PRE', 'POST', 'FINAL']
for s in sv['sections']:
    for it in s['items']:
        assert it['type'] in {'likert7', 'slider100', 'single', 'multi', 'text', 'number'}, it
        if it['type'] in ('likert7', 'slider100'):
            assert len(it.get('anchors') or []) == 2, it['id']
        if it['type'] in ('single', 'multi'):
            assert len(it.get('options') or []) >= 2, it['id']
(ROOT / 'app' / 'survey.js').write_text('// tools/survey_to_js.py가 만든 파일\nwindow.SURVEY = ' + json.dumps(sv, ensure_ascii=False, indent=1) + ';\n', encoding='utf-8')
print('ok', sv.get('version'), {s['id']: len(s['items']) for s in sv['sections']}, 'interview', len(sv.get('interview', [])))
