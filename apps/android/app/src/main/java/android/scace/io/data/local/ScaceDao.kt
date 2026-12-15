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

    @Query("DELETE FROM shifts")
    suspend fun deleteAllShifts()

    @Transaction
    suspend fun replaceShifts(shifts: List<ShiftEntity>) {
        deleteAllShifts()
        if (shifts.isNotEmpty()) insertShifts(shifts)
    }

    @Query("SELECT * FROM team_members")
    fun observeTeamMembers(): Flow<List<TeamMemberEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTeamMembers(members: List<TeamMemberEntity>)

    @Query("DELETE FROM team_members")
    suspend fun deleteAllTeamMembers()

    @Transaction
    suspend fun replaceTeamMembers(members: List<TeamMemberEntity>) {
        deleteAllTeamMembers()
        if (members.isNotEmpty()) insertTeamMembers(members)
    }

    @Query("SELECT * FROM tasks ORDER BY CASE WHEN status = 'Completed' THEN 1 ELSE 0 END, id DESC")
    fun observeTasks(): Flow<List<TaskEntity>>

    @Query("SELECT * FROM tasks")
    suspend fun getAllTasks(): List<TaskEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTasks(tasks: List<TaskEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTask(task: TaskEntity)

    @Update
    suspend fun updateTask(task: TaskEntity)

    @Query("DELETE FROM tasks")
    suspend fun deleteAllTasks()

    @Query("SELECT * FROM task_checklist_items")
    fun observeAllChecklistItems(): Flow<List<TaskChecklistItemEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertChecklistItems(items: List<TaskChecklistItemEntity>)

    @Update
    suspend fun updateChecklistItem(item: TaskChecklistItemEntity)

    @Query("DELETE FROM task_checklist_items")
    suspend fun deleteAllChecklistItems()

    @Transaction
    suspend fun replaceWorkItems(tasks: List<TaskEntity>, checklistItems: List<TaskChecklistItemEntity>) {
        deleteAllChecklistItems()
        deleteAllTasks()
        if (tasks.isNotEmpty()) insertTasks(tasks)
        if (checklistItems.isNotEmpty()) insertChecklistItems(checklistItems)
    }

    @Query("SELECT * FROM branches ORDER BY code ASC")
    fun observeBranches(): Flow<List<BranchEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBranches(branches: List<BranchEntity>)

    @Update
    suspend fun updateBranch(branch: BranchEntity)

    @Query("DELETE FROM branches")
    suspend fun deleteAllBranches()

    @Transaction
    suspend fun replaceBranches(branches: List<BranchEntity>) {
        deleteAllBranches()
        if (branches.isNotEmpty()) insertBranches(branches)
    }

    @Query("SELECT * FROM sales ORDER BY id DESC")
    fun observeSales(): Flow<List<SaleEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSales(sales: List<SaleEntity>)

    @Update
    suspend fun updateSale(sale: SaleEntity)

    @Query("DELETE FROM sales")
    suspend fun deleteAllSales()

    @Query("SELECT * FROM sale_line_items")
    fun observeSaleLineItems(): Flow<List<SaleLineItemEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSaleLineItems(items: List<SaleLineItemEntity>)

    @Query("DELETE FROM sale_line_items")
    suspend fun deleteAllSaleLineItems()

    @Query("SELECT * FROM sales WHERE id = :saleId LIMIT 1")
    suspend fun getSaleById(saleId: String): SaleEntity?

    @Query("DELETE FROM sale_line_items WHERE saleId = :saleId")
    suspend fun deleteSaleLineItemsBySaleId(saleId: String)

    @Transaction
    suspend fun replaceSales(sales: List<SaleEntity>, lineItems: List<SaleLineItemEntity>) {
        deleteAllSaleLineItems()
        deleteAllSales()
        if (sales.isNotEmpty()) insertSales(sales)
        if (lineItems.isNotEmpty()) insertSaleLineItems(lineItems)
    }

    @Transaction
    suspend fun upsertSaleWithLines(sale: SaleEntity, lineItems: List<SaleLineItemEntity>) {
        insertSales(listOf(sale))
        deleteSaleLineItemsBySaleId(sale.id)
        if (lineItems.isNotEmpty()) insertSaleLineItems(lineItems)
    }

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

    @Query("DELETE FROM approval_requests WHERE syncState = 'SYNCED' AND status = 'Pending'")
    suspend fun deleteSyncedApprovals()

    @Query("DELETE FROM approval_requests")
    suspend fun deleteAllApprovals()

    @Query("SELECT * FROM leave_requests ORDER BY id DESC")
    fun observeLeaveRequests(): Flow<List<LeaveRequestEntity>>

    @Query("SELECT * FROM leave_requests")
    suspend fun getAllLeaveRequests(): List<LeaveRequestEntity>

    @Query("SELECT * FROM leave_requests WHERE id = :id LIMIT 1")
    suspend fun getLeaveRequestById(id: String): LeaveRequestEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLeaveRequests(requests: List<LeaveRequestEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertLeaveRequest(request: LeaveRequestEntity)

    @Query("UPDATE leave_requests SET status = :status, decisionNote = :decisionNote WHERE id = :id")
    suspend fun updateLeaveStatusById(id: String, status: String, decisionNote: String?)

    @Query("DELETE FROM leave_requests")
    suspend fun deleteAllLeaveRequests()

    @Transaction
    suspend fun replaceLeaveRequests(requests: List<LeaveRequestEntity>) {
        deleteAllLeaveRequests()
        if (requests.isNotEmpty()) insertLeaveRequests(requests)
    }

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

    @Query("SELECT * FROM notifications ORDER BY isToday DESC, id DESC")
    suspend fun getAllNotifications(): List<NotificationEntity>

    @Query("SELECT * FROM notifications WHERE id = :id LIMIT 1")
    suspend fun getNotificationById(id: String): NotificationEntity?

    @Query("UPDATE notifications SET isUnread = 0 WHERE id = :id")
    suspend fun markNotificationReadById(id: String)

    @Query("DELETE FROM notifications WHERE id = :id")
    suspend fun deleteNotificationById(id: String)

    @Query("DELETE FROM notifications")
    suspend fun deleteAllNotifications()

    @Transaction
    suspend fun replaceNotifications(notifications: List<NotificationEntity>) {
        deleteAllNotifications()
        if (notifications.isNotEmpty()) insertNotifications(notifications)
    }

    @Query("SELECT * FROM active_sessions ORDER BY isCurrentDevice DESC")
    fun observeSessions(): Flow<List<ActiveSessionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSessions(sessions: List<ActiveSessionEntity>)

    @Update
    suspend fun updateSession(session: ActiveSessionEntity)

    @Query("DELETE FROM active_sessions")
    suspend fun deleteAllSessions()

    @Transaction
    suspend fun replaceSessions(sessions: List<ActiveSessionEntity>) {
        deleteAllSessions()
        if (sessions.isNotEmpty()) insertSessions(sessions)
    }

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertShiftSwap(swap: ShiftSwapRequestEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertShiftSwaps(swaps: List<ShiftSwapRequestEntity>)

    @Query("SELECT * FROM shift_swap_requests ORDER BY createdAt DESC")
    fun observeShiftSwaps(): Flow<List<ShiftSwapRequestEntity>>

    @Query("SELECT * FROM shift_swap_requests")
    suspend fun getAllShiftSwaps(): List<ShiftSwapRequestEntity>

    @Query("UPDATE shift_swap_requests SET status = :status WHERE approvalId = :approvalId OR serverId = :approvalId")
    suspend fun updateShiftSwapStatusByApprovalId(approvalId: String, status: String)

    @Query("DELETE FROM shift_swap_requests")
    suspend fun deleteAllShiftSwaps()

    @Transaction
    suspend fun replaceShiftSwaps(swaps: List<ShiftSwapRequestEntity>) {
        deleteAllShiftSwaps()
        if (swaps.isNotEmpty()) insertShiftSwaps(swaps)
    }

    @Transaction
    suspend fun clearWorkspaceCache() {
        deleteAllChecklistItems()
        deleteAllTasks()
        deleteAllShifts()
        deleteAllTeamMembers()
        deleteAllBranches()
        deleteAllSaleLineItems()
        deleteAllSales()
        deleteAllApprovals()
        deleteAllLeaveRequests()
        deleteAllShiftSwaps()
        deleteAllNotifications()
        deleteAllSessions()
    }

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
