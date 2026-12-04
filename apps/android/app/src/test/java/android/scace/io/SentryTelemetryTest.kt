package android.scace.io

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import android.scace.io.telemetry.ScaceTelemetry
import io.sentry.SentryLevel
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class SentryTelemetryTest {

    @Test
    fun testBuildConfigExposesSentryDsnField() {
        assertNotNull(BuildConfig.SENTRY_DSN)
    }

    @Test
    fun testDsnValidationRejectsBlankAndPlaceholder() {
        assertFalse(ScaceTelemetry.isValidDsn(null))
        assertFalse(ScaceTelemetry.isValidDsn(""))
        assertFalse(ScaceTelemetry.isValidDsn("   "))
        assertFalse(ScaceTelemetry.isValidDsn("YOUR_SENTRY_DSN"))
        assertFalse(ScaceTelemetry.isValidDsn("https://example.com/no-key"))
        assertTrue(ScaceTelemetry.isValidDsn("https://publicKey@o0.ingest.sentry.io/123456"))
    }

    @Test
    fun testSafeInitWithPlaceholderAndNoOpTelemetryCalls() {
        val context = ApplicationProvider.getApplicationContext<Application>()
        val initialized = ScaceTelemetry.init(context, "YOUR_SENTRY_DSN")
        assertFalse(initialized)

        // Ensure telemetry calls remain safe no-ops when Sentry is disabled
        ScaceTelemetry.setUserContext("SC-101", "CHB-01", isSupervisor = true)
        ScaceTelemetry.recordBreadcrumb("test", "Safe no-op breadcrumb", SentryLevel.INFO, mapOf("k" to "v"))
        ScaceTelemetry.captureException(IllegalStateException("Test non-fatal"), "unit_test", mapOf("step" to 1))
        ScaceTelemetry.captureMessage("Safe no-op message", SentryLevel.WARNING)
        ScaceTelemetry.clearUserContext()
    }
}
