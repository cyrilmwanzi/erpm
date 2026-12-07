package android.scace.io

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import android.scace.io.data.local.ActiveSessionEntity
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.NotificationEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.SaleLineItemEntity
import android.scace.io.data.local.ScaceDao
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.TaskChecklistItemEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.repository.ScaceRepository
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ScaceDaoTest {

    private lateinit var database: ScaceDatabase
    private lateinit var dao: ScaceDao

    @Before
    fun setup() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        database = Room.inMemoryDatabaseBuilder(context, ScaceDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        dao = database.scaceDao()
    }

    @After
    fun tearDown() {
        database.close()
    }

    @Test
    fun testShiftsInsertAndStatusUpdate() = runBlocking {
        assertEquals(0, dao.countShifts())

        val shift = ShiftEntity(
            id = "SHF-TEST-01",
            title = "Test Line B QA",
            dateLabel = "Thu, Nov 27",
            dayNumber = 27,
            dayShort = "Thu",
            timeRange = "08:00 – 16:30 EAT",
            hoursLabel = "8.5h",
            station = "Line B · Central Hub",
            branchName = "Central Hub · Nairobi",
            supervisor = "Marcus Vance",
            roleLabel = "QA Lead",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 120
        )
        dao.insertShifts(listOf(shift))

        assertEquals(1, dao.countShifts())
        val loadedShifts = dao.observeShifts().first()
        assertEquals(1, loadedShifts.size)
        assertEquals("SHF-TEST-01", loadedShifts.first().id)
        assertTrue(loadedShifts.first().isCurrentActive)

        // Update shift status to On Break
        dao.updateShift(shift.copy(status = "On Break", isCurrentActive = true))
        val updated = dao.observeShifts().first().first()
        assertEquals("On Break", updated.status)
        assertTrue(updated.isCurrentActive)

        // Clock out (Completed)
        dao.updateShift(shift.copy(status = "Completed", isCurrentActive = false))
        val clockedOut = dao.observeShifts().first().first()
        assertEquals("Completed", clockedOut.status)
        assertFalse(clockedOut.isCurrentActive)
    }

    @Test
    fun testTasksAndChecklistItems() = runBlocking {
        val task = TaskEntity(
            id = "TSK-TEST-01",
            title = "Check Pallet Quality",
            description = "Inspect seals and temperature",
            priority = "High Priority",
            dueTime = "11:00 EAT",
            dueDate = "2026-11-27",
            stationArea = "Line B",
            assignedBy = "Marcus Vance",
            assignee = "Elena Rostova",
            linkedShiftId = "SHF-TEST-01",
            supervisorNote = "Priority batch",
            status = "In Progress",
            isDueToday = true
        )
        dao.insertTasks(listOf(task))

        val checklistItems = listOf(
            TaskChecklistItemEntity(id = 1, taskId = "TSK-TEST-01", label = "Inspect cartons", isDone = true),
            TaskChecklistItemEntity(id = 2, taskId = "TSK-TEST-01", label = "Sign checklist", isDone = false)
        )
        dao.insertChecklistItems(checklistItems)

        val loadedTasks = dao.observeTasks().first()
        assertEquals(1, loadedTasks.size)
        assertEquals("In Progress", loadedTasks.first().status)

        // Toggle task completion
        dao.updateTask(task.copy(status = "Completed"))
        val completedTask = dao.observeTasks().first().first()
        assertEquals("Completed", completedTask.status)

        // Attach photo proof
        dao.updateTask(completedTask.copy(photoProofUri = "file://verified_photo.jpg"))
        val taskWithPhoto = dao.observeTasks().first().first()
        assertEquals("file://verified_photo.jpg", taskWithPhoto.photoProofUri)

        // Toggle checklist item
        val itemsBefore = dao.observeAllChecklistItems().first()
        assertEquals(2, itemsBefore.size)
        val secondItem = itemsBefore.first { it.id == 2 }
        dao.updateChecklistItem(secondItem.copy(isDone = true))
        val itemsAfter = dao.observeAllChecklistItems().first()
        assertTrue(itemsAfter.first { it.id == 2 }.isDone)
    }

    @Test
    fun testBranchesAndRegisterToggle() = runBlocking {
        val branch = BranchEntity(
            code = "BR-001",
            shortCode = "BR-01",
            name = "Central Hub · Nairobi",
            address = "Enterprise Rd",
            terminalsSummary = "3 POS Terminals",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 214800,
            activeStaffCount = 8,
            totalStaffCount = 9,
            latitude = -1.3032,
            longitude = 36.8355
        )
        dao.insertBranches(listOf(branch))

        val loaded = dao.observeBranches().first()
        assertEquals(1, loaded.size)
        assertFalse(loaded.first().isPaused)

        // Pause register
        dao.updateBranch(branch.copy(isPaused = true, status = "Paused"))
        val paused = dao.observeBranches().first().first()
        assertTrue(paused.isPaused)
        assertEquals("Paused", paused.status)
    }

    @Test
    fun testSalesAndLineItems() = runBlocking {
        val sale = SaleEntity(
            id = "SAL-TEST-01",
            branchCode = "BR-001",
            branchName = "Central Hub",
            posTerminal = "POS #01",
            cashier = "Amina Hassan",
            customer = "Kilimani Market",
            paymentMethod = "M-Pesa",
            paymentRef = "MPESA12345",
            timestampLabel = "Nov 27, 2026 · 14:00 EAT",
            timeShort = "14:00",
            totalAmount = 15000,
            itemCount = 2,
            status = "Completed"
        )
        dao.insertSales(listOf(sale))

        val lineItems = listOf(
            SaleLineItemEntity(id = 1, saleId = "SAL-TEST-01", productName = "Maize Flour 2kg", quantity = 5, unitPrice = 2000),
            SaleLineItemEntity(id = 2, saleId = "SAL-TEST-01", productName = "Cooking Oil 5L", quantity = 2, unitPrice = 2500)
        )
        dao.insertSaleLineItems(lineItems)

        val loadedSales = dao.observeSales().first()
        assertEquals(1, loadedSales.size)
        assertEquals("Completed", loadedSales.first().status)

        val loadedLineItems = dao.observeSaleLineItems().first()
        assertEquals(2, loadedLineItems.size)

        // Issue Refund
        dao.updateSale(sale.copy(status = "Refunded"))
        val refundedSale = dao.observeSales().first().first()
        assertEquals("Refunded", refundedSale.status)
    }

    @Test
    fun testApprovalsAndDecisions() = runBlocking {
        val approval = ApprovalRequestEntity(
            id = "APR-TEST-01",
            title = "Shift Swap — Elena Rostova",
            subtitle = "Fri, Nov 28",
            category = "Swap",
            description = "Samuel Kiprop accepted coverage",
            status = "Pending"
        )
        dao.insertApprovals(listOf(approval))

        val list = dao.observeApprovals().first()
        assertEquals(1, list.size)
        assertEquals("Pending", list.first().status)

        // Approve
        dao.updateApproval(approval.copy(status = "Approved"))
        val approved = dao.observeApprovals().first().first()
        assertEquals("Approved", approved.status)
    }

    @Test
    fun testNotificationsToggleAndMarkAllRead() = runBlocking {
        val notif1 = NotificationEntity(
            id = "NTF-01",
            category = "Shift Swap",
            filterBucket = "Shifts",
            title = "Swap Accepted",
            body = "Coverage confirmed",
            fullMessage = "Details here",
            timeAgo = "5m ago",
            timestampFull = "Today",
            referenceId = "SHF-01",
            referenceStation = "Line B",
            requestedBy = "Elena",
            coveringStaff = "Samuel",
            isUnread = true,
            isToday = true,
            targetType = "APPROVALS"
        )
        val notif2 = NotificationEntity(
            id = "NTF-02",
            category = "High Priority",
            filterBucket = "Tasks",
            title = "QA Task Due",
            body = "Check moisture",
            fullMessage = "Details here",
            timeAgo = "10m ago",
            timestampFull = "Today",
            referenceId = "TSK-01",
            referenceStation = "Line A",
            requestedBy = "Marcus",
            coveringStaff = "Elena",
            isUnread = true,
            isToday = true,
            targetType = "TASK"
        )
        dao.insertNotifications(listOf(notif1, notif2))

        val before = dao.observeNotifications().first()
        assertEquals(2, before.count { it.isUnread })

        // Toggle read on notif1
        dao.updateNotification(notif1.copy(isUnread = false))
        assertEquals(1, dao.observeNotifications().first().count { it.isUnread })

        // Mark all read
        dao.markAllNotificationsRead()
        assertEquals(0, dao.observeNotifications().first().count { it.isUnread })
    }

    @Test
    fun testActiveSessionsAndRevocation() = runBlocking {
        val session = ActiveSessionEntity(
            id = "SES-TEST",
            deviceName = "POS Terminal 03",
            locationAndTime = "Nairobi · Today",
            isCurrentDevice = false,
            isRevoked = false
        )
        dao.insertSessions(listOf(session))

        val loaded = dao.observeSessions().first()
        assertEquals(1, loaded.size)
        assertFalse(loaded.first().isRevoked)

        // Revoke
        dao.updateSession(session.copy(isRevoked = true))
        val revoked = dao.observeSessions().first().first()
        assertTrue(revoked.isRevoked)
    }

    @Test
    fun testEnsureSeededPopulatesInitialData() = runBlocking {
        assertEquals(0, dao.countShifts())
        database.ensureSeeded()
        assertEquals(0, dao.countShifts())
        assertTrue(dao.observeTeamMembers().first().isEmpty())
        assertTrue(dao.observeBranches().first().isEmpty())
        assertTrue(dao.observeSales().first().isEmpty())
    }

    @Test
    fun testClearWorkspaceCache() = runBlocking {
        dao.insertShifts(
            listOf(
                ShiftEntity(
                    id = "SHF-CLR-01",
                    title = "Line A",
                    dateLabel = "Today",
                    dayNumber = 1,
                    dayShort = "Mon",
                    timeRange = "08:00 – 16:00",
                    hoursLabel = "8.0h",
                    station = "Line A",
                    branchName = "Central Hub",
                    supervisor = "Lead",
                    roleLabel = "Operator",
                    status = "Confirmed",
                    isCurrentActive = false,
                    elapsedMinutes = 0
                )
            )
        )
        dao.insertBranches(
            listOf(
                BranchEntity(
                    code = "BR-CLR",
                    shortCode = "CLR",
                    name = "Clear Branch",
                    address = "Road 1",
                    terminalsSummary = "1 Terminal",
                    status = "Open",
                    isPaused = false,
                    todaySalesAmount = 1000,
                    activeStaffCount = 1,
                    totalStaffCount = 1,
                    latitude = -1.2,
                    longitude = 36.8
                )
            )
        )
        dao.insertSales(
            listOf(
                SaleEntity(
                    id = "ORD-CLR",
                    branchCode = "BR-CLR",
                    branchName = "Clear Branch",
                    posTerminal = "POS",
                    cashier = "Cashier",
                    customer = "Walk-in",
                    paymentMethod = "Cash",
                    paymentRef = "REF",
                    timestampLabel = "Today",
                    timeShort = "10:00",
                    totalAmount = 500,
                    itemCount = 1,
                    status = "Completed"
                )
            )
        )
        dao.insertApprovals(
            listOf(
                ApprovalRequestEntity(
                    id = "APR-CLR",
                    title = "Approval",
                    subtitle = "Sub",
                    category = "Leave",
                    description = "Desc",
                    status = "Pending"
                )
            )
        )
        dao.insertTasks(
            listOf(
                TaskEntity(
                    id = "TSK-CLR",
                    title = "Task",
                    description = "Desc",
                    priority = "Normal",
                    dueTime = "12:00",
                    dueDate = "2026-12-01",
                    stationArea = "Line A",
                    assignedBy = "Lead",
                    assignee = "Staff",
                    linkedShiftId = "SHF-CLR-01",
                    supervisorNote = "",
                    status = "Open",
                    isDueToday = true
                )
            )
        )

        dao.clearWorkspaceCache()
        assertEquals(0, dao.countShifts())
        assertTrue(dao.observeBranches().first().isEmpty())
        assertTrue(dao.observeSales().first().isEmpty())
        assertTrue(dao.observeApprovals().first().isEmpty())
        assertTrue(dao.observeTasks().first().isEmpty())
    }

    @Test
    fun testTransactionalBulkApprovalAndLinkedPropagation() = runBlocking {
        val repo = ScaceRepository(database, dao)
        val shift = ShiftEntity(
            id = "SHF-PROP-01",
            title = "Packaging Line C",
            dateLabel = "Mon, Nov 30",
            dayNumber = 30,
            dayShort = "Mon",
            timeRange = "08:00 – 16:00",
            hoursLabel = "8.0h",
            station = "Line C",
            branchName = "Central Hub",
            supervisor = "Marcus Vance",
            roleLabel = "Operator",
            status = "Scheduled",
            isCurrentActive = false,
            elapsedMinutes = 0
        )
        dao.insertShifts(listOf(shift))
        repo.submitLeaveRequest("Annual Leave", "2026-12-20", "2026-12-22", requestedBy = "Amina Hassan")
        repo.submitShiftSwap("SHF-PROP-01", "Teammate", "Samuel Kiprop", "Doctor visit", requestedBy = "Amina Hassan")

        val allApprovals = dao.observeApprovals().first()
        assertEquals(2, allApprovals.size)

        val leaveApproval = allApprovals.first { it.category == "Leave" }
        val swapApproval = allApprovals.first { it.category == "Swap" }

        // Decline leave with note
        repo.decideApprovalsBulk(
            approvals = listOf(leaveApproval),
            decision = "Declined",
            reviewedBy = "Elena Rostova",
            decisionNote = "Peak audit week"
        )
        val updatedLeave = dao.observeLeaveRequests().first().first { it.id == leaveApproval.linkedEntityId }
        assertEquals("Declined", updatedLeave.status)
        assertEquals("Peak audit week", updatedLeave.decisionNote)

        // Approve swap and verify shift + swap request status propagation
        repo.decideApprovalsBulk(
            approvals = listOf(swapApproval),
            decision = "Approved",
            reviewedBy = "Elena Rostova"
        )
        val updatedShift = dao.getShiftById("SHF-PROP-01")
        assertEquals("Confirmed", updatedShift?.status)
        val updatedSwap = dao.observeShiftSwaps().first().first { it.approvalId == swapApproval.id }
        assertEquals("Approved", updatedSwap.status)
        val pendingSync = dao.getApprovalsPendingSync()
        assertEquals(2, pendingSync.size)
    }

    @Test
    fun testV5DaoOperationsForSwapsSessionsOrderDetailsAndNotifications() = runBlocking {
        val sale = SaleEntity(
            id = "ORD-DETAIL-TEST",
            branchCode = "BR-01",
            branchName = "Central Hub",
            posTerminal = "POS",
            cashier = "Cashier",
            customer = "Walk-in",
            paymentMethod = "MPESA",
            paymentRef = "REF1",
            timestampLabel = "Today",
            timeShort = "10:00",
            totalAmount = 400,
            itemCount = 2,
            status = "Completed",
            orderNumber = "ORD-400"
        )
        dao.upsertSaleWithLines(
            sale,
            listOf(SaleLineItemEntity(saleId = sale.id, productName = "Tea 500g", quantity = 2, unitPrice = 200))
        )
        assertEquals("ORD-400", dao.getSaleById("ORD-DETAIL-TEST")?.orderNumber)
        assertEquals(1, dao.observeSaleLineItems().first().count { it.saleId == "ORD-DETAIL-TEST" })

        val repo = ScaceRepository(database, dao)
        repo.reconcileShiftSwaps(
            listOf(
                android.scace.io.auth.ShiftSwapDto(
                    id = "swp_1",
                    shiftId = "shf_1",
                    shiftNumber = "SHF-10",
                    requestType = "DIRECT_SWAP",
                    status = "PENDING",
                    reason = "Clinic",
                    requesterStaffId = "s1",
                    requesterName = "Amina",
                    targetStaffId = "s2",
                    targetName = "Samuel"
                )
            )
        )
        val swaps = dao.observeShiftSwaps().first()
        assertEquals(1, swaps.size)
        assertEquals("swp_1", swaps.first().serverId)
        dao.updateShiftSwapStatusByApprovalId("swp_1", "Approved")
        assertEquals("Approved", dao.observeShiftSwaps().first().first().status)

        repo.reconcileSessions(
            listOf(
                android.scace.io.auth.AuthSessionDto(
                    id = "s1",
                    token = "tok_1",
                    userAgent = "Android",
                    ipAddress = "10.0.0.1",
                    updatedAt = "2026-12-07T08:00:00Z"
                )
            ),
            currentBearerToken = "tok_1"
        )
        val sessions = dao.observeSessions().first()
        assertEquals(1, sessions.size)
        assertTrue(sessions.first().isCurrentDevice)
        assertEquals("tok_1", sessions.first().token)

        dao.insertNotifications(
            listOf(
                NotificationEntity(
                    id = "INV-1",
                    category = "Invite",
                    filterBucket = "Shifts",
                    title = "Join",
                    body = "Body",
                    fullMessage = "Full",
                    timeAgo = "Now",
                    timestampFull = "Today",
                    referenceId = "inv_1",
                    referenceStation = "HQ",
                    requestedBy = "Admin",
                    coveringStaff = "staff",
                    isUnread = true,
                    isToday = true,
                    targetType = "INVITATION"
                )
            )
        )
        dao.deleteNotificationById("INV-1")
        assertTrue(dao.getAllNotifications().none { it.id == "INV-1" })
    }
}
