package android.scace.io.auth

import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.scace.io.BuildConfig
import android.util.Base64
import androidx.browser.customtabs.CustomTabsIntent
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import java.security.MessageDigest
import java.security.SecureRandom

object OAuthCallbackBus {
    private val _callbacks = MutableSharedFlow<Uri>(extraBufferCapacity = 4)
    val callbacks: SharedFlow<Uri> = _callbacks.asSharedFlow()

    fun emit(uri: Uri) {
        _callbacks.tryEmit(uri)
    }
}

sealed interface OAuthCallbackParseResult {
    data class AuthorizationCode(val code: String, val state: String) : OAuthCallbackParseResult
    data class Error(val error: String, val description: String?) : OAuthCallbackParseResult
    data class Invalid(val reason: String) : OAuthCallbackParseResult
}

object OAuthPkceHelper {
    const val REDIRECT_URI_CUSTOM_SCHEME = "scace://oauth/callback"
    const val REDIRECT_URI_APP_LINK = "https://auth.scace.io/android/callback"
    const val DEFAULT_FIRST_PARTY_CLIENT_ID = "scace_android"
    const val DEFAULT_SCOPE =
        "openid profile email offline_access erpWorkspace:read organizationSettings:read staff:read staff:selfUpdate location:read device:read device:checkIn workShift:read workShift:clockIn workItem:read workItem:create workItem:update workItem:logTime workItem:submitReview workItem:approve workItem:complete timeOff:read timeOff:request timeOff:approve storage:read storage:upload order:read invoice:read receipt:read communication:read"
    private const val PLACEHOLDER_CLIENT_ID = "YOUR_SCACE_OAUTH_CLIENT_ID"

    private val secureRandom = SecureRandom()

    fun resolveClientId(configured: String = BuildConfig.SCACE_OAUTH_CLIENT_ID): String? {
        val trimmed = configured.trim()
        if (trimmed.isEmpty() || trimmed == PLACEHOLDER_CLIENT_ID) return null
        return trimmed
    }

    fun generateCodeVerifier(): String {
        val bytes = ByteArray(48)
        secureRandom.nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    fun generateCodeChallengeS256(verifier: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(verifier.toByteArray(Charsets.US_ASCII))
        return Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    fun generateState(): String {
        val bytes = ByteArray(24)
        secureRandom.nextBytes(bytes)
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    fun buildAuthorizationUri(
        authBaseUrl: String = ScaceAuthApi.DEFAULT_AUTH_BASE_URL,
        clientId: String,
        redirectUri: String = REDIRECT_URI_CUSTOM_SCHEME,
        codeChallenge: String,
        state: String,
        scope: String = DEFAULT_SCOPE,
        deviceIdentifier: String = "android-device"
    ): Uri {
        val cleanBase = authBaseUrl.trimEnd('/')
        return Uri.parse("$cleanBase/oauth/consent").buildUpon()
            .appendQueryParameter("client_id", clientId)
            .appendQueryParameter("redirect_uri", redirectUri)
            .appendQueryParameter("response_type", "code")
            .appendQueryParameter("scope", scope)
            .appendQueryParameter("state", state)
            .appendQueryParameter("code_challenge", codeChallenge)
            .appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("device_identifier", deviceIdentifier)
            .appendQueryParameter("device_name", Build.MODEL.orEmpty().ifBlank { "Android" })
            .appendQueryParameter("device_os_version", "Android ${Build.VERSION.RELEASE.orEmpty()}")
            .appendQueryParameter("device_app_version", BuildConfig.VERSION_NAME)
            .build()
    }

    fun launchCustomTabsLogin(
        context: Context,
        authBaseUrl: String = ScaceAuthApi.DEFAULT_AUTH_BASE_URL,
        clientId: String,
        redirectUri: String = REDIRECT_URI_CUSTOM_SCHEME,
        codeChallenge: String,
        state: String,
        scope: String = DEFAULT_SCOPE
    ) {
        val androidId = runCatching {
            Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
        }.getOrNull().orEmpty().ifBlank { "android-device" }

        val authUri = buildAuthorizationUri(
            authBaseUrl = authBaseUrl,
            clientId = clientId,
            redirectUri = redirectUri,
            codeChallenge = codeChallenge,
            state = state,
            scope = scope,
            deviceIdentifier = androidId
        )
        CustomTabsIntent.Builder()
            .setShowTitle(true)
            .build()
            .launchUrl(context, authUri)
    }

    fun parseCallbackUri(uri: Uri): OAuthCallbackParseResult {
        val error = uri.getQueryParameter("error")
        if (!error.isNullOrBlank()) {
            return OAuthCallbackParseResult.Error(
                error = error,
                description = uri.getQueryParameter("error_description")
            )
        }
        val code = uri.getQueryParameter("code")
        val state = uri.getQueryParameter("state")
        if (code.isNullOrBlank() || state.isNullOrBlank()) {
            return OAuthCallbackParseResult.Invalid("Callback URI missing authorization code or state.")
        }
        return OAuthCallbackParseResult.AuthorizationCode(code = code, state = state)
    }
}
