# HEXORA Database Migration Guide (Prisma 5.22 + Neon PostgreSQL)

## 1. Migration Inventory (Chronological Order)
1. `server/prisma/migrations/20261211_wave1_enterprise_foundation/migration.sql`
2. `server/prisma/migrations/20261211_wave2_finance_inventory/migration.sql`
3. `server/prisma/migrations/20261211_wave3_procurement_sales_scm_logistics/migration.sql`

## 2. Handling `P3005` (Existing Database Created via `prisma db push`)
Because the original Neon database was initialized with `prisma db push` (no `_prisma_migrations` table), running `prisma migrate deploy` directly may report `P3005: The database schema is not empty`.

**Safe Reconciliation Procedure (Test on Isolated Neon Branch First):**
1. Create an isolated Neon branch from production (never test on production directly).
2. Set `DATABASE_URL` in your staging/local `.env` to that isolated branch.
3. Inspect current schema vs. `schema.prisma` (`npm --prefix server run migrate:status`).
4. Baseline the pre-Wave-1 schema if `_prisma_migrations` does not exist, then apply Waves 1, 2, and 3 SQL files in chronological order (`psql` or `prisma db execute --file ...`) and mark each verified migration with `prisma migrate resolve --applied <migration_name>`.
5. Never run `prisma migrate reset` or `prisma db push --force-reset`.
