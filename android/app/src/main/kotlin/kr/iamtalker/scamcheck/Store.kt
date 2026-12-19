package kr.iamtalker.scamcheck

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** 설정과 경고 기록(위험으로 판정된 문자만, 이 기기 안에만 저장). */
object Store {
    private fun p(c: Context) = c.getSharedPreferences("scamcheck", Context.MODE_PRIVATE)
    private var engine: ScamEngine? = null

    fun engine(c: Context): ScamEngine = engine ?: synchronized(this) {
        engine ?: ScamEngine(c.assets.open("rules.json").readBytes().toString(Charsets.UTF_8)).also { engine = it }
    }

    fun enabled(c: Context) = p(c).getBoolean("enabled", true)
    fun setEnabled(c: Context, v: Boolean) = p(c).edit().putBoolean("enabled", v).apply()
    fun messengerEnabled(c: Context) = p(c).getBoolean("messenger", true)
    fun setMessengerEnabled(c: Context, v: Boolean) = p(c).edit().putBoolean("messenger", v).apply()
    /** 이 점수 이상이면 알림. 기본 40(위험), 민감하게는 15(주의). */
    fun threshold(c: Context) = p(c).getInt("threshold", 40)
    fun setThreshold(c: Context, v: Int) = p(c).edit().putInt("threshold", v).apply()

    class Entry(val time: Long, val sender: String, val score: Int, val level: String, val text: String, val reasons: String)

    fun history(c: Context): List<Entry> {
        val a = JSONArray(p(c).getString("history", "[]"))
        return (0 until a.length()).map { val o = a.getJSONObject(it); Entry(o.getLong("t"), o.getString("s"), o.getInt("n"), o.getString("l"), o.getString("x"), o.getString("r")) }
    }

    @Synchronized fun add(c: Context, e: Entry) {
        val a = JSONArray(p(c).getString("history", "[]"))
        val out = JSONArray()
        out.put(JSONObject().put("t", e.time).put("s", e.sender).put("n", e.score).put("l", e.level).put("x", e.text.take(400)).put("r", e.reasons))
        for (i in 0 until minOf(a.length(), 49)) out.put(a.get(i))
        p(c).edit().putString("history", out.toString()).apply()
    }

    fun clear(c: Context) = p(c).edit().remove("history").apply()
}
