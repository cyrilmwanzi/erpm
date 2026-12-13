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
    version = 6,
    exportSchema = false
)
abstract class ScaceDatabase : RoomDatabase() {
    abstract fun scaceDao(): ScaceDao

    /**
     * Live API workspace data is hydrated dynamically after authentication.
     * Demo seed fixtures are intentionally disabled in production.
     */
    suspend fun ensureSeeded() = Unit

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

        val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `shifts` ADD COLUMN `startAtIso` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shifts` ADD COLUMN `endAtIso` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shifts` ADD COLUMN `locationId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shifts` ADD COLUMN `activeAttendanceId` TEXT")
                db.execSQL("ALTER TABLE `shifts` ADD COLUMN `plannedWorkMinutes` INTEGER NOT NULL DEFAULT 480")

                db.execSQL("ALTER TABLE `team_members` ADD COLUMN `staffId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `team_members` ADD COLUMN `email` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `team_members` ADD COLUMN `locationId` TEXT")

                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `itemNumber` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `locationId` TEXT")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `assignedStaffId` TEXT")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `actualMinutes` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `reworkCount` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `runningTimerId` TEXT")
                db.execSQL("ALTER TABLE `tasks` ADD COLUMN `runningTimerStartedAt` TEXT")

                db.execSQL("ALTER TABLE `task_checklist_items` ADD COLUMN `itemKey` TEXT NOT NULL DEFAULT ''")

                db.execSQL("ALTER TABLE `branches` ADD COLUMN `id` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `branches` ADD COLUMN `organizationType` TEXT NOT NULL DEFAULT 'RETAIL_STORE'")
                db.execSQL("ALTER TABLE `branches` ADD COLUMN `geofenceRadiusMeters` INTEGER NOT NULL DEFAULT 150")

                db.execSQL("ALTER TABLE `sales` ADD COLUMN `orderNumber` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `sales` ADD COLUMN `locationId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `sales` ADD COLUMN `currency` TEXT NOT NULL DEFAULT 'KES'")
                db.execSQL("ALTER TABLE `sales` ADD COLUMN `invoiceId` TEXT")
                db.execSQL("ALTER TABLE `sales` ADD COLUMN `receiptNumber` TEXT")

                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `entityType` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `staffId` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `isOverdue` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `ageMinutes` INTEGER NOT NULL DEFAULT 0")

                db.execSQL("ALTER TABLE `leave_requests` ADD COLUMN `staffId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `leave_requests` ADD COLUMN `reason` TEXT NOT NULL DEFAULT ''")
            }
        }

        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `active_sessions` ADD COLUMN `token` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `active_sessions` ADD COLUMN `ipAddress` TEXT")

                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `serverId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `requesterStaffId` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `requesterName` TEXT NOT NULL DEFAULT ''")
                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `targetStaffId` TEXT")
                db.execSQL("ALTER TABLE `shift_swap_requests` ADD COLUMN `shiftNumber` TEXT NOT NULL DEFAULT ''")
            }
        }

        val MIGRATION_5_6 = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `branches` ADD COLUMN `hasCoordinates` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("UPDATE `branches` SET `hasCoordinates` = 1 WHERE `latitude` != 0.0 OR `longitude` != 0.0")

                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `locationId` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `locationName` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `geofenceStatus` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `checkInDistanceMeters` INTEGER")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `geofenceRadiusMeters` INTEGER")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `lateMinutes` INTEGER NOT NULL DEFAULT 0")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `verificationMethod` TEXT")
                db.execSQL("ALTER TABLE `approval_requests` ADD COLUMN `exceptionReasons` TEXT NOT NULL DEFAULT ''")
            }
        }

        fun getInstance(context: Context): ScaceDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    ScaceDatabase::class.java,
                    "scace_workforce.db"
                ).addMigrations(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5, MIGRATION_5_6)
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
