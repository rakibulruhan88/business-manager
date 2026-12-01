-- The historical schema migration inserted an Afia settings row. Configure
-- that copied default row for this separate university database as well.
ALTER TABLE "StoreSettings" ALTER COLUMN "lowStockQuantityThreshold" SET DEFAULT 5;
ALTER TABLE "StoreSettings" ALTER COLUMN "lowStockMeterThreshold" SET DEFAULT 0;
UPDATE "StoreSettings" SET
  "storeName" = CASE WHEN "storeName" = 'Afia Leather' THEN 'Versity Business Management' ELSE "storeName" END,
  "invoicePrefix" = CASE WHEN "invoicePrefix" = 'AF-' THEN 'VB-' ELSE "invoicePrefix" END,
  "lowStockQuantityThreshold" = 5,
  "lowStockMeterThreshold" = 0
WHERE "id" = 'default';
