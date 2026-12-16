-- Add persisted operational calendar events
DO $$ BEGIN
    CREATE TYPE "CalendarEventCategory" AS ENUM ('RECEPTION', 'TRANSFER', 'SHIFT', 'AUDIT', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "calendar_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "CalendarEventCategory" NOT NULL DEFAULT 'AUDIT',
    "eventDate" TIMESTAMP(3) NOT NULL,
    "timeRange" TEXT NOT NULL DEFAULT '09:00 – 17:00',
    "locationId" TEXT,
    "ownerStaffId" TEXT,
    "ownerName" TEXT,
    "linkedRoute" TEXT,
    "linkedLabel" TEXT,
    "notes" TEXT,
    "metadata" JSONB,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "calendar_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "calendar_event_organizationId_eventDate_idx"
    ON "calendar_event"("organizationId", "eventDate");

CREATE INDEX IF NOT EXISTS "calendar_event_organizationId_locationId_idx"
    ON "calendar_event"("organizationId", "locationId");

DO $$ BEGIN
    ALTER TABLE "calendar_event"
        ADD CONSTRAINT "calendar_event_organizationId_fkey"
        FOREIGN KEY ("organizationId") REFERENCES "organization"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "calendar_event"
        ADD CONSTRAINT "calendar_event_locationId_fkey"
        FOREIGN KEY ("locationId") REFERENCES "location"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "calendar_event"
        ADD CONSTRAINT "calendar_event_ownerStaffId_fkey"
        FOREIGN KEY ("ownerStaffId") REFERENCES "staff_profile"("id")
        ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
