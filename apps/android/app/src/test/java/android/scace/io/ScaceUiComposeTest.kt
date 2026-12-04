package android.scace.io

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.screens.auth.SignInScreen
import android.scace.io.ui.screens.settings.AppearanceScreen
import android.scace.io.ui.screens.shifts.ShiftsScreen
import android.scace.io.ui.theme.ScaceTheme
import android.scace.io.ui.theme.ThemeMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ScaceUiComposeTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    @Test
    fun testSignInScreenShowsOnlyEmailInputVerifyAndPasskey() {
        var sentEmail: String? = null
        var sentPurpose: EmailOtpPurpose? = null
        var passkeyClicked = false

        composeTestRule.setContent {
            var isMock by remember { mutableStateOf(false) }
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(isMockMode = isMock),
                    authState = AuthUiState(isMockMode = isMock),
                    onSendEmailOtp = { email, purpose ->
                        sentEmail = email
                        sentPurpose = purpose
                    },
                    onSignInPasskey = { _, _, _ ->
                        passkeyClicked = true
                    },
                    onToggleMockMode = { isMock = it }
                )
            }
        }

        // Only email input, Verify button, and Passkey button are visible on step 1
        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("send_otp_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_passkey_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_mock_mode_switch").performScrollTo().assertIsDisplayed()

        // Bottom footer text and non-OTP login options are absent
        composeTestRule.onNodeWithText("auth.scace.io · api.scace.io").assertDoesNotExist()
        composeTestRule.onNodeWithText("Scace Workforce (android.scace.io)").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_password_input").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_mode_password").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_mode_otp").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_oauth_pkce_button").assertDoesNotExist()
        composeTestRule.onNodeWithTag("otp_code_input").assertDoesNotExist()

        // Toggle Mock Mode on and verify hint banner appears
        composeTestRule.onNodeWithTag("signin_mock_mode_switch").performScrollTo().performClick()
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("signin_mock_mode_banner").performScrollTo().assertIsDisplayed()

        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().performTextInput("alex.morgan@scace.io")
        composeTestRule.onNodeWithTag("send_otp_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()

        assertEquals("alex.morgan@scace.io", sentEmail)
        assertEquals(EmailOtpPurpose.SIGN_IN, sentPurpose)

        composeTestRule.onNodeWithTag("signin_passkey_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()
        assertTrue(passkeyClicked)
    }

    @Test
    fun testSignInScreenVerifyTransitionsToOtpInputScreen() {
        var sentPurpose: EmailOtpPurpose? = null
        var submittedEmail: String? = null
        var submittedOtp: String? = null

        composeTestRule.setContent {
            var authState by remember { mutableStateOf(AuthUiState()) }
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(),
                    authState = authState,
                    onSendEmailOtp = { email, purpose ->
                        sentPurpose = purpose
                        authState = authState.copy(
                            otpSentToEmail = email,
                            authInfoMessage = "6-digit verification code sent to $email."
                        )
                    },
                    onSignInEmailOtp = { email, otp ->
                        submittedEmail = email
                        submittedOtp = otp
                    },
                    onResetOtpPrompt = {
                        authState = authState.copy(otpSentToEmail = null, authInfoMessage = null)
                    }
                )
            }
        }

        // Step 1: enter email and click Verify
        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().performTextInput("maya@scace.io")
        composeTestRule.onNodeWithTag("send_otp_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()

        assertEquals(EmailOtpPurpose.SIGN_IN, sentPurpose)

        // Step 2: OTP input screen is now displayed
        composeTestRule.onNodeWithTag("signin_otp_screen_card").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("otp_target_email_text").assertIsDisplayed()
        composeTestRule.onNodeWithTag("otp_code_input").performScrollTo().performTextInput("654321")
        composeTestRule.onNodeWithTag("signin_otp_submit_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()

        assertEquals("maya@scace.io", submittedEmail)
        assertEquals("654321", submittedOtp)

        // Change email returns to Step 1
        composeTestRule.onNodeWithTag("otp_change_email_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_otp_screen_card").assertDoesNotExist()
    }

    @Test
    fun testShiftsScreenRendersActiveShiftAndControls() {
        val sampleShift = ShiftEntity(
            id = "SHF-8842",
            title = "Morning Production QA",
            dateLabel = "Thursday, Nov 27",
            dayNumber = 27,
            dayShort = "Thu",
            timeRange = "08:00 – 16:30 EAT",
            hoursLabel = "8.5h",
            station = "Line B · Central Hub",
            branchName = "Central Hub · Nairobi",
            supervisor = "Marcus Vance",
            roleLabel = "QA Lead · Production Floor",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 252
        )

        var breakToggled = false
        var clockToggled = false

        composeTestRule.setContent {
            ScaceTheme {
                ShiftsScreen(
                    preferences = UserPreferences(),
                    shifts = listOf(sampleShift),
                    teamMembers = emptyList(),
                    branches = emptyList(),
                    openTasksCount = 3,
                    unreadNotificationsCount = 2,
                    geofenceStatus = null,
                    bannerMessage = null,
                    onClearBanner = {},
                    onToggleBreak = { breakToggled = true },
                    onToggleClockInOut = { _, _ -> clockToggled = true },
                    onVerifyLocationGeofence = {},
                    onOpenNotifications = {},
                    onOpenProfile = {},
                    onOpenFullRoster = {}
                )
            }
        }

        composeTestRule.onNodeWithText("Line B · Central Hub", substring = true).performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("toggle_break_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("clock_inout_button").performScrollTo().assertIsDisplayed()

        composeTestRule.onNodeWithTag("toggle_break_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()
        assertTrue(breakToggled)

        composeTestRule.onNodeWithTag("clock_inout_button").performScrollTo().performClick()
        composeTestRule.waitForIdle()
        assertTrue(clockToggled)
    }

    @Test
    fun testAppearanceScreenThemeSelection() {
        var savedTheme: ThemeMode? = null

        composeTestRule.setContent {
            ScaceTheme {
                AppearanceScreen(
                    preferences = UserPreferences(themeMode = ThemeMode.SYSTEM),
                    onBack = {},
                    onSaveAppearance = { theme, _, _, _, _ ->
                        savedTheme = theme
                    }
                )
            }
        }

        composeTestRule.onNodeWithTag("theme_card_system").assertIsDisplayed()
        composeTestRule.onNodeWithTag("theme_card_dark").assertIsDisplayed()
        composeTestRule.onNodeWithTag("theme_card_light").assertIsDisplayed()

        composeTestRule.onNodeWithTag("theme_card_dark").performClick()
        composeTestRule.waitForIdle()

        composeTestRule.onNodeWithTag("save_appearance_button").performClick()
        composeTestRule.waitForIdle()

        assertEquals(ThemeMode.DARK, savedTheme)
    }
}
