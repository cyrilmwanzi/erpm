package android.scace.io.platform

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Coordinates FCM registration tokens and push-triggered inbox refreshes.
 * Guards every Firebase call so debug/local builds without google-services.json
 * degrade gracefully without crashing.
 */
object FcmTokenManager {
    private val _currentToken = MutableStateFlow<String?>(null)
    val currentToken: StateFlow<String?> = _currentToken.asStateFlow()

    private val _tokenEvents = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val tokenEvents: SharedFlow<String> = _tokenEvents.asSharedFlow()

    private val _inboxRefreshEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 8)
    val inboxRefreshEvents: SharedFlow<Unit> = _inboxRefreshEvents.asSharedFlow()

    private val _isFirebaseConfigured = MutableStateFlow(false)
    val isFirebaseConfigured: StateFlow<Boolean> = _isFirebaseConfigured.asStateFlow()

    fun isAvailable(context: Context): Boolean {
        val available = runCatching {
            FirebaseApp.getApps(context.applicationContext).isNotEmpty()
        }.getOrDefault(false)
        _isFirebaseConfigured.value = available
        return available
    }

    fun onNewToken(token: String) {
        val normalized = token.trim()
        if (normalized.isEmpty()) return
        _currentToken.value = normalized
        _tokenEvents.tryEmit(normalized)
    }

    fun notifyInboxUpdated() {
        _inboxRefreshEvents.tryEmit(Unit)
    }

    @Suppress("DEPRECATION")
    suspend fun fetchToken(context: Context): String? {
        if (!isAvailable(context)) {
            return null
        }
        return suspendCancellableCoroutine { cont ->
            runCatching {
                FirebaseMessaging.getInstance().token
                    .addOnSuccessListener { token ->
                        val normalized = token?.trim().takeIf { !it.isNullOrBlank() }
                        if (normalized != null) {
                            _currentToken.value = normalized
                        }
                        if (cont.isActive) cont.resume(normalized)
                    }
                    .addOnFailureListener {
                        if (cont.isActive) cont.resume(null)
                    }
            }.onFailure {
                if (cont.isActive) cont.resume(null)
            }
        }
    }

    fun clearToken() {
        _currentToken.value = null
    }
}
