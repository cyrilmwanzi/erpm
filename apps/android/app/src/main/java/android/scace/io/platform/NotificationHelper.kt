package android.scace.io.platform

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import android.scace.io.R
import android.scace.io.telemetry.ScaceTelemetry

object NotificationHelper {
    const val CHANNEL_SHIFTS = "scace_shifts"
    const val CHANNEL_TASKS = "scace_tasks"
    const val CHANNEL_APPROVALS = "scace_approvals"

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val channels = listOf(
                NotificationChannel(CHANNEL_SHIFTS, "Shift Reminders & Clock-In", NotificationManager.IMPORTANCE_DEFAULT),
                NotificationChannel(CHANNEL_TASKS, "Task Assignments & QA", NotificationManager.IMPORTANCE_HIGH),
                NotificationChannel(CHANNEL_APPROVALS, "Swap & Leave Updates", NotificationManager.IMPORTANCE_DEFAULT)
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
        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        }.onFailure { error ->
            ScaceTelemetry.captureException(error, "notification_notify", mapOf("channel" to channelId))
        }
    }
}
