package android.scace.io

import android.app.Application
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextReplacement
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import android.scace.io.data.local.PasskeyEntity
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.data.repository.ScaceRepository
import android.scace.io.platform.PasskeySignInResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.ui.screens.auth.SignInScreen
import android.scace.io.ui.screens.settings.PasskeysScreen
import android.scace.io.ui.theme.ScaceTheme
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class PasskeyTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    private lateinit var database: ScaceDatabase
    private lateinit var repository: ScaceRepository

    @Before
    fun setup() {
        val context = ApplicationProvider.getApplicationContext<Application>()
        database = Room.inMemoryDatabaseBuilder(context, ScaceDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = ScaceRepository(database)
    }

    @After
    fun tearDown() {
        database.close()
    }

    @Test
    fun testBuildCreatePasskeyRequestUsesAuthScaceIoDomain() {
        val challenge = ScacePasskeyManager.generateChallengeBase64Url()
        val jsonStr = ScacePasskeyManager.buildCreatePasskeyRequestJson(
            challenge = challenge,
            staffId = "EMP-0419",
            userEmail = "elena.rostova@vektor.co.ke",
            displayName = "Elena Rostova",
            excludeCredentialIds = listOf("cred-existing-1")
        )
        val json = JSONObject(jsonStr)
        assertEquals(challenge, json.getString("challenge"))
        assertEquals("auth.scace.io", json.getJSONObject("rp").getString("id"))
        assertEquals("Scace Workforce", json.getJSONObject("rp").getString("name"))
        assertEquals("elena.rostova@vektor.co.ke", json.getJSONObject("user").getString("name"))
        assertEquals("Elena Rostova", json.getJSONObject("user").getString("displayName"))
        val decodedUserId = String(
            ScacePasskeyManager.decodeBase64Url(json.getJSONObject("user").getString("id")),
            Charsets.UTF_8
        )
        assertEquals("EMP-0419", decodedUserId)
        assertEquals(1, json.getJSONArray("excludeCredentials").length())
    }

    @Test
    fun testBuildGetPasskeyRequestUsesAuthScaceIoRpId() {
        val challenge = ScacePasskeyManager.generateChallengeBase64Url()
        val jsonStr = ScacePasskeyManager.buildGetPasskeyRequestJson(challenge = challenge)
        val json = JSONObject(jsonStr)
        assertEquals("auth.scace.io", json.getString("rpId"))
        assertEquals(challenge, json.getString("challenge"))
        assertEquals("required", json.getString("userVerification"))
    }

    @Test
    fun testVerifyAuthenticationResponseValidatesChallengeAndUserHandle() {
        val challenge = ScacePasskeyManager.generateChallengeBase64Url()
        val clientData = JSONObject().apply {
            put("type", "webauthn.get")
            put("challenge", challenge)
            put("origin", "https://auth.scace.io")
        }.toString()
        val clientDataB64 = ScacePasskeyManager.encodeBase64Url(clientData.toByteArray(Charsets.UTF_8))
        val userHandleB64 = ScacePasskeyManager.encodeBase64Url("EMP-0419".toByteArray(Charsets.UTF_8))

        val responseJson = JSONObject().apply {
            put("id", "cred-passkey-123")
            put("type", "public-key")
            put("response", JSONObject().apply {
                put("clientDataJSON", clientDataB64)
                put("userHandle", userHandleB64)
            })
        }.toString()

        val validResult = ScacePasskeyManager.verifyAuthenticationResponse(responseJson, challenge)
        assertTrue(validResult is PasskeySignInResult.Success)
        val success = validResult as PasskeySignInResult.Success
        assertEquals("cred-passkey-123", success.credentialId)
        assertEquals("EMP-0419", success.userHandle)

        val mismatchResult = ScacePasskeyManager.verifyAuthenticationResponse(responseJson, "wrong-challenge")
        assertTrue(mismatchResult is PasskeySignInResult.Error)
    }

    @Test
    fun testAssetLinksJsonMatchesAuthScaceIoAndPackageName() {
        val array = JSONArray(ScacePasskeyManager.buildAssetLinksJson())
        assertEquals(1, array.length())
        val entry = array.getJSONObject(0)
        val target = entry.getJSONObject("target")
        assertEquals("android.scace.io", target.getString("package_name"))
        assertEquals("android_app", target.getString("namespace"))
        val relations = entry.getJSONArray("relation")
        val relationList = (0 until relations.length()).map { relations.getString(it) }
        assertTrue(relationList.contains("delegate_permission/common.get_login_creds"))
    }

    @Test
    fun testPasskeyRoomPersistenceCrud() = runBlocking {
        val passkey = PasskeyEntity(
            credentialId = "cred-room-01",
            label = "Google Password Manager (Pixel 8 Pro)",
            providerName = "Google Password Manager",
            rpId = "auth.scace.io",
            userEmail = "elena.rostova@vektor.co.ke",
            staffId = "EMP-0419",
            createdAtLabel = "Dec 01, 2026 · 23:10",
            lastUsedLabel = "Registered Dec 01, 2026 · 23:10"
        )
        repository.savePasskey(passkey)

        val saved = repository.passkeys.first().first { it.credentialId == "cred-room-01" }
        assertEquals("auth.scace.io", saved.rpId)

        repository.renamePasskey(saved, "Work Pixel Passkey")
        val renamed = repository.passkeys.first().first { it.credentialId == "cred-room-01" }
        assertEquals("Work Pixel Passkey", renamed.label)

        repository.markPasskeyUsed("cred-room-01", "Last used Dec 01, 2026 · 23:15")
        val used = repository.passkeys.first().first { it.credentialId == "cred-room-01" }
        assertEquals("Last used Dec 01, 2026 · 23:15", used.lastUsedLabel)

        repository.deletePasskey("cred-room-01")
        val remaining = repository.passkeys.first()
        assertFalse(remaining.any { it.credentialId == "cred-room-01" })
    }

    @Test
    fun testSignInScreenShowsPasskeyButtonForAuthScaceIo() {
        var passkeyClicked = false
        composeTestRule.setContent {
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(),
                    onSignInPasskey = { _, _, _ -> passkeyClicked = true }
                )
            }
        }

        composeTestRule.onNodeWithTag("signin_passkey_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithText("Sign in with a passkey (auth.scace.io)", substring = true)
            .performScrollTo()
            .assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_passkey_button").performClick()
        assertTrue(passkeyClicked)
    }

    @Test
    fun testPasskeysScreenRendersCreateRenameDeleteAndDomainSetup() {
        val sample = PasskeyEntity(
            credentialId = "cred-ui-99",
            label = "Google Password Manager (Pixel 8)",
            providerName = "Google Password Manager",
            rpId = "auth.scace.io",
            userEmail = "elena.rostova@vektor.co.ke",
            staffId = "EMP-0419",
            createdAtLabel = "Dec 01, 2026 · 23:00",
            lastUsedLabel = "Registered Dec 01, 2026 · 23:00"
        )
        var createdTriggered = false
        var renamedValue: String? = null
        var deletedId: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                PasskeysScreen(
                    preferences = UserPreferences(),
                    passkeys = listOf(sample),
                    isBusy = false,
                    onBack = {},
                    onCreatePasskey = { _, _ -> createdTriggered = true },
                    onRenamePasskey = { _, label -> renamedValue = label },
                    onDeletePasskey = { id -> deletedId = id }
                )
            }
        }

        composeTestRule.onNodeWithTag("create_passkey_button").assertIsDisplayed().performClick()
        assertTrue(createdTriggered)

        composeTestRule.onNodeWithTag("passkeys_list")
            .performScrollToNode(hasTestTag("passkey_card_cred-ui-99"))
        composeTestRule.onNodeWithTag("passkey_card_cred-ui-99").assertIsDisplayed()

        // Rename flow
        composeTestRule.onNodeWithTag("rename_passkey_cred-ui-99").performClick()
        composeTestRule.onNodeWithTag("rename_passkey_input").performTextReplacement("Supervisor Key")
        composeTestRule.onNodeWithTag("confirm_rename_passkey_button").performClick()
        assertEquals("Supervisor Key", renamedValue)

        // Delete flow
        composeTestRule.onNodeWithTag("delete_passkey_cred-ui-99").performClick()
        composeTestRule.onNodeWithTag("confirm_delete_passkey_button").performClick()
        assertEquals("cred-ui-99", deletedId)

        // Domain setup toggle
        composeTestRule.onNodeWithTag("passkeys_list")
            .performScrollToNode(hasTestTag("toggle_domain_setup_button"))
        composeTestRule.onNodeWithTag("toggle_domain_setup_button").performClick()
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("passkeys_list")
            .performScrollToNode(hasTestTag("copy_assetlinks_button"))
        composeTestRule.onNodeWithTag("copy_assetlinks_button").assertIsDisplayed()
    }
}
