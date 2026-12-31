// scam.js 의 규칙을 안드로이드 앱이 읽는 JSON 으로 내보낸다.
//   node tools/export-rules.js          → android/app/src/main/assets/rules.json, android/app/src/test/resources/corpus.json 갱신
//   node tools/export-rules.js --check  → 갱신이 필요하면 종료 코드 1
const fs = require('fs'), path = require('path');
const S = require('../scam.js');
const root = path.join(__dirname, '..', 'android', 'app', 'src');
const rules = {
  signals: S.SIGNALS.map(s => ({ id: s.id, name: s.name, w: s.w, link: !!s.link, pattern: s.re.source, ignoreCase: s.re.ignoreCase, why: s.why })),
  shorteners: S.SHORTENERS,
  trusted: S.TRUSTED,
  openHosts: S.OPEN_HOSTS.source,
  riskyTld: S.RISKY_TLD.source,
  bareTld: S.BARE_TLD.source,
  combo: S.COMBO,
  warning: S.WARNING.source,
  missing: S.MISSING.source,
  brands: S.BRANDS,
  advice: S.ADVICE,
};
// 두 구현이 같은 점수를 내는지 확인하는 말뭉치: JS 시험의 문장 + 점검 중 쓴 문장
const text = fs.readFileSync(path.join(__dirname, '..', 'tests', 'scam.test.js'), 'utf8');
const strs = new Set();
for (const m of text.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) { const v = m[1].replace(/\\'/g, "'"); if (/[가-힣]/.test(v) && v.length > 6) strs.add(v); }
for (const t of fs.readFileSync(path.join(__dirname, 'corpus-extra.txt'), 'utf8').split(/\r?\n/)) if (t.trim()) strs.add(t.trim());
const corpus = [...strs].map(t => { const r = S.analyze(t); return { text: t, score: r.score, level: r.level, ids: r.findings.map(f => f.id || f.name) }; });
const out = [[path.join(root, 'main', 'assets', 'rules.json'), JSON.stringify(rules, null, 1)], [path.join(root, 'test', 'resources', 'corpus.json'), JSON.stringify(corpus, null, 1)]];
let stale = false;
for (const [f, data] of out) {
  const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (cur !== data) { stale = true; if (!process.argv.includes('--check')) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); console.log('쓰기', path.relative(process.cwd(), f)); } }
}
if (process.argv.includes('--check') && stale) { console.error('규칙 JSON 이 scam.js 와 다릅니다. node tools/export-rules.js 를 실행하세요.'); process.exit(1); }
console.log('말뭉치', corpus.length, '문장');
