package kr.iamtalker.scamcheck

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.ViewGroup
import android.widget.*
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class MainActivity : Activity() {
    private lateinit var status: TextView
    private lateinit var result: TextView
    private lateinit var msgStatus: TextView
    private lateinit var list: LinearLayout

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
    private fun tv(text: String, size: Float = 15f, bold: Boolean = false) = TextView(this).apply {
        this.text = text; textSize = size; if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD); setPadding(0, dp(6), 0, dp(6))
    }
    private fun color(level: String) = when (level) { "high" -> Color.rgb(198, 40, 40); "mid" -> Color.rgb(230, 81, 0); "low" -> Color.rgb(176, 137, 0); else -> Color.rgb(46, 125, 50) }

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(16), dp(12), dp(16), dp(24)) }
        setContentView(ScrollView(this).apply { addView(root, ViewGroup.LayoutParams(-1, -2)) })

        root.addView(tv("문자가 오면 이 기기 안에서만 검사해 사기가 의심되면 경고합니다. 문자 내용은 밖으로 전송되지 않습니다.", 14f))
        status = tv("", 15f, true); root.addView(status)
        root.addView(Button(this).apply { text = "권한 허용 (문자 수신·알림)"; setOnClickListener { askPermissions() } })

        root.addView(CheckBox(this).apply {
            text = "문자 감시 켜기"; isChecked = Store.enabled(this@MainActivity)
            setOnCheckedChangeListener { _, v -> Store.setEnabled(this@MainActivity, v); refresh() }
        })
        root.addView(tv("메신저(카카오톡 등) 감시", 16f, true))
        msgStatus = tv("", 14f); root.addView(msgStatus)
        root.addView(Button(this).apply { text = "알림 접근 허용 설정 열기"; setOnClickListener { startActivity(android.content.Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) } })
        root.addView(CheckBox(this).apply {
            text = "카카오톡·텔레그램·라인 등 알림도 검사"; isChecked = Store.messengerEnabled(this@MainActivity)
            setOnCheckedChangeListener { _, v -> Store.setMessengerEnabled(this@MainActivity, v); refresh() }
        })
        val rg = RadioGroup(this).apply { orientation = RadioGroup.VERTICAL }
        val strict = RadioButton(this).apply { text = "위험 이상만 알림 (기본, 40점~)"; id = 1 }
        val sensitive = RadioButton(this).apply { text = "주의도 알림 (민감, 15점~)"; id = 2 }
        rg.addView(strict); rg.addView(sensitive)
        rg.check(if (Store.threshold(this) <= 15) 2 else 1)
        rg.setOnCheckedChangeListener { _, id -> Store.setThreshold(this, if (id == 2) 15 else 40) }
        root.addView(rg)

        root.addView(tv("직접 점검", 18f, true))
        val input = EditText(this).apply { hint = "의심스러운 문자·메신저 내용을 붙여넣으세요"; minLines = 3; gravity = android.view.Gravity.TOP; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE }
        root.addView(input)
        root.addView(Button(this).apply { text = "점검하기"; setOnClickListener { check(input.text.toString()) } })
        val examples = listOf(
            "검찰 수사관입니다. 귀하의 계좌가 대포통장으로 사용되었습니다. 지금 바로 안전계좌로 이체하세요.",
            "[CJ대한통운] 주소 불명으로 배송 보류. 확인: http://cj-logis.top/a1 오늘까지 미확인시 반송",
            "엄마 나 폰 액정 깨져서 수리 맡겼어. 이 번호로 문자 줘. 급하게 상품권 좀 사줘",
            "오늘 저녁 7시에 만나자. 늦지 않게 와",
        )
        var ex = 0
        root.addView(Button(this).apply { text = "예시 문장 넣기 (사기 3개 + 정상 1개)"; setOnClickListener { input.setText(examples[ex++ % examples.size]); check(input.text.toString()) } })
        root.addView(Button(this).apply {
            text = "경고 알림 시험 (알림이 뜨는지 확인)"
            setOnClickListener {
                val r = Store.engine(this@MainActivity).analyze(examples[0])
                Notifier.show(this@MainActivity, "시험", r)
                Toast.makeText(this@MainActivity, "알림이 안 보이면 알림 권한과 알림 채널을 확인하세요", Toast.LENGTH_LONG).show()
            }
        })
        result = tv(""); root.addView(result)

        root.addView(tv("최근 경고", 18f, true))
        list = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }; root.addView(list)
        root.addView(Button(this).apply { text = "경고 기록 지우기"; setOnClickListener { Store.clear(this@MainActivity); refresh() } })
        root.addView(tv("문장 속 패턴만 보는 참고용입니다. 점수가 낮아도 안전 보증이 아닙니다. 신고·상담: 경찰 112 · 금융감독원 1332 · 한국인터넷진흥원 118", 12f))
    }

    override fun onResume() { super.onResume(); refresh() }

    private fun needed(): List<String> {
        val p = arrayListOf(Manifest.permission.RECEIVE_SMS)
        if (Build.VERSION.SDK_INT >= 33) p.add(Manifest.permission.POST_NOTIFICATIONS)
        return p
    }
    private fun askPermissions() { requestPermissions(needed().toTypedArray(), 1) }
    override fun onRequestPermissionsResult(c: Int, p: Array<out String>, g: IntArray) { refresh() }

    private fun refresh() {
        val missing = needed().filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        val sms = Manifest.permission.RECEIVE_SMS !in missing
        status.text = when {
            !sms -> "문자 수신 권한이 없어 감시하지 못합니다. 아래 버튼으로 허용하세요.\n(설치 파일로 직접 설치했다면 앱 정보 › ⋮ › '제한된 설정 허용' 도 필요할 수 있습니다)"
            !Store.enabled(this) -> "감시가 꺼져 있습니다."
            Manifest.permission.POST_NOTIFICATIONS in missing -> "감시 중이지만 알림 권한이 없어 경고가 보이지 않습니다."
            else -> "감시 중입니다."
        }
        status.setTextColor(if (status.text.startsWith("감시 중입니다")) color("none") else color("mid"))
        val listeners = android.provider.Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
        val granted = listeners.contains(packageName)
        msgStatus.text = when {
            !granted -> "알림 접근이 꺼져 있어 메신저는 감시하지 못합니다. 아래 버튼에서 이 앱을 켜 주세요.\n(카톡 설정에서 알림 '메시지 내용 표시'가 꺼져 있으면 내용을 볼 수 없습니다)"
            !Store.messengerEnabled(this) -> "메신저 감시가 꺼져 있습니다."
            else -> "메신저 알림을 감시 중입니다. (카카오톡·텔레그램·라인·왓츠앱·메신저·디스코드)"
        }
        msgStatus.setTextColor(if (granted && Store.messengerEnabled(this)) color("none") else color("mid"))
        list.removeAllViews()
        val h = Store.history(this)
        if (h.isEmpty()) list.addView(tv("아직 경고가 없습니다.", 14f))
        val fmt = SimpleDateFormat("M월 d일 HH:mm", Locale.KOREA)
        for (e in h) list.addView(tv("${fmt.format(Date(e.time))} · ${e.sender}\n[${Notifier.label[e.level]} ${e.score}점] ${e.reasons}\n${e.text.take(120)}", 13f).apply { setTextColor(color(e.level)) })
    }

    private fun check(text: String) {
        val r = Store.engine(this).analyze(text)
        if (r.level == "empty") { result.text = ""; return }
        val sb = StringBuilder("${Notifier.label[r.level]} ${r.score}점\n")
        r.findings.forEach { sb.append("• ${it.name}\n   ${it.why}\n") }
        sb.append("\n").append(r.advice.joinToString("\n"))
        result.text = sb; result.setTextColor(color(r.level))
    }
}
