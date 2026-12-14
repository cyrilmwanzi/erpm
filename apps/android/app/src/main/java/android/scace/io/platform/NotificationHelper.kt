package android.scace.io.platform

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.ContentResolver
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.scace.io.R
import android.scace.io.telemetry.ScaceTelemetry

object NotificationHelper {
    const val CHANNEL_SHIFTS = "scace_shifts_v2"
    const val CHANNEL_TASKS = "scace_tasks_v2"
    const val CHANNEL_APPROVALS = "scace_approvals_v2"

    private const val LEGACY_CHANNEL_SHIFTS = "scace_shifts"
    private const val LEGACY_CHANNEL_TASKS = "scace_tasks"
    private const val LEGACY_CHANNEL_APPROVALS = "scace_approvals"

    fun getNotificationSoundUri(context: Context): Uri {
        return Uri.parse("${ContentResolver.SCHEME_ANDROID_RESOURCE}://${context.packageName}/${R.raw.scace_notification}")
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

    @SuppressLint("MissingPermission")
    fun showNotification(
        context: Context,
        channelId: String,
        title: String,
        body: String,
        notificationId: Int = (1000..99999).random()
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val soundUri = getNotificationSoundUri(context)
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setSound(soundUri)
            .setAutoCancel(true)
        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        }.onFailure { error ->
            ScaceTelemetry.captureException(error, "notification_notify", mapOf("channel" to channelId))
        }
    }
}
