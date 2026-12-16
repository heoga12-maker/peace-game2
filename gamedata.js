// 게임 데이터: 국가, 능력 카드(공격 30 · 방어 30), 환경 카드(공격 8 · 해결 8), 퀴즈, 국제 상황 이벤트
// 교과서 근거: 지학사 중학 역사① Ⅵ-2 「민주주의와 인권의 확산」(226~235쪽)
'use strict';

const CATS = {
  mil: { name: '군사', emoji: '🪖', stat: 'military' },
  eco: { name: '경제', emoji: '💰', stat: 'resource' },
  tech: { name: '기술·정보', emoji: '💻', stat: 'tech' },
  dip: { name: '외교·여론', emoji: '🗣️', stat: 'population' },
  env: { name: '환경', emoji: '🌍', stat: null },
};

const STAT_NAMES = { resource: '자원량', tech: '기술력', population: '인구수', military: '군사력' };

// 네 나라 능력치 합은 모두 22 (공정성)
const NATIONS = [
  { id: 'forest', name: '푸른숲 연방', emoji: '🌳', color: '#2e9d5b',
    stats: { resource: 9, tech: 4, population: 6, military: 3 },
    desc: '땅이 넓고 자원이 풍부한 나라. 석유·식량이 넉넉해요.' },
  { id: 'light', name: '빛나래 공화국', emoji: '💡', color: '#e0a100',
    stats: { resource: 3, tech: 9, population: 5, military: 5 },
    desc: '과학 기술이 뛰어난 나라. 환경 기술(미니게임)에 강해요.' },
  { id: 'people', name: '한누리 왕국', emoji: '👥', color: '#3b7dd8',
    stats: { resource: 5, tech: 5, population: 9, military: 3 },
    desc: '사람이 많고 목소리가 큰 나라. 외교·여론 카드에 강해요.' },
  { id: 'rock', name: '굳센바위국', emoji: '🛡️', color: '#c0504d',
    stats: { resource: 5, tech: 4, population: 4, military: 9 },
    desc: '군대가 강한 나라. 하지만 힘을 쓰면 평화 지수가 깎여요.' },
];

// 공격권 30종: grade S(★★★, 정답) 15종 / W(★, 오답) 15종
// style: hard = 강경 공격, soft = 평화적 압박
const ATTACK_CARDS = [
  // 군사 8
  { id: 'a01', cat: 'mil', grade: 'S', power: 5, peace: -8, style: 'hard', name: '군대 국경 집결', desc: '국경에 군대를 모아 겁을 줘요. 전쟁 직전처럼 긴장이 높아져요.' },
  { id: 'a02', cat: 'mil', grade: 'S', power: 5, peace: -8, style: 'hard', name: '전투기 위협 비행', desc: '상대 나라 하늘 가까이 전투기를 날려 위협해요.' },
  { id: 'a03', cat: 'mil', grade: 'S', power: 4, peace: -7, style: 'hard', name: '바닷길 봉쇄', desc: '배가 다니지 못하게 바닷길을 막아요.' },
  { id: 'a04', cat: 'mil', grade: 'S', power: 4, peace: -6, style: 'hard', name: '무기 경쟁 시작', desc: '냉전 때 미국·소련처럼 무기를 경쟁적으로 늘려요(군비 경쟁).' },
  { id: 'a05', cat: 'mil', grade: 'W', power: 3, peace: -6, style: 'hard', name: '작은 국경 충돌', desc: '국경에서 작은 다툼이 일어나요.' },
  { id: 'a06', cat: 'mil', grade: 'W', power: 2, peace: -5, style: 'hard', name: '군사 훈련 과시', desc: '보란 듯이 큰 군사 훈련을 해요.' },
  { id: 'a07', cat: 'mil', grade: 'W', power: 2, peace: -5, style: 'hard', name: '새 무기 시험 발표', desc: '새 무기를 시험했다고 발표해 겁을 줘요.' },
  { id: 'a08', cat: 'mil', grade: 'W', power: 1, peace: -3, style: 'soft', name: '국경 경고 방송', desc: '확성기로 경고 방송만 해요.' },
  // 경제 8
  { id: 'a09', cat: 'eco', grade: 'S', power: 5, peace: -5, style: 'hard', name: '경제 제재', desc: '상대 나라와 돈 거래, 물건 거래를 막아요.' },
  { id: 'a10', cat: 'eco', grade: 'S', power: 5, peace: -6, style: 'hard', name: '석유 공급 중단', desc: '석유를 팔지 않아 공장과 자동차를 멈추게 해요.' },
  { id: 'a11', cat: 'eco', grade: 'S', power: 4, peace: -4, style: 'hard', name: '수출 금지', desc: '꼭 필요한 물건을 팔지 않아요.' },
  { id: 'a12', cat: 'eco', grade: 'S', power: 4, peace: -4, style: 'hard', name: '관세 폭탄', desc: '상대 나라 물건에 세금을 크게 붙여요.' },
  { id: 'a13', cat: 'eco', grade: 'W', power: 3, peace: -3, style: 'soft', name: '투자 철회', desc: '상대 나라에 넣었던 돈을 빼 가요.' },
  { id: 'a14', cat: 'eco', grade: 'W', power: 2, peace: -2, style: 'soft', name: '불매 운동', desc: '상대 나라 물건을 사지 말자고 해요(평화적 압박).' },
  { id: 'a15', cat: 'eco', grade: 'W', power: 2, peace: -2, style: 'soft', name: '물건 값 올리기', desc: '파는 물건 값을 갑자기 올려요.' },
  { id: 'a16', cat: 'eco', grade: 'W', power: 1, peace: -2, style: 'soft', name: '무역 협상 미루기', desc: '약속한 무역 회의를 자꾸 미뤄요.' },
  // 기술·정보 7
  { id: 'a17', cat: 'tech', grade: 'S', power: 5, peace: -7, style: 'hard', name: '해킹 공격', desc: '컴퓨터망에 몰래 들어가 시스템을 멈춰요.' },
  { id: 'a18', cat: 'tech', grade: 'S', power: 4, peace: -6, style: 'hard', name: '가짜 뉴스 퍼뜨리기', desc: '거짓 소식을 퍼뜨려 사람들을 혼란스럽게 해요.' },
  { id: 'a19', cat: 'tech', grade: 'S', power: 4, peace: -5, style: 'hard', name: '기술 몰래 빼내기', desc: '상대 나라의 중요한 기술을 훔쳐요.' },
  { id: 'a20', cat: 'tech', grade: 'W', power: 3, peace: -4, style: 'hard', name: '인터넷 방해', desc: '인터넷을 느리게 만들어 불편하게 해요.' },
  { id: 'a21', cat: 'tech', grade: 'W', power: 2, peace: -3, style: 'soft', name: '위성으로 감시', desc: '인공위성으로 상대 나라를 지켜봐요.' },
  { id: 'a22', cat: 'tech', grade: 'W', power: 2, peace: -2, style: 'soft', name: '기술 나눔 거부', desc: '함께 쓰던 기술을 더 이상 나누지 않아요.' },
  { id: 'a23', cat: 'tech', grade: 'W', power: 1, peace: -2, style: 'soft', name: '스팸 메시지 폭탄', desc: '쓸모없는 메시지를 잔뜩 보내요.' },
  // 외교·여론 7
  { id: 'a24', cat: 'dip', grade: 'S', power: 5, peace: -4, style: 'hard', name: '동맹 끊기 압박', desc: '다른 나라들에게 저 나라와 친하게 지내지 말라고 압박해요.' },
  { id: 'a25', cat: 'dip', grade: 'S', power: 4, peace: -4, style: 'hard', name: '외교관 추방', desc: '상대 나라 외교관을 쫓아내 대화 통로를 막아요.' },
  { id: 'a26', cat: 'dip', grade: 'S', power: 4, peace: -3, style: 'soft', name: '국제 회의에서 고립', desc: '국제 회의에서 상대 나라를 따돌려요.' },
  { id: 'a27', cat: 'dip', grade: 'S', power: 4, peace: -2, style: 'soft', name: '인권 문제 비판 성명', desc: '상대 나라의 차별·인권 문제를 세계에 알려요.' },
  { id: 'a28', cat: 'dip', grade: 'W', power: 2, peace: -3, style: 'soft', name: '선전 방송', desc: '우리 편 이야기만 담은 방송을 보내요.' },
  { id: 'a29', cat: 'dip', grade: 'W', power: 2, peace: -2, style: 'soft', name: '여행 자제 권고', desc: '국민들에게 저 나라에 가지 말라고 해요.' },
  { id: 'a30', cat: 'dip', grade: 'W', power: 1, peace: -1, style: 'soft', name: '항의 성명 발표', desc: '불만을 글로 발표해요.' },
];

// 방어권 30종: 평화적 해결(peace) 20종 / 스스로 지키기(guard) 10종
const DEFENSE_CARDS = [
  // 군사 8
  { id: 'd01', cat: 'mil', grade: 'S', power: 5, style: 'peace', name: '평화 협상 회담', desc: '대표끼리 만나 무기 대신 말로 해결해요.' },
  { id: 'd02', cat: 'mil', grade: 'S', power: 5, style: 'peace', name: '국제기구 중재 요청', desc: '여러 나라가 모인 국제기구에 공정하게 판단해 달라고 해요.' },
  { id: 'd03', cat: 'mil', grade: 'S', power: 4, style: 'peace', name: '군비 축소 제안', desc: '"무기를 함께 줄이자!" 반핵 운동처럼 군비를 줄이자고 제안해요.' },
  { id: 'd04', cat: 'mil', grade: 'S', power: 5, style: 'guard', name: '튼튼한 방어 진지', desc: '방어 시설을 튼튼하게 지어 막아요.' },
  { id: 'd05', cat: 'mil', grade: 'W', power: 3, style: 'guard', name: '국경 경비 강화', desc: '국경을 지키는 사람을 늘려요.' },
  { id: 'd06', cat: 'mil', grade: 'W', power: 2, style: 'peace', name: '휴전 제안', desc: '"일단 멈추고 이야기하자"고 제안해요.' },
  { id: 'd07', cat: 'mil', grade: 'W', power: 2, style: 'peace', name: '반전 평화 시위', desc: '"전쟁 반대!" 시민들이 평화를 외쳐요(반전 평화 운동).' },
  { id: 'd08', cat: 'mil', grade: 'W', power: 2, style: 'guard', name: '공습 경보 대피 훈련', desc: '국민이 안전하게 대피하도록 훈련해요.' },
  // 경제 8
  { id: 'd09', cat: 'eco', grade: 'S', power: 5, style: 'peace', name: '공정 무역 협정', desc: '서로 손해 보지 않도록 공정한 거래 약속을 맺어요.' },
  { id: 'd10', cat: 'eco', grade: 'S', power: 5, style: 'peace', name: '경제 협력 대화', desc: '경제 장관끼리 만나 문제를 풀어요.' },
  { id: 'd11', cat: 'eco', grade: 'S', power: 4, style: 'peace', name: '다른 나라와 무역 넓히기', desc: '여러 나라와 거래해서 한 나라에 기대지 않아요.' },
  { id: 'd12', cat: 'eco', grade: 'S', power: 4, style: 'guard', name: '비상 자원 비축', desc: '미리 모아 둔 식량과 자원으로 버텨요.' },
  { id: 'd13', cat: 'eco', grade: 'W', power: 3, style: 'guard', name: '일자리 지키기 정책', desc: '뉴딜 정책처럼 나라가 일자리를 만들어 국민을 지켜요.' },
  { id: 'd14', cat: 'eco', grade: 'W', power: 2, style: 'peace', name: '국제 노동 기구에 도움 요청', desc: '국제 노동 기구(ILO)에 노동자 보호를 요청해요.' },
  { id: 'd15', cat: 'eco', grade: 'W', power: 2, style: 'guard', name: '우리 물건 아껴 쓰기', desc: '국민이 함께 물건과 자원을 아껴 써요.' },
  { id: 'd16', cat: 'eco', grade: 'W', power: 1, style: 'guard', name: '국산품 애용', desc: '우리나라 물건을 사서 경제를 지켜요.' },
  // 기술·정보 7
  { id: 'd17', cat: 'tech', grade: 'S', power: 5, style: 'guard', name: '보안 시스템 강화', desc: '해킹을 막는 튼튼한 보안 프로그램을 설치해요.' },
  { id: 'd18', cat: 'tech', grade: 'S', power: 4, style: 'peace', name: '국제 사이버 협력', desc: '여러 나라가 함께 사이버 범죄를 막기로 약속해요.' },
  { id: 'd19', cat: 'tech', grade: 'S', power: 4, style: 'peace', name: '사실 확인(팩트 체크) 캠페인', desc: '가짜 뉴스인지 함께 확인하자는 캠페인을 해요.' },
  { id: 'd20', cat: 'tech', grade: 'W', power: 3, style: 'guard', name: '백신 프로그램 설치', desc: '컴퓨터 바이러스를 막는 프로그램을 깔아요.' },
  { id: 'd21', cat: 'tech', grade: 'W', power: 2, style: 'guard', name: '비밀번호 바꾸기', desc: '중요한 비밀번호를 모두 새로 바꿔요.' },
  { id: 'd22', cat: 'tech', grade: 'W', power: 2, style: 'peace', name: '언론 자유 보장', desc: '자유로운 언론이 진실을 알리게 해요.' },
  { id: 'd23', cat: 'tech', grade: 'W', power: 1, style: 'peace', name: '과학자 평화 선언', desc: '폴링 같은 과학자들처럼 "기술은 평화를 위해!"라고 선언해요.' },
  // 외교·여론 7
  { id: 'd24', cat: 'dip', grade: 'S', power: 5, style: 'peace', name: '헬싱키 정신 호소', desc: '"분쟁은 평화적으로!" 헬싱키 최종 의정서의 약속을 떠올리게 해요.' },
  { id: 'd25', cat: 'dip', grade: 'S', power: 4, style: 'peace', name: '세계 여론에 평화 호소', desc: '전 세계 사람들에게 평화를 지지해 달라고 알려요.' },
  { id: 'd26', cat: 'dip', grade: 'S', power: 4, style: 'peace', name: '인권 존중 약속', desc: '마틴 루서 킹, 만델라처럼 모두의 권리를 존중하겠다고 약속해요.' },
  { id: 'd27', cat: 'dip', grade: 'S', power: 4, style: 'peace', name: '평화 노래 콘서트', desc: '밥 딜런, 존 바에즈처럼 노래로 평화의 마음을 전해요.' },
  { id: 'd28', cat: 'dip', grade: 'W', power: 3, style: 'peace', name: '카네이션 평화 행진', desc: '포르투갈 카네이션 혁명처럼 꽃을 들고 평화롭게 행진해요.' },
  { id: 'd29', cat: 'dip', grade: 'W', power: 2, style: 'peace', name: '촛불 평화 집회', desc: '시민들이 촛불을 들고 평화롭게 목소리를 내요.' },
  { id: 'd30', cat: 'dip', grade: 'W', power: 1, style: 'peace', name: '대화 편지 보내기', desc: '"우리 이야기해요" 편지를 보내요.' },
];

// 환경 카드 (미니게임 보상, 나라당 최대 3장)
const ENV_ATTACK_CARDS = [
  { id: 'e01', power: 5, name: '공장 폐수 흘려보내기', desc: '공장의 더러운 물을 강으로 흘려보내요. 강은 이웃 나라로도 흘러가요.' },
  { id: 'e02', power: 5, name: '온실가스 마구 내뿜기', desc: '화석 연료를 마구 태워요. 지구 온난화는 모두에게 와요.' },
  { id: 'e03', power: 5, name: '숲 마구 베기', desc: '돈을 벌려고 숲을 마구 베어요. 산소와 동물이 사라져요.' },
  { id: 'e04', power: 4, name: '미세먼지 날려 보내기', desc: '공장 연기가 바람을 타고 이웃 나라로 가요.' },
  { id: 'e05', power: 4, name: '쓰레기 몰래 수출', desc: '우리 쓰레기를 다른 나라에 떠넘겨요.' },
  { id: 'e06', power: 4, name: '바다에 플라스틱 버리기', desc: '쓰레기가 모여 북태평양 쓰레기 섬처럼 돼요.' },
  { id: 'e07', power: 3, name: '석탄 발전소 늘리기', desc: '값싼 석탄으로 전기를 만들어요. 공기가 더러워져요.' },
  { id: 'e08', power: 3, name: '일회용품 마구 쓰기', desc: '한 번 쓰고 버리는 물건이 산처럼 쌓여요.' },
];
const ENV_DEFENSE_CARDS = [
  { id: 'h01', power: 5, name: '풍력·태양광 발전', desc: '바람과 햇빛으로 깨끗한 전기를 만들어요(교과서: 강원 횡성 풍력 발전소).' },
  { id: 'h02', power: 5, name: '파리 기후 협정 지키기', desc: '온실가스를 줄이기로 한 약속을 지켜요(2015).' },
  { id: 'h03', power: 5, name: '전기차 기술 개발', desc: '기업이 탄소를 줄이는 전기차를 만들어요.' },
  { id: 'h04', power: 4, name: '나무 심기', desc: '숲을 다시 가꿔 공기를 맑게 해요.' },
  { id: 'h05', power: 4, name: '바다 쓰레기 줍기 봉사', desc: '시민들이 함께 바다 쓰레기를 주워요.' },
  { id: 'h06', power: 3, name: '올바른 분리배출', desc: '개인이 재활용품을 바르게 나누어 버려요.' },
  { id: 'h07', power: 3, name: '일회용 컵 줄이기 법', desc: '나라가 일회용품을 줄이는 법을 만들어요.' },
  { id: 'h08', power: 3, name: '환경 교육 캠페인', desc: '시민 단체가 환경 교육으로 관심을 모아요.' },
];

// 퀴즈 24문제 (교과서보다 쉽게). a = 정답 번호(0부터)
const QUIZ = [
  { q: '1964년 미국이 끼어들면서 전 세계에서 "전쟁 반대" 목소리가 커진 전쟁은?', o: ['베트남 전쟁', '제1차 세계 대전', '6·25 전쟁', '걸프 전쟁'], a: 0, e: '미국의 베트남 전쟁 개입을 계기로 여러 나라에서 반전 평화 운동이 시작되었어요.' },
  { q: '핵무기를 반대하고 무기를 줄이자는 운동을 무엇이라고 할까요?', o: ['민권 운동', '반핵 운동', '여성 운동', '노동 운동'], a: 1, e: '핵무기의 위험을 알게 된 사람들이 반핵 운동을 벌였어요. "핵을 동결하라!"' },
  { q: '냉전 시기 미국과 소련이 서로 무기를 경쟁하듯 늘린 것을 무엇이라고 할까요?', o: ['무역 경쟁', '우주 여행', '군비 경쟁', '올림픽'], a: 2, e: '미국과 소련은 직접 싸우지는 않았지만 군비 경쟁으로 서로를 위협했어요.' },
  { q: '"나에게는 꿈이 있습니다" 연설로 유명한 미국 민권 운동 지도자는?', o: ['넬슨 만델라', '밥 딜런', '마틴 루서 킹', '베티 프리단'], a: 2, e: '마틴 루서 킹은 피부색이 아닌 인격으로 평가받는 세상을 꿈꾸었어요.' },
  { q: '남아프리카 공화국에서 인종 차별(아파르트헤이트)에 맞서 싸우고, 나중에 대통령이 된 사람은?', o: ['넬슨 만델라', '오펜하이머', '맬컴 엑스', '루스벨트'], a: 0, e: '넬슨 만델라는 인권 운동을 이끌었고 이후 대통령이 되었어요.' },
  { q: '1964년 미국에서 직장과 공공장소에서 인종 차별을 금지한 법은?', o: ['노동법', '민권법', '환경법', '교육법'], a: 1, e: '민권 운동의 결과 1964년 「민권법」이 만들어졌어요.' },
  { q: '미국 흑인들이 차별에 맞서 한 일상적인 저항 방법은?', o: ['버스 승차 거부', '세금 올리기', '전쟁 선포', '무기 개발'], a: 0, e: '흑인들은 버스 타기를 거부하는 등 평화적인 방법으로 차별에 맞섰어요.' },
  { q: '1968년 프랑스에서 대학생과 노동자들이 자유와 민주주의를 외친 운동은?', o: ['카네이션 혁명', '68 운동', '헤이마켓 사건', '뉴딜 정책'], a: 1, e: '68 운동은 전 세계로 퍼져 다른 저항 운동에 영향을 주었어요.' },
  { q: '포르투갈 시민들이 독재에 저항한 군인들에게 꽃을 달아 주었던 혁명은?', o: ['장미 혁명', '카네이션 혁명', '촛불 혁명', '산업 혁명'], a: 1, e: '시민들이 카네이션을 달아 주며 지지해서 "카네이션 혁명"이라 불러요.' },
  { q: '1975년 미국·소련·유럽 나라들이 "분쟁은 평화적으로 해결하자"고 약속한 문서는?', o: ['파리 기후 협정', '교토 의정서', '헬싱키 최종 의정서', '리우 선언'], a: 2, e: '헬싱키 최종 의정서에는 무력 사용 중단, 분쟁의 평화적 해결, 인권 존중이 담겼어요.' },
  { q: '다음 중 헬싱키 최종 의정서의 내용이 아닌 것은?', o: ['무력 사용과 위협 중단', '분쟁의 평화적 해결', '인권 존중', '무기를 더 많이 만들기'], a: 3, e: '헬싱키 최종 의정서는 무기가 아니라 평화와 인권을 약속했어요.' },
  { q: '1980년 광주에서 학생과 시민들이 민주화를 요구하며 일어난 운동은?', o: ['3·1 운동', '5·18 민주화 운동', '6·25 전쟁', '4·19 혁명'], a: 1, e: '5·18 민주화 운동은 이후 한국 민주화 운동의 바탕이 되었어요.' },
  { q: '1919년에 노동 문제를 다루기 위해 만들어진 국제기구는?', o: ['국제 노동 기구(ILO)', '세계 보건 기구(WHO)', '국제 올림픽 위원회', '유럽 연합(EU)'], a: 0, e: '국제 노동 기구(ILO)는 노동자의 권리를 지키기 위해 만들어졌어요.' },
  { q: '5월 1일 "노동절(근로자의 날)"은 어떤 사건에서 시작되었을까요?', o: ['헤이마켓 사건', 'YH 무역 사건', '68 운동', '카네이션 혁명'], a: 0, e: '1886년 시카고 노동자들의 8시간 노동 요구 시위(헤이마켓 사건)가 기원이에요.' },
  { q: '베티 프리단 같은 여성 운동가들이 주장한 것은?', o: ['남녀평등', '전쟁 찬성', '노예 제도', '핵무기 개발'], a: 0, e: '여성 운동가들은 남녀평등과 차별 금지를 주장했어요.' },
  { q: '제2차 세계 대전 중 여성의 사회 진출이 늘어난 까닭은?', o: ['전쟁에 나간 남성의 일자리를 채워서', '학교가 모두 문을 닫아서', '여성만 투표해서', '공장이 사라져서'], a: 0, e: '전쟁 중 여성들이 남성의 일자리를 채우며 사회 진출이 활발해졌어요.' },
  { q: '석유·석탄 같은 화석 연료를 많이 써서 온실가스가 늘어나면 생기는 현상은?', o: ['지구 온난화', '빙하기', '지진', '일식'], a: 0, e: '온실가스가 늘어 지구가 더워지는 것을 지구 온난화라고 해요.' },
  { q: '하와이와 캘리포니아 사이 바다에 쓰레기가 모여 생긴 곳은?', o: ['북태평양 쓰레기 섬', '사하라 사막', '아마존 숲', '남극 기지'], a: 0, e: '바다로 흘러간 쓰레기가 해류를 따라 모여 거대한 쓰레기 섬이 되었어요.' },
  { q: '2015년 모든 나라가 온실가스를 줄이기로 약속한 협정은?', o: ['헬싱키 최종 의정서', '파리 기후 협정', '민권법', '인간 환경 선언'], a: 1, e: '파리 기후 협정은 지구 평균 기온 상승을 2℃보다 낮게 유지하는 것이 목표예요.' },
  { q: '1992년 "환경을 지키면서 발전하자(지속가능한 개발)"고 약속한 선언은?', o: ['리우 선언', '교토 의정서', '파리 기후 협정', '헬싱키 의정서'], a: 0, e: '리우 선언에는 150여 개국이 참여했어요.' },
  { q: '환경 문제를 해결하려면 어떻게 해야 할까요?', o: ['한 나라만 열심히 하면 된다', '여러 나라가 함께 노력해야 한다', '아무것도 안 해도 된다', '쓰레기를 다른 나라로 보낸다'], a: 1, e: '환경 문제는 전 인류의 문제라서 여러 나라가 함께 해결해야 해요.' },
  { q: '바람의 힘으로 전기를 만드는 친환경 발전은?', o: ['석탄 발전', '풍력 발전', '석유 발전', '원자 폭탄'], a: 1, e: '풍력 발전은 온실가스를 거의 내뿜지 않는 친환경 에너지예요.' },
  { q: '개인이 환경을 위해 할 수 있는 일로 알맞은 것은?', o: ['일회용품 많이 쓰기', '올바른 분리배출', '쓰레기 아무 데나 버리기', '전기 켜 두기'], a: 1, e: '개인은 분리배출, 자원 아끼기, 환경 봉사로 환경 보호에 함께할 수 있어요.' },
  { q: '반전 노래로 평화를 외쳐 반전 운동에 영향을 준 가수는?', o: ['밥 딜런', '마틴 루서 킹', '넬슨 만델라', '오펜하이머'], a: 0, e: '밥 딜런, 존 바에즈 같은 가수들이 노래로 반전 평화를 외쳤어요.' },
];

// 국제 상황 이벤트 15종. mods = 이번 라운드 규칙 변화, now = 즉시 효과
const EVENTS = [
  { id: 'oil', title: '석유 값이 크게 올랐어요!', emoji: '🛢️', link: '화석 연료 사용 증가',
    text: '석유가 부족해져 값이 크게 올랐어요. 자원이 적은 나라가 힘들어요.',
    effect: '자원량 5 이하 나라 국력 −8 · 협력 성공하면 국력 +5 추가',
    now: { powerIfStatLE: { stat: 'resource', le: 5, power: -8 } }, mods: { coopPowerExtra: 5 } },
  { id: 'arms', title: '군비 경쟁이 시작됐어요', emoji: '🚀', link: '냉전과 핵무기 경쟁',
    text: '나라들이 앞다투어 무기를 늘리고 있어요. 긴장이 높아졌어요.',
    effect: '군사 공격 카드 힘 +1 · 대신 공격하면 평화 감소 2배',
    mods: { catPower: { mil: 1 }, atkPeaceMult: 2 } },
  { id: 'antiwar', title: '반전 평화 운동이 퍼져요', emoji: '☮️', link: '베트남 전쟁 반대 시위',
    text: '세계 곳곳에서 "전쟁 반대!"를 외치는 사람들이 거리로 나왔어요.',
    effect: '공격하면 평화 −5 추가 · 이번 라운드 공격하지 않은 나라 평화 +5',
    mods: { atkPeaceExtra: -5, noAttackExtra: 5 } },
  { id: 'nofreeze', title: '"핵을 동결하라!"', emoji: '☢️', link: '반핵 운동',
    text: '과학자와 시민들이 핵무기를 멈추자고 외치고 있어요.',
    effect: '강경 공격 카드 쓰면 평화 −5 추가 · 협력하면 평화 +5 추가',
    mods: { hardAtkPeaceExtra: -5, coopPeaceExtra: 5 } },
  { id: 'helsinki', title: '헬싱키 회의가 열려요', emoji: '🤝', link: '헬싱키 최종 의정서(1975)',
    text: '여러 나라가 모여 "분쟁은 평화적으로 해결하자"고 약속하려 해요.',
    effect: '평화적 방어 평화 +5 추가 · 협력하면 평화 +5 추가',
    mods: { peacefulDefExtra: 5, coopPeaceExtra: 5 } },
  { id: 'civil', title: '민권 운동의 목소리', emoji: '✊', link: '마틴 루서 킹, 넬슨 만델라',
    text: '"모든 사람은 평등하다!" 차별에 반대하는 목소리가 세계로 퍼져요.',
    effect: '외교·여론 카드 힘 +1 · 평화적 방어 평화 +3 추가',
    mods: { catPower: { dip: 1 }, peacefulDefExtra: 3 } },
  { id: 'ilo', title: '국제 노동 기구 회의', emoji: '👷', link: '국제 노동 기구(ILO)',
    text: '노동자의 권리를 지키자는 국제 회의가 열렸어요.',
    effect: '인구수 6 이상 나라 국력 +5 · 협력하면 평화 +3 추가',
    now: { powerIfStatGE: { stat: 'population', ge: 6, power: 5 } }, mods: { coopPeaceExtra: 3 } },
  { id: 'depression', title: '경제 대공황이 닥쳤어요', emoji: '📉', link: '대공황과 뉴딜 정책',
    text: '세계 경제가 갑자기 어려워졌어요. 함께 이겨 내야 해요.',
    effect: '모든 나라 국력 −5 · 협력 성공하면 국력 +5 추가',
    now: { powerAll: -5 }, mods: { coopPowerExtra: 5 } },
  { id: 'border', title: '국경 분쟁 소문', emoji: '⚠️', link: '냉전 시기 여러 지역의 무력 충돌',
    text: '"저 나라가 쳐들어온대!" 소문이 돌아요. 진짜일까요?',
    effect: '군사 카드 힘 +1 (유혹!) · 평화적 방어 평화 +3 추가',
    mods: { catPower: { mil: 1 }, peacefulDefExtra: 3 } },
  { id: 'heat', title: '폭염과 가뭄', emoji: '🔥', link: '지구 온난화와 기상 이변',
    text: '지구 온난화로 기록적인 폭염과 가뭄이 찾아왔어요.',
    effect: '모든 나라 환경 −5, 지구 −5 · 환경 해결 카드 효과 2배',
    now: { envAll: -5, earth: -5 }, mods: { envHealMult: 2 } },
  { id: 'trash', title: '바다 위 쓰레기 섬', emoji: '🧴', link: '북태평양 쓰레기 섬',
    text: '바다에 버린 쓰레기가 모여 거대한 섬이 되었어요.',
    effect: '지구 −5 · 환경 공격의 부메랑 확률 80%',
    now: { earth: -5 }, mods: { boomerang: 0.8 } },
  { id: 'paris', title: '파리 기후 회의', emoji: '🌡️', link: '파리 기후 협정(2015)',
    text: '모든 나라가 온실가스를 줄이자는 회의가 열렸어요.',
    effect: '"환경 공동 대응" 협력 성공 시 지구 +10, 두 나라 환경 +5',
    mods: { coopEnvEarth: 10 } },
  { id: 'rio', title: '리우 회의', emoji: '🌱', link: '리우 선언(1992), 지속가능한 개발',
    text: '환경을 지키면서 발전하자는 약속을 하는 회의가 열렸어요.',
    effect: '"지구 살리기"(환경 해결 카드 사용) 평화 +5 추가',
    mods: { healPeaceExtra: 5 } },
  { id: 'greentech', title: '전기차·풍력 기술 발전', emoji: '🔋', link: '온실가스 감축 기술',
    text: '깨끗한 에너지 기술이 크게 발전했어요.',
    effect: '모든 나라 환경 +3 · 미니게임 성공 구간이 넓어져요',
    now: { envAll: 3 }, mods: { miniBonus: 0.06 } },
  { id: 'calm', title: '조용한 평화의 시기', emoji: '🕊️', link: '헬싱키 의정서의 정신',
    text: '큰 사건 없이 평화로운 시간이 이어져요.',
    effect: '모든 나라 평화 +2',
    now: { peaceAll: 2 }, mods: {} },
];

const COOP_TYPES = {
  resource: { name: '자원 나눔', emoji: '📦', desc: '서로 부족한 자원을 나눠요.' },
  tech: { name: '기술 공유', emoji: '🔧', desc: '좋은 기술을 함께 써요.' },
  peace: { name: '평화 조약', emoji: '📜', desc: '서로 공격하지 않기로 약속해요.' },
  env: { name: '환경 공동 대응', emoji: '🌏', desc: '함께 환경 문제를 해결해요.' },
};

const RULES = [
  { title: '🎯 게임의 목표', body: '우리 나라의 <b>협력 능력 지수</b>를 가장 높게 만들면 우승! 힘이 센 나라가 아니라 <b>평화롭고 협력을 잘하는 나라</b>가 이겨요. 다른 나라 점수는 마지막 발표 때까지 비밀이에요.' },
  { title: '🃏 1단계: 캐릭터 만들기', body: '퀴즈 4문제를 풀어요. 문제마다 능력 카드 1장! 맞히면 강한 카드(★★★), 틀리면 약한 카드(★). 모두 <b>공격권 2장 + 방어권 2장</b>을 받아요.' },
  { title: '🏳️ 2단계: 나라 고르기', body: '나라는 4개, 나라마다 최대 7명(선착순). 나라마다 자원량·기술력·인구수·군사력이 달라요. 능력치가 높은 분야의 카드는 힘이 더 세져요.' },
  { title: '🌐 3단계: 라운드', body: '매 라운드 <b>국제 상황</b>이 발표돼요. 우리 나라 친구들과 회의해서 <b>공격·협력·미니게임·지구 살리기</b> 중 무엇을 할지 정해요. 모든 행동은 <b>과반수 찬성</b>이 있어야 실행돼요. 공격을 안 하는 것도 좋은 선택이에요!' },
  { title: '🛡️ 공격과 방어', body: '공격을 받으면 40초 안에 방어 카드를 골라 과반수로 정해요. 같은 분야 카드로 막으면 힘 +2! <b>평화적 해결 카드</b>(대화, 중재, 평화 호소)로 막으면 평화 지수가 올라요.' },
  { title: '🌍 환경 미니게임', body: '타이밍 맞추기에 성공하면 환경 카드를 얻어요(나라당 최대 3장). 환경 공격은 상대를 괴롭히지만 <b>부메랑</b>처럼 모든 나라에게 돌아올 수 있어요. 해결 카드로 막거나 "지구 살리기"에 쓸 수 있어요.' },
  { title: '🏆 협력 능력 지수', body: '평화 지수 + 협력 성공×8 + 평화적 방어×5 + 환경 지수×0.5 + 국력×0.3 − 공격 횟수×5. 공격으로 국력을 빼앗을 수는 있지만 잃는 것이 더 많아요.' },
];

const REFLECTION = [
  '우리 나라는 공격과 협력 중 어떤 선택을 더 많이 했나요? 그 까닭은 무엇이었나요?',
  '환경 카드의 "부메랑"을 겪으며, 환경 문제를 한 나라가 해결할 수 없는 까닭을 이야기해 봅시다.',
  '헬싱키 최종 의정서의 "분쟁의 평화적 해결"을 게임 속 우리 행동과 비교해 봅시다.',
];

module.exports = { CATS, STAT_NAMES, NATIONS, ATTACK_CARDS, DEFENSE_CARDS, ENV_ATTACK_CARDS, ENV_DEFENSE_CARDS, QUIZ, EVENTS, COOP_TYPES, RULES, REFLECTION };
