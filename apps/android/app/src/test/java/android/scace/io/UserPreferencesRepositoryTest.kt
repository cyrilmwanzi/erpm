package android.scace.io

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import android.scace.io.data.preferences.UserPreferences
import android.scace.io.data.preferences.UserPreferencesRepository
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode
import kotlinx.coroutines.cancel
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
class UserPreferencesRepositoryTest {

    private lateinit var context: Context
    private lateinit var repository: UserPreferencesRepository
    private lateinit var storeScope: kotlinx.coroutines.CoroutineScope

    @Before
    fun setup() {
        context = ApplicationProvider.getApplicationContext()
        val (ds, scope) = TestDataStores.create(context, "prefs_repo_test")
        storeScope = scope
        repository = UserPreferencesRepository(context, ds)
    }

    @After
    fun tearDown() {
        storeScope.cancel()
    }

    @Test
    fun testDefaultPreferencesModel() {
        val defaults = UserPreferences()
        // Default theme mode must be SYSTEM per requirements
        assertEquals(ThemeMode.SYSTEM, defaults.themeMode)
        assertEquals(DisplayDensity.COMFORTABLE, defaults.displayDensity)
        assertEquals(TextSizeOption.DEFAULT, defaults.textSize)
        assertTrue(defaults.highContrastBadges)
        assertFalse(defaults.reduceMotion)
        assertEquals("", defaults.defaultBranchCode)
        assertFalse(defaults.isSupervisorMode)
        assertEquals("", defaults.fullName)
        assertTrue(defaults.autoSwitchGeofence)
        assertEquals("en-KE", defaults.appLanguage)
        assertTrue(defaults.use24HourClock)
    }

    @Test
    fun testSetAppearance() = runBlocking {
        repository.setAppearance(
            themeMode = ThemeMode.DARK,
            density = DisplayDensity.COMPACT,
            textSize = TextSizeOption.LARGE,
            highContrast = false,
            reduceMotion = true
        )

        val updated = repository.preferencesFlow.first()
        assertEquals(ThemeMode.DARK, updated.themeMode)
        assertEquals(DisplayDensity.COMPACT, updated.displayDensity)
        assertEquals(TextSizeOption.LARGE, updated.textSize)
        assertFalse(updated.highContrastBadges)
        assertTrue(updated.reduceMotion)

        // Restore SYSTEM default cleanly
        repository.setAppearance(
            themeMode = ThemeMode.SYSTEM,
            density = DisplayDensity.COMFORTABLE,
            textSize = TextSizeOption.DEFAULT,
            highContrast = true,
            reduceMotion = false
        )
    }

    @Test
    fun testSetDefaultBranchAndGeofence() = runBlocking {
        repository.setDefaultBranch("BR-002", autoGeofence = false)
        val updated = repository.preferencesFlow.first()
        assertEquals("BR-002", updated.defaultBranchCode)
        assertFalse(updated.autoSwitchGeofence)
    }

    @Test
    fun testSetLanguageAndRegion() = runBlocking {
        repository.setLanguageRegion(
            language = "sw-KE",
            timeZone = "EAT · UTC+3 (Africa/Nairobi)",
            weekStart = "Sunday",
            use24Hour = false
        )
        val updated = repository.preferencesFlow.first()
        assertEquals("sw-KE", updated.appLanguage)
        assertEquals("Sunday", updated.weekStart)
        assertFalse(updated.use24HourClock)
    }

    @Test
    fun testSetNotificationToggles() = runBlocking {
        repository.setNotificationToggles(shifts = false, tasks = true, swaps = false)
        val updated = repository.preferencesFlow.first()
        assertFalse(updated.shiftReminders)
        assertTrue(updated.taskAssignments)
        assertFalse(updated.swapLeaveUpdates)
    }

    @Test
    fun testSetLoginAndSupervisorMode() = runBlocking {
        repository.setLoggedIn(loggedIn = true, keepSignedIn = false)
        repository.setSupervisorMode(enabled = false)

        val updated = repository.preferencesFlow.first()
        assertTrue(updated.isLoggedIn)
        assertFalse(updated.keepSignedIn)
        assertFalse(updated.isSupervisorMode)

        // Sign out
        repository.setLoggedIn(loggedIn = false, keepSignedIn = false)
        val signedOut = repository.preferencesFlow.first()
        assertFalse(signedOut.isLoggedIn)
    }

    @Test
    fun testUpdateAccountDetailsAndPin() = runBlocking {
        repository.updateAccountDetails(
            fullName = "Marcus Rostov",
            workEmail = "marcus@scace.io",
            phone = "+254 700 000 000",
            emergency = "Elena · +254 711 111 111",
            newPin = "9876"
        )

        val updated = repository.preferencesFlow.first()
        assertEquals("Marcus Rostov", updated.fullName)
        assertEquals("marcus@scace.io", updated.workEmail)
        assertEquals("+254 700 000 000", updated.phoneNumber)
        assertEquals("9876", updated.staffPin)
    }

    @Test
    fun testClearAuthenticatedUser() = runBlocking {
        repository.applyAuthenticatedUser(
            staffId = "stf_01",
            fullName = "Amara Okafor",
            workEmail = "amara@scace.io",
            organizationId = "org_01",
            organizationName = "Central Hub",
            organizationRole = "manager",
            keepSignedIn = true
        )
        repository.setDefaultBranch("BR-01", autoGeofence = true)

        val signedIn = repository.preferencesFlow.first()
        assertTrue(signedIn.isLoggedIn)
        assertEquals("org_01", signedIn.activeOrganizationId)
        assertEquals("BR-01", signedIn.defaultBranchCode)

        repository.clearAuthenticatedUser()
        val cleared = repository.preferencesFlow.first()
        assertFalse(cleared.isLoggedIn)
        assertEquals("", cleared.staffId)
        assertEquals("", cleared.fullName)
        assertEquals("", cleared.workEmail)
        assertEquals("", cleared.activeOrganizationId)
        assertEquals("", cleared.activeOrganizationName)
        assertEquals("", cleared.activeOrganizationRole)
        assertEquals("", cleared.defaultBranchCode)
        assertFalse(cleared.isSupervisorMode)
        assertEquals("KES", cleared.defaultCurrency)
    }

    @Test
    fun testApplyOrgSettingsAndClear() = runBlocking {
        repository.applyOrgSettings(currency = "ugx", timezone = "Africa/Kampala")
        val updated = repository.preferencesFlow.first()
        assertEquals("UGX", updated.defaultCurrency)
        assertEquals("Africa/Kampala", updated.timeZone)

        repository.clearAuthenticatedUser()
        val cleared = repository.preferencesFlow.first()
        assertEquals("KES", cleared.defaultCurrency)
    }
}
