package android.scace.io.platform

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import androidx.core.content.ContextCompat
import android.scace.io.data.local.BranchEntity
import android.scace.io.telemetry.ScaceTelemetry
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

data class GeofenceCheckResult(
    val hasPermission: Boolean,
    val nearestBranch: BranchEntity?,
    val distanceMeters: Int?,
    val message: String,
    val isVerified: Boolean,
    val latitude: Double? = null,
    val longitude: Double? = null
)

object LocationHelper {
    fun hasLocationPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    @SuppressLint("MissingPermission")
    suspend fun getCurrentCoordinates(context: Context): Pair<Double, Double>? {
        if (!hasLocationPermission(context)) return null
        val location = resolveFusedLocation(context) ?: return null
        return location.latitude to location.longitude
    }

    @SuppressLint("MissingPermission")
    suspend fun checkNearestBranch(context: Context, branches: List<BranchEntity>): GeofenceCheckResult {
        if (!hasLocationPermission(context)) {
            return GeofenceCheckResult(
                hasPermission = false,
                nearestBranch = null,
                distanceMeters = null,
                message = "Location permission required for GPS geofence check.",
                isVerified = false
            )
        }
        val location = resolveFusedLocation(context)
        if (location == null || branches.isEmpty()) {
            return GeofenceCheckResult(
                hasPermission = true,
                nearestBranch = branches.firstOrNull(),
                distanceMeters = null,
                message = "GPS signal unavailable on device; using assigned branch.",
                isVerified = location != null || branches.isEmpty(),
                latitude = location?.latitude,
                longitude = location?.longitude
            )
        }

        var closest: BranchEntity? = null
        var minMeters = Double.MAX_VALUE
        for (branch in branches) {
            val meters = haversineMeters(location.latitude, location.longitude, branch.latitude, branch.longitude)
            if (meters < minMeters) {
                minMeters = meters
                closest = branch
            }
        }

        val roundedMeters = minMeters.roundToInt()
        val distanceText = if (roundedMeters >= 1000) {
            "${String.format("%.1f", roundedMeters / 1000.0)} km"
        } else {
            "${roundedMeters} m"
        }
        val allowedRadius = closest?.geofenceRadiusMeters ?: 150
        val withinRadius = roundedMeters <= allowedRadius

        return GeofenceCheckResult(
            hasPermission = true,
            nearestBranch = closest,
            distanceMeters = roundedMeters,
            message = if (withinRadius) {
                "GPS verified near ${closest?.name ?: "Branch"} ($distanceText away)."
            } else {
                "Located $distanceText from ${closest?.name ?: "Branch"} (geofence radius ${allowedRadius}m)."
            },
            isVerified = withinRadius,
            latitude = location.latitude,
            longitude = location.longitude
        )
    }

    @SuppressLint("MissingPermission")
    private suspend fun resolveFusedLocation(context: Context): Location? = runCatching {
        val client = LocationServices.getFusedLocationProviderClient(context)
        suspendCancellableCoroutine<Location?> { cont ->
            val cts = CancellationTokenSource()
            cont.invokeOnCancellation { cts.cancel() }
            client.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cts.token)
                .addOnSuccessListener { loc ->
                    if (loc != null) {
                        cont.resume(loc)
                    } else {
                        client.lastLocation
                            .addOnSuccessListener { last -> cont.resume(last) }
                            .addOnFailureListener { error ->
                                ScaceTelemetry.captureException(error, "location_last_location_fallback")
                                cont.resume(null)
                            }
                    }
                }
                .addOnFailureListener { primaryError ->
                    ScaceTelemetry.captureException(primaryError, "location_get_current")
                    client.lastLocation
                        .addOnSuccessListener { last -> cont.resume(last) }
                        .addOnFailureListener { fallbackError ->
                            ScaceTelemetry.captureException(fallbackError, "location_last_location")
                            cont.resume(null)
                        }
                }
        }
    }.getOrNull()

    private fun haversineMeters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = 6371000.0
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2) * sin(dLat / 2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLon / 2) * sin(dLon / 2)
        val c = 2 * atan2(sqrt(a), sqrt(1 - a))
        return r * c
    }
}
