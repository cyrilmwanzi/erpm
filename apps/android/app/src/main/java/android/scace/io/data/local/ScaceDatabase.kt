package android.scace.io.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [
        ShiftEntity::class,
        TeamMemberEntity::class,
        TaskEntity::class,
        TaskChecklistItemEntity::class,
        BranchEntity::class,
        SaleEntity::class,
        SaleLineItemEntity::class,
        ApprovalRequestEntity::class,
        LeaveRequestEntity::class,
        NotificationEntity::class,
        ActiveSessionEntity::class,
        ShiftSwapRequestEntity::class,
        PasskeyEntity::class
    ],
    version = 3,
    exportSchema = false
)
abstract class ScaceDatabase : RoomDatabase() {
    abstract fun scaceDao(): ScaceDao

    suspend fun ensureSeeded() {
        val dao = scaceDao()
        if (dao.countShifts() > 0) return

        dao.insertShifts(
            listOf(
                ShiftEntity(
                    id = "SHF-8831",
                    title = "Morning Line B QA",
                    dateLabel = "Mon, Nov 24",
                    dayNumber = 24,
                    dayShort = "Mon",
                    timeRange = "08:00 – 16:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line B · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "QA Lead · Production Floor",
                    status = "Completed",
                    isCurrentActive = false,
                    elapsedMinutes = 510
                ),
                ShiftEntity(
                    id = "SHF-8835",
                    title = "Morning Line B QA",
                    dateLabel = "Tue, Nov 25",
                    dayNumber = 25,
                    dayShort = "Tue",
                    timeRange = "08:00 – 16:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line B · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "QA Lead · Production Floor",
                    status = "Completed",
                    isCurrentActive = false,
                    elapsedMinutes = 510
                ),
                ShiftEntity(
                    id = "SHF-8839",
                    title = "Packaging Audit",
                    dateLabel = "Wed, Nov 26",
                    dayNumber = 26,
                    dayShort = "Wed",
                    timeRange = "08:00 – 16:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line A · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "QA Lead · Production Floor",
                    status = "Completed",
                    isCurrentActive = false,
                    elapsedMinutes = 510
                ),
                ShiftEntity(
                    id = "SHF-8842",
                    title = "Morning Production QA",
                    dateLabel = "Thursday, Nov 27",
                    dayNumber = 27,
                    dayShort = "Thu",
                    timeRange = "08:00 – 16:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line B · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "QA Lead · Production Floor",
                    status = "On Duty",
                    isCurrentActive = true,
                    elapsedMinutes = 252
                ),
                ShiftEntity(
                    id = "SHF-8849",
                    title = "Morning Production QA",
                    dateLabel = "Fri, Nov 28",
                    dayNumber = 28,
                    dayShort = "Fri",
                    timeRange = "08:00 – 16:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line B · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "QA Lead · Central Hub",
                    status = "Confirmed",
                    isCurrentActive = false
                ),
                ShiftEntity(
                    id = "SHF-8854",
                    title = "Afternoon QA",
                    dateLabel = "Mon, Dec 1",
                    dayNumber = 1,
                    dayShort = "Mon",
                    timeRange = "12:00 – 20:30 EAT",
                    hoursLabel = "8.5h",
                    station = "Line A · Central Hub",
                    branchName = "Central Hub · Nairobi",
                    supervisor = "Marcus Vance",
                    roleLabel = "Afternoon QA · Central Hub",
                    status = "Scheduled",
                    isCurrentActive = false
                )
            )
        )

        dao.insertTeamMembers(
            listOf(
                TeamMemberEntity("TM-01", "Marcus Vance", "MV", "Shift Lead · 07:30 – 16:00", "On Duty", "Shift Lead · Central Hub", "marcus"),
                TeamMemberEntity("TM-02", "Samuel Kiprop", "SK", "Packaging Line A · 08:00 – 16:30", "On Break", "QA Certified · Off on Fri, Nov 28", null),
                TeamMemberEntity("TM-03", "Amina Hassan", "AH", "POS Counter 02 · 09:00 – 17:30", "On Duty", "Afternoon Shift · Can trade 12:00", null),
                TeamMemberEntity("TM-04", "Johnstone Otieno", "JO", "Dispatch Bay · 14:00 – 22:00", "Upcoming", "Dispatch Certified · Evening Pool", null)
            )
        )

        dao.insertTasks(
            listOf(
                TaskEntity(
                    id = "TSK-2041",
                    title = "Verify Batch #B-409 Moisture & Seal QC",
                    description = "Inspect three random cartons from Line B conveyor, log moisture percentage under 11.5%, and attach seal integrity sign-off before dispatch.",
                    priority = "High Priority",
                    dueTime = "11:00 EAT",
                    dueDate = "2026-11-27",
                    stationArea = "Production · Line B",
                    assignedBy = "Marcus Vance",
                    assignee = "Elena Rostova",
                    linkedShiftId = "SHF-8842",
                    supervisorNote = "Dispatch truck arrives at 11:30 EAT. Prioritize this batch before starting Line A calibration.",
                    status = "In Progress",
                    isDueToday = true
                ),
                TaskEntity(
                    id = "TSK-2042",
                    title = "Calibrate Packaging Scale #SC-03",
                    description = "Run zero-balance calibration with 5kg standard reference weight and verify label printer alignment.",
                    priority = "Medium",
                    dueTime = "13:30 EAT",
                    dueDate = "2026-11-27",
                    stationArea = "Maintenance · Line A",
                    assignedBy = "Marcus Vance",
                    assignee = "Elena Rostova",
                    linkedShiftId = "SHF-8842",
                    supervisorNote = "Log calibration drift tolerance under 2g.",
                    status = "Open",
                    isDueToday = true
                ),
                TaskEntity(
                    id = "TSK-2043",
                    title = "Confirm Transfer TRF-9021 Receipt",
                    description = "Count 24 units of Refined Cane Sugar at Bay 2 and verify batch seals against waybill.",
                    priority = "Normal",
                    dueTime = "15:00 EAT",
                    dueDate = "2026-11-27",
                    stationArea = "Inventory · Bay 2",
                    assignedBy = "Marcus Vance",
                    assignee = "Elena Rostova",
                    linkedShiftId = "SHF-8842",
                    supervisorNote = "Attach photo proof if any pallet wrap is torn.",
                    status = "Open",
                    isDueToday = true
                ),
                TaskEntity(
                    id = "TSK-2044",
                    title = "Sign Off Line B Shift Handover Log",
                    description = "Complete end-of-shift sanitization check and record production batch counts for afternoon lead.",
                    priority = "Normal",
                    dueTime = "16:15 EAT",
                    dueDate = "2026-11-27",
                    stationArea = "Operations · Line B",
                    assignedBy = "Marcus Vance",
                    assignee = "Elena Rostova",
                    linkedShiftId = "SHF-8842",
                    supervisorNote = "Handover binder must be signed before clocking out.",
                    status = "Open",
                    isDueToday = false
                ),
                TaskEntity(
                    id = "TSK-2039",
                    title = "Morning Cold-Room Temperature Check",
                    description = "Verify cold-room sensor logs remain between 2.0°C and 4.5°C.",
                    priority = "Normal",
                    dueTime = "08:20 EAT",
                    dueDate = "2026-11-27",
                    stationArea = "QA · Cold Storage",
                    assignedBy = "Marcus Vance",
                    assignee = "Elena Rostova",
                    linkedShiftId = "SHF-8842",
                    supervisorNote = "All sensors nominal.",
                    status = "Completed",
                    isDueToday = true
                )
            )
        )

        dao.insertChecklistItems(
            listOf(
                TaskChecklistItemEntity(taskId = "TSK-2041", label = "Pull 3 sample cartons from Line B", isDone = true),
                TaskChecklistItemEntity(taskId = "TSK-2041", label = "Record digital moisture meter reading", isDone = true),
                TaskChecklistItemEntity(taskId = "TSK-2041", label = "Check thermal pouch seal seams", isDone = true),
                TaskChecklistItemEntity(taskId = "TSK-2041", label = "Submit QA sign-off to Vektor Production", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2042", label = "Zero-tare Scale #SC-03", isDone = true),
                TaskChecklistItemEntity(taskId = "TSK-2042", label = "Verify 5kg reference calibration", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2042", label = "Print test barcode label", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2043", label = "Verify 24-unit pallet count at Bay 2", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2043", label = "Sign transfer receipt TRF-9021", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2044", label = "Sanitize Line B work surfaces", isDone = false),
                TaskChecklistItemEntity(taskId = "TSK-2039", label = "Log Zone A & B sensor readings", isDone = true)
            )
        )

        dao.insertBranches(
            listOf(
                BranchEntity("BR-001", "BR-01", "Central Hub · Nairobi", "Enterprise Rd, Industrial Area", "3 POS Terminals", "Open", false, 214800, 8, 9, -1.3032, 36.8355),
                BranchEntity("BR-002", "BR-02", "Westlands Retail", "Ring Rd, Sarit Wing", "2 POS Terminals", "Open", false, 132400, 4, 4, -1.2647, 36.8025),
                BranchEntity("BR-003", "BR-03", "Mombasa Depot", "Changamwe Logistics Park", "1 POS Terminal", "Closing Soon", false, 81300, 2, 3, -4.0226, 39.6226),
                BranchEntity("BR-004", "BR-04", "Kisumu Distribution Point", "Obote Rd, Kisumu", "1 POS Terminal", "Open", false, 54200, 4, 4, -0.0917, 34.7680)
            )
        )

        dao.insertSales(
            listOf(
                SaleEntity("SAL-9042", "BR-001", "Central Hub", "POS #02", "Amina Hassan", "Rift Valley Agro", "M-Pesa", "UK94L28P1Q", "Nov 27, 2026 · 14:18 EAT", "14:18", 18450, 3, "Completed"),
                SaleEntity("SAL-9041", "BR-002", "Westlands", "POS #01", "Samuel Kiprop", "Westgate Grocers", "Cash", "CSH-4410", "Nov 27, 2026 · 13:54 EAT", "13:54", 6200, 2, "Completed"),
                SaleEntity("SAL-9040", "BR-001", "Central Hub", "POS #01", "Amina Hassan", "Kilimani Supermart", "M-Pesa", "UK94J19B2C", "Nov 27, 2026 · 13:20 EAT", "13:20", 42100, 7, "Completed"),
                SaleEntity("SAL-9039", "BR-003", "Mombasa Depot", "POS #01", "J. Otieno", "Coastline Supplies", "Card", "CRD-8821", "Nov 27, 2026 · 12:41 EAT", "12:41", 3850, 1, "Refunded")
            )
        )

        dao.insertSaleLineItems(
            listOf(
                SaleLineItemEntity(saleId = "SAL-9042", productName = "Fortified Maize Flour 2kg (Bale)", quantity = 4, unitPrice = 2150),
                SaleLineItemEntity(saleId = "SAL-9042", productName = "Refined Cooking Oil 5L", quantity = 5, unitPrice = 1450),
                SaleLineItemEntity(saleId = "SAL-9042", productName = "Brown Sugar 1kg (Pack of 10)", quantity = 2, unitPrice = 1300),
                SaleLineItemEntity(saleId = "SAL-9041", productName = "Refined Cooking Oil 5L", quantity = 3, unitPrice = 1450),
                SaleLineItemEntity(saleId = "SAL-9041", productName = "Brown Sugar 1kg (Pack of 10)", quantity = 1, unitPrice = 1850),
                SaleLineItemEntity(saleId = "SAL-9040", productName = "Fortified Maize Flour 2kg (Bale)", quantity = 12, unitPrice = 2150),
                SaleLineItemEntity(saleId = "SAL-9040", productName = "Refined Cooking Oil 5L", quantity = 11, unitPrice = 1480),
                SaleLineItemEntity(saleId = "SAL-9039", productName = "Brown Sugar 1kg (Pack of 10)", quantity = 3, unitPrice = 1283)
            )
        )

        dao.insertApprovals(
            listOf(
                ApprovalRequestEntity(
                    id = "APR-01",
                    title = "Shift Swap — Elena Rostova",
                    subtitle = "Fri, Nov 28 · 08:00 – 16:30 EAT",
                    category = "Swap",
                    description = "Samuel Kiprop (QA Certified) accepted coverage for Line B.",
                    status = "Pending",
                    linkedEntityId = "SHF-8849",
                    requestedBy = "Elena Rostova"
                ),
                ApprovalRequestEntity(
                    id = "APR-02",
                    title = "Annual Leave — Amina Hassan",
                    subtitle = "Dec 14 – Dec 18 · 5 days",
                    category = "Leave",
                    description = "14 annual days remaining. POS Counter 02 relief assigned.",
                    status = "Pending",
                    linkedEntityId = "LV-101",
                    requestedBy = "Amina Hassan"
                ),
                ApprovalRequestEntity(
                    id = "APR-03",
                    title = "Open Shift Claim — Johnstone Otieno",
                    subtitle = "Sat, Nov 29 · 14:00 – 22:00 EAT",
                    category = "Claim",
                    description = "Dispatch Bay evening coverage. Within 48h weekly cap.",
                    status = "Pending",
                    linkedEntityId = "SHF-8854",
                    requestedBy = "Johnstone Otieno"
                )
            )
        )

        dao.insertLeaveRequests(
            listOf(
                LeaveRequestEntity("LV-101", "Annual Leave", "Dec 14 – Dec 18, 2026", 5, "Pending"),
                LeaveRequestEntity("LV-094", "Sick Leave", "Oct 09, 2026", 1, "Approved")
            )
        )

        dao.insertNotifications(
            listOf(
                NotificationEntity(
                    id = "NTF-2094",
                    category = "Shift Swap",
                    filterBucket = "Shifts",
                    title = "Shift Swap Accepted — Samuel Kiprop",
                    body = "Coverage accepted for Fri, Nov 28 · Line B Morning QA.",
                    fullMessage = "Samuel Kiprop (QA Certified) accepted your coverage request for Line B Morning Production QA on Fri, Nov 28 (08:00 – 16:30 EAT). Supervisor approval is required to finalize the roster change.",
                    timeAgo = "10m ago",
                    timestampFull = "Today, Nov 30 · 11:18 EAT",
                    referenceId = "SHF-8849",
                    referenceStation = "Line B · Central Hub",
                    requestedBy = "Elena Rostova",
                    coveringStaff = "Samuel Kiprop",
                    isUnread = true,
                    isToday = true,
                    targetType = "APPROVALS"
                ),
                NotificationEntity(
                    id = "NTF-2093",
                    category = "High Priority",
                    filterBucket = "Tasks",
                    title = "Batch #B-409 Moisture & Seal QC",
                    body = "Assigned by Marcus Vance · Due today at 11:00 EAT.",
                    fullMessage = "Marcus Vance assigned a high-priority quality assurance inspection for Batch #B-409 on Production Line B. Complete moisture reading and seal seam verification before the 11:30 dispatch window.",
                    timeAgo = "42m ago",
                    timestampFull = "Today, Nov 30 · 10:46 EAT",
                    referenceId = "TSK-2041",
                    referenceStation = "Line B · Central Hub",
                    requestedBy = "Marcus Vance",
                    coveringStaff = "Elena Rostova",
                    isUnread = true,
                    isToday = true,
                    targetType = "TASK"
                ),
                NotificationEntity(
                    id = "NTF-2092",
                    category = "Approval",
                    filterBucket = "Shifts",
                    title = "Annual Leave Request — Amina Hassan",
                    body = "Dec 14 – Dec 18 (5 days) awaiting supervisor review.",
                    fullMessage = "Amina Hassan submitted a 5-day Annual Leave request for Dec 14 – Dec 18, 2026. POS Counter 02 relief coverage has already been assigned.",
                    timeAgo = "2h ago",
                    timestampFull = "Today, Nov 30 · 09:20 EAT",
                    referenceId = "APR-02",
                    referenceStation = "POS Counter 02 · Central Hub",
                    requestedBy = "Amina Hassan",
                    coveringStaff = "Relief Pool",
                    isUnread = true,
                    isToday = true,
                    targetType = "APPROVALS"
                ),
                NotificationEntity(
                    id = "NTF-2088",
                    category = "Inventory",
                    filterBucket = "Tasks",
                    title = "Transfer TRF-9021 Arrived at Bay 2",
                    body = "24 units of Refined Cane Sugar ready for QC check-in.",
                    fullMessage = "Stock transfer TRF-9021 has arrived at Central Hub Bay 2. Confirm pallet count and sign off receipt in My Tasks.",
                    timeAgo = "Yesterday",
                    timestampFull = "Nov 29 · 16:05 EAT",
                    referenceId = "TSK-2043",
                    referenceStation = "Inventory Bay 2 · Central Hub",
                    requestedBy = "Logistics Desk",
                    coveringStaff = "Elena Rostova",
                    isUnread = false,
                    isToday = false,
                    targetType = "TASK"
                ),
                NotificationEntity(
                    id = "NTF-2085",
                    category = "Security",
                    filterBucket = "Shifts",
                    title = "POS Terminal 01 Sign-In Alert",
                    body = "Signed in at Central Hub · Nairobi at 07:54 EAT.",
                    fullMessage = "Your staff badge was used to unlock POS Terminal 01 at Central Hub · Nairobi. You can revoke terminal sessions anytime in Account Settings.",
                    timeAgo = "Yesterday",
                    timestampFull = "Nov 29 · 07:54 EAT",
                    referenceId = "SES-02",
                    referenceStation = "POS Terminal 01 · Central Hub",
                    requestedBy = "Scace Auth",
                    coveringStaff = "Elena Rostova",
                    isUnread = false,
                    isToday = false,
                    targetType = "NONE"
                ),
                NotificationEntity(
                    id = "NTF-2081",
                    category = "Schedule",
                    filterBucket = "Shifts",
                    title = "Weekly Schedule Published (Dec 1 – Dec 7)",
                    body = "40.0h assigned across 5 shifts at Central Hub.",
                    fullMessage = "Your weekly shift roster for Dec 1 – Dec 7 has been published by Marcus Vance. Review upcoming stations or request a shift swap if needed.",
                    timeAgo = "2d ago",
                    timestampFull = "Nov 28 · 18:00 EAT",
                    referenceId = "SHF-8854",
                    referenceStation = "Line A · Central Hub",
                    requestedBy = "Marcus Vance",
                    coveringStaff = "Elena Rostova",
                    isUnread = false,
                    isToday = false,
                    targetType = "SWAP"
                )
            )
        )

        dao.insertSessions(
            listOf(
                ActiveSessionEntity("SES-01", "Pixel 8 Pro · Android 15", "Nairobi, KE · Active now", isCurrentDevice = true, isRevoked = false),
                ActiveSessionEntity("SES-02", "POS Terminal 01 · Central Hub", "Signed in Nov 28, 07:54 EAT", isCurrentDevice = false, isRevoked = false)
            )
        )
    }

    companion object {
        @Volatile
        private var INSTANCE: ScaceDatabase? = null

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `registered_passkeys` (
                        `credentialId` TEXT NOT NULL,
                        `label` TEXT NOT NULL,
                        `providerName` TEXT NOT NULL,
                        `rpId` TEXT NOT NULL,
                        `userEmail` TEXT NOT NULL,
                        `staffId` TEXT NOT NULL,
                        `aaguid` TEXT,
                        `authenticatorAttachment` TEXT NOT NULL,
                        `isSynced` INTEGER NOT NULL,
                        `createdAtLabel` TEXT NOT NULL,
                        `lastUsedLabel` TEXT NOT NULL,
                        `rawResponseJson` TEXT NOT NULL,
                        PRIMARY KEY(`credentialId`)
                    )
                    """.trimIndent()
                )
            }
        }

        val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `linkedEntityId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `requestedBy` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `reviewedBy` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `reviewedAt` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `decisionNote` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `organizationId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `syncState` TEXT NOT NULL DEFAULT 'SYNCED'")

                db.execSQL("ALTER TABLE `leave_requests` ADD COLUMN `decisionNote` TEXT")

                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `status` TEXT NOT NULL DEFAULT 'Pending'")
                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `approvalId` TEXT NOT NULL DEFAULT ''")
            }
        }

        fun getInstance(context: Context): ScaceDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    ScaceDatabase::class.java,
                    "scace_workforce.db"
                ).addMigrations(MIGRATION_1_2, MIGRATION_2_3)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
