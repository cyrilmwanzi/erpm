package android.scace.io.auth

import android.scace.io.data.local.PasskeyEntity
import android.scace.io.platform.PasskeyRegistrationResult
import android.scace.io.platform.ScacePasskeyManager
import android.scace.io.platform.ServerPasskeyAuthOutcome
import java.util.UUID

/**
 * In-memory offline mock implementation of Scace Auth & Scace API for explicit
 * offline demos and unit testing without making live network calls.
 */
class MockScaceAuthBackend {
    private val lock = Any()

    private val defaultOrganizations = listOf(
        OrganizationMembership(
            id = "org_central_hub",
            name = "Central Hub",
            slug = "central-hub",
            role = "admin"
        ),
        OrganizationMembership(
            id = "org_mombasa_depot",
            name = "Mombasa Depot",
            slug = "mombasa-depot",
            role = "manager"
        ),
        OrganizationMembership(
            id = "org_westlands_express",
            name = "Westlands Express",
            slug = "westlands-express",
            role = "staff"
        )
    )

    private var currentUser: ScaceUserSummary = ScaceUserSummary(
        id = "EMP-0419",
        email = "elena.rostova@scace.io",
        name = "Elena Rostova",
        emailVerified = true
    )
    private var activeOrganizationId: String = defaultOrganizations.first().id
    private val serverPasskeys = mutableListOf<ServerPasskeyRecord>()
    private val syncedApprovals = mutableMapOf<String, RemoteApprovalDto>()
    private var activeDeviceSession: DeviceCheckInState? = null
    private var activeAttendance: AttendanceLogDto? = null
    private val workShifts = mutableListOf(
        WorkShiftDto(
            id = "shift_mock_01",
            shiftNumber = "SHF-1001",
            title = "Morning Operations Shift",
            staffId = "staff_mock_01",
            staffDisplayName = "Elena Rostova",
            locationId = "loc_mock_01",
            locationName = "Central Hub",
            workCenterName = "Dispatch Bay A",
            shiftDate = "2026-12-06T00:00:00.000Z",
            startAt = "2026-12-06T08:00:00.000Z",
            endAt = "2026-12-06T16:30:00.000Z",
            plannedWorkMinutes = 480,
            plannedBreakMinutes = 30,
            status = "PUBLISHED"
        )
    )
    private val workItems = mutableListOf(
        WorkItemDto(
            id = "wi_mock_01",
            itemNumber = "WI-1001",
            title = "Morning Dock Readiness Check",
            description = "Inspect bay seals and scanner battery docks",
            status = "TODO",
            priority = "HIGH",
            locationId = "loc_mock_01",
            locationName = "Central Hub",
            assignedStaffId = "staff_mock_01",
            assignedStaffName = "Elena Rostova",
            staffShiftId = "shift_mock_01",
            estimatedMinutes = 30,
            checklist = listOf(
                WorkItemChecklistDto("step_1", "Inspect loading dock safety latches", false),
                WorkItemChecklistDto("step_2", "Verify handheld scanner sync", false)
            )
        )
    )
    private val locations = mutableListOf(
        LocationDto(
            id = "loc_mock_01",
            code = "BR-001",
            name = "Central Hub",
            type = "WAREHOUSE",
            status = "ACTIVE",
            addressLine1 = "Industrial Area Rd",
            city = "Nairobi",
            geofenceRadiusMeters = 150,
            isDefault = true
        )
    )
    private val orders = mutableListOf<OrderDto>()
    private val receipts = mutableListOf<ReceiptDto>()
    private val timeOffRequests = mutableListOf<TimeOffDto>()

    fun sendVerificationOtp(email: String, purpose: EmailOtpPurpose): OtpActionResult {
        val normalized = email.trim()
        val atIdx = normalized.indexOf('@')
        if (atIdx <= 0 || atIdx >= normalized.lastIndex) {
            return OtpActionResult.Error("Enter a valid email address.", 400)
        }
        return OtpActionResult.Success(
            "Mock OTP ready for $normalized (${purpose.wireValue}). Enter any 6 digits (e.g. 123456)."
        )
    }

    fun signInWithEmailOtp(email: String, otp: String): EmailSignInResult {
        val normalized = email.trim()
        val code = otp.trim()
        val atIdx = normalized.indexOf('@')
        if (atIdx <= 0 || atIdx >= normalized.lastIndex) {
            return EmailSignInResult.Error("Enter a valid email address.", 400)
        }
        if (code.length != 6 || !code.all(Char::isDigit)) {
            return EmailSignInResult.Error("Enter any 6-digit numeric code in Mock Mode (e.g. 123456).", 400)
        }
        synchronized(lock) {
            currentUser = buildUserFromEmail(normalized)
            ensureDefaultPasskeySeededLocked()
            return EmailSignInResult.Success(
                token = "mock_token_otp_${UUID.randomUUID().toString().take(8)}",
                user = currentUser
            )
        }
    }

    fun signInWithPasskey(emailHint: String?): ServerPasskeyAuthOutcome {
        synchronized(lock) {
            val targetEmail = emailHint?.trim()?.takeIf { it.contains("@") }
                ?: currentUser.email.ifBlank { "elena.rostova@scace.io" }
            currentUser = buildUserFromEmail(targetEmail)
            ensureDefaultPasskeySeededLocked()
            val nowLabel = ScacePasskeyManager.formatNowTimestamp()
            if (serverPasskeys.isNotEmpty()) {
                serverPasskeys[0] = serverPasskeys[0].copy(lastUsedAt = nowLabel)
            }
            val result = PasskeyAuthVerifyResult(
                token = "mock_token_passkey_${UUID.randomUUID().toString().take(8)}",
                expiresAt = null,
                user = currentUser,
                activeOrganizationId = activeOrganizationId,
                organizations = defaultOrganizations
            )
            return ServerPasskeyAuthOutcome.Success(result)
        }
    }

    fun registerPasskey(
        passkeyLabel: String,
        staffId: String,
        userEmail: String
    ): PasskeyRegistrationResult {
        synchronized(lock) {
            val nowLabel = ScacePasskeyManager.formatNowTimestamp()
            val credId = "mock_cred_${UUID.randomUUID().toString().take(8)}"
            val recordId = "pk_${UUID.randomUUID().toString().take(8)}"
            val resolvedLabel = passkeyLabel.trim().ifBlank { "Mock Android Passkey" }

            val serverRecord = ServerPasskeyRecord(
                id = recordId,
                credentialId = credId,
                name = resolvedLabel,
                rpId = ScacePasskeyManager.RP_ID,
                authenticatorAttachment = "platform",
                backedUp = true,
                createdAt = nowLabel,
                lastUsedAt = null
            )
            serverPasskeys.add(0, serverRecord)

            val entity = PasskeyEntity(
                credentialId = credId,
                label = resolvedLabel,
                providerName = "Mock Passkey Provider",
                rpId = ScacePasskeyManager.RP_ID,
                userEmail = userEmail.ifBlank { currentUser.email },
                staffId = staffId.ifBlank { currentUser.id },
                authenticatorAttachment = "platform",
                isSynced = true,
                createdAtLabel = nowLabel,
                lastUsedLabel = "Registered $nowLabel (Mock)",
                rawResponseJson = """{"id":"$credId","type":"public-key","mock":true}"""
            )
            return PasskeyRegistrationResult.Success(entity)
        }
    }

    fun fetchMe(organizationId: String? = null, fallbackUser: ScaceUserSummary? = null): MeProfileResult {
        synchronized(lock) {
            if (fallbackUser != null && fallbackUser.email.isNotBlank()) {
                currentUser = fallbackUser
            }
            if (!organizationId.isNullOrBlank() && defaultOrganizations.any { it.id == organizationId }) {
                activeOrganizationId = organizationId
            }
            return MeProfileResult(
                user = currentUser,
                activeOrganizationId = activeOrganizationId,
                organizations = defaultOrganizations
            )
        }
    }

    fun setActiveOrganization(organizationId: String): ApiCallResult<Unit> {
        synchronized(lock) {
            val match = defaultOrganizations.firstOrNull { it.id == organizationId }
                ?: return ApiCallResult.Error("Mock organization '$organizationId' not found.", 404)
            activeOrganizationId = match.id
            return ApiCallResult.Success(Unit)
        }
    }

    fun listPasskeys(): ApiCallResult<List<ServerPasskeyRecord>> {
        synchronized(lock) {
            ensureDefaultPasskeySeededLocked()
            return ApiCallResult.Success(serverPasskeys.toList())
        }
    }

    fun renamePasskey(passkeyId: String, newName: String): ApiCallResult<Unit> {
        synchronized(lock) {
            val idx = serverPasskeys.indexOfFirst { it.id == passkeyId || it.credentialId == passkeyId }
            if (idx >= 0) {
                serverPasskeys[idx] = serverPasskeys[idx].copy(name = newName.trim())
            }
            return ApiCallResult.Success(Unit)
        }
    }

    fun deletePasskey(passkeyId: String): ApiCallResult<Unit> {
        synchronized(lock) {
            serverPasskeys.removeAll { it.id == passkeyId || it.credentialId == passkeyId }
            return ApiCallResult.Success(Unit)
        }
    }

    fun getAndroidPasskeyConfig(): ApiCallResult<AndroidPasskeyServerConfig> {
        return ApiCallResult.Success(
            AndroidPasskeyServerConfig(
                packageName = "android.scace.io",
                rpId = ScacePasskeyManager.RP_ID,
                rpName = ScacePasskeyManager.RP_NAME,
                sha256Fingerprints = listOf(ScacePasskeyManager.DEBUG_SHA256_FINGERPRINT),
                assetLinksUrl = ScacePasskeyManager.ASSET_LINKS_URL
            )
        )
    }

    fun fetchApprovals(): ApiCallResult<List<RemoteApprovalDto>> {
        synchronized(lock) {
            return ApiCallResult.Success(syncedApprovals.values.toList())
        }
    }

    fun submitApprovalDecision(
        approvalId: String,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<RemoteApprovalDto?> {
        synchronized(lock) {
            val existing = syncedApprovals[approvalId]
            val updated = (existing ?: RemoteApprovalDto(
                id = approvalId,
                title = "Approval $approvalId",
                subtitle = "",
                category = "Request",
                description = "",
                status = decision,
                organizationId = activeOrganizationId
            )).copy(
                status = decision,
                reviewedBy = reviewedBy,
                reviewedAt = ScacePasskeyManager.formatNowTimestamp(),
                decisionNote = note
            )
            syncedApprovals[approvalId] = updated
            return ApiCallResult.Success(updated)
        }
    }

    fun submitBulkApprovalDecisions(
        approvalIds: List<String>,
        decision: String,
        note: String?,
        reviewedBy: String
    ): ApiCallResult<List<RemoteApprovalDto>> {
        val results = approvalIds.mapNotNull { id ->
            (submitApprovalDecision(id, decision, note, reviewedBy) as? ApiCallResult.Success)?.data
        }
        return ApiCallResult.Success(results)
    }

    fun fetchStaffMe(): ApiCallResult<StaffProfileDto> = synchronized(lock) {
        ApiCallResult.Success(
            StaffProfileDto(
                id = "staff_mock_01",
                employeeCode = currentUser.id,
                displayName = currentUser.name,
                workEmail = currentUser.email,
                locationId = "loc_mock_01",
                locationName = "Central Hub"
            )
        )
    }

    fun updateStaffMe(displayName: String?, phone: String?): ApiCallResult<StaffProfileDto> = synchronized(lock) {
        if (!displayName.isNullOrBlank()) {
            currentUser = currentUser.copy(name = displayName.trim())
        }
        ApiCallResult.Success(
            StaffProfileDto(
                id = "staff_mock_01",
                employeeCode = currentUser.id,
                displayName = currentUser.name,
                workEmail = currentUser.email,
                phone = phone.orEmpty(),
                locationId = "loc_mock_01",
                locationName = "Central Hub"
            )
        )
    }

    fun listStaff(): ApiCallResult<List<StaffProfileDto>> = synchronized(lock) {
        ApiCallResult.Success(
            listOf(
                StaffProfileDto(
                    id = "staff_mock_01",
                    employeeCode = currentUser.id,
                    displayName = currentUser.name,
                    workEmail = currentUser.email,
                    jobTitle = "Operations Lead",
                    locationId = "loc_mock_01",
                    locationName = "Central Hub"
                )
            )
        )
    }

    fun listDevices(): ApiCallResult<List<DeviceSummaryDto>> = ApiCallResult.Success(
        listOf(
            DeviceSummaryDto(
                id = "dev_mock_01",
                name = "Dispatch Scanner #1",
                deviceCode = "DEV-001",
                deviceType = "ANDROID",
                locationId = "loc_mock_01",
                locationName = "Central Hub"
            )
        )
    )

    fun checkInDevice(deviceId: String?): ApiCallResult<DeviceCheckInState> = synchronized(lock) {
        val state = DeviceCheckInState(
            checkInSessionId = "chk_${UUID.randomUUID().toString().take(8)}",
            checkInToken = "mock_chk_${UUID.randomUUID().toString().take(8)}",
            deviceId = deviceId ?: "dev_mock_01",
            deviceName = "Dispatch Scanner #1",
            deviceCode = "DEV-001",
            locationId = "loc_mock_01",
            locationName = "Central Hub",
            staffId = "staff_mock_01",
            staffDisplayName = currentUser.name,
            employeeCode = currentUser.id
        )
        activeDeviceSession = state
        ApiCallResult.Success(state)
    }

    fun checkOutDevice(): ApiCallResult<Unit> = synchronized(lock) {
        activeDeviceSession = null
        ApiCallResult.Success(Unit)
    }

    fun updateStaffDeviceCredential(): ApiCallResult<Unit> = ApiCallResult.Success(Unit)

    fun fetchShiftWorkspace(): ApiCallResult<ShiftWorkspaceDto> = synchronized(lock) {
        ApiCallResult.Success(
            ShiftWorkspaceDto(
                staff = (fetchStaffMe() as ApiCallResult.Success).data,
                policy = ShiftAttendancePolicyDto(),
                activeAttendance = activeAttendance,
                activeOrUpcomingShift = workShifts.firstOrNull(),
                shiftWorkItems = workItems.toList()
            )
        )
    }

    fun listWorkShifts(): ApiCallResult<List<WorkShiftDto>> = synchronized(lock) {
        ApiCallResult.Success(workShifts.toList())
    }

    fun claimWorkShift(shiftId: String): ApiCallResult<WorkShiftDto> = synchronized(lock) {
        val idx = workShifts.indexOfFirst { it.id == shiftId }
        val updated = (workShifts.getOrNull(idx) ?: WorkShiftDto(id = shiftId)).copy(
            staffId = "staff_mock_01",
            staffDisplayName = currentUser.name,
            status = "PUBLISHED"
        )
        if (idx >= 0) workShifts[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun createShiftSwap(shiftId: String, requestType: String, targetStaffId: String?, reason: String?): ApiCallResult<ShiftSwapDto> =
        ApiCallResult.Success(
            ShiftSwapDto(
                id = "swap_${UUID.randomUUID().toString().take(8)}",
                shiftId = shiftId,
                requestType = requestType,
                requesterStaffId = "staff_mock_01",
                requesterName = currentUser.name,
                targetStaffId = targetStaffId,
                status = "PENDING_APPROVAL",
                reason = reason
            )
        )

    fun clockInAttendance(shiftId: String?, locationId: String?): ApiCallResult<AttendanceLogDto> = synchronized(lock) {
        val log = AttendanceLogDto(
            id = "att_${UUID.randomUUID().toString().take(8)}",
            shiftId = shiftId ?: workShifts.firstOrNull()?.id,
            staffId = "staff_mock_01",
            locationId = locationId ?: "loc_mock_01",
            status = "CLOCKED_IN",
            clockInAt = "2026-12-06T08:00:00.000Z"
        )
        activeAttendance = log
        ApiCallResult.Success(log)
    }

    fun toggleAttendanceBreak(attendanceId: String, action: String): ApiCallResult<AttendanceLogDto> = synchronized(lock) {
        val nextStatus = if (action == "START") "ON_BREAK" else "CLOCKED_IN"
        val updated = (activeAttendance ?: AttendanceLogDto(id = attendanceId)).copy(status = nextStatus)
        activeAttendance = updated
        ApiCallResult.Success(updated)
    }

    fun clockOutAttendance(attendanceId: String): ApiCallResult<AttendanceLogDto> = synchronized(lock) {
        val running = workItems.filter { it.runningTimerId != null }
        if (running.isNotEmpty()) {
            return@synchronized ApiCallResult.Error(
                message = "Stop running work item timers before clocking out.",
                statusCode = 409,
                errorCode = "UNCLOSED_WORK_ITEM_TIMERS",
                detailIds = running.map { it.id }
            )
        }
        val completed = (activeAttendance ?: AttendanceLogDto(id = attendanceId)).copy(
            status = "CLOCKED_OUT",
            clockOutAt = "2026-12-06T16:30:00.000Z"
        )
        activeAttendance = null
        ApiCallResult.Success(completed)
    }

    fun acknowledgeHandover(handoverId: String, status: String, note: String?): ApiCallResult<ShiftHandoverDto> =
        ApiCallResult.Success(
            ShiftHandoverDto(
                id = handoverId,
                shiftId = workShifts.firstOrNull()?.id.orEmpty(),
                status = status,
                notes = note
            )
        )

    fun listWorkItems(): ApiCallResult<List<WorkItemDto>> = synchronized(lock) {
        ApiCallResult.Success(workItems.toList())
    }

    fun createWorkItem(title: String, description: String?, priority: String): ApiCallResult<WorkItemDto> = synchronized(lock) {
        val item = WorkItemDto(
            id = "wi_${UUID.randomUUID().toString().take(8)}",
            itemNumber = "WI-${1000 + workItems.size + 1}",
            title = title,
            description = description.orEmpty(),
            status = "TODO",
            priority = priority,
            locationId = "loc_mock_01",
            locationName = "Central Hub",
            assignedStaffId = "staff_mock_01",
            assignedStaffName = currentUser.name
        )
        workItems.add(0, item)
        ApiCallResult.Success(item)
    }

    fun updateWorkItemChecklist(workItemId: String, checklist: List<WorkItemChecklistDto>): ApiCallResult<WorkItemDto> = synchronized(lock) {
        val idx = workItems.indexOfFirst { it.id == workItemId }
        val updated = (workItems.getOrNull(idx) ?: WorkItemDto(id = workItemId, title = "Work Item")).copy(checklist = checklist)
        if (idx >= 0) workItems[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun updateWorkItemStatus(workItemId: String, status: String): ApiCallResult<WorkItemDto> = synchronized(lock) {
        val idx = workItems.indexOfFirst { it.id == workItemId }
        val updated = (workItems.getOrNull(idx) ?: WorkItemDto(id = workItemId, title = "Work Item")).copy(status = status)
        if (idx >= 0) workItems[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun submitWorkItemForReview(workItemId: String): ApiCallResult<WorkItemDto> =
        updateWorkItemStatus(workItemId, "IN_REVIEW")

    fun reviewWorkItem(workItemId: String, decision: String, note: String?): ApiCallResult<WorkItemDto> = synchronized(lock) {
        val targetStatus = if (decision == "APPROVE") "COMPLETED" else "REWORK"
        val idx = workItems.indexOfFirst { it.id == workItemId }
        val existing = workItems.getOrNull(idx) ?: WorkItemDto(id = workItemId, title = "Work Item")
        val updated = existing.copy(
            status = targetStatus,
            supervisorNote = note ?: existing.supervisorNote,
            reworkCount = if (decision == "REJECT") existing.reworkCount + 1 else existing.reworkCount
        )
        if (idx >= 0) workItems[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun startWorkItemTimer(workItemId: String): ApiCallResult<WorkItemTimerDto> = synchronized(lock) {
        val timerId = "tmr_${UUID.randomUUID().toString().take(8)}"
        val idx = workItems.indexOfFirst { it.id == workItemId }
        if (idx >= 0) {
            workItems[idx] = workItems[idx].copy(
                runningTimerId = timerId,
                runningTimerStartedAt = "2026-12-06T09:00:00.000Z",
                status = "IN_PROGRESS"
            )
        }
        ApiCallResult.Success(
            WorkItemTimerDto(
                id = timerId,
                workItemId = workItemId,
                startedAt = "2026-12-06T09:00:00.000Z",
                isRunning = true
            )
        )
    }

    fun stopWorkItemTimer(workItemId: String, entryId: String): ApiCallResult<WorkItemTimerDto> = synchronized(lock) {
        val idx = workItems.indexOfFirst { it.id == workItemId }
        if (idx >= 0) {
            workItems[idx] = workItems[idx].copy(
                runningTimerId = null,
                runningTimerStartedAt = null,
                actualMinutes = workItems[idx].actualMinutes + 15
            )
        }
        ApiCallResult.Success(
            WorkItemTimerDto(
                id = entryId,
                workItemId = workItemId,
                endedAt = "2026-12-06T09:15:00.000Z",
                durationMinutes = 15,
                isRunning = false
            )
        )
    }

    fun uploadStorageObject(filename: String, mimeType: String, sizeBytes: Long, entityType: String, entityId: String?): ApiCallResult<UploadedStorageObjectDto> {
        val id = "obj_${UUID.randomUUID().toString().take(8)}"
        return ApiCallResult.Success(
            UploadedStorageObjectDto(
                id = id,
                filename = filename,
                mimeType = mimeType,
                sizeBytes = sizeBytes,
                entityType = entityType,
                entityId = entityId,
                contentUrl = "mock://storage/$id"
            )
        )
    }

    fun listTimeOff(): ApiCallResult<List<TimeOffDto>> = synchronized(lock) {
        ApiCallResult.Success(timeOffRequests.toList())
    }

    fun createTimeOff(leaveType: String, startDate: String, endDate: String, reason: String?): ApiCallResult<TimeOffDto> = synchronized(lock) {
        val req = TimeOffDto(
            id = "to_${UUID.randomUUID().toString().take(8)}",
            staffId = "staff_mock_01",
            staffName = currentUser.name,
            leaveType = leaveType,
            startDate = startDate,
            endDate = endDate,
            status = "PENDING",
            reason = reason
        )
        timeOffRequests.add(0, req)
        ApiCallResult.Success(req)
    }

    fun decideTimeOff(requestId: String, approve: Boolean, reviewNote: String?): ApiCallResult<TimeOffDto> = synchronized(lock) {
        val idx = timeOffRequests.indexOfFirst { it.id == requestId }
        val status = if (approve) "APPROVED" else "REJECTED"
        val updated = (timeOffRequests.getOrNull(idx) ?: TimeOffDto(id = requestId)).copy(
            status = status,
            reviewNote = reviewNote
        )
        if (idx >= 0) timeOffRequests[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun listLocations(): ApiCallResult<List<LocationDto>> = synchronized(lock) {
        ApiCallResult.Success(locations.toList())
    }

    fun updateLocationStatus(locationId: String, status: String): ApiCallResult<LocationDto> = synchronized(lock) {
        val idx = locations.indexOfFirst { it.id == locationId }
        val updated = (locations.getOrNull(idx) ?: LocationDto(id = locationId, code = "BR", name = "Branch")).copy(status = status)
        if (idx >= 0) locations[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun listOrders(): ApiCallResult<List<OrderDto>> = synchronized(lock) {
        ApiCallResult.Success(orders.toList())
    }

    fun listReceipts(): ApiCallResult<List<ReceiptDto>> = synchronized(lock) {
        ApiCallResult.Success(receipts.toList())
    }

    fun cancelOrder(orderId: String): ApiCallResult<OrderDto> = synchronized(lock) {
        val idx = orders.indexOfFirst { it.id == orderId }
        val updated = (orders.getOrNull(idx) ?: OrderDto(id = orderId)).copy(status = "CANCELLED")
        if (idx >= 0) orders[idx] = updated
        ApiCallResult.Success(updated)
    }

    fun voidInvoice(): ApiCallResult<Unit> = ApiCallResult.Success(Unit)

    private fun ensureDefaultPasskeySeededLocked() {
        if (serverPasskeys.isEmpty()) {
            serverPasskeys.add(
                ServerPasskeyRecord(
                    id = "pk_mock_default",
                    credentialId = "cred_mock_default_device",
                    name = "Mock Android Passkey (Test Device)",
                    rpId = ScacePasskeyManager.RP_ID,
                    authenticatorAttachment = "platform",
                    backedUp = true,
                    createdAt = ScacePasskeyManager.formatNowTimestamp(),
                    lastUsedAt = null
                )
            )
        }
    }

    private fun buildUserFromEmail(email: String): ScaceUserSummary {
        val localPart = email.substringBefore("@").trim()
        val displayName = localPart
            .split(".", "_", "-")
            .filter { it.isNotBlank() }
            .joinToString(" ") { part ->
                part.replaceFirstChar { ch -> ch.uppercaseChar() }
            }
            .ifBlank { "Scace Tester" }

        return ScaceUserSummary(
            id = "EMP-${(email.hashCode() and 0x7FFF).toString().padStart(4, '0')}",
            email = email,
            name = displayName,
            emailVerified = true
        )
    }
}
