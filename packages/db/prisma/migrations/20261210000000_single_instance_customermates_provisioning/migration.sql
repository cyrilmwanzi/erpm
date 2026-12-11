-- Single-instance CustomerMates platform configuration and one-time workspace provisioning
DO $$ BEGIN
    CREATE TYPE "CrmConnectionMode" AS ENUM ('PLATFORM_MANAGED', 'CUSTOM_OVERRIDE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "CrmProvisioningStatus" AS ENUM ('NOT_PROVISIONED', 'PENDING', 'PROVISIONED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "platform_crm_config" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "provider" "CrmProvider" NOT NULL DEFAULT 'CUSTOMERMATES',
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "autoProvisionOnOrgCreate" BOOLEAN NOT NULL DEFAULT true,
    "baseUrl" TEXT,
    "provisioningApiKeyEncrypted" TEXT,
    "provisioningApiKeyLast4" TEXT,
    "webhookSecretEncrypted" TEXT,
    "defaultSandboxMode" BOOLEAN NOT NULL DEFAULT false,
    "workspaceSlugPrefix" TEXT NOT NULL DEFAULT 'scace-',
    "lastTestedAt" TIMESTAMP(3),
    "lastTestStatus" TEXT,
    "lastTestMessage" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_crm_config_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "crm_connection"
    ADD COLUMN IF NOT EXISTS "connectionMode" "CrmConnectionMode" NOT NULL DEFAULT 'CUSTOM_OVERRIDE',
    ADD COLUMN IF NOT EXISTS "provisioningStatus" "CrmProvisioningStatus" NOT NULL DEFAULT 'PROVISIONED',
    ADD COLUMN IF NOT EXISTS "externalWorkspaceSlug" TEXT,
    ADD COLUMN IF NOT EXISTS "usesPlatformApiKey" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "provisionedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "lastProvisionAttemptAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "lastProvisionError" TEXT;

ALTER TABLE "crm_connection"
    ALTER COLUMN "apiKeyEncrypted" DROP NOT NULL,
    ALTER COLUMN "apiKeyLast4" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS "crm_connection_connectionMode_provisioningStatus_idx"
    ON "crm_connection"("connectionMode", "provisioningStatus");
