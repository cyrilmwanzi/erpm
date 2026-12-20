package android.scace.io.platform

import android.scace.io.telemetry.ScaceTelemetry
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

class ScaceMessagingService : FirebaseMessagingService() {

    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        runCatching {
            FcmTokenManager.onNewToken(token)
        }.onFailure { error ->
            ScaceTelemetry.captureException(error, "fcm_on_new_token")
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        runCatching {
            val data = message.data
            val title = message.notification?.title
                ?: data["title"]
                ?: "Scace Workforce Update"
            val body = message.notification?.body
                ?: data["body"]
                ?: "You have a new notification."

            val notificationId = data["notificationId"]?.takeIf { it.isNotBlank() }
            val targetType = data["targetType"]?.takeIf { it.isNotBlank() }
            val referenceId = data["referenceId"]?.takeIf { it.isNotBlank() }
            val category = (data["category"] ?: "").uppercase()

            val channelId = when (category) {
                "SHIFT", "HANDOVER" -> NotificationHelper.CHANNEL_SHIFTS
                "APPROVAL", "LEAVE" -> NotificationHelper.CHANNEL_APPROVALS
                else -> NotificationHelper.CHANNEL_TASKS
            }

            val stableId = NotificationHelper.stableNotificationId(
                notificationId ?: message.messageId ?: "$title:$referenceId"
            )

            NotificationHelper.showNotification(
                context = applicationContext,
                channelId = channelId,
                title = title,
                body = body,
                notificationId = stableId,
                targetNotificationId = notificationId,
                targetType = targetType,
                referenceId = referenceId
            )

            FcmTokenManager.notifyInboxUpdated()
        }.onFailure { error ->
            ScaceTelemetry.captureException(error, "fcm_on_message_received")
        }
    }
}
