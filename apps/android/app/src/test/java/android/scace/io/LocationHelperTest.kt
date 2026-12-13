package android.scace.io

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import android.scace.io.data.local.BranchEntity
import android.scace.io.platform.LocationHelper
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class LocationHelperTest {

    private val sampleBranches = listOf(
        BranchEntity(
            code = "BR-001",
            shortCode = "BR-01",
            name = "Central Hub · Nairobi",
            address = "Enterprise Rd, Industrial Area",
            terminalsSummary = "3 POS Terminals",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 214800,
            activeStaffCount = 8,
            totalStaffCount = 9,
            latitude = -1.3032,
            longitude = 36.8355
        ),
        BranchEntity(
            code = "BR-002",
            shortCode = "BR-02",
            name = "Westlands Retail",
            address = "Ring Rd, Sarit Wing",
            terminalsSummary = "2 POS Terminals",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 132400,
            activeStaffCount = 4,
            totalStaffCount = 4,
            latitude = -1.2647,
            longitude = 36.8025
        )
    )

    @Test
    fun testCheckNearestBranchWithoutPermission() = runBlocking {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val result = LocationHelper.checkNearestBranch(context, sampleBranches)
        // In Robolectric environment without explicit grant, permission should be false
        assertFalse(result.hasPermission)
        assertFalse(result.isVerified)
        assertTrue(result.message.contains("Location permission required"))
    }

    @Test
    fun testHasLocationPermissionHelper() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val hasPerm = LocationHelper.hasLocationPermission(context)
        // Default ungranted state
        assertFalse(hasPerm)
    }

    @Test
    fun testBranchesListIntegrity() {
        assertEquals(2, sampleBranches.size)
        assertEquals("BR-001", sampleBranches[0].code)
        assertEquals("BR-002", sampleBranches[1].code)
        assertTrue(sampleBranches[0].latitude != sampleBranches[1].latitude)
        assertTrue(sampleBranches[0].hasCoordinates)

        val unconfiguredBranch = BranchEntity(
            code = "BR-003",
            shortCode = "BR-03",
            name = "New Outlet",
            address = "Pending GPS",
            terminalsSummary = "1 POS",
            status = "Open",
            isPaused = false,
            todaySalesAmount = 0,
            activeStaffCount = 0,
            totalStaffCount = 0,
            latitude = 0.0,
            longitude = 0.0
        )
        assertFalse(unconfiguredBranch.hasCoordinates)
        assertEquals(150, unconfiguredBranch.geofenceRadiusMeters)
    }
}
