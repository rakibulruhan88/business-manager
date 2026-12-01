-- Customer returns. Additive only: existing sales keep zero returned and refunded amounts.
ALTER TYPE "StockMovementType" ADD VALUE 'SALE_RETURN';
ALTER TYPE "AuditAction" ADD VALUE 'SALE_RETURNED';
ALTER TABLE "Sale" ADD COLUMN "returnedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN "refundedAmount" DECIMAL(14,2) NOT NULL DEFAULT 0;
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_return_amounts_check"
  CHECK ("returnedAmount" >= 0 AND "refundedAmount" >= 0 AND "returnedAmount" <= "totalAmount" AND "refundedAmount" <= "paidAmount");
ALTER TABLE "StoreSettings" ADD COLUMN "returnWindowDays" INTEGER;
CREATE SEQUENCE "sale_return_sequence";

CREATE TABLE "SaleReturn" (
    "id" TEXT NOT NULL,
    "returnNumber" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "totalAmount" DECIMAL(14,2) NOT NULL,
    "dueReduced" DECIMAL(14,2) NOT NULL,
    "cashRefunded" DECIMAL(14,2) NOT NULL,
    "refundMode" TEXT NOT NULL,
    "refundMethod" "PaymentMethod",
    "reason" TEXT NOT NULL,
    "returnedAt" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SaleReturn_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SaleReturn_amounts_check" CHECK ("totalAmount" >= 0 AND "dueReduced" >= 0 AND "cashRefunded" >= 0 AND "dueReduced" + "cashRefunded" = "totalAmount")
);
CREATE TABLE "SaleReturnLine" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "saleLineId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "restocked" BOOLEAN NOT NULL,
    CONSTRAINT "SaleReturnLine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SaleReturnLine_quantity_check" CHECK ("quantity" > 0)
);
CREATE TABLE "SaleReturnAllocation" (
    "id" TEXT NOT NULL,
    "returnLineId" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "SaleReturnAllocation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SaleReturnAllocation_quantity_check" CHECK ("quantity" > 0)
);
CREATE UNIQUE INDEX "SaleReturn_returnNumber_key" ON "SaleReturn"("returnNumber");
CREATE UNIQUE INDEX "SaleReturn_idempotencyKey_key" ON "SaleReturn"("idempotencyKey");
CREATE INDEX "SaleReturn_saleId_idx" ON "SaleReturn"("saleId");
CREATE INDEX "SaleReturn_returnedAt_idx" ON "SaleReturn"("returnedAt");
CREATE INDEX "SaleReturnLine_saleLineId_idx" ON "SaleReturnLine"("saleLineId");
CREATE INDEX "SaleReturnAllocation_batchId_idx" ON "SaleReturnAllocation"("batchId");
ALTER TABLE "SaleReturn" ADD CONSTRAINT "SaleReturn_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleReturnLine" ADD CONSTRAINT "SaleReturnLine_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SaleReturn"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleReturnLine" ADD CONSTRAINT "SaleReturnLine_saleLineId_fkey" FOREIGN KEY ("saleLineId") REFERENCES "SaleLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleReturnAllocation" ADD CONSTRAINT "SaleReturnAllocation_returnLineId_fkey" FOREIGN KEY ("returnLineId") REFERENCES "SaleReturnLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SaleReturnAllocation" ADD CONSTRAINT "SaleReturnAllocation_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "InventoryBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
