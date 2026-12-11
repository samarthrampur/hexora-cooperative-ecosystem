-- HEXORA Wave 1 (Phase 1): Shared Enterprise Foundation
-- Non-destructive, additive migration for PostgreSQL (Neon)
-- Safe to run without data loss or database reset.

-- 1. Enhance AuditLog with organization, module, record, and diff metadata
ALTER TABLE "AuditLog"
  ADD COLUMN IF NOT EXISTS "cooperativeId" TEXT,
  ADD COLUMN IF NOT EXISTS "module" TEXT,
  ADD COLUMN IF NOT EXISTS "recordId" TEXT,
  ADD COLUMN IF NOT EXISTS "previousJson" TEXT,
  ADD COLUMN IF NOT EXISTS "newJson" TEXT,
  ADD COLUMN IF NOT EXISTS "reason" TEXT;

CREATE INDEX IF NOT EXISTS "AuditLog_cooperativeId_createdAt_idx" ON "AuditLog"("cooperativeId", "createdAt");
CREATE INDEX IF NOT EXISTS "AuditLog_module_action_idx" ON "AuditLog"("module", "action");

-- 2. Branch Management
CREATE TABLE IF NOT EXISTS "Branch" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'REGIONAL',
  "address" TEXT,
  "city" TEXT,
  "state" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "isHeadOffice" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Branch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Branch_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Branch_cooperativeId_code_key" ON "Branch"("cooperativeId", "code");
CREATE INDEX IF NOT EXISTS "Branch_cooperativeId_idx" ON "Branch"("cooperativeId");

-- 3. Enhance Department with code, branch link, budget, and active flag
ALTER TABLE "Department"
  ADD COLUMN IF NOT EXISTS "code" TEXT,
  ADD COLUMN IF NOT EXISTS "branchId" TEXT,
  ADD COLUMN IF NOT EXISTS "budgetAmount" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "isActive" BOOLEAN NOT NULL DEFAULT true;

-- 4. Organization-Specific Configurable ERP Modules (24-Module Registry)
CREATE TABLE IF NOT EXISTS "OrganizationModuleConfig" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "moduleKey" TEXT NOT NULL,
  "moduleName" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "configJson" TEXT,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationModuleConfig_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OrganizationModuleConfig_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "OrganizationModuleConfig_cooperativeId_moduleKey_key" ON "OrganizationModuleConfig"("cooperativeId", "moduleKey");
CREATE INDEX IF NOT EXISTS "OrganizationModuleConfig_cooperativeId_idx" ON "OrganizationModuleConfig"("cooperativeId");

-- 5. Granular ERP Role & Permission Assignments
CREATE TABLE IF NOT EXISTS "ErpRoleAssignment" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "erpRole" TEXT NOT NULL,
  "permissionsJson" TEXT NOT NULL,
  "branchId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ErpRoleAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ErpRoleAssignment_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "ErpRoleAssignment_cooperativeId_userId_erpRole_key" ON "ErpRoleAssignment"("cooperativeId", "userId", "erpRole");
CREATE INDEX IF NOT EXISTS "ErpRoleAssignment_userId_cooperativeId_idx" ON "ErpRoleAssignment"("userId", "cooperativeId");

-- 6. Centralized Approval Framework
CREATE TABLE IF NOT EXISTS "ApprovalWorkflow" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "moduleKey" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "minAmount" DECIMAL(14,2),
  "maxAmount" DECIMAL(14,2),
  "requiredRole" TEXT NOT NULL DEFAULT 'COOPERATIVE_ADMIN',
  "requireTwoStep" BOOLEAN NOT NULL DEFAULT false,
  "preventSelfApprove" BOOLEAN NOT NULL DEFAULT true,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApprovalWorkflow_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApprovalWorkflow_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApprovalWorkflow_cooperativeId_moduleKey_idx" ON "ApprovalWorkflow"("cooperativeId", "moduleKey");

CREATE TABLE IF NOT EXISTS "ApprovalRequest" (
  "id" TEXT NOT NULL,
  "cooperativeId" TEXT NOT NULL,
  "workflowId" TEXT,
  "moduleKey" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "amount" DECIMAL(14,2),
  "requestedById" TEXT NOT NULL,
  "assignedRole" TEXT NOT NULL DEFAULT 'COOPERATIVE_ADMIN',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "currentStep" INTEGER NOT NULL DEFAULT 1,
  "totalSteps" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApprovalRequest_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApprovalRequest_cooperativeId_fkey" FOREIGN KEY ("cooperativeId") REFERENCES "Cooperative"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ApprovalRequest_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "ApprovalWorkflow"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApprovalRequest_cooperativeId_status_idx" ON "ApprovalRequest"("cooperativeId", "status");
CREATE INDEX IF NOT EXISTS "ApprovalRequest_entityType_entityId_idx" ON "ApprovalRequest"("entityType", "entityId");

CREATE TABLE IF NOT EXISTS "ApprovalAction" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "actorUserId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "comments" TEXT,
  "stepNumber" INTEGER NOT NULL DEFAULT 1,
  "actedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ApprovalAction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ApprovalAction_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ApprovalRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "ApprovalAction_requestId_idx" ON "ApprovalAction"("requestId");
