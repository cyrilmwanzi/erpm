package android.scace.io.data.preferences

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.MutablePreferences
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import android.scace.io.ui.theme.DisplayDensity
import android.scace.io.ui.theme.TextSizeOption
import android.scace.io.ui.theme.ThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "scace_prefs")

data class UserPreferences(
    val themeMode: ThemeMode = ThemeMode.SYSTEM,
    val displayDensity: DisplayDensity = DisplayDensity.COMFORTABLE,
    val textSize: TextSizeOption = TextSizeOption.DEFAULT,
    val highContrastBadges: Boolean = true,
    val reduceMotion: Boolean = false,
    val defaultBranchCode: String = "",
    val autoSwitchGeofence: Boolean = true,
    val appLanguage: String = "en-KE",
    val timeZone: String = "EAT · UTC+3 (Africa/Nairobi)",
    val weekStart: String = "Monday",
    val use24HourClock: Boolean = true,
    val shiftReminders: Boolean = true,
    val taskAssignments: Boolean = true,
    val swapLeaveUpdates: Boolean = true,
    val biometricUnlock: Boolean = true,
    val isLoggedIn: Boolean = false,
    val isSupervisorMode: Boolean = false,
    val fullName: String = "",
    val staffId: String = "",
    val workEmail: String = "",
    val phoneNumber: String = "",
    val emergencyContact: String = "",
    val staffPin: String = "",
    val keepSignedIn: Boolean = true,
    val activeOrganizationId: String = "",
    val activeOrganizationName: String = "",
    val activeOrganizationRole: String = "",
    val defaultCurrency: String = "KES"
)

class UserPreferencesRepository(
    private val context: Context,
    private val dataStore: DataStore<Preferences> = context.dataStore
) {
    private val editMutex = Mutex()

    private suspend fun editPreferences(transform: (MutablePreferences) -> Unit) {
        editMutex.withLock {
            dataStore.edit(transform)
        }
    }

    private object Keys {
        val THEME_MODE = stringPreferencesKey("theme_mode")
        val DISPLAY_DENSITY = stringPreferencesKey("display_density")
        val TEXT_SIZE = stringPreferencesKey("text_size")
        val HIGH_CONTRAST_BADGES = booleanPreferencesKey("high_contrast_badges")
        val REDUCE_MOTION = booleanPreferencesKey("reduce_motion")
        val DEFAULT_BRANCH = stringPreferencesKey("default_branch")
        val AUTO_GEOFENCE = booleanPreferencesKey("auto_geofence")
        val APP_LANGUAGE = stringPreferencesKey("app_language")
        val TIME_ZONE = stringPreferencesKey("time_zone")
        val WEEK_START = stringPreferencesKey("week_start")
        val USE_24H = booleanPreferencesKey("use_24h")
        val NOTIF_SHIFTS = booleanPreferencesKey("notif_shifts")
        val NOTIF_TASKS = booleanPreferencesKey("notif_tasks")
        val NOTIF_SWAPS = booleanPreferencesKey("notif_swaps")
        val BIOMETRIC = booleanPreferencesKey("biometric")
        val IS_LOGGED_IN = booleanPreferencesKey("is_logged_in")
        val IS_SUPERVISOR = booleanPreferencesKey("is_supervisor")
        val FULL_NAME = stringPreferencesKey("full_name")
        val STAFF_ID = stringPreferencesKey("staff_id")
        val WORK_EMAIL = stringPreferencesKey("work_email")
        val PHONE = stringPreferencesKey("phone")
        val EMERGENCY = stringPreferencesKey("emergency")
        val STAFF_PIN = stringPreferencesKey("staff_pin")
        val KEEP_SIGNED_IN = booleanPreferencesKey("keep_signed_in")
        val ACTIVE_ORG_ID = stringPreferencesKey("active_org_id")
        val ACTIVE_ORG_NAME = stringPreferencesKey("active_org_name")
        val ACTIVE_ORG_ROLE = stringPreferencesKey("active_org_role")
        val DEFAULT_CURRENCY = stringPreferencesKey("default_currency")
    }

    val preferencesFlow: Flow<UserPreferences> = dataStore.data.map { p ->
        UserPreferences(
            themeMode = runCatching { ThemeMode.valueOf(p[Keys.THEME_MODE] ?: ThemeMode.SYSTEM.name) }.getOrDefault(ThemeMode.SYSTEM),
            displayDensity = runCatching { DisplayDensity.valueOf(p[Keys.DISPLAY_DENSITY] ?: DisplayDensity.COMFORTABLE.name) }.getOrDefault(DisplayDensity.COMFORTABLE),
            textSize = runCatching { TextSizeOption.valueOf(p[Keys.TEXT_SIZE] ?: TextSizeOption.DEFAULT.name) }.getOrDefault(TextSizeOption.DEFAULT),
            highContrastBadges = p[Keys.HIGH_CONTRAST_BADGES] ?: true,
            reduceMotion = p[Keys.REDUCE_MOTION] ?: false,
            defaultBranchCode = p[Keys.DEFAULT_BRANCH] ?: "",
            autoSwitchGeofence = p[Keys.AUTO_GEOFENCE] ?: true,
            appLanguage = p[Keys.APP_LANGUAGE] ?: "en-KE",
            timeZone = p[Keys.TIME_ZONE] ?: "EAT · UTC+3 (Africa/Nairobi)",
            weekStart = p[Keys.WEEK_START] ?: "Monday",
            use24HourClock = p[Keys.USE_24H] ?: true,
            shiftReminders = p[Keys.NOTIF_SHIFTS] ?: true,
            taskAssignments = p[Keys.NOTIF_TASKS] ?: true,
            swapLeaveUpdates = p[Keys.NOTIF_SWAPS] ?: true,
            biometricUnlock = p[Keys.BIOMETRIC] ?: true,
            isLoggedIn = p[Keys.IS_LOGGED_IN] ?: false,
            isSupervisorMode = p[Keys.IS_SUPERVISOR] ?: false,
            fullName = p[Keys.FULL_NAME] ?: "",
            staffId = p[Keys.STAFF_ID] ?: "",
            workEmail = p[Keys.WORK_EMAIL] ?: "",
            phoneNumber = p[Keys.PHONE] ?: "",
            emergencyContact = p[Keys.EMERGENCY] ?: "",
            staffPin = p[Keys.STAFF_PIN] ?: "",
            keepSignedIn = p[Keys.KEEP_SIGNED_IN] ?: true,
            activeOrganizationId = p[Keys.ACTIVE_ORG_ID] ?: "",
            activeOrganizationName = p[Keys.ACTIVE_ORG_NAME] ?: "",
            activeOrganizationRole = p[Keys.ACTIVE_ORG_ROLE] ?: "",
            defaultCurrency = p[Keys.DEFAULT_CURRENCY] ?: "KES"
        )
    }

    suspend fun setAppearance(
        themeMode: ThemeMode,
        density: DisplayDensity,
        textSize: TextSizeOption,
        highContrast: Boolean,
        reduceMotion: Boolean
    ) {
        editPreferences {
            it[Keys.THEME_MODE] = themeMode.name
            it[Keys.DISPLAY_DENSITY] = density.name
            it[Keys.TEXT_SIZE] = textSize.name
            it[Keys.HIGH_CONTRAST_BADGES] = highContrast
            it[Keys.REDUCE_MOTION] = reduceMotion
        }
    }

    suspend fun setDefaultBranch(branchCode: String, autoGeofence: Boolean) {
        editPreferences {
            it[Keys.DEFAULT_BRANCH] = branchCode
            it[Keys.AUTO_GEOFENCE] = autoGeofence
        }
    }

    suspend fun setLanguageRegion(language: String, timeZone: String, weekStart: String, use24Hour: Boolean) {
        editPreferences {
            it[Keys.APP_LANGUAGE] = language
            it[Keys.TIME_ZONE] = timeZone
            it[Keys.WEEK_START] = weekStart
            it[Keys.USE_24H] = use24Hour
        }
    }

    suspend fun setNotificationToggles(shifts: Boolean, tasks: Boolean, swaps: Boolean) {
        editPreferences {
            it[Keys.NOTIF_SHIFTS] = shifts
            it[Keys.NOTIF_TASKS] = tasks
            it[Keys.NOTIF_SWAPS] = swaps
        }
    }

    suspend fun setBiometric(enabled: Boolean) {
        editPreferences { it[Keys.BIOMETRIC] = enabled }
    }

    suspend fun setLoggedIn(loggedIn: Boolean, keepSignedIn: Boolean = true) {
        editPreferences {
            it[Keys.IS_LOGGED_IN] = loggedIn
            it[Keys.KEEP_SIGNED_IN] = keepSignedIn
        }
    }

    suspend fun setSupervisorMode(enabled: Boolean) {
        editPreferences { it[Keys.IS_SUPERVISOR] = enabled }
    }

    suspend fun applyOrgSettings(currency: String, timezone: String?) {
        editPreferences {
            if (currency.isNotBlank()) it[Keys.DEFAULT_CURRENCY] = currency.uppercase()
            if (!timezone.isNullOrBlank()) it[Keys.TIME_ZONE] = timezone
        }
    }

    suspend fun applyAuthenticatedUser(
        staffId: String,
        fullName: String,
        workEmail: String,
        organizationId: String?,
        organizationName: String?,
        organizationRole: String?,
        keepSignedIn: Boolean = true
    ) {
        editPreferences {
            it[Keys.IS_LOGGED_IN] = true
            it[Keys.KEEP_SIGNED_IN] = keepSignedIn
            if (staffId.isNotBlank()) it[Keys.STAFF_ID] = staffId
            if (fullName.isNotBlank()) it[Keys.FULL_NAME] = fullName
            if (workEmail.isNotBlank()) it[Keys.WORK_EMAIL] = workEmail
            if (!organizationId.isNullOrBlank()) it[Keys.ACTIVE_ORG_ID] = organizationId
            if (!organizationName.isNullOrBlank()) it[Keys.ACTIVE_ORG_NAME] = organizationName
            if (!organizationRole.isNullOrBlank()) {
                it[Keys.ACTIVE_ORG_ROLE] = organizationRole
                val privileged = organizationRole.lowercase() in setOf("owner", "admin", "manager", "supervisor")
                it[Keys.IS_SUPERVISOR] = privileged
            }
        }
    }

    suspend fun setActiveOrganization(
        organizationId: String,
        organizationName: String,
        organizationRole: String
    ) {
        editPreferences {
            it[Keys.ACTIVE_ORG_ID] = organizationId
            it[Keys.ACTIVE_ORG_NAME] = organizationName
            it[Keys.ACTIVE_ORG_ROLE] = organizationRole
            val privileged = organizationRole.lowercase() in setOf("owner", "admin", "manager", "supervisor")
            it[Keys.IS_SUPERVISOR] = privileged
        }
    }

    suspend fun updateAccountDetails(
        fullName: String,
        workEmail: String,
        phone: String,
        emergency: String,
        newPin: String?
    ) {
        editPreferences {
            it[Keys.FULL_NAME] = fullName
            it[Keys.WORK_EMAIL] = workEmail
            it[Keys.PHONE] = phone
            it[Keys.EMERGENCY] = emergency
            if (!newPin.isNullOrBlank() && newPin.length == 4) {
                it[Keys.STAFF_PIN] = newPin
            }
        }
    }

    suspend fun clearAuthenticatedUser() {
        editPreferences {
            it[Keys.IS_LOGGED_IN] = false
            it[Keys.IS_SUPERVISOR] = false
            it.remove(Keys.FULL_NAME)
            it.remove(Keys.STAFF_ID)
            it.remove(Keys.WORK_EMAIL)
            it.remove(Keys.PHONE)
            it.remove(Keys.EMERGENCY)
            it.remove(Keys.STAFF_PIN)
            it.remove(Keys.ACTIVE_ORG_ID)
            it.remove(Keys.ACTIVE_ORG_NAME)
            it.remove(Keys.ACTIVE_ORG_ROLE)
            it.remove(Keys.DEFAULT_BRANCH)
            it.remove(Keys.DEFAULT_CURRENCY)
        }
    }
}
