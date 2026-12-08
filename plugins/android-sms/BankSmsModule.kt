package com.myfinance.app.sms

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.provider.Telephony
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import org.json.JSONArray
import java.lang.ref.WeakReference

class BankSmsModule(private val reactCtx: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactCtx), PermissionListener {

    private var pendingPermissionPromise: Promise? = null

    init {
        activeContextRef = WeakReference(reactCtx)
    }

    override fun getName(): String = "BankSmsModule"

    override fun invalidate() {
        super.invalidate()
        if (activeContextRef?.get() === reactCtx) {
            activeContextRef = null
        }
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Required for NativeEventEmitter
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Required for NativeEventEmitter
    }

    private fun buildPermissionStatusMap(): WritableMap {
        val readGranted = ContextCompat.checkSelfPermission(
            reactCtx,
            Manifest.permission.READ_SMS
        ) == PackageManager.PERMISSION_GRANTED
        val receiveGranted = ContextCompat.checkSelfPermission(
            reactCtx,
            Manifest.permission.RECEIVE_SMS
        ) == PackageManager.PERMISSION_GRANTED

        val activity = reactCtx.currentActivity
        val canAskAgain = if (activity != null && (!readGranted || !receiveGranted)) {
            ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.READ_SMS) ||
                ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.RECEIVE_SMS)
        } else {
            true
        }

        val map = Arguments.createMap()
        map.putBoolean("readSmsGranted", readGranted)
        map.putBoolean("receiveSmsGranted", receiveGranted)
        map.putBoolean("canAskAgain", canAskAgain)
        return map
    }

    @ReactMethod
    fun getPermissionStatus(promise: Promise) {
        try {
            promise.resolve(buildPermissionStatusMap())
        } catch (e: Exception) {
            promise.reject("E_PERM_CHECK", e.message, e)
        }
    }

    @ReactMethod
    fun requestPermissions(promise: Promise) {
        try {
            val readGranted = ContextCompat.checkSelfPermission(
                reactCtx,
                Manifest.permission.READ_SMS
            ) == PackageManager.PERMISSION_GRANTED
            val receiveGranted = ContextCompat.checkSelfPermission(
                reactCtx,
                Manifest.permission.RECEIVE_SMS
            ) == PackageManager.PERMISSION_GRANTED

            if (readGranted && receiveGranted) {
                promise.resolve(buildPermissionStatusMap())
                return
            }

            val activity = reactCtx.currentActivity
            if (activity !is PermissionAwareActivity) {
                promise.reject("E_NO_ACTIVITY", "No permission-aware activity available.")
                return
            }

            pendingPermissionPromise = promise
            activity.requestPermissions(
                arrayOf(Manifest.permission.READ_SMS, Manifest.permission.RECEIVE_SMS),
                SMS_PERMISSION_REQUEST_CODE,
                this
            )
        } catch (e: Exception) {
            pendingPermissionPromise = null
            promise.reject("E_PERM_REQUEST", e.message, e)
        }
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ): Boolean {
        if (requestCode != SMS_PERMISSION_REQUEST_CODE) return false
        val promise = pendingPermissionPromise
        pendingPermissionPromise = null
        promise?.resolve(buildPermissionStatusMap())
        return true
    }

    @ReactMethod
    fun setDetectionEnabled(enabled: Boolean, promise: Promise) {
        try {
            val prefs = reactCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit().putBoolean(KEY_SMS_ENABLED, enabled).apply()
            if (!enabled) {
                prefs.edit().remove(KEY_PENDING_QUEUE).apply()
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("E_PREFS", e.message, e)
        }
    }

    @ReactMethod
    fun readHistoricalSms(
        fromTimestampMs: Double,
        toTimestampMs: Double,
        maxCount: Int,
        promise: Promise
    ) {
        try {
            val readGranted = ContextCompat.checkSelfPermission(
                reactCtx,
                Manifest.permission.READ_SMS
            ) == PackageManager.PERMISSION_GRANTED

            if (!readGranted) {
                promise.reject("E_PERMISSION_DENIED", "READ_SMS permission has not been granted.")
                return
            }

            val result = Arguments.createArray()
            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE
            )
            val selection = "${Telephony.Sms.DATE} >= ? AND ${Telephony.Sms.DATE} <= ?"
            val selectionArgs = arrayOf(
                fromTimestampMs.toLong().toString(),
                toTimestampMs.toLong().toString()
            )
            val sortOrder = "${Telephony.Sms.DATE} DESC"

            val cursor = reactCtx.contentResolver.query(
                Telephony.Sms.Inbox.CONTENT_URI,
                projection,
                selection,
                selectionArgs,
                sortOrder
            )

            cursor?.use { c ->
                val idIdx = c.getColumnIndexOrThrow(Telephony.Sms._ID)
                val addrIdx = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
                val bodyIdx = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
                val dateIdx = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
                val limit = if (maxCount > 0) maxCount else 500
                var count = 0

                while (c.moveToNext() && count < limit) {
                    val body = c.getString(bodyIdx) ?: ""
                    if (!looksLikeFinancialSms(body)) {
                        continue
                    }
                    val item = Arguments.createMap()
                    item.putString("messageId", c.getString(idIdx) ?: "")
                    item.putString("senderId", c.getString(addrIdx) ?: "UNKNOWN")
                    item.putString("body", body)
                    item.putDouble("timestampMs", c.getLong(dateIdx).toDouble())
                    result.pushMap(item)
                    count++
                }
            }

            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("E_READ_SMS", e.message, e)
        }
    }

    @ReactMethod
    fun consumePendingQueuedSms(promise: Promise) {
        try {
            val prefs = reactCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val raw = prefs.getString(KEY_PENDING_QUEUE, null)
            prefs.edit().remove(KEY_PENDING_QUEUE).apply()

            val result = Arguments.createArray()
            if (!raw.isNullOrBlank()) {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val map = Arguments.createMap()
                    map.putString("messageId", obj.optString("messageId", ""))
                    map.putString("senderId", obj.optString("senderId", "UNKNOWN"))
                    map.putString("body", obj.optString("body", ""))
                    map.putDouble("timestampMs", obj.optLong("timestampMs", System.currentTimeMillis()).toDouble())
                    result.pushMap(map)
                }
            }
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("E_QUEUE_READ", e.message, e)
        }
    }

    companion object {
        const val PREFS_NAME = "myfinance_sms_prefs"
        const val KEY_SMS_ENABLED = "myfinance_sms_enabled"
        const val KEY_PENDING_QUEUE = "myfinance_pending_sms_queue"
        private const val SMS_PERMISSION_REQUEST_CODE = 4401

        @Volatile
        private var activeContextRef: WeakReference<ReactApplicationContext>? = null

        fun looksLikeFinancialSms(body: String): Boolean {
            if (body.length < 10 || body.length > 1200) return false
            val lower = body.lowercase()
            val hasFinanceCue =
                lower.contains("inr") ||
                    lower.contains("rs") ||
                    lower.contains("₹") ||
                    lower.contains("debited") ||
                    lower.contains("credited") ||
                    lower.contains("upi") ||
                    lower.contains("a/c") ||
                    lower.contains("acct") ||
                    lower.contains("withdrawn") ||
                    lower.contains("deposited") ||
                    lower.contains("refund") ||
                    lower.contains("salary")
            return hasFinanceCue
        }

        fun emitIncomingSms(
            messageId: String,
            senderId: String,
            body: String,
            timestampMs: Long
        ): Boolean {
            val ctx = activeContextRef?.get() ?: return false
            if (!ctx.hasActiveReactInstance()) return false
            return try {
                val map = Arguments.createMap()
                map.putString("messageId", messageId)
                map.putString("senderId", senderId)
                map.putString("body", body)
                map.putDouble("timestampMs", timestampMs.toDouble())
                ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("onBankSmsReceived", map)
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
