package android.scace.io.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "shifts")
data class ShiftEntity(
    @PrimaryKey val id: String,
    val title: String,
    val dateLabel: String,
    val dayNumber: Int,
    val dayShort: String,
    val timeRange: String,
    val hoursLabel: String,
    val station: String,
    val branchName: String,
    val supervisor: String,
    val roleLabel: String,
    val status: String, // "On Duty", "On Break", "Open", "Confirmed", "Scheduled", "Completed", "Draft", "Cancelled"
    val isCurrentActive: Boolean = false,
    val elapsedMinutes: Int = 0,
    val startAtIso: String = "",
    val endAtIso: String = "",
    val locationId: String = "",
    val activeAttendanceId: String? = null,
    val plannedWorkMinutes: Int = 480
)

@Entity(tableName = "team_members")
data class TeamMemberEntity(
    @PrimaryKey val id: String,
    val name: String,
    val initials: String,
    val stationAndTime: String,
    val status: String, // "On Duty", "On Break", "Active", "Upcoming"
    val qualificationNote: String,
    val avatarKey: String? = null,
    val staffId: String = "",
    val email: String = "",
    val locationId: String? = null
)

@Entity(tableName = "tasks")
data class TaskEntity(
    @PrimaryKey val id: String,
    val title: String,
    val description: String,
    val priority: String, // "High Priority", "Medium", "Normal"
    val dueTime: String,
    val dueDate: String,
    val stationArea: String,
    val assignedBy: String,
    val assignee: String,
    val linkedShiftId: String,
    val supervisorNote: String,
    val status: String, // "Open", "In Progress", "In Review", "Rework", "Completed"
    val isDueToday: Boolean = true,
    val photoProofUri: String? = null,
    val itemNumber: String = "",
    val locationId: String? = null,
    val assignedStaffId: String? = null,
    val actualMinutes: Int = 0,
    val reworkCount: Int = 0,
    val runningTimerId: String? = null,
    val runningTimerStartedAt: String? = null
)

@Entity(tableName = "task_checklist_items")
data class TaskChecklistItemEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val taskId: String,
    val label: String,
    val isDone: Boolean,
    val itemKey: String = ""
)

@Entity(tableName = "branches")
data class BranchEntity(
    @PrimaryKey val code: String,
    val shortCode: String,
    val name: String,
    val address: String,
    val terminalsSummary: String,
    val status: String, // "Open", "Closing Soon", "Paused"
    val isPaused: Boolean = false,
    val todaySalesAmount: Int,
    val activeStaffCount: Int,
    val totalStaffCount: Int,
    val latitude: Double,
    val longitude: Double,
    val id: String = "",
    val organizationType: String = "RETAIL_STORE",
    val geofenceRadiusMeters: Int = 150,
    val hasCoordinates: Boolean = (latitude != 0.0 || longitude != 0.0)
)

@Entity(tableName = "sales")
data class SaleEntity(
    @PrimaryKey val id: String,
    val branchCode: String,
    val branchName: String,
    val posTerminal: String,
    val cashier: String,
    val customer: String,
    val paymentMethod: String,
    val paymentRef: String,
    val timestampLabel: String,
    val timeShort: String,
    val totalAmount: Int,
    val itemCount: Int,
    val status: String, // "Completed", "Refunded"
    val orderNumber: String = "",
    val locationId: String = "",
    val currency: String = "KES",
    val invoiceId: String? = null,
    val receiptNumber: String? = null
)

@Entity(tableName = "sale_line_items")
data class SaleLineItemEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val saleId: String,
    val productName: String,
    val quantity: Int,
    val unitPrice: Int
)

@Entity(tableName = "approval_requests")
data class ApprovalRequestEntity(
    @PrimaryKey val id: String,
    val title: String,
    val subtitle: String,
    val category: String,
    val description: String,
    val status: String, // "Pending", "Approved", "Declined"
    val linkedEntityId: String = "",
    val requestedBy: String = "",
    val reviewedBy: String? = null,
    val reviewedAt: String? = null,
    val decisionNote: String? = null,
    val organizationId: String = "",
    val syncState: String = "SYNCED", // "SYNCED", "PENDING_SYNC"
    val entityType: String = "",
    val staffId: String? = null,
    val isOverdue: Boolean = false,
    val ageMinutes: Int = 0,
    val locationId: String? = null,
    val locationName: String? = null,
    val geofenceStatus: String? = null,
    val checkInDistanceMeters: Int? = null,
    val geofenceRadiusMeters: Int? = null,
    val lateMinutes: Int = 0,
    val verificationMethod: String? = null,
    val exceptionReasons: String = ""
)

@Entity(tableName = "leave_requests")
data class LeaveRequestEntity(
    @PrimaryKey val id: String,
    val leaveType: String,
    val dateRange: String,
    val daysCount: Int,
    val status: String, // "Pending", "Approved", "Declined"
    val decisionNote: String? = null,
    val staffId: String = "",
    val reason: String = ""
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey val id: String,
    val category: String,
    val filterBucket: String, // "Shifts", "Tasks"
    val title: String,
    val body: String,
    val fullMessage: String,
    val timeAgo: String,
    val timestampFull: String,
    val referenceId: String,
    val referenceStation: String,
    val requestedBy: String,
    val coveringStaff: String,
    val isUnread: Boolean,
    val isToday: Boolean,
    val targetType: String // "APPROVALS", "TASK", "SWAP", "NONE"
)

@Entity(tableName = "active_sessions")
data class ActiveSessionEntity(
    @PrimaryKey val id: String,
    val deviceName: String,
    val locationAndTime: String,
    val isCurrentDevice: Boolean,
    val isRevoked: Boolean = false,
    val token: String = "",
    val ipAddress: String? = null
)

@Entity(tableName = "shift_swap_requests")
data class ShiftSwapRequestEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val shiftId: String,
    val mode: String, // "Teammate", "OpenPool"
    val targetTeammate: String,
    val reason: String,
    val status: String = "Pending",
    val approvalId: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val serverId: String = "",
    val requesterStaffId: String = "",
    val requesterName: String = "",
    val targetStaffId: String? = null,
    val shiftNumber: String = ""
)

@Entity(tableName = "registered_passkeys")
data class PasskeyEntity(
    @PrimaryKey val credentialId: String,
    val label: String,
    val providerName: String,
    val rpId: String = "scace.io",
    val userEmail: String,
    val staffId: String,
    val aaguid: String? = null,
    val authenticatorAttachment: String = "platform",
    val isSynced: Boolean = true,
    val createdAtLabel: String,
    val lastUsedLabel: String,
    val rawResponseJson: String = ""
)
