package kr.iamtalker.scamcheck

import org.json.JSONObject
import java.text.Normalizer
import java.util.regex.Pattern

/** scam.js 와 같은 규칙으로 문장을 점검한다. 규칙은 assets/rules.json(scam.js 에서 내보냄). 네트워크 없음. */
data class Finding(val id: String?, val name: String, val w: Int, val why: String, val detail: String?)
data class Result(val score: Int, val level: String, val findings: List<Finding>, val advice: List<String>)

class ScamEngine(rulesJson: String) {
    private class Signal(val id: String, val name: String, val w: Int, val re: Pattern, val why: String)

    private val signals: List<Signal>
    private val shorteners: List<String>
    private val riskyTld: Pattern
    private val brands: List<String>
    private val advice: Map<String, List<String>>

    init {
        val j = JSONObject(rulesJson)
        val sa = j.getJSONArray("signals")
        signals = (0 until sa.length()).map {
            val s = sa.getJSONObject(it)
            val flags = if (s.getBoolean("ignoreCase")) Pattern.CASE_INSENSITIVE or Pattern.UNICODE_CASE else 0
            Signal(s.getString("id"), s.getString("name"), s.getInt("w"), Pattern.compile(s.getString("pattern"), flags), s.getString("why"))
        }
        shorteners = j.getJSONArray("shorteners").let { a -> (0 until a.length()).map { a.getString(it) } }
        riskyTld = Pattern.compile(j.getString("riskyTld"), Pattern.CASE_INSENSITIVE)
        brands = j.getJSONArray("brands").let { a -> (0 until a.length()).map { a.getString(it) } }
        val ad = j.getJSONObject("advice")
        advice = ad.keys().asSequence().associateWith { k -> ad.getJSONArray(k).let { a -> (0 until a.length()).map { a.getString(it) } } }
    }

    private data class Url(val raw: String, val host: String)

    private val urlRe = Pattern.compile("((?:https?://)?(?:[a-z0-9-]+\\.)+[a-z]{2,}(?::\\d+)?(?:/[^\\s)]*)?)", Pattern.CASE_INSENSITIVE)
    private val fileExt = Pattern.compile("\\.(txt|doc|docx|pdf|jpg|png|jpeg|hwp|xls|xlsx|zip)$", Pattern.CASE_INSENSITIVE)
    private val ipRe = Pattern.compile("^\\d{1,3}(\\.\\d{1,3}){3}$")
    private val apkRe = Pattern.compile("\\.apk(\\?|$)", Pattern.CASE_INSENSITIVE)
    private val hasLatin = Pattern.compile("[a-z]")
    private val officialSuffix = Pattern.compile("\\.go\\.kr$")

    private fun extractUrls(text: String): List<Url> {
        val out = ArrayList<Url>()
        val m = urlRe.matcher(text)
        while (m.find()) {
            val u = m.group(1)!!.trimEnd('.', ',', ';', '!', '?')
            val host = u.replace(Regex("^https?://", RegexOption.IGNORE_CASE), "").split(Regex("[/:?#]"))[0].lowercase()
            val parts = host.split('.')
            if (!hasLatin.matcher(parts.dropLast(1).joinToString(".")).find()) continue
            if (fileExt.matcher(host).find()) continue
            out.add(Url(u, host))
        }
        return out
    }

    private class LF(val w: Int, val name: String, val detail: String, val why: String)

    private fun linkFindings(text: String): List<LF> {
        val res = ArrayList<LF>()
        for ((raw, host) in extractUrls(text)) {
            if (host in shorteners) res.add(LF(35, "단축 링크", raw, "단축 주소는 실제 도착지를 숨깁니다. 모르는 사람이 보낸 단축 링크는 열지 마세요."))
            if (ipRe.matcher(host).find()) res.add(LF(55, "IP 주소 링크", raw, "정상 서비스는 숫자 주소로 안내하지 않습니다."))
            if ("xn--" in host) res.add(LF(45, "유사 문자(퓨니코드) 도메인", raw, "눈에 익은 이름처럼 보이게 만든 가짜 주소일 수 있습니다."))
            if (riskyTld.matcher(host).find()) res.add(LF(30, "의심스러운 도메인 끝", raw, "정상 기관·은행은 거의 쓰지 않는 도메인 끝입니다."))
            val parts = host.split('.')
            val trusted = officialSuffix.matcher(host).find()
            val brand = if (trusted) null else brands.firstOrNull { b -> parts.dropLast(1).any { it.contains(b) } }
            if (brand != null && (parts.size > 3 || parts.dropLast(2).joinToString(".").contains('-') || parts[0].any { it.isDigit() } || riskyTld.matcher(host).find())) {
                res.add(LF(50, "유명 이름을 흉내 낸 주소", raw, "\"$brand\"가 들어 있지만 공식 주소가 아닐 수 있습니다. 앱이나 직접 검색한 공식 사이트로 확인하세요."))
            }
            if (apkRe.matcher(raw).find()) res.add(LF(70, "apk 설치 파일 링크", raw, "문자 속 링크로 설치 파일을 받게 하는 것은 악성 앱 유포 수법입니다."))
        }
        return res
    }

    private val wsRe = Regex("[\\s\\u00a0\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]+")
    private val zeroWidth = Regex("[\\u200b-\\u200d\\ufeff]")
    private val squashSym = Regex("(?<=[가-힣])[.\\-~_*·•,/\\\\|^]+(?=[가-힣])")
    private val squashSpaced = Regex("(?<![가-힣])(?:[가-힣] ){2,}[가-힣](?![가-힣])")
    private val digitRe = Regex("\\d")

    fun analyze(input: String?): Result {
        val text = input ?: ""
        val norm = Normalizer.normalize(text, Normalizer.Form.NFKC).replace(zeroWidth, "").replace(wsRe, " ").trim()
        if (norm.isEmpty()) return Result(0, "empty", emptyList(), emptyList())
        val squashed = norm.replace(squashSym, "").replace(squashSpaced) { it.value.replace(" ", "") }
        val findings = ArrayList<Finding>()
        for (s in signals) {
            var m = s.re.matcher(norm)
            var found = m.find()
            if (!found && squashed != norm) { m = s.re.matcher(squashed); found = m.find() }
            if (found) findings.add(Finding(s.id, s.name, s.w, s.why, m.group().take(40)))
        }
        for (l in linkFindings(norm)) findings.add(Finding(null, l.name, l.w, l.why, l.detail))
        val ids = findings.mapNotNull { it.id }.toSet()
        val hasLink = extractUrls(norm).any { !officialSuffix.matcher(it.host).find() }
        if (hasLink && listOf("parcel", "gov", "govname", "urgent", "unpaid", "points", "event", "notice").any { it in ids }) {
            findings.add(Finding(null, "링크 + 배송·지원금·긴급 조합", 25, "스미싱의 대표 조합입니다.", null))
        }
        var keep = 1.0
        for (f in findings) keep *= 1 - minOf(f.w, 95) / 100.0
        val score = Math.floor((1 - keep) * 100 + 0.5).toInt()
        val level = when { score >= 70 -> "high"; score >= 40 -> "mid"; score >= 15 -> "low"; else -> "none" }
        return Result(score, level, findings.sortedByDescending { it.w }, advice[level] ?: emptyList())
    }
}
