package android.scace.io

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import android.scace.io.auth.AuthUiState
import android.scace.io.auth.EmailOtpPurpose
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.NotificationEntity
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.ui.components.ScaceBottomBar
import android.scace.io.ui.navigation.HomeRoute
import android.scace.io.ui.navigation.ScaceRoute
import android.scace.io.ui.navigation.ScheduleRoute
import android.scace.io.ui.navigation.SettingsRoute
import android.scace.io.ui.navigation.TasksRoute
import android.scace.io.ui.screens.auth.SignInScreen
import android.scace.io.ui.screens.home.HomeScreen
import android.scace.io.ui.screens.notifications.NotificationDetailScreen
import android.scace.io.ui.screens.schedule.ScheduleScreen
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
            ScaceTheme {
                SignInScreen(
                    preferences = UserPreferences(),
                    authState = AuthUiState(),
                    onSendEmailOtp = { email, purpose ->
                        sentEmail = email
                        sentPurpose = purpose
                    },
                    onSignInPasskey = { _, _, _ ->
                        passkeyClicked = true
                    }
                )
            }
        }

        // Only email input, Verify button, and Passkey button are visible on step 1
        composeTestRule.onNodeWithTag("signin_identifier_input").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("send_otp_button").performScrollTo().assertIsDisplayed()
        composeTestRule.onNodeWithTag("signin_passkey_button").performScrollTo().assertIsDisplayed()

        // Bottom footer text, non-OTP login options, and offline mock mode switch are absent
        composeTestRule.onNodeWithTag("signin_mock_mode_switch").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_mock_mode_banner").assertDoesNotExist()
        composeTestRule.onNodeWithText("auth.scace.io · api.scace.io").assertDoesNotExist()
        composeTestRule.onNodeWithText("Scace Workforce (android.scace.io)").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_password_input").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_mode_password").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_mode_otp").assertDoesNotExist()
        composeTestRule.onNodeWithTag("signin_oauth_pkce_button").assertDoesNotExist()
        composeTestRule.onNodeWithTag("otp_code_input").assertDoesNotExist()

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

        composeTestRule.onNodeWithTag("shifts_list")
            .performScrollToNode(hasTestTag("toggle_break_button"))
        composeTestRule.onNodeWithText("Line B · Central Hub", substring = true).assertIsDisplayed()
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

    @Test
    fun testScheduleScreenRendersPeerSwapActions() {
        var respondedSwapId: String? = null
        var respondedAccept: Boolean? = null

        val swaps = listOf(
            ShiftSwapRequestEntity(
                id = 1,
                shiftId = "shf_1",
                mode = "Direct Swap",
                targetTeammate = "Alex Morgan",
                reason = "Medical appointment",
                status = "Pending",
                serverId = "swp_peer_1",
                requesterStaffId = "stf_other",
                requesterName = "Amina Hassan",
                targetStaffId = "stf_me",
                shiftNumber = "SHF-9001"
            )
        )

        composeTestRule.setContent {
            ScaceTheme {
                ScheduleScreen(
                    shifts = emptyList(),
                    openTasksCount = 0,
                    onRequestSwap = {},
                    onOpenShiftTasks = {},
                    shiftSwaps = swaps,
                    currentStaffId = "stf_me",
                    onRespondToShiftSwap = { id, accept ->
                        respondedSwapId = id
                        respondedAccept = accept
                    }
                )
            }
        }

        composeTestRule.onNodeWithTag("schedule_list")
            .performScrollToNode(hasTestTag("swap_item_swp_peer_1"))
        composeTestRule.onNodeWithTag("swap_item_swp_peer_1").assertIsDisplayed()
        composeTestRule.onNodeWithTag("schedule_list")
            .performScrollToNode(hasTestTag("accept_swap_swp_peer_1"))
        composeTestRule.onNodeWithTag("accept_swap_swp_peer_1").performClick()
        composeTestRule.waitForIdle()

        assertEquals("swp_peer_1", respondedSwapId)
        assertEquals(true, respondedAccept)
    }

    @Test
    fun testNotificationDetailInvitationButtonsInvokeCallbacks() {
        var accepted: Pair<String, String>? = null

        val notification = NotificationEntity(
            id = "INV-inv_42",
            category = "Workspace Invite",
            filterBucket = "Shifts",
            title = "Invitation to Mombasa Depot",
            body = "Join as supervisor",
            fullMessage = "You have been invited to join Mombasa Depot as supervisor.",
            timeAgo = "Just now",
            timestampFull = "2026-12-07T08:00:00Z",
            referenceId = "inv_42",
            referenceStation = "Mombasa Depot",
            requestedBy = "Admin",
            coveringStaff = "supervisor",
            isUnread = true,
            isToday = true,
            targetType = "INVITATION"
        )

        composeTestRule.setContent {
            ScaceTheme {
                NotificationDetailScreen(
                    notification = notification,
                    onBack = {},
                    onToggleReadState = {},
                    onOpenApprovals = {},
                    onOpenShiftSwap = {},
                    onOpenTaskDetail = {},
                    onAcceptInvitation = { invId, notifId ->
                        accepted = invId to notifId
                    }
                )
            }
        }

        composeTestRule.onNodeWithTag("notification_detail_list")
            .performScrollToNode(hasTestTag("notif_accept_invitation_button"))
        composeTestRule.onNodeWithTag("notif_accept_invitation_button").performClick()
        composeTestRule.waitForIdle()

        assertEquals("inv_42" to "INV-inv_42", accepted)
    }

    @Test
    fun testCompactBottomBarRendersFourTabsAndExcludesShifts() {
        var selectedRoute by mutableStateOf<ScaceRoute>(HomeRoute)

        composeTestRule.setContent {
            ScaceTheme {
                ScaceBottomBar(
                    currentRoute = selectedRoute,
                    onNavigateTab = { selectedRoute = it }
                )
            }
        }

        composeTestRule.onNodeWithTag("scace_bottom_bar").assertIsDisplayed()
        composeTestRule.onNodeWithTag("tab_home").assertIsDisplayed().assertIsSelected()
        composeTestRule.onNodeWithTag("tab_schedule").assertIsDisplayed().assertIsNotSelected()
        composeTestRule.onNodeWithTag("tab_tasks").assertIsDisplayed().assertIsNotSelected()
        composeTestRule.onNodeWithTag("tab_settings").assertIsDisplayed().assertIsNotSelected()
        composeTestRule.onNodeWithTag("tab_shifts").assertDoesNotExist()

        composeTestRule.onNodeWithTag("tab_tasks").performClick()
        composeTestRule.waitForIdle()
        assertEquals(TasksRoute, selectedRoute)
        composeTestRule.onNodeWithTag("tab_tasks").assertIsSelected()
        composeTestRule.onNodeWithTag("tab_home").assertIsNotSelected()

        composeTestRule.onNodeWithTag("tab_schedule").performClick()
        composeTestRule.waitForIdle()
        assertEquals(ScheduleRoute, selectedRoute)

        composeTestRule.onNodeWithTag("tab_settings").performClick()
        composeTestRule.waitForIdle()
        assertEquals(SettingsRoute, selectedRoute)
    }

    @Test
    fun testHomeScreenStaffViewRendersBannerShortcutsAndActivity() {
        var openedShifts = false
        var openedCreateTask = false
        var openedNotificationId: String? = null

        val sampleShift = ShiftEntity(
            id = "SHF-100",
            title = "Morning Floor Ops",
            dateLabel = "Today",
            dayNumber = 18,
            dayShort = "Fri",
            timeRange = "08:00 – 16:00",
            hoursLabel = "8.0h",
            station = "Register 1",
            branchName = "Central Hub",
            supervisor = "Alex",
            roleLabel = "Associate",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 95
        )
        val sampleTask = TaskEntity(
            id = "TSK-1",
            title = "Restock Dairy Aisle",
            description = "Check expiry tags",
            priority = "High Priority",
            dueTime = "10:00",
            dueDate = "Today",
            stationArea = "Cold Chain",
            assignedBy = "Alex",
            assignee = "Maya",
            linkedShiftId = "SHF-100",
            supervisorNote = "",
            status = "Open"
        )
        val sampleNotif = NotificationEntity(
            id = "NOTIF-1",
            category = "Task",
            filterBucket = "Tasks",
            title = "New shift task assigned",
            body = "Complete cold chain temperature check.",
            fullMessage = "Complete cold chain temperature check.",
            timeAgo = "5m ago",
            timestampFull = "2026-12-18T08:00:00Z",
            referenceId = "TSK-1",
            referenceStation = "Cold Chain",
            requestedBy = "Alex",
            coveringStaff = "Maya",
            isUnread = true,
            isToday = true,
            targetType = "TASK"
        )

        composeTestRule.setContent {
            ScaceTheme {
                HomeScreen(
                    preferences = UserPreferences(
                        fullName = "Maya Lin",
                        defaultBranchCode = "CHB",
                        isSupervisorMode = false
                    ),
                    shifts = listOf(sampleShift),
                    tasks = listOf(sampleTask),
                    approvals = emptyList(),
                    notifications = listOf(sampleNotif),
                    branches = listOf(
                        BranchEntity(
                            code = "CHB",
                            shortCode = "CHB",
                            name = "Central Hub",
                            address = "100 Main St",
                            terminalsSummary = "4 POS",
                            status = "Open",
                            todaySalesAmount = 25000,
                            activeStaffCount = 6,
                            totalStaffCount = 8,
                            latitude = 0.0,
                            longitude = 0.0
                        )
                    ),
                    canManageApprovals = false,
                    onOpenShifts = { openedShifts = true },
                    onOpenSchedule = {},
                    onOpenTasks = {},
                    onOpenCreateTask = { openedCreateTask = true },
                    onOpenNotifications = {},
                    onOpenNotification = { openedNotificationId = it.id },
                    onOpenProfile = {},
                    onOpenDefaultBranch = {},
                    onOpenPasskeys = {}
                )
            }
        }

        composeTestRule.onNodeWithText("Welcome, Maya").assertIsDisplayed()
        composeTestRule.onNodeWithTag("home_shift_banner").assertIsDisplayed()
        composeTestRule.onNodeWithTag("home_kpi_strip").assertIsDisplayed()

        // Staff shortcuts visible; supervisor-only shortcuts hidden
        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_shifts"))
        composeTestRule.onNodeWithTag("shortcut_shifts").assertIsDisplayed()
        composeTestRule.onNodeWithTag("shortcut_create_task").assertIsDisplayed()
        composeTestRule.onNodeWithTag("shortcut_approvals").assertDoesNotExist()
        composeTestRule.onNodeWithTag("shortcut_admin_hub").assertDoesNotExist()

        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("home_open_shifts_button"))
        composeTestRule.onNodeWithTag("home_open_shifts_button").performClick()
        composeTestRule.waitForIdle()
        assertTrue(openedShifts)

        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_create_task"))
        composeTestRule.onNodeWithTag("shortcut_create_task").performClick()
        composeTestRule.waitForIdle()
        assertTrue(openedCreateTask)

        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("home_activity_item_NOTIF-1"))
        composeTestRule.onNodeWithTag("home_activity_item_NOTIF-1").performClick()
        composeTestRule.waitForIdle()
        assertEquals("NOTIF-1", openedNotificationId)
    }

    @Test
    fun testHomeScreenSupervisorShowsEnterpriseShortcuts() {
        var openedApprovals = false
        var openedAdminHub = false

        val pendingApproval = ApprovalRequestEntity(
            id = "APR-1",
            title = "Leave Request",
            subtitle = "1 day",
            category = "Leave",
            description = "Personal leave",
            status = "Pending"
        )

        composeTestRule.setContent {
            ScaceTheme {
                HomeScreen(
                    preferences = UserPreferences(
                        fullName = "Alex Morgan",
                        isSupervisorMode = true
                    ),
                    shifts = emptyList(),
                    tasks = emptyList(),
                    approvals = listOf(pendingApproval),
                    notifications = emptyList(),
                    branches = emptyList(),
                    canManageApprovals = true,
                    onOpenShifts = {},
                    onOpenSchedule = {},
                    onOpenTasks = {},
                    onOpenCreateTask = {},
                    onOpenNotifications = {},
                    onOpenNotification = {},
                    onOpenProfile = {},
                    onOpenDefaultBranch = {},
                    onOpenPasskeys = {},
                    onOpenApprovals = { openedApprovals = true },
                    onOpenAdminHub = { openedAdminHub = true }
                )
            }
        }

        composeTestRule.onNodeWithText("Supervisor").assertIsDisplayed()
        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_approvals"))
        composeTestRule.onNodeWithTag("shortcut_approvals").assertIsDisplayed().performClick()
        composeTestRule.waitForIdle()
        assertTrue(openedApprovals)

        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_admin_hub"))
        composeTestRule.onNodeWithTag("shortcut_admin_hub").assertIsDisplayed().performClick()
        composeTestRule.waitForIdle()
        assertTrue(openedAdminHub)

        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_branch_sales"))
        composeTestRule.onNodeWithTag("shortcut_branch_sales").assertIsDisplayed()
        composeTestRule.onNodeWithTag("home_list").performScrollToNode(hasTestTag("shortcut_branches"))
        composeTestRule.onNodeWithTag("shortcut_branches").assertIsDisplayed()
    }

    @Test
    fun testShiftsScreenOptionalBackButtonTriggersCallback() {
        var backClicked = false

        composeTestRule.setContent {
            ScaceTheme {
                ShiftsScreen(
                    preferences = UserPreferences(),
                    shifts = emptyList(),
                    teamMembers = emptyList(),
                    branches = emptyList(),
                    openTasksCount = 0,
                    unreadNotificationsCount = 0,
                    geofenceStatus = null,
                    bannerMessage = null,
                    onClearBanner = {},
                    onToggleBreak = {},
                    onToggleClockInOut = { _, _ -> },
                    onVerifyLocationGeofence = {},
                    onOpenNotifications = {},
                    onOpenProfile = {},
                    onOpenFullRoster = {},
                    onBack = { backClicked = true }
                )
            }
        }

        composeTestRule.onNodeWithTag("shifts_back_button").assertIsDisplayed().performClick()
        composeTestRule.waitForIdle()
        assertTrue(backClicked)
    }
}
