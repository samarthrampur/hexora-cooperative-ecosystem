# HEXORA ERP — Implementation Status & Architecture Tracker

**Last Updated:** 2026-12-11  
**Current Wave:** Wave 3 Implemented (Procurement, SRM, Sales, CRM, Supply Chain Control Tower, Warehouse Ops & Logistics)  
**Next Target:** Wave 4 (Manufacturing, BoM, MRP, Quality Management, HR, Payroll, Assets & Projects)

---

## 1. Phase Completion Matrix

| Phase | Scope | Status | Notes |
|---|---|---|---|
| Phase 0–2 | Enterprise Foundation & ERP UI Shell | **Implemented** | Org isolation, 24-module registry, RBAC, Approvals, Audit Logs, `DataTable`, `en`/`kn`/`hi` |
| Phase 3–4 (Wave 2) | Finance & Accounting + Product & Inventory | **Implemented + Hardened** | CoA, Indian FY, Double-entry GL (`paise`), GRNI clearing, source-aware GL posting, Weighted Average Cost, Reservations, Transfers |
| Wave 3 (Phases A–F) | Procurement, SRM, Sales, CRM, SCM, Warehouse & Logistics | **Implemented** | P2P (PR -> RFQ -> PO -> GRN -> QC -> 3-Way Match -> AP), O2C (Lead -> Quote -> SO -> Reserve -> Dispatch/COGS -> AR -> RMA), Control Tower, Demand/Replenishment, Storage Locations, Shipments & POD |
| Wave 4 | Manufacturing, MRP, Quality, HR & Payroll | **Pending** | Planned placeholders at `/erp/manufacturing`, `/erp/hr-payroll` |
| Wave 5 | Assets, BI, Full Acceptance & Deploy | **Pending** | Planned placeholders at `/erp/assets-projects`, `/erp/bi-reports` |

---

## 2. Database Schema & Non-Destructive Migrations
- **Wave 1 SQL:** `server/prisma/migrations/20261211_wave1_enterprise_foundation/migration.sql`
- **Wave 2 SQL:** `server/prisma/migrations/20261211_wave2_finance_inventory/migration.sql`
- **Wave 3 SQL:** `server/prisma/migrations/20261211_wave3_procurement_sales_scm_logistics/migration.sql`
- **Isolated DB Verification Blocker:** `DATABASE_URL` in `server/.env` points to production Neon PostgreSQL (`ep-polished-mouse-bdiy1wv4-pooler.c-8.us-east-2.aws.neon.tech/neondb`), `TEST_DATABASE_URL` is not configured, and no local PostgreSQL/Docker service is installed. Migrations have **not** been executed against production; DB-backed integration acceptance tests remain pending an isolated staging/dev Neon branch.

---

## 3. Accounting & Inventory Posting Rules (Hardened in Wave 3)
- **PO Creation/Issuance:** No physical stock movement, no AP liability.
- **Accepted GRN (`GRN_ACCRUAL`):** `Dr Inventory Asset / Cr GRNI Clearing` (prevents duplicate AP).
- **3-Way Matched Supplier Invoice:** `Dr GRNI Clearing / Cr Accounts Payable Control`.
- **Sales Order Confirmation:** Reserves available stock (`Serializable` transaction); physical stock unchanged.
- **Sales Dispatch (`SALES_ISSUE`):** Consumes reservation, `Dr COGS / Cr Inventory Asset`.
- **Customer Invoice:** `Dr Accounts Receivable / Cr Sales Revenue` (no duplicate COGS/Inventory).
- **Customer Return (`CUSTOMER_RETURN`):** `Dr Inventory Asset / Cr COGS` (on `RETURN_TO_STOCK` disposition) + optional AR Credit Note.
- **Warehouse Transfer:** `inTransitQty` tracking; skips expense/GL posting.

---

## 4. Verification Results (Latest Run)
- `npx prisma validate` (`server/`): **Passed** (`exit code 0`).
- `npm --prefix server run build` (`prisma generate && tsc`): **Passed** (`exit code 0`).
- `npx --prefix server tsx --test server/tests/erpFoundation.test.ts server/tests/wave2FinanceInventory.test.ts server/tests/wave3Domain.test.ts`: **Passed** (`16/16` tests passed, `0` failed).
- Trilingual key parity (`en`, `kn`, `hi` across `common`, `auth`, `purpose`, `dashboard`, `erp`): **Passed** (`0` missing keys).
- **DB-Backed Integration & Browser E2E Tests:** **Blocked / Not Executed** (awaiting isolated `TEST_DATABASE_URL`).
