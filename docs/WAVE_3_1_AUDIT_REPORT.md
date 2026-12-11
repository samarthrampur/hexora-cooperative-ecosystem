# HEXORA Wave 3.1 — Engineering Audit & Hardening Report

**Audit Date:** 2026-12-11  
**Baseline:** 98 Prisma models across LMS, Cooperative ERP (Waves 1–3), Employment, and AI Advisor.

## 1. Confirmed Defects Discovered & Fixed

| Severity | Area | Finding | Resolution |
|---|---|---|---|
| **Critical** | Startup / DB | `server/package.json` had `"prestart": "prisma db push"`, mutating DB schema on production startup; `server/src/index.ts` ran `autoSeedIfNeeded()` on startup. | Removed `prestart`; separated `start`, `migrate:status`, `migrate:deploy`, `dev:db:push`, `dev:db:seed`; gated `autoSeedIfNeeded()` behind `NODE_ENV !== 'production' && AUTO_SEED_ON_STARTUP === 'true'`. |
| **High** | Tenant Isolation | `updateTaskStatus`, `reviewLoanApplication`, and `reviewMemberStatus` in `erp.controller.ts` updated records by `id` without verifying `cooperativeId`. | Added `getUserCooperativeId(req.user)` + cooperative ownership checks before mutation (`403`/`404`). |
| **High** | Tenant Isolation | `createInvoice`, `createBankAccount`, and `createBudget` in `erpFinance.controller.ts` did not verify referenced `accountId`/`financialYearId` belonged to the caller's cooperative. | Added `cooperativeId` verification on all referenced GL accounts and financial years. |
| **High** | Auth & Rate Limiting | `auth.routes.ts` lacked rate limiting on `/send-otp`, `/verify-otp`, `/login`, `/forgot-password`, `/reset-password`; `JWT_SECRET` fell back silently in production; `devOtp` could leak in production if SMS provider was unset. | Added `createRateLimiter` (`429` + `Retry-After`), enforced `JWT_SECRET` in production, and gated `devOtp` strictly to `NODE_ENV !== 'production'`. |
| **High** | Repo Security | `server/prisma/hexora.db` is tracked in Git and `.gitignore` lacked `.env.*`, `*.db`, `*.pem`, `*.key`, `coverage/`. | Updated `.gitignore`; documented `git rm --cached server/prisma/hexora.db` for manual Git execution. |
| **Medium** | AI Advisor | `hydrateRoleContext` allowed `COOPERATIVE_ADMIN` without a `Member` record to fall back to `cooperative.findFirst()`; Gemini API key was passed in query string. | Restricted `findFirst()` to `SUPER_ADMIN` only; moved key to `x-goog-api-key` header with explicit untrusted-input framing. |
| **Medium** | Concurrency & Sales | `Serializable` transactions (`createReservation`, `confirmSalesOrder`) lacked `P2034` retry; `SalesOrder` lacked credit-limit check, `/cancel` reservation release, and over-return guard; `Shipment` allowed invalid transitions after `DELIVERED`. | Added `withSerializableRetry`, customer `creditStatus`/`creditLimit` enforcement, `POST /orders/:id/cancel`, over-return guard, and strict shipment state transitions. |
| **Medium** | HTTP Hardening | Missing `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, body size limit, and production 5xx sanitization. | Added security headers, `1mb` JSON/urlencoded limit, `app.disable('x-powered-by')`, and production 5xx error sanitization in `server/src/index.ts`. |

## 2. Unresolved Risks & Intentional Limitations
- **Legacy Cooperative Ledger vs. GL:** `Member` (`shareCapital`, `savingsBalance`), `CooperativeLoan`, and `MemberLedgerEntry` remain separate from `JournalEntry` to avoid duplicating or auto-backfilling historical balances without an approved reconciliation strategy.
- **Database Integration & Browser Tests:** Blocked pending an isolated Neon staging branch (`TEST_DATABASE_URL`).
- **Warehouse Bin-Level Picking/Putaway:** `StorageLocation` defines zones/aisles/racks/bins, while stock balances remain at `(productId, warehouseId)` granularity (bin-level balances planned for Wave 4).
