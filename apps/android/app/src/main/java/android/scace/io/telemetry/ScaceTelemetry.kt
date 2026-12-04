package android.scace.io.telemetry

import android.content.Context
import android.util.Log
import android.scace.io.BuildConfig
import io.sentry.Breadcrumb
import io.sentry.Sentry
import io.sentry.SentryLevel
import io.sentry.android.core.SentryAndroid
import io.sentry.protocol.User

object ScaceTelemetry {
    private const val TAG = "ScaceTelemetry"
    private const val PLACEHOLDER_DSN = "YOUR_SENTRY_DSN"

    @Volatile
    var isInitialized: Boolean = false
        private set

    fun isValidDsn(dsn: String?): Boolean {
        val trimmed = dsn?.trim().orEmpty()
        if (trimmed.isEmpty() || trimmed == PLACEHOLDER_DSN) return false
        return (trimmed.startsWith("https://") || trimmed.startsWith("http://")) &&
            trimmed.contains("@")
    }

    fun init(context: Context, dsn: String = BuildConfig.SENTRY_DSN): Boolean {
        if (!isValidDsn(dsn)) {
            Log.i(TAG, "Sentry DSN not configured (placeholder or blank); error reporting disabled.")
            isInitialized = false
            return false
        }
        return runCatching {
            SentryAndroid.init(context.applicationContext) { options ->
                options.dsn = dsn.trim()
                options.release = "${BuildConfig.APPLICATION_ID}@${BuildConfig.VERSION_NAME}+${BuildConfig.VERSION_CODE}"
                options.environment = if (BuildConfig.DEBUG) "debug" else "production"
                options.tracesSampleRate = if (BuildConfig.DEBUG) 1.0 else 0.2
                options.isAttachScreenshot = false
                options.isAttachViewHierarchy = false
                options.isAnrEnabled = true
                options.isEnableUserInteractionBreadcrumbs = true
            }
            isInitialized = true
            true
        }.getOrElse { error ->
            Log.w(TAG, "Failed to initialize Sentry: ${error.message}")
            isInitialized = false
            false
        }
    }

    fun setUserContext(staffId: String, branchCode: String, isSupervisor: Boolean) {
        if (!isInitialized) return
        runCatching {
            Sentry.setUser(User().apply { id = staffId })
            Sentry.setTag("branch_code", branchCode)
            Sentry.setTag("role", if (isSupervisor) "supervisor" else "staff")
        }
    }

    fun clearUserContext() {
        if (!isInitialized) return
        runCatching {
            Sentry.setUser(null)
            Sentry.removeTag("role")
        }
    }

    fun recordBreadcrumb(
        category: String,
        message: String,
        level: SentryLevel = SentryLevel.INFO,
        data: Map<String, Any> = emptyMap()
    ) {
        if (!isInitialized) return
        runCatching {
            val breadcrumb = Breadcrumb().apply {
                this.category = category
                this.message = message
                this.level = level
                data.forEach { (key, value) -> setData(key, value) }
            }
            Sentry.addBreadcrumb(breadcrumb)
        }
    }

    fun captureException(
        throwable: Throwable,
        contextTag: String,
        extras: Map<String, Any> = emptyMap()
    ) {
        if (!isInitialized) return
        runCatching {
            Sentry.withScope { scope ->
                scope.setTag("scace_context", contextTag)
                extras.forEach { (key, value) -> scope.setExtra(key, value.toString()) }
                Sentry.captureException(throwable)
            }
        }
    }

    fun captureMessage(message: String, level: SentryLevel = SentryLevel.INFO) {
        if (!isInitialized) return
        runCatching {
            Sentry.captureMessage(message, level)
        }
    }
}
