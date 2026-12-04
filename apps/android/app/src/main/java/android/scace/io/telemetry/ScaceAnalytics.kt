package android.scace.io.telemetry

import android.content.Context
import android.scace.io.BuildConfig
import android.util.Log
import com.posthog.PostHog
import com.posthog.android.PostHogAndroid
import com.posthog.android.PostHogAndroidConfig

data class AnalyticsEventRecord(
    val type: String,
    val name: String,
    val properties: Map<String, Any> = emptyMap()
)

object ScaceAnalytics {
    private const val TAG = "ScaceAnalytics"
    private const val PLACEHOLDER_API_KEY = "YOUR_POSTHOG_API_KEY"
    const val DEFAULT_HOST = "https://us.i.posthog.com"

    @Volatile
    var isInitialized: Boolean = false
        private set

    @Volatile
    private var eventObserver: ((AnalyticsEventRecord) -> Unit)? = null

    fun setEventObserver(observer: ((AnalyticsEventRecord) -> Unit)?) {
        eventObserver = observer
    }

    fun isValidApiKey(apiKey: String?): Boolean {
        val trimmed = apiKey?.trim().orEmpty()
        if (trimmed.isEmpty()) return false
        if (trimmed == PLACEHOLDER_API_KEY ||
            trimmed == "MY_POSTHOG_API_KEY" ||
            trimmed == "<ph_project_token>"
        ) {
            return false
        }
        return !trimmed.any { it.isWhitespace() } && trimmed.length >= 8
    }

    fun normalizeHost(host: String?): String {
        val trimmed = host?.trim().orEmpty()
        if (trimmed.isEmpty()) return DEFAULT_HOST
        return if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
            trimmed.trimEnd('/')
        } else {
            "https://${trimmed.trimEnd('/')}"
        }
    }

    fun init(
        context: Context,
        apiKey: String = BuildConfig.POSTHOG_API_KEY,
        host: String = BuildConfig.POSTHOG_HOST
    ): Boolean {
        if (!isValidApiKey(apiKey)) {
            Log.i(TAG, "PostHog API key not configured (placeholder or blank); analytics disabled.")
            isInitialized = false
            return false
        }
        return runCatching {
            val config = PostHogAndroidConfig(
                projectToken = apiKey.trim(),
                host = normalizeHost(host)
            ).apply {
                captureApplicationLifecycleEvents = true
                captureScreenViews = false
                debug = BuildConfig.DEBUG
            }
            PostHogAndroid.setup(context.applicationContext, config)
            isInitialized = true
            true
        }.getOrElse { error ->
            Log.w(TAG, "Failed to initialize PostHog: ${error.message}")
            isInitialized = false
            false
        }
    }

    fun identifyUser(
        staffId: String,
        branchCode: String,
        fullName: String,
        workEmail: String,
        isSupervisor: Boolean
    ) {
        val props = mapOf<String, Any>(
            "branch_code" to branchCode,
            "name" to fullName,
            "email" to workEmail,
            "role" to if (isSupervisor) "supervisor" else "staff",
            "is_supervisor" to isSupervisor
        )
        eventObserver?.invoke(AnalyticsEventRecord("identify", staffId, props))
        if (!isInitialized) return
        runCatching {
            PostHog.identify(
                distinctId = staffId,
                userProperties = props
            )
        }
    }

    fun resetUser() {
        eventObserver?.invoke(AnalyticsEventRecord("reset", "user_reset"))
        if (!isInitialized) return
        runCatching {
            PostHog.reset()
        }
    }

    fun trackFeature(
        eventName: String,
        properties: Map<String, Any> = emptyMap()
    ) {
        eventObserver?.invoke(AnalyticsEventRecord("feature", eventName, properties))
        if (!isInitialized) return
        runCatching {
            PostHog.capture(
                event = eventName,
                properties = properties.ifEmpty { null }
            )
        }
    }

    fun trackScreen(
        screenName: String,
        properties: Map<String, Any> = emptyMap()
    ) {
        eventObserver?.invoke(AnalyticsEventRecord("screen", screenName, properties))
        if (!isInitialized) return
        runCatching {
            PostHog.screen(
                screenTitle = screenName,
                properties = properties.ifEmpty { null }
            )
        }
    }

    fun flush() {
        if (!isInitialized) return
        runCatching {
            PostHog.flush()
        }
    }
}
