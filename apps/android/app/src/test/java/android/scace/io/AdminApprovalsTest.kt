package android.scace.io

import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.ui.screens.admin.ApprovalsScreen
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
}
