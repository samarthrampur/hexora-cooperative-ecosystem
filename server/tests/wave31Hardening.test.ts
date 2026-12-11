import test from 'node:test';
import assert from 'node:assert/strict';
import { toPaise } from '../src/services/finance.service';
import { withSerializableRetry } from '../src/utils/prismaRetry';
import { createRateLimiter } from '../src/middleware/rateLimit';

test('Wave 3.1 Security: toPaise rejects out-of-bounds or NaN financial amounts', () => {
  assert.throws(() => toPaise(1e12), /out-of-bounds/);
  assert.throws(() => toPaise(Number.NaN), /out-of-bounds/);
  assert.equal(toPaise(99999999.99), 9999999999);
});

test('Wave 3.1 Concurrency: withSerializableRetry retries P2034 conflicts and succeeds', async () => {
  let calls = 0;
  const result = await withSerializableRetry(async () => {
    calls += 1;
    if (calls < 3) {
      throw Object.assign(new Error('Transaction failed due to a write conflict'), { code: 'P2034' });
    }
    return 'COMMITTED';
  }, 3);
  assert.equal(result, 'COMMITTED');
  assert.equal(calls, 3);
});

test('Wave 3.1 Concurrency: withSerializableRetry does not retry non-serialization business errors', async () => {
  let calls = 0;
  await assert.rejects(
    () =>
      withSerializableRetry(async () => {
        calls += 1;
        throw new Error('Insufficient stock');
      }, 3),
    /Insufficient stock/
  );
  assert.equal(calls, 1);
});

test('Wave 3.1 Security: createRateLimiter enforces 429 after maxRequests', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2, keyPrefix: 'test' });
  const req: any = { ip: '127.0.0.10' };
  let statusCode = 200;
  const headers: Record<string, string> = {};
  const res: any = {
    setHeader: (k: string, v: string) => {
      headers[k] = v;
    },
    status: (code: number) => {
      statusCode = code;
      return { json: () => {} };
    },
  };

  let nextCount = 0;
  limiter(req, res, () => { nextCount += 1; });
  limiter(req, res, () => { nextCount += 1; });
  limiter(req, res, () => { nextCount += 1; });

  assert.equal(nextCount, 2);
  assert.equal(statusCode, 429);
  assert.ok(Number(headers['Retry-After']) >= 1);
});
