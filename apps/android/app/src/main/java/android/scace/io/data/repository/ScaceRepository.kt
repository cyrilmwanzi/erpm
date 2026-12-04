package android.scace.io.data.repository

import android.scace.io.auth.RemoteApprovalDto
import android.scace.io.data.local.ActiveSessionEntity
import android.scace.io.data.local.ApprovalRequestEntity
import android.scace.io.data.local.BranchEntity
import android.scace.io.data.local.LeaveRequestEntity
import android.scace.io.data.local.NotificationEntity
import android.scace.io.data.local.PasskeyEntity
import android.scace.io.data.local.SaleEntity
import android.scace.io.data.local.SaleLineItemEntity
import android.scace.io.data.local.ScaceDao
import android.scace.io.data.local.ScaceDatabase
import android.scace.io.data.local.ShiftEntity
import android.scace.io.data.local.ShiftSwapRequestEntity
import android.scace.io.data.local.TaskChecklistItemEntity
import android.scace.io.data.local.TaskEntity
import android.scace.io.data.local.TeamMemberEntity
import kotlinx.coroutines.flow.Flow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ScaceRepository(
    private val db: ScaceDatabase,
    private val dao: ScaceDao = db.scaceDao()
) {
    val shifts: Flow<List<ShiftEntity>> = dao.observeShifts()
    val teamMembers: Flow<List<TeamMemberEntity>> = dao.observeTeamMembers()
    val tasks: Flow<List<TaskEntity>> = dao.observeTasks()
    val checklistItems: Flow<List<TaskChecklistItemEntity>> = dao.observeAllChecklistItems()
    val branches: Flow<List<BranchEntity>> = dao.observeBranches()
    val sales: Flow<List<SaleEntity>> = dao.observeSales()
    val saleLineItems: Flow<List<SaleLineItemEntity>> = dao.observeSaleLineItems()
    val approvals: Flow<List<ApprovalRequestEntity>> = dao.observeApprovals()
    val leaveRequests: Flow<List<LeaveRequestEntity>> = dao.observeLeaveRequests()
    val notifications: Flow<List<NotificationEntity>> = dao.observeNotifications()
    val sessions: Flow<List<ActiveSessionEntity>> = dao.observeSessions()
    val passkeys: Flow<List<PasskeyEntity>> = dao.observePasskeys()

    suspend fun initialize() {
        db.ensureSeeded()
    }

    suspend fun updateShiftStatus(shift: ShiftEntity, newStatus: String, isActive: Boolean) {
        dao.updateShift(shift.copy(status = newStatus, isCurrentActive = isActive))
    }

    suspend fun toggleTaskCompletion(task: TaskEntity, completed: Boolean) {
        val newStatus = if (completed) "Completed" else "In Progress"
        dao.updateTask(task.copy(status = newStatus))
    }

    suspend fun attachTaskPhotoProof(task: TaskEntity, uriString: String) {
        dao.updateTask(task.copy(photoProofUri = uriString))
    }

    suspend fun toggleChecklistItem(item: TaskChecklistItemEntity) {
        dao.updateChecklistItem(item.copy(isDone = !item.isDone))
    }

    suspend fun createTask(
        title: String,
        priority: String,
        instructions: String,
        assignee: String,
        stationArea: String,
        linkedShiftId: String,
        dueDate: String,
        dueTime: String,
        steps: List<String>
    ) {
        val taskId = "TSK-${(2050..9999).random()}"
        val task = TaskEntity(
            id = taskId,
            title = title,
            description = instructions.ifBlank { "Assigned floor operational task." },
            priority = priority,
            dueTime = dueTime,
            dueDate = dueDate,
            stationArea = stationArea,
            assignedBy = "Elena Rostova",
            assignee = assignee,
            linkedShiftId = linkedShiftId,
            supervisorNote = "Created via Scace Mobile.",
            status = "In Progress",
            isDueToday = true
        )
        dao.insertTask(task)
        val checklist = steps.filter { it.isNotBlank() }.map {
            TaskChecklistItemEntity(taskId = taskId, label = it.trim(), isDone = false)
        }
        if (checklist.isNotEmpty()) {
            dao.insertChecklistItems(checklist)
        }
        dao.insertNotification(
            NotificationEntity(
                id = "NTF-${(3000..9999).random()}",
                category = priority,
                filterBucket = "Tasks",
                title = title,
                body = "Assigned to $assignee · Due $dueTime.",
                fullMessage = "New task $taskId assigned to $assignee at $stationArea for $dueDate $dueTime.",
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = taskId,
                referenceStation = stationArea,
                requestedBy = "Elena Rostova",
                coveringStaff = assignee,
                isUnread = true,
                isToday = true,
                targetType = "TASK"
            )
        )
    }

    suspend fun submitLeaveRequest(
        leaveType: String,
        startDate: String,
        endDate: String,
        requestedBy: String = "Elena Rostova",
        organizationId: String = ""
    ) {
        val leaveId = "LV-${(105..9999).random()}"
        val approvalId = "APR-${(100..9999).random()}"
        dao.insertLeaveRequest(
            LeaveRequestEntity(
                id = leaveId,
                leaveType = leaveType,
                dateRange = "$startDate – $endDate",
                daysCount = 3,
                status = "Pending"
            )
        )
        dao.insertApprovals(
            listOf(
                ApprovalRequestEntity(
                    id = approvalId,
                    title = "$leaveType — $requestedBy",
                    subtitle = "$startDate – $endDate · 3 days",
                    category = "Leave",
                    description = "Submitted from Scace Profile & Leave.",
                    status = "Pending",
                    linkedEntityId = leaveId,
                    requestedBy = requestedBy,
                    organizationId = organizationId,
                    syncState = "PENDING_SYNC"
                )
            )
        )
    }

    suspend fun submitShiftSwap(
        shiftId: String,
        mode: String,
        teammate: String,
        reason: String,
        requestedBy: String = "Elena Rostova",
        organizationId: String = ""
    ) {
        val approvalId = "APR-${(100..9999).random()}"
        val isOpenPool = mode == "OpenPool"
        val category = if (isOpenPool) "Claim" else "Swap"
        dao.insertShiftSwap(
            ShiftSwapRequestEntity(
                shiftId = shiftId,
                mode = mode,
                targetTeammate = teammate,
                reason = reason,
                status = "Pending",
                approvalId = approvalId
            )
        )
        dao.insertApprovals(
            listOf(
                ApprovalRequestEntity(
                    id = approvalId,
                    title = if (isOpenPool) {
                        "Open Shift Claim — $requestedBy"
                    } else {
                        "Shift Swap — $requestedBy"
                    },
                    subtitle = if (isOpenPool) {
                        "$shiftId · Open Pool Drop/Claim"
                    } else {
                        "$shiftId · Cover: $teammate"
                    },
                    category = category,
                    description = reason.ifBlank { "Submitted for supervisor review." },
                    status = "Pending",
                    linkedEntityId = shiftId,
                    requestedBy = requestedBy,
                    organizationId = organizationId,
                    syncState = "PENDING_SYNC"
                )
            )
        )
        dao.insertNotification(
            NotificationEntity(
                id = "NTF-${(3000..9999).random()}",
                category = "Shift Swap",
                filterBucket = "Shifts",
                title = if (mode == "Teammate") "Shift Swap Requested — $teammate" else "Shift Dropped to Open Pool",
                body = "$shiftId submitted for supervisor review.",
                fullMessage = "Shift $shiftId swap request ($mode: $teammate). Note: ${reason.ifBlank { "No note provided." }}",
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = shiftId,
                referenceStation = "Line B · Central Hub",
                requestedBy = requestedBy,
                coveringStaff = teammate,
                isUnread = true,
                isToday = true,
                targetType = "APPROVALS"
            )
        )
    }

    suspend fun decideApproval(
        approval: ApprovalRequestEntity,
        decision: String,
        reviewedBy: String = "Supervisor",
        decisionNote: String? = null,
        syncState: String = "PENDING_SYNC"
    ): List<ApprovalRequestEntity> {
        return decideApprovalsBulk(
            approvals = listOf(approval),
            decision = decision,
            reviewedBy = reviewedBy,
            decisionNote = decisionNote,
            syncState = syncState,
            onlyPending = false
        )
    }

    suspend fun decideApprovalsBulk(
        approvals: List<ApprovalRequestEntity>,
        decision: String,
        reviewedBy: String = "Supervisor",
        decisionNote: String? = null,
        syncState: String = "PENDING_SYNC",
        onlyPending: Boolean = true
    ): List<ApprovalRequestEntity> {
        if (decision != "Approved" && decision != "Declined") return emptyList()
        val cleanNote = decisionNote?.trim()?.take(300)?.ifBlank { null }
        val reviewedAtLabel = SimpleDateFormat("MMM dd, yyyy · HH:mm", Locale.US).format(Date())

        val pendingTargets = approvals
            .distinctBy { it.id }
            .mapNotNull { candidate ->
                val current = dao.getApprovalById(candidate.id) ?: candidate
                if (onlyPending) current.takeIf { it.status == "Pending" } else current
            }

        if (pendingTargets.isEmpty()) return emptyList()

        val updatedApprovals = mutableListOf<ApprovalRequestEntity>()
        val leaveStatusUpdates = mutableListOf<Triple<String, String, String?>>()
        val swapStatusUpdates = mutableListOf<Pair<String, String>>()
        val shiftUpdates = mutableListOf<ShiftEntity>()
        val auditNotifications = mutableListOf<NotificationEntity>()

        pendingTargets.forEachIndexed { idx, current ->
            val updated = current.copy(
                status = decision,
                reviewedBy = reviewedBy,
                reviewedAt = reviewedAtLabel,
                decisionNote = cleanNote,
                syncState = syncState
            )
            updatedApprovals.add(updated)

            if (current.category == "Leave" && current.linkedEntityId.isNotBlank()) {
                leaveStatusUpdates.add(Triple(current.linkedEntityId, decision, cleanNote))
            }
            if (current.category == "Swap" || current.category == "Claim") {
                swapStatusUpdates.add(current.id to decision)
                if (current.linkedEntityId.isNotBlank() && decision == "Approved") {
                    dao.getShiftById(current.linkedEntityId)?.let { shift ->
                        if (shift.status != "On Duty" && shift.status != "Completed") {
                            shiftUpdates.add(shift.copy(status = "Confirmed"))
                        }
                    }
                }
            }

            val noteSummary = cleanNote?.let { " Note: $it" }.orEmpty()
            auditNotifications.add(
                NotificationEntity(
                    id = "NTF-${System.currentTimeMillis() % 100000}-${idx}",
                    category = "Approval",
                    filterBucket = if (current.category == "Leave") "Tasks" else "Shifts",
                    title = "${current.category} Request $decision",
                    body = "${current.title} was $decision by $reviewedBy.$noteSummary",
                    fullMessage = "${current.title} (${current.subtitle}) was $decision by $reviewedBy on $reviewedAtLabel.$noteSummary",
                    timeAgo = "Just now",
                    timestampFull = "Today · Just now",
                    referenceId = current.linkedEntityId.ifBlank { current.id },
                    referenceStation = "Admin Hub",
                    requestedBy = current.requestedBy.ifBlank { "Team Member" },
                    coveringStaff = reviewedBy,
                    isUnread = true,
                    isToday = true,
                    targetType = "APPROVALS"
                )
            )
        }

        dao.applyApprovalDecisionsTransaction(
            updatedApprovals = updatedApprovals,
            leaveStatusUpdates = leaveStatusUpdates,
            swapStatusUpdates = swapStatusUpdates,
            shiftUpdates = shiftUpdates,
            notifications = auditNotifications
        )
        return updatedApprovals
    }

    suspend fun getApprovalsPendingSync(): List<ApprovalRequestEntity> =
        dao.getApprovalsPendingSync()

    suspend fun markApprovalsSynced(ids: List<String>) {
        if (ids.isNotEmpty()) {
            dao.updateApprovalsSyncState(ids, "SYNCED")
        }
    }

    suspend fun reconcileRemoteApprovals(
        remoteApprovals: List<RemoteApprovalDto>,
        organizationId: String
    ) {
        if (remoteApprovals.isEmpty()) return
        val pendingIds = dao.getApprovalsPendingSync().map { it.id }.toSet()
        val toUpsert = mutableListOf<ApprovalRequestEntity>()
        val leaveUpdates = mutableListOf<Triple<String, String, String?>>()
        val swapUpdates = mutableListOf<Pair<String, String>>()

        remoteApprovals.forEach { dto ->
            if (dto.id !in pendingIds) {
                toUpsert.add(
                    ApprovalRequestEntity(
                        id = dto.id,
                        title = dto.title,
                        subtitle = dto.subtitle,
                        category = dto.category,
                        description = dto.description,
                        status = dto.status,
                        linkedEntityId = dto.linkedEntityId,
                        requestedBy = dto.requestedBy,
                        reviewedBy = dto.reviewedBy,
                        reviewedAt = dto.reviewedAt,
                        decisionNote = dto.decisionNote,
                        organizationId = dto.organizationId.ifBlank { organizationId },
                        syncState = "SYNCED"
                    )
                )
                if (dto.status == "Approved" || dto.status == "Declined") {
                    if (dto.category == "Leave" && dto.linkedEntityId.isNotBlank()) {
                        leaveUpdates.add(Triple(dto.linkedEntityId, dto.status, dto.decisionNote))
                    }
                    if (dto.category == "Swap" || dto.category == "Claim") {
                        swapUpdates.add(dto.id to dto.status)
                    }
                }
            }
        }
        if (toUpsert.isNotEmpty()) {
            dao.insertApprovals(toUpsert)
            leaveUpdates.forEach { (leaveId, status, note) ->
                dao.updateLeaveStatusById(leaveId, status, note)
            }
            swapUpdates.forEach { (approvalId, status) ->
                dao.updateShiftSwapStatusByApprovalId(approvalId, status)
            }
        }
    }

    suspend fun toggleBranchRegister(branch: BranchEntity) {
        val paused = !branch.isPaused
        dao.updateBranch(
            branch.copy(
                isPaused = paused,
                status = if (paused) "Paused" else "Open"
            )
        )
    }

    suspend fun issueRefund(sale: SaleEntity) {
        dao.updateSale(sale.copy(status = "Refunded"))
    }

    suspend fun toggleNotificationRead(notification: NotificationEntity) {
        dao.updateNotification(notification.copy(isUnread = !notification.isUnread))
    }

    suspend fun markNotificationRead(notification: NotificationEntity) {
        if (notification.isUnread) {
            dao.updateNotification(notification.copy(isUnread = false))
        }
    }

    suspend fun markAllNotificationsRead() {
        dao.markAllNotificationsRead()
    }

    suspend fun addClockNotification(title: String, body: String) {
        dao.insertNotification(
            NotificationEntity(
                id = "NTF-${(3000..9999).random()}",
                category = "Shift Clock",
                filterBucket = "Shifts",
                title = title,
                body = body,
                fullMessage = body,
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = "SHF-8842",
                referenceStation = "Line B · Central Hub",
                requestedBy = "Elena Rostova",
                coveringStaff = "Elena Rostova",
                isUnread = true,
                isToday = true,
                targetType = "NONE"
            )
        )
    }

    suspend fun revokeSession(session: ActiveSessionEntity) {
        dao.updateSession(session.copy(isRevoked = true))
    }

    suspend fun savePasskey(passkey: PasskeyEntity) {
        dao.insertPasskey(passkey)
        dao.insertNotification(
            NotificationEntity(
                id = "NTF-${(3000..9999).random()}",
                category = "Security",
                filterBucket = "Shifts",
                title = "Passkey Registered (${passkey.rpId})",
                body = "${passkey.label} saved for ${passkey.userEmail}.",
                fullMessage = "A new FIDO2/WebAuthn passkey (${passkey.label}) was registered for ${passkey.userEmail} on relying party ${passkey.rpId}. Manage passkeys anytime in Settings.",
                timeAgo = "Just now",
                timestampFull = "Today · Just now",
                referenceId = passkey.credentialId.take(12),
                referenceStation = passkey.rpId,
                requestedBy = passkey.userEmail,
                coveringStaff = passkey.staffId,
                isUnread = true,
                isToday = true,
                targetType = "NONE"
            )
        )
    }

    suspend fun renamePasskey(passkey: PasskeyEntity, newLabel: String) {
        val cleaned = newLabel.trim()
        if (cleaned.isNotEmpty()) {
            dao.updatePasskey(passkey.copy(label = cleaned))
        }
    }

    suspend fun deletePasskey(credentialId: String) {
        dao.deletePasskeyById(credentialId)
    }

    suspend fun markPasskeyUsed(credentialId: String, lastUsedLabel: String) {
        dao.markPasskeyUsed(credentialId, lastUsedLabel)
    }
}
