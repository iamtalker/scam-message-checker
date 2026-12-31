// 사기 문자·메시지 점검 엔진. 브라우저와 node 양쪽에서 쓴다. 서버·네트워크 없음.
(function (root) {
  // 신호: id, 이름, 점수, 정규식, 설명. 점수는 "이것만으로도 의심" 정도(0~100).
  const SIGNALS = [
    { id: 'remote', name: '원격 제어·앱 설치 요구', w: 70, re: /(원격\s*(제어|지원|접속|조종|으로)|팀뷰어|anydesk|애니데스크|퀵서포트|\.apk|apk\s*(파일|설치)|보안\s*앱\s*설치|앱\s*(을\s*)?설치\s*(후|하고).{0,15}(접속|연결|통화|인증|로그인))/i, why: '정상 기관은 전화·문자로 앱 설치나 원격 접속을 요구하지 않습니다. 폰 전체를 넘겨주게 됩니다.' },
    { id: 'agency', name: '수사·금융기관 사칭', w: 55, re: /(검찰(청|입니다|에서)|(중앙|지방|담당)\s*검사(?!소|실|장)|검사(입니다|인데)|경찰(서|관)|수사관|금융감독원|금감원|금융범죄|대포\s*통장|명의\s*(가\s*)?도용|범죄\s*(에\s*)?연루|사건\s*번호|출석\s*요구|체포|구속\s*(영장|수사|됩|될))/, why: '수사기관은 전화로 계좌 이체·현금 인출·"안전계좌"를 요구하지 않습니다.' },
    { id: 'safeacct', name: '안전계좌·자금 보호 이체', w: 80, re: /(안전\s*계좌|국가\s*안전|보호\s*계좌|자금\s*(을\s*)?(보호|검수|검증)|계좌\s*(를\s*)?(동결|지급\s*정지)\s*(해제|풀)|공탁)/, why: '"안전계좌"는 사기범 계좌입니다. 그런 이체는 존재하지 않습니다.' },
    { id: 'parcel', name: '택배·배송 문구', w: 18, re: /(택배|(?<!무료|무료 |정기|정기 )배송|미\s*배달|배달\s*(불가|되지|실패)|운송장|송장\s*번호|반송|주소\s*(불명|확인|지\s*(미|확인)|불\s*일치)|도로명\s*불일치|통관|물품\s*보관|보관\s*중)/, why: '배송 문자의 주소 확인 링크는 스미싱의 대표 수법입니다.' },
    { id: 'familyphone', name: '가족·지인 사칭 (폰 고장·액정)', w: 60, re: /(엄마|아빠|어머니|아버지|아들|딸|이모|삼촌|할머니).{0,30}(폰|핸드폰|휴대폰|액정|번호).{0,20}(고장|파손|깨져|수리|바꿨|변경|분실)|(폰|핸드폰|휴대폰|액정).{0,10}(고장|파손|깨져|물에).{0,30}(문자|톡|카톡).{0,20}(주|해|받)|(번호|폰|핸드폰).{0,6}(바뀌|바꿨|새로\s*생|변경).{0,25}(카톡|톡|문자).{0,10}(추가|줘|해|보내)/, why: '자녀·가족을 사칭해 새 번호로 문자를 보내고 송금·상품권을 요구하는 수법입니다. 원래 번호로 직접 전화해 확인하세요.' },
    { id: 'kidnap', name: '납치·사고 빙자', w: 70, re: /(납치|인질로?\s*잡|사고\s*(가\s*)?(났|나서).{0,30}(합의|병원비|입금|송금|돈)|합의금|병원비.{0,10}(급|지금)|딸.{0,10}(데리고|잡고)|아들.{0,10}(데리고|잡고))/, why: '가족이 위급하다며 돈을 요구하면 끊고 가족에게 먼저 직접 연락하세요.' },
    { id: 'loan', name: '대출 권유·선수수료', w: 45, re: /(대출\s*(가능|승인|한도|상담)|저금리\s*(대환|대출|특별)|대환\s*(대출|및|자금)|신용\s*(등급)?\s*(상관|무관|관계\s*없)|무직자\s*대출|승인\s*(수수료|보증금|대상)|대상자로?\s*선정|(특례|특별|긴급)\s*(보증\s*)?(지원\s*)?(무이자\s*)?(대출|승인|안내|지원)|행복\s*기금|지원\s*자금|무이자\s*대출|보증\s*보험료|선\s*(입금|납부|이체)|(소액|급전).{0,25}(필요|당일|문의)|한도.{0,40}금리|금리.{0,40}한도|정부.{0,14}(정책|지원|특례).{0,20}(자금|상품|대출)|(생활|경영)\s*안정\s*자금|서민\s*(지원|금융|형)|당일\s*대출|카드\s*대출\s*24)/, why: '대출 전에 수수료·보증료·보험료를 먼저 입금하라는 것은 전형적인 대출 사기입니다.' },
    { id: 'invest', name: '투자 리딩방·수익 보장', w: 50, re: /(리딩방|VIP\s*방|종목\s*(을\s*)?(추천|공개|무료)|수익\s*(률\s*)?(보장|확정|인증|\d{2,})|원금\s*(보장|손실\s*없)|월\s*\d+\s*%\s*(수익|이상)|무료\s*(리딩|종목)|상장\s*(예정|직전)|선점하|내부\s*(정보|자료)|코인\s*(리딩|투자)|해외\s*선물|AI\s*(투자|매매)\s*(시스템|프로그램)|급등\s*(주|예상|종목)|수혜주|매집|동전주|세력주|오픈\s*채팅.{0,20}(입장|참여|들어)|(주식|종목|코인).{0,10}무료\s*상담|로또.{0,10}(번호|1등).{0,15}(미리|알려|무료|보내)|VIP\s*입장|(투자|코인|주식).{0,20}(수익이?\s*(났|나서)|벌었|대박)|소개해\s*(드린|준).{0,10}(코인|주식|투자))/i, why: '수익을 보장하는 투자는 없습니다. 단체방의 수익 인증은 대부분 연출입니다.' },
    { id: 'romance', name: '로맨스·외국인 투자 접근', w: 40, re: /(군의관|해외\s*파병|파병|UN\s*근무|의사\s*(인데|입니다|라고)|사업가\s*(인데|입니다)|유산\s*상속|세관|관세\s*(를|가)|선물\s*(을\s*)?(보냈|발송)).{0,60}|(만난\s*적\s*없|얼굴\s*(을\s*)?(본\s*적\s*없|못)).{0,40}(송금|투자|부탁)/, why: '직접 만난 적 없는 사람이 돈이나 투자를 이야기하면 로맨스 스캠을 의심하세요.' },
    { id: 'gov', name: '정부지원금·환급금 사칭', w: 25, re: /(지원금|재난\s*(지원|소득)|환급|미수령|민생\s*회복|정부\s*(보조|지원)|과태료\s*(조회|납부)|범칙금|피해\s*보상금|보상\s*(지급|신청))/, why: '지원금·환급·과태료 안내 문자의 링크는 확인 없이 열지 마세요. 정부 사이트는 직접 검색해 접속합니다.' },
    { id: 'govname', name: '공공기관 이름', w: 12, re: /(국세청|건강\s*보험|국민\s*연금|금융위|행정안전부|경찰청|정부\s*24|주민센터|고용보험|근로복지공단|질병관리청|교통\s*민원|경찰\s*교통|이파인)/, why: '기관 이름만으로는 판단할 수 없지만, 링크와 함께 오면 사칭일 수 있습니다.' },
    { id: 'usedtrade', name: '중고거래 안전결제·선입금', w: 50, re: /(안전\s*(결제|거래)\s*(링크|사이트|페이지)|네이버\s*페이\s*(링크|결제)|먼저\s*(입금|송금)|선\s*입금|택배비\s*(입금|보내)|직거래\s*(불가|안\s*됩)|인증\s*(비|료)|예약금\s*(먼저|입금))/, why: '중고거래에서 가짜 안전결제 링크나 먼저 입금을 요구하면 사기입니다. 앱 내 공식 결제만 쓰세요.' },
    { id: 'giftcard', name: '상품권·코인·비대면 현금 요구', w: 65, re: /((상품권|기프트\s*카드|구글\s*(플레이)?\s*(기프트|카드)|문화상품권|해피머니|컬쳐랜드).{0,20}(사\s*(줘|서|다|주)|좀|부탁|구매\s*(해|후)|번호|찍어|사진|대신)|핀\s*번호|(비트코인|USDT|테더(?!링)|코인)\s*((으)?로)?\s*(송금|보내|입금|구매\s*(해|후))|현금\s*(전달|수거|인출).{0,10}(직원|사람|보내))/i, why: '상품권 핀번호·코인·현금 전달을 요구하는 정상 기관이나 지인은 없습니다.' },
    { id: 'urgent', name: '긴급·비밀 압박', w: 15, re: /(지금\s*(당장|바로|즉시)|오늘\s*(안에|까지|중)|\d+\s*(분|시간)\s*(이내|안에)|즉시|긴급|급히|급하게|마감\s*(임박|직전)|서둘|비밀(?!\s*번호)|누구에게도|말하지\s*마|가족에게도)/, why: '시간에 쫓기게 하거나 비밀을 강요하는 것은 판단할 틈을 주지 않으려는 사기 공통 패턴입니다.' },
    { id: 'personal', name: '개인정보·인증번호 요구', w: 60, re: /(인증\s*번호|OTP|보안\s*카드).{0,12}(알려\s*(줘|주세|주시|달)|말해|불러|보내\s*(줘|주세|주시|달)|전송해|찍어|대신|사진)|(비밀\s*번호|주민\s*(등록)?\s*번호|CVC|CVV|카드\s*번호|계좌\s*번호).{0,12}(알려\s*(줘|주세|주시|달)|말해|불러|보내\s*(줘|주세|주시|달)|찍어|대신|사진)|(신분증|민증|주민증|신용\s*카드).{0,12}(사진|촬영|보내\s*(줘|주)|앞\s*뒤|앞\s*면|찍)|(알려|보내)\s*(줘|주세|주시|달).{0,8}(인증\s*번호|OTP)/i, why: '인증번호·OTP·비밀번호를 알려 달라는 요청은 사기입니다. 은행·기관도 묻지 않습니다.' },
    { id: 'cardalert', name: '카드·결제 승인 빙자 (전화 유도)', w: 55, re: /(해외\s*(직구\s*)?(결제|승인|사용)|결제\s*(승인|완료|되었|됨|취소)|승인\s*(완료|되었)|출금\s*(되었|완료)|자동\s*결제|도용|이상\s*거래).{0,60}(본인\s*(이\s*)?(아니|아닐)|문의|취소|연락|전화|\d{2,4}-\d{3,4}-\d{4})/, why: '"본인이 아니면 이 번호로 연락"하라는 결제 알림은 가짜 상담원에게 연결하는 수법입니다. 카드사 앱·카드 뒷면 번호로 직접 확인하세요.' },
    { id: 'bec', name: '계좌 변경 안내 (거래처·상사 사칭)', w: 50, re: /(계좌\s*(번호\s*)?(가\s*)?(변경|바뀌|바꿨)|새\s*계좌|변경된\s*계좌|계좌\s*로\s*(이번\s*)?(대금|송금|입금)).{0,40}|(대금|송금|입금).{0,20}(새|변경된)\s*계좌/, why: '거래처나 상사가 계좌를 바꿨다는 메일·문자는 대표적인 송금 사기입니다. 기존에 알던 번호로 전화해 확인하기 전에는 송금하지 마세요.' },
    { id: 'event', name: '경조사 알림 사칭 (청첩장·부고)', w: 25, re: /(청첩장|(?<!신문\s?)부고|모친상|부친상|빙부상|빙모상|조의|장례식장|돌잔치|초대장|별세|소천|빈소|(?<!개)발인|혼례|축복해|(자녀|자식|아들|딸|동생|신랑|신부|저희|두\s*사람).{0,25}(결\s*혼|새\s*출발|멋진\s*두|사랑으로\s*하나|새\s*인생|혼인)|결혼(식|합니다|에\s*참석).{0,40}(축복|참석|와\s*주|오셔|초대|장소|식장))/, why: '청첩장·부고를 가장한 링크는 악성 앱 설치로 이어지는 흔한 스미싱입니다. 보낸 사람에게 직접 전화로 확인하세요.' },
    { id: 'notice', name: '통지서·고지서 사칭', w: 25, re: /(통지서|고지서|통보서|민방위|예비군|출석\s*(통지|요구)|과태료|범칙금|벌금|벌점|교통\s*(법규\s*)?위반|도로(교통)?법?\s*위반|법규\s*위반|쓰레기|분리\s*수거|건강\s*(검진|진단)|검진\s*(결과|안내|통)|문진표|진단서|(내용|보고서|안내문)\s*(발송|전송)\s*완료|내용\s*(보기|확인)\s*[:▶☞]?\s*[a-z])/i, why: '관공서 통지서라며 링크를 열게 하는 문자는 스미싱입니다. 정부24·위택스 등 공식 앱에서 직접 확인하세요.' },
    { id: 'unpaid', name: '미납·연체 독촉 (통행료·요금)', w: 25, re: /(통행료|미납|연체|체납|가산금|미결제|납부\s*(기한|안\s*하|하지\s*않)|이용\s*정지\s*예정)/, why: '통행료·요금 미납 문자는 스미싱의 단골입니다. 하이패스·통신사 공식 앱이나 홈페이지에서 직접 확인하세요.' },
    { id: 'points', name: '포인트 소멸 안내', w: 25, re: /(포인트|마일리지|적립금).{0,15}(소멸|만료|사라|사용\s*(하기|가능))|소멸\s*예정/, why: '"포인트가 사라진다"며 링크를 누르게 하는 것은 흔한 스미싱입니다.' },
    { id: 'opened', name: '명의 개통·가입 확인 빙자', w: 50, re: /(명의.{0,12}(개통|가입|발급)|개통.{0,15}(본인\s*(이\s*)?아니|확인\s*(필요|바랍))|(가입|발급).{0,15}본인\s*(이\s*)?아니)/, why: '"내 명의로 개통됐다"는 연락은 가짜 상담원에게 연결하는 수법입니다. 통신사·은행 공식 번호로 직접 확인하세요.' },
    { id: 'jobscam', name: '고수익 재택·구인 미끼', w: 45, re: /(재택\s*(알바|부업)|재택\s*근무.{0,30}(모집|일당|하루\s*\d|초보)|부업\s*(추천|모집)|일당\s*\d+\s*만|하루\s*\d+\s*만\s*원|좋아요\s*(알바|미션)|미션\s*(수행|완료)|리뷰\s*알바|대리\s*구매|계좌\s*(대여|빌려)|통장\s*(대여|빌려|양도)|(알바|부업|모집).{0,30}(카톡\s*(아이디|ID)|텔레그램|오픈\s*채팅|@\w+))/i, why: '쉬운 일에 고수익을 주거나 통장을 빌려달라는 제안은 사기·범죄 가담으로 이어집니다.' },
    { id: 'sendmoney', name: '메시지로 이체·송금 부탁', w: 45, re: /((이체|송금|입금)\s*(좀|을?\s*부탁|해\s*(줘|주|줄))|(급히|급하게|먼저).{0,12}(결제|입금|이체|송금)\s*할|인증서.{0,6}(오류|만료)|(돈|만\s*원)\s*(을\s*|만\s*)?(좀\s*)?빌려|부탁\s*(하나|좀).{0,60}(결제|이체|송금|뱅킹)|입금자\s*명은)/, why: '아는 사람 이름으로 와도 돈 부탁은 원래 알던 번호로 전화해 목소리를 확인한 뒤에 답하세요.' },
    { id: 'account', name: '계정·로그인 이상 안내', w: 30, re: /(계정.{0,20}(로그인|정지|제한|도용|잠[김겼]|비정상|차단)|해외\s*ip|(비정상|이상)\s*(활동|접속|로그인|거래)|본인이?\s*(아닐|아니).{0,12}(차단|취소|신고|해제))/i, why: '로그인 경고 문자의 링크로 들어가면 가짜 로그인 화면이 나옵니다. 앱을 직접 열어 확인하세요.' },
    { id: 'lotto', name: '당첨 번호 무료 제공', w: 35, link: true, re: /(\d{1,2}(\s?[.,\]\[]\s?\d{1,2}){5}(?!\d)|\d{3,4}\s*회\s*(차)?|[1-3]\s*등\s*(배출|당첨|인증)|번호\s*(를\s*)?(지급|무료|확인|\d+\s*개)|분석\s*번호|\d+\s*조합|무료\s*(로\s*)?(번호|조합))/, why: '당첨 번호를 미리 아는 사람은 없습니다. 무료로 준다며 끌어들인 뒤 돈을 요구합니다.' },
    { id: 'chatlure', name: '카톡·텔레그램으로 유인', w: 20, re: /((카톡|카카오톡|텔레\s*그램|텔레|라인)\s*(아이디|ID|추가|친구\s*추가|문의|주세요|:|@)|톡\s*추가|t\.me\/)/i, why: '다른 메신저로 옮기게 하는 것은 신고와 차단을 피하려는 수법입니다.' },
  ];

  // 링크 점검. 주소의 끝 이름(등록된 이름)으로 판단한다.
  const SHORTENERS = ['bit.ly', 'url.kr', 'me2.do', 'me2.kr', 'han.gl', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'vo.la', 'buly.kr', 'naver.me', 'c11.kr', 'rb.gy', 'cutt.ly', 'ow.ly', 'shorturl.at', 'lrl.kr', 'alie.kr', 'tuney.kr', 'iii.im', 'muz.so', 'gourl.kr', 'abit.ly', 'ppt.cc', 'dokdo.in', 'kutt.it', 'link24.kr', 'vvd.bz', 't.ly', 'tny.kr', 'booly.kr', 'l.kr', 'xgo.kr', 'reurl.kr', 'uri-i.kr', 'shrtlnk.dev', 'mini-url.net', 't2m.kr', 'ko.gl', 'bitly.kr', 'abr.ge', 'gouk.kr', 'short-url.org', 'asq.kr'];
  // 회사가 직접 쓰는 주소만 넣는다. 누구나 글이나 채널을 만들 수 있는 곳(pf.kakao.com, forms.gle 등)은 넣지 않는다.
  const TRUSTED = ['naver.com', 'cjlogistics.com', 'doortodoor.co.kr', 'hanjin.com', 'lotteglogis.com', 'ilogen.com', 'coupang.com', 'coupa.ng', 'gmarket.co.kr', 'auction.co.kr', '11st.co.kr', 'ssg.com', 'kbstar.com', 'kbcard.com', 'shinhan.com', 'shinhancard.com', 'hanacard.co.kr', 'kebhana.com', 'wooribank.com', 'wooricard.com', 'nonghyup.com', 'ibk.co.kr', 'ibk.kr', 'bithumb.com', 'upbit.com', 'coinone.co.kr', 'samsungcard.com', 'hyundaicard.com', 'lottecard.co.kr', 'kakaobank.com', 'toss.im', 'tossbank.com', 'tworld.co.kr', 'kt.com', 'lguplus.com', 'uplus.co.kr', 'nhis.or.kr', 'nps.or.kr', 'fss.or.kr', 'ex.co.kr', 'hipass.co.kr', 'apple.com', 'samsung.com', 'google.com', 'youtube.com', 'youtu.be'];
  const OPEN_HOSTS = /^(blog|cafe|m\.blog|m\.cafe|form|m\.site|sites|docs|drive)\./;
  const RISKY_TLD = /\.(xyz|top|icu|click|link|buzz|vip|cc|club|shop|live|work|monster|cfd|sbs|cyou|pet|black|art|wtf|boats|lol|lat|uno|one|site|online|space|fun|bar|rest|quest|beauty|hair|skin|makeup|mom|pics|bond|love|date|win|bid|loan|men|today|world|tel|ink|pw|tk|ml|ga|cf|gq|host|autos|mba|cool|baby|cam|homes|yachts|motorcycles|cloud|tokyo|cheap|du|pro|red|tech|show|market|tv|video)$/i;
  const BRANDS = ['naver', 'kakao', 'toss', 'kbstar', 'shinhan', 'hanabank', 'wooribank', 'nonghyup', 'coupang', 'hanjin', 'lotte', 'cjlog', 'cj-', 'police', 'gov', 'hometax', 'nhis', 'epost', 'hipass', 'telegram', 'tele-gr', 'coinone', 'upbit', 'bithumb'];
  // http나 / 없이 적힌 말은 흔한 주소 끝일 때만 주소로 본다("M.club", "L.POINT" 같은 이름을 거른다)
  const BARE_TLD = /\.(com|net|org|kr|me|io|info|biz|xyz|top|icu|shop|site|online|store|vip|cc|link|click|buzz|pet|black|art|wtf|boats|lol|live|today)$/;

  function extractUrls(text) {
    const out = [];
    const re = /(?<![a-z0-9-])(https?:\/\/)?((?:\d{1,3}\.){3}\d{1,3}(?![\d.])|(?:[a-z0-9-]+\.)+[a-z]{2,})(:\d+)?([\/?][^\s)\]}>"']*)?/gi;
    let m;
    while ((m = re.exec(text))) {
      const host = m[2].toLowerCase(), ip = /^[\d.]+$/.test(host);
      if (ip && !m[1] && !m[4]) continue; // 버전 번호나 접속 기록에 적힌 숫자
      if (!ip && !/[a-z]/.test(host.split('.').slice(0, -1).join('.')) && !m[1] && !m[4]) continue;
      if (/\.(txt|doc|docx|pdf|jpg|png|jpeg|hwp|xls|xlsx|zip|php|html)$/.test(host)) continue;
      if (!ip && !m[1] && !m[4] && !BARE_TLD.test(host)) continue;
      out.push({ raw: m[0].replace(/[.,;!?]+$/, ''), host: host });
    }
    return out;
  }
  function baseName(host) { return host.split('.').slice(/\.(co|go|or|ac|ne|re|pe)\.kr$/.test(host) ? -3 : -2).join('.'); }
  function isTrusted(host) { return /\.(go|ac)\.kr$/.test(host) || (TRUSTED.includes(baseName(host)) && !OPEN_HOSTS.test(host)); }

  function linkFindings(text) {
    const res = [], seen = new Set();
    const add = (w, name, detail, why) => { if (!seen.has(name)) { seen.add(name); res.push({ w: w, name: name, detail: detail, why: why }); } };
    for (const { raw, host } of extractUrls(text)) {
      if (/\.apk(\?|$)/i.test(raw)) add(70, 'apk 설치 파일 링크', raw, '문자 속 링크로 설치 파일을 받게 하는 것은 악성 앱 유포 수법입니다.');
      if (isTrusted(host)) continue;
      const base = baseName(host), risky = RISKY_TLD.test(host);
      if (/^[\d.]+$/.test(host)) add(60, 'IP 주소 링크', raw, '정상 서비스는 숫자 주소로 안내하지 않습니다.');
      else if (SHORTENERS.includes(base)) add(20, '단축 링크', raw, '단축 주소는 실제 도착지를 숨깁니다. 모르는 사람이 보낸 단축 링크는 열지 마세요.');
      else if (risky) add(45, '의심스러운 도메인 끝', raw, '정상 기관·은행은 거의 쓰지 않는 도메인 끝입니다.');
      else add(15, '확인하지 못한 링크', raw, '이 점검기가 아는 공식 주소가 아닙니다. 정상일 수도 있으니, 누르지 말고 앱이나 직접 검색한 누리집에서 확인하세요.');
      if (/xn--/.test(host)) add(45, '유사 문자(퓨니코드) 도메인', raw, '눈에 익은 이름처럼 보이게 만든 가짜 주소일 수 있습니다.');
      const brand = BRANDS.find(b => host.includes(b));
      if (brand && (risky || base.includes('-') || !base.includes(brand))) add(50, '유명 이름을 흉내 낸 주소', raw, '"' + brand + '"가 들어 있지만 공식 주소가 아닐 수 있습니다. 앱이나 직접 검색한 공식 사이트로 확인하세요.');
    }
    return res;
  }

  // 낯선 링크와 함께 오면 스미싱의 대표 꼴이 되는 신호
  const COMBO = ['parcel', 'gov', 'govname', 'unpaid', 'points', 'event', 'notice', 'account', 'opened', 'invest', 'agency', 'lotto', 'loan'];
  const WARNING = /(스미싱|피싱|사칭).{0,60}(주의|예방|유의|조심|당부|신고)|(주의|예방|유의).{0,30}(스미싱|피싱|사칭)/;

  const MISSING = /찾습니다.{0,150}(182|112)(?!\d)/;

  // 하나의 문자에서 신호를 모은다. 합산은 1-Π(1-p) 로 해서 많이 겹칠수록 100에 가까워진다.
  function analyze(text) {
    text = String(text == null ? '' : text);
    const norm = text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 5000); // 문자는 길어야 2,000자쯤
    // 글자 사이에 점·공백·기호를 끼워 넣어 검사를 피하는 문자를 위해, 한글 사이의 구분 기호를 뺀 사본도 같이 본다.
    const squashed = norm
      .replace(/(?<=[가-힣])[^\s가-힣a-zA-Z0-9]{1,3}(?=[가-힣])/g, '')
      // 한 글자씩 띄운 낱말("대 출 승 인")만 붙인다. 보통 띄어쓰기는 건드리지 않는다.
      .replace(/(?<![가-힣])(?:[가-힣] ){2,}[가-힣](?![가-힣])/g, m => m.replace(/ /g, ''));
    if (!norm) return { score: 0, level: 'empty', findings: [], advice: [] };
    const findings = [];
    const urls = extractUrls(norm), strange = urls.some(u => !isTrusted(u.host));
    for (const s of SIGNALS) {
      if (s.link && !strange) continue; // 낯선 링크가 있을 때만 뜻이 있는 신호
      const m = norm.match(s.re) || (squashed !== norm ? squashed.match(s.re) : null);
      if (m) findings.push({ id: s.id, name: s.name, w: s.w, why: s.why, detail: m[0].slice(0, 40) });
    }
    for (const l of linkFindings(norm)) findings.push(l);
    const ids = new Set(findings.map(f => f.id).filter(Boolean));
    if (strange && norm.length <= 250 && COMBO.some(c => ids.has(c))) findings.push({ w: 40, name: '낯선 링크 + 배송·통지·경조사·돈 이야기', why: '스미싱의 대표 조합입니다. 링크를 누르지 말고 보낸 곳에 직접 확인하세요.' });
    // 주소 말고는 거의 아무 말이 없는 문자
    if (strange && norm.replace(/\[?\(?(web|국제|국외)\s*발신\)?\]?/gi, '').replace(/\S*[a-z0-9-]\.[a-z0-9]\S*/gi, '').replace(/[^가-힣a-z]/gi, '').length < 6) findings.push({ w: 40, name: '설명 없이 링크만 있음', why: '무엇인지 밝히지 않고 주소만 보내는 문자는 열지 마세요.' });
    let keep = 1;
    for (const f of findings) keep *= 1 - Math.min(f.w, 95) / 100;
    let score = Math.round((1 - keep) * 100);
    // 통신사나 기관이 보내는 '사기 조심' 안내는 사기 낱말이 많이 들어 있다. 낯선 링크가 없을 때만 낮춘다.
    if (!strange && WARNING.test(norm)) score = Math.min(score, 35);
    // 경찰의 실종 알림에는 짧은 주소가 붙는다
    if (MISSING.test(norm) && score < 90) score = Math.min(score, 35);
    const level = score >= 70 ? 'high' : score >= 40 ? 'mid' : score >= 15 ? 'low' : 'none';
    findings.sort((a, b) => b.w - a.w);
    return { score, level, findings, advice: ADVICE[level] };
  }

  const ADVICE = {
    none: ['뚜렷한 사기 신호는 찾지 못했습니다. 그래도 모르는 번호가 돈·정보를 요구하면 직접 확인하세요. 이 점검은 문장 속 패턴만 보므로 "안전"을 보증하지 않습니다.'],
    low: ['글만 보고는 가리기 어렵습니다. 정상 문자도 여기에 많이 들어가고, 사기 문자도 들어갑니다.', '링크는 누르지 말고, 보낸 곳의 공식 앱이나 원래 알던 번호로 직접 확인하세요.'],
    mid: ['사기일 가능성이 높습니다. 링크·첨부·앱 설치를 하지 말고 답장도 하지 마세요.', '이미 눌렀다면 개인정보를 입력했는지 확인하고, 입력했다면 해당 서비스 비밀번호를 바로 바꾸세요.'],
    high: ['사기로 보입니다. 즉시 통화를 끊고 링크·앱을 열지 마세요. 돈을 보냈다면 바로 112와 해당 은행에 지급정지를 요청하세요.', '이미 앱을 설치했다면 비행기 모드로 바꾸고 삭제한 뒤 118(KISA)로 상담하세요.', '신고·상담: 경찰 112 · 금융감독원 1332 · 한국인터넷진흥원 118 · 사이버범죄 신고 ecrm.police.go.kr'],
  };

  const api = { analyze, extractUrls, SIGNALS, SHORTENERS, TRUSTED, OPEN_HOSTS, RISKY_TLD, BARE_TLD, BRANDS, COMBO, WARNING, MISSING, ADVICE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Scam = api;
})(typeof self !== 'undefined' ? self : this);
