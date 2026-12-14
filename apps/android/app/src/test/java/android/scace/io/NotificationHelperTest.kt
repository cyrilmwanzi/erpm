package android.scace.io

import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import android.scace.io.platform.NotificationHelper
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class NotificationHelperTest {

    @Test
    fun testNotificationChannelsConfiguredWithCustomSound() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        NotificationHelper.ensureChannels(context)

        val soundUri = NotificationHelper.getNotificationSoundUri(context)
        assertEquals("android.resource", soundUri.scheme)
        assertEquals(context.packageName, soundUri.authority)
        assertEquals("scace_notification", context.resources.getResourceEntryName(R.raw.scace_notification))
        assertEquals("/${R.raw.scace_notification}", soundUri.path)

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val shiftChannel = manager.getNotificationChannel(NotificationHelper.CHANNEL_SHIFTS)
        assertNotNull(shiftChannel)
        assertEquals(soundUri, shiftChannel.sound)

        val taskChannel = manager.getNotificationChannel(NotificationHelper.CHANNEL_TASKS)
        assertNotNull(taskChannel)
        assertEquals(soundUri, taskChannel.sound)

        val approvalChannel = manager.getNotificationChannel(NotificationHelper.CHANNEL_APPROVALS)
        assertNotNull(approvalChannel)
        assertEquals(soundUri, approvalChannel.sound)
    }
}
