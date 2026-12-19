// 사기 문자·메시지 점검 엔진. 브라우저와 node 양쪽에서 쓴다. 서버·네트워크 없음.
(function (root) {
  // 신호: id, 이름, 점수, 정규식, 설명. 점수는 "이것만으로도 의심" 정도(0~100).
  const SIGNALS = [
    { id: 'remote', name: '원격 제어·앱 설치 요구', w: 70, re: /(원격|팀뷰어|anydesk|애니데스크|퀵서포트|\.apk|apk\s*(파일|설치)|보안\s*앱\s*설치|앱\s*(을\s*)?설치\s*(후|해)|악성\s*앱)/i, why: '정상 기관은 전화·문자로 앱 설치나 원격 접속을 요구하지 않습니다. 폰 전체를 넘겨주게 됩니다.' },
    { id: 'agency', name: '수사·금융기관 사칭', w: 55, re: /(검찰|검사님?|경찰|수사관|금융감독원|금감원|금융범죄|대포\s*통장|명의\s*도용|범죄\s*(에\s*)?연루|사건\s*번호|출석\s*요구|체포|구속)/, why: '수사기관은 전화로 계좌 이체·현금 인출·"안전계좌"를 요구하지 않습니다.' },
    { id: 'safeacct', name: '안전계좌·자금 보호 이체', w: 80, re: /(안전\s*계좌|국가\s*안전|보호\s*계좌|자금\s*(을\s*)?(보호|검수|검증)|계좌\s*(를\s*)?(동결|지급\s*정지)\s*(해제|풀)|공탁)/, why: '"안전계좌"는 사기범 계좌입니다. 그런 이체는 존재하지 않습니다.' },
    { id: 'parcel', name: '택배·배송 문구', w: 18, re: /(택배|배송|배달|운송장|반송|주소\s*(불명|확인)|미배송|통관|물품\s*보관)/, why: '배송 문자의 주소 확인 링크는 스미싱의 대표 수법입니다.' },
    { id: 'familyphone', name: '가족·지인 사칭 (폰 고장·액정)', w: 60, re: /(엄마|아빠|어머니|아버지|아들|딸|이모|삼촌|할머니).{0,30}(폰|핸드폰|휴대폰|액정|번호).{0,20}(고장|파손|깨져|수리|바꿨|변경|분실)|(폰|핸드폰|휴대폰|액정).{0,10}(고장|파손|깨져|물에).{0,30}(문자|톡|카톡).{0,20}(주|해|받)|(번호|폰|핸드폰).{0,6}(바뀌|바꿨|새로\s*생|변경).{0,25}(카톡|톡|문자).{0,10}(추가|줘|해|보내)/, why: '자녀·가족을 사칭해 새 번호로 문자를 보내고 송금·상품권을 요구하는 수법입니다. 원래 번호로 직접 전화해 확인하세요.' },
    { id: 'kidnap', name: '납치·사고 빙자', w: 70, re: /(납치|인질|사고\s*(가\s*)?(났|나서|합의)|합의금|병원비.{0,10}(급|지금)|딸.{0,10}(데리고|잡고)|아들.{0,10}(데리고|잡고))/, why: '가족이 위급하다며 돈을 요구하면 끊고 가족에게 먼저 직접 연락하세요.' },
    { id: 'loan', name: '대출 권유·선수수료', w: 45, re: /(대출\s*(가능|승인|한도|상담|안내)|저금리\s*(대환|대출)|대환\s*대출|신용\s*(등급)?\s*(상관|무관)|무직자\s*대출|승인\s*(수수료|보증금)|보증\s*보험료|공제\s*(보험|금)|선\s*(입금|납부|이체))/, why: '대출 전에 수수료·보증료·보험료를 먼저 입금하라는 것은 전형적인 대출 사기입니다.' },
    { id: 'invest', name: '투자 리딩방·수익 보장', w: 55, re: /(리딩방|VIP\s*방|종목\s*추천|수익\s*(률\s*)?(보장|확정|인증)|원금\s*보장|월\s*\d+\s*%|일\s*\d+\s*%|무료\s*(리딩|종목|추천)|상장\s*(예정|직전)|선점|내부\s*(정보|자)|코인\s*(리딩|투자)|해외\s*선물|AI\s*(투자|매매)\s*(시스템|프로그램)|급등주|오픈\s*채팅.{0,20}(입장|참여|들어)|(주식|종목|코인).{0,10}무료\s*상담|로또.{0,10}(번호|1등).{0,15}(미리|알려)|VIP\s*입장)/i, why: '수익을 보장하는 투자는 없습니다. 단체방의 수익 인증은 대부분 연출입니다.' },
    { id: 'romance', name: '로맨스·외국인 투자 접근', w: 40, re: /(군의관|해외\s*파병|파병|UN\s*근무|의사\s*(인데|입니다|라고)|사업가\s*(인데|입니다)|유산\s*상속|세관|관세\s*(를|가)|선물\s*(을\s*)?(보냈|발송)).{0,60}|(만난\s*적\s*없|얼굴\s*(을\s*)?(본\s*적\s*없|못)).{0,40}(송금|투자|부탁)/, why: '직접 만난 적 없는 사람이 돈이나 투자를 이야기하면 로맨스 스캠을 의심하세요.' },
    { id: 'gov', name: '정부지원금·환급금 사칭', w: 45, re: /(지원금|재난\s*(지원|소득)|환급금|미수령|민생\s*회복|정부\s*(보조|지원)|세금\s*(환급|미환급)|과태료\s*(조회|납부)|범칙금)/, why: '지원금·환급·과태료 안내 문자의 링크는 확인 없이 열지 마세요. 정부 사이트는 직접 검색해 접속합니다.' },
    { id: 'govname', name: '공공기관 이름', w: 12, re: /(국세청|건강보험|국민연금|금융위|행정안전부|정부24|주민센터|고용보험|근로복지공단)/, why: '기관 이름만으로는 판단할 수 없지만, 링크와 함께 오면 사칭일 수 있습니다.' },
    { id: 'usedtrade', name: '중고거래 안전결제·선입금', w: 50, re: /(안전\s*(결제|거래)\s*(링크|사이트|페이지)|네이버\s*페이\s*(링크|결제)|먼저\s*(입금|송금)|선\s*입금|택배비\s*(입금|보내)|직거래\s*(불가|안\s*됩)|인증\s*(비|료)|예약금\s*(먼저|입금))/, why: '중고거래에서 가짜 안전결제 링크나 먼저 입금을 요구하면 사기입니다. 앱 내 공식 결제만 쓰세요.' },
    { id: 'giftcard', name: '상품권·코인·비대면 현금 요구', w: 65, re: /(상품권|기프트\s*카드|구글\s*(플레이)?\s*(기프트|카드)|문화상품권|해피머니|컬쳐랜드|핀\s*번호|비트코인|USDT|테더|코인\s*(으로)?\s*(송금|보내|구매)|현금\s*(전달|수거|인출).{0,10}(직원|사람|보내))/, why: '상품권 핀번호·코인·현금 전달을 요구하는 정상 기관이나 지인은 없습니다.' },
    { id: 'urgent', name: '긴급·비밀 압박', w: 30, re: /(지금\s*(당장|바로|즉시)|오늘\s*(안에|까지|중)|\d+\s*(분|시간)\s*(이내|안에)|즉시|긴급|마감\s*(임박|직전)|서둘|빨리|비밀|누구에게도|말하지\s*마|통화\s*(중|내용).{0,10}(비밀|발설)|가족에게도)/, why: '시간에 쫓기게 하거나 비밀을 강요하는 것은 판단할 틈을 주지 않으려는 사기 공통 패턴입니다.' },
    { id: 'personal', name: '개인정보·인증번호 요구', w: 60, re: /(인증\s*번호|OTP|보안\s*카드).{0,12}(알려|말해|불러|보내|전송|찍어|대신|확인\s*(해|좀)|사진)|(비밀\s*번호|주민\s*(등록)?\s*번호|CVC|CVV|카드\s*번호|계좌\s*번호).{0,12}(알려|말해|불러|보내|전송|입력|찍어|대신|확인\s*(해|좀)|사진)|신분증\s*(사진|촬영|보내)|(알려|보내).{0,8}(인증\s*번호|OTP)/i, why: '인증번호·OTP·비밀번호를 알려 달라는 요청은 사기입니다. 은행·기관도 묻지 않습니다.' },
    { id: 'cardalert', name: '카드·결제 승인 빙자 (전화 유도)', w: 55, re: /(해외\s*(결제|승인|사용)|결제\s*(승인|완료|되었|됨)|승인\s*(완료|되었)|출금\s*(되었|완료)|자동\s*결제|도용|이상\s*거래).{0,60}(본인\s*(이\s*)?(아니|아닐)|문의|취소|연락|전화|\d{2,4}-\d{3,4}-\d{4})/, why: '"본인이 아니면 이 번호로 연락"하라는 결제 알림은 가짜 상담원에게 연결하는 수법입니다. 카드사 앱·카드 뒷면 번호로 직접 확인하세요.' },
    { id: 'bec', name: '계좌 변경 안내 (거래처·상사 사칭)', w: 50, re: /(계좌\s*(번호\s*)?(가\s*)?(변경|바뀌|바꿨)|새\s*계좌|변경된\s*계좌|계좌\s*로\s*(이번\s*)?(대금|송금|입금)).{0,40}|(대금|송금|입금).{0,20}(새|변경된)\s*계좌/, why: '거래처나 상사가 계좌를 바꿨다는 메일·문자는 대표적인 송금 사기입니다. 기존에 알던 번호로 전화해 확인하기 전에는 송금하지 마세요.' },
    { id: 'event', name: '경조사 알림 사칭 (청첩장·부고)', w: 25, re: /(청첩장|부고|모친상|부친상|빙부상|빙모상|조의|장례식장|돌잔치|초대장)/, why: '청첩장·부고를 가장한 링크는 악성 앱 설치로 이어지는 흔한 스미싱입니다. 보낸 사람에게 직접 전화로 확인하세요.' },
    { id: 'notice', name: '통지서·고지서 사칭', w: 25, re: /(통지서|고지서|민방위|예비군|등기\s*(우편)?|출석\s*(통지|요구)|우편물|과태료|범칙금|세금\s*고지)/, why: '관공서 통지서라며 링크를 열게 하는 문자는 스미싱입니다. 정부24·위택스 등 공식 앱에서 직접 확인하세요.' },
    { id: 'jobscam', name: '고수익 재택·구인 미끼', w: 45, re: /(재택\s*(알바|부업|근무)|부업\s*(추천|모집)|일당\s*\d+\s*만|하루\s*\d+\s*만\s*원|좋아요\s*(알바|미션)|미션\s*(수행|완료)|리뷰\s*알바|대리\s*구매|계좌\s*(대여|빌려)|통장\s*(대여|빌려|양도))/, why: '쉬운 일에 고수익을 주거나 통장을 빌려달라는 제안은 사기·범죄 가담으로 이어집니다.' },
  ];

  // 링크 점검
  const SHORTENERS = ['bit.ly', 'url.kr', 'me2.do', 'han.gl', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'vo.la', 'buly.kr', 'naver.me', 'c11.kr', 'rb.gy', 'cutt.ly', 'ow.ly', 'shorturl.at'];
  const RISKY_TLD = /\.(xyz|top|icu|click|link|buzz|vip|cc|club|shop|live|work|monster|cfd|sbs|cyou)$/i;
  const BRANDS = ['naver', 'kakao', 'toss', 'kbstar', 'shinhan', 'hanabank', 'wooribank', 'nonghyup', 'ibk', 'cj', 'hanjin', 'lotte', 'coupang', 'korea', 'police', 'gov', 'nts', 'hometax', 'nhis', 'epost', 'post'];

  function extractUrls(text) {
    const out = [];
    const re = /((?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s)]*)?)/gi;
    let m;
    while ((m = re.exec(text))) {
      let u = m[1].replace(/[.,;!?]+$/, '');
      // "3.5" 같은 숫자나 파일 이름(abc.txt)을 거른다
      const host = u.replace(/^https?:\/\//i, '').split(/[\/:?#]/)[0].toLowerCase();
      if (!/[a-z]/.test(host.split('.').slice(0, -1).join('.'))) continue;
      if (/\.(txt|doc|docx|pdf|jpg|png|jpeg|hwp|xls|xlsx|zip)$/i.test(host)) continue;
      out.push({ raw: u, host: host });
    }
    return out;
  }

  function linkFindings(text) {
    const res = [];
    for (const { raw, host } of extractUrls(text)) {
      if (SHORTENERS.includes(host)) res.push({ w: 35, name: '단축 링크', detail: raw, why: '단축 주소는 실제 도착지를 숨깁니다. 모르는 사람이 보낸 단축 링크는 열지 마세요.' });
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) res.push({ w: 55, name: 'IP 주소 링크', detail: raw, why: '정상 서비스는 숫자 주소로 안내하지 않습니다.' });
      if (/xn--/.test(host)) res.push({ w: 45, name: '유사 문자(퓨니코드) 도메인', detail: raw, why: '눈에 익은 이름처럼 보이게 만든 가짜 주소일 수 있습니다.' });
      if (RISKY_TLD.test(host)) res.push({ w: 30, name: '의심스러운 도메인 끝', detail: raw, why: '정상 기관·은행은 거의 쓰지 않는 도메인 끝입니다.' });
      const parts = host.split('.');
      // 정부 도메인(.go.kr)은 일반인이 등록할 수 없어 흉내 검사에서 제외
      const trusted = /\.go\.kr$/.test(host);
      const brand = trusted ? null : BRANDS.find(b => parts.slice(0, -1).some(p => p.includes(b)));
      const official = /(\.go\.kr|\.or\.kr|\.ac\.kr|\.co\.kr|\.com|\.kr|\.net)$/.test(host);
      if (brand && (parts.length > 3 || /-/.test(parts.slice(0, -2).join('.')) || /\d/.test(parts[0]) || RISKY_TLD.test(host))) {
        res.push({ w: 50, name: '유명 이름을 흉내 낸 주소', detail: raw, why: '"' + brand + '"가 들어 있지만 공식 주소가 아닐 수 있습니다. 앱이나 직접 검색한 공식 사이트로 확인하세요.' });
      }
      if (/\.apk(\?|$)/i.test(raw)) res.push({ w: 70, name: 'apk 설치 파일 링크', detail: raw, why: '문자 속 링크로 설치 파일을 받게 하는 것은 악성 앱 유포 수법입니다.' });
    }
    return res;
  }

  // 하나의 문자에서 신호를 모은다. 합산은 1-Π(1-p) 로 해서 많이 겹칠수록 100에 가까워진다.
  function analyze(text) {
    text = String(text == null ? '' : text);
    const norm = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    // 글자 사이에 점·공백·기호를 끼워 넣어 검사를 피하는 문자를 위해, 한글 사이의 구분 기호를 뺀 사본도 같이 본다.
    const squashed = norm
      .replace(/(?<=[가-힣])[.\-~_*·•,\/\\|^]+(?=[가-힣])/g, '')
      // 한 글자씩 띄운 낱말("대 출 승 인")만 붙인다. 보통 띄어쓰기는 건드리지 않는다.
      .replace(/(?<![가-힣])(?:[가-힣] ){2,}[가-힣](?![가-힣])/g, m => m.replace(/ /g, ''));
    if (!norm) return { score: 0, level: 'empty', findings: [], advice: [] };
    const findings = [];
    for (const s of SIGNALS) {
      const m = norm.match(s.re) || (squashed !== norm ? squashed.match(s.re) : null);
      if (m) findings.push({ id: s.id, name: s.name, w: s.w, why: s.why, detail: m[0].slice(0, 40) });
    }
    for (const l of linkFindings(norm)) findings.push(l);
    // 링크와 압박/배송이 함께 있으면 가산 (스미싱 조합)
    const ids = new Set(findings.map(f => f.id).filter(Boolean));
    const hasLink = extractUrls(norm).some(u => !/\.go\.kr$/.test(u.host));
    if (hasLink && (ids.has('parcel') || ids.has('gov') || ids.has('govname') || ids.has('urgent') || ids.has('event') || ids.has('notice'))) findings.push({ w: 25, name: '링크 + 배송·지원금·긴급 조합', why: '스미싱의 대표 조합입니다.' });
    let keep = 1;
    for (const f of findings) keep *= 1 - Math.min(f.w, 95) / 100;
    const score = Math.round((1 - keep) * 100);
    const level = score >= 70 ? 'high' : score >= 40 ? 'mid' : score >= 15 ? 'low' : 'none';
    findings.sort((a, b) => b.w - a.w);
    return { score, level, findings, advice: ADVICE[level] };
  }

  const ADVICE = {
    none: ['뚜렷한 사기 신호는 찾지 못했습니다. 그래도 모르는 번호가 돈·정보를 요구하면 직접 확인하세요. 이 점검은 문장 속 패턴만 보므로 "안전"을 보증하지 않습니다.'],
    low: ['약한 의심 신호가 있습니다. 링크는 누르지 말고, 보낸 곳의 공식 앱·번호로 직접 확인하세요.'],
    mid: ['사기일 가능성이 높습니다. 링크·첨부·앱 설치를 하지 말고 답장도 하지 마세요.', '이미 눌렀다면 개인정보를 입력했는지 확인하고, 입력했다면 해당 서비스 비밀번호를 바로 바꾸세요.'],
    high: ['사기로 보입니다. 즉시 통화를 끊고 링크·앱을 열지 마세요. 돈을 보냈다면 바로 112와 해당 은행에 지급정지를 요청하세요.', '이미 앱을 설치했다면 비행기 모드로 바꾸고 삭제한 뒤 118(KISA)로 상담하세요.', '신고·상담: 경찰 112 · 금융감독원 1332 · 한국인터넷진흥원 118 · 사이버범죄 신고 ecrm.police.go.kr'],
  };

  const api = { analyze, extractUrls, SIGNALS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scam = api;
})(typeof self !== 'undefined' ? self : this);
