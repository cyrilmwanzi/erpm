package android.scace.io

import android.app.Application
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.scace.io.data.local.ActiveSessionEntity
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.data.repository.ScaceRepository
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode
import android.scace.io.viewmodel.ScaceViewModel
import androidx.lifecycle.ViewModelStore
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ScaceViewModelTest {

    private val testDispatcher = UnconfinedTestDispatcher()
    private lateinit var application: Application
    private lateinit var database: ScaceDatabase
    private lateinit var repository: ScaceRepository
    private lateinit var prefsRepository: UserPreferencesRepository
    private lateinit var tokenStore: EncryptedTokenStore
    private lateinit var prefsStoreScope: kotlinx.coroutines.CoroutineScope
    private lateinit var tokenStoreScope: kotlinx.coroutines.CoroutineScope
    private lateinit var mockWebServer: MockWebServer
    private lateinit var authCoordinator: ScaceAuthCoordinator
    private lateinit var viewModelStore: ViewModelStore
    private lateinit var viewModel: ScaceViewModel

    @Before
    fun setup() {
        Dispatchers.setMain(testDispatcher)
        application = ApplicationProvider.getApplicationContext()
        database = Room.inMemoryDatabaseBuilder(application, ScaceDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        repository = ScaceRepository(database)
        val (prefsDs, prefsScope) = TestDataStores.create(application, "vm_prefs")
        prefsStoreScope = prefsScope
        prefsRepository = UserPreferencesRepository(application, prefsDs)
        val (tokenDs, tokenScope) = TestDataStores.create(application, "vm_tokens")
        tokenStoreScope = tokenScope
        tokenStore = EncryptedTokenStore(application, dataStore = tokenDs)
        mockWebServer = MockWebServer()
        mockWebServer.start()
        val baseUrl = mockWebServer.url("/").toString().trimEnd('/')
        authCoordinator = ScaceAuthCoordinator(
            api = ScaceAuthApi(apiBaseUrl = baseUrl, authBaseUrl = baseUrl),
            tokenStore = tokenStore,
            oauthClientIdProvider = { "scace-android-test-client" }
        )
        viewModelStore = ViewModelStore()
        viewModel = ScaceViewModel(application, repository, prefsRepository, authCoordinator)
        viewModelStore.put("scace_test_vm", viewModel)
    }

    @After
    fun tearDown() {
        viewModelStore.clear()
        mockWebServer.shutdown()
        Dispatchers.resetMain()
        database.close()
        prefsStoreScope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
        tokenStoreScope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
    }

    @Test
    fun testSignInWithEmailPasswordHydratesWorkspaceAndSignOut() = runBlocking {
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "token": "tok_live_123",
                  "user": { "id": "usr_01", "email": "test.lead@scace.io", "name": "Test Lead" }
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "usr_01", "email": "test.lead@scace.io", "name": "Test Lead" },
                  "activeOrganizationId": "org_nbo",
                  "organizations": [
                    { "id": "org_nbo", "name": "Central Hub", "slug": "central-hub", "role": "manager" },
                    { "id": "org_mba", "name": "Mombasa Depot", "slug": "mombasa", "role": "staff" }
                  ]
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody("""{ "passkeys": [] }""")
        )
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody("""{ "approvals": [] }""")
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)

        val prefs = withTimeout(5000) {
            prefsRepository.preferencesFlow.first {
                it.isLoggedIn && it.workEmail == "test.lead@scace.io" && it.activeOrganizationId == "org_nbo"
            }
        }
        assertTrue(prefs.isLoggedIn)
        assertEquals("test.lead@scace.io", prefs.workEmail)
        assertEquals("Central Hub", prefs.activeOrganizationName)
        assertEquals("manager", prefs.activeOrganizationRole)

        // Sign out
        viewModel.signOut()
        val signedOut = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { !it.isLoggedIn }
        }
        assertFalse(signedOut.isLoggedIn)
    }

    @Test
    fun testSwitchOrganizationUpdatesPreferences() = runBlocking {
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "token": "tok_live_org",
                  "user": { "id": "usr_02", "email": "ops@scace.io", "name": "Ops User" }
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "usr_02", "email": "ops@scace.io", "name": "Ops User" },
                  "activeOrganizationId": "org_1",
                  "organizations": [
                    { "id": "org_1", "name": "HQ Ops", "slug": "hq-ops", "role": "admin" },
                    { "id": "org_2", "name": "Westlands Store", "slug": "westlands", "role": "staff" }
                  ]
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "passkeys": [] }"""))
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "approvals": [] }"""))

        viewModel.signInWithEmailPassword("ops@scace.io", "Pass1234!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn && it.activeOrganizationId == "org_1" }
        }

        // Switch org response sequence: set-active -> /api/v1/me -> listPasskeys -> approvals
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "status": "ok" }"""))
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "usr_02", "email": "ops@scace.io", "name": "Ops User" },
                  "activeOrganizationId": "org_2",
                  "organizations": [
                    { "id": "org_1", "name": "HQ Ops", "slug": "hq-ops", "role": "admin" },
                    { "id": "org_2", "name": "Westlands Store", "slug": "westlands", "role": "staff" }
                  ]
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "passkeys": [] }"""))
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "approvals": [] }"""))

        viewModel.switchOrganization("org_2")
        val updated = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.activeOrganizationId == "org_2" }
        }
        assertEquals("Westlands Store", updated.activeOrganizationName)
        assertEquals("staff", updated.activeOrganizationRole)
        assertFalse(updated.isSupervisorMode)
    }

    @Test
    fun testSupervisorModeToggle() = runBlocking {
        viewModel.setSupervisorMode(false)
        val disabled = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { !it.isSupervisorMode }
        }
        assertFalse(disabled.isSupervisorMode)

        viewModel.setSupervisorMode(true)
        val enabled = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isSupervisorMode }
        }
        assertTrue(enabled.isSupervisorMode)
    }

    @Test
    fun testToggleClockInOutAndBreak() = runBlocking {
        val shift = ShiftEntity(
            id = "SHF-VM-01",
            title = "Morning Shift",
            dateLabel = "Today",
            dayNumber = 27,
            dayShort = "Thu",
            timeRange = "08:00 – 16:30",
            hoursLabel = "8.5h",
            station = "Line B",
            branchName = "Central Hub",
            supervisor = "Marcus Vance",
            roleLabel = "QA Lead",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 100
        )
        database.scaceDao().insertShifts(listOf(shift))

        viewModel.toggleBreak(shift)
        val breakingShift = withTimeout(5000) {
            database.scaceDao().observeShifts().first { list ->
                list.firstOrNull { it.id == "SHF-VM-01" }?.status == "On Break"
            }.first { it.id == "SHF-VM-01" }
        }
        assertEquals("On Break", breakingShift.status)

        viewModel.toggleBreak(breakingShift)
        val dutyShift = withTimeout(5000) {
            database.scaceDao().observeShifts().first { list ->
                list.firstOrNull { it.id == "SHF-VM-01" }?.status == "On Duty"
            }.first { it.id == "SHF-VM-01" }
        }
        assertEquals("On Duty", dutyShift.status)

        viewModel.toggleClockInOut(dutyShift, qrVerified = false)
        val completedShift = withTimeout(5000) {
            database.scaceDao().observeShifts().first { list ->
                list.firstOrNull { it.id == "SHF-VM-01" }?.status == "Completed"
            }.first { it.id == "SHF-VM-01" }
        }
        assertEquals("Completed", completedShift.status)
        assertFalse(completedShift.isCurrentActive)
    }

    @Test
    fun testCreateTaskAndToggleCompletion() = runBlocking {
        viewModel.createTask(
            title = "Test Calibration",
            priority = "High Priority",
            instructions = "Calibrate sensor SC-01",
            assignee = "Elena Rostova",
            stationArea = "Line B",
            linkedShiftId = "SHF-VM-01",
            dueDate = "2026-11-27",
            dueTime = "12:00 EAT",
            steps = listOf("Check tare", "Verify weight")
        )

        val task = withTimeout(5000) {
            database.scaceDao().observeTasks().first { list ->
                list.any { it.title == "Test Calibration" }
            }.first { it.title == "Test Calibration" }
        }
        assertEquals("In Progress", task.status)

        val steps = withTimeout(5000) {
            database.scaceDao().observeAllChecklistItems().first { list ->
                list.count { it.taskId == task.id } == 2
            }.filter { it.taskId == task.id }
        }
        assertEquals(2, steps.size)

        viewModel.toggleTaskCompletion(task, completed = true)
        val completedTask = withTimeout(5000) {
            database.scaceDao().observeTasks().first { list ->
                list.firstOrNull { it.id == task.id }?.status == "Completed"
            }.first { it.id == task.id }
        }
        assertEquals("Completed", completedTask.status)
    }

    @Test
    fun testDecideApproval() = runBlocking {
        val req = ApprovalRequestEntity(
            id = "APR-VM-01",
            title = "Shift Swap Request",
            subtitle = "Fri, Nov 28",
            category = "Swap",
            description = "Samuel covering Line B",
            status = "Pending"
        )
        database.scaceDao().insertApprovals(listOf(req))

        viewModel.decideApproval(req, "Approved")
        val approved = withTimeout(5000) {
            database.scaceDao().observeApprovals().first { list ->
                list.firstOrNull { it.id == "APR-VM-01" }?.status == "Approved"
            }.first { it.id == "APR-VM-01" }
        }
        assertEquals("Approved", approved.status)

        viewModel.decideApproval(approved, "Declined")
        val declined = withTimeout(5000) {
            database.scaceDao().observeApprovals().first { list ->
                list.firstOrNull { it.id == "APR-VM-01" }?.status == "Declined"
            }.first { it.id == "APR-VM-01" }
        }
        assertEquals("Declined", declined.status)
    }

    @Test
    fun testBulkApproveRejectWithNoteAndApiSync() = runBlocking {
        // Authenticate as admin first so live sync runs against MockWebServer
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{ "token": "tok_admin", "user": { "id": "usr_adm", "email": "admin@scace.io", "name": "Admin Lead" } }"""
            )
        )
        mockWebServer.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {
                  "user": { "id": "usr_adm", "email": "admin@scace.io", "name": "Admin Lead" },
                  "activeOrganizationId": "org_1",
                  "organizations": [ { "id": "org_1", "name": "Central Hub", "slug": "central", "role": "admin" } ]
                }
                """.trimIndent()
            )
        )
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "passkeys": [] }"""))
        // Initial auto-sync GET /api/v1/approvals on sign-in
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "approvals": [] }"""))

        viewModel.signInWithEmailPassword("admin@scace.io", "AdminPass!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn && it.activeOrganizationId == "org_1" }
        }

        val pendingList = listOf(
            ApprovalRequestEntity(
                id = "APR-BLK-01",
                title = "Shift Swap — Amina",
                subtitle = "SHF-8849",
                category = "Swap",
                description = "Swap coverage",
                status = "Pending"
            ),
            ApprovalRequestEntity(
                id = "APR-BLK-02",
                title = "Annual Leave — Daniel",
                subtitle = "Dec 21-23",
                category = "Leave",
                description = "Family travel",
                status = "Pending"
            ),
            ApprovalRequestEntity(
                id = "APR-BLK-03",
                title = "Already Approved Historical",
                subtitle = "Nov 01",
                category = "Leave",
                description = "Done",
                status = "Approved",
                syncState = "SYNCED"
            )
        )
        database.scaceDao().insertApprovals(pendingList)

        // Enqueue bulk decision API response
        mockWebServer.enqueue(MockResponse().setResponseCode(200).setBody("""{ "approvals": [] }"""))

        viewModel.decideApprovalsBulk(
            approvals = pendingList,
            decision = "Declined",
            note = "Year-end stocktake blackout"
        )

        val updated = withTimeout(5000) {
            database.scaceDao().observeApprovals().first { list ->
                list.firstOrNull { it.id == "APR-BLK-01" }?.status == "Declined" &&
                    list.firstOrNull { it.id == "APR-BLK-02" }?.status == "Declined" &&
                    list.firstOrNull { it.id == "APR-BLK-01" }?.syncState == "SYNCED"
            }
        }
        val b1 = updated.first { it.id == "APR-BLK-01" }
        val b2 = updated.first { it.id == "APR-BLK-02" }
        val b3 = updated.first { it.id == "APR-BLK-03" }
        assertEquals("Year-end stocktake blackout", b1.decisionNote)
        assertEquals("Admin Lead", b1.reviewedBy)
        assertEquals("Year-end stocktake blackout", b2.decisionNote)
        // Historical Approved item should NOT be overwritten by bulk operation
        assertEquals("Approved", b3.status)
    }

    @Test
    fun testNonAdminCannotApproveOrRejectRequests() = runBlocking {
        viewModel.setSupervisorMode(false)
        withTimeout(5000) {
            viewModel.canManageApprovals.first { !it }
        }

        val req = ApprovalRequestEntity(
            id = "APR-GUARD-01",
            title = "Open Shift Claim — Staff",
            subtitle = "SHF-8854",
            category = "Claim",
            description = "Claim shift",
            status = "Pending"
        )
        database.scaceDao().insertApprovals(listOf(req))

        viewModel.decideApproval(req, "Approved")
        viewModel.decideApprovalsBulk(listOf(req), "Declined", "Should not work")

        val banner = withTimeout(5000) {
            viewModel.bannerMessage.first { it != null && it.contains("Admin or supervisor permissions required") }
        }
        assertTrue(banner!!.contains("Admin or supervisor permissions required"))

        val stillPending = database.scaceDao().getApprovalById("APR-GUARD-01")
        assertEquals("Pending", stillPending?.status)
    }

    @Test
    fun testToggleBranchRegister() = runBlocking {
        val branch = BranchEntity(
            code = "BR-VM-01",
            shortCode = "BR-01",
            name = "Nairobi Branch",
            address = "Industrial Area",
            terminalsSummary = "2 Terminals",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 100000,
            activeStaffCount = 4,
            totalStaffCount = 4,
            latitude = -1.3,
            longitude = 36.8
        )
        database.scaceDao().insertBranches(listOf(branch))

        viewModel.toggleBranchRegister(branch)
        val paused = withTimeout(5000) {
            database.scaceDao().observeBranches().first { list ->
                list.firstOrNull { it.code == "BR-VM-01" }?.isPaused == true
            }.first { it.code == "BR-VM-01" }
        }
        assertTrue(paused.isPaused)
        assertEquals("Paused", paused.status)

        viewModel.toggleBranchRegister(paused)
        val resumed = withTimeout(5000) {
            database.scaceDao().observeBranches().first { list ->
                list.firstOrNull { it.code == "BR-VM-01" }?.isPaused == false
            }.first { it.code == "BR-VM-01" }
        }
        assertFalse(resumed.isPaused)
        assertEquals("Open", resumed.status)
    }

    @Test
    fun testIssueRefund() = runBlocking {
        val sale = SaleEntity(
            id = "SAL-VM-01",
            branchCode = "BR-VM-01",
            branchName = "Nairobi Branch",
            posTerminal = "POS #01",
            cashier = "Amina",
            customer = "Retail Buyer",
            paymentMethod = "M-Pesa",
            paymentRef = "REF123",
            timestampLabel = "Today",
            timeShort = "10:00",
            totalAmount = 5000,
            itemCount = 1,
            status = "Completed"
        )
        database.scaceDao().insertSales(listOf(sale))

        viewModel.issueRefund(sale)
        val refunded = withTimeout(5000) {
            database.scaceDao().observeSales().first { list ->
                list.firstOrNull { it.id == "SAL-VM-01" }?.status == "Refunded"
            }.first { it.id == "SAL-VM-01" }
        }
        assertEquals("Refunded", refunded.status)
    }

    @Test
    fun testSaveAppearanceAndSettings(): Unit = runBlocking {
        viewModel.saveAppearance(
            themeMode = ThemeMode.DARK,
            density = DisplayDensity.COMPACT,
            textSize = TextSizeOption.LARGE,
            highContrast = true,
            reduceMotion = true
        )

        val prefs = withTimeout(15000) {
            prefsRepository.preferencesFlow.first {
                it.themeMode == ThemeMode.DARK &&
                    it.displayDensity == DisplayDensity.COMPACT &&
                    it.textSize == TextSizeOption.LARGE &&
                    it.reduceMotion
            }
        }
        assertEquals(ThemeMode.DARK, prefs.themeMode)
        assertEquals(DisplayDensity.COMPACT, prefs.displayDensity)
        assertEquals(TextSizeOption.LARGE, prefs.textSize)
        assertTrue(prefs.highContrastBadges)
        assertTrue(prefs.reduceMotion)

        viewModel.saveAppearance(
            themeMode = ThemeMode.SYSTEM,
            density = DisplayDensity.COMFORTABLE,
            textSize = TextSizeOption.DEFAULT,
            highContrast = true,
            reduceMotion = false
        )
        withTimeout(15000) {
            prefsRepository.preferencesFlow.first {
                it.themeMode == ThemeMode.SYSTEM &&
                    it.displayDensity == DisplayDensity.COMFORTABLE &&
                    it.textSize == TextSizeOption.DEFAULT &&
                    !it.reduceMotion
            }
        }
    }

    @Test
    fun testRevokeSession() = runBlocking {
        val session = ActiveSessionEntity(
            id = "SES-VM-01",
            deviceName = "POS Terminal 09",
            locationAndTime = "Nairobi",
            isCurrentDevice = false,
            isRevoked = false
        )
        database.scaceDao().insertSessions(listOf(session))

        viewModel.revokeSession(session)
        val revoked = withTimeout(5000) {
            database.scaceDao().observeSessions().first { list ->
                list.firstOrNull { it.id == "SES-VM-01" }?.isRevoked == true
            }.first { it.id == "SES-VM-01" }
        }
        assertTrue(revoked.isRevoked)
    }
}
