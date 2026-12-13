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

enum class GeofenceEvaluationStatus {
    NO_PERMISSION,
    GPS_UNAVAILABLE,
    UNCONFIGURED,
    INSIDE,
    OUTSIDE
}

data class GeofenceCheckResult(
    val hasPermission: Boolean,
    val nearestBranch: BranchEntity?,
    val distanceMeters: Int?,
    val message: String,
    val isVerified: Boolean,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val status: GeofenceEvaluationStatus = if (isVerified) GeofenceEvaluationStatus.INSIDE else GeofenceEvaluationStatus.NO_PERMISSION,
    val allowedRadiusMeters: Int? = null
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
    suspend fun checkNearestBranch(
        context: Context,
        branches: List<BranchEntity>,
        targetLocationId: String? = null,
        defaultRadiusMeters: Int? = null
    ): GeofenceCheckResult {
        if (!hasLocationPermission(context)) {
            return GeofenceCheckResult(
                hasPermission = false,
                nearestBranch = null,
                distanceMeters = null,
                message = "Location permission required for GPS geofence check.",
                isVerified = false,
                status = GeofenceEvaluationStatus.NO_PERMISSION
            )
        }
        val targetBranch = targetLocationId?.takeIf { it.isNotBlank() }?.let { target ->
            branches.firstOrNull { it.id == target || it.code == target }
        }
        val location = resolveFusedLocation(context)
        if (location == null || branches.isEmpty()) {
            return GeofenceCheckResult(
                hasPermission = true,
                nearestBranch = targetBranch ?: branches.firstOrNull(),
                distanceMeters = null,
                message = if (branches.isEmpty()) {
                    "No branches synced yet."
                } else {
                    "GPS signal unavailable on device; check location services."
                },
                isVerified = false,
                latitude = location?.latitude,
                longitude = location?.longitude,
                status = GeofenceEvaluationStatus.GPS_UNAVAILABLE
            )
        }

        val evaluatedBranch: BranchEntity?
        if (targetBranch != null) {
            if (!targetBranch.hasCoordinates) {
                return GeofenceCheckResult(
                    hasPermission = true,
                    nearestBranch = targetBranch,
                    distanceMeters = null,
                    message = "GPS not set for ${targetBranch.name}. Ask a manager to set branch coordinates.",
                    isVerified = false,
                    latitude = location.latitude,
                    longitude = location.longitude,
                    status = GeofenceEvaluationStatus.UNCONFIGURED,
                    allowedRadiusMeters = targetBranch.geofenceRadiusMeters.takeIf { it > 0 } ?: defaultRadiusMeters ?: 150
                )
            }
            evaluatedBranch = targetBranch
        } else {
            val configured = branches.filter { it.hasCoordinates }
            if (configured.isEmpty()) {
                return GeofenceCheckResult(
                    hasPermission = true,
                    nearestBranch = branches.firstOrNull(),
                    distanceMeters = null,
                    message = "Branch GPS coordinates not set yet. Ask a manager to configure GPS in Branches.",
                    isVerified = false,
                    latitude = location.latitude,
                    longitude = location.longitude,
                    status = GeofenceEvaluationStatus.UNCONFIGURED,
                    allowedRadiusMeters = defaultRadiusMeters ?: 150
                )
            }
            var closest: BranchEntity? = null
            var minMeters = Double.MAX_VALUE
            for (branch in configured) {
                val meters = haversineMeters(location.latitude, location.longitude, branch.latitude, branch.longitude)
                if (meters < minMeters) {
                    minMeters = meters
                    closest = branch
                }
            }
            evaluatedBranch = closest
        }

        if (evaluatedBranch == null) {
            return GeofenceCheckResult(
                hasPermission = true,
                nearestBranch = null,
                distanceMeters = null,
                message = "No branch available for geofence verification.",
                isVerified = false,
                latitude = location.latitude,
                longitude = location.longitude,
                status = GeofenceEvaluationStatus.UNCONFIGURED
            )
        }

        val roundedMeters = haversineMeters(
            location.latitude,
            location.longitude,
            evaluatedBranch.latitude,
            evaluatedBranch.longitude
        ).roundToInt()
        val distanceText = if (roundedMeters >= 1000) {
            "${String.format("%.1f", roundedMeters / 1000.0)} km"
        } else {
            "${roundedMeters} m"
        }
        val allowedRadius = evaluatedBranch.geofenceRadiusMeters.takeIf { it > 0 } ?: defaultRadiusMeters ?: 150
        val withinRadius = roundedMeters <= allowedRadius

        return GeofenceCheckResult(
            hasPermission = true,
            nearestBranch = evaluatedBranch,
            distanceMeters = roundedMeters,
            message = if (withinRadius) {
                "Inside geofence · $distanceText from ${evaluatedBranch.name} (limit ${allowedRadius}m)."
            } else {
                "Outside geofence · $distanceText from ${evaluatedBranch.name} (limit ${allowedRadius}m)."
            },
            isVerified = withinRadius,
            latitude = location.latitude,
            longitude = location.longitude,
            status = if (withinRadius) GeofenceEvaluationStatus.INSIDE else GeofenceEvaluationStatus.OUTSIDE,
            allowedRadiusMeters = allowedRadius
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
