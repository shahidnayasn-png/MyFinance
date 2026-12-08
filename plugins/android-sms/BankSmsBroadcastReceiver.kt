package com.myfinance.app.sms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Telephony
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject

class BankSmsBroadcastReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val prefs = context.getSharedPreferences(BankSmsModule.PREFS_NAME, Context.MODE_PRIVATE)
        val isEnabled = prefs.getBoolean(BankSmsModule.KEY_SMS_ENABLED, false)
        if (!isEnabled) return

        val receiveGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECEIVE_SMS
        ) == PackageManager.PERMISSION_GRANTED
        if (!receiveGranted) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        if (messages.isEmpty()) return

        // Group multi-part SMS segments by sender
        val grouped = linkedMapOf<String, StringBuilder>()
        var timestampMs = System.currentTimeMillis()
        for (sms in messages) {
            val sender = sms.displayOriginatingAddress ?: "UNKNOWN"
            val part = sms.messageBody ?: ""
            if (!grouped.containsKey(sender)) {
                grouped[sender] = StringBuilder()
            }
            grouped[sender]?.append(part)
            if (sms.timestampMillis > 0) {
                timestampMs = sms.timestampMillis
            }
        }

        for ((sender, builder) in grouped) {
            val body = builder.toString().trim()
            if (!BankSmsModule.looksLikeFinancialSms(body)) {
                continue
            }
            val msgId = "rcv_${sender}_${timestampMs}_${body.hashCode()}"
            val emitted = BankSmsModule.emitIncomingSms(msgId, sender, body, timestampMs)
            if (!emitted) {
                // Temporarily queue until user opens MyFinance; cleared immediately once parsed
                val existingRaw = prefs.getString(BankSmsModule.KEY_PENDING_QUEUE, null)
                val arr = if (!existingRaw.isNullOrBlank()) JSONArray(existingRaw) else JSONArray()
                if (arr.length() < 50) {
                    val obj = JSONObject()
                    obj.put("messageId", msgId)
                    obj.put("senderId", sender)
                    obj.put("body", body)
                    obj.put("timestampMs", timestampMs)
                    arr.put(obj)
                    prefs.edit().putString(BankSmsModule.KEY_PENDING_QUEUE, arr.toString()).apply()
                }
            }
        }
    }
}
