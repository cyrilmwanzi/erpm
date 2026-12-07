package android.scace.io

import android.app.Application
import android.scace.io.auth.EncryptedTokenStore
import android.scace.io.auth.ScaceAuthApi
import android.scace.io.auth.ScaceAuthCoordinator
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.data.repository.ScaceRepository
import android.scace.io.telemetry.AnalyticsEventRecord
import android.scace.io.telemetry.ScaceAnalytics
import android.scace.io.viewmodel.ScaceViewModel
import androidx.lifecycle.ViewModelStore
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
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
class PostHogAnalyticsTest {

    private val testDispatcher = UnconfinedTestDispatcher()
    private lateinit var application: Application
    private lateinit var database: ScaceDatabase
    private lateinit var tokenStore: EncryptedTokenStore
    private lateinit var prefsStoreScope: kotlinx.coroutines.CoroutineScope
    private lateinit var tokenStoreScope: kotlinx.coroutines.CoroutineScope
    private lateinit var mockWebServer: MockWebServer
    private lateinit var viewModelStore: ViewModelStore
    private lateinit var viewModel: ScaceViewModel
    private val capturedEvents = CopyOnWriteArrayList<AnalyticsEventRecord>()

    @Before
    fun setup() {
        Dispatchers.setMain(testDispatcher)
        application = ApplicationProvider.getApplicationContext()
        database = Room.inMemoryDatabaseBuilder(application, ScaceDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        val repository = ScaceRepository(database)
        val (prefsDs, prefsScope) = TestDataStores.create(application, "ph_prefs")
        prefsStoreScope = prefsScope
        val prefsRepository = UserPreferencesRepository(application, prefsDs)
        val (tokenDs, tokenScope) = TestDataStores.create(application, "ph_tokens")
        tokenStoreScope = tokenScope
        tokenStore = EncryptedTokenStore(application, dataStore = tokenDs)
        mockWebServer = MockWebServer()
        mockWebServer.start()
        val baseUrl = mockWebServer.url("/").toString().trimEnd('/')
        val coordinator = ScaceAuthCoordinator(
            api = ScaceAuthApi(apiBaseUrl = baseUrl, authBaseUrl = baseUrl),
            tokenStore = tokenStore
        )
        viewModelStore = ViewModelStore()
        viewModel = ScaceViewModel(application, repository, prefsRepository, coordinator)
        viewModelStore.put("posthog_test_vm", viewModel)
        capturedEvents.clear()
        ScaceAnalytics.setEventObserver { record ->
            capturedEvents.add(record)
        }
    }

    @After
    fun tearDown() {
        ScaceAnalytics.setEventObserver(null)
        viewModelStore.clear()
        mockWebServer.shutdown()
        Dispatchers.resetMain()
        database.close()
        prefsStoreScope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
        tokenStoreScope.coroutineContext[kotlinx.coroutines.Job]?.cancel()
    }

    private suspend fun waitForEvent(
        timeoutMs: Long = 5000L,
        predicate: (AnalyticsEventRecord) -> Boolean
    ) {
        withTimeout(timeoutMs) {
            while (capturedEvents.none(predicate)) {
                delay(25)
            }
        }
    }

    @Test
    fun testBuildConfigExposesPostHogFields() {
        assertNotNull(BuildConfig.POSTHOG_API_KEY)
        assertNotNull(BuildConfig.POSTHOG_HOST)
    }

    @Test
    fun testApiKeyValidationAndHostNormalization() {
        assertFalse(ScaceAnalytics.isValidApiKey(null))
        assertFalse(ScaceAnalytics.isValidApiKey(""))
        assertFalse(ScaceAnalytics.isValidApiKey("   "))
        assertFalse(ScaceAnalytics.isValidApiKey("YOUR_POSTHOG_API_KEY"))
        assertFalse(ScaceAnalytics.isValidApiKey("MY_POSTHOG_API_KEY"))
        assertFalse(ScaceAnalytics.isValidApiKey("<ph_project_token>"))
        assertFalse(ScaceAnalytics.isValidApiKey("phc_invalid key"))
        assertTrue(ScaceAnalytics.isValidApiKey("phc_1234567890abcdef"))

        assertEquals("https://us.i.posthog.com", ScaceAnalytics.normalizeHost(null))
        assertEquals("https://us.i.posthog.com", ScaceAnalytics.normalizeHost("  "))
        assertEquals("https://eu.i.posthog.com", ScaceAnalytics.normalizeHost("https://eu.i.posthog.com/"))
        assertEquals("https://analytics.scace.io", ScaceAnalytics.normalizeHost("analytics.scace.io/"))
    }

    @Test
    fun testSafeInitWithPlaceholderAndNoOpAnalyticsCalls() {
        val initialized = ScaceAnalytics.init(application, "YOUR_POSTHOG_API_KEY", "https://us.i.posthog.com")
        assertFalse(initialized)

        ScaceAnalytics.identifyUser("SC-101", "CHB-01", "Amina Ochieng", "amina@scace.io", isSupervisor = true)
        ScaceAnalytics.trackScreen("shifts", mapOf("role" to "supervisor"))
        ScaceAnalytics.trackFeature("shift_clock_in", mapOf("station" to "Line A"))
        ScaceAnalytics.flush()
        ScaceAnalytics.resetUser()

        assertTrue(capturedEvents.any { it.type == "identify" && it.name == "SC-101" })
        assertTrue(capturedEvents.any { it.type == "screen" && it.name == "shifts" })
        assertTrue(capturedEvents.any { it.type == "feature" && it.name == "shift_clock_in" })
        assertTrue(capturedEvents.any { it.type == "reset" })
    }

    @Test
    fun testViewModelActionsEmitFeatureUsageEvents(): Unit = runBlocking {
        mockWebServer.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val path = request.path.orEmpty().substringBefore('?')
                val method = request.method.orEmpty().uppercase()
                val body = when {
                    path == "/api/auth/sign-in/email" && method == "POST" ->
                        """{ "token": "tok_ph_123", "user": { "id": "usr_ph", "email": "amina@scace.io", "name": "Amina" } }"""
                    path == "/api/v1/me" ->
                        """
                        {
                          "user": { "id": "usr_ph", "email": "amina@scace.io", "name": "Amina" },
                          "activeOrganizationId": "org_ph",
                          "organizations": [
                            { "id": "org_ph", "name": "Central Hub", "slug": "central-hub", "role": "supervisor" }
                          ]
                        }
                        """.trimIndent()
                    path == "/api/v1/auth/passkeys" -> """{ "passkeys": [] }"""
                    path == "/api/v1/staff/me" -> """{ "id": "stf_ph", "displayName": "Amina", "workEmail": "amina@scace.io" }"""
                    path == "/api/v1/organizations/current" ->
                        """{ "id": "org_ph", "name": "Central Hub", "slug": "central-hub", "settings": { "defaultCurrency": "KES", "timezone": "Africa/Nairobi" } }"""
                    path == "/api/v1/work-shifts/my-workspace" ->
                        """
                        {
                          "staff": { "id": "stf_ph", "displayName": "Amina", "workEmail": "amina@scace.io" },
                          "policy": {},
                          "checkInReadiness": { "canClockIn": true, "reasons": [] },
                          "shiftWorkItems": [],
                          "incomingHandovers": []
                        }
                        """.trimIndent()
                    path == "/api/v1/work-shifts/attendance/att_ph_01/clock-out" && method == "POST" ->
                        """{ "attendance": { "id": "att_ph_01", "shiftId": "SHF-PH-01", "staffId": "stf_ph", "status": "CLOCKED_OUT", "clockInAt": "2026-12-02T08:00:00Z", "clockOutAt": "2026-12-02T16:00:00Z" } }"""
                    path == "/api/v1/work-items" && method == "POST" ->
                        """{ "id": "wi_ph_01", "itemNumber": "WI-PH-01", "title": "PostHog QA Check", "status": "TODO", "priority": "HIGH" }"""
                    path == "/api/auth/list-sessions" -> """{ "sessions": [] }"""
                    path == "/api/v1/approvals" -> """{ "approvals": [] }"""
                    path in setOf(
                        "/api/v1/staff", "/api/v1/devices", "/api/v1/locations",
                        "/api/v1/work-shifts", "/api/v1/work-shifts/swaps",
                        "/api/v1/work-shifts/handovers", "/api/v1/work-shifts/attendance",
                        "/api/v1/work-items", "/api/v1/work-items/my-queue",
                        "/api/v1/time-off/mine", "/api/v1/time-off",
                        "/api/v1/orders", "/api/v1/receipts",
                        "/api/v1/manager-approvals", "/api/v1/organizations/invitations/mine",
                        "/api/v1/communications/outbox"
                    ) -> """{ "items": [] }"""
                    else -> """{ "ok": true }"""
                }
                return MockResponse()
                    .setResponseCode(200)
                    .addHeader("Content-Type", "application/json")
                    .setBody(body)
            }
        }

        viewModel.signInWithEmailPassword("amina@scace.io", "ScacePass2026!", keepSignedIn = true)
        waitForEvent { it.type == "identify" }
        waitForEvent {
            it.type == "feature" &&
                it.name == "auth_sign_in" &&
                it.properties["method"] == "password"
        }

        val shift = ShiftEntity(
            id = "SHF-PH-01",
            title = "Morning Shift",
            dateLabel = "Today",
            dayNumber = 2,
            dayShort = "Wed",
            timeRange = "08:00 – 16:00",
            hoursLabel = "8.0h",
            station = "Line A",
            branchName = "Central Hub",
            supervisor = "Marcus Vance",
            roleLabel = "Lead",
            status = "On Duty",
            isCurrentActive = true,
            elapsedMinutes = 45,
            activeAttendanceId = "att_ph_01"
        )
        database.scaceDao().insertShifts(listOf(shift))
        viewModel.toggleClockInOut(shift, qrVerified = true)
        waitForEvent {
            it.type == "feature" &&
                it.name == "shift_clock_out" &&
                it.properties["shift_id"] == "SHF-PH-01"
        }

        viewModel.createTask(
            title = "PostHog QA Check",
            priority = "High Priority",
            instructions = "Verify cold storage",
            assignee = "Amina",
            stationArea = "Cold Room",
            linkedShiftId = "SHF-PH-01",
            dueDate = "2026-12-02",
            dueTime = "14:00 EAT",
            steps = listOf("Check seal", "Log temp")
        )
        waitForEvent {
            it.type == "feature" &&
                it.name == "task_created" &&
                it.properties["step_count"] == 2
        }

        viewModel.setSupervisorMode(true)
        waitForEvent {
            it.type == "feature" &&
                it.name == "supervisor_mode_toggled" &&
                it.properties["enabled"] == true
        }

        viewModel.signOut()
        waitForEvent { it.type == "feature" && it.name == "auth_sign_out" }
        waitForEvent { it.type == "reset" }
    }
}
