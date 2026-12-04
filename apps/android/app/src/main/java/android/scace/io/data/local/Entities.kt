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
    val status: String, // "On Duty", "On Break", "Upcoming", "Confirmed", "Scheduled", "Completed"
    val isCurrentActive: Boolean = false,
    val elapsedMinutes: Int = 252
)

@Entity(tableName = "team_members")
data class TeamMemberEntity(
    @PrimaryKey val id: String,
    val name: String,
    val initials: String,
    val stationAndTime: String,
    val status: String, // "On Duty", "On Break", "Upcoming"
    val qualificationNote: String,
    val avatarKey: String? = null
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
    val status: String, // "In Progress", "Open", "Completed"
    val isDueToday: Boolean = true,
    val photoProofUri: String? = null
)

@Entity(tableName = "task_checklist_items")
data class TaskChecklistItemEntity(
    @PrimaryKey(autoGenerate = true) val id: Int = 0,
    val taskId: String,
    val label: String,
    val isDone: Boolean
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
    val longitude: Double
)

@Entity(tableName = "sales")
data class SaleEntity(
    @PrimaryKey val id: String,
    val branchCode: String,
    val branchName: String,
    val posTerminal: String,
    val cashier: String,
    val customer: String,
    val paymentMethod: String, // "M-Pesa", "Cash", "Card"
    val paymentRef: String,
    val timestampLabel: String,
    val timeShort: String,
    val totalAmount: Int,
    val itemCount: Int,
    val status: String // "Completed", "Refunded"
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
    val category: String, // "Swap", "Leave", "Claim"
    val description: String,
    val status: String, // "Pending", "Approved", "Declined"
    val linkedEntityId: String = "",
    val requestedBy: String = "",
    val reviewedBy: String? = null,
    val reviewedAt: String? = null,
    val decisionNote: String? = null,
    val organizationId: String = "",
    val syncState: String = "SYNCED" // "SYNCED", "PENDING_SYNC"
)

@Entity(tableName = "leave_requests")
data class LeaveRequestEntity(
    @PrimaryKey val id: String,
    val leaveType: String,
    val dateRange: String,
    val daysCount: Int,
    val status: String, // "Pending", "Approved", "Declined"
    val decisionNote: String? = null
)

@Entity(tableName = "notifications")
data class NotificationEntity(
    @PrimaryKey val id: String,
    val category: String, // "Shift Swap", "High Priority", "Approval", "Inventory", "Security", "Schedule"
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
    val isRevoked: Boolean = false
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
    val createdAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "registered_passkeys")
data class PasskeyEntity(
    @PrimaryKey val credentialId: String,
    val label: String,
    val providerName: String,
    val rpId: String = "auth.scace.io",
    val userEmail: String,
    val staffId: String,
    val aaguid: String? = null,
    val authenticatorAttachment: String = "platform",
    val isSynced: Boolean = true,
    val createdAtLabel: String,
    val lastUsedLabel: String,
    val rawResponseJson: String = ""
)
