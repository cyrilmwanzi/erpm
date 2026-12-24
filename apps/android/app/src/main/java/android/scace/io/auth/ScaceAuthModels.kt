package android.scace.io.auth

import kotlinx.serialization.Serializable

@Serializable
enum class AuthMethod(val label: String) {
    PASSWORD("Scace Password"),
    EMAIL_OTP("Email OTP"),
    PASSKEY("Passkey"),
    OAUTH_PKCE("Scace SSO (OAuth2)")
}

enum class EmailOtpPurpose(val wireValue: String) {
    SIGN_IN("sign-in"),
    EMAIL_VERIFICATION("email-verification"),
    FORGET_PASSWORD("forget-password"),
    CHANGE_EMAIL("change-email")
}

@Serializable
data class ScaceUserSummary(
    val id: String,
    val email: String,
    val name: String,
    val emailVerified: Boolean = true
)

@Serializable
data class OrganizationMembership(
    val id: String,
    val name: String,
    val slug: String = "",
    val role: String = "staff"
)

@Serializable
data class StoredAuthSession(
    val authMethod: AuthMethod,
    val bearerToken: String,
    val refreshToken: String? = null,
    val expiresAtEpochMs: Long? = null,
    val activeOrganizationId: String? = null,
    val userId: String = "",
    val userEmail: String = "",
    val userName: String = "",
    val keepSignedIn: Boolean = true
)

@Serializable
data class DeviceCheckInState(
    val checkInSessionId: String,
    val checkInToken: String,
    val deviceId: String,
    val deviceName: String = "",
    val deviceCode: String = "",
    val locationId: String? = null,
    val locationName: String? = null,
    val staffId: String = "",
    val staffDisplayName: String = "",
    val employeeCode: String = "",
    val expiresAt: String = ""
)

@Serializable
data class PendingPkceState(
    val codeVerifier: String,
    val state: String,
    val redirectUri: String,
    val clientId: String,
    val createdAtEpochMs: Long = System.currentTimeMillis()
)

data class MeProfileResult(
    val user: ScaceUserSummary,
    val activeOrganizationId: String?,
    val organizations: List<OrganizationMembership>
)

sealed interface EmailSignInResult {
    data class Success(val token: String, val user: ScaceUserSummary) : EmailSignInResult
    data class EmailVerificationRequired(val message: String) : EmailSignInResult
    data class Error(val message: String, val statusCode: Int = 0) : EmailSignInResult
}

sealed interface OtpActionResult {
    data class Success(val message: String) : OtpActionResult
    data class Error(val message: String, val statusCode: Int = 0) : OtpActionResult
}

data class PasskeyOptionsResult(
    val challengeToken: String,
    val expiresInSeconds: Int,
    val rpId: String,
    val optionsJson: String
)

data class PasskeyAuthVerifyResult(
    val token: String,
    val expiresAt: String?,
    val user: ScaceUserSummary,
    val activeOrganizationId: String?,
    val organizations: List<OrganizationMembership>
)

data class ServerPasskeyRecord(
    val id: String,
    val credentialId: String,
    val name: String,
    val rpId: String,
    val authenticatorAttachment: String,
    val backedUp: Boolean,
    val createdAt: String,
    val lastUsedAt: String?
)

data class OAuthTokenResult(
    val accessToken: String,
    val refreshToken: String?,
    val tokenType: String,
    val expiresInSeconds: Long?,
    val scope: String?
)

data class AndroidPasskeyServerConfig(
    val packageName: String,
    val rpId: String,
    val rpName: String,
    val sha256Fingerprints: List<String>,
    val assetLinksUrl: String
)

@Serializable
data class RemoteApprovalDto(
    val id: String,
    val title: String,
    val subtitle: String,
    val category: String,
    val description: String,
    val status: String,
    val linkedEntityId: String = "",
    val requestedBy: String = "",
    val reviewedBy: String? = null,
    val reviewedAt: String? = null,
    val decisionNote: String? = null,
    val organizationId: String = "",
    val entityType: String = "",
    val staffId: String? = null,
    val locationId: String? = null,
    val ageMinutes: Int = 0,
    val isOverdue: Boolean = false,
    val reviewNote: String? = null,
    val locationName: String? = null,
    val locationCode: String? = null,
    val geofenceStatus: String? = null,
    val checkInDistanceMeters: Int? = null,
    val geofenceRadiusMeters: Int? = null,
    val lateMinutes: Int = 0,
    val verificationMethod: String? = null,
    val exceptionReasons: List<String> = emptyList()
)

data class StaffProfileDto(
    val id: String,
    val employeeCode: String = "",
    val displayName: String,
    val firstName: String = "",
    val lastName: String = "",
    val workEmail: String = "",
    val phone: String = "",
    val jobTitle: String = "",
    val locationId: String? = null,
    val locationName: String? = null,
    val departmentId: String? = null,
    val status: String = "ACTIVE",
    val timezone: String = "",
    val skills: List<String> = emptyList(),
    val managerStaffId: String? = null,
    val managerName: String? = null
)

data class DeviceSummaryDto(
    val id: String,
    val name: String,
    val deviceCode: String = "",
    val deviceType: String = "ANDROID",
    val status: String = "ACTIVE",
    val locationId: String? = null,
    val locationName: String? = null,
    val workCenterId: String? = null,
    val workCenterName: String? = null,
    val requireUserCheckIn: Boolean = false
)

data class ShiftAttendancePolicyDto(
    val earlyCheckInWindowMinutes: Int = 30,
    val lateCheckInCutoffMinutes: Int = 120,
    val requireScheduledShiftForClockIn: Boolean = false,
    val requireLocationMatch: Boolean = true,
    val geofenceEnforcementMode: String = "OFF",
    val defaultGeofenceRadiusMeters: Int = 150,
    val requireRegisteredDeviceCheckIn: Boolean = false,
    val requireActiveClockInForWorkItems: Boolean = false,
    val requireChecklistCompletionForReview: Boolean = true,
    val requireManagerApprovalForWorkItems: Boolean = false,
    val unclosedTimerBehavior: String = "BLOCK",
    val requireHandoverOnIncompleteShift: Boolean = true,
    val lateApprovalThresholdMinutes: Int = 15,
    val overtimeApprovalThresholdMinutes: Int = 0,
    val requireManagerApprovalForExceptions: Boolean = true,
    val approvalEscalationMinutes: Int = 240
)

data class WorkShiftDto(
    val id: String,
    val shiftNumber: String = "",
    val title: String = "",
    val staffId: String? = null,
    val staffDisplayName: String? = null,
    val supervisorName: String? = null,
    val locationId: String? = null,
    val locationName: String? = null,
    val workCenterId: String? = null,
    val workCenterName: String? = null,
    val shiftDate: String = "",
    val startAt: String = "",
    val endAt: String = "",
    val plannedWorkMinutes: Int = 480,
    val plannedBreakMinutes: Int = 30,
    val status: String = "PUBLISHED",
    val notes: String? = null
)

data class AttendanceLogDto(
    val id: String,
    val shiftId: String? = null,
    val staffId: String = "",
    val locationId: String? = null,
    val workCenterId: String? = null,
    val status: String = "CLOCKED_IN",
    val approvalStatus: String = "AUTO_APPROVED",
    val clockInAt: String = "",
    val clockOutAt: String? = null,
    val workedMinutes: Int = 0,
    val totalBreakMinutes: Int = 0,
    val lateMinutes: Int = 0,
    val earlyLeaveMinutes: Int = 0,
    val overtimeMinutes: Int = 0,
    val geofenceStatus: String? = null,
    val verificationMethod: String? = null,
    val notes: String? = null,
    val checkInLatitude: Double? = null,
    val checkInLongitude: Double? = null,
    val checkInDistanceMeters: Int? = null,
    val clockOutDistanceMeters: Int? = null,
    val locationName: String? = null,
    val reviewNote: String? = null,
    val exceptionReasons: List<String> = emptyList()
)

data class HandoverChecklistItemDto(
    val id: String,
    val label: String,
    val done: Boolean
)

data class ShiftHandoverDto(
    val id: String,
    val shiftId: String,
    val shiftNumber: String = "",
    val submittedByStaffId: String = "",
    val submittedByName: String = "",
    val targetNextShiftId: String? = null,
    val status: String = "SUBMITTED",
    val openWorkItemsCount: Int = 0,
    val carryOverWorkItemIds: List<String> = emptyList(),
    val notes: String? = null,
    val createdAt: String = ""
)

data class CheckInReadinessDto(
    val canClockIn: Boolean = true,
    val reasons: List<String> = emptyList(),
    val windowOpensAt: String? = null,
    val windowClosesAt: String? = null,
    val geofenceRequired: Boolean = false,
    val deviceCheckInRequired: Boolean = false,
    val activeDeviceSessionId: String? = null,
    val activeDeviceName: String? = null,
    val geofenceEnforcementMode: String = "OFF",
    val geofenceConfigured: Boolean = false,
    val effectiveGeofenceRadiusMeters: Int = 150,
    val targetLocation: LocationDto? = null
)

data class WorkItemChecklistDto(
    val id: String,
    val label: String,
    val done: Boolean
)

data class WorkItemTimerDto(
    val id: String,
    val workItemId: String,
    val workItemTitle: String = "",
    val workItemNumber: String = "",
    val startedAt: String = "",
    val endedAt: String? = null,
    val durationMinutes: Int = 0,
    val isRunning: Boolean = false
)

data class WorkItemDto(
    val id: String,
    val itemNumber: String = "",
    val title: String,
    val description: String = "",
    val sourceType: String = "GENERAL",
    val status: String = "TODO",
    val priority: String = "NORMAL",
    val locationId: String? = null,
    val locationName: String? = null,
    val assignedStaffId: String? = null,
    val assignedStaffName: String? = null,
    val createdByName: String? = null,
    val staffShiftId: String? = null,
    val workCenterName: String? = null,
    val dueAt: String? = null,
    val estimatedMinutes: Int = 0,
    val actualMinutes: Int = 0,
    val reworkCount: Int = 0,
    val checklist: List<WorkItemChecklistDto> = emptyList(),
    val runningTimerId: String? = null,
    val runningTimerStartedAt: String? = null,
    val photoProofUrl: String? = null,
    val supervisorNote: String? = null
)

data class ShiftWorkspaceDto(
    val staff: StaffProfileDto? = null,
    val policy: ShiftAttendancePolicyDto = ShiftAttendancePolicyDto(),
    val activeAttendance: AttendanceLogDto? = null,
    val runningTimer: WorkItemTimerDto? = null,
    val activeOrUpcomingShift: WorkShiftDto? = null,
    val checkInReadiness: CheckInReadinessDto = CheckInReadinessDto(),
    val shiftWorkItems: List<WorkItemDto> = emptyList(),
    val incomingHandovers: List<ShiftHandoverDto> = emptyList()
)

data class ShiftSwapDto(
    val id: String,
    val shiftId: String,
    val shiftNumber: String = "",
    val requestType: String = "DIRECT_SWAP",
    val requesterStaffId: String = "",
    val requesterName: String = "",
    val targetStaffId: String? = null,
    val targetName: String? = null,
    val status: String = "PENDING_APPROVAL",
    val reason: String? = null,
    val createdAt: String = ""
)

data class TimeOffDto(
    val id: String,
    val staffId: String = "",
    val staffName: String = "",
    val leaveType: String = "VACATION",
    val startDate: String = "",
    val endDate: String = "",
    val totalMinutes: Int = 0,
    val status: String = "PENDING",
    val reason: String? = null,
    val reviewNote: String? = null
)

data class LocationDto(
    val id: String,
    val code: String,
    val name: String,
    val type: String = "RETAIL_STORE",
    val status: String = "ACTIVE",
    val addressLine1: String? = null,
    val city: String? = null,
    val latitude: Double? = null,
    val longitude: Double? = null,
    val geofenceRadiusMeters: Int? = null,
    val isDefault: Boolean = false
)

data class OrderLineDto(
    val id: String = "",
    val itemId: String = "",
    val description: String = "",
    val quantity: Int = 1,
    val unitPriceCents: Int = 0
)

data class OrderDto(
    val id: String,
    val orderNumber: String = "",
    val channel: String = "POS",
    val status: String = "COMPLETED",
    val locationId: String? = null,
    val locationName: String? = null,
    val customerName: String = "",
    val paymentMethod: String = "CASH",
    val paymentRef: String = "",
    val currency: String = "KES",
    val totalCents: Int = 0,
    val itemCount: Int = 0,
    val createdAt: String = "",
    val cashierName: String = "",
    val invoiceId: String? = null,
    val lines: List<OrderLineDto> = emptyList()
)

data class ReceiptDto(
    val id: String,
    val receiptNumber: String = "",
    val orderId: String? = null,
    val orderNumber: String? = null,
    val salesInvoiceId: String? = null,
    val invoiceNumber: String? = null,
    val customerName: String? = null,
    val paymentMethod: String? = null,
    val paymentNumber: String? = null,
    val currency: String = "KES",
    val totalCents: Int = 0,
    val issuedAt: String = ""
)

data class InvoiceDto(
    val id: String,
    val invoiceNumber: String = "",
    val orderId: String? = null,
    val status: String = "ISSUED",
    val totalCents: Int = 0,
    val customerName: String = "",
    val issuedAt: String = ""
)

data class UploadedStorageObjectDto(
    val id: String,
    val filename: String = "",
    val mimeType: String = "",
    val sizeBytes: Long = 0L,
    val entityType: String = "",
    val entityId: String? = null,
    val contentUrl: String = ""
)

data class BatchApprovalDecisionInput(
    val entityType: String,
    val entityId: String,
    val decision: String,
    val note: String? = null,
    val approvedOvertimeMinutes: Int? = null,
    val targetStatus: String? = null
)

data class BatchApprovalDecisionResult(
    val totalRequested: Int = 0,
    val succeeded: Int = 0,
    val failed: Int = 0,
    val succeededIds: List<String> = emptyList(),
    val failedMessages: List<String> = emptyList()
)

data class ApprovalSyncOutcome(
    val syncedCount: Int,
    val serverAvailable: Boolean
)

sealed interface ApiCallResult<out T> {
    data class Success<T>(val data: T) : ApiCallResult<T>
    data class Unauthorized(val message: String) : ApiCallResult<Nothing>
    data class Error(
        val message: String,
        val statusCode: Int = 0,
        val errorCode: String? = null,
        val detailIds: List<String> = emptyList()
    ) : ApiCallResult<Nothing>
}

data class AuthSessionDto(
    val id: String,
    val token: String = "",
    val ipAddress: String? = null,
    val userAgent: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val expiresAt: String = ""
)

data class OrganizationOverviewDto(
    val id: String,
    val name: String,
    val slug: String = "",
    val defaultCurrency: String = "KES",
    val timezone: String = "Africa/Nairobi"
)

data class OrganizationInvitationDto(
    val id: String,
    val organizationId: String,
    val organizationName: String,
    val organizationSlug: String = "",
    val email: String = "",
    val role: String = "member",
    val status: String = "pending",
    val expiresAt: String = "",
    val inviterName: String? = null
)

data class CommunicationOutboxEventDto(
    val id: String,
    val eventType: String = "",
    val severity: String = "INFO",
    val channel: String = "IN_APP",
    val deliveryStatus: String = "PENDING",
    val title: String = "",
    val message: String = "",
    val target: String? = null,
    val createdAt: String = "",
    val acknowledgedAt: String? = null
)

data class SalesChannelSplitDto(
    val mpesaCents: Int = 0,
    val cashCents: Int = 0,
    val cardCents: Int = 0,
    val otherCents: Int = 0,
    val mpesaOrderCount: Int = 0,
    val cashOrderCount: Int = 0,
    val cardOrderCount: Int = 0
)

data class OrganizationSalesTotalsDto(
    val orderCount: Int = 0,
    val cancelledOrderCount: Int = 0,
    val branchCount: Int = 0,
    val activeBranchCount: Int = 0,
    val totalSalesCents: Int = 0,
    val paidSalesCents: Int = 0,
    val averageOrderCents: Int = 0,
    val channelSplit: SalesChannelSplitDto = SalesChannelSplitDto()
)

data class BranchSalesBreakdownDto(
    val locationId: String,
    val code: String,
    val name: String,
    val status: String = "ACTIVE",
    val orderCount: Int = 0,
    val cancelledOrderCount: Int = 0,
    val totalSalesCents: Int = 0,
    val paidSalesCents: Int = 0,
    val averageOrderCents: Int = 0,
    val channelSplit: SalesChannelSplitDto = SalesChannelSplitDto()
)

data class SalesSummaryResponseDto(
    val period: String = "today",
    val periodLabel: String = "Today",
    val from: String = "",
    val to: String = "",
    val currency: String = "KES",
    val timezone: String = "Africa/Nairobi",
    val organizationTotals: OrganizationSalesTotalsDto = OrganizationSalesTotalsDto(),
    val branches: List<BranchSalesBreakdownDto> = emptyList()
)

// ==========================================
// Staff Notifications & FCM Push DTOs
// ==========================================

data class StaffNotificationDto(
    val id: String,
    val organizationId: String = "",
    val userId: String = "",
    val staffId: String? = null,
    val category: String = "SYSTEM",
    val severity: String = "INFO",
    val title: String = "",
    val body: String = "",
    val targetType: String? = null,
    val referenceId: String? = null,
    val readAt: String? = null,
    val createdAt: String = ""
)

data class StaffNotificationPageDto(
    val items: List<StaffNotificationDto> = emptyList(),
    val unreadCount: Int = 0,
    val nextCursor: String? = null
)

data class NotificationPreferencesDto(
    val shiftsEnabled: Boolean = true,
    val tasksEnabled: Boolean = true,
    val approvalsEnabled: Boolean = true,
    val leaveEnabled: Boolean = true,
    val handoversEnabled: Boolean = true,
    val systemEnabled: Boolean = true,
    val pushEnabled: Boolean = true,
    val fcmConfigured: Boolean = false
)

// ==========================================
// Full Scheduling, Templates, Holidays & Timesheets DTOs
// ==========================================

data class ShiftTemplateDto(
    val id: String,
    val name: String,
    val code: String? = null,
    val startTime: String = "09:00",
    val endTime: String = "17:00",
    val breakMinutes: Int = 30,
    val locationId: String? = null,
    val departmentId: String? = null,
    val workCenterId: String? = null,
    val requiredSkills: List<String> = emptyList(),
    val isActive: Boolean = true
)

data class WorkScheduleDto(
    val id: String,
    val name: String,
    val timezone: String = "UTC",
    val weeklyCapacityMinutes: Int = 2400,
    val isDefault: Boolean = false
)

data class HolidayDto(
    val id: String,
    val name: String,
    val date: String = "",
    val isRecurringAnnual: Boolean = false,
    val isHalfDay: Boolean = false,
    val locationId: String? = null
)

data class ShiftConflictItemDto(
    val staffId: String,
    val displayName: String = "",
    val hasConflict: Boolean = false,
    val summary: String = ""
)

data class AttendanceExceptionDto(
    val id: String,
    val shiftId: String? = null,
    val staffId: String? = null,
    val staffName: String = "",
    val type: String = "EXCEPTION",
    val message: String = "",
    val severity: String = "WARNING"
)

data class TimesheetPeriodDto(
    val id: String,
    val name: String = "",
    val startDate: String = "",
    val endDate: String = "",
    val status: String = "OPEN",
    val totalMinutes: Int = 0,
    val entryCount: Int = 0
)

// ==========================================
// Task Comments, Dependencies & Workload DTOs
// ==========================================

data class WorkItemCommentDto(
    val id: String,
    val body: String = "",
    val authorName: String = "",
    val createdAt: String = ""
)

data class WorkItemDependencyDto(
    val id: String,
    val dependsOnWorkItemId: String,
    val dependsOnItemNumber: String = "",
    val dependsOnTitle: String = "",
    val dependsOnStatus: String = "TODO",
    val type: String = "BLOCKS"
)

data class WorkloadStaffItemDto(
    val staffId: String,
    val displayName: String,
    val roleLabel: String = "",
    val skills: List<String> = emptyList(),
    val assignedMinutes: Int = 0,
    val capacityMinutes: Int = 2400,
    val utilizationPct: Int = 0,
    val activeTaskCount: Int = 0,
    val blockedTaskCount: Int = 0
)

data class WorkloadBoardDto(
    val items: List<WorkloadStaffItemDto> = emptyList(),
    val unassignedCount: Int = 0,
    val windowDays: Int = 7
)

// ==========================================
// Read-Only Preorder & Custom Order Tracking DTOs
// ==========================================

data class PreorderAddonDto(
    val id: String = "",
    val groupCode: String = "",
    val groupName: String = "",
    val optionCode: String = "",
    val optionName: String = "",
    val quantity: Int = 1,
    val unitPriceDeltaCents: Int = 0,
    val totalPriceDeltaCents: Int = 0,
    val productionInstructions: String? = null
)

data class PreorderBatchSummaryDto(
    val id: String,
    val batchNumber: String = "",
    val orderLineId: String? = null,
    val status: String = "PLANNED",
    val plannedOutputQty: Int = 0,
    val actualOutputQty: Int = 0,
    val completedAt: String? = null
)

data class PreorderSummaryDto(
    val id: String,
    val orderNumber: String,
    val orderType: String = "PREORDER",
    val status: String = "CONFIRMED",
    val planningStatus: String = "UNPLANNED",
    val fulfillmentStatus: String? = null,
    val depositStatus: String? = null,
    val locationId: String? = null,
    val locationName: String? = null,
    val customerName: String = "Customer",
    val currency: String = "KES",
    val totalCents: Int = 0,
    val paidAmountCents: Int = 0,
    val depositRequiredCents: Int = 0,
    val itemCount: Int = 0,
    val addonCount: Int = 0,
    val scheduledTargetAt: String? = null,
    val createdAt: String = "",
    val batches: List<PreorderBatchSummaryDto> = emptyList()
) {
    val balanceDueCents: Int get() = (totalCents - paidAmountCents).coerceAtLeast(0)
}

data class PreorderTrackingLineDto(
    val id: String,
    val sku: String = "",
    val name: String = "Item",
    val isCustom: Boolean = false,
    val customizationSpecs: String? = null,
    val customNotes: String? = null,
    val quantity: Int = 1,
    val orderedBaseQty: Double = 1.0,
    val estimatedProductionMinutes: Int? = null,
    val requestedDueAt: String? = null,
    val addonsTotalCents: Int = 0,
    val addons: List<PreorderAddonDto> = emptyList()
)

data class PreorderTrackingBatchDto(
    val id: String,
    val batchNumber: String = "",
    val status: String = "PLANNED",
    val qcStatus: String = "NOT_REQUIRED",
    val plannedOutputQty: Int = 0,
    val actualOutputQty: Int = 0,
    val scheduledStartAt: String? = null,
    val scheduledEndAt: String? = null,
    val completedAt: String? = null,
    val qcReleasedAt: String? = null,
    val progressPct: Int = 0,
    val operationsCount: Int = 0,
    val completedOperationsCount: Int = 0
)

data class PreorderTrackingStaffJobDto(
    val id: String,
    val jobNumber: String = "",
    val title: String = "",
    val status: String = "OPEN",
    val targetDueAt: String? = null,
    val assignedStaffName: String? = null
)

data class PreorderTrackingFulfillmentDto(
    val id: String,
    val fulfillmentNumber: String = "",
    val type: String = "PICKUP",
    val status: String = "PENDING",
    val deliveryStage: String? = null,
    val trackingCode: String? = null,
    val depositRequiredCents: Int = 0,
    val depositStatus: String? = null,
    val scheduledFulfillmentAt: String? = null,
    val readyAt: String? = null,
    val deliveredAt: String? = null,
    val completedAt: String? = null,
    val staffJobs: List<PreorderTrackingStaffJobDto> = emptyList()
)

data class PreorderTrackingResponseDto(
    val orderId: String,
    val orderNumber: String,
    val channel: String = "POS",
    val orderType: String = "PREORDER",
    val planningStatus: String = "UNPLANNED",
    val status: String = "CONFIRMED",
    val currency: String = "KES",
    val totalCents: Int = 0,
    val paidAmountCents: Int = 0,
    val depositRequiredCents: Int = 0,
    val scheduledTargetAt: String? = null,
    val slotWindowStart: String? = null,
    val slotWindowEnd: String? = null,
    val locationName: String? = null,
    val customerName: String = "Customer",
    val lines: List<PreorderTrackingLineDto> = emptyList(),
    val totalBatches: Int = 0,
    val completedBatches: Int = 0,
    val qcHoldBatches: Int = 0,
    val overallProgressPct: Int = 0,
    val batches: List<PreorderTrackingBatchDto> = emptyList(),
    val fulfillment: PreorderTrackingFulfillmentDto? = null
) {
    val balanceDueCents: Int get() = (totalCents - paidAmountCents).coerceAtLeast(0)
}


