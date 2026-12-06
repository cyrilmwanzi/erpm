package android.scace.io.auth

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import kotlinx.serialization.json.Json
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private val Context.authSecureDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "scace_auth_secure_store"
)

interface TokenCipher {
    fun encrypt(plainText: String): String
    fun decrypt(cipherPayload: String): String?
}

class AndroidKeystoreTokenCipher(
    private val keyAlias: String = "scace_auth_aes_gcm_key"
) : TokenCipher {

    @Volatile
    private var fallbackKey: SecretKey? = null

    private fun getOrCreateKey(): SecretKey {
        val androidKeyStore = runCatching {
            KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        }.getOrNull()

        if (androidKeyStore != null) {
            val existing = runCatching {
                (androidKeyStore.getEntry(keyAlias, null) as? KeyStore.SecretKeyEntry)?.secretKey
            }.getOrNull()
            if (existing != null) return existing

            val generated = runCatching {
                val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
                val spec = KeyGenParameterSpec.Builder(
                    keyAlias,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .build()
                generator.init(spec)
                generator.generateKey()
            }.getOrNull()
            if (generated != null) return generated
        }

        // Robolectric / non-AndroidKeyStore JVM test environment fallback
        return fallbackKey ?: synchronized(this) {
            fallbackKey ?: KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also {
                fallbackKey = it
            }
        }
    }

    override fun encrypt(plainText: String): String {
        val key = getOrCreateKey()
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key)
        val iv = cipher.iv
        val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
        val dataB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
        return "$ivB64:$dataB64"
    }

    override fun decrypt(cipherPayload: String): String? {
        val parts = cipherPayload.split(':', limit = 2)
        if (parts.size != 2) return null
        return runCatching {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP)
            val key = getOrCreateKey()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        }.getOrNull()
    }
}

class EncryptedTokenStore(
    private val context: Context,
    private val cipher: TokenCipher = AndroidKeystoreTokenCipher(),
    private val dataStore: DataStore<Preferences> = context.authSecureDataStore
) {
    private object Keys {
        val ENCRYPTED_SESSION = stringPreferencesKey("encrypted_auth_session")
        val ENCRYPTED_PKCE = stringPreferencesKey("encrypted_pkce_state")
        val ENCRYPTED_DEVICE_CHECKIN = stringPreferencesKey("encrypted_device_checkin")
    }

    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    suspend fun saveSession(session: StoredAuthSession) {
        val serialized = json.encodeToString(StoredAuthSession.serializer(), session)
        val encrypted = cipher.encrypt(serialized)
        dataStore.edit { prefs ->
            prefs[Keys.ENCRYPTED_SESSION] = encrypted
        }
    }

    suspend fun loadSession(): StoredAuthSession? {
        val prefs = dataStore.data.first()
        val encrypted = prefs[Keys.ENCRYPTED_SESSION] ?: return null
        val decrypted = cipher.decrypt(encrypted) ?: return null
        return runCatching {
            json.decodeFromString(StoredAuthSession.serializer(), decrypted)
        }.getOrNull()
    }

    suspend fun updateActiveOrganization(organizationId: String): StoredAuthSession? {
        val current = loadSession() ?: return null
        val updated = current.copy(activeOrganizationId = organizationId)
        saveSession(updated)
        return updated
    }

    suspend fun clearSession() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.ENCRYPTED_SESSION)
            prefs.remove(Keys.ENCRYPTED_DEVICE_CHECKIN)
        }
    }

    suspend fun saveDeviceCheckIn(state: DeviceCheckInState) {
        val serialized = json.encodeToString(DeviceCheckInState.serializer(), state)
        val encrypted = cipher.encrypt(serialized)
        dataStore.edit { prefs ->
            prefs[Keys.ENCRYPTED_DEVICE_CHECKIN] = encrypted
        }
    }

    suspend fun loadDeviceCheckIn(): DeviceCheckInState? {
        val prefs = dataStore.data.first()
        val encrypted = prefs[Keys.ENCRYPTED_DEVICE_CHECKIN] ?: return null
        val decrypted = cipher.decrypt(encrypted) ?: return null
        return runCatching {
            json.decodeFromString(DeviceCheckInState.serializer(), decrypted)
        }.getOrNull()
    }

    suspend fun clearDeviceCheckIn() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.ENCRYPTED_DEVICE_CHECKIN)
        }
    }

    suspend fun savePendingPkce(pkceState: PendingPkceState) {
        val serialized = json.encodeToString(PendingPkceState.serializer(), pkceState)
        val encrypted = cipher.encrypt(serialized)
        dataStore.edit { prefs ->
            prefs[Keys.ENCRYPTED_PKCE] = encrypted
        }
    }

    suspend fun consumePendingPkce(): PendingPkceState? {
        val prefs = dataStore.data.first()
        val encrypted = prefs[Keys.ENCRYPTED_PKCE] ?: return null
        dataStore.edit { editPrefs ->
            editPrefs.remove(Keys.ENCRYPTED_PKCE)
        }
        val decrypted = cipher.decrypt(encrypted) ?: return null
        return runCatching {
            json.decodeFromString(PendingPkceState.serializer(), decrypted)
        }.getOrNull()
    }

    suspend fun clearPendingPkce() {
        dataStore.edit { prefs ->
            prefs.remove(Keys.ENCRYPTED_PKCE)
        }
    }
}
