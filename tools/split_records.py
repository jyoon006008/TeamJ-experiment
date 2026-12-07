"""Firebase 콘솔에서 내보낸 팀 기록을 참가자별 JSON 파일로 나눈다.

사용법
  1) Firebase 콘솔 → Realtime Database → 데이터 → records 줄의 점 세 개(⋮) → JSON 내보내기
  2) python tools/split_records.py 내려받은파일.json [저장할폴더]
     (저장할 폴더를 생략하면 records_out/)

records 노드만 내보낸 파일, 데이터베이스 전체를 내보낸 파일 모두 읽는다.
결과 파일 이름: teamj_<참가자번호>_<sid>.json  (연구자 화면의 'JSON 내려받기'와 같은 내용)
"""
import json
import pathlib
import re
import sys


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = pathlib.Path(sys.argv[1])
    out = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "records_out")
    data = json.loads(src.read_text(encoding="utf-8"))
    records = data.get("records", data) if isinstance(data, dict) else {}
    out.mkdir(parents=True, exist_ok=True)
    n = 0
    for key, rec in sorted(records.items()):
        if not isinstance(rec, dict) or "payload" not in rec:
            continue
        s = json.loads(rec["payload"])
        pid = re.sub(r"[^A-Za-z0-9_-]", "_", str(s.get("pid", "unknown")))
        end = s.get("steps", [{}])[s.get("step", 0)].get("t") == "end" if s.get("steps") else False
        name = f"teamj_{pid}_{key}.json"
        (out / name).write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{name}  {'완료' if end else '중단'}  논문 {len(s.get('trials', []))}편 · 설문 {len(s.get('surveys', []))}개 · 메모 {'있음' if s.get('interview') else '없음'}")
        n += 1
    print(f"{n}명 → {out.resolve()}")


if __name__ == "__main__":
    main()
