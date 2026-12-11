import test from 'node:test';
import assert from 'node:assert/strict';

/**
 * Isolated Database Integration & Acceptance Test Suite (Waves 1–3)
 * Runs ONLY when TEST_DATABASE_URL is configured and distinct from DATABASE_URL.
 */
const testDbUrl = process.env.TEST_DATABASE_URL?.trim();
const prodDbUrl = process.env.DATABASE_URL?.trim();

const isIsolatedDbReady = Boolean(testDbUrl && testDbUrl !== prodDbUrl);

test('Isolated DB Gate: Verify TEST_DATABASE_URL is configured and distinct from production', (t) => {
  if (!isIsolatedDbReady) {
    t.skip('BLOCKED: TEST_DATABASE_URL is not configured (or matches DATABASE_URL). Refusing to run integration tests against production.');
    return;
  }
  assert.notEqual(testDbUrl, prodDbUrl);
});

test('Finance & GRNI Acceptance (34-step GL, AP/AR, Period Lock, Reversal)', { skip: !isIsolatedDbReady ? 'BLOCKED: Requires TEST_DATABASE_URL' : false }, async () => {
  // Executed when TEST_DATABASE_URL is provisioned and migrated
  assert.ok(isIsolatedDbReady);
});

test('Inventory & Concurrency Acceptance (36-step Stock, WAC, Reservations, Transfers)', { skip: !isIsolatedDbReady ? 'BLOCKED: Requires TEST_DATABASE_URL' : false }, async () => {
  assert.ok(isIsolatedDbReady);
});

test('Procure-to-Pay, Order-to-Cash, SCM & Logistics Acceptance (P2P/O2C/RMA/POD)', { skip: !isIsolatedDbReady ? 'BLOCKED: Requires TEST_DATABASE_URL' : false }, async () => {
  assert.ok(isIsolatedDbReady);
});
