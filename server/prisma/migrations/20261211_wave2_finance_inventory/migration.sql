-- HEXORA Wave 2 (Phases 3 & 4): Finance & Accounting Foundation + Product & Inventory Foundation
-- Non-destructive, additive migration for PostgreSQL (Neon)
-- Safe to run without data loss or database reset.

-- ==========================================
-- PHASE 3: FINANCE & ACCOUNTING FOUNDATION
-- ==========================================

CREATE TABLE IF NOT EXISTS "ChartOfAccount" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "accountType" TEXT NOT NULL,
  "parentId" TEXT,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChartOfAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChartOfAccount_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ChartOfAccount_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ChartOfAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChartOfAccount_cooperativeId_code_key" ON "ChartOfAccount"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "ChartOfAccount_cooperativeId_category_idx" ON "ChartOfAccount"("cooperativeId", "category");

CREATE TABLE IF NOT EXISTS "FinancialYear" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "isCurrent" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialYear_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancialYear_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FinancialYear_cooperativeId_name_key" ON "FinancialYear"("cooperativeId", "name");
CREATE INDEX IF NOT EXISTS "FinancialYear_cooperativeId_isCurrent_idx" ON "FinancialYear"("cooperativeId", "isCurrent");

CREATE TABLE IF NOT EXISTS "AccountingPeriod" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "financialYearId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "periodNumber" INTEGER NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "closedById" TEXT,
  "closedAt" TIMESTAMP(3),
  CONSTRAINT "AccountingPeriod_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AccountingPeriod_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AccountingPeriod_financialYearId_fkey" FOREIGN KEY ("financialYearId") REFERENCES "FinancialYear"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AccountingPeriod_financialYearId_periodNumber_key" ON "AccountingPeriod"("financialYearId", "periodNumber");
CREATE INDEX IF NOT EXISTS "AccountingPeriod_cooperativeId_status_idx" ON "AccountingPeriod"("cooperativeId", "status");

CREATE TABLE IF NOT EXISTS "JournalEntry" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "branchId" TEXT,
  "financialYearId" TEXT,
  "accountingPeriodId" TEXT,
  "entryNumber" TEXT NOT NULL,
  "entryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "description" TEXT NOT NULL,
  "referenceNumber" TEXT,
  "idempotencyKey" TEXT,
  "sourceModule" TEXT NOT NULL DEFAULT 'FINANCE',
  "sourceRecordId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "postedById" TEXT,
  "postedAt" TIMESTAMP(3),
  "reversedEntryId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "JournalEntry_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "JournalEntry_financialYearId_fkey" FOREIGN KEY ("financialYearId") REFERENCES "FinancialYear"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "JournalEntry_accountingPeriodId_fkey" FOREIGN KEY ("accountingPeriodId") REFERENCES "AccountingPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "JournalEntry_cooperativeId_entryNumber_key" ON "JournalEntry"("cooperativeId", "entryNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "JournalEntry_cooperativeId_idempotencyKey_key" ON "JournalEntry"("cooperativeId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "JournalEntry_cooperativeId_status_entryDate_idx" ON "JournalEntry"("cooperativeId", "status", "entryDate");

CREATE TABLE IF NOT EXISTS "JournalEntryLine" (
  "id" TEXT NOT NULL,
  "journalEntryId" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "departmentId" TEXT,
  "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "description" TEXT,
  CONSTRAINT "JournalEntryLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "JournalEntryLine_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "JournalEntryLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "ChartOfAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "JournalEntryLine_journalEntryId_idx" ON "JournalEntryLine"("journalEntryId");
CREATE INDEX IF NOT EXISTS "JournalEntryLine_accountId_idx" ON "JournalEntryLine"("accountId");

CREATE TABLE IF NOT EXISTS "FinanceParty" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyType" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "gstin" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "address" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceParty_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinanceParty_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FinanceParty_cooperativeId_code_key" ON "FinanceParty"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "FinanceParty_cooperativeId_partyType_idx" ON "FinanceParty"("cooperativeId", "partyType");

CREATE TABLE IF NOT EXISTS "FinanceInvoice" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "invoiceType" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "invoiceDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "subtotal" DECIMAL(14,2) NOT NULL,
  "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(14,2) NOT NULL,
  "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "accountId" TEXT NOT NULL,
  "hsnSacCode" TEXT,
  "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'POSTED',
  "journalEntryId" TEXT,
  "idempotencyKey" TEXT,
  "notes" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinanceInvoice_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinanceInvoice_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FinanceInvoice_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "FinanceParty"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FinanceInvoice_cooperativeId_invoiceType_invoiceNumber_key" ON "FinanceInvoice"("cooperativeId", "invoiceType", "invoiceNumber");
CREATE INDEX IF NOT EXISTS "FinanceInvoice_cooperativeId_invoiceType_status_idx" ON "FinanceInvoice"("cooperativeId", "invoiceType", "status");

CREATE TABLE IF NOT EXISTS "FinancePayment" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "bankAccountId" TEXT,
  "paymentType" TEXT NOT NULL,
  "paymentNumber" TEXT NOT NULL,
  "paymentDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "amount" DECIMAL(14,2) NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'BANK_TRANSFER',
  "referenceNumber" TEXT,
  "journalEntryId" TEXT,
  "idempotencyKey" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancePayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancePayment_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FinancePayment_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "FinanceParty"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "FinancePayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "FinanceInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FinancePayment_cooperativeId_paymentNumber_key" ON "FinancePayment"("cooperativeId", "paymentNumber");
CREATE INDEX IF NOT EXISTS "FinancePayment_cooperativeId_paymentType_idx" ON "FinancePayment"("cooperativeId", "paymentType");

CREATE TABLE IF NOT EXISTS "BankAccount" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "branchId" TEXT,
  "accountName" TEXT NOT NULL,
  "accountType" TEXT NOT NULL DEFAULT 'BANK',
  "bankName" TEXT,
  "accountNumberMasked" TEXT,
  "ifscCode" TEXT,
  "glAccountId" TEXT NOT NULL,
  "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BankAccount_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BankAccount_glAccountId_fkey" FOREIGN KEY ("glAccountId") REFERENCES "ChartOfAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "BankAccount_cooperativeId_idx" ON "BankAccount"("cooperativeId");

CREATE TABLE IF NOT EXISTS "BudgetAllocation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "financialYearId" TEXT NOT NULL,
  "departmentId" TEXT,
  "branchId" TEXT,
  "accountId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "plannedAmount" DECIMAL(14,2) NOT NULL,
  "revisedAmount" DECIMAL(14,2),
  "status" TEXT NOT NULL DEFAULT 'APPROVED',
  "approvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BudgetAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BudgetAllocation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BudgetAllocation_financialYearId_fkey" FOREIGN KEY ("financialYearId") REFERENCES "FinancialYear"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BudgetAllocation_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "ChartOfAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "BudgetAllocation_cooperativeId_financialYearId_idx" ON "BudgetAllocation"("cooperativeId", "financialYearId");

CREATE TABLE IF NOT EXISTS "FinancialConfig" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "gstin" TEXT,
  "defaultCgstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "defaultSgstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "defaultIgstRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "inventoryAssetAccountId" TEXT,
  "inventoryAdjustmentAccountId" TEXT,
  "openingInventoryAccountId" TEXT,
  "inventoryLossAccountId" TEXT,
  "cogsAccountId" TEXT,
  "apControlAccountId" TEXT,
  "arControlAccountId" TEXT,
  "cashAccountId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FinancialConfig_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FinancialConfig_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FinancialConfig_cooperativeId_key" ON "FinancialConfig"("cooperativeId");

-- ==========================================
-- PHASE 4: PRODUCT & INVENTORY FOUNDATION
-- ==========================================

CREATE TABLE IF NOT EXISTS "ProductCategory" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "parentId" TEXT,
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductCategory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductCategory_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProductCategory_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProductCategory_cooperativeId_code_key" ON "ProductCategory"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "ProductCategory_cooperativeId_idx" ON "ProductCategory"("cooperativeId");

CREATE TABLE IF NOT EXISTS "UnitOfMeasure" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "symbol" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "isBaseUnit" BOOLEAN NOT NULL DEFAULT true,
  "baseUnitId" TEXT,
  "conversionFactor" DECIMAL(14,6) NOT NULL DEFAULT 1,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "UnitOfMeasure_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "UnitOfMeasure_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "UnitOfMeasure_baseUnitId_fkey" FOREIGN KEY ("baseUnitId") REFERENCES "UnitOfMeasure"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "UnitOfMeasure_cooperativeId_code_key" ON "UnitOfMeasure"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "UnitOfMeasure_cooperativeId_idx" ON "UnitOfMeasure"("cooperativeId");

CREATE TABLE IF NOT EXISTS "Product" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "sku" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "categoryId" TEXT,
  "productType" TEXT NOT NULL DEFAULT 'TRADING_GOODS',
  "baseUomId" TEXT NOT NULL,
  "purchasePrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "sellingPrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "hsnSacCode" TEXT,
  "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "barcode" TEXT,
  "minStockLevel" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "maxStockLevel" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "safetyStock" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "reorderPoint" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "trackBatch" BOOLEAN NOT NULL DEFAULT false,
  "trackSerial" BOOLEAN NOT NULL DEFAULT false,
  "trackExpiry" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Product_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ProductCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "Product_baseUomId_fkey" FOREIGN KEY ("baseUomId") REFERENCES "UnitOfMeasure"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Product_cooperativeId_sku_key" ON "Product"("cooperativeId", "sku");
CREATE INDEX IF NOT EXISTS "Product_cooperativeId_productType_idx" ON "Product"("cooperativeId", "productType");

CREATE TABLE IF NOT EXISTS "Warehouse" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "branchId" TEXT,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "location" TEXT,
  "managerName" TEXT,
  "capacity" DECIMAL(14,2),
  "description" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Warehouse_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Warehouse_cooperativeId_code_key" ON "Warehouse"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "Warehouse_cooperativeId_idx" ON "Warehouse"("cooperativeId");

CREATE TABLE IF NOT EXISTS "ProductBatch" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "batchNumber" TEXT NOT NULL,
  "lotNumber" TEXT,
  "manufacturedDate" TIMESTAMP(3),
  "expiryDate" TIMESTAMP(3),
  "quantity" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProductBatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProductBatch_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProductBatch_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ProductBatch_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProductBatch_cooperativeId_productId_warehouseId_batchNumber_key" ON "ProductBatch"("cooperativeId", "productId", "warehouseId", "batchNumber");
CREATE INDEX IF NOT EXISTS "ProductBatch_cooperativeId_status_idx" ON "ProductBatch"("cooperativeId", "status");

CREATE TABLE IF NOT EXISTS "InventoryBalance" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "physicalQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "reservedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "quarantinedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "damagedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "inTransitQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "avgUnitCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "totalValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryBalance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryBalance_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InventoryBalance_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InventoryBalance_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryBalance_cooperativeId_productId_warehouseId_key" ON "InventoryBalance"("cooperativeId", "productId", "warehouseId");
CREATE INDEX IF NOT EXISTS "InventoryBalance_cooperativeId_idx" ON "InventoryBalance"("cooperativeId");

CREATE TABLE IF NOT EXISTS "InventoryMovement" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "batchId" TEXT,
  "movementType" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "unitCost" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "totalCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "referenceNumber" TEXT,
  "idempotencyKey" TEXT,
  "sourceModule" TEXT NOT NULL DEFAULT 'INVENTORY',
  "sourceRecordId" TEXT,
  "journalEntryId" TEXT,
  "reason" TEXT,
  "performedById" TEXT NOT NULL,
  "movementDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InventoryMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InventoryMovement_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InventoryMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InventoryMovement_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "InventoryMovement_cooperativeId_idempotencyKey_key" ON "InventoryMovement"("cooperativeId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "InventoryMovement_cooperativeId_productId_warehouseId_idx" ON "InventoryMovement"("cooperativeId", "productId", "warehouseId");
CREATE INDEX IF NOT EXISTS "InventoryMovement_cooperativeId_movementDate_idx" ON "InventoryMovement"("cooperativeId", "movementDate");

CREATE TABLE IF NOT EXISTS "StockReservation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "releasedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "fulfilledQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "sourceRef" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "expiresAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockReservation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StockReservation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockReservation_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "StockReservation_cooperativeId_status_idx" ON "StockReservation"("cooperativeId", "status");

CREATE TABLE IF NOT EXISTS "StockTransfer" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "transferNumber" TEXT NOT NULL,
  "sourceWarehouseId" TEXT NOT NULL,
  "destinationWarehouseId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "requestedById" TEXT NOT NULL,
  "approvedById" TEXT,
  "dispatchedAt" TIMESTAMP(3),
  "receivedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockTransfer_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockTransfer_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StockTransfer_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockTransfer_destinationWarehouseId_fkey" FOREIGN KEY ("destinationWarehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockTransfer_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StockTransfer_cooperativeId_transferNumber_key" ON "StockTransfer"("cooperativeId", "transferNumber");
CREATE INDEX IF NOT EXISTS "StockTransfer_cooperativeId_status_idx" ON "StockTransfer"("cooperativeId", "status");

CREATE TABLE IF NOT EXISTS "StockCount" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "countNumber" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "expectedQty" DECIMAL(14,4) NOT NULL,
  "countedQty" DECIMAL(14,4) NOT NULL,
  "discrepancyQty" DECIMAL(14,4) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  "countedById" TEXT NOT NULL,
  "approvedById" TEXT,
  "reason" TEXT,
  "movementId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockCount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockCount_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "StockCount_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockCount_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StockCount_cooperativeId_countNumber_key" ON "StockCount"("cooperativeId", "countNumber");
CREATE INDEX IF NOT EXISTS "StockCount_cooperativeId_status_idx" ON "StockCount"("cooperativeId", "status");
