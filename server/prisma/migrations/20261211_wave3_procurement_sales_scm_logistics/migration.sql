-- HEXORA Wave 3: Procurement, SRM, Sales, CRM, Supply Chain, Warehouse Ops & Logistics
-- Non-destructive, additive migration for PostgreSQL (Neon)

-- 1. Extend FinanceParty with shared commercial master fields
ALTER TABLE "FinanceParty"
  ADD COLUMN IF NOT EXISTS "branchId" TEXT,
  ADD COLUMN IF NOT EXISTS "linkedMemberId" TEXT,
  ADD COLUMN IF NOT EXISTS "partyClassification" TEXT,
  ADD COLUMN IF NOT EXISTS "displayName" TEXT,
  ADD COLUMN IF NOT EXISTS "contactPerson" TEXT,
  ADD COLUMN IF NOT EXISTS "pan" TEXT,
  ADD COLUMN IF NOT EXISTS "billingAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "shippingAddress" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentTerms" TEXT,
  ADD COLUMN IF NOT EXISTS "creditLimit" DECIMAL(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "creditStatus" TEXT NOT NULL DEFAULT 'GOOD',
  ADD COLUMN IF NOT EXISTS "approvalStatus" TEXT NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'INR';

-- 2. Extend FinancialConfig with GRNI & source-aware GL accounts
ALTER TABLE "FinancialConfig"
  ADD COLUMN IF NOT EXISTS "grniAccountId" TEXT,
  ADD COLUMN IF NOT EXISTS "wipAccountId" TEXT,
  ADD COLUMN IF NOT EXISTS "internalExpenseAccountId" TEXT,
  ADD COLUMN IF NOT EXISTS "salesRevenueAccountId" TEXT,
  ADD COLUMN IF NOT EXISTS "freightExpenseAccountId" TEXT,
  ADD COLUMN IF NOT EXISTS "taxPayableAccountId" TEXT;

-- 3. Procurement & SRM Tables
CREATE TABLE IF NOT EXISTS "SupplierProduct" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "supplierSku" TEXT,
  "quotedPrice" DECIMAL(14,2) NOT NULL,
  "minOrderQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
  "leadTimeDays" INTEGER NOT NULL DEFAULT 7,
  "isPreferred" BOOLEAN NOT NULL DEFAULT false,
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo" TIMESTAMP(3),
  CONSTRAINT "SupplierProduct_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierProduct_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierProduct_cooperativeId_partyId_productId_key" ON "SupplierProduct"("cooperativeId", "partyId", "productId");

CREATE TABLE IF NOT EXISTS "SupplierAgreement" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "agreementNumber" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "paymentTerms" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierAgreement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierAgreement_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierAgreement_cooperativeId_agreementNumber_key" ON "SupplierAgreement"("cooperativeId", "agreementNumber");

CREATE TABLE IF NOT EXISTS "PurchaseRequisition" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "reqNumber" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "departmentId" TEXT,
  "branchId" TEXT,
  "warehouseId" TEXT NOT NULL,
  "requiredDate" TIMESTAMP(3) NOT NULL,
  "priority" TEXT NOT NULL DEFAULT 'NORMAL',
  "justification" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "approvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseRequisition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseRequisition_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseRequisition_cooperativeId_reqNumber_key" ON "PurchaseRequisition"("cooperativeId", "reqNumber");

CREATE TABLE IF NOT EXISTS "PurchaseRequisitionLine" (
  "id" TEXT NOT NULL,
  "requisitionId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "requestedQty" DECIMAL(14,4) NOT NULL,
  "orderedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "estimatedCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
  CONSTRAINT "PurchaseRequisitionLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseRequisitionLine_requisitionId_fkey" FOREIGN KEY ("requisitionId") REFERENCES "PurchaseRequisition"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "RequestForQuotation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "rfqNumber" TEXT NOT NULL,
  "requisitionId" TEXT,
  "title" TEXT NOT NULL,
  "deadline" TIMESTAMP(3) NOT NULL,
  "terms" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RequestForQuotation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RequestForQuotation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "RequestForQuotation_cooperativeId_rfqNumber_key" ON "RequestForQuotation"("cooperativeId", "rfqNumber");

CREATE TABLE IF NOT EXISTS "SupplierQuotation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "rfqId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "quotationNumber" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "deliveryCharges" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "totalLandedCost" DECIMAL(14,2) NOT NULL,
  "leadTimeDays" INTEGER NOT NULL DEFAULT 7,
  "paymentTerms" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "selectionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierQuotation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierQuotation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SupplierQuotation_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "RequestForQuotation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierQuotation_cooperativeId_quotationNumber_key" ON "SupplierQuotation"("cooperativeId", "quotationNumber");

CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "poNumber" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "branchId" TEXT,
  "departmentId" TEXT,
  "warehouseId" TEXT NOT NULL,
  "requisitionId" TEXT,
  "quotationId" TEXT,
  "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expectedDate" TIMESTAMP(3) NOT NULL,
  "paymentTerms" TEXT,
  "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseOrder_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_cooperativeId_poNumber_key" ON "PurchaseOrder"("cooperativeId", "poNumber");

CREATE TABLE IF NOT EXISTS "PurchaseOrderLine" (
  "id" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "orderedQty" DECIMAL(14,4) NOT NULL,
  "receivedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "invoicedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  CONSTRAINT "PurchaseOrderLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseOrderLine_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GoodsReceipt" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "grnNumber" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "deliveryRef" TEXT,
  "receiptDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" TEXT NOT NULL DEFAULT 'PENDING_INSPECTION',
  "idempotencyKey" TEXT,
  "receivedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoodsReceipt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GoodsReceipt_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "GoodsReceipt_cooperativeId_grnNumber_key" ON "GoodsReceipt"("cooperativeId", "grnNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "GoodsReceipt_cooperativeId_idempotencyKey_key" ON "GoodsReceipt"("cooperativeId", "idempotencyKey");

CREATE TABLE IF NOT EXISTS "GoodsReceiptLine" (
  "id" TEXT NOT NULL,
  "goodsReceiptId" TEXT NOT NULL,
  "poLineId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "receivedQty" DECIMAL(14,4) NOT NULL,
  "acceptedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "rejectedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "batchNumber" TEXT,
  "expiryDate" TIMESTAMP(3),
  "movementId" TEXT,
  CONSTRAINT "GoodsReceiptLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "GoodsReceiptLine_goodsReceiptId_fkey" FOREIGN KEY ("goodsReceiptId") REFERENCES "GoodsReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "QualityInspection" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "inspectionNumber" TEXT NOT NULL,
  "goodsReceiptId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "batchNumber" TEXT,
  "inspectedQty" DECIMAL(14,4) NOT NULL,
  "acceptedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "rejectedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "defectReason" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "inspectorId" TEXT,
  "inspectedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QualityInspection_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QualityInspection_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "QualityInspection_cooperativeId_inspectionNumber_key" ON "QualityInspection"("cooperativeId", "inspectionNumber");

CREATE TABLE IF NOT EXISTS "InvoiceMatch" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "matchNumber" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "goodsReceiptId" TEXT,
  "financeInvoiceId" TEXT NOT NULL,
  "poAmount" DECIMAL(14,2) NOT NULL,
  "grnAmount" DECIMAL(14,2) NOT NULL,
  "invoiceAmount" DECIMAL(14,2) NOT NULL,
  "varianceAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'UNMATCHED',
  "approvedById" TEXT,
  "journalEntryId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceMatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvoiceMatch_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "InvoiceMatch_cooperativeId_matchNumber_key" ON "InvoiceMatch"("cooperativeId", "matchNumber");

CREATE TABLE IF NOT EXISTS "SupplierReturn" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "returnNumber" TEXT NOT NULL,
  "purchaseOrderId" TEXT,
  "goodsReceiptId" TEXT,
  "partyId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "reason" TEXT NOT NULL,
  "isRejectedGoods" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "movementId" TEXT,
  "creditDebitAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierReturn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierReturn_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SupplierReturn_cooperativeId_returnNumber_key" ON "SupplierReturn"("cooperativeId", "returnNumber");

-- 4. Sales & CRM Tables
CREATE TABLE IF NOT EXISTS "Lead" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "leadNumber" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "source" TEXT,
  "interestedProducts" TEXT,
  "estimatedValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "followUpDate" TIMESTAMP(3),
  "assignedToId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'NEW',
  "convertedPartyId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Lead_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Lead_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Lead_cooperativeId_leadNumber_key" ON "Lead"("cooperativeId", "leadNumber");

CREATE TABLE IF NOT EXISTS "Opportunity" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "oppNumber" TEXT NOT NULL,
  "leadId" TEXT,
  "partyId" TEXT,
  "title" TEXT NOT NULL,
  "estimatedValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "expectedCloseDate" TIMESTAMP(3),
  "stage" TEXT NOT NULL DEFAULT 'PROSPECTING',
  "probability" INTEGER NOT NULL DEFAULT 25,
  "assignedToId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Opportunity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Opportunity_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Opportunity_cooperativeId_oppNumber_key" ON "Opportunity"("cooperativeId", "oppNumber");

CREATE TABLE IF NOT EXISTS "CustomerActivity" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "partyId" TEXT,
  "leadId" TEXT,
  "activityType" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "dueDate" TIMESTAMP(3),
  "assignedToId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerActivity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerActivity_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "PriceList" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "partyId" TEXT,
  "productId" TEXT NOT NULL,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "minQty" DECIMAL(14,4) NOT NULL DEFAULT 1,
  "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "PriceList_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PriceList_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "PriceList_cooperativeId_code_key" ON "PriceList"("cooperativeId", "code");

CREATE TABLE IF NOT EXISTS "SalesQuotation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "quoteNumber" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "validUntil" TIMESTAMP(3) NOT NULL,
  "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "convertedOrderId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesQuotation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesQuotation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SalesQuotation_cooperativeId_quoteNumber_key" ON "SalesQuotation"("cooperativeId", "quoteNumber");

CREATE TABLE IF NOT EXISTS "SalesQuotationLine" (
  "id" TEXT NOT NULL,
  "quotationId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  CONSTRAINT "SalesQuotationLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesQuotationLine_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "SalesQuotation"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "SalesOrder" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "soNumber" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "branchId" TEXT,
  "warehouseId" TEXT NOT NULL,
  "quotationId" TEXT,
  "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requestedDeliveryDate" TIMESTAMP(3) NOT NULL,
  "totalAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "createdById" TEXT NOT NULL,
  "approvedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesOrder_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "SalesOrder_cooperativeId_soNumber_key" ON "SalesOrder"("cooperativeId", "soNumber");

CREATE TABLE IF NOT EXISTS "SalesOrderLine" (
  "id" TEXT NOT NULL,
  "salesOrderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "orderedQty" DECIMAL(14,4) NOT NULL,
  "reservedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "deliveredQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "invoicedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "unitPrice" DECIMAL(14,2) NOT NULL,
  "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  "reservationId" TEXT,
  CONSTRAINT "SalesOrderLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesOrderLine_salesOrderId_fkey" FOREIGN KEY ("salesOrderId") REFERENCES "SalesOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "FulfilmentOrder" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "fulfilmentNumber" TEXT NOT NULL,
  "salesOrderId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "pickingStatus" TEXT NOT NULL DEFAULT 'PENDING',
  "dispatchedQty" DECIMAL(14,4) NOT NULL DEFAULT 0,
  "idempotencyKey" TEXT,
  "deliveryRef" TEXT,
  "dispatchedAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FulfilmentOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FulfilmentOrder_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "FulfilmentOrder_cooperativeId_fulfilmentNumber_key" ON "FulfilmentOrder"("cooperativeId", "fulfilmentNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "FulfilmentOrder_cooperativeId_idempotencyKey_key" ON "FulfilmentOrder"("cooperativeId", "idempotencyKey");

CREATE TABLE IF NOT EXISTS "CustomerReturn" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "rmaNumber" TEXT NOT NULL,
  "salesOrderId" TEXT NOT NULL,
  "financeInvoiceId" TEXT,
  "partyId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "quantity" DECIMAL(14,4) NOT NULL,
  "reason" TEXT NOT NULL,
  "disposition" TEXT NOT NULL DEFAULT 'PENDING_INSPECTION',
  "creditAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "movementId" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerReturn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CustomerReturn_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CustomerReturn_cooperativeId_rmaNumber_key" ON "CustomerReturn"("cooperativeId", "rmaNumber");

-- 5. Supply Chain, Warehouse Ops & Logistics Tables
CREATE TABLE IF NOT EXISTS "StorageLocation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "zone" TEXT,
  "aisle" TEXT,
  "rack" TEXT,
  "shelf" TEXT,
  "bin" TEXT,
  "locationType" TEXT NOT NULL DEFAULT 'STORAGE',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "StorageLocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StorageLocation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "StorageLocation_cooperativeId_warehouseId_code_key" ON "StorageLocation"("cooperativeId", "warehouseId", "code");

CREATE TABLE IF NOT EXISTS "DemandForecast" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "periodLabel" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "historicalPeriods" INTEGER NOT NULL DEFAULT 0,
  "forecastQty" DECIMAL(14,4) NOT NULL,
  "confidenceNote" TEXT,
  "overrideReason" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DemandForecast_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DemandForecast_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "ReplenishmentRecommendation" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "warehouseId" TEXT NOT NULL,
  "availableQty" DECIMAL(14,4) NOT NULL,
  "incomingQty" DECIMAL(14,4) NOT NULL,
  "openDemandQty" DECIMAL(14,4) NOT NULL,
  "projectedQty" DECIMAL(14,4) NOT NULL,
  "recommendedQty" DECIMAL(14,4) NOT NULL,
  "suggestedPartyId" TEXT,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "convertedRecordId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReplenishmentRecommendation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReplenishmentRecommendation_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Transporter" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "serviceArea" TEXT,
  "transportType" TEXT NOT NULL DEFAULT 'ROAD',
  "contactPhone" TEXT,
  "ratePerKm" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "Transporter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Transporter_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Transporter_cooperativeId_code_key" ON "Transporter"("cooperativeId", "code");

CREATE TABLE IF NOT EXISTS "Vehicle" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "transporterId" TEXT NOT NULL,
  "vehicleNumber" TEXT NOT NULL,
  "vehicleType" TEXT NOT NULL,
  "capacityKg" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
  CONSTRAINT "Vehicle_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Vehicle_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Vehicle_cooperativeId_vehicleNumber_key" ON "Vehicle"("cooperativeId", "vehicleNumber");

CREATE TABLE IF NOT EXISTS "Shipment" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "shipmentNumber" TEXT NOT NULL,
  "shipmentType" TEXT NOT NULL,
  "referenceType" TEXT NOT NULL,
  "referenceId" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "transporterId" TEXT,
  "vehicleId" TEXT,
  "estimatedDelivery" TIMESTAMP(3),
  "actualDelivery" TIMESTAMP(3),
  "trackingRef" TEXT,
  "freightCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "podReceiver" TEXT,
  "podNotes" TEXT,
  "podDeliveredQty" DECIMAL(14,4),
  "status" TEXT NOT NULL DEFAULT 'PLANNED',
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Shipment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Shipment_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "Shipment_cooperativeId_shipmentNumber_key" ON "Shipment"("cooperativeId", "shipmentNumber");

CREATE TABLE IF NOT EXISTS "ShipmentTrackingEvent" (
  "id" TEXT NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "location" TEXT NOT NULL,
  "notes" TEXT,
  "recordedById" TEXT NOT NULL,
  "eventTime" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentTrackingEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentTrackingEvent_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
