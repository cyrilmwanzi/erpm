package android.scace.io

import android.app.Application
import android.net.Uri
import android.scace.io.auth.AndroidKeystoreTokenCipher
import android.scace.io.auth.ApiCallResult
import android.scace.io.auth.AuthMethod
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.auth.EmailSignInResult
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.OAuthCallbackParseResult
import android.scace.io.auth.OAuthPkceHelper
import android.scace.io.auth.OrganizationMembership
import android.scace.io.auth.OtpActionResult
import android.scace.io.auth.PendingPkceState
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.scace.io.auth.ScaceAuthHeaderStore
import android.scace.io.auth.StoredAuthSession
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.screens.auth.SignInScreen
import android.scace.io.ui.screens.profile.ProfileScreen
import android.scace.io.ui.theme.ScaceTheme
import android.util.Base64
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.security.MessageDigest

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ScaceAuthTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    private lateinit var application: Application
    private lateinit var tokenStore: EncryptedTokenStore
    private lateinit var tokenStoreScope: kotlinx.coroutines.CoroutineScope
    private lateinit var mockServer: MockWebServer
    private lateinit var api: ScaceAuthApi
    private lateinit var coordinator: ScaceAuthCoordinator

    @Before
    fun setup() {
        application = ApplicationProvider.getApplicationContext()
        val (tokenDs, tokenScope) = TestDataStores.create(application, "auth_tokens")
        tokenStoreScope = tokenScope
        tokenStore = EncryptedTokenStore(application, dataStore = tokenDs)
        mockServer = MockWebServer()
        mockServer.start()
        val baseUrl = mockServer.url("/").toString().trimEnd('/')
        api = ScaceAuthApi(apiBaseUrl = baseUrl, authBaseUrl = baseUrl)
        coordinator = ScaceAuthCoordinator(
            api = api,
            tokenStore = tokenStore,
            oauthClientIdProvider = { "scace_android_client_123" }
        )
    }

    @After
    fun tearDown() {
        mockServer.shutdown()
        tokenStoreScope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
    }

    @Test
    fun testEncryptedTokenStoreRoundTripAndPkceConsumeOnce() = runBlocking {
        val cipher = AndroidKeystoreTokenCipher("test_alias")
        val cipherText = cipher.encrypt("secret-bearer-token")
        assertNotEquals("secret-bearer-token", cipherText)
        assertTrue(cipherText.contains(":"))
        assertEquals("secret-bearer-token", cipher.decrypt(cipherText))

        val session = StoredAuthSession(
            authMethod = AuthMethod.OAUTH_PKCE,
            bearerToken = "access_abc_123",
            refreshToken = "refresh_xyz_456",
            expiresAtEpochMs = 1_999_999_999_000L,
            activeOrganizationId = "org_alpha",
            userId = "usr_1",
            userEmail = "staff@scace.io",
            userName = "Staff User",
            keepSignedIn = true
        )
        tokenStore.saveSession(session)

        val loaded = tokenStore.loadSession()
        assertNotNull(loaded)
        assertEquals(AuthMethod.OAUTH_PKCE, loaded?.authMethod)
        assertEquals("access_abc_123", loaded?.bearerToken)
        assertEquals("refresh_xyz_456", loaded?.refreshToken)
        assertEquals("org_alpha", loaded?.activeOrganizationId)

        val switched = tokenStore.updateActiveOrganization("org_beta")
        assertEquals("org_beta", switched?.activeOrganizationId)
        assertEquals("org_beta", tokenStore.loadSession()?.activeOrganizationId)

        val pkce = PendingPkceState(
            codeVerifier = "verifier_abc",
            state = "state_xyz",
            redirectUri = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME,
            clientId = "client_1"
        )
        tokenStore.savePendingPkce(pkce)
        val firstConsume = tokenStore.consumePendingPkce()
        assertNotNull(firstConsume)
        assertEquals("verifier_abc", firstConsume?.codeVerifier)
        assertEquals("state_xyz", firstConsume?.state)
        assertNull(tokenStore.consumePendingPkce())
    }

    @Test
    fun testOAuthPkceHelperChallengeUriAndCallbackParsing() {
        assertNull(OAuthPkceHelper.resolveClientId(""))
        assertNull(OAuthPkceHelper.resolveClientId("YOUR_SCACE_OAUTH_CLIENT_ID"))
        assertEquals("client_real_99", OAuthPkceHelper.resolveClientId("  client_real_99  "))

        val verifier = OAuthPkceHelper.generateCodeVerifier()
        assertTrue(verifier.length >= 43)
        val expectedDigest = MessageDigest.getInstance("SHA-256")
            .digest(verifier.toByteArray(Charsets.US_ASCII))
        val expectedChallenge = Base64.encodeToString(
            expectedDigest,
            Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING
        )
        assertEquals(expectedChallenge, OAuthPkceHelper.generateCodeChallengeS256(verifier))

        val uri = OAuthPkceHelper.buildAuthorizationUri(
            authBaseUrl = "https://auth.scace.io/",
            clientId = "client_real_99",
            redirectUri = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME,
            codeChallenge = expectedChallenge,
            state = "st_123"
        )
        assertEquals("https", uri.scheme)
        assertEquals("auth.scace.io", uri.host)
        assertEquals("/oauth/consent", uri.path)
        assertEquals("code", uri.getQueryParameter("response_type"))
        assertEquals("S256", uri.getQueryParameter("code_challenge_method"))
        assertEquals("client_real_99", uri.getQueryParameter("client_id"))
        assertEquals("st_123", uri.getQueryParameter("state"))

        val codeResult = OAuthPkceHelper.parseCallbackUri(
            Uri.parse("scace://oauth/callback?code=auth_code_1&state=st_123")
        )
        assertTrue(codeResult is OAuthCallbackParseResult.AuthorizationCode)
        val authCode = codeResult as OAuthCallbackParseResult.AuthorizationCode
        assertEquals("auth_code_1", authCode.code)
        assertEquals("st_123", authCode.state)

        val errResult = OAuthPkceHelper.parseCallbackUri(
            Uri.parse("scace://oauth/callback?error=access_denied&error_description=User+cancelled")
        )
        assertTrue(errResult is OAuthCallbackParseResult.Error)
        assertEquals("access_denied", (errResult as OAuthCallbackParseResult.Error).error)

        val invalidResult = OAuthPkceHelper.parseCallbackUri(Uri.parse("scace://oauth/callback?state=only"))
        assertTrue(invalidResult is OAuthCallbackParseResult.Invalid)
    }

    @Test
    fun testScaceAuthApiEndpointsWithMockWebServer() = runBlocking {
        // 1. Email + Password sign in 200
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "token": "t_pwd", "user": { "id": "u1", "email": "a@scace.io", "name": "Alice" } }"""
            )
        )
        val signInRes = api.signInWithEmail("a@scace.io", "Secret123!", rememberMe = true)
        assertTrue(signInRes is EmailSignInResult.Success)
        val req1 = mockServer.takeRequest()
        assertEquals("/api/auth/sign-in/email", req1.path)
        val req1Json = JSONObject(req1.body.readUtf8())
        assertEquals("a@scace.io", req1Json.getString("email"))

        // 2. Email + Password 403 email verification required
        mockServer.enqueue(
            MockResponse().setResponseCode(403).setBody("""{ "message": "Verify your email first." }""")
        )
        val unverified = api.signInWithEmail("unverified@scace.io", "Secret123!")
        assertTrue(unverified is EmailSignInResult.EmailVerificationRequired)
        assertEquals("/api/auth/sign-in/email", mockServer.takeRequest().path)

        // 3. OTP send + verify + sign-in + reset
        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "success": true }"""))
        assertTrue(api.sendVerificationOtp("a@scace.io", EmailOtpPurpose.SIGN_IN) is OtpActionResult.Success)
        val otpSendReq = mockServer.takeRequest()
        assertEquals("/api/auth/email-otp/send-verification-otp", otpSendReq.path)
        assertEquals("sign-in", JSONObject(otpSendReq.body.readUtf8()).getString("type"))

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "token": "t_otp", "user": { "id": "u1", "email": "a@scace.io", "name": "Alice" } }"""
            )
        )
        assertTrue(api.signInWithEmailOtp("a@scace.io", "123456") is EmailSignInResult.Success)
        assertEquals("/api/auth/sign-in/email-otp", mockServer.takeRequest().path)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": true }"""))
        assertTrue(api.resetPasswordWithOtp("a@scace.io", "654321", "NewPass99!") is OtpActionResult.Success)
        assertEquals("/api/auth/email-otp/reset-password", mockServer.takeRequest().path)

        // 4. Passkey endpoints + Android config
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "challengeToken": "chk_1", "expiresInSeconds": 300, "rpId": "scace.io", "options": { "challenge": "abc", "rp": { "id": "scace.io", "name": "Scace" } } }"""
            )
        )
        val regOpts = api.postPasskeyRegisterOptions("t_pwd", "org_1", name = "Pixel 9")
        assertTrue(regOpts is ApiCallResult.Success)
        val regOptsReq = mockServer.takeRequest()
        assertEquals("/api/v1/auth/passkeys/register/options", regOptsReq.path)
        assertEquals("Bearer t_pwd", regOptsReq.getHeader("Authorization"))
        assertEquals("org_1", regOptsReq.getHeader("X-Organization-Id"))

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "passkeys": [ { "id": "pk_1", "credentialID": "cred_abc", "name": "Pixel 9", "rpId": "scace.io", "deviceType": "platform", "backedUp": true, "createdAt": "2026-12-03" } ] }"""
            )
        )
        val listed = api.listPasskeys("t_pwd", "org_1")
        assertTrue(listed is ApiCallResult.Success)
        assertEquals(1, (listed as ApiCallResult.Success).data.size)
        assertEquals("Pixel 9", listed.data.first().name)
        assertEquals("/api/v1/auth/passkeys", mockServer.takeRequest().path)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "ok": true }"""))
        assertTrue(api.renamePasskey("t_pwd", "org_1", "pk_1", "Work Key") is ApiCallResult.Success)
        val patchReq = mockServer.takeRequest()
        assertEquals("PATCH", patchReq.method)
        assertEquals("/api/v1/auth/passkeys/pk_1", patchReq.path)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "ok": true }"""))
        assertTrue(api.deletePasskey("t_pwd", "org_1", "pk_1") is ApiCallResult.Success)
        val delReq = mockServer.takeRequest()
        assertEquals("DELETE", delReq.method)
        assertEquals("/api/v1/auth/passkeys/pk_1", delReq.path)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "packageName": "android.scace.io", "rpId": "scace.io", "rpName": "Scace", "sha256CertFingerprints": ["AA:BB"], "assetLinksUrl": "https://auth.scace.io/.well-known/assetlinks.json" }"""
            )
        )
        val cfg = api.getAndroidPasskeyConfig()
        assertTrue(cfg is ApiCallResult.Success)
        assertEquals("scace.io", (cfg as ApiCallResult.Success).data.rpId)
        assertEquals("/api/v1/auth/passkeys/android-config", mockServer.takeRequest().path)

        // 5. Fetch /api/v1/me + setActiveOrganization
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "u1", "email": "a@scace.io", "name": "Alice" },
                  "activeOrganizationId": "org_1",
                  "organizations": [
                    { "id": "org_1", "name": "Nairobi HQ", "slug": "nbo-hq", "role": "owner" }
                  ]
                }
                """.trimIndent()
            )
        )
        val me = api.fetchMe("t_pwd", "org_1")
        assertTrue(me is ApiCallResult.Success)
        assertEquals("Nairobi HQ", (me as ApiCallResult.Success).data.organizations.first().name)
        val meReq = mockServer.takeRequest()
        assertEquals("/api/v1/me", meReq.path)
        assertEquals("org_1", meReq.getHeader("X-Organization-Id"))

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "id": "org_2" }"""))
        assertTrue(api.setActiveOrganization("t_pwd", "org_2") is ApiCallResult.Success)
        assertEquals("/api/auth/organization/set-active", mockServer.takeRequest().path)
    }

    @Test
    fun testCoordinatorOAuthPkceExchangeRefreshAndStateMismatch() = runBlocking {
        // Save pending PKCE and test state mismatch rejection
        tokenStore.savePendingPkce(
            PendingPkceState(
                codeVerifier = "verifier_good",
                state = "expected_state",
                redirectUri = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME,
                clientId = "scace_android_client_123"
            )
        )
        val mismatchRes = coordinator.handleOAuthCallback(
            Uri.parse("scace://oauth/callback?code=code_1&state=tampered_state")
        )
        assertTrue(mismatchRes.isFailure)
        assertTrue(coordinator.state.value.authError?.contains("state mismatch", ignoreCase = true) == true)

        // Valid OAuth callback exchange
        tokenStore.savePendingPkce(
            PendingPkceState(
                codeVerifier = "verifier_good",
                state = "expected_state",
                redirectUri = OAuthPkceHelper.REDIRECT_URI_CUSTOM_SCHEME,
                clientId = "scace_android_client_123"
            )
        )
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "access_token": "oa_access_1", "refresh_token": "oa_refresh_1", "token_type": "Bearer", "expires_in": 3600 }"""
            )
        )
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "u_oa", "email": "sso@scace.io", "name": "SSO Lead" },
                  "activeOrganizationId": "org_sso",
                  "organizations": [
                    { "id": "org_sso", "name": "Enterprise Hub", "slug": "ent-hub", "role": "admin" }
                  ]
                }
                """.trimIndent()
            )
        )
        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "passkeys": [] }"""))

        val okRes = coordinator.handleOAuthCallback(
            Uri.parse("scace://oauth/callback?code=code_valid&state=expected_state")
        )
        assertTrue(okRes.isSuccess)
        assertEquals("oa_access_1", tokenStore.loadSession()?.bearerToken)
        assertEquals("oa_access_1", ScaceAuthHeaderStore.bearerToken)
        assertEquals("org_sso", ScaceAuthHeaderStore.organizationId)
        assertEquals(AuthMethod.OAUTH_PKCE, tokenStore.loadSession()?.authMethod)
        mockServer.takeRequest() // /api/v1/oauth/token
        mockServer.takeRequest() // /api/v1/me
        mockServer.takeRequest() // /api/v1/auth/passkeys

        // Expired token refresh on restoreSessionOnLaunch
        tokenStore.saveSession(
            StoredAuthSession(
                authMethod = AuthMethod.OAUTH_PKCE,
                bearerToken = "expired_access",
                refreshToken = "oa_refresh_1",
                expiresAtEpochMs = System.currentTimeMillis() - 10_000L,
                activeOrganizationId = "org_sso",
                keepSignedIn = true
            )
        )
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "access_token": "oa_access_2", "refresh_token": "oa_refresh_2", "token_type": "Bearer", "expires_in": 3600 }"""
            )
        )
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "u_oa", "email": "sso@scace.io", "name": "SSO Lead" },
                  "activeOrganizationId": "org_sso",
                  "organizations": [
                    { "id": "org_sso", "name": "Enterprise Hub", "slug": "ent-hub", "role": "admin" }
                  ]
                }
                """.trimIndent()
            )
        )

        val restored = coordinator.restoreSessionOnLaunch()
        assertNotNull(restored)
        assertEquals("oa_access_2", tokenStore.loadSession()?.bearerToken)
        assertEquals("oa_refresh_2", tokenStore.loadSession()?.refreshToken)
        assertEquals("oa_access_2", ScaceAuthHeaderStore.bearerToken)
        val refreshReq = mockServer.takeRequest()
        assertEquals("/api/v1/oauth/token", refreshReq.path)
        assertTrue(refreshReq.body.readUtf8().contains("grant_type=refresh_token"))
        mockServer.takeRequest() // /api/v1/me

        // Sign out revokes OAuth token and clears ScaceAuthHeaderStore
        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{}"""))
        coordinator.signOut()
        val revokeReq = mockServer.takeRequest()
        assertEquals("/api/v1/oauth/revoke", revokeReq.path)
        assertNull(tokenStore.loadSession())
        assertNull(ScaceAuthHeaderStore.bearerToken)
        assertNull(ScaceAuthHeaderStore.organizationId)
    }

    @Test
    fun testCoordinator403VerificationAndOtpSignInFlow() = runBlocking {
        mockServer.enqueue(
            MockResponse().setResponseCode(403).setBody("""{ "message": "Email not verified" }""")
        )
        val failRes = coordinator.signInWithEmailPassword("new@scace.io", "Password123!", true)
        assertTrue(failRes.isFailure)
        assertEquals("new@scace.io", coordinator.state.value.pendingVerificationEmail)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "success": true }"""))
        val sendVerify = coordinator.sendEmailOtp("new@scace.io", EmailOtpPurpose.EMAIL_VERIFICATION)
        assertTrue(sendVerify is OtpActionResult.Success)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "status": true, "user": { "id": "u_new", "email": "new@scace.io", "name": "New Staff", "emailVerified": true } }"""
            )
        )
        val verified = coordinator.verifyEmailAndSignInRetry("new@scace.io", "123456")
        assertTrue(verified is OtpActionResult.Success)
        assertNull(coordinator.state.value.pendingVerificationEmail)
    }

    @Test
    fun testSignInScreenRendersEmailOtpAndPasskeyOnly() {
        var resentEmail: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(),
                    authState = AuthUiState(otpSentToEmail = "verify.me@scace.io"),
                    onSendEmailOtp = { email, _ -> resentEmail = email }
                )
            }
        }

        // Dedicated OTP screen shown when otpSentToEmail is active; password/OAuth/PIN do not exist
        composeTestRule.onNodeWithTag("signin_otp_screen_card").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("otp_code_input").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_otp_submit_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("resend_otp_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()

        assertEquals("verify.me@scace.io", resentEmail)
        composeTestRule.onNodeWithTag("signin_mode_password").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_oauth_pkce_button").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_pin_button").assertDoesNotExist()
    }

    @Test
    fun testProfileScreenWorkspaceSwitcherSwitchesOrganization() {
        var switchedToOrgId: String? = null
        val orgs = listOf(
            OrganizationMembership(id = "org_hq", name = "Central Hub", slug = "central-hub", role = "admin"),
            OrganizationMembership(id = "org_coast", name = "Mombasa Depot", slug = "mombasa", role = "staff")
        )

        composeTestRule.setContent {
            ScaceTheme {
                ProfileScreen(
                    preferences = UserPreferences(
                        activeOrganizationId = "org_hq",
                        activeOrganizationName = "Central Hub",
                        activeOrganizationRole = "admin"
                    ),
                    leaveRequests = emptyList(),
                    organizations = orgs,
                    activeOrganizationId = "org_hq",
                    onSwitchOrganization = { switchedToOrgId = it },
                    onBack = {},
                    onToggleSupervisorMode = {},
                    onOpenAdminHub = {},
                    onSubmitLeave = { _, _, _ -> },
                    onSignOut = {}
                )
            }
        }

        composeTestRule.onNodeWithTag("profile_list")
            .performScrollToNode(hasTestTag("workspace_switcher_card"))
        composeTestRule.onNodeWithTag("workspace_switcher_card").assertIsDisplayed()
        composeTestRule.onNodeWithTag("profile_list")
            .performScrollToNode(hasTestTag("workspace_option_org_coast"))
        composeTestRule.onNodeWithTag("workspace_option_org_coast").performScrollTo().performClick()
        assertEquals("org_coast", switchedToOrgId)
        composeTestRule.onNodeWithText("Mombasa Depot").assertIsDisplayed()
        assertFalse(switchedToOrgId.isNullOrBlank())
    }

    @Test
    fun testLiveAccountOrgSwapAndOutboxApiEndpointsWithMockWebServer() = runBlocking {
        // 1. Account user update & change password
        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": true }"""))
        assertTrue(api.updateAuthUser("t_live", "Updated Lead") is ApiCallResult.Success)
        val userReq = mockServer.takeRequest()
        assertEquals("/api/auth/update-user", userReq.path)
        assertEquals("Updated Lead", JSONObject(userReq.body.readUtf8()).getString("name"))

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": true }"""))
        assertTrue(api.changePassword("t_live", "OldPass1!", "NewPass22!", revokeOtherSessions = true) is ApiCallResult.Success)
        val pwdReq = mockServer.takeRequest()
        assertEquals("/api/auth/change-password", pwdReq.path)
        assertTrue(JSONObject(pwdReq.body.readUtf8()).getBoolean("revokeOtherSessions"))

        // 2. Auth sessions list, single revoke, revoke all
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "sessions": [
                    { "id": "s1", "token": "t_live", "userAgent": "Pixel 9 Android", "ipAddress": "10.0.0.1", "updatedAt": "2026-12-07T08:00:00Z" },
                    { "id": "s2", "token": "t_other", "userAgent": "Web Chrome", "ipAddress": "10.0.0.2", "updatedAt": "2026-12-06T12:00:00Z" }
                  ]
                }
                """.trimIndent()
            )
        )
        val sessRes = api.listAuthSessions("t_live")
        assertTrue(sessRes is ApiCallResult.Success)
        assertEquals(2, (sessRes as ApiCallResult.Success).data.size)
        assertEquals("t_other", sessRes.data[1].token)
        assertEquals("/api/auth/list-sessions", mockServer.takeRequest().path)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": true }"""))
        assertTrue(api.revokeAuthSession("t_live", "t_other") is ApiCallResult.Success)
        val revReq = mockServer.takeRequest()
        assertEquals("/api/auth/revoke-session", revReq.path)
        assertEquals("t_other", JSONObject(revReq.body.readUtf8()).getString("token"))

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": true }"""))
        assertTrue(api.revokeAllAuthSessions("t_live") is ApiCallResult.Success)
        assertEquals("/api/auth/revoke-sessions", mockServer.takeRequest().path)

        // 3. Current organization & invitations
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "id": "org_1", "name": "Central Hub", "slug": "central-hub", "settings": { "defaultCurrency": "UGX", "timezone": "Africa/Kampala" } }"""
            )
        )
        val orgRes = api.getCurrentOrganization("t_live", "org_1")
        assertTrue(orgRes is ApiCallResult.Success)
        assertEquals("UGX", (orgRes as ApiCallResult.Success).data.defaultCurrency)
        assertEquals("Africa/Kampala", orgRes.data.timezone)
        assertEquals("/api/v1/organizations/current", mockServer.takeRequest().path)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "items": [ { "id": "inv_1", "organizationId": "org_2", "organizationName": "Mombasa Depot", "role": "supervisor", "status": "PENDING" } ] }"""
            )
        )
        val invRes = api.listMyInvitations("t_live")
        assertTrue(invRes is ApiCallResult.Success)
        assertEquals("Mombasa Depot", (invRes as ApiCallResult.Success).data.first().organizationName)
        assertEquals("/api/v1/organizations/invitations/mine", mockServer.takeRequest().path)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "ok": true }"""))
        assertTrue(api.respondToInvitation("t_live", "inv_1", accept = true) is ApiCallResult.Success)
        assertEquals("/api/v1/organizations/invitations/inv_1/accept", mockServer.takeRequest().path)

        // 4. Communications outbox, swaps, and order detail
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "items": [ { "id": "out_1", "channel": "IN_APP", "deliveryStatus": "SENT", "title": "Shift Reminder", "message": "Starts in 30m", "createdAt": "2026-12-07T07:30:00Z" } ] }"""
            )
        )
        val outRes = api.listCommunicationOutbox("t_live", "org_1")
        assertTrue(outRes is ApiCallResult.Success)
        assertEquals("Shift Reminder", (outRes as ApiCallResult.Success).data.first().title)
        assertTrue(mockServer.takeRequest().path?.startsWith("/api/v1/communications/outbox") == true)

        mockServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "ok": true }"""))
        assertTrue(api.acknowledgeCommunicationOutbox("t_live", "org_1", "out_1") is ApiCallResult.Success)
        assertEquals("/api/v1/communications/outbox/out_1/acknowledge", mockServer.takeRequest().path)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "items": [ { "id": "swp_1", "shiftId": "shf_1", "requestType": "DIRECT_SWAP", "status": "PENDING", "reason": "Doctor", "requesterStaff": { "id": "s1", "displayName": "Amina" }, "shift": { "shiftNumber": "SHF-10" } } ] }"""
            )
        )
        val swapListRes = api.listShiftSwaps("t_live", "org_1")
        assertTrue(swapListRes is ApiCallResult.Success)
        assertEquals("swp_1", (swapListRes as ApiCallResult.Success).data.first().id)
        assertTrue(mockServer.takeRequest().path?.startsWith("/api/v1/work-shifts/swaps") == true)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "swapRequest": { "id": "swp_1", "shiftId": "shf_1", "requestType": "DIRECT_SWAP", "status": "ACCEPTED" } }"""
            )
        )
        val swapRespRes = api.respondToShiftSwap("t_live", "org_1", "swp_1", accept = true)
        assertTrue(swapRespRes is ApiCallResult.Success)
        assertEquals("/api/v1/work-shifts/swaps/swp_1/respond", mockServer.takeRequest().path)

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "id": "ord_99",
                  "orderNumber": "ORD-99",
                  "channel": "POS",
                  "status": "COMPLETED",
                  "currency": "KES",
                  "totalCents": 25000,
                  "lines": [
                    { "id": "l1", "itemId": "itm_1", "description": "Coffee 500g", "quantity": 1, "unitPriceCents": 25000 }
                  ]
                }
                """.trimIndent()
            )
        )
        val orderRes = api.getOrder("t_live", "org_1", "ord_99")
        assertTrue(orderRes is ApiCallResult.Success)
        assertEquals(1, (orderRes as ApiCallResult.Success).data.lines.size)
        assertEquals("/api/v1/orders/ord_99", mockServer.takeRequest().path)
    }

    @Test
    fun testAttendanceReviewAndPhotoProofApiContracts() = runBlocking {
        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "attendance": { "id": "att_1", "shiftId": "shf_1", "staffId": "stf_1", "status": "CLOCKED_IN" } }"""
            )
        )
        val reviewRes = api.reviewAttendance("t_live", "org_1", "att_1", approve = true, note = "Verified shift")
        assertTrue(reviewRes is ApiCallResult.Success)
        val reviewReq = mockServer.takeRequest()
        assertEquals("/api/v1/work-shifts/attendance/att_1/review", reviewReq.path)
        val reviewJson = JSONObject(reviewReq.body.readUtf8())
        assertTrue(reviewJson.getBoolean("approve"))
        assertFalse(reviewJson.has("decision"))

        mockServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "id": "wi_1", "itemNumber": "WI-1", "title": "Seal check", "status": "IN_PROGRESS", "priority": "NORMAL", "photoProofUrl": "/api/v1/storage/objects/obj_9/content" }"""
            )
        )
        val proofRes = api.updateWorkItemPhotoProof("t_live", "org_1", "wi_1", "/api/v1/storage/objects/obj_9/content")
        assertTrue(proofRes is ApiCallResult.Success)
        val proofReq = mockServer.takeRequest()
        assertEquals("PATCH", proofReq.method)
        assertEquals("/api/v1/work-items/wi_1", proofReq.path)
        assertEquals(
            "/api/v1/storage/objects/obj_9/content",
            JSONObject(proofReq.body.readUtf8()).getJSONObject("metadata").getString("photoProofUrl")
        )
    }

    @Test
    fun testSignInScreenSupportsBrowserSsoPasswordResetAndEmailVerification() {
        var ssoLaunched = false
        var passwordSubmitted: Triple<String, String, Boolean>? = null
        var verifiedOtpSubmitted: Pair<String, String>? = null
        var resetSubmitted: Triple<String, String, String>? = null

        composeTestRule.setContent {
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(),
                    authState = AuthUiState(pendingVerificationEmail = "pending@scace.io"),
                    onSignInPassword = { email, pwd, keep -> passwordSubmitted = Triple(email, pwd, keep) },
                    onVerifyEmailOtp = { email, otp -> verifiedOtpSubmitted = email to otp },
                    onResetPasswordWithOtp = { email, otp, newPwd, onSuccess ->
                        resetSubmitted = Triple(email, otp, newPwd)
                        onSuccess()
                    },
                    onLaunchOAuthPkce = { ssoLaunched = true }
                )
            }
        }

        // SSO button is rendered and triggers Chrome Custom Tabs launch
        composeTestRule.onNodeWithTag("signin_sso_browser_button").performScrollTo().performClick()
        assertTrue(ssoLaunched)

        // Pending 403 Email Verification card submits 6-digit code
        composeTestRule.onNodeWithTag("signin_email_verification_card").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_verify_email_otp_input").performScrollTo().performTextInput("123456")
        composeTestRule.onNodeWithTag("signin_verify_email_confirm_button").performScrollTo().performClick()
        assertEquals("pending@scace.io" to "123456", verifiedOtpSubmitted)

        // Password accordion starts collapsed and expands on toggle click
        composeTestRule.onNodeWithTag("signin_password_input").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().performTextInput("ops@scace.io")
        composeTestRule.onNodeWithTag("signin_password_section_toggle").performScrollTo().performClick()
        composeTestRule.onNodeWithTag("signin_password_input").performScrollTo().performTextInput("Secret123!")
        composeTestRule.onNodeWithTag("signin_password_submit_button").performScrollTo().performClick()
        assertEquals(Triple("ops@scace.io", "Secret123!", true), passwordSubmitted)

        // Forgot-password view inside accordion submits reset OTP + new password
        composeTestRule.onNodeWithTag("signin_forgot_password_button").performScrollTo().performClick()
        composeTestRule.onNodeWithTag("signin_reset_otp_input").performScrollTo().performTextInput("654321")
        composeTestRule.onNodeWithTag("signin_reset_new_password_input").performScrollTo().performTextInput("NewPass123!")
        composeTestRule.onNodeWithTag("signin_reset_submit_button").performScrollTo().performClick()
        assertEquals(Triple("ops@scace.io", "654321", "NewPass123!"), resetSubmitted)
    }
}
