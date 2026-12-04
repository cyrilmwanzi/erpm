package android.scace.io.platform

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.util.Base64
import androidx.credentials.CreatePublicKeyCredentialRequest
import androidx.credentials.CreatePublicKeyCredentialResponse
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPublicKeyCredentialOption
import androidx.credentials.PublicKeyCredential
import androidx.credentials.exceptions.CreateCredentialCancellationException
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.CreateCredentialInterruptedException
import androidx.credentials.exceptions.CreateCredentialNoCreateOptionException
import androidx.credentials.exceptions.CreateCredentialProviderConfigurationException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.GetCredentialInterruptedException
import androidx.credentials.exceptions.GetCredentialProviderConfigurationException
import androidx.credentials.exceptions.NoCredentialException
import androidx.credentials.exceptions.publickeycredential.CreatePublicKeyCredentialDomException
import androidx.credentials.exceptions.publickeycredential.GetPublicKeyCredentialDomException
import android.scace.io.auth.ApiCallResult
import android.scace.io.auth.PasskeyAuthVerifyResult
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.data.local.PasskeyEntity
import android.scace.io.telemetry.ScaceTelemetry
import io.sentry.SentryLevel
import org.json.JSONArray
import org.json.JSONObject
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

sealed interface PasskeyRegistrationResult {
    data class Success(val passkey: PasskeyEntity) : PasskeyRegistrationResult
    data class Cancelled(val message: String) : PasskeyRegistrationResult
    data class Error(val message: String) : PasskeyRegistrationResult
}

sealed interface PasskeySignInResult {
    data class Success(
        val credentialId: String,
        val userHandle: String?,
        val responseJson: String
    ) : PasskeySignInResult
    data class Cancelled(val message: String) : PasskeySignInResult
    data class NoCredentials(val message: String) : PasskeySignInResult
    data class Error(val message: String) : PasskeySignInResult
}

sealed interface ServerPasskeyAuthOutcome {
    data class Success(val result: PasskeyAuthVerifyResult) : ServerPasskeyAuthOutcome
    data class Cancelled(val message: String) : ServerPasskeyAuthOutcome
    data class NoCredentials(val message: String) : ServerPasskeyAuthOutcome
    data class Error(val message: String) : ServerPasskeyAuthOutcome
}

object ScacePasskeyManager {
    const val RP_ID = "auth.scace.io"
    const val RP_NAME = "Scace Workforce"
    const val ASSET_LINKS_URL = "https://auth.scace.io/.well-known/assetlinks.json"
    const val DEBUG_SHA256_FINGERPRINT =
        "22:CD:42:D0:84:75:CC:E9:7A:36:0E:18:BF:02:17:96:61:23:4D:C9:2D:A9:1C:87:3B:FB:C7:E0:19:0D:20:3B"

    private val secureRandom = SecureRandom()

    fun generateChallengeBase64Url(numBytes: Int = 32): String {
        val bytes = ByteArray(numBytes)
        secureRandom.nextBytes(bytes)
        return encodeBase64Url(bytes)
    }

    fun encodeBase64Url(bytes: ByteArray): String {
        return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }

    fun decodeBase64Url(encoded: String): ByteArray {
        return Base64.decode(encoded, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }

    fun buildCreatePasskeyRequestJson(
        challenge: String,
        staffId: String,
        userEmail: String,
        displayName: String,
        rpId: String = RP_ID,
        rpName: String = RP_NAME,
        excludeCredentialIds: List<String> = emptyList()
    ): String {
        val userIdEncoded = encodeBase64Url(staffId.toByteArray(Charsets.UTF_8))
        val json = JSONObject().apply {
            put("challenge", challenge)
            put("rp", JSONObject().apply {
                put("id", rpId)
                put("name", rpName)
            })
            put("user", JSONObject().apply {
                put("id", userIdEncoded)
                put("name", userEmail.trim().ifEmpty { staffId })
                put("displayName", displayName.trim().ifEmpty { staffId })
            })
            put("pubKeyCredParams", JSONArray().apply {
                put(JSONObject().apply {
                    put("type", "public-key")
                    put("alg", -7) // ES256
                })
                put(JSONObject().apply {
                    put("type", "public-key")
                    put("alg", -257) // RS256
                })
            })
            put("timeout", 180000)
            put("attestation", "none")
            put("authenticatorSelection", JSONObject().apply {
                put("residentKey", "required")
                put("requireResidentKey", true)
                put("userVerification", "required")
            })
            if (excludeCredentialIds.isNotEmpty()) {
                put("excludeCredentials", JSONArray().apply {
                    excludeCredentialIds.forEach { credId ->
                        put(JSONObject().apply {
                            put("type", "public-key")
                            put("id", credId)
                        })
                    }
                })
            }
        }
        return json.toString()
    }

    fun buildGetPasskeyRequestJson(
        challenge: String,
        rpId: String = RP_ID,
        allowedCredentialIds: List<String> = emptyList()
    ): String {
        val json = JSONObject().apply {
            put("challenge", challenge)
            put("rpId", rpId)
            put("timeout", 180000)
            put("userVerification", "required")
            put("allowCredentials", JSONArray().apply {
                allowedCredentialIds.forEach { credId ->
                    put(JSONObject().apply {
                        put("type", "public-key")
                        put("id", credId)
                    })
                }
            })
        }
        return json.toString()
    }

    fun parseRegistrationResponse(
        responseJson: String,
        userEmail: String,
        staffId: String,
        rpId: String = RP_ID
    ): PasskeyEntity {
        val root = JSONObject(responseJson)
        val credentialId = root.optString("id").ifBlank {
            root.optString("rawId").ifBlank { generateChallengeBase64Url(16) }
        }
        val attachment = root.optString("authenticatorAttachment").ifBlank { "platform" }
        val clientExt = root.optJSONObject("clientExtensionResults")
        val credProps = clientExt?.optJSONObject("credProps")
        val isResidentSynced = credProps?.optBoolean("rk", true) ?: true

        val deviceLabel = buildString {
            append(Build.MANUFACTURER.replaceFirstChar { it.uppercase() })
            append(" ")
            append(Build.MODEL)
        }.trim().ifBlank { "Android Passkey" }

        val providerName = if (attachment == "cross-platform") {
            "Hardware Security Key"
        } else {
            "Google Password Manager"
        }

        val nowLabel = formatNowTimestamp()
        return PasskeyEntity(
            credentialId = credentialId,
            label = "$providerName ($deviceLabel)",
            providerName = providerName,
            rpId = rpId,
            userEmail = userEmail,
            staffId = staffId,
            aaguid = null,
            authenticatorAttachment = attachment,
            isSynced = isResidentSynced && attachment != "cross-platform",
            createdAtLabel = nowLabel,
            lastUsedLabel = "Registered $nowLabel",
            rawResponseJson = responseJson
        )
    }

    fun verifyAuthenticationResponse(
        responseJson: String,
        expectedChallenge: String
    ): PasskeySignInResult {
        return runCatching {
            val root = JSONObject(responseJson)
            val credentialId = root.optString("id")
            if (credentialId.isBlank()) {
                return PasskeySignInResult.Error("Passkey response did not include a credential ID.")
            }
            val responseObj = root.optJSONObject("response")
            val userHandleB64 = responseObj?.optString("userHandle").orEmpty()
            val userHandle = if (userHandleB64.isNotBlank()) {
                runCatching { String(decodeBase64Url(userHandleB64), Charsets.UTF_8) }.getOrNull()
            } else null

            val clientDataB64 = responseObj?.optString("clientDataJSON").orEmpty()
            if (clientDataB64.isNotBlank()) {
                val clientDataStr = String(decodeBase64Url(clientDataB64), Charsets.UTF_8)
                val clientData = JSONObject(clientDataStr)
                val returnedChallenge = clientData.optString("challenge")
                val type = clientData.optString("type")
                if (type.isNotBlank() && type != "webauthn.get") {
                    return PasskeySignInResult.Error("Unexpected WebAuthn assertion type: $type")
                }
                if (returnedChallenge.isNotBlank() && returnedChallenge != expectedChallenge) {
                    return PasskeySignInResult.Error("Passkey challenge verification failed.")
                }
            }

            PasskeySignInResult.Success(
                credentialId = credentialId,
                userHandle = userHandle,
                responseJson = responseJson
            )
        }.getOrElse { error ->
            PasskeySignInResult.Error("Unable to parse passkey response: ${error.message}")
        }
    }

    suspend fun registerPasskey(
        context: Context,
        staffId: String,
        userEmail: String,
        displayName: String,
        existingCredentialIds: List<String> = emptyList()
    ): PasskeyRegistrationResult {
        val uiContext = context.findActivity() ?: context
        val challenge = generateChallengeBase64Url()
        val requestJson = buildCreatePasskeyRequestJson(
            challenge = challenge,
            staffId = staffId,
            userEmail = userEmail,
            displayName = displayName,
            rpId = RP_ID,
            excludeCredentialIds = existingCredentialIds
        )
        val credentialManager = CredentialManager.create(uiContext)
        val request = CreatePublicKeyCredentialRequest(requestJson = requestJson)

        return try {
            val result = credentialManager.createCredential(
                context = uiContext,
                request = request
            )
            if (result is CreatePublicKeyCredentialResponse) {
                val entity = parseRegistrationResponse(
                    responseJson = result.registrationResponseJson,
                    userEmail = userEmail,
                    staffId = staffId,
                    rpId = RP_ID
                )
                ScaceTelemetry.recordBreadcrumb(
                    category = "auth",
                    message = "Passkey created for $RP_ID",
                    data = mapOf("rp_id" to RP_ID, "attachment" to entity.authenticatorAttachment)
                )
                PasskeyRegistrationResult.Success(entity)
            } else {
                PasskeyRegistrationResult.Error("Unexpected credential registration response type.")
            }
        } catch (e: CreateCredentialCancellationException) {
            ScaceTelemetry.recordBreadcrumb("auth", "Passkey registration canceled by user", SentryLevel.INFO)
            PasskeyRegistrationResult.Cancelled("Passkey registration canceled.")
        } catch (e: CreateCredentialNoCreateOptionException) {
            ScaceTelemetry.captureException(e, "passkey_no_create_option", mapOf("rp_id" to RP_ID))
            PasskeyRegistrationResult.Error("No passkey provider is active on this device. Enable Google Password Manager in Android Settings.")
        } catch (e: CreateCredentialProviderConfigurationException) {
            ScaceTelemetry.captureException(e, "passkey_provider_config", mapOf("rp_id" to RP_ID))
            PasskeyRegistrationResult.Error("Credential Manager provider dependencies are unavailable on this device.")
        } catch (e: CreateCredentialInterruptedException) {
            PasskeyRegistrationResult.Error("Passkey setup was interrupted. Please try again.")
        } catch (e: CreatePublicKeyCredentialDomException) {
            ScaceTelemetry.captureException(
                e,
                "passkey_create_dom_error",
                mapOf("rp_id" to RP_ID, "dom_error" to e.domError.type)
            )
            val detail = e.message.orEmpty()
            val message = if (detail.contains("validate", ignoreCase = true) ||
                detail.contains("origin", ignoreCase = true) ||
                detail.contains("rp", ignoreCase = true)
            ) {
                "Relying party validation failed for $RP_ID. Ensure $ASSET_LINKS_URL hosts android.scace.io with this app's SHA-256 certificate fingerprint."
            } else {
                "Passkey creation error (${e.domError.type}): ${detail.ifBlank { "Unable to create passkey." }}"
            }
            PasskeyRegistrationResult.Error(message)
        } catch (e: CreateCredentialException) {
            ScaceTelemetry.captureException(e, "passkey_create_error", mapOf("rp_id" to RP_ID))
            PasskeyRegistrationResult.Error(e.message ?: "Unable to create passkey on this device.")
        } catch (e: Exception) {
            ScaceTelemetry.captureException(e, "passkey_create_unexpected", mapOf("rp_id" to RP_ID))
            PasskeyRegistrationResult.Error(e.message ?: "Unexpected passkey registration error.")
        }
    }

    suspend fun signInWithPasskey(
        context: Context,
        allowedCredentialIds: List<String> = emptyList()
    ): PasskeySignInResult {
        val uiContext = context.findActivity() ?: context
        val challenge = generateChallengeBase64Url()
        val requestJson = buildGetPasskeyRequestJson(
            challenge = challenge,
            rpId = RP_ID,
            allowedCredentialIds = allowedCredentialIds
        )
        val credentialManager = CredentialManager.create(uiContext)
        val getPublicKeyOption = GetPublicKeyCredentialOption(requestJson = requestJson)
        val getRequest = GetCredentialRequest(listOf(getPublicKeyOption))

        return try {
            val result = credentialManager.getCredential(
                context = uiContext,
                request = getRequest
            )
            val credential = result.credential
            if (credential is PublicKeyCredential) {
                verifyAuthenticationResponse(credential.authenticationResponseJson, challenge)
            } else {
                PasskeySignInResult.Error("Unsupported credential type returned.")
            }
        } catch (e: GetCredentialCancellationException) {
            ScaceTelemetry.recordBreadcrumb("auth", "Passkey sign-in canceled by user", SentryLevel.INFO)
            PasskeySignInResult.Cancelled("Passkey sign-in canceled.")
        } catch (e: NoCredentialException) {
            ScaceTelemetry.recordBreadcrumb("auth", "No passkeys found for $RP_ID", SentryLevel.INFO)
            PasskeySignInResult.NoCredentials("No passkey found for $RP_ID on this device. Sign in first and create a passkey in Settings.")
        } catch (e: GetCredentialProviderConfigurationException) {
            ScaceTelemetry.captureException(e, "passkey_signin_provider_config", mapOf("rp_id" to RP_ID))
            PasskeySignInResult.Error("Credential Manager play services provider unavailable on this device.")
        } catch (e: GetCredentialInterruptedException) {
            PasskeySignInResult.Error("Passkey sign-in was interrupted. Please try again.")
        } catch (e: GetPublicKeyCredentialDomException) {
            ScaceTelemetry.captureException(
                e,
                "passkey_get_dom_error",
                mapOf("rp_id" to RP_ID, "dom_error" to e.domError.type)
            )
            val detail = e.message.orEmpty()
            val message = if (detail.contains("validate", ignoreCase = true) ||
                detail.contains("origin", ignoreCase = true)
            ) {
                "Relying party validation failed for $RP_ID. Ensure $ASSET_LINKS_URL is live with this app's SHA-256 fingerprint."
            } else {
                "Passkey sign-in error (${e.domError.type}): ${detail.ifBlank { "Verification failed." }}"
            }
            PasskeySignInResult.Error(message)
        } catch (e: GetCredentialException) {
            ScaceTelemetry.captureException(e, "passkey_get_error", mapOf("rp_id" to RP_ID))
            PasskeySignInResult.Error(e.message ?: "Passkey sign-in failed.")
        } catch (e: Exception) {
            ScaceTelemetry.captureException(e, "passkey_get_unexpected", mapOf("rp_id" to RP_ID))
            PasskeySignInResult.Error(e.message ?: "Unexpected passkey sign-in failure.")
        }
    }

    suspend fun registerPasskeyWithServer(
        context: Context,
        apiClient: ScaceAuthApi,
        bearerToken: String,
        organizationId: String?,
        passkeyLabel: String,
        staffId: String,
        userEmail: String
    ): PasskeyRegistrationResult {
        val uiContext = context.findActivity() ?: context
        val startResult = apiClient.postPasskeyRegisterOptions(
            bearerToken = bearerToken,
            organizationId = organizationId,
            authenticatorAttachment = "platform",
            name = passkeyLabel
        )
        val options = when (startResult) {
            is ApiCallResult.Success -> startResult.data
            is ApiCallResult.Unauthorized -> return PasskeyRegistrationResult.Error(startResult.message)
            is ApiCallResult.Error -> return PasskeyRegistrationResult.Error(startResult.message)
        }

        val credentialManager = CredentialManager.create(uiContext)
        val request = CreatePublicKeyCredentialRequest(requestJson = options.optionsJson)

        return try {
            val result = credentialManager.createCredential(
                context = uiContext,
                request = request
            )
            if (result !is CreatePublicKeyCredentialResponse) {
                return PasskeyRegistrationResult.Error("Unexpected credential registration response type.")
            }
            val verifyResult = apiClient.postPasskeyRegisterVerify(
                bearerToken = bearerToken,
                organizationId = organizationId,
                challengeToken = options.challengeToken,
                registrationResponseJson = result.registrationResponseJson,
                name = passkeyLabel
            )
            when (verifyResult) {
                is ApiCallResult.Success -> {
                    val record = verifyResult.data
                    val entity = parseRegistrationResponse(
                        responseJson = result.registrationResponseJson,
                        userEmail = userEmail,
                        staffId = staffId,
                        rpId = record.rpId.ifBlank { options.rpId }
                    ).copy(
                        credentialId = record.credentialId.ifBlank { record.id },
                        label = record.name.ifBlank { passkeyLabel },
                        authenticatorAttachment = record.authenticatorAttachment,
                        isSynced = record.backedUp,
                        createdAtLabel = record.createdAt
                    )
                    ScaceTelemetry.recordBreadcrumb(
                        category = "auth",
                        message = "Server passkey created for ${entity.rpId}",
                        data = mapOf("rp_id" to entity.rpId)
                    )
                    PasskeyRegistrationResult.Success(entity)
                }
                is ApiCallResult.Unauthorized -> PasskeyRegistrationResult.Error(verifyResult.message)
                is ApiCallResult.Error -> PasskeyRegistrationResult.Error(verifyResult.message)
            }
        } catch (e: CreateCredentialCancellationException) {
            ScaceTelemetry.recordBreadcrumb("auth", "Passkey registration canceled by user", SentryLevel.INFO)
            PasskeyRegistrationResult.Cancelled("Passkey registration canceled.")
        } catch (e: CreateCredentialNoCreateOptionException) {
            ScaceTelemetry.captureException(e, "passkey_no_create_option", mapOf("rp_id" to options.rpId))
            PasskeyRegistrationResult.Error("No passkey provider is active on this device. Enable Google Password Manager in Android Settings.")
        } catch (e: CreateCredentialProviderConfigurationException) {
            ScaceTelemetry.captureException(e, "passkey_provider_config", mapOf("rp_id" to options.rpId))
            PasskeyRegistrationResult.Error("Credential Manager provider dependencies are unavailable on this device.")
        } catch (e: CreateCredentialInterruptedException) {
            PasskeyRegistrationResult.Error("Passkey setup was interrupted. Please try again.")
        } catch (e: CreatePublicKeyCredentialDomException) {
            ScaceTelemetry.captureException(
                e,
                "passkey_create_dom_error",
                mapOf("rp_id" to options.rpId, "dom_error" to e.domError.type)
            )
            val detail = e.message.orEmpty()
            val message = if (detail.contains("validate", ignoreCase = true) ||
                detail.contains("origin", ignoreCase = true) ||
                detail.contains("rp", ignoreCase = true)
            ) {
                "Relying party validation failed for ${options.rpId}. Ensure $ASSET_LINKS_URL hosts android.scace.io with this app's SHA-256 certificate fingerprint."
            } else {
                "Passkey creation error (${e.domError.type}): ${detail.ifBlank { "Unable to create passkey." }}"
            }
            PasskeyRegistrationResult.Error(message)
        } catch (e: CreateCredentialException) {
            ScaceTelemetry.captureException(e, "passkey_create_error", mapOf("rp_id" to options.rpId))
            PasskeyRegistrationResult.Error(e.message ?: "Unable to create passkey on this device.")
        } catch (e: Exception) {
            ScaceTelemetry.captureException(e, "passkey_create_unexpected", mapOf("rp_id" to options.rpId))
            PasskeyRegistrationResult.Error(e.message ?: "Unexpected passkey registration error.")
        }
    }

    suspend fun signInWithPasskeyServer(
        context: Context,
        apiClient: ScaceAuthApi,
        emailHint: String? = null
    ): ServerPasskeyAuthOutcome {
        val uiContext = context.findActivity() ?: context
        val startResult = apiClient.postPasskeyAuthenticateOptions(emailHint = emailHint)
        val options = when (startResult) {
            is ApiCallResult.Success -> startResult.data
            is ApiCallResult.Unauthorized -> return ServerPasskeyAuthOutcome.Error(startResult.message)
            is ApiCallResult.Error -> return ServerPasskeyAuthOutcome.Error(startResult.message)
        }

        val credentialManager = CredentialManager.create(uiContext)
        val getPublicKeyOption = GetPublicKeyCredentialOption(requestJson = options.optionsJson)
        val getRequest = GetCredentialRequest(listOf(getPublicKeyOption))

        return try {
            val result = credentialManager.getCredential(
                context = uiContext,
                request = getRequest
            )
            val credential = result.credential as? PublicKeyCredential
                ?: return ServerPasskeyAuthOutcome.Error("Unsupported credential type returned.")

            when (val verify = apiClient.postPasskeyAuthenticateVerify(
                challengeToken = options.challengeToken,
                authenticationResponseJson = credential.authenticationResponseJson
            )) {
                is ApiCallResult.Success -> ServerPasskeyAuthOutcome.Success(verify.data)
                is ApiCallResult.Unauthorized -> ServerPasskeyAuthOutcome.Error(verify.message)
                is ApiCallResult.Error -> ServerPasskeyAuthOutcome.Error(verify.message)
            }
        } catch (e: GetCredentialCancellationException) {
            ScaceTelemetry.recordBreadcrumb("auth", "Passkey sign-in canceled by user", SentryLevel.INFO)
            ServerPasskeyAuthOutcome.Cancelled("Passkey sign-in canceled.")
        } catch (e: NoCredentialException) {
            ScaceTelemetry.recordBreadcrumb("auth", "No passkeys found for ${options.rpId}", SentryLevel.INFO)
            ServerPasskeyAuthOutcome.NoCredentials("No passkey found for ${options.rpId} on this device.")
        } catch (e: GetCredentialProviderConfigurationException) {
            ScaceTelemetry.captureException(e, "passkey_signin_provider_config", mapOf("rp_id" to options.rpId))
            ServerPasskeyAuthOutcome.Error("Credential Manager provider unavailable on this device.")
        } catch (e: GetCredentialInterruptedException) {
            ServerPasskeyAuthOutcome.Error("Passkey sign-in was interrupted. Please try again.")
        } catch (e: GetPublicKeyCredentialDomException) {
            ScaceTelemetry.captureException(
                e,
                "passkey_get_dom_error",
                mapOf("rp_id" to options.rpId, "dom_error" to e.domError.type)
            )
            val detail = e.message.orEmpty()
            val message = if (detail.contains("validate", ignoreCase = true) ||
                detail.contains("origin", ignoreCase = true)
            ) {
                "Relying party validation failed for ${options.rpId}. Ensure $ASSET_LINKS_URL is live with this app's SHA-256 fingerprint."
            } else {
                "Passkey sign-in error (${e.domError.type}): ${detail.ifBlank { "Verification failed." }}"
            }
            ServerPasskeyAuthOutcome.Error(message)
        } catch (e: GetCredentialException) {
            ScaceTelemetry.captureException(e, "passkey_get_error", mapOf("rp_id" to options.rpId))
            ServerPasskeyAuthOutcome.Error(e.message ?: "Passkey sign-in failed.")
        } catch (e: Exception) {
            ScaceTelemetry.captureException(e, "passkey_get_unexpected", mapOf("rp_id" to options.rpId))
            ServerPasskeyAuthOutcome.Error(e.message ?: "Unexpected passkey sign-in failure.")
        }
    }

    fun buildAssetLinksJson(): String = """
        [
          {
            "relation": [
              "delegate_permission/common.handle_all_urls",
              "delegate_permission/common.get_login_creds"
            ],
            "target": {
              "namespace": "android_app",
              "package_name": "android.scace.io",
              "sha256_cert_fingerprints": [
                "$DEBUG_SHA256_FINGERPRINT"
              ]
            }
          }
        ]
    """.trimIndent()

    fun formatNowTimestamp(): String {
        val fmt = SimpleDateFormat("MMM dd, yyyy · HH:mm", Locale.US)
        return fmt.format(Date())
    }
}

tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
