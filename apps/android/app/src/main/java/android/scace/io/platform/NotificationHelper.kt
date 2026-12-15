package android.scace.io.platform

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.scace.io.MainActivity
import android.scace.io.R
import android.scace.io.telemetry.ScaceTelemetry
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class NotificationDeepLinkTarget(
    val notificationId: String? = null,
    val targetType: String? = null,
    val referenceId: String? = null
)

object NotificationDeepLinkBus {
    private val _pendingTarget = MutableStateFlow<NotificationDeepLinkTarget?>(null)
    val pendingTarget: StateFlow<NotificationDeepLinkTarget?> = _pendingTarget.asStateFlow()

    fun emit(target: NotificationDeepLinkTarget) {
        _pendingTarget.value = target
    }

    fun consume(expected: NotificationDeepLinkTarget? = null): NotificationDeepLinkTarget? {
        val current = _pendingTarget.value ?: return null
        if (expected != null && current != expected) return null
        _pendingTarget.value = null
        return current
    }

    fun clear() {
        _pendingTarget.value = null
    }
}

object NotificationHelper {
    const val CHANNEL_SHIFTS = "scace_shifts_v2"
    const val CHANNEL_TASKS = "scace_tasks_v2"
    const val CHANNEL_APPROVALS = "scace_approvals_v2"

    const val ACTION_OPEN_NOTIFICATION = "android.scace.io.action.OPEN_NOTIFICATION"
    const val EXTRA_NOTIFICATION_ID = "extra_notification_id"
    const val EXTRA_NOTIFICATION_TARGET_TYPE = "extra_notification_target_type"
    const val EXTRA_NOTIFICATION_REFERENCE_ID = "extra_notification_reference_id"

    private const val LEGACY_CHANNEL_SHIFTS = "scace_shifts"
    private const val LEGACY_CHANNEL_TASKS = "scace_tasks"
    private const val LEGACY_CHANNEL_APPROVALS = "scace_approvals"

    fun getNotificationSoundUri(context: Context): Uri {
        return Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/${R.raw.scace_notification}")
    }

    fun stableNotificationId(key: String): Int {
        return 10_000 + (key.hashCode() and 0x7FFF_FFFF) % 899_999
    }

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            runCatching {
                manager.deleteNotificationChannel(LEGACY_CHANNEL_SHIFTS)
                manager.deleteNotificationChannel(LEGACY_CHANNEL_TASKS)
                manager.deleteNotificationChannel(LEGACY_CHANNEL_APPROVALS)
            }
            val soundUri = getNotificationSoundUri(context)
            val audioAttributes = AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .build()

            val channels = listOf(
                NotificationChannel(CHANNEL_SHIFTS, "Shift Reminders & Clock-In", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Shift reminders, duty status, and clock-in notifications"
                    setSound(soundUri, audioAttributes)
                    enableVibration(true)
                },
                NotificationChannel(CHANNEL_TASKS, "Task Assignments & QA", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Task assignments, checklists, and floor QA updates"
                    setSound(soundUri, audioAttributes)
                    enableVibration(true)
                },
                NotificationChannel(CHANNEL_APPROVALS, "Swap & Leave Updates", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Manager approvals, shift swaps, and leave status"
                    setSound(soundUri, audioAttributes)
                    enableVibration(true)
                }
            )
            channels.forEach { manager.createNotificationChannel(it) }
        }
    }

    fun hasNotificationPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun buildOpenIntent(
        context: Context,
        targetNotificationId: String? = null,
        targetType: String? = null,
        referenceId: String? = null
    ): Intent {
        return Intent(context, MainActivity::class.java).apply {
            action = ACTION_OPEN_NOTIFICATION
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            if (!targetNotificationId.isNullOrBlank()) {
                putExtra(EXTRA_NOTIFICATION_ID, targetNotificationId)
            }
            if (!targetType.isNullOrBlank()) {
                putExtra(EXTRA_NOTIFICATION_TARGET_TYPE, targetType)
            }
            if (!referenceId.isNullOrBlank()) {
                putExtra(EXTRA_NOTIFICATION_REFERENCE_ID, referenceId)
            }
        }
    }

    fun buildContentPendingIntent(
        context: Context,
        requestCode: Int,
        targetNotificationId: String? = null,
        targetType: String? = null,
        referenceId: String? = null
    ): PendingIntent {
        val intent = buildOpenIntent(
            context = context,
            targetNotificationId = targetNotificationId,
            targetType = targetType,
            referenceId = referenceId
        )
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun parseDeepLinkIntent(intent: Intent?): NotificationDeepLinkTarget? {
        if (intent == null) return null
        val notifId = intent.getStringExtra(EXTRA_NOTIFICATION_ID)?.takeIf { it.isNotBlank() }
        val targetType = intent.getStringExtra(EXTRA_NOTIFICATION_TARGET_TYPE)?.takeIf { it.isNotBlank() }
        val referenceId = intent.getStringExtra(EXTRA_NOTIFICATION_REFERENCE_ID)?.takeIf { it.isNotBlank() }
        if (notifId != null || targetType != null || referenceId != null) {
            return NotificationDeepLinkTarget(
                notificationId = notifId,
                targetType = targetType,
                referenceId = referenceId
            )
        }
        val data = intent.data
        if (data != null && data.scheme == "scace" && data.host == "notifications") {
            val pathId = data.pathSegments.firstOrNull()?.takeIf { it.isNotBlank() }
            return NotificationDeepLinkTarget(
                notificationId = pathId,
                targetType = data.getQueryParameter("targetType")?.takeIf { it.isNotBlank() },
                referenceId = data.getQueryParameter("referenceId")?.takeIf { it.isNotBlank() }
            )
        }
        if (intent.action == ACTION_OPEN_NOTIFICATION) {
            return NotificationDeepLinkTarget()
        }
        return null
    }

    @SuppressLint("MissingPermission")
    fun showNotification(
        context: Context,
        channelId: String,
        title: String,
        body: String,
        notificationId: Int = (1000..99999).random(),
        targetNotificationId: String? = null,
        targetType: String? = null,
        referenceId: String? = null,
        contentIntent: PendingIntent? = null
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val soundUri = getNotificationSoundUri(context)
        val resolvedIntent = contentIntent ?: buildContentPendingIntent(
            context = context,
            requestCode = notificationId,
            targetNotificationId = targetNotificationId,
            targetType = targetType,
            referenceId = referenceId
        )
        val priority = if (channelId == CHANNEL_TASKS) {
            NotificationCompat.PRIORITY_HIGH
        } else {
            NotificationCompat.PRIORITY_DEFAULT
        }
        val category = when (channelId) {
            CHANNEL_SHIFTS -> NotificationCompat.CATEGORY_REMINDER
            CHANNEL_TASKS -> NotificationCompat.CATEGORY_MESSAGE
            else -> NotificationCompat.CATEGORY_STATUS
        }
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(priority)
            .setCategory(category)
            .setSound(soundUri)
            .setContentIntent(resolvedIntent)
            .setAutoCancel(true)
        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        }.onFailure { error ->
            ScaceTelemetry.captureException(error, "notification_notify", mapOf("channel" to channelId))
        }
    }
}

