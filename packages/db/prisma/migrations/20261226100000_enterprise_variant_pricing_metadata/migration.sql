-- Enterprise product variant pricing deltas, barcodes, images, logistics & channel visibility

ALTER TABLE "item"
  ADD COLUMN IF NOT EXISTS "barcode" TEXT,
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "weightGrams" INTEGER,
  ADD COLUMN IF NOT EXISTS "lengthMm" INTEGER,
  ADD COLUMN IF NOT EXISTS "widthMm" INTEGER,
  ADD COLUMN IF NOT EXISTS "heightMm" INTEGER,
  ADD COLUMN IF NOT EXISTS "shippingClass" TEXT,
  ADD COLUMN IF NOT EXISTS "visibleInPos" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "visibleInB2b" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "visibleOnline" BOOLEAN NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS "item_organizationId_barcode_idx"
  ON "item"("organizationId", "barcode");

CREATE UNIQUE INDEX IF NOT EXISTS "item_organizationId_barcode_key"
  ON "item"("organizationId", "barcode")
  WHERE "barcode" IS NOT NULL;

ALTER TABLE "variant_option_value"
  ADD COLUMN IF NOT EXISTS "priceDeltaCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "priceDeltaBps" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "costDeltaCents" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "costDeltaBps" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "weightDeltaGrams" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "item_template_option_value"
  ADD COLUMN IF NOT EXISTS "priceDeltaCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "priceDeltaBps" INTEGER,
  ADD COLUMN IF NOT EXISTS "costDeltaCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "costDeltaBps" INTEGER,
  ADD COLUMN IF NOT EXISTS "weightDeltaGrams" INTEGER;
