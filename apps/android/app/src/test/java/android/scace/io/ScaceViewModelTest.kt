package android.scace.io

import android.app.Application
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.HandoverChecklistItemDto
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.net.Uri
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.TaskEntity
import java.io.File
import org.json.JSONObject
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.data.repository.ScaceRepository
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode
import android.scace.io.viewmodel.ScaceViewModel
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.viewModelScope
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.concurrent.CopyOnWriteArrayList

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
        val viewModelJob = viewModel.viewModelScope.coroutineContext[Job]
        val prefsJob = prefsStoreScope.coroutineContext[Job]
        val tokenJob = tokenStoreScope.coroutineContext[Job]
        viewModelStore.clear()
        mockWebServer.shutdown()
        runBlocking {
            withTimeoutOrNull(5000) {
                viewModelJob?.cancelAndJoin()
                prefsJob?.cancelAndJoin()
                tokenJob?.cancelAndJoin()
            }
        }
        Dispatchers.resetMain()
        database.close()
    }

    private fun jsonResponse(body: String, code: Int = 200): MockResponse =
        MockResponse()
            .setResponseCode(code)
            .addHeader("Content-Type", "application/json")
            .setBody(body.trimIndent())

    private fun installLiveApiDispatcher(
        token: String = "tok_live_123",
        userId: String = "usr_01",
        userEmail: String = "test.lead@scace.io",
        userName: String = "Test Lead",
        initialOrgId: String = "org_nbo",
        initialOrgRole: String = "manager",
        secondaryOrgId: String = "org_mba",
        secondaryOrgName: String = "Mombasa Depot",
        secondaryOrgRole: String = "staff",
        shiftsJson: String = """{ "items": [] }""",
        workspaceJson: String = """
            {
              "staff": {
                "id": "stf_01",
                "employeeCode": "EMP-001",
                "displayName": "$userName",
                "workEmail": "$userEmail",
                "phone": "+254700000001",
                "jobTitle": "Shift Supervisor",
                "locationId": "loc_01",
                "status": "ACTIVE",
                "skills": ["QA", "POS"]
              },
              "policy": {
                "requireActiveClockInForWorkItems": true,
                "requireManagerApprovalForWorkItems": true,
                "unclosedTimerBehavior": "BLOCK",
                "requireHandoverOnIncompleteShift": true
              },
              "activeAttendance": null,
              "runningTimer": null,
              "activeOrUpcomingShift": null,
              "checkInReadiness": { "canClockIn": true, "reasons": [] },
              "shiftWorkItems": [],
              "incomingHandovers": []
            }
        """.trimIndent(),
        workItemsJson: String = """{ "items": [] }""",
        locationsJson: String = """{ "items": [] }""",
        ordersJson: String = """{ "items": [] }""",
        receiptsJson: String = """{ "items": [] }""",
        managerApprovalsJson: String = """{ "items": [] }""",
        timeOffJson: String = """{ "items": [] }""",
        staffJson: String = """{ "items": [] }""",
        devicesJson: String = """{ "items": [] }""",
        customHandler: ((path: String, method: String, request: RecordedRequest) -> MockResponse?)? = null
    ): CopyOnWriteArrayList<RecordedRequest> {
        val recorded = CopyOnWriteArrayList<RecordedRequest>()
        var currentOrgId = initialOrgId
        mockWebServer.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                recorded.add(request)
                val fullPath = request.path.orEmpty()
                val pathOnly = fullPath.substringBefore('?')
                val method = request.method.orEmpty().uppercase()

                customHandler?.invoke(pathOnly, method, request)?.let { return it }

                return when {
                    pathOnly == "/api/auth/sign-in/email" && method == "POST" ->
                        jsonResponse(
                            """
                            {
                              "token": "$token",
                              "user": { "id": "$userId", "email": "$userEmail", "name": "$userName" }
                            }
                            """
                        )

                    pathOnly == "/api/auth/organization/set-active" && method == "POST" -> {
                        val reqBody = request.body.readUtf8()
                        if (reqBody.contains(secondaryOrgId)) {
                            currentOrgId = secondaryOrgId
                        } else if (reqBody.contains(initialOrgId)) {
                            currentOrgId = initialOrgId
                        }
                        jsonResponse("""{ "status": "ok", "activeOrganizationId": "$currentOrgId" }""")
                    }

                    pathOnly == "/api/v1/me" ->
                        jsonResponse(
                            """
                            {
                              "user": { "id": "$userId", "email": "$userEmail", "name": "$userName" },
                              "activeOrganizationId": "$currentOrgId",
                              "organizations": [
                                { "id": "$initialOrgId", "name": "Central Hub", "slug": "central-hub", "role": "$initialOrgRole" },
                                { "id": "$secondaryOrgId", "name": "$secondaryOrgName", "slug": "secondary", "role": "$secondaryOrgRole" }
                              ]
                            }
                            """
                        )

                    pathOnly == "/api/v1/auth/passkeys" ->
                        jsonResponse("""{ "passkeys": [] }""")

                    pathOnly == "/api/v1/staff/me" ->
                        jsonResponse(
                            """
                            {
                              "id": "stf_01",
                              "employeeCode": "EMP-001",
                              "displayName": "$userName",
                              "workEmail": "$userEmail",
                              "phone": "+254700000001",
                              "jobTitle": "Shift Supervisor",
                              "locationId": "loc_01",
                              "status": "ACTIVE"
                            }
                            """
                        )

                    pathOnly == "/api/auth/update-user" && method == "POST" -> jsonResponse("""{ "status": true }""")
                    pathOnly == "/api/auth/change-password" && method == "POST" -> jsonResponse("""{ "status": true }""")
                    pathOnly == "/api/auth/list-sessions" && method == "GET" -> jsonResponse("""{ "sessions": [] }""")
                    pathOnly == "/api/auth/revoke-session" && method == "POST" -> jsonResponse("""{ "status": true }""")
                    pathOnly == "/api/auth/revoke-sessions" && method == "POST" -> jsonResponse("""{ "status": true }""")
                    pathOnly == "/api/v1/organizations/current" && method == "GET" ->
                        jsonResponse("""{ "id": "$currentOrgId", "name": "Central Hub", "slug": "central-hub", "settings": { "defaultCurrency": "KES", "timezone": "Africa/Nairobi" } }""")
                    pathOnly == "/api/v1/organizations/invitations/mine" && method == "GET" -> jsonResponse("""{ "items": [] }""")
                    pathOnly == "/api/v1/communications/outbox" && method == "GET" -> jsonResponse("""{ "items": [] }""")
                    pathOnly == "/api/v1/staff" -> jsonResponse(staffJson)
                    pathOnly == "/api/v1/devices" -> jsonResponse(devicesJson)
                    pathOnly == "/api/v1/locations" && method == "GET" -> jsonResponse(locationsJson)
                    pathOnly == "/api/v1/work-shifts/my-workspace" -> jsonResponse(workspaceJson)
                    pathOnly == "/api/v1/work-shifts/swaps" && method == "GET" -> jsonResponse("""{ "items": [] }""")
                    pathOnly == "/api/v1/work-shifts/handovers" && method == "GET" -> jsonResponse("""{ "items": [] }""")
                    pathOnly == "/api/v1/work-shifts/attendance" && method == "GET" -> jsonResponse("""{ "items": [] }""")
                    pathOnly == "/api/v1/work-shifts" && method == "GET" -> jsonResponse(shiftsJson)
                    pathOnly == "/api/v1/work-items" && method == "GET" -> jsonResponse(workItemsJson)
                    pathOnly == "/api/v1/work-items/my-queue" && method == "GET" -> jsonResponse(workItemsJson)
                    pathOnly == "/api/v1/time-off/mine" && method == "GET" -> jsonResponse(timeOffJson)
                    pathOnly == "/api/v1/time-off" && method == "GET" -> jsonResponse(timeOffJson)
                    pathOnly == "/api/v1/orders" && method == "GET" -> jsonResponse(ordersJson)
                    pathOnly == "/api/v1/receipts" && method == "GET" -> jsonResponse(receiptsJson)
                    pathOnly == "/api/v1/manager-approvals" && method == "GET" -> jsonResponse(managerApprovalsJson)
                    pathOnly == "/api/v1/manager-approvals/batch-decide" && method == "POST" ->
                        jsonResponse("""{ "totalRequested": 1, "succeeded": 1, "failed": 0, "results": [] }""")
                    pathOnly == "/api/v1/approvals/bulk-decision" && method == "POST" ->
                        jsonResponse("""{ "approvals": [] }""")
                    pathOnly == "/api/v1/approvals" && method == "GET" ->
                        jsonResponse("""{ "approvals": [] }""")
                    else -> jsonResponse("""{ "ok": true }""")
                }
            }
        }
        return recorded
    }

    @Test
    fun testSignInWithEmailPasswordHydratesWorkspaceAndSignOut(): Unit = runBlocking {
        installLiveApiDispatcher(
            shiftsJson = """
                {
                  "items": [
                    {
                      "id": "shf_live_01",
                      "shiftNumber": "SHF-1001",
                      "title": "Morning Production QA",
                      "staffId": "stf_01",
                      "locationId": "loc_01",
                      "shiftDate": "2026-12-06T00:00:00Z",
                      "startAt": "2026-12-06T08:00:00Z",
                      "endAt": "2026-12-06T16:30:00Z",
                      "plannedWorkMinutes": 510,
                      "status": "PUBLISHED",
                      "location": { "id": "loc_01", "name": "Central Hub" },
                      "workCenter": { "id": "wc_01", "name": "Line B" }
                    }
                  ]
                }
            """.trimIndent(),
            locationsJson = """
                {
                  "items": [
                    {
                      "id": "loc_01",
                      "code": "BR-NBO",
                      "name": "Central Hub",
                      "type": "WAREHOUSE",
                      "status": "ACTIVE",
                      "addressLine1": "Enterprise Rd",
                      "city": "Nairobi",
                      "latitude": -1.3032,
                      "longitude": 36.8355,
                      "geofenceRadiusMeters": 200,
                      "isDefault": true
                    }
                  ]
                }
            """.trimIndent(),
            ordersJson = """
                {
                  "items": [
                    {
                      "id": "ord_live_01",
                      "orderNumber": "ORD-9001",
                      "channel": "POS",
                      "status": "COMPLETED",
                      "locationId": "loc_01",
                      "currency": "KES",
                      "totalCents": 150000,
                      "paymentMethod": "MPESA",
                      "createdAt": "2026-12-06T09:15:00Z",
                      "location": { "id": "loc_01", "name": "Central Hub" },
                      "customer": { "name": "Kilimani Store" },
                      "lines": [
                        { "id": "line_1", "itemId": "itm_1", "description": "Flour 2kg", "quantity": 5, "unitPriceCents": 30000 }
                      ]
                    }
                  ]
                }
            """.trimIndent()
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

        val syncedShifts = withTimeout(5000) {
            database.scaceDao().observeShifts().first { it.isNotEmpty() }
        }
        assertEquals("shf_live_01", syncedShifts.first().id)

        val syncedBranches = withTimeout(5000) {
            database.scaceDao().observeBranches().first { it.isNotEmpty() }
        }
        assertEquals("BR-NBO", syncedBranches.first().code)

        val syncedSales = withTimeout(5000) {
            database.scaceDao().observeSales().first { it.isNotEmpty() }
        }
        assertEquals("ORD-9001", syncedSales.first().orderNumber)
        withTimeout(5000) {
            viewModel.isWorkspaceSyncing.first { !it }
        }

        // Sign out must clear preferences and cached Room tables
        viewModel.signOut()
        val signedOut = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { !it.isLoggedIn }
        }
        assertFalse(signedOut.isLoggedIn)
        assertEquals("", signedOut.workEmail)
        assertEquals(0, database.scaceDao().countShifts())
        assertTrue(database.scaceDao().observeBranches().first().isEmpty())
        assertTrue(database.scaceDao().observeSales().first().isEmpty())
    }

    @Test
    fun testSwitchOrganizationUpdatesPreferences(): Unit = runBlocking {
        installLiveApiDispatcher(
            token = "tok_live_org",
            userId = "usr_02",
            userEmail = "ops@scace.io",
            userName = "Ops User",
            initialOrgId = "org_1",
            initialOrgRole = "admin",
            secondaryOrgId = "org_2",
            secondaryOrgName = "Westlands Store",
            secondaryOrgRole = "staff"
        )

        viewModel.signInWithEmailPassword("ops@scace.io", "Pass1234!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn && it.activeOrganizationId == "org_1" }
        }

        viewModel.switchOrganization("org_2")
        val updated = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.activeOrganizationId == "org_2" }
        }
        assertEquals("Westlands Store", updated.activeOrganizationName)
        assertEquals("staff", updated.activeOrganizationRole)
        assertFalse(updated.isSupervisorMode)
        withTimeout(5000) {
            viewModel.canManageApprovals.first { !it }
        }
    }

    @Test
    fun testDeviceCheckInAttachesHeaderAndCheckOutClearsToken(): Unit = runBlocking {
        val requests = installLiveApiDispatcher(
            customHandler = { path, method, _ ->
                when {
                    path == "/api/v1/devices/check-in" && method == "POST" -> jsonResponse(
                        """
                        {
                          "checkInToken": "dev_tok_987",
                          "checkInSession": {
                            "id": "chk_01",
                            "deviceId": "dev_01",
                            "locationId": "loc_01",
                            "staffId": "stf_01",
                            "expiresAt": "2026-12-06T20:00:00Z"
                          },
                          "device": { "id": "dev_01", "name": "Counter POS #1", "deviceCode": "POS-01" },
                          "branch": { "id": "loc_01", "name": "Central Hub" },
                          "operator": { "staffId": "stf_01", "displayName": "Test Lead", "employeeCode": "EMP-001" }
                        }
                        """
                    )
                    path == "/api/v1/devices/check-out" && method == "POST" -> jsonResponse("""{ "ok": true }""")
                    else -> null
                }
            }
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn }
            viewModel.isWorkspaceSyncing.first { !it }
        }

        viewModel.checkInDevice(pin = "4321", deviceId = "dev_01")
        val checkedIn = withTimeout(5000) {
            viewModel.deviceCheckIn.first { it != null }
        }
        assertNotNull(checkedIn)
        assertEquals("dev_tok_987", checkedIn?.checkInToken)
        assertEquals("Counter POS #1", checkedIn?.deviceName)

        // Subsequent workspace calls must include X-Device-Checkin-Token header
        val hasDeviceHeader = withTimeout(5000) {
            while (!requests.any {
                    it.path?.startsWith("/api/v1/work-shifts/my-workspace") == true &&
                        it.getHeader("X-Device-Checkin-Token") == "dev_tok_987"
                }
            ) {
                delay(25)
            }
            true
        }
        assertTrue(hasDeviceHeader)

        viewModel.checkOutDevice()
        val checkedOut = withTimeout(5000) {
            viewModel.deviceCheckIn.first { it == null }
        }
        assertNull(checkedOut)
    }

    @Test
    fun testClockOutUnclosedTimerPromptsDialogThenStopsTimersAndSubmitsHandover(): Unit = runBlocking {
        var timerStopped = false
        var handoverSubmitted = false

        installLiveApiDispatcher(
            workItemsJson = """
                {
                  "items": [
                    {
                      "id": "wi_01",
                      "itemNumber": "WI-101",
                      "title": "Cold Chain Check",
                      "status": "IN_PROGRESS",
                      "priority": "HIGH",
                      "staffShiftId": "shf_01",
                      "timeEntries": [
                        { "id": "te_running_1", "startedAt": "2026-12-06T09:00:00Z", "isRunning": true }
                      ]
                    }
                  ]
                }
            """.trimIndent(),
            customHandler = { path, method, request ->
                when {
                    path == "/api/v1/work-shifts/attendance/att_01/clock-out" && method == "POST" -> {
                        val body = request.body.readUtf8()
                        if (!timerStopped) {
                            jsonResponse(
                                """
                                {
                                  "code": "UNCLOSED_WORK_ITEM_TIMERS",
                                  "message": "Stop running work item timers before clocking out.",
                                  "runningTimerIds": ["te_running_1"]
                                }
                                """,
                                code = 409
                            )
                        } else {
                            if (body.contains("handoverNotes") && body.contains("handoverChecklist")) {
                                handoverSubmitted = true
                            }
                            jsonResponse(
                                """
                                {
                                  "attendance": {
                                    "id": "att_01",
                                    "shiftId": "shf_01",
                                    "staffId": "stf_01",
                                    "status": "CLOCKED_OUT",
                                    "clockInAt": "2026-12-06T08:00:00Z",
                                    "clockOutAt": "2026-12-06T16:30:00Z"
                                  }
                                }
                                """
                            )
                        }
                    }
                    path == "/api/v1/work-items/wi_01/time-entries/te_running_1/stop" && method == "POST" -> {
                        timerStopped = true
                        jsonResponse(
                            """
                            {
                              "timeEntry": {
                                "id": "te_running_1",
                                "workItemId": "wi_01",
                                "startedAt": "2026-12-06T09:00:00Z",
                                "endedAt": "2026-12-06T16:29:00Z",
                                "durationMinutes": 449,
                                "isRunning": false
                              }
                            }
                            """
                        )
                    }
                    else -> null
                }
            }
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        withTimeout(5000) {
            viewModel.isWorkspaceSyncing.first { !it }
            database.scaceDao().observeTasks().first { list -> list.any { it.id == "wi_01" && it.runningTimerId == "te_running_1" } }
        }

        val activeShift = ShiftEntity(
            id = "shf_01",
            title = "Morning Shift",
            dateLabel = "Today",
            dayNumber = 6,
            dayShort = "Sun",
            timeRange = "08:00 – 16:30",
            hoursLabel = "8.5h",
            station = "Line B",
            branchName = "Central Hub",
            supervisor = "Manager",
            roleLabel = "Lead",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 120,
            activeAttendanceId = "att_01"
        )
        database.scaceDao().insertShifts(listOf(activeShift))

        viewModel.toggleClockInOut(activeShift, qrVerified = false)
        val dialogState = withTimeout(5000) {
            viewModel.clockOutDialogState.first { it != null }
        }
        assertNotNull(dialogState)
        assertEquals(listOf("te_running_1"), dialogState?.unclosedTimerWorkItemIds)

        viewModel.submitClockOutWithHandover(
            handoverNotes = "Sealed chillers; pallet B logged",
            handoverChecklist = listOf(HandoverChecklistItemDto("chk_1", "Sanitized Line B", true)),
            carryOverWorkItemIds = listOf("wi_01"),
            stopRunningTimersFirst = true
        )

        withTimeout(5000) {
            viewModel.clockOutDialogState.first { it == null }
        }
        assertTrue(timerStopped)
        assertTrue(handoverSubmitted)
    }

    @Test
    fun testSupervisorModeToggle(): Unit = runBlocking {
        viewModel.setSupervisorMode(true)
        val enabled = withTimeout(15000) {
            val prefs = prefsRepository.preferencesFlow.first { it.isSupervisorMode }
            viewModel.preferences.first { it.isSupervisorMode }
            prefs
        }
        assertTrue(enabled.isSupervisorMode)

        viewModel.setSupervisorMode(false)
        val disabled = withTimeout(15000) {
            val prefs = prefsRepository.preferencesFlow.first { !it.isSupervisorMode }
            viewModel.preferences.first { !it.isSupervisorMode }
            prefs
        }
        assertFalse(disabled.isSupervisorMode)
    }

    @Test
    fun testToggleClockInOutAndBreak(): Unit = runBlocking {
        var attendanceStatus = "CLOCKED_IN"
        var shiftStatus = "PUBLISHED"
        fun shiftPayload(): String =
            """
            {
              "id": "SHF-VM-01",
              "shiftNumber": "SHF-VM-01",
              "title": "Morning Shift",
              "staffId": "stf_01",
              "locationId": "loc_01",
              "shiftDate": "2026-12-06T00:00:00Z",
              "startAt": "2026-12-06T08:00:00Z",
              "endAt": "2026-12-06T16:30:00Z",
              "plannedWorkMinutes": 510,
              "status": "$shiftStatus",
              "location": { "id": "loc_01", "name": "Central Hub" },
              "workCenter": { "id": "wc_01", "name": "Line B" }
            }
            """.trimIndent()

        installLiveApiDispatcher(
            customHandler = { path, method, request ->
                when {
                    path == "/api/v1/work-shifts" && method == "GET" ->
                        jsonResponse("""{ "items": [${shiftPayload()}] }""")
                    path == "/api/v1/work-shifts/my-workspace" && method == "GET" -> {
                        val activeAtt = if (attendanceStatus == "CLOCKED_OUT") {
                            "null"
                        } else {
                            """
                            {
                              "id": "att_vm_01",
                              "shiftId": "SHF-VM-01",
                              "staffId": "stf_01",
                              "status": "$attendanceStatus",
                              "clockInAt": "2026-12-06T08:00:00Z"
                            }
                            """.trimIndent()
                        }
                        jsonResponse(
                            """
                            {
                              "staff": { "id": "stf_01", "displayName": "Test Lead", "workEmail": "test.lead@scace.io" },
                              "policy": { "requireHandoverOnIncompleteShift": false },
                              "activeAttendance": $activeAtt,
                              "activeOrUpcomingShift": ${shiftPayload()},
                              "checkInReadiness": { "canClockIn": true, "reasons": [] },
                              "shiftWorkItems": [],
                              "incomingHandovers": []
                            }
                            """
                        )
                    }
                    path == "/api/v1/work-shifts/attendance/att_vm_01/break" && method == "POST" -> {
                        val body = request.body.readUtf8()
                        attendanceStatus = if (body.contains("START")) "ON_BREAK" else "CLOCKED_IN"
                        jsonResponse(
                            """
                            {
                              "attendance": {
                                "id": "att_vm_01",
                                "shiftId": "SHF-VM-01",
                                "staffId": "stf_01",
                                "status": "$attendanceStatus",
                                "clockInAt": "2026-12-06T08:00:00Z"
                              }
                            }
                            """
                        )
                    }
                    path == "/api/v1/work-shifts/attendance/att_vm_01/clock-out" && method == "POST" -> {
                        attendanceStatus = "CLOCKED_OUT"
                        shiftStatus = "COMPLETED"
                        jsonResponse(
                            """
                            {
                              "attendance": {
                                "id": "att_vm_01",
                                "shiftId": "SHF-VM-01",
                                "staffId": "stf_01",
                                "status": "CLOCKED_OUT",
                                "clockInAt": "2026-12-06T08:00:00Z",
                                "clockOutAt": "2026-12-06T16:30:00Z"
                              }
                            }
                            """
                        )
                    }
                    else -> null
                }
            }
        )
        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        val initialShift = withTimeout(5000) {
            database.scaceDao().observeShifts().first { list ->
                list.firstOrNull { it.id == "SHF-VM-01" }?.status == "On Duty"
            }.first { it.id == "SHF-VM-01" }
        }

        viewModel.toggleBreak(initialShift)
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
    fun testCreateTaskAndToggleCompletion(): Unit = runBlocking {
        var created = false
        var itemStatus = "TODO"
        fun workItemPayload(): String =
            """
            {
              "id": "wi_srv_01",
              "itemNumber": "WI-700",
              "title": "Test Calibration",
              "description": "Calibrate sensor SC-01",
              "priority": "HIGH",
              "status": "$itemStatus",
              "staffShiftId": "SHF-VM-01",
              "assignedStaffName": "Amara Okafor",
              "workCenterName": "Line B",
              "checklist": [
                { "id": "s1", "label": "Check tare", "done": false },
                { "id": "s2", "label": "Verify weight", "done": false }
              ]
            }
            """.trimIndent()

        installLiveApiDispatcher(
            workspaceJson = """
                {
                  "staff": { "id": "stf_01", "displayName": "Test Lead", "workEmail": "test.lead@scace.io" },
                  "policy": {
                    "requireActiveClockInForWorkItems": false,
                    "requireManagerApprovalForWorkItems": false,
                    "unclosedTimerBehavior": "BLOCK",
                    "requireHandoverOnIncompleteShift": true
                  },
                  "checkInReadiness": { "canClockIn": true, "reasons": [] },
                  "shiftWorkItems": [],
                  "incomingHandovers": []
                }
            """.trimIndent(),
            customHandler = { path, method, _ ->
                when {
                    path == "/api/v1/work-items" && method == "POST" -> {
                        created = true
                        jsonResponse(workItemPayload())
                    }
                    path == "/api/v1/work-items" && method == "GET" -> {
                        val items = if (created) workItemPayload() else ""
                        jsonResponse("""{ "items": [$items] }""")
                    }
                    path == "/api/v1/work-items/wi_srv_01/status" && method == "PATCH" -> {
                        itemStatus = "DONE"
                        jsonResponse(workItemPayload())
                    }
                    else -> null
                }
            }
        )
        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn }
            viewModel.isWorkspaceSyncing.first { !it }
        }

        viewModel.createTask(
            title = "Test Calibration",
            priority = "High Priority",
            instructions = "Calibrate sensor SC-01",
            assignee = "Amara Okafor",
            stationArea = "Line B",
            linkedShiftId = "SHF-VM-01",
            dueDate = "2026-11-27",
            dueTime = "12:00 EAT",
            steps = listOf("Check tare", "Verify weight")
        )

        val task = withTimeout(5000) {
            database.scaceDao().observeTasks().first { list ->
                list.any { it.id == "wi_srv_01" && it.title == "Test Calibration" }
            }.first { it.id == "wi_srv_01" }
        }
        assertEquals("Open", task.status)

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
    fun testDecideApproval(): Unit = runBlocking {
        installLiveApiDispatcher(
            customHandler = { path, method, request ->
                if (path == "/api/v1/manager-approvals/batch-decide" && method == "POST") {
                    val body = request.body.readUtf8()
                    val dec = if (body.contains("REJECT")) "REJECT" else "APPROVE"
                    jsonResponse(
                        """
                        {
                          "totalRequested": 1,
                          "succeeded": 1,
                          "failed": 0,
                          "results": [
                            { "entityType": "SHIFT_SWAP", "entityId": "APR-VM-01", "decision": "$dec", "ok": true }
                          ]
                        }
                        """
                    )
                } else null
            }
        )
        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn }
            viewModel.canManageApprovals.first { it }
            viewModel.isWorkspaceSyncing.first { !it }
            viewModel.isApprovalsSyncing.first { !it }
        }

        val req = ApprovalRequestEntity(
            id = "APR-VM-01",
            title = "Shift Swap Request",
            subtitle = "Fri, Nov 28",
            category = "Swap",
            description = "Samuel covering Line B",
            status = "Pending",
            entityType = "SHIFT_SWAP",
            linkedEntityId = "APR-VM-01"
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
    fun testBulkApproveRejectWithNoteAndApiSync(): Unit = runBlocking {
        var bulkBodyCaptured = ""
        installLiveApiDispatcher(
            userId = "usr_adm",
            userEmail = "admin@scace.io",
            userName = "Admin Lead",
            initialOrgId = "org_1",
            initialOrgRole = "admin",
            customHandler = { path, method, request ->
                if (path == "/api/v1/manager-approvals/batch-decide" && method == "POST") {
                    bulkBodyCaptured = request.body.readUtf8()
                    jsonResponse(
                        """
                        {
                          "totalRequested": 2,
                          "succeeded": 2,
                          "failed": 0,
                          "results": [
                            { "entityType": "SHIFT_SWAP", "entityId": "APR-BLK-01", "decision": "REJECT", "ok": true },
                            { "entityType": "ATTENDANCE_APPROVAL", "entityId": "APR-BLK-02", "decision": "REJECT", "ok": true }
                          ]
                        }
                        """
                    )
                } else null
            }
        )

        viewModel.setSupervisorMode(true)
        viewModel.signInWithEmailPassword("admin@scace.io", "AdminPass!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn && it.activeOrganizationId == "org_1" }
            viewModel.isWorkspaceSyncing.first { !it }
            viewModel.isApprovalsSyncing.first { !it }
        }

        val pendingList = listOf(
            ApprovalRequestEntity(
                id = "APR-BLK-01",
                title = "Shift Swap — Amina",
                subtitle = "SHF-8849",
                category = "Swap",
                description = "Swap coverage",
                status = "Pending",
                entityType = "SHIFT_SWAP",
                linkedEntityId = "SHF-8849"
            ),
            ApprovalRequestEntity(
                id = "APR-BLK-02",
                title = "Overtime Attendance — Daniel",
                subtitle = "30m OT",
                category = "Attendance",
                description = "Late closeout",
                status = "Pending",
                entityType = "ATTENDANCE_APPROVAL",
                linkedEntityId = "APR-BLK-02"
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
        assertEquals("Approved", b3.status)
        assertTrue(bulkBodyCaptured.contains("\"entityId\":\"APR-BLK-01\""))
        assertTrue(bulkBodyCaptured.contains("\"entityType\":\"SHIFT_SWAP\""))
    }

    @Test
    fun testNonAdminCannotApproveOrRejectRequests(): Unit = runBlocking {
        installLiveApiDispatcher(
            userId = "usr_staff",
            userEmail = "staff@scace.io",
            userName = "Staff Member",
            initialOrgId = "org_1",
            initialOrgRole = "staff"
        )
        viewModel.signInWithEmailPassword("staff@scace.io", "StaffPass!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn && it.activeOrganizationRole == "staff" }
            viewModel.isWorkspaceSyncing.first { !it }
            viewModel.isApprovalsSyncing.first { !it }
        }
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
    fun testToggleBranchRegisterSyncsLocationPatch(): Unit = runBlocking {
        var patchedBody = ""
        installLiveApiDispatcher(
            locationsJson = """
                {
                  "items": [
                    {
                      "id": "loc_vm_01",
                      "code": "BR-VM-01",
                      "name": "Nairobi Branch",
                      "type": "RETAIL_STORE",
                      "status": "ACTIVE",
                      "addressLine1": "Industrial Area",
                      "city": "Nairobi",
                      "latitude": -1.3,
                      "longitude": 36.8
                    }
                  ]
                }
            """.trimIndent(),
            customHandler = { path, method, request ->
                if (path == "/api/v1/locations/loc_vm_01" && method == "PATCH") {
                    patchedBody = request.body.readUtf8()
                    val statusVal = if (patchedBody.contains("INACTIVE")) "INACTIVE" else "ACTIVE"
                    jsonResponse(
                        """
                        {
                          "id": "loc_vm_01",
                          "code": "BR-VM-01",
                          "name": "Nairobi Branch",
                          "status": "$statusVal"
                        }
                        """
                    )
                } else null
            }
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        val branch = withTimeout(5000) {
            viewModel.isWorkspaceSyncing.first { !it }
            database.scaceDao().observeBranches().first { list ->
                list.any { it.id == "loc_vm_01" }
            }.first { it.id == "loc_vm_01" }
        }

        viewModel.toggleBranchRegister(branch)
        val paused = withTimeout(5000) {
            database.scaceDao().observeBranches().first { list ->
                list.firstOrNull { it.code == "BR-VM-01" }?.isPaused == true
            }.first { it.code == "BR-VM-01" }
        }
        assertTrue(paused.isPaused)
        assertEquals("Paused", paused.status)
        assertTrue(patchedBody.contains("INACTIVE"))

        viewModel.toggleBranchRegister(paused)
        val resumed = withTimeout(5000) {
            database.scaceDao().observeBranches().first { list ->
                list.firstOrNull { it.code == "BR-VM-01" }?.isPaused == false
            }.first { it.code == "BR-VM-01" }
        }
        assertFalse(resumed.isPaused)
        assertEquals("Open", resumed.status)
        assertTrue(patchedBody.contains("ACTIVE"))
    }

    @Test
    fun testIssueRefundCallsCancelOrderAndUpdatesCache(): Unit = runBlocking {
        var cancelCalled = false
        installLiveApiDispatcher(
            ordersJson = """
                {
                  "items": [
                    {
                      "id": "ord_vm_01",
                      "orderNumber": "ORD-VM-01",
                      "channel": "POS",
                      "status": "COMPLETED",
                      "locationId": "BR-VM-01",
                      "currency": "KES",
                      "totalCents": 500000,
                      "itemCount": 1
                    }
                  ]
                }
            """.trimIndent(),
            customHandler = { path, method, _ ->
                if (path == "/api/v1/orders/ord_vm_01/cancel" && method == "POST") {
                    cancelCalled = true
                    jsonResponse("""{ "id": "ord_vm_01", "status": "CANCELLED" }""")
                } else null
            }
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        val sale = withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn }
            viewModel.isWorkspaceSyncing.first { !it }
            database.scaceDao().observeSales().first { list ->
                list.any { it.id == "ord_vm_01" }
            }.first { it.id == "ord_vm_01" }
        }

        viewModel.issueRefund(sale)
        val refunded = withTimeout(5000) {
            database.scaceDao().observeSales().first { list ->
                list.firstOrNull { it.id == "ord_vm_01" }?.status == "Refunded"
            }.first { it.id == "ord_vm_01" }
        }
        assertEquals("Refunded", refunded.status)
        assertTrue(cancelCalled)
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
    fun testRevokeSession(): Unit = runBlocking {
        var revoked = false
        var revokedTokenSent = ""
        installLiveApiDispatcher(
            customHandler = { path, method, request ->
                when {
                    path == "/api/auth/revoke-session" && method == "POST" -> {
                        revoked = true
                        revokedTokenSent = request.body.readUtf8()
                        jsonResponse("""{ "status": true }""")
                    }
                    path == "/api/auth/list-sessions" && method == "GET" -> {
                        val otherList = if (revoked) "" else """, { "id": "SES-VM-01", "token": "tok_pos_09", "userAgent": "POS Terminal 09", "ipAddress": "Nairobi", "updatedAt": "2026-12-07T08:00:00Z" }"""
                        jsonResponse(
                            """
                            {
                              "sessions": [
                                { "id": "SES-CUR", "token": "tok_live_123", "userAgent": "This Phone", "ipAddress": "Nairobi", "updatedAt": "2026-12-07T09:00:00Z" }$otherList
                              ]
                            }
                            """
                        )
                    }
                    else -> null
                }
            }
        )
        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        val session = withTimeout(5000) {
            viewModel.isWorkspaceSyncing.first { !it }
            database.scaceDao().observeSessions().first { list ->
                list.any { it.id == "SES-VM-01" }
            }.first { it.id == "SES-VM-01" }
        }

        viewModel.revokeSession(session)
        withTimeout(5000) {
            database.scaceDao().observeSessions().first { list ->
                list.none { it.id == "SES-VM-01" }
            }
        }
        assertTrue(revoked)
        assertTrue(revokedTokenSent.contains("tok_pos_09"))
    }

    @Test
    fun testSwapResponseOrderDetailHydrationPasswordChangeAndUnauthGuard(): Unit = runBlocking {
        // 1. Verify unauthenticated mutation guard blocks local changes
        viewModel.createTask(
            title = "Should Not Persist",
            priority = "Normal",
            instructions = "Offline attempt",
            assignee = "Nobody",
            stationArea = "Line A",
            linkedShiftId = "",
            dueDate = "",
            dueTime = "",
            steps = emptyList()
        )
        val guardBanner = withTimeout(5000) {
            viewModel.bannerMessage.first { it == "Sign in to Scace to perform this action." }
        }
        assertEquals("Sign in to Scace to perform this action.", guardBanner)
        assertTrue(database.scaceDao().observeTasks().first().none { it.title == "Should Not Persist" })

        // 2. Sign in and test swap response, order detail hydration, and password change
        var swapAccepted = false
        var passwordChanged = false
        installLiveApiDispatcher(
            customHandler = { path, method, request ->
                when {
                    path == "/api/v1/work-shifts/swaps/swp_live_1/respond" && method == "POST" -> {
                        swapAccepted = request.body.readUtf8().contains("\"accept\":true")
                        jsonResponse("""{ "swapRequest": { "id": "swp_live_1", "shiftId": "shf_1", "requestType": "DIRECT_SWAP", "status": "ACCEPTED" } }""")
                    }
                    path == "/api/v1/orders/ord_detail_1" && method == "GET" -> jsonResponse(
                        """
                        {
                          "id": "ord_detail_1",
                          "orderNumber": "ORD-DETAIL-1",
                          "channel": "POS",
                          "status": "COMPLETED",
                          "currency": "KES",
                          "totalCents": 45000,
                          "lines": [
                            { "id": "li_1", "itemId": "itm_1", "description": "Sugar 2kg", "quantity": 2, "unitPriceCents": 22500 }
                          ]
                        }
                        """
                    )
                    path == "/api/auth/change-password" && method == "POST" -> {
                        passwordChanged = request.body.readUtf8().contains("NewPass22!")
                        jsonResponse("""{ "status": true }""")
                    }
                    else -> null
                }
            }
        )

        viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
        withTimeout(5000) {
            prefsRepository.preferencesFlow.first { it.isLoggedIn }
            viewModel.isWorkspaceSyncing.first { !it }
        }

        viewModel.respondToShiftSwap("swp_live_1", accept = true)
        withTimeout(5000) {
            viewModel.bannerMessage.first { it?.contains("accepted", ignoreCase = true) == true }
        }
        assertTrue(swapAccepted)

        viewModel.loadOrderDetail("ord_detail_1")
        val lines = withTimeout(5000) {
            database.scaceDao().observeSaleLineItems().first { list ->
                list.any { it.saleId == "ord_detail_1" && it.productName == "Sugar 2kg" }
            }
        }
        assertEquals(1, lines.count { it.saleId == "ord_detail_1" })

        val callbackInvoked = CompletableDeferred<Boolean>()
        viewModel.changeAccountPassword("OldPass1!", "NewPass22!", revokeOtherSessions = true) {
            callbackInvoked.complete(true)
        }
        withTimeout(5000) {
            viewModel.bannerMessage.first { it == "Password updated successfully." }
            assertTrue(callbackInvoked.await())
        }
        assertTrue(passwordChanged)
    }

    @Test
    fun testAndroidContractsForClockInWorkItemsProofAndTransferApproval(): Unit = runBlocking {
        var clockInBody = ""
        var createTaskBody = ""
        var reviewItemApproveBody = ""
        var reviewItemRejectBody = ""
        var proofPatchBody = ""

        val proofTempFile = File(application.cacheDir, "qa_proof_test.jpg").apply {
            writeBytes(byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xE0.toByte()))
        }

        try {
            installLiveApiDispatcher(
                managerApprovalsJson = """
                    {
                      "items": [
                        {
                          "entityType": "TRANSFER_REQUEST",
                          "entityId": "trf_01",
                          "title": "Stock Transfer #TRF-01",
                          "staffDisplay": "Amina",
                          "details": { "locationCode": "BR-NBO", "reason": "Restock Westlands" }
                        }
                      ]
                    }
                """.trimIndent(),
                customHandler = { path, method, request ->
                    when {
                        path == "/api/v1/work-shifts/attendance/clock-in" && method == "POST" -> {
                            clockInBody = request.body.readUtf8()
                            jsonResponse("""{ "attendance": { "id": "att_self_1", "shiftId": "shf_self", "staffId": "stf_01", "status": "CLOCKED_IN" } }""")
                        }
                        path == "/api/v1/work-items" && method == "POST" -> {
                            createTaskBody = request.body.readUtf8()
                            jsonResponse("""{ "id": "wi_norm_1", "itemNumber": "WI-801", "title": "Shelf Audit", "priority": "NORMAL", "status": "TODO" }""")
                        }
                        path == "/api/v1/work-items/wi_norm_1/review" && method == "POST" -> {
                            val body = request.body.readUtf8()
                            if (body.contains("APPROVE")) reviewItemApproveBody = body else reviewItemRejectBody = body
                            jsonResponse("""{ "id": "wi_norm_1", "itemNumber": "WI-801", "title": "Shelf Audit", "priority": "NORMAL", "status": "IN_PROGRESS" }""")
                        }
                        path == "/api/v1/storage/objects" && method == "POST" -> {
                            jsonResponse("""{ "id": "att_obj_1", "filename": "qa_proof_test.jpg", "mimeType": "image/jpeg", "sizeBytes": 4, "contentUrl": "/api/v1/storage/objects/att_obj_1/content" }""")
                        }
                        path == "/api/v1/work-items/wi_norm_1" && method == "PATCH" -> {
                            proofPatchBody = request.body.readUtf8()
                            jsonResponse("""{ "id": "wi_norm_1", "itemNumber": "WI-801", "title": "Shelf Audit", "priority": "NORMAL", "status": "IN_PROGRESS", "photoProofUrl": "/api/v1/storage/objects/att_obj_1/content" }""")
                        }
                        else -> null
                    }
                }
            )

            viewModel.signInWithEmailPassword("test.lead@scace.io", "ScacePass2026!", keepSignedIn = true)
            withTimeout(5000) {
                prefsRepository.preferencesFlow.first { it.isLoggedIn }
                viewModel.isWorkspaceSyncing.first { !it }
                viewModel.isApprovalsSyncing.first { !it }
            }

            // Verify TRANSFER_REQUEST is hydrated with category "Transfer"
            val approvals = withTimeout(5000) {
                database.scaceDao().observeApprovals().first { list -> list.any { it.id == "trf_01" } }
            }
            assertEquals("Transfer", approvals.first { it.id == "trf_01" }.category)

            // Verify clock-in sends valid ShiftVerificationMethod ("KIOSK_BADGE" when qrVerified, "SELF" otherwise)
            val pendingShift = ShiftEntity(
                id = "shf_self",
                title = "Evening Shift",
                dateLabel = "Today",
                dayNumber = 7,
                dayShort = "Mon",
                timeRange = "14:00 – 22:00",
                hoursLabel = "8h",
                station = "Line A",
                branchName = "Central Hub",
                supervisor = "Manager",
                roleLabel = "Operator",
                status = "Upcoming",
                isCurrentActive = false
            )
            viewModel.toggleClockInOut(pendingShift, qrVerified = true)
            withTimeout(5000) {
                viewModel.bannerMessage.first { it == "QR & GPS verified clock-in for Evening Shift." }
            }
            assertTrue("Expected clockInBody to contain shiftId shf_self", clockInBody.contains("shf_self"))
            assertTrue("Expected clockInBody to contain verificationMethod KIOSK_BADGE", clockInBody.contains("KIOSK_BADGE"))

            // Verify createTask maps "Normal" UI priority to "NORMAL" wire enum
            viewModel.createTask(
                title = "Shelf Audit",
                priority = "Normal",
                instructions = "Check seals",
                assignee = "Test Lead",
                stationArea = "Line A",
                linkedShiftId = "shf_self",
                dueDate = "2026-12-08",
                dueTime = "17:00",
                steps = emptyList()
            )
            withTimeout(5000) {
                viewModel.bannerMessage.first { it == "Task \"Shelf Audit\" created." }
            }
            assertTrue("Expected createTaskBody to contain priority NORMAL", createTaskBody.contains("NORMAL"))

            // Verify reviewWorkItem sends APPROVE and REJECT with targetStatus IN_PROGRESS
            val task = TaskEntity(
                id = "wi_norm_1",
                title = "Shelf Audit",
                description = "Check seals",
                priority = "Medium",
                dueTime = "17:00",
                dueDate = "2026-12-08",
                stationArea = "Line A",
                assignedBy = "Manager",
                assignee = "Test Lead",
                linkedShiftId = "shf_self",
                supervisorNote = "",
                status = "In Review",
                isDueToday = true,
                itemNumber = "WI-801"
            )
            database.scaceDao().insertTasks(listOf(task))

            viewModel.reviewWorkItem(task, approve = true, note = "Verified")
            withTimeout(5000) {
                viewModel.bannerMessage.first { it == "WI-801 approved." }
            }
            assertTrue("Expected reviewItemApproveBody to contain decision APPROVE", reviewItemApproveBody.contains("APPROVE"))

            viewModel.reviewWorkItem(task, approve = false, note = "Retake photo")
            withTimeout(5000) {
                viewModel.bannerMessage.first { it == "WI-801 returned for rework." }
            }
            assertTrue("Expected reviewItemRejectBody to contain decision REJECT", reviewItemRejectBody.contains("REJECT"))
            assertTrue("Expected reviewItemRejectBody to contain targetStatus IN_PROGRESS", reviewItemRejectBody.contains("IN_PROGRESS"))

            // Verify attachTaskProof uploads storage object and persists metadata.photoProofUrl via PATCH
            viewModel.attachTaskProof(task, Uri.fromFile(proofTempFile))
            withTimeout(5000) {
                viewModel.bannerMessage.first { it == "QA photo proof uploaded for WI-801." }
            }
            assertTrue("Expected photoProofUrl in patch body", proofPatchBody.contains("photoProofUrl"))
            val patchMeta = JSONObject(proofPatchBody).optJSONObject("metadata")
            val patchUrl = patchMeta?.optString("photoProofUrl").orEmpty()
            assertTrue("Expected photoProofUrl to point to att_obj_1 content", patchUrl.contains("att_obj_1"))
        } finally {
            proofTempFile.delete()
        }
    }
}
