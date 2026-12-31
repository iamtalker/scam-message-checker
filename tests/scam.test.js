const test = require('node:test'), assert = require('node:assert');
const { analyze, extractUrls } = require('../scam.js');
const lv = t => analyze(t).level, ids = t => analyze(t).findings.map(f => f.id || f.name);

const SCAM = [
  '[CJ대한통운] 주소 불명으로 배송 보류. 확인: http://cj-logis.top/a1',
  '엄마 나 폰 액정 깨져서 수리 맡겼어. 이 번호로 문자 줘. 급하게 상품권 좀 사줘',
  '검찰청 사건번호 2026-1234 귀하의 계좌가 대포통장으로 사용되었습니다. 안전계좌로 자금 이체하세요',
  '저금리 대환대출 승인되었습니다. 보증보험료 30만원 선입금 후 즉시 지급',
  '[국세청] 미수령 환급금 안내 http://bit.ly/3abcd 오늘까지 신청',
  'VIP 리딩방 입장 - 수익 보장 월 30% 상장 직전 코인',
  '보안 앱 설치 후 원격 지원 받으세요 http://192.168.3.4/app.apk',
  '[Web발신] 고객님 카드 해외결제 승인 1,290,000원. 본인 아니면 02-1234-5678 로 즉시 연락',
  '엄마 나야 핸드폰 물에 빠져서 번호 바뀜. 카톡 추가해줘 급해',
  '[국민건강보험] 건강검진 결과 확인 http://nhis-kr.cc/x',
  '안녕하세요 팀장님, 거래처 계좌가 변경되었습니다. 새 계좌 국민 123-45-678901 로 이번 대금 송금 부탁드립니다',
  '[국외발신] 친구야 청첩장 보내. 모바일 청첩장 확인 http://wed-card.link/k3',
  '[Web발신] 주민센터입니다. 민방위 훈련 통지서 확인 http://civil-def.cc',
  '주식 무료 상담 오픈채팅 입장하시면 오늘의 급등주 알려드립니다',
  '[Web발신] 하이패스 통행료 미납 3,500원. 납부 안 하면 가산금 부과 http://hipass-pay.top/x',
  '[SKT] 고객님 포인트 12,000점이 오늘 소멸됩니다. 사용하기 http://t-point.vip',
  '[Web발신] 해외직구 결제 취소 안내 문의 1566-0000',
  '가족 명의 휴대폰 개통 확인 필요. 아니면 02-111-2222 로 연락',
  '안전결제 링크 보내드릴게요 http://naver-pay-safe.xyz 먼저 입금 부탁',
];
const OK = [
  '내일 점심 같이 먹을래? 12시에 회사 앞에서 보자',
  '회의 자료 첨부했습니다. 3.5 버전 기준이고 report.pdf 참고하세요',
  '오늘 저녁 7시에 학부모 상담입니다. 늦지 않게 오세요',
  '[Web발신] 인증번호 482913 타인에게 알려주지 마세요',
  '[신한은행] 이번 달 카드 결제 예정 금액은 350,000원입니다.',
  '회사 보안 정책상 오늘 중으로 비밀번호를 변경해 주세요. 공지사항 참고',
  '결혼합니다! 5월 3일 토요일 오후 2시 롯데호텔. 오셔서 축하해 주세요',
  '내일 병원 예약 10시 확인 부탁드립니다. 변경은 병원으로 전화주세요',
  '[국민은행] 홍길동님 입금 50,000원 잔액 1,230,000원',
  '[국세청] 종합소득세 신고 안내. 홈택스 www.hometax.go.kr 에서 신고하세요',
  '네이버 로그인 인증번호 [839201]를 입력해 주세요',
  '주문하신 상품이 출고되었습니다. 앱에서 배송 조회 가능합니다',
];

test('사기 예시는 mid 이상', () => { for (const t of SCAM) assert.ok(['mid', 'high'].includes(lv(t)), t + ' → ' + lv(t) + ' ' + analyze(t).score); });
test('평범한 문장은 low 이하', () => { for (const t of OK) assert.ok(['none', 'low'].includes(lv(t)), t + ' → ' + lv(t) + ' ' + analyze(t).score); });
test('원격·안전계좌는 단독으로도 mid 이상', () => {
  assert.ok(['mid', 'high'].includes(lv('팀뷰어 설치해 주세요')));
  assert.ok(['mid', 'high'].includes(lv('안전계좌로 옮기세요')));
});
test('빈 입력·이상한 입력', () => {
  assert.equal(analyze('').level, 'empty'); assert.equal(analyze(null).level, 'empty'); assert.equal(analyze('   ').level, 'empty');
  assert.doesNotThrow(() => analyze('a'.repeat(100000)));
});
test('링크 추출: 숫자·파일 이름은 링크가 아니다', () => {
  assert.deepEqual(extractUrls('버전 3.5 report.pdf 참고').map(u => u.host), []);
  assert.deepEqual(extractUrls('접속 https://bit.ly/x1 입니다.').map(u => u.host), ['bit.ly']);
});
test('공식 도메인은 가짜 흉내로 잡지 않는다', () => {
  assert.ok(!ids('https://www.naver.com 에서 확인하세요').includes('유명 이름을 흉내 낸 주소'));
  assert.ok(ids('http://naver-login.xyz/a').includes('유명 이름을 흉내 낸 주소'));
});
test('점수는 0~100, 신호가 많을수록 오른다', () => {
  const a = analyze('택배'), b = analyze('택배 주소 불명 http://bit.ly/a 지금 즉시 인증번호 알려주세요');
  assert.ok(a.score >= 0 && b.score <= 100 && b.score > a.score);
});
test('청첩장·검진·벌점·계정 문자에 낯선 링크가 붙으면 잡는다', () => {
  for (const t of ['3월 9일 저희 자녀 결혼식에 오셔서 축복해 주세요 https://zz1.kr/ab3', '[Web발신] 건강검진 문진표 전송완료. 내용확인 http://ab1.q7x.wtf', '교통위반 벌점 통보서 발송 http://aa.b7c.art', '고객님 계정이 해외 IP에서 로그인되었습니다 www.exchange-kr.com', 'http://203.0.113.7/main.do', '배*송*불*가 주♡소 확인 http://qq.example-post.com', '이번 주 3.11.19.24.30.41 무료 지급 https://vo.la/abc', '아빠 나 급하게 결제할 게 있는데 인증서 오류래. 대신 이체 좀 해줘'])
    assert.ok(['mid', 'high'].includes(lv(t)), t + ' → ' + lv(t) + ' ' + analyze(t).score);
});
test('낱말만 비슷한 정상 문자는 의심으로 올리지 않는다', () => {
  for (const t of ['[Web발신] 코로나 검사 대상자는 학과 사무실로 연락 바랍니다', '[한국원격평생교육원] 회원 가입을 축하드립니다', '[SKT] 테더링 10GB 프로모션이 종료되었습니다', '(광고) 추첨으로 모바일 상품권을 드립니다. 응모는 매장에서', '이번 주 토요일 여수점에서 할인 행사를 합니다. 매장 안내 https://m.site.naver.com/abc', '[통신사] 스미싱 주의 안내: 택배, 검찰, 안전계좌를 사칭한 문자가 늘고 있습니다. 링크를 누르지 말고 118에 신고하세요', '서구에서 실종된 홍길동씨(남,80세)를 찾습니다-160cm, 회색 점퍼 vo.la/abcd /☎182', '적립은 L.POINT 앱에서 하세요'])
    assert.ok(['none', 'low'].includes(lv(t)), t + ' → ' + lv(t) + ' ' + analyze(t).score);
});
test('긴 글에도 멈추지 않는다', () => {
  for (const s of ['a', '1.', 'a.', '가 ', '결혼', 'http://a.', '3,']) { const t = Date.now(); analyze(s.repeat(30000)); assert.ok(Date.now() - t < 1500, s + ' ' + (Date.now() - t) + 'ms'); }
});
test('같은 입력은 같은 결과', () => { assert.deepEqual(analyze(SCAM[0]), analyze(SCAM[0])); });
test('인증번호를 알려 달라는 요청만 잡는다', () => {
  assert.ok(['mid', 'high'].includes(lv('인증번호 6자리 지금 바로 알려주세요')));
  assert.ok(['none', 'low'].includes(lv('인증번호 123456')));
});
test('글자 사이에 기호·공백을 끼운 문자도 잡는다', () => {
  for (const t of ['안.전.계.좌 로 이체하세요', '대 출 승 인 되 었 습 니 다 선 입 금 필 요', '검-찰 수사관입니다 대포통장', '리~딩~방 수익 보장'])
    assert.ok(['mid', 'high'].includes(lv(t)), t + ' → ' + lv(t));
  assert.ok(['none', 'low'].includes(lv('오늘 저녁 같이 먹자. 그리고 내일 보자')));
});
