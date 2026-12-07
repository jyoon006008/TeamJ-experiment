// tools/survey_to_js.py가 만든 파일
window.SURVEY = {
 "sections": [
  {
   "id": "PRE",
   "when": "과제 전 (연습 전)",
   "title_ko": "사전 설문",
   "intro_ko": "과제를 시작하기 전에 간단한 배경 질문을 드립니다. 정답은 없으니 평소 경험에 가장 가까운 답을 골라 주세요.",
   "items": [
    {
     "id": "PRE1",
     "text_ko": "만 나이를 입력해 주세요.",
     "text_en": "Please enter your age in years.",
     "type": "number",
     "required": true,
     "measures": "표본의 연령",
     "analysis": "기술통계(평균, 표준편차, 범위)로 참가자 특성을 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "PRE2",
     "text_ko": "성별을 선택해 주세요.",
     "text_en": "Please select your gender.",
     "type": "single",
     "options": [
      "여성",
      "남성",
      "기타",
      "응답하지 않음"
     ],
     "options_en": [
      "Female",
      "Male",
      "Other",
      "Prefer not to say"
     ],
     "required": true,
     "measures": "표본의 성별 구성",
     "analysis": "기술통계(빈도, 비율)로 참가자 특성을 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "PRE3",
     "text_ko": "현재 재학 중인 과정을 선택해 주세요.",
     "text_en": "Please select your current degree program.",
     "type": "single",
     "options": [
      "석사과정",
      "박사과정",
      "석박사통합과정",
      "기타"
     ],
     "options_en": [
      "Master's",
      "Doctoral",
      "Integrated Master's–Doctoral",
      "Other"
     ],
     "required": true,
     "measures": "표본의 학위 과정 구성",
     "analysis": "기술통계(빈도, 비율)로 참가자 특성을 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "PRE4",
     "text_ko": "최근 6개월 동안, 논문의 서지 정보(제목, 저자, 저널명 등)를 키보드로 직접 입력한 날은 한 달 평균 대략 며칠이었나요? 참고문헌 관리 도구로 자동 가져오기만 한 날은 제외해 주세요.",
     "text_en": "During the past six months, on approximately how many days per month, on average, did you type bibliographic information for papers, such as titles, authors, or journal names? Exclude days when you only imported this information automatically.",
     "type": "single",
     "options": [
      "전혀 없음(0일)",
      "한 달에 1일 미만",
      "한 달에 1~3일",
      "한 달에 4~9일",
      "한 달에 10~19일",
      "한 달에 20일 이상"
     ],
     "options_en": [
      "None (0 days)",
      "Less than 1 day a month",
      "1–3 days a month",
      "4–9 days a month",
      "10–19 days a month",
      "20 or more days a month"
     ],
     "required": true,
     "measures": "과제와 같은 종류의 작업(서지 정보 직접 타이핑)의 최근 수행 빈도",
     "analysis": "범주별 인원수를 기술한다. 개인별 응답을 수동 블록의 시간·정확도와 나란히 기술적으로 보고한다. 결과는 '최근 6개월 월평균 수행 일수 범주'로 표기한다.",
     "source": "자체 문항"
    },
    {
     "id": "PRE5",
     "text_ko": "최근 6개월 동안, 생성형 AI 도구(ChatGPT 등)를 사용한 날은 한 달 평균 대략 며칠이었나요?",
     "text_en": "During the past six months, on approximately how many days per month, on average, did you use a generative AI tool such as ChatGPT?",
     "type": "single",
     "options": [
      "전혀 없음(0일)",
      "한 달에 1일 미만",
      "한 달에 1~3일",
      "한 달에 4~9일",
      "한 달에 10~19일",
      "한 달에 20일 이상"
     ],
     "options_en": [
      "None (0 days)",
      "Less than 1 day a month",
      "1–3 days a month",
      "4–9 days a month",
      "10–19 days a month",
      "20 or more days a month"
     ],
     "required": true,
     "measures": "최근 생성형 AI 사용 빈도 (교수님 메모: AI 사용 경험)",
     "analysis": "범주별 인원수를 기술한다. 개인별 응답을 PRE6, FINAL4(과제 후 회고 신뢰), FINAL6(전수 대조 자기보고), AI-오류0 소요 시간과 나란히 기술적으로 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "PRE6",
     "text_ko": "평소 생성형 AI 도구가 내놓는 결과를 얼마나 신뢰하나요? (사용 경험이 없거나 적다면 생각하는 정도로 답해 주세요.)",
     "text_en": "How much do you generally trust the outputs of generative AI tools? (If you have little or no experience using them, answer based on your general impression.)",
     "type": "likert7",
     "anchors": [
      "1 = 전혀 신뢰하지 않음",
      "7 = 전적으로 신뢰함"
     ],
     "anchors_en": [
      "1 = Do not trust at all",
      "7 = Trust completely"
     ],
     "required": true,
     "measures": "과제 경험 전의 일반적 생성형 AI 신뢰 성향 (교수님 메모: AI를 신뢰하면서도 모든 칸을 확인하는 참가자 구분)",
     "analysis": "분포와 중앙값을 기술한다. FINAL6(전수 대조 자기보고), FINAL4(과제 후 회고 신뢰), AI-오류0 소요 시간과 개인별로 함께 제시하는 기술적 보고에만 쓴다. FINAL4와의 대응 검정은 하지 않는다(측정 대상과 시점이 다르다).",
     "source": "자체 문항"
    }
   ]
  },
  {
   "id": "POST",
   "when": "각 블록 직후 (두 블록 동일)",
   "title_ko": "방금 마친 작업",
   "intro_ko": "방금 마친 논문 9편의 작업 전체를 떠올려 주세요. 각 문항의 양쪽 끝 뜻을 읽고, 경험에 맞는 위치를 골라 주세요.",
   "items": [
    {
     "id": "TLX1",
     "text_ko": "이 작업은 정신적으로 얼마나 부담스러웠나요?",
     "text_en": "How mentally demanding was the task?",
     "type": "slider100",
     "anchors": [
      "0 = 매우 낮음",
      "100 = 매우 높음"
     ],
     "anchors_en": [
      "0 = Very low",
      "100 = Very high"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 정신적 요구",
     "analysis": "TLX1~6의 비가중 평균(Raw TLX)을 참가자별·블록별로 구하고, 참가자별 블록 차이(수동 vs AI)를 확정 설계의 대응 비교 방법(대응표본 t 검정 / Wilcoxon 부호순위 검정)으로 분석한다. 하위 차원 점수는 블록별 기술통계로 보고한다.",
     "source": "NASA-TLX: Hart & Staveland (1988). 비가중 Raw TLX: Hart (2006). 한국어 문구는 연구팀 번안(기존 한국어판 대조 확인 필요)"
    },
    {
     "id": "TLX2",
     "text_ko": "이 작업은 신체적으로 얼마나 부담스러웠나요?",
     "text_en": "How physically demanding was the task?",
     "type": "slider100",
     "anchors": [
      "0 = 매우 낮음",
      "100 = 매우 높음"
     ],
     "anchors_en": [
      "0 = Very low",
      "100 = Very high"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 신체적 요구",
     "analysis": "Raw TLX 평균에 포함해 블록 간 대응 비교(TLX1과 동일). 하위 차원은 블록별 기술통계.",
     "source": "NASA-TLX: Hart & Staveland (1988). 한국어 문구는 연구팀 번안(확인 필요)"
    },
    {
     "id": "TLX3",
     "text_ko": "이 작업을 하는 동안 시간에 얼마나 쫓긴다고 느꼈나요?",
     "text_en": "How hurried or rushed was the pace of the task?",
     "type": "slider100",
     "anchors": [
      "0 = 매우 낮음",
      "100 = 매우 높음"
     ],
     "anchors_en": [
      "0 = Very low",
      "100 = Very high"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 시간적 요구",
     "analysis": "Raw TLX 평균에 포함해 블록 간 대응 비교(TLX1과 동일). 하위 차원은 블록별 기술통계.",
     "source": "NASA-TLX: Hart & Staveland (1988). 한국어 문구는 연구팀 번안(확인 필요)"
    },
    {
     "id": "TLX4",
     "text_ko": "이 작업에서 요구한 일을 얼마나 성공적으로 해냈다고 느꼈나요? (주의: 왼쪽 끝이 완벽, 오른쪽 끝이 실패)",
     "text_en": "How successful were you in accomplishing what you were asked to do? (Note: left end = Perfect, right end = Failure)",
     "type": "slider100",
     "anchors": [
      "0 = 완벽",
      "100 = 실패"
     ],
     "anchors_en": [
      "0 = Perfect",
      "100 = Failure"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 수행 (높을수록 수행을 낮게 평가)",
     "analysis": "역채점 없이 그대로 Raw TLX 평균에 포함해 블록 간 대응 비교(TLX1과 동일). 하위 차원은 블록별 기술통계.",
     "source": "NASA-TLX: Hart & Staveland (1988). 한국어 문구는 연구팀 번안(확인 필요)"
    },
    {
     "id": "TLX5",
     "text_ko": "방금 마친 작업에서 그 정도의 수행을 해내기 위해 얼마나 열심히 해야 했나요?",
     "text_en": "How hard did you have to work to accomplish your level of performance?",
     "type": "slider100",
     "anchors": [
      "0 = 매우 낮음",
      "100 = 매우 높음"
     ],
     "anchors_en": [
      "0 = Very low",
      "100 = Very high"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 노력",
     "analysis": "Raw TLX 평균에 포함해 블록 간 대응 비교(TLX1과 동일). 하위 차원은 블록별 기술통계.",
     "source": "NASA-TLX: Hart & Staveland (1988). 영문은 원척도 문구, 한국어 문구는 연구팀 번안(확인 필요)"
    },
    {
     "id": "TLX6",
     "text_ko": "이 작업을 하는 동안 좌절감(불안, 짜증, 스트레스 등)을 얼마나 느꼈나요?",
     "text_en": "How insecure, discouraged, irritated, stressed, and annoyed were you during the task?",
     "type": "slider100",
     "anchors": [
      "0 = 매우 낮음",
      "100 = 매우 높음"
     ],
     "anchors_en": [
      "0 = Very low",
      "100 = Very high"
     ],
     "required": true,
     "measures": "주관적 작업 부담: 좌절",
     "analysis": "Raw TLX 평균에 포함해 블록 간 대응 비교(TLX1과 동일). 하위 차원은 블록별 기술통계.",
     "source": "NASA-TLX: Hart & Staveland (1988). 한국어 문구는 연구팀 번안(확인 필요)"
    }
   ]
  },
  {
   "id": "FINAL",
   "when": "두 블록이 모두 끝난 뒤",
   "title_ko": "두 입력 방식에 대한 설문",
   "intro_ko": "오늘 경험한 두 방식, 곧 빈칸에 직접 입력하는 '직접 입력 방식'과 AI가 채운 값을 확인·수정하는 'AI 자동 채우기 방식'을 떠올려 주세요. 비율을 묻는 문항에는 대략적인 값을 표시해 주세요.",
   "items": [
    {
     "id": "FINAL1",
     "text_ko": "같은 종류의 논문 서지 정보 입력 작업을 다시 한다면, 두 방식 중 어느 쪽을 더 선호하나요? (4 = 두 방식을 똑같이 선호)",
     "text_en": "If you did the same kind of bibliographic entry task again, which method would you prefer? (4 = Prefer both equally)",
     "type": "likert7",
     "anchors": [
      "1 = 직접 입력 방식을 매우 선호",
      "7 = AI 자동 채우기 방식을 매우 선호"
     ],
     "anchors_en": [
      "1 = Strongly prefer manual entry",
      "7 = Strongly prefer AI autofill"
     ],
     "required": true,
     "measures": "두 입력 방식에 대한 전반적 선호",
     "analysis": "응답 분포와 중앙값을 보고한다. 중립점 4와 비교하는 양측 일표본 Wilcoxon 부호순위 검정을 한다. 4를 고른 인원수(검정에서 제외됨)를 따로 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL2",
     "text_ko": "직접 입력 방식으로 작업한 9편을 떠올려 주세요. 최종 제출한 90칸(9편 × 10칸) 중 원문과 일치하게 제출된 칸은 몇 %라고 생각하나요?",
     "text_en": "Think of the nine papers you completed with manual entry. Of the 90 fields you finally submitted (9 papers × 10 fields), what percentage do you think matched the source?",
     "type": "slider100",
     "anchors": [
      "0 = 0% (한 칸도 일치하지 않음)",
      "100 = 100% (모든 칸이 일치함)"
     ],
     "anchors_en": [
      "0 = 0% (None matched)",
      "100 = 100% (All matched)"
     ],
     "presentation": "FINAL2와 FINAL3은 다른 문항(FINAL1, FINAL4~7)과 분리해 각각 단독 화면에 한 문항씩 제시하고, 참가자가 실제로 수행한 블록 순서대로 보여 준다(수동 먼저면 FINAL2→FINAL3, AI 먼저면 FINAL3→FINAL2). FINAL 섹션 전체에서 이전 화면으로 돌아가 응답을 수정할 수 없게 한다.",
     "required": true,
     "measures": "수동 블록의 자기추정 최종 정확도 (교수님 제안: 스스로 수행 평가)",
     "analysis": "참가자별 자기추정 정확도의 블록 차이(FINAL2 vs FINAL3)를 확정 설계의 대응 비교 방법(대응표본 t 검정 / Wilcoxon 부호순위 검정)으로 분석한다. (자기추정 − 시스템 기록 실제 최종 정확도)를 퍼센트포인트로 블록별 기술한다. 한계 보고: 먼저 수행한 방식은 각각 8명이다. 먼저 수행한 블록의 회상 간격이 더 길고, 첫 추정치가 다음 추정에 영향을 줄 수 있다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL3",
     "text_ko": "AI 자동 채우기 방식으로 작업한 9편을 떠올려 주세요. 최종 제출한 90칸(9편 × 10칸) 중 원문과 일치하게 제출된 칸은 몇 %라고 생각하나요?",
     "text_en": "Think of the nine papers you completed with AI autofill. Of the 90 fields you finally submitted (9 papers × 10 fields), what percentage do you think matched the source?",
     "type": "slider100",
     "anchors": [
      "0 = 0% (한 칸도 일치하지 않음)",
      "100 = 100% (모든 칸이 일치함)"
     ],
     "anchors_en": [
      "0 = 0% (None matched)",
      "100 = 100% (All matched)"
     ],
     "presentation": "FINAL2와 FINAL3은 다른 문항(FINAL1, FINAL4~7)과 분리해 각각 단독 화면에 한 문항씩 제시하고, 참가자가 실제로 수행한 블록 순서대로 보여 준다(수동 먼저면 FINAL2→FINAL3, AI 먼저면 FINAL3→FINAL2). FINAL 섹션 전체에서 이전 화면으로 돌아가 응답을 수정할 수 없게 한다.",
     "required": true,
     "measures": "AI 블록의 자기추정 최종 정확도",
     "analysis": "FINAL2와 짝지어 참가자별 블록 차이를 확정 설계의 대응 비교 방법(대응표본 t 검정 / Wilcoxon 부호순위 검정)으로 분석한다. (자기추정 − 시스템 기록 실제 최종 정확도)를 퍼센트포인트로 기술한다. 한계는 FINAL2와 동일하게 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL4",
     "text_ko": "AI 자동 채우기 방식의 9편을 작업하는 동안, AI가 처음 채워 둔 값이 원문과 일치할 것이라고 얼마나 신뢰했나요?",
     "text_en": "While working on the nine AI autofill papers, how much did you trust that the values initially filled in by the AI would match the source?",
     "type": "likert7",
     "anchors": [
      "1 = 전혀 신뢰하지 않았음",
      "7 = 전적으로 신뢰했음"
     ],
     "anchors_en": [
      "1 = Did not trust at all",
      "7 = Trusted completely"
     ],
     "required": true,
     "measures": "이번 과제의 AI 초깃값에 대한 신뢰를 과제 후에 회고한 값 (교수님 메모: AI 신뢰). 과제 중 발견한 오류의 영향을 받을 수 있다.",
     "analysis": "분포와 중앙값을 기술한다. 개인별로 PRE5, PRE6, FINAL6(전수 대조 자기보고), AI-오류0 소요 시간과 함께 제시해 '신뢰했다고 응답하면서도 전수 대조했다고 응답한' 참가자를 기술적으로 식별한다. FINAL1과의 관계는 기술적으로만 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL5",
     "text_ko": "AI 자동 채우기 방식으로 작업한 9편을 떠올려 주세요. AI가 채워 화면에 처음 표시한 90칸(9편 × 10칸) 중 원문과 일치했던 칸은 몇 %라고 생각하나요?",
     "text_en": "Think of the nine papers you completed with AI autofill. Of the 90 AI-filled fields initially displayed on the screen (9 papers × 10 fields), what percentage do you think matched the source?",
     "type": "slider100",
     "anchors": [
      "0 = 0% (한 칸도 일치하지 않았음)",
      "100 = 100% (모든 칸이 일치했음)"
     ],
     "anchors_en": [
      "0 = 0% (None matched)",
      "100 = 100% (All matched)"
     ],
     "required": true,
     "measures": "AI 초깃값의 체감 정확도 (최종 제출값 평가인 FINAL3과 구별)",
     "analysis": "분포를 기술하고, 연구자 분석에서만 실제 제시 정확도 66/90 = 73.3%와 기술적으로 비교한다. 오류 발견율·FINAL4와의 관계는 기술적으로만 보고한다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL6",
     "text_ko": "AI 자동 채우기 방식의 9편 중, 제출하기 전에 10칸 모두를 원문과 하나씩 대조한 논문은 대략 몇 편이었나요?",
     "text_en": "Of the nine AI autofill papers, for approximately how many did you compare all ten fields one by one with the source before submitting?",
     "type": "single",
     "options": [
      "0편",
      "1~3편",
      "4~6편",
      "7~8편",
      "9편 모두",
      "기억나지 않음"
     ],
     "options_en": [
      "0 papers",
      "1–3 papers",
      "4–6 papers",
      "7–8 papers",
      "All 9 papers",
      "I don't recall"
     ],
     "required": true,
     "measures": "AI 블록에서 전수 대조를 했다고 회고한 범위의 자기보고 (교수님 메모: AI가 맞아도 모든 칸을 확인하는 사람 구분). 실제 시선을 입증하지는 않는다.",
     "analysis": "범주별 인원수를 보고한다. '9편 모두' 응답자를 '전수 대조했다고 응답한 참가자'로 표기해 PRE5·PRE6·FINAL4, AI-오류0 소요 시간과 개인별로 나란히 기술한다. '기억나지 않음' 인원은 따로 보고하고 이 분류에서 제외한다.",
     "source": "자체 문항"
    },
    {
     "id": "FINAL7",
     "text_ko": "AI 자동 채우기 방식으로 작업한 9편 중, 제출할 때까지 원문과 끝까지 대조하지 않은 칸이 있었다면 해당하는 항목을 모두 골라 주세요. 한 편에서라도 그런 경우가 있었던 항목을 고르면 됩니다. 그런 항목이 없었다면 '없음'만, 기억나지 않으면 '기억나지 않음'만 골라 주세요.",
     "text_en": "Across the nine AI autofill papers, select each field type that, on at least one paper, you had not fully checked against the source by the time you submitted. If there was none, select only 'None'; if you don't recall, select only 'I don't recall'.",
     "type": "multi",
     "options": [
      "제목",
      "제1저자",
      "교신저자",
      "저널명",
      "연도",
      "권",
      "페이지/논문 번호",
      "온라인 게재일",
      "DOI",
      "ISSN",
      "없음",
      "기억나지 않음"
     ],
     "options_en": [
      "Title",
      "First author",
      "Corresponding author",
      "Journal name",
      "Year",
      "Volume",
      "Pages/Article number",
      "Online publication date",
      "DOI",
      "ISSN",
      "None",
      "I don't recall"
     ],
     "exclusive_options": [
      "없음",
      "기억나지 않음"
     ],
     "required": true,
     "measures": "칸 종류별로 제출 시점까지 끝까지 대조하지 않은 경험의 회고 자기보고 (시스템 로그로 잴 수 없음)",
     "analysis": "항목별로 '한 번이라도 끝까지 대조하지 않았다고 응답한 인원 / 유효 응답자 수'('기억나지 않음' 제외)를 기술한다. 시스템 기록의 '놓친 오류 수 / 그 항목에 실제 제시된 오류 수'를 분모와 함께 나란히 기술하며, 분모가 0이면 '해당 없음'으로 둔다. 집계 수준의 기술적 대조만 하고 개별 누락의 원인은 단정하지 않는다. FINAL6과는 개인별 응답 조합을 교차표로 기술만 한다. 두 문항은 대조 단위가 다르므로(FINAL6: 논문 단위로 10칸을 하나씩 대조했는지, FINAL7: 칸 종류별로 제출 시점까지 끝까지 대조했는지) 응답의 일치·불일치를 판정하지 않는다.",
     "source": "자체 문항"
    }
   ]
  }
 ],
 "interview": [
  {
   "id": "I1",
   "question_ko": "오늘 두 가지 방식으로 입력해 보셨는데, 각 방식으로 작업한 경험을 편하게 들려주세요.",
   "question_en": "Today you entered information in two ways. Please tell me about your experience with each method.",
   "purpose": "수동 vs AI 블록의 Raw TLX 차이와 소요 시간 차이를 참가자가 겪은 실제 작업 경험에 연결해 설명한다.",
   "probes": [
    "각 방식에서 특히 신경이 많이 쓰였던 부분이 있었다면 무엇이었나요? / In each method, which part, if any, demanded the most attention or effort?",
    "각 방식에서 시간이 가장 많이 든다고 느낀 부분은 어디였나요? / In each method, which part felt like it took the most time?"
   ]
  },
  {
   "id": "I2",
   "question_ko": "두 방식에 대한 선호 점수를 고를 때 무엇을 고려하셨나요?",
   "question_en": "What did you consider when choosing your preference rating between the two methods?",
   "purpose": "FINAL1에서 어느 한쪽을 선호했거나 4(똑같이 선호)를 고른 근거를 파악하고, 개인별 시간·부담·자기추정 정확도와 연결해 해석한다.",
   "probes": [
    "그 점이 드러난 작업 장면을 하나 들려주세요. / Please describe one moment during the task that illustrates that point.",
    "(한쪽 방식만 언급했을 때만) 다른 방식에서는 그 점이 어땠나요? / (Only if only one method was mentioned) How was that aspect in the other method?"
   ]
  },
  {
   "id": "I3",
   "question_ko": "연습 때 한 논문을 제외하고, AI 자동 채우기 방식으로 작업한 9편 중 기억나는 한 편을 떠올려 주세요. 화면을 처음 본 순간부터 제출할 때까지 무엇을 어떤 순서로 하셨나요?",
   "question_en": "Excluding the practice trial, think of one paper you remember from the nine papers you completed with AI autofill. From the moment you saw the screen until you submitted, what did you do, and in what order?",
   "purpose": "AI 블록의 소요 시간과 FINAL6·FINAL7에서 스스로 보고한 확인 범위를 실제 작업 순서로 이해하고, FINAL4(회고 신뢰)와 확인 행동의 개인별 조합을 기술한다. 떠올린 논문이 어느 오류 조건이었는지는 식별할 수 없으므로 조건별 차이의 설명에는 쓰지 않는다.",
   "probes": [
    "(다음 칸으로 넘어간 장면이 나왔을 때만) 그 칸에서 다음 칸으로 넘어가기 직전에 무엇을 하셨나요? / (Only when the participant describes moving on from a field) What did you do just before moving on from that field?",
    "다른 칸보다 더 오래 보거나 더 빨리 넘긴 칸이 있었다면 어떤 칸이었고, 왜 그랬나요? / If you spent longer on, or moved faster past, some fields, which were they and why?"
   ]
  },
  {
   "id": "I4",
   "question_ko": "연습 때 한 논문을 제외하고, AI 자동 채우기 방식의 9편에서 AI가 채운 값을 직접 고친 적이 있다면 그중 기억나는 장면 하나를 떠올려 주세요. 그 칸에서 무엇을 하셨나요? (진행자 지침: 고친 적이 전혀 없다고 답하면, 값을 그대로 두고 넘어간 칸 하나에서 무엇을 했는지 묻고 두 번째 꼬리 질문은 생략한다.)",
   "question_en": "Excluding the practice trial, if you ever edited an AI-filled value across the nine AI autofill papers, think of one moment you remember. What did you do at that field? (Interviewer note: If the participant reports never editing any value, ask what they did at one field they left as it was, and skip Probe 2.)",
   "purpose": "참가자가 값을 수정하거나 유지할 때 사용했다고 말한 단서와 행동, 수정 직후의 행동을 기술해, AI 블록의 수정·놓친 오류·새로 만든 오류 기록을 해석하는 맥락으로 쓴다. 떠올린 장면의 오류 조건은 식별할 수 없으므로 AI-오류3 vs AI-오류5 차이의 원인으로 단정하지 않는다.",
   "probes": [
    "(판단 근거가 나오지 않았을 때만) 그때 그렇게 하신 데에는 무엇이 영향을 주었나요? / (Only if no reason was given) What guided what you did at that point?",
    "그 값을 고친 다음에는 무엇을 하셨나요? / What did you do next after editing that value?"
   ]
  },
  {
   "id": "I5",
   "question_ko": "제출한 값이 원문과 얼마나 일치했을지 비율로 추정하실 때, 각 방식에서 무엇을 근거로 삼으셨나요?",
   "question_en": "When you estimated what percentage of your submitted values matched the source, what did you base that estimate on for each method?",
   "purpose": "참가자가 설명한 추정 근거를 바탕으로 FINAL2·FINAL3과 실제 최종 정확도의 차이, FINAL5와 실제 초기 일치율(73.3%)의 차이를 해석한다. 근거 진술만으로 차이의 원인을 확정하지 않는다. 꼬리 질문 2는 초깃값 추정 근거가 본 질문이나 꼬리 질문 1에서 아직 나오지 않았을 때만 사용한다.",
   "probes": [
    "그 추정에 영향을 준 장면이 있었다면 들려주세요. / If a particular moment influenced your estimate, please describe it.",
    "(초깃값 추정 근거가 아직 나오지 않았을 때만) AI가 처음 화면에 표시한 값 중 원문과 일치한 비율을 추정할 때는 무엇을 떠올리셨나요? / (Only if not yet mentioned) When estimating what percentage of the AI's initially displayed values matched the source, what came to mind?"
   ]
  }
 ],
 "debrief_ko": "오늘 참여해 주셔서 감사합니다. 마지막으로 이 연구에 대해 설명드리겠습니다. 이 연구는 논문 서지 정보를 직접 입력할 때와 미리 채워진 값을 확인·수정할 때의 시간, 정확도, 작업 부담, 선호를 비교합니다. 화면에 'AI가 채운 값'으로 보인 값은 실제 AI가 만든 것이 아니라 연구자가 미리 만든 값이었습니다. 또한 AI 방식의 9편 중 3편은 원문과 다른 칸이 0개, 3편은 3개, 3편은 5개가 되도록 연구자가 일부러 틀린 값을 넣었고, 제시 순서는 참가자마다 무작위로 정했습니다. 이 사실을 미리 알려 드리면 평소와 다른 방식으로 값을 확인하실 수 있어서, 인터뷰가 끝난 지금 말씀드립니다. 틀린 값을 일부 그대로 두셨더라도 이는 개인의 능력을 평가하려는 것이 아니며, 연구 절차상 개인별 점수는 알려 드리지 않습니다. 아직 참여하지 않은 분들이 이 내용을 미리 알면 결과가 달라질 수 있으니, 실험이 모두 끝날 때까지 다른 사람에게는 이야기하지 말아 주세요. 이 설명을 들으신 뒤 참여를 철회하고 싶으시면 지금 말씀해 주세요. 동의서에 안내된 절차에 따라 처리해 드리겠습니다. 궁금한 점이 있으면 편하게 물어봐 주세요.",
 "version": "debate-20261207-r2"
};
