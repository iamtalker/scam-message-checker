package kr.iamtalker.scamcheck

import org.json.JSONObject
import java.text.Normalizer
import java.util.regex.Pattern

/** scam.js 와 같은 규칙으로 문장을 점검한다. 규칙은 assets/rules.json(scam.js 에서 내보냄). 네트워크 없음. */
data class Finding(val id: String?, val name: String, val w: Int, val why: String, val detail: String?)
data class Result(val score: Int, val level: String, val findings: List<Finding>, val advice: List<String>)

class ScamEngine(rulesJson: String) {
    private class Signal(val id: String, val name: String, val w: Int, val link: Boolean, val re: Pattern, val why: String)

    private val signals: List<Signal>
    private val shorteners: List<String>
    private val trusted: List<String>
    private val combo: List<String>
    private val openHosts: Pattern
    private val riskyTld: Pattern
    private val bareTld: Pattern
    private val warning: Pattern
    private val missing: Pattern
    private val brands: List<String>
    private val advice: Map<String, List<String>>

    init {
        val j = JSONObject(rulesJson)
        val sa = j.getJSONArray("signals")
        signals = (0 until sa.length()).map {
            val s = sa.getJSONObject(it)
            val flags = if (s.getBoolean("ignoreCase")) Pattern.CASE_INSENSITIVE or Pattern.UNICODE_CASE else 0
            Signal(s.getString("id"), s.getString("name"), s.getInt("w"), s.getBoolean("link"), Pattern.compile(s.getString("pattern"), flags), s.getString("why"))
        }
        fun strings(key: String) = j.getJSONArray(key).let { a -> (0 until a.length()).map { a.getString(it) } }
        shorteners = strings("shorteners")
        trusted = strings("trusted")
        combo = strings("combo")
        openHosts = Pattern.compile(j.getString("openHosts"))
        bareTld = Pattern.compile(j.getString("bareTld"))
        warning = Pattern.compile(j.getString("warning"))
        missing = Pattern.compile(j.getString("missing"))
        riskyTld = Pattern.compile(j.getString("riskyTld"), Pattern.CASE_INSENSITIVE)
        brands = strings("brands")
        val ad = j.getJSONObject("advice")
        advice = ad.keys().asSequence().associateWith { k -> ad.getJSONArray(k).let { a -> (0 until a.length()).map { a.getString(it) } } }
    }

    private data class Url(val raw: String, val host: String)

    private val urlRe = Pattern.compile("(?<![a-z0-9-])(https?://)?((?:\\d{1,3}\\.){3}\\d{1,3}(?![\\d.])|(?:[a-z0-9-]+\\.)+[a-z]{2,})(:\\d+)?([/?][^\\s)\\]}>\"']*)?", Pattern.CASE_INSENSITIVE)
    private val fileExt = Pattern.compile("\\.(txt|doc|docx|pdf|jpg|png|jpeg|hwp|xls|xlsx|zip|php|html)$")
    private val ipRe = Pattern.compile("^[\\d.]+$")
    private val apkRe = Pattern.compile("\\.apk(\\?|$)", Pattern.CASE_INSENSITIVE)
    private val hasLatin = Pattern.compile("[a-z]")
    private val secondLevel = Pattern.compile("\\.(co|go|or|ac|ne|re|pe)\\.kr$")
    private val publicSuffix = Pattern.compile("\\.(go|ac)\\.kr$")

    private fun extractUrls(text: String): List<Url> {
        val out = ArrayList<Url>()
        val m = urlRe.matcher(text)
        while (m.find()) {
            val host = m.group(2)!!.lowercase()
            val ip = ipRe.matcher(host).find()
            val bare = m.group(1) == null && m.group(4) == null // http나 / 없이 적힌 말
            if (ip && bare) continue
            if (!ip && bare && !hasLatin.matcher(host.split('.').dropLast(1).joinToString(".")).find()) continue
            if (fileExt.matcher(host).find()) continue
            if (!ip && bare && !bareTld.matcher(host).find()) continue
            out.add(Url(m.group().trimEnd('.', ',', ';', '!', '?'), host))
        }
        return out
    }

    private fun baseName(host: String) = host.split('.').takeLast(if (secondLevel.matcher(host).find()) 3 else 2).joinToString(".")
    private fun isTrusted(host: String) = publicSuffix.matcher(host).find() || (baseName(host) in trusted && !openHosts.matcher(host).find())

    private class LF(val w: Int, val name: String, val detail: String, val why: String)

    private fun linkFindings(urls: List<Url>): List<LF> {
        val res = ArrayList<LF>()
        fun add(w: Int, name: String, detail: String, why: String) { if (res.none { it.name == name }) res.add(LF(w, name, detail, why)) }
        for ((raw, host) in urls) {
            if (apkRe.matcher(raw).find()) add(70, "apk 설치 파일 링크", raw, "문자 속 링크로 설치 파일을 받게 하는 것은 악성 앱 유포 수법입니다.")
            if (isTrusted(host)) continue
            val base = baseName(host)
            val risky = riskyTld.matcher(host).find()
            if (ipRe.matcher(host).find()) add(60, "IP 주소 링크", raw, "정상 서비스는 숫자 주소로 안내하지 않습니다.")
            else if (base in shorteners) add(20, "단축 링크", raw, "단축 주소는 실제 도착지를 숨깁니다. 모르는 사람이 보낸 단축 링크는 열지 마세요.")
            else if (risky) add(45, "의심스러운 도메인 끝", raw, "정상 기관·은행은 거의 쓰지 않는 도메인 끝입니다.")
            else add(15, "확인하지 못한 링크", raw, "이 점검기가 아는 공식 주소가 아닙니다. 정상일 수도 있으니, 누르지 말고 앱이나 직접 검색한 누리집에서 확인하세요.")
            if ("xn--" in host) add(45, "유사 문자(퓨니코드) 도메인", raw, "눈에 익은 이름처럼 보이게 만든 가짜 주소일 수 있습니다.")
            val brand = brands.firstOrNull { it in host }
            if (brand != null && (risky || '-' in base || brand !in base)) {
                add(50, "유명 이름을 흉내 낸 주소", raw, "\"$brand\"가 들어 있지만 공식 주소가 아닐 수 있습니다. 앱이나 직접 검색한 공식 사이트로 확인하세요.")
            }
        }
        return res
    }

    private val senderTag = Regex("\\[?\\(?(web|국제|국외)\\s*발신\\)?\\]?", RegexOption.IGNORE_CASE)
    private val addressLike = Regex("\\S*[a-z0-9-]\\.[a-z0-9]\\S*", RegexOption.IGNORE_CASE)
    private val notLetter = Regex("[^가-힣a-z]", RegexOption.IGNORE_CASE)
    private val wsRe = Regex("[\\s\\u00a0\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]+")
    private val zeroWidth = Regex("[\\u200b-\\u200d\\ufeff]")
    private val squashSym = Regex("(?<=[가-힣])[^\\s가-힣a-zA-Z0-9]{1,3}(?=[가-힣])")
    private val squashSpaced = Regex("(?<![가-힣])(?:[가-힣] ){2,}[가-힣](?![가-힣])")

    fun analyze(input: String?): Result {
        val text = input ?: ""
        val norm = Normalizer.normalize(text, Normalizer.Form.NFKC).replace(zeroWidth, "").replace(wsRe, " ").trim().take(5000)
        if (norm.isEmpty()) return Result(0, "empty", emptyList(), emptyList())
        val squashed = norm.replace(squashSym, "").replace(squashSpaced) { it.value.replace(" ", "") }
        val findings = ArrayList<Finding>()
        val urls = extractUrls(norm)
        val strange = urls.any { !isTrusted(it.host) }
        for (s in signals) {
            if (s.link && !strange) continue // 낯선 링크가 있을 때만 뜻이 있는 신호
            var m = s.re.matcher(norm)
            var found = m.find()
            if (!found && squashed != norm) { m = s.re.matcher(squashed); found = m.find() }
            if (found) findings.add(Finding(s.id, s.name, s.w, s.why, m.group().take(40)))
        }
        for (l in linkFindings(urls)) findings.add(Finding(null, l.name, l.w, l.why, l.detail))
        val ids = findings.mapNotNull { it.id }.toSet()
        if (strange && norm.length <= 250 && combo.any { it in ids }) {
            findings.add(Finding(null, "낯선 링크 + 배송·통지·경조사·돈 이야기", 40, "스미싱의 대표 조합입니다. 링크를 누르지 말고 보낸 곳에 직접 확인하세요.", null))
        }
        // 주소 말고는 거의 아무 말이 없는 문자
        if (strange && norm.replace(senderTag, "").replace(addressLike, "").replace(notLetter, "").length < 6) {
            findings.add(Finding(null, "설명 없이 링크만 있음", 40, "무엇인지 밝히지 않고 주소만 보내는 문자는 열지 마세요.", null))
        }
        var keep = 1.0
        for (f in findings) keep *= 1 - minOf(f.w, 95) / 100.0
        var score = Math.floor((1 - keep) * 100 + 0.5).toInt()
        // 통신사나 기관의 '사기 조심' 안내는 낯선 링크가 없을 때만 낮춘다. 경찰의 실종 알림에는 짧은 주소가 붙는다.
        if (!strange && warning.matcher(norm).find()) score = minOf(score, 35)
        if (missing.matcher(norm).find() && score < 90) score = minOf(score, 35)
        val level = when { score >= 70 -> "high"; score >= 40 -> "mid"; score >= 15 -> "low"; else -> "none" }
        return Result(score, level, findings.sortedByDescending { it.w }, advice[level] ?: emptyList())
    }
}
