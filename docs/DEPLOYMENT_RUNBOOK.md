# HEXORA Production Deployment Runbook

## 1. Recommended Build & Start Commands
- **Render Backend Build Command:** `npm install && npm run build` (runs `prisma generate && tsc`; does **not** mutate DB).
- **Render Backend Start Command:** `npm start` (runs `node dist/index.js`; `prestart` has been removed).
- **Vercel Frontend Build Command:** `npm run build` (with `client/vercel.json` SPA rewrites).

## 2. Required Environment Variables
- **Server (`server/.env`):** `DATABASE_URL`, `JWT_SECRET` (required in production), `NODE_ENV=production`, `CLIENT_URL`, `ALLOWED_ORIGINS`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `GEMINI_API_KEY` (optional).
- **Client (`client/.env`):** `VITE_API_URL`, Firebase Web SDK `VITE_FIREBASE_*` keys.

## 3. 10-Step Safe Release Procedure
1. **Database Backup:** Take a Neon snapshot/branch before any schema change.
2. **Staging Migration:** Apply Wave 1–3 migrations in order to an isolated Neon staging branch.
3. **Staging Backend Deploy:** Deploy `server/` to staging and verify `/api/health`.
4. **Staging Frontend Deploy:** Deploy `client/` to Vercel preview and verify SPA routing.
5. **Integration Testing:** Run `TEST_DATABASE_URL=<staging_url> npm --prefix server run test:integration` and browser smoke tests across all 6 personas.
6. **Production Migration Review:** Review staging `migrate:status` and row counts.
7. **Explicit Production Authorization:** Obtain maintainer approval before touching production DB.
8. **Controlled Production Release:** Apply reviewed migrations to production Neon DB, then deploy Render + Vercel.
9. **Post-Deployment Verification:** Verify `/api/health`, login/OTP, LMS, Employment, and ERP workspaces (`en`/`kn`/`hi`).
10. **Rollback Procedure:** Revert Render/Vercel deployment to previous release and restore Neon snapshot if needed.
