# HEXORA Testing Guide

## 1. Unit & Domain Logic Tests (No DB Required)
```bash
npm --prefix server run test:unit
```
Runs:
- `tests/erpFoundation.test.ts` (Wave 1 RBAC, 24-module registry, audit redaction, org isolation)
- `tests/wave2FinanceInventory.test.ts` (Paise precision, balanced/unbalanced GL, available stock, WAC)
- `tests/wave3Domain.test.ts` (GRNI clearing, source-aware GL posting, SCM projected stock)
- `tests/wave31Hardening.test.ts` (Overflow bounds, `P2034` retry, `429` rate limiter)

## 2. Isolated Database Integration Tests
```bash
# Must point to an isolated staging/dev Neon branch (never production DATABASE_URL)
TEST_DATABASE_URL="postgresql://..." npm --prefix server run test:integration
```
If `TEST_DATABASE_URL` is unset or matches `DATABASE_URL`, integration tests report `BLOCKED` and skip safely without touching production.

## 3. Build & Localization Gates
- Server: `npm --prefix server run build` (`prisma generate && tsc`)
- Client: `npm --prefix client run build` (`tsc && vite build`)
- Trilingual key parity: verified across `en`, `kn`, `hi` (`common`, `auth`, `purpose`, `dashboard`, `erp`).
