package kr.iamtalker.scamcheck

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** 웹판(scam.js)이 낸 점수·등급·신호 목록과 같은 결과를 내는지 말뭉치 전체로 확인한다. */
class ParityTest {
    private fun res(name: String) = javaClass.classLoader!!.getResourceAsStream(name)!!.readBytes().toString(Charsets.UTF_8)
    private val engine = ScamEngine(java.io.File("src/main/assets/rules.json").readText(Charsets.UTF_8))

    @Test fun sameAsJs() {
        val corpus = JSONArray(res("corpus.json"))
        assertTrue(corpus.length() > 50)
        val bad = ArrayList<String>()
        for (i in 0 until corpus.length()) {
            val c = corpus.getJSONObject(i)
            val r = engine.analyze(c.getString("text"))
            val ids = r.findings.map { it.id ?: it.name }
            val wantIds = c.getJSONArray("ids").let { a -> (0 until a.length()).map { a.getString(it) } }
            if (r.score != c.getInt("score") || r.level != c.getString("level") || ids != wantIds) {
                bad.add("${c.getString("text").take(30)} → 앱 ${r.score}/${r.level}/$ids, 웹 ${c.getInt("score")}/${c.getString("level")}/$wantIds")
            }
        }
        assertEquals("웹판과 다른 문장:\n" + bad.joinToString("\n"), 0, bad.size)
    }

    @Test fun emptyAndNull() {
        assertEquals("empty", engine.analyze(null).level)
        assertEquals("empty", engine.analyze("   ").level)
    }
}
