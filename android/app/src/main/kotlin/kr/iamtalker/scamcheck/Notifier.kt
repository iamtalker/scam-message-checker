package kr.iamtalker.scamcheck

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build

object Notifier {
    private const val CH = "scam_alert"
    val label = mapOf("high" to "매우 위험", "mid" to "위험", "low" to "주의", "none" to "신호 없음")

    fun show(c: Context, sender: String, r: Result) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH, "사기 문자 경고", NotificationManager.IMPORTANCE_HIGH))
        val reasons = r.findings.take(3).joinToString(" · ") { it.name }
        val open = PendingIntent.getActivity(c, 0, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(c, CH)
            .setSmallIcon(R.drawable.ic_shield)
            .setContentTitle("⚠ 사기 의심 문자 (${label[r.level]} ${r.score}점)")
            .setContentText(reasons)
            .setStyle(Notification.BigTextStyle().bigText("$sender 에서 온 문자: $reasons\n링크를 누르거나 전화·송금하지 마세요. 자세한 내용은 눌러서 확인."))
            .setContentIntent(open).setAutoCancel(true).build()
        nm.notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), n)
    }
}
