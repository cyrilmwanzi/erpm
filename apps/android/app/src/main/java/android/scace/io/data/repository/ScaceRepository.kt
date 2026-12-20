package android.scace.io.data.repository

import android.scace.io.auth.AttendanceLogDto
import android.scace.io.auth.AuthSessionDto
import android.scace.io.auth.CommunicationOutboxEventDto
import android.scace.io.auth.LocationDto
import android.scace.io.auth.OrderDto
import android.scace.io.auth.OrganizationInvitationDto
import android.scace.io.auth.ReceiptDto
import android.scace.io.auth.RemoteApprovalDto
import android.scace.io.auth.ShiftHandoverDto
import android.scace.io.auth.ShiftSwapDto
import android.scace.io.auth.ShiftWorkspaceDto
import android.scace.io.auth.StaffNotificationDto
import android.scace.io.auth.StaffProfileDto
import android.scace.io.auth.TimeOffDto
import android.scace.io.auth.WorkItemDto
import android.scace.io.auth.WorkShiftDto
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
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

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
    val shiftSwaps: Flow<List<ShiftSwapRequestEntity>> = dao.observeShiftSwaps()
    val passkeys: Flow<List<PasskeyEntity>> = dao.observePasskeys()

    suspend fun initialize() {
        db.ensureSeeded()
    }

    suspend fun clearWorkspaceCache() {
        dao.clearWorkspaceCache()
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
        steps: List<String>,
        assignedBy: String = "Supervisor",
        taskIdOverride: String? = null
    ) {
        val taskId = taskIdOverride ?: "TSK-${(2050..9999).random()}"
        val task = TaskEntity(
            id = taskId,
            title = title,
            description = instructions.ifBlank { "Assigned floor operational task." },
            priority = priority,
            dueTime = dueTime,
            dueDate = dueDate,
            stationArea = stationArea,
            assignedBy = assignedBy,
            assignee = assignee,
            linkedShiftId = linkedShiftId,
            supervisorNote = "",
            status = "Open",
            isDueToday = true
        )
        dao.insertTask(task)
        val checklist = steps.filter { it.isNotBlank() }.mapIndexed { idx, label ->
            TaskChecklistItemEntity(
                taskId = taskId,
                label = label.trim(),
                isDone = false,
                itemKey = "step_${idx + 1}"
            )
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
                requestedBy = assignedBy,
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
        requestedBy: String = "",
        organizationId: String = "",
        staffId: String = "",
        reason: String = "",
        leaveIdOverride: String? = null,
        daysCountOverride: Int? = null
    ) {
        val leaveId = leaveIdOverride ?: "LV-${(105..9999).random()}"
        val approvalId = "APR-${(100..9999).random()}"
        val daysCount = daysCountOverride ?: computeInclusiveDays(startDate, endDate)
        dao.insertLeaveRequest(
            LeaveRequestEntity(
                id = leaveId,
                leaveType = leaveType,
                dateRange = if (startDate == endDate) startDate else "$startDate – $endDate",
                daysCount = daysCount,
                status = "Pending",
                staffId = staffId,
                reason = reason
            )
        )
        dao.insertApprovals(
            listOf(
                ApprovalRequestEntity(
                    id = approvalId,
                    title = "$leaveType — ${requestedBy.ifBlank { "Staff Member" }}",
                    subtitle = "$startDate – $endDate · $daysCount ${if (daysCount == 1) "day" else "days"}",
                    category = "Leave",
                    description = reason.ifBlank { "Submitted from Scace Mobile." },
                    status = "Pending",
                    linkedEntityId = leaveId,
                    requestedBy = requestedBy,
                    organizationId = organizationId,
                    syncState = if (leaveIdOverride != null) "SYNCED" else "PENDING_SYNC",
                    entityType = "TIME_OFF",
                    staffId = staffId.ifBlank { null }
                )
            )
        )
    }

    suspend fun submitShiftSwap(
        shiftId: String,
        mode: String,
        teammate: String,
        reason: String,
        requestedBy: String = "",
        organizationId: String = "",
        station: String = "",
        swapIdOverride: String? = null
    ) {
        val approvalId = swapIdOverride ?: "APR-${(100..9999).random()}"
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
                        "Open Shift Claim — ${requestedBy.ifBlank { "Staff" }}"
                    } else {
                        "Shift Swap — ${requestedBy.ifBlank { "Staff" }}"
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
                    syncState = if (swapIdOverride != null) "SYNCED" else "PENDING_SYNC",
                    entityType = "SHIFT_SWAP"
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
                referenceStation = station,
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

            if ((current.category == "Leave" || current.entityType == "TIME_OFF") && current.linkedEntityId.isNotBlank()) {
                leaveStatusUpdates.add(Triple(current.linkedEntityId, decision, cleanNote))
            }
            if (current.category == "Swap" || current.category == "Claim" || current.entityType == "SHIFT_SWAP") {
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
            val isWorkItem = current.category == "Work Item" || current.entityType == "WORK_ITEM"
            auditNotifications.add(
                NotificationEntity(
                    id = "NTF-${System.currentTimeMillis() % 100000}-${idx}",
                    category = "Approval",
                    filterBucket = if (isWorkItem) "Tasks" else "Shifts",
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
                    targetType = if (isWorkItem) "TASK" else "APPROVALS"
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
        organizationId: String,
        clearSyncedWhenEmpty: Boolean = false
    ) {
        if (remoteApprovals.isEmpty()) {
            if (clearSyncedWhenEmpty) {
                dao.deleteSyncedApprovals()
            }
            return
        }
        val pendingIds = dao.getApprovalsPendingSync().map { it.id }.toSet()
        val toUpsert = mutableListOf<ApprovalRequestEntity>()
        val leaveUpdates = mutableListOf<Triple<String, String, String?>>()
        val swapUpdates = mutableListOf<Pair<String, String>>()

        remoteApprovals.forEach { dto ->
            if (dto.id !in pendingIds) {
                val normalizedStatus = when (dto.status.uppercase(Locale.US)) {
                    "APPROVED" -> "Approved"
                    "REJECTED", "DECLINED" -> "Declined"
                    "PENDING", "PENDING_APPROVAL", "IN_REVIEW", "SUBMITTED" -> "Pending"
                    else -> dto.status
                }
                toUpsert.add(
                    ApprovalRequestEntity(
                        id = dto.id,
                        title = dto.title,
                        subtitle = dto.subtitle,
                        category = dto.category,
                        description = dto.description,
                        status = normalizedStatus,
                        linkedEntityId = dto.linkedEntityId,
                        requestedBy = dto.requestedBy,
                        reviewedBy = dto.reviewedBy,
                        reviewedAt = dto.reviewedAt,
                        decisionNote = dto.decisionNote ?: dto.reviewNote,
                        organizationId = dto.organizationId.ifBlank { organizationId },
                        syncState = "SYNCED",
                        entityType = dto.entityType,
                        staffId = dto.staffId,
                        isOverdue = dto.isOverdue,
                        ageMinutes = dto.ageMinutes,
                        locationId = dto.locationId,
                        locationName = dto.locationName ?: dto.locationCode,
                        geofenceStatus = dto.geofenceStatus,
                        checkInDistanceMeters = dto.checkInDistanceMeters,
                        geofenceRadiusMeters = dto.geofenceRadiusMeters,
                        lateMinutes = dto.lateMinutes,
                        verificationMethod = dto.verificationMethod,
                        exceptionReasons = dto.exceptionReasons.joinToString(",")
                    )
                )
                if (normalizedStatus == "Approved" || normalizedStatus == "Declined") {
                    if ((dto.category == "Leave" || dto.entityType == "TIME_OFF") && dto.linkedEntityId.isNotBlank()) {
                        leaveUpdates.add(Triple(dto.linkedEntityId, normalizedStatus, dto.decisionNote ?: dto.reviewNote))
                    }
                    if (dto.category == "Swap" || dto.category == "Claim" || dto.entityType == "SHIFT_SWAP") {
                        swapUpdates.add(dto.id to normalizedStatus)
                    }
                }
            }
        }
        if (clearSyncedWhenEmpty) {
            dao.deleteSyncedApprovals()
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

    suspend fun reconcileStaffDirectory(staffList: List<StaffProfileDto>) {
        val entities = staffList.map { s ->
            val initials = s.displayName
                .trim()
                .split(Regex("\\s+"))
                .filter { it.isNotBlank() }
                .take(2)
                .joinToString("") { it.first().uppercaseChar().toString() }
                .ifBlank { "ST" }
            val locationPart = s.locationName ?: s.jobTitle.ifBlank { "Staff" }
            TeamMemberEntity(
                id = s.id,
                name = s.displayName,
                initials = initials,
                stationAndTime = "$locationPart · ${s.employeeCode}".trim(' ', '·'),
                status = if (s.status == "ACTIVE") "Active" else s.status,
                qualificationNote = s.skills.joinToString(" · ").ifBlank { s.jobTitle.ifBlank { "Operations Team" } },
                avatarKey = null,
                staffId = s.id,
                email = s.workEmail,
                locationId = s.locationId
            )
        }
        dao.replaceTeamMembers(entities)
    }

    suspend fun reconcileLocations(
        locations: List<LocationDto>,
        salesSnapshot: List<SaleEntity> = emptyList(),
        staffList: List<StaffProfileDto> = emptyList(),
        shiftsList: List<WorkShiftDto> = emptyList(),
        attendanceList: List<AttendanceLogDto> = emptyList()
    ) {
        val entities = locations.map { loc ->
            val codeKey = loc.code.ifBlank { loc.id.take(8) }
            val paused = loc.status != "ACTIVE"
            val branchSales = salesSnapshot.filter {
                it.locationId == loc.id || it.branchCode == codeKey
            }.sumOf { it.totalAmount }
            val totalAtLoc = staffList.count { it.locationId == loc.id }
            val activeAttendanceCount = attendanceList.count {
                it.locationId == loc.id && it.status in setOf("CLOCKED_IN", "ON_BREAK")
            }
            val activeFromShifts = if (attendanceList.isEmpty()) {
                shiftsList.count { it.locationId == loc.id && it.status == "IN_PROGRESS" }
            } else {
                activeAttendanceCount
            }
            BranchEntity(
                code = codeKey,
                shortCode = codeKey.take(6),
                name = loc.name,
                address = listOfNotNull(loc.addressLine1, loc.city).filter { it.isNotBlank() }.joinToString(", ").ifBlank { loc.type },
                terminalsSummary = loc.type.replace('_', ' '),
                status = if (paused) "Paused" else "Open",
                isPaused = paused,
                todaySalesAmount = branchSales,
                activeStaffCount = activeFromShifts,
                totalStaffCount = totalAtLoc.coerceAtLeast(activeFromShifts),
                latitude = loc.latitude ?: 0.0,
                longitude = loc.longitude ?: 0.0,
                id = loc.id,
                organizationType = loc.type,
                geofenceRadiusMeters = loc.geofenceRadiusMeters ?: 150,
                hasCoordinates = loc.latitude != null && loc.longitude != null
            )
        }
        dao.replaceBranches(entities)
    }

    suspend fun updateBranchGeofence(
        branch: BranchEntity,
        latitude: Double?,
        longitude: Double?,
        geofenceRadiusMeters: Int
    ) {
        dao.updateBranch(
            branch.copy(
                latitude = latitude ?: 0.0,
                longitude = longitude ?: 0.0,
                geofenceRadiusMeters = geofenceRadiusMeters,
                hasCoordinates = latitude != null && longitude != null
            )
        )
    }

    suspend fun reconcileWorkspaceAndShifts(
        workspace: ShiftWorkspaceDto?,
        shiftsList: List<WorkShiftDto>
    ) {
        val mergedShifts = LinkedHashMap<String, WorkShiftDto>()
        shiftsList.forEach { mergedShifts[it.id] = it }
        workspace?.activeOrUpcomingShift?.let { activeShift ->
            mergedShifts.putIfAbsent(activeShift.id, activeShift)
        }

        val activeAttendance = workspace?.activeAttendance
        val activeShiftId = activeAttendance?.shiftId ?: workspace?.activeOrUpcomingShift?.id
        val entities = mergedShifts.values.map { s ->
            val isThisShiftClockedIn = activeAttendance != null &&
                (activeAttendance.shiftId == s.id || (activeAttendance.shiftId == null && s.id == activeShiftId))
            val mappedStatus = when {
                isThisShiftClockedIn && activeAttendance.status == "ON_BREAK" -> "On Break"
                isThisShiftClockedIn -> "On Duty"
                s.status == "OPEN" -> "Open"
                s.status == "PUBLISHED" -> "Confirmed"
                s.status == "COMPLETED" -> "Completed"
                s.status == "DRAFT" -> "Draft"
                s.status == "CANCELLED" -> "Cancelled"
                else -> "Scheduled"
            }
            val startDate = parseIsoDate(s.startAt) ?: parseIsoDate(s.shiftDate)
            val endDate = parseIsoDate(s.endAt)
            val dateLabel = startDate?.let { DATE_LABEL_FMT.format(it) } ?: s.shiftDate.take(10)
            val dayNum = startDate?.let {
                Calendar.getInstance().apply { time = it }.get(Calendar.DAY_OF_MONTH)
            } ?: 1
            val dayShort = startDate?.let { DAY_SHORT_FMT.format(it) } ?: "Day"
            val timeRange = if (startDate != null && endDate != null) {
                "${TIME_HM_FMT.format(startDate)} – ${TIME_HM_FMT.format(endDate)}"
            } else {
                ""
            }
            val hoursVal = (s.plannedWorkMinutes / 60.0 * 10.0).roundToInt() / 10.0
            val hoursLabel = "${hoursVal}h"
            val elapsed = if (isThisShiftClockedIn) {
                val clockIn = parseIsoDate(activeAttendance.clockInAt)
                if (clockIn != null) {
                    ((System.currentTimeMillis() - clockIn.time) / 60_000L).toInt().coerceAtLeast(0)
                } else {
                    activeAttendance.workedMinutes
                }
            } else if (s.status == "COMPLETED") {
                s.plannedWorkMinutes
            } else {
                0
            }
            val stationLabel = listOfNotNull(s.workCenterName, s.locationName)
                .filter { it.isNotBlank() }
                .joinToString(" · ")
                .ifBlank { s.title }

            ShiftEntity(
                id = s.id,
                title = s.title.ifBlank { s.shiftNumber },
                dateLabel = dateLabel,
                dayNumber = dayNum,
                dayShort = dayShort,
                timeRange = timeRange,
                hoursLabel = hoursLabel,
                station = stationLabel,
                branchName = s.locationName.orEmpty(),
                supervisor = s.supervisorName.orEmpty(),
                roleLabel = s.workCenterName ?: s.shiftNumber,
                status = mappedStatus,
                isCurrentActive = isThisShiftClockedIn,
                elapsedMinutes = elapsed,
                startAtIso = s.startAt,
                endAtIso = s.endAt,
                locationId = s.locationId.orEmpty(),
                activeAttendanceId = if (isThisShiftClockedIn) activeAttendance.id else null,
                plannedWorkMinutes = s.plannedWorkMinutes
            )
        }
        dao.replaceShifts(entities)
    }

    suspend fun reconcileWorkItems(
        workItems: List<WorkItemDto>,
        shiftWorkItems: List<WorkItemDto>
    ): List<TaskEntity> {
        val existingTaskIds = dao.getAllTasks().map { it.id }.toSet()
        val merged = LinkedHashMap<String, WorkItemDto>()
        shiftWorkItems.forEach { merged[it.id] = it }
        workItems.forEach { merged.putIfAbsent(it.id, it) }

        val todayStr = YYYY_MM_DD_FMT.format(Date())
        val tasksList = mutableListOf<TaskEntity>()
        val checklistList = mutableListOf<TaskChecklistItemEntity>()

        merged.values.forEach { item ->
            val mappedStatus = when (item.status.uppercase(Locale.US)) {
                "IN_PROGRESS" -> "In Progress"
                "IN_REVIEW" -> "In Review"
                "REWORK" -> "Rework"
                "COMPLETED", "DONE" -> "Completed"
                else -> "Open"
            }
            val mappedPriority = when (item.priority.uppercase(Locale.US)) {
                "URGENT", "HIGH" -> "High Priority"
                "MEDIUM" -> "Medium"
                else -> "Normal"
            }
            val dueDateObj = item.dueAt?.let(::parseIsoDate)
            val dueDateStr = dueDateObj?.let { YYYY_MM_DD_FMT.format(it) } ?: item.dueAt?.take(10).orEmpty()
            val dueTimeStr = dueDateObj?.let { TIME_HM_FMT.format(it) }.orEmpty()
            val stationLabel = listOfNotNull(item.workCenterName, item.locationName)
                .filter { it.isNotBlank() }
                .joinToString(" · ")
                .ifBlank { item.sourceType }

            tasksList.add(
                TaskEntity(
                    id = item.id,
                    title = item.title,
                    description = item.description,
                    priority = mappedPriority,
                    dueTime = dueTimeStr,
                    dueDate = dueDateStr,
                    stationArea = stationLabel,
                    assignedBy = item.createdByName.orEmpty(),
                    assignee = item.assignedStaffName.orEmpty(),
                    linkedShiftId = item.staffShiftId.orEmpty(),
                    supervisorNote = item.supervisorNote.orEmpty(),
                    status = mappedStatus,
                    isDueToday = dueDateStr.isBlank() || dueDateStr == todayStr,
                    photoProofUri = item.photoProofUrl,
                    itemNumber = item.itemNumber,
                    locationId = item.locationId,
                    assignedStaffId = item.assignedStaffId,
                    actualMinutes = item.actualMinutes,
                    reworkCount = item.reworkCount,
                    runningTimerId = item.runningTimerId,
                    runningTimerStartedAt = item.runningTimerStartedAt
                )
            )

            item.checklist.forEach { step ->
                checklistList.add(
                    TaskChecklistItemEntity(
                        taskId = item.id,
                        label = step.label,
                        isDone = step.done,
                        itemKey = step.id
                    )
                )
            }
        }

        dao.replaceWorkItems(tasksList, checklistList)
        return tasksList.filter { it.id !in existingTaskIds && it.status != "Completed" }
    }

    suspend fun reconcileOrdersAndReceipts(
        orders: List<OrderDto>,
        receipts: List<ReceiptDto>
    ) {
        val receiptsByOrderId = receipts.mapNotNull { r ->
            r.orderId?.takeIf { it.isNotBlank() }?.let { it to r }
        }.toMap()

        val saleEntities = mutableListOf<SaleEntity>()
        val lineEntities = mutableListOf<SaleLineItemEntity>()

        orders.forEach { order ->
            val receipt = receiptsByOrderId[order.id]
            val created = parseIsoDate(order.createdAt)
            val timestampLabel = created?.let { SALE_LABEL_FMT.format(it) } ?: order.createdAt
            val timeShort = created?.let { TIME_HM_FMT.format(it) }.orEmpty()
            val statusLabel = when (order.status.uppercase(Locale.US)) {
                "CANCELLED", "VOID", "REFUNDED" -> "Refunded"
                else -> "Completed"
            }

            saleEntities.add(
                SaleEntity(
                    id = order.id,
                    branchCode = order.locationId.orEmpty(),
                    branchName = order.locationName.orEmpty(),
                    posTerminal = order.channel,
                    cashier = order.cashierName,
                    customer = order.customerName.ifBlank { "Walk-in Customer" },
                    paymentMethod = order.paymentMethod.ifBlank { receipt?.paymentMethod ?: "POS" },
                    paymentRef = order.paymentRef.ifBlank { receipt?.receiptNumber ?: order.orderNumber },
                    timestampLabel = timestampLabel,
                    timeShort = timeShort,
                    totalAmount = order.totalCents / 100,
                    itemCount = order.itemCount.coerceAtLeast(order.lines.size),
                    status = statusLabel,
                    orderNumber = order.orderNumber,
                    locationId = order.locationId.orEmpty(),
                    currency = order.currency,
                    invoiceId = order.invoiceId ?: receipt?.salesInvoiceId,
                    receiptNumber = receipt?.receiptNumber
                )
            )
            order.lines.forEach { line ->
                lineEntities.add(
                    SaleLineItemEntity(
                        saleId = order.id,
                        productName = line.description.ifBlank { line.itemId },
                        quantity = line.quantity,
                        unitPrice = line.unitPriceCents / 100
                    )
                )
            }
        }

        dao.replaceSales(saleEntities, lineEntities)
    }

    suspend fun upsertOrderDetail(order: OrderDto, receipts: List<ReceiptDto> = emptyList()) {
        val existing = dao.getSaleById(order.id)
        val matchedReceipt = receipts.firstOrNull { it.orderId == order.id }
        val created = parseIsoDate(order.createdAt)
        val timestampLabel = created?.let { SALE_LABEL_FMT.format(it) } ?: order.createdAt
        val timeShort = created?.let { TIME_HM_FMT.format(it) }.orEmpty()
        val statusLabel = when (order.status.uppercase(Locale.US)) {
            "CANCELLED", "VOID", "REFUNDED" -> "Refunded"
            else -> "Completed"
        }
        val saleEntity = SaleEntity(
            id = order.id,
            branchCode = order.locationId.orEmpty().ifBlank { existing?.branchCode.orEmpty() },
            branchName = order.locationName.orEmpty().ifBlank { existing?.branchName.orEmpty() },
            posTerminal = order.channel,
            cashier = order.cashierName.ifBlank { existing?.cashier.orEmpty() },
            customer = order.customerName.ifBlank { existing?.customer.orEmpty().ifBlank { "Walk-in Customer" } },
            paymentMethod = order.paymentMethod.ifBlank { matchedReceipt?.paymentMethod ?: existing?.paymentMethod.orEmpty().ifBlank { "POS" } },
            paymentRef = order.paymentRef.ifBlank { matchedReceipt?.receiptNumber ?: existing?.paymentRef.orEmpty().ifBlank { order.orderNumber } },
            timestampLabel = timestampLabel.ifBlank { existing?.timestampLabel.orEmpty() },
            timeShort = timeShort.ifBlank { existing?.timeShort.orEmpty() },
            totalAmount = order.totalCents / 100,
            itemCount = order.itemCount.coerceAtLeast(order.lines.size),
            status = statusLabel,
            orderNumber = order.orderNumber.ifBlank { existing?.orderNumber.orEmpty() },
            locationId = order.locationId.orEmpty().ifBlank { existing?.locationId.orEmpty() },
            currency = order.currency.ifBlank { existing?.currency ?: "KES" },
            invoiceId = order.invoiceId ?: matchedReceipt?.salesInvoiceId ?: existing?.invoiceId,
            receiptNumber = matchedReceipt?.receiptNumber ?: existing?.receiptNumber
        )
        val lineEntities = order.lines.map { line ->
            SaleLineItemEntity(
                saleId = order.id,
                productName = line.description.ifBlank { line.itemId },
                quantity = line.quantity,
                unitPrice = line.unitPriceCents / 100
            )
        }
        dao.upsertSaleWithLines(saleEntity, lineEntities)
    }

    suspend fun reconcileTimeOffRequests(requests: List<TimeOffDto>): List<LeaveRequestEntity> {
        val previousById = dao.getAllLeaveRequests().associateBy { it.id }
        val entities = requests.map { r ->
            val mappedStatus = when (r.status.uppercase(Locale.US)) {
                "APPROVED" -> "Approved"
                "REJECTED", "CANCELLED", "DECLINED" -> "Declined"
                else -> "Pending"
            }
            val mappedType = when (r.leaveType.uppercase(Locale.US)) {
                "VACATION" -> "Annual Leave"
                "SICK" -> "Sick Leave"
                "PERSONAL" -> "Personal Leave"
                else -> r.leaveType
            }
            val startStr = r.startDate.take(10)
            val endStr = r.endDate.take(10)
            val days = if (r.totalMinutes > 0) {
                (r.totalMinutes / 480.0).roundToInt().coerceAtLeast(1)
            } else {
                computeInclusiveDays(startStr, endStr)
            }
            LeaveRequestEntity(
                id = r.id,
                leaveType = mappedType,
                dateRange = if (startStr == endStr) startStr else "$startStr – $endStr",
                daysCount = days,
                status = mappedStatus,
                decisionNote = r.reviewNote,
                staffId = r.staffId,
                reason = r.reason.orEmpty()
            )
        }
        dao.replaceLeaveRequests(entities)
        return entities.filter { req ->
            val prev = previousById[req.id]?.status
            prev == "Pending" && (req.status == "Approved" || req.status == "Declined")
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

    suspend fun markNotificationReadById(id: String): NotificationEntity? {
        val existing = dao.getNotificationById(id) ?: return null
        if (existing.isUnread) {
            dao.markNotificationReadById(id)
        }
        return existing
    }

    suspend fun insertNotificationIfAbsent(notification: NotificationEntity): Boolean {
        if (dao.getNotificationById(notification.id) != null) return false
        dao.insertNotification(notification)
        return true
    }

    suspend fun markAllNotificationsRead() {
        dao.markAllNotificationsRead()
    }

    suspend fun addClockNotification(
        title: String,
        body: String,
        shiftId: String = "",
        station: String = "",
        staffName: String = "",
        category: String = "Shift Clock",
        targetType: String = "SHIFT"
    ): NotificationEntity {
        val entity = NotificationEntity(
            id = "NTF-${System.currentTimeMillis() % 100000}-${(100..999).random()}",
            category = category,
            filterBucket = "Shifts",
            title = title,
            body = body,
            fullMessage = body,
            timeAgo = "Just now",
            timestampFull = "Today · Just now",
            referenceId = shiftId,
            referenceStation = station,
            requestedBy = staffName,
            coveringStaff = staffName,
            isUnread = true,
            isToday = true,
            targetType = targetType
        )
        dao.insertNotification(entity)
        return entity
    }

    suspend fun deleteNotificationById(id: String) {
        dao.deleteNotificationById(id)
    }

    suspend fun reconcileSessions(sessions: List<AuthSessionDto>, currentToken: String?) {
        val entities = sessions.map { s ->
            val deviceLabel = summarizeUserAgent(s.userAgent)
            val timeDate = parseIsoDate(s.updatedAt) ?: parseIsoDate(s.createdAt)
            val timePart = timeDate?.let { SALE_LABEL_FMT.format(it) } ?: s.createdAt.take(16)
            val ipPart = s.ipAddress?.takeIf { it.isNotBlank() } ?: "Unknown IP"
            ActiveSessionEntity(
                id = s.id,
                deviceName = deviceLabel,
                locationAndTime = "$ipPart · $timePart",
                isCurrentDevice = !currentToken.isNullOrBlank() && s.token == currentToken,
                isRevoked = false,
                token = s.token,
                ipAddress = s.ipAddress
            )
        }
        dao.replaceSessions(entities)
    }

    suspend fun reconcileShiftSwaps(swaps: List<ShiftSwapDto>): List<ShiftSwapRequestEntity> {
        val previousByKey = dao.getAllShiftSwaps().associateBy {
            it.serverId.ifBlank { it.approvalId.ifBlank { it.shiftId } }
        }
        val entities = swaps.map { s ->
            val mappedStatus = when (s.status.uppercase(Locale.US)) {
                "APPROVED" -> "Approved"
                "REJECTED", "DECLINED", "CANCELLED" -> "Declined"
                "PENDING_PEER" -> "Pending Peer"
                else -> "Pending"
            }
            val mode = if (s.requestType == "OPEN_POOL" || s.requestType == "OPEN_OFFER") "OpenPool" else "Teammate"
            ShiftSwapRequestEntity(
                shiftId = s.shiftId,
                mode = mode,
                targetTeammate = s.targetName?.takeIf { it.isNotBlank() }
                    ?: if (mode == "OpenPool") "Open Pool" else (s.targetStaffId ?: "Teammate"),
                reason = s.reason.orEmpty(),
                status = mappedStatus,
                approvalId = s.id,
                createdAt = parseIsoDate(s.createdAt)?.time ?: System.currentTimeMillis(),
                serverId = s.id,
                requesterStaffId = s.requesterStaffId,
                requesterName = s.requesterName,
                targetStaffId = s.targetStaffId,
                shiftNumber = s.shiftNumber
            )
        }
        dao.replaceShiftSwaps(entities)
        return entities.filter { swap ->
            val key = swap.serverId.ifBlank { swap.approvalId.ifBlank { swap.shiftId } }
            val prev = previousByKey[key]?.status
            (prev == "Pending" || prev == "Pending Peer") &&
                (swap.status == "Approved" || swap.status == "Declined")
        }
    }

    suspend fun reconcileNotificationsFromServer(
        invitations: List<OrganizationInvitationDto>,
        outboxEvents: List<CommunicationOutboxEventDto>,
        handovers: List<ShiftHandoverDto>,
        swaps: List<ShiftSwapDto>,
        myStaffId: String?,
        staffNotifications: List<StaffNotificationDto> = emptyList()
    ): List<NotificationEntity> {
        val existingAll = dao.getAllNotifications()
        val existingById = existingAll.associateBy { it.id }
        val preservedLocal = existingAll
            .filter { !isServerNotificationId(it.id) }
            .take(40)
        val built = mutableListOf<NotificationEntity>()

        invitations.filter { it.status.equals("pending", ignoreCase = true) }.forEach { inv ->
            val id = "INV-${inv.id}"
            val ts = parseIsoDate(inv.expiresAt)?.let { SALE_LABEL_FMT.format(it) } ?: inv.expiresAt.take(16)
            built.add(
                NotificationEntity(
                    id = id,
                    category = "Invitation",
                    filterBucket = "Shifts",
                    title = "Workspace Invite: ${inv.organizationName.ifBlank { inv.organizationId }}",
                    body = "Invited as ${inv.role}${inv.inviterName?.let { " by $it" } ?: ""}",
                    fullMessage = "You have a pending invitation to join ${inv.organizationName} as ${inv.role}. Expires $ts.",
                    timeAgo = "Pending",
                    timestampFull = ts.ifBlank { "Active Invitation" },
                    referenceId = inv.id,
                    referenceStation = inv.organizationName,
                    requestedBy = inv.inviterName ?: "Workspace Admin",
                    coveringStaff = inv.role,
                    isUnread = existingById[id]?.isUnread ?: true,
                    isToday = true,
                    targetType = "INVITATION"
                )
            )
        }

        swaps.filter {
            it.status.equals("PENDING_PEER", ignoreCase = true) &&
                !myStaffId.isNullOrBlank() &&
                it.targetStaffId == myStaffId
        }.forEach { swap ->
            val id = "SWP-${swap.id}"
            val ts = parseIsoDate(swap.createdAt)?.let { SALE_LABEL_FMT.format(it) } ?: "Today"
            val who = swap.requesterName.ifBlank { "Teammate" }
            val shiftRef = swap.shiftNumber.ifBlank { swap.shiftId }
            built.add(
                NotificationEntity(
                    id = id,
                    category = "Shift Swap",
                    filterBucket = "Shifts",
                    title = "Swap Request from $who",
                    body = "$shiftRef — ${swap.reason?.ifBlank { null } ?: "Tap Schedule to accept or decline."}",
                    fullMessage = "$who requested a shift swap for $shiftRef. ${swap.reason.orEmpty()}",
                    timeAgo = "Action Needed",
                    timestampFull = ts,
                    referenceId = swap.shiftId,
                    referenceStation = shiftRef,
                    requestedBy = who,
                    coveringStaff = swap.targetName ?: "You",
                    isUnread = existingById[id]?.isUnread ?: true,
                    isToday = true,
                    targetType = "SWAP"
                )
            )
        }

        handovers.filter { it.status.equals("SUBMITTED", ignoreCase = true) }.forEach { h ->
            val id = "HND-${h.id}"
            val ts = parseIsoDate(h.createdAt)?.let { SALE_LABEL_FMT.format(it) } ?: "Today"
            val shiftRef = h.shiftNumber.ifBlank { h.shiftId }
            val who = h.submittedByName.ifBlank { "Outgoing Staff" }
            built.add(
                NotificationEntity(
                    id = id,
                    category = "Handover",
                    filterBucket = "Shifts",
                    title = "Shift Handover ($shiftRef)",
                    body = "${h.openWorkItemsCount} carry-over item(s) · Submitted by $who",
                    fullMessage = h.notes?.ifBlank { null } ?: "$who submitted shift handover for $shiftRef with ${h.openWorkItemsCount} open work item(s).",
                    timeAgo = "Recent",
                    timestampFull = ts,
                    referenceId = h.id,
                    referenceStation = shiftRef,
                    requestedBy = who,
                    coveringStaff = shiftRef,
                    isUnread = existingById[id]?.isUnread ?: true,
                    isToday = true,
                    targetType = "HANDOVER"
                )
            )
        }

        outboxEvents.forEach { ev ->
            val id = "OUT-${ev.id}"
            val ts = parseIsoDate(ev.createdAt)?.let { SALE_LABEL_FMT.format(it) } ?: "Today"
            val unread = ev.acknowledgedAt == null && (existingById[id]?.isUnread ?: true)
            val bucket = if (isShiftRelatedOutboxEvent(ev.eventType)) "Shifts" else "Tasks"
            built.add(
                NotificationEntity(
                    id = id,
                    category = ev.severity,
                    filterBucket = bucket,
                    title = ev.title,
                    body = ev.message,
                    fullMessage = "${ev.message}\nChannel: ${ev.channel} · Status: ${ev.deliveryStatus}",
                    timeAgo = ev.deliveryStatus.lowercase().replaceFirstChar { it.uppercaseChar() },
                    timestampFull = ts,
                    referenceId = ev.id,
                    referenceStation = ev.channel,
                    requestedBy = ev.eventType,
                    coveringStaff = ev.target.orEmpty(),
                    isUnread = unread,
                    isToday = true,
                    targetType = "NONE"
                )
            )
        }

        staffNotifications.forEach { n ->
            val id = "NTF-${n.id}"
            val ts = parseIsoDate(n.createdAt)?.let { SALE_LABEL_FMT.format(it) } ?: "Today"
            val categoryUpper = n.category.uppercase(Locale.US)
            val bucket = when (categoryUpper) {
                "SHIFT", "HANDOVER", "LEAVE" -> "Shifts"
                "TASK" -> "Tasks"
                "APPROVAL" -> "Shifts"
                else -> "Tasks"
            }
            val displayCategory = when (categoryUpper) {
                "SHIFT" -> "Shift"
                "HANDOVER" -> "Handover"
                "LEAVE" -> "Leave"
                "TASK" -> if (n.severity.equals("CRITICAL", true) || n.severity.equals("WARNING", true)) "High Priority" else "Task"
                "APPROVAL" -> "Approval"
                else -> "System"
            }
            val resolvedTarget = when (n.targetType?.lowercase(Locale.US)) {
                "staffshift", "shift" -> "SHIFT"
                "shiftswaprequest", "swap" -> "SWAP"
                "workitem", "task" -> "TASK"
                "timeoffrequest", "leave", "approval" -> "APPROVALS"
                "shifthandover", "handover" -> "HANDOVER"
                else -> "NONE"
            }
            built.add(
                NotificationEntity(
                    id = id,
                    category = displayCategory,
                    filterBucket = bucket,
                    title = n.title,
                    body = n.body,
                    fullMessage = n.body,
                    timeAgo = if (n.readAt.isNullOrBlank()) "New" else "Read",
                    timestampFull = ts,
                    referenceId = n.referenceId ?: n.id,
                    referenceStation = displayCategory,
                    requestedBy = "Scace",
                    coveringStaff = "",
                    isUnread = n.readAt.isNullOrBlank(),
                    isToday = true,
                    targetType = resolvedTarget
                )
            )
        }

        val newlyArrivedUnread = built.filter { it.isUnread && it.id !in existingById }
        dao.replaceNotifications(built + preservedLocal)
        return newlyArrivedUnread
    }

    private fun isServerNotificationId(id: String): Boolean {
        return id.startsWith("INV-") ||
            id.startsWith("SWP-") ||
            id.startsWith("HND-") ||
            id.startsWith("OUT-") ||
            id.startsWith("NTF-")
    }

    private fun isShiftRelatedOutboxEvent(eventType: String): Boolean {
        val upper = eventType.uppercase(Locale.US)
        return upper.contains("SHIFT") ||
            upper.contains("ATTENDANCE") ||
            upper.contains("CLOCK") ||
            upper.contains("HANDOVER") ||
            upper.contains("SWAP") ||
            upper.contains("TIME_OFF") ||
            upper.contains("LEAVE")
    }

    suspend fun revokeSession(session: ActiveSessionEntity) {
        dao.updateSession(session.copy(isRevoked = true))
    }

    private fun summarizeUserAgent(ua: String?): String {
        val raw = ua?.trim().orEmpty()
        if (raw.isBlank()) return "Scace Device Session"
        return when {
            raw.contains("Scace", ignoreCase = true) || raw.contains("okhttp", ignoreCase = true) -> "Scace Android App"
            raw.contains("Android", ignoreCase = true) -> "Android Browser"
            raw.contains("iPhone", ignoreCase = true) || raw.contains("iPad", ignoreCase = true) -> "iOS Device"
            raw.contains("Chrome", ignoreCase = true) -> "Chrome Web"
            raw.contains("Firefox", ignoreCase = true) -> "Firefox Web"
            raw.contains("Safari", ignoreCase = true) -> "Safari Web"
            else -> raw.take(36)
        }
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

    companion object {
        private val ISO_FORMATS = arrayOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSSZ",
            "yyyy-MM-dd'T'HH:mm:ssZ",
            "yyyy-MM-dd"
        )
        private val DATE_LABEL_FMT = SimpleDateFormat("EEE, MMM dd", Locale.US)
        private val DAY_SHORT_FMT = SimpleDateFormat("EEE", Locale.US)
        private val TIME_HM_FMT = SimpleDateFormat("HH:mm", Locale.US)
        private val YYYY_MM_DD_FMT = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        private val SALE_LABEL_FMT = SimpleDateFormat("MMM dd, yyyy · HH:mm", Locale.US)

        fun parseIsoDate(raw: String?): Date? {
            if (raw.isNullOrBlank()) return null
            val cleaned = raw.trim()
            for (pattern in ISO_FORMATS) {
                val fmt = SimpleDateFormat(pattern, Locale.US).apply {
                    if (pattern.endsWith("'Z'")) {
                        timeZone = TimeZone.getTimeZone("UTC")
                    }
                }
                val parsed = runCatching { fmt.parse(cleaned) }.getOrNull()
                if (parsed != null) return parsed
            }
            return null
        }

        fun computeInclusiveDays(startDate: String, endDate: String): Int {
            val s = parseIsoDate(startDate)
            val e = parseIsoDate(endDate)
            if (s != null && e != null) {
                val diff = ((e.time - s.time) / 86_400_000L).toInt() + 1
                return diff.coerceAtLeast(1)
            }
            return 1
        }
    }
}
