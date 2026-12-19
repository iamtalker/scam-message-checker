package kr.iamtalker.scamcheck

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/** 메신저 알림에서 보낸 사람·내용을 뽑는 순수 함수와 중복 제거. 시험하기 쉽게 안드로이드 클래스와 분리했다. */
object Messengers {
    val apps = mapOf(
        "com.kakao.talk" to "카카오톡",
        "org.telegram.messenger" to "텔레그램",
        "jp.naver.line.android" to "라인",
        "com.whatsapp" to "왓츠앱",
        "com.facebook.orca" to "메신저",
        "com.discord" to "디스코드",
    )

    /** 점검할 가치가 없는 알림 문구(사진·이모티콘 안내, 안 읽은 개수 요약 등). */
    private val skip = Regex("^(사진|동영상|이모티콘|파일|음성메시지|보이스톡|새 메시지|\\d+개의 새 메시지|메시지가 도착했습니다).{0,12}$")

    fun usable(text: String?): Boolean = !text.isNullOrBlank() && text.length >= 4 && !skip.matches(text.trim())

    private val seen = LinkedHashMap<String, Long>()
    /** 같은 보낸 사람·같은 내용이 2분 안에 다시 오면(알림 갱신) false. */
    @Synchronized fun firstTime(key: String, now: Long): Boolean {
        seen.entries.removeAll { now - it.value > 120_000 }
        if (seen.containsKey(key)) return false
        seen[key] = now
        if (seen.size > 200) seen.remove(seen.keys.first())
        return true
    }
}

class MessengerListener : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val app = Messengers.apps[sbn.packageName] ?: return
        if (!Store.enabled(this) || !Store.messengerEnabled(this)) return
        val n = sbn.notification
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0 || n.flags and Notification.FLAG_ONGOING_EVENT != 0) return
        val ex = n.extras
        val title = ex.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        // 대화형 알림이면 쌓인 메시지 전체, 아니면 본문
        val lines = ArrayList<String>()
        @Suppress("DEPRECATION")
        ex.getParcelableArray(Notification.EXTRA_MESSAGES)?.forEach { b ->
            (b as? android.os.Bundle)?.getCharSequence("text")?.toString()?.let { lines.add(it) }
        }
        if (lines.isEmpty()) (ex.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: ex.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.let { lines.add(it) }
        val engine = Store.engine(this)
        for (text in lines) {
            if (!Messengers.usable(text)) continue
            if (!Messengers.firstTime("${sbn.packageName}|$title|$text", System.currentTimeMillis())) continue
            val r = engine.analyze(text)
            if (r.score < Store.threshold(this)) continue
            val who = "$app · $title"
            Store.add(this, Store.Entry(System.currentTimeMillis(), who, r.score, r.level, text, r.findings.take(3).joinToString(" · ") { it.name }))
            Notifier.show(this, who, r)
        }
    }
}
