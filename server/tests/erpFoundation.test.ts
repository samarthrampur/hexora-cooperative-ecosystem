import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERP_MODULE_REGISTRY,
  evaluatePermissionList,
  getUserRoleNames,
  resolveAuthorizedCooperativeId,
} from '../src/services/erpPermission.service';
import { sanitizeAuditPayload } from '../src/services/audit.service';
import prisma from '../src/prisma/client';

test('ERP_MODULE_REGISTRY registers all 24 unique ERP modules', () => {
  assert.equal(ERP_MODULE_REGISTRY.length, 24);
  const keys = new Set(ERP_MODULE_REGISTRY.map((m) => m.moduleKey));
  assert.equal(keys.size, 24);
});

test('evaluatePermissionList enforces granular module and action matching', () => {
  assert.equal(evaluatePermissionList(['*:*'], 'FINANCE', 'POST'), true);
  assert.equal(evaluatePermissionList(['FINANCE:*'], 'FINANCE', 'APPROVE'), true);
  assert.equal(evaluatePermissionList(['FINANCE:VIEW'], 'FINANCE', 'VIEW'), true);
  assert.equal(evaluatePermissionList(['FINANCE:VIEW'], 'FINANCE', 'POST'), false);
  assert.equal(evaluatePermissionList(['APPROVALS:SUBMIT'], 'ADMIN_CONFIG', 'CONFIGURE'), false);
});

test('sanitizeAuditPayload recursively redacts sensitive keys', () => {
  const cleaned = sanitizeAuditPayload({
    email: 'admin@hexora.org',
    passwordHash: 'secret_hash',
    nested: {
      otp: '123456',
      apiKey: 'live_key',
      safeField: 'ok',
    },
  }) as any;

  assert.equal(cleaned.email, 'admin@hexora.org');
  assert.equal(cleaned.passwordHash, '[REDACTED]');
  assert.equal(cleaned.nested.otp, '[REDACTED]');
  assert.equal(cleaned.nested.apiKey, '[REDACTED]');
  assert.equal(cleaned.nested.safeField, 'ok');
});

test('getUserRoleNames extracts intendedRole and userRoles without duplicates', () => {
  const roles = getUserRoleNames({
    intendedRole: 'COOPERATIVE_ADMIN',
    userRoles: [{ role: { name: 'COOPERATIVE_ADMIN' } }, { role: { name: 'LEARNER' } }],
  });
  assert.deepEqual(roles.sort(), ['COOPERATIVE_ADMIN', 'LEARNER']);
});

test('resolveAuthorizedCooperativeId blocks cross-organization access for non-SUPER_ADMIN', async () => {
  const originalFindMany = prisma.member.findMany;
  (prisma.member as any).findMany = async () => [{ cooperativeId: 'coop-org-1' }];

  try {
    const allowedId = await resolveAuthorizedCooperativeId({
      id: 'user-1',
      intendedRole: 'COOPERATIVE_ADMIN',
      userRoles: [],
    });
    assert.equal(allowedId, 'coop-org-1');

    await assert.rejects(
      () =>
        resolveAuthorizedCooperativeId(
          { id: 'user-1', intendedRole: 'COOPERATIVE_ADMIN', userRoles: [] },
          'coop-org-2'
        ),
      (err: any) => err.status === 403
    );
  } finally {
    (prisma.member as any).findMany = originalFindMany;
  }
});
