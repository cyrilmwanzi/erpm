package android.scace.io.ui.navigation

import kotlinx.serialization.Serializable

sealed interface ScaceRoute

@Serializable
data object SplashRoute : ScaceRoute

@Serializable
data object SignInRoute : ScaceRoute

@Serializable
data object HomeRoute : ScaceRoute

@Serializable
data object ShiftsRoute : ScaceRoute

@Serializable
data object ScheduleRoute : ScaceRoute

@Serializable
data object TasksRoute : ScaceRoute

@Serializable
data object SettingsRoute : ScaceRoute

@Serializable
data object ProfileRoute : ScaceRoute

@Serializable
data object NotificationsRoute : ScaceRoute

@Serializable
data class NotificationDetailRoute(val notificationId: String) : ScaceRoute

@Serializable
data class TaskDetailRoute(val taskId: String) : ScaceRoute

@Serializable
data object CreateTaskRoute : ScaceRoute

@Serializable
data class ShiftSwapRoute(val shiftId: String) : ScaceRoute

@Serializable
data object AdminHubRoute : ScaceRoute

@Serializable
data object ApprovalsRoute : ScaceRoute

@Serializable
data object BranchesRoute : ScaceRoute

@Serializable
data class BranchSalesRoute(val branchFilter: String = "ALL") : ScaceRoute

@Serializable
data class SaleDetailRoute(val saleId: String) : ScaceRoute

@Serializable
data object AccountSettingsRoute : ScaceRoute

@Serializable
data object DefaultBranchRoute : ScaceRoute

@Serializable
data object LanguageRegionRoute : ScaceRoute

@Serializable
data object AppearanceRoute : ScaceRoute

@Serializable
data object PasskeysRoute : ScaceRoute

@Serializable
data object NotificationPreferencesRoute : ScaceRoute

@Serializable
data object TeamWorkloadRoute : ScaceRoute

@Serializable
data object PreordersRoute : ScaceRoute

@Serializable
data class PreorderDetailRoute(val orderId: String) : ScaceRoute

