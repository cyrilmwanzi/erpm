package android.scace.io

import android.scace.io.auth.BranchSalesBreakdownDto
import android.scace.io.auth.OrganizationSalesTotalsDto
import android.scace.io.auth.SalesChannelSplitDto
import android.scace.io.auth.SalesSummaryResponseDto
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.ui.screens.admin.AdminHubScreen
import android.scace.io.ui.screens.admin.ApprovalsScreen
import android.scace.io.ui.screens.admin.BranchesScreen
import android.scace.io.ui.theme.ScaceTheme
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AdminApprovalsTest {

    @get:Rule
    val composeTestRule = createComposeRule()

    private fun sampleApprovals(): List<ApprovalRequestEntity> = listOf(
        ApprovalRequestEntity(
            id = "APR-01",
            title = "Shift Swap — Amina Hassan",
            subtitle = "SHF-8849 · Cover: Samuel",
            category = "Swap",
            description = "Morning packaging swap.",
            status = "Pending",
            linkedEntityId = "SHF-8849",
            requestedBy = "Amina Hassan"
        ),
        ApprovalRequestEntity(
            id = "APR-02",
            title = "Annual Leave — Daniel Ochieng",
            subtitle = "Dec 21 – Dec 23 · 3 days",
            category = "Leave",
            description = "Family travel.",
            status = "Pending",
            linkedEntityId = "LV-101",
            requestedBy = "Daniel Ochieng"
        ),
        ApprovalRequestEntity(
            id = "APR-03",
            title = "Open Shift Claim — Samuel Kiprop",
            subtitle = "SHF-8854 · Open Pool",
            category = "Claim",
            description = "Qualified on Line B.",
            status = "Pending",
            linkedEntityId = "SHF-8854",
            requestedBy = "Samuel Kiprop"
        ),
        ApprovalRequestEntity(
            id = "APR-04",
            title = "Sick Leave — Grace Wanjiru",
            subtitle = "Nov 10 · 1 day",
            category = "Leave",
            description = "Medical clinic.",
            status = "Approved",
            reviewedBy = "Elena Rostova",
            reviewedAt = "Nov 10, 2026 · 08:15",
            syncState = "SYNCED"
        )
    )

    @Test
    fun testBulkApproveAllDialogApprovesAllFilteredPendingRequests() {
        var bulkIds: List<String> = emptyList()
        var bulkDecision: String? = null
        var bulkNote: String? = "sentinel"

        composeTestRule.setContent {
            ScaceTheme {
                ApprovalsScreen(
                    approvals = sampleApprovals(),
                    canManageApprovals = true,
                    onBack = {},
                    onDecideApproval = { _, _, _ -> },
                    onBulkDecideApprovals = { items, decision, note ->
                        bulkIds = items.map { it.id }
                        bulkDecision = decision
                        bulkNote = note
                    }
                )
            }
        }

        composeTestRule.onNodeWithTag("approvals_bulk_bar").assertIsDisplayed()
        composeTestRule.onNodeWithTag("bulk_approve_all_button").performClick()
        composeTestRule.waitForIdle()

        composeTestRule.onNodeWithTag("confirm_bulk_approve_dialog").assertIsDisplayed()
        composeTestRule.onNodeWithTag("confirm_bulk_approve_button").performClick()
        composeTestRule.waitForIdle()

        assertEquals(listOf("APR-01", "APR-02", "APR-03"), bulkIds)
        assertEquals("Approved", bulkDecision)
        assertNull(bulkNote)
    }

    @Test
    fun testBulkRejectSubsetWithOptionalNote() {
        var bulkIds: List<String> = emptyList()
        var bulkDecision: String? = null
        var bulkNote: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                ApprovalsScreen(
                    approvals = sampleApprovals(),
                    canManageApprovals = true,
                    onBack = {},
                    onDecideApproval = { _, _, _ -> },
                    onBulkDecideApprovals = { items, decision, note ->
                        bulkIds = items.map { it.id }
                        bulkDecision = decision
                        bulkNote = note
                    }
                )
            }
        }

        composeTestRule.onNodeWithTag("approvals_list")
            .performScrollToNode(hasTestTag("approval_card_APR-01"))
        composeTestRule.onNodeWithTag("approval_checkbox_APR-01").performClick()

        composeTestRule.onNodeWithTag("approvals_list")
            .performScrollToNode(hasTestTag("approval_card_APR-02"))
        composeTestRule.onNodeWithTag("approval_checkbox_APR-02").performClick()

        composeTestRule.onNodeWithTag("approvals_list")
            .performScrollToNode(hasTestTag("approvals_bulk_bar"))
        composeTestRule.onNodeWithTag("bulk_reject_all_button").performClick()
        composeTestRule.waitForIdle()

        composeTestRule.onNodeWithTag("reject_note_dialog").assertIsDisplayed()
        composeTestRule.onNodeWithTag("reject_note_input").performTextInput("Coverage minimum unmet")
        composeTestRule.onNodeWithTag("confirm_reject_button").performClick()
        composeTestRule.waitForIdle()

        assertEquals(listOf("APR-01", "APR-02"), bulkIds)
        assertEquals("Declined", bulkDecision)
        assertEquals("Coverage minimum unmet", bulkNote)
    }

    @Test
    fun testSingleDeclineOpensOptionalNoteDialog() {
        var decidedId: String? = null
        var decidedDecision: String? = null
        var decidedNote: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                ApprovalsScreen(
                    approvals = sampleApprovals(),
                    canManageApprovals = true,
                    onBack = {},
                    onDecideApproval = { item, decision, note ->
                        decidedId = item.id
                        decidedDecision = decision
                        decidedNote = note
                    },
                    onBulkDecideApprovals = { _, _, _ -> }
                )
            }
        }

        composeTestRule.onNodeWithTag("approvals_list")
            .performScrollToNode(hasTestTag("approval_card_APR-01"))
        composeTestRule.onNodeWithTag("decline_APR-01").performClick()
        composeTestRule.waitForIdle()

        composeTestRule.onNodeWithTag("reject_note_dialog").assertIsDisplayed()
        composeTestRule.onNodeWithTag("reject_note_input").performTextInput("Line B requires senior lead")
        composeTestRule.onNodeWithTag("confirm_reject_button").performClick()
        composeTestRule.waitForIdle()

        assertEquals("APR-01", decidedId)
        assertEquals("Declined", decidedDecision)
        assertEquals("Line B requires senior lead", decidedNote)
    }

    @Test
    fun testNonAdminSeesRestrictedBannerAndNoApprovalActions() {
        composeTestRule.setContent {
            ScaceTheme {
                ApprovalsScreen(
                    approvals = sampleApprovals(),
                    canManageApprovals = false,
                    onBack = {},
                    onDecideApproval = { _, _, _ -> },
                    onBulkDecideApprovals = { _, _, _ -> }
                )
            }
        }

        composeTestRule.onNodeWithTag("approvals_restricted_banner").assertIsDisplayed()
        composeTestRule.onNodeWithText("Admin or Supervisor Role Required").assertIsDisplayed()
        composeTestRule.onNodeWithTag("approvals_bulk_bar").assertDoesNotExist()
        composeTestRule.onNodeWithTag("approve_APR-01").assertDoesNotExist()
        composeTestRule.onNodeWithTag("decline_APR-01").assertDoesNotExist()
    }

    @Test
    fun testAttendanceCheckInGeofenceEvidenceAndFilter() {
        val attendanceApproval = ApprovalRequestEntity(
            id = "ATT-01",
            title = "Attendance Check-In Review — Amina Hassan",
            subtitle = "Amina Hassan · BR-01 · 320m / 150m",
            category = "Attendance",
            description = "Clock-in GPS distance 320m exceeded 150m radius at Westlands.",
            status = "Pending",
            linkedEntityId = "ATT-01",
            requestedBy = "Amina Hassan",
            entityType = "ATTENDANCE_APPROVAL",
            locationName = "Westlands Branch",
            geofenceStatus = "OUTSIDE_GEOFENCE",
            checkInDistanceMeters = 320,
            geofenceRadiusMeters = 150,
            lateMinutes = 12,
            verificationMethod = "GEO",
            exceptionReasons = "OUTSIDE_GEOFENCE,LATE_CLOCK_IN"
        )

        composeTestRule.setContent {
            ScaceTheme {
                ApprovalsScreen(
                    approvals = sampleApprovals() + attendanceApproval,
                    canManageApprovals = true,
                    onBack = {},
                    onDecideApproval = { _, _, _ -> },
                    onBulkDecideApprovals = { _, _, _ -> }
                )
            }
        }

        composeTestRule.onNodeWithTag("approval_filter_attendance").performClick()
        composeTestRule.waitForIdle()

        composeTestRule.onNodeWithTag("approvals_list")
            .performScrollToNode(hasTestTag("approval_card_ATT-01"))
        composeTestRule.onNodeWithText("Westlands Branch").assertIsDisplayed()
        composeTestRule.onNodeWithText("320m / 150m").assertIsDisplayed()
        composeTestRule.onNodeWithText("Outside Geofence").assertIsDisplayed()
        composeTestRule.onNodeWithText("Late 12m").assertIsDisplayed()
    }

    @Test
    fun testBranchesScreenShowsGeofencePolicyAndGpsEditor() {
        val unconfiguredBranch = BranchEntity(
            code = "BR-WST",
            shortCode = "WST",
            name = "Westlands Retail",
            address = "Sarit Wing",
            terminalsSummary = "RETAIL STORE",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 42500,
            activeStaffCount = 3,
            totalStaffCount = 4,
            latitude = 0.0,
            longitude = 0.0,
            id = "loc_west",
            geofenceRadiusMeters = 150,
            hasCoordinates = false
        )
        var selectedPolicy: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                BranchesScreen(
                    branches = listOf(unconfiguredBranch),
                    onBack = {},
                    onOpenAllSales = {},
                    onOpenBranchSales = {},
                    onToggleBranchRegister = {},
                    geofenceEnforcementMode = "WARN",
                    canManageShiftPolicy = true,
                    onUpdateGeofencePolicy = { selectedPolicy = it }
                )
            }
        }

        composeTestRule.onNodeWithTag("geofence_policy_badge").assertIsDisplayed()
        composeTestRule.onNodeWithTag("policy_mode_strict").performClick()
        composeTestRule.waitForIdle()
        assertEquals("STRICT", selectedPolicy)

        composeTestRule.onNodeWithTag("branches_list")
            .performScrollToNode(hasTestTag("branch_card_BR-WST"))
        composeTestRule.onNodeWithTag("branch_geofence_pill_BR-WST").assertIsDisplayed()
        composeTestRule.onNodeWithTag("edit_geofence_BR-WST").performClick()
        composeTestRule.waitForIdle()
        composeTestRule.onNodeWithTag("branch_geofence_dialog").assertIsDisplayed()
    }

    @Test
    fun testAdminHubShowsOrgAndPerBranchSalesSummary() {
        val summary = SalesSummaryResponseDto(
            period = "7d",
            periodLabel = "7 Days",
            currency = "KES",
            organizationTotals = OrganizationSalesTotalsDto(
                orderCount = 12,
                totalSalesCents = 1_500_000,
                averageOrderCents = 125_000,
                channelSplit = SalesChannelSplitDto(
                    mpesaCents = 900_000,
                    cashCents = 400_000,
                    cardCents = 200_000,
                    mpesaOrderCount = 7,
                    cashOrderCount = 3,
                    cardOrderCount = 2
                )
            ),
            branches = listOf(
                BranchSalesBreakdownDto(
                    locationId = "loc_1",
                    code = "BR-01",
                    name = "Nairobi Hub",
                    orderCount = 8,
                    totalSalesCents = 1_000_000,
                    averageOrderCents = 125_000,
                    channelSplit = SalesChannelSplitDto(mpesaCents = 700_000, cashCents = 200_000, cardCents = 100_000)
                )
            )
        )
        var pickedPeriod: String? = null

        composeTestRule.setContent {
            ScaceTheme {
                AdminHubScreen(
                    approvals = sampleApprovals(),
                    branches = emptyList(),
                    sales = emptyList(),
                    teamMembers = emptyList(),
                    activeOrganizationName = "Scace Retail",
                    salesSummary = summary,
                    selectedSalesPeriod = "7d",
                    onSelectSalesPeriod = { pickedPeriod = it },
                    onBack = {},
                    onOpenCreateTask = {},
                    onOpenApprovals = {},
                    onOpenSchedule = {},
                    onOpenBranches = {},
                    onOpenBranchSales = {}
                )
            }
        }

        composeTestRule.onNodeWithTag("admin_org_sales_card").assertIsDisplayed()
        composeTestRule.onNodeWithTag("admin_hub_list")
            .performScrollToNode(hasTestTag("admin_sales_by_branch_section"))
        composeTestRule.onNodeWithTag("admin_sales_by_branch_section").assertIsDisplayed()
        composeTestRule.onNodeWithTag("admin_branch_sales_row_BR-01").assertIsDisplayed()

        composeTestRule.onNodeWithTag("admin_hub_list")
            .performScrollToNode(hasTestTag("admin_sales_period_30d"))
        composeTestRule.onNodeWithTag("admin_sales_period_30d").performClick()
        composeTestRule.waitForIdle()
        assertEquals("30d", pickedPeriod)
    }
}
