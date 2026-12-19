package kr.iamtalker.scamcheck

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/** 문자가 올 때마다 이 기기 안에서 점검하고, 기준 이상이면 경고 알림을 띄운다. 문자 내용은 밖으로 나가지 않는다. */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION || !Store.enabled(context)) return
        val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (parts.isEmpty()) return
        val sender = parts[0].originatingAddress ?: "알 수 없음"
        val body = parts.joinToString("") { it.messageBody ?: "" }
        val r = Store.engine(context).analyze(body)
        if (r.score < Store.threshold(context)) return
        Store.add(context, Store.Entry(System.currentTimeMillis(), sender, r.score, r.level, body, r.findings.take(3).joinToString(" · ") { it.name }))
        Notifier.show(context, sender, r)
    }
}
