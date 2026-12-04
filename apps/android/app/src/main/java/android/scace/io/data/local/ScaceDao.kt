package android.scace.io.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface ScaceDao {
    @Query("SELECT * FROM shifts")
    fun observeShifts(): Flow<List<ShiftEntity>>

    @Query("SELECT * FROM shifts WHERE id = :shiftId LIMIT 1")
    suspend fun getShiftById(shiftId: String): ShiftEntity?

    @Query("SELECT COUNT(*) FROM shifts")
    suspend fun countShifts(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertShifts(shifts: List<ShiftEntity>)

    @Update
    suspend fun updateShift(shift: ShiftEntity)

    @Query("SELECT * FROM team_members")
    fun observeTeamMembers(): Flow<List<TeamMemberEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTeamMembers(members: List<TeamMemberEntity>)

    @Query("SELECT * FROM tasks ORDER BY CASE WHEN status = 'Completed' THEN 1 ELSE 0 END, id DESC")
    fun observeTasks(): Flow<List<TaskEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTasks(tasks: List<TaskEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTask(task: TaskEntity)

    @Update
    suspend fun updateTask(task: TaskEntity)

    @Query("SELECT * FROM task_checklist_items")
    fun observeAllChecklistItems(): Flow<List<TaskChecklistItemEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertChecklistItems(items: List<TaskChecklistItemEntity>)

    @Update
    suspend fun updateChecklistItem(item: TaskChecklistItemEntity)

    @Query("SELECT * FROM branches ORDER BY code ASC")
    fun observeBranches(): Flow<List<BranchEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBranches(branches: List<BranchEntity>)

    @Update
    suspend fun updateBranch(branch: BranchEntity)

    @Query("SELECT * FROM sales ORDER BY id DESC")
    fun observeSales(): Flow<List<SaleEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSales(sales: List<SaleEntity>)

    @Update
    suspend fun updateSale(sale: SaleEntity)

    @Query("SELECT * FROM sale_line_items")
    fun observeSaleLineItems(): Flow<List<SaleLineItemEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSaleLineItems(items: List<SaleLineItemEntity>)

    @Query("SELECT * FROM approval_requests ORDER BY CASE WHEN status = 'Pending' THEN 0 ELSE 1 END, id ASC")
    fun observeApprovals(): Flow<List<ApprovalRequestEntity>>

    @Query("SELECT * FROM approval_requests WHERE id = :id LIMIT 1")
    suspend fun getApprovalById(id: String): ApprovalRequestEntity?

    @Query("SELECT * FROM approval_requests WHERE syncState = 'PENDING_SYNC'")
    suspend fun getApprovalsPendingSync(): List<ApprovalRequestEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertApprovals(approvals: List<ApprovalRequestEntity>)

    @Update
    suspend fun updateApproval(approval: ApprovalRequestEntity)

    @Update
    suspend fun updateApprovals(approvals: List<ApprovalRequestEntity>)

    @Query("UPDATE approval_requests SET syncState = :syncState WHERE id IN (:ids)")
    suspend fun updateApprovalsSyncState(ids: List<String>, syncState: String)

    @Query("SELECT * FROM leave_requests ORDER BY id DESC")
    fun observeLeaveRequests(): Flow<List<LeaveRequestEntity>>

    @Query("SELECT * FROM leave_requests WHERE id = :id LIMIT 1")
    suspend fun getLeaveRequestById(id: String): LeaveRequestEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLeaveRequests(requests: List<LeaveRequestEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLeaveRequest(request: LeaveRequestEntity)

    @Query("UPDATE leave_requests SET status = :status, decisionNote = :decisionNote WHERE id = :id")
    suspend fun updateLeaveStatusById(id: String, status: String, decisionNote: String?)

    @Query("SELECT * FROM notifications ORDER BY isToday DESC, id DESC")
    fun observeNotifications(): Flow<List<NotificationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotifications(notifications: List<NotificationEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNotification(notification: NotificationEntity)

    @Update
    suspend fun updateNotification(notification: NotificationEntity)

    @Query("UPDATE notifications SET isUnread = 0")
    suspend fun markAllNotificationsRead()

    @Query("SELECT * FROM active_sessions ORDER BY isCurrentDevice DESC")
    fun observeSessions(): Flow<List<ActiveSessionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSessions(sessions: List<ActiveSessionEntity>)

    @Update
    suspend fun updateSession(session: ActiveSessionEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertShiftSwap(swap: ShiftSwapRequestEntity)

    @Query("SELECT * FROM shift_swap_requests ORDER BY createdAt DESC")
    fun observeShiftSwaps(): Flow<List<ShiftSwapRequestEntity>>

    @Query("UPDATE shift_swap_requests SET status = :status WHERE approvalId = :approvalId")
    suspend fun updateShiftSwapStatusByApprovalId(approvalId: String, status: String)

    @Transaction
    suspend fun applyApprovalDecisionsTransaction(
        updatedApprovals: List<ApprovalRequestEntity>,
        leaveStatusUpdates: List<Triple<String, String, String?>>,
        swapStatusUpdates: List<Pair<String, String>>,
        shiftUpdates: List<ShiftEntity>,
        notifications: List<NotificationEntity>
    ) {
        if (updatedApprovals.isNotEmpty()) {
            updateApprovals(updatedApprovals)
        }
        leaveStatusUpdates.forEach { (leaveId, status, note) ->
            updateLeaveStatusById(leaveId, status, note)
        }
        swapStatusUpdates.forEach { (approvalId, status) ->
            updateShiftSwapStatusByApprovalId(approvalId, status)
        }
        shiftUpdates.forEach { shift ->
            updateShift(shift)
        }
        if (notifications.isNotEmpty()) {
            insertNotifications(notifications)
        }
    }

    @Query("SELECT * FROM registered_passkeys ORDER BY createdAtLabel DESC")
    fun observePasskeys(): Flow<List<PasskeyEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPasskey(passkey: PasskeyEntity)

    @Update
    suspend fun updatePasskey(passkey: PasskeyEntity)

    @Query("DELETE FROM registered_passkeys WHERE credentialId = :credentialId")
    suspend fun deletePasskeyById(credentialId: String)

    @Query("UPDATE registered_passkeys SET lastUsedLabel = :lastUsedLabel WHERE credentialId = :credentialId")
    suspend fun markPasskeyUsed(credentialId: String, lastUsedLabel: String)
}
