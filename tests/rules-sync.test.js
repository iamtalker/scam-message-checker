const test = require('node:test'), assert = require('node:assert');
const { spawnSync } = require('node:child_process'), path = require('node:path');
test('안드로이드 앱이 읽는 규칙 JSON·말뭉치가 scam.js 와 같다', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'tools', 'export-rules.js'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
