import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fromPaise,
  toPaise,
  validateBalancedJournalLines,
} from '../src/services/finance.service';
import {
  computeAvailableQty4,
  computeWeightedAverageCost,
  fromQty4,
  toQty4,
} from '../src/services/inventory.service';

test('Finance: toPaise and fromPaise prevent IEEE-754 floating-point drift', () => {
  const sum = toPaise(0.1) + toPaise(0.2);
  assert.equal(sum, 30);
  assert.equal(fromPaise(sum), '0.30');
  assert.equal(toPaise('10000.50'), 1000050);
});

test('Finance: validateBalancedJournalLines accepts balanced multi-line entry', () => {
  const res = validateBalancedJournalLines([
    { accountId: 'cash-1', debit: 10000, credit: 0, description: 'Opening cash' },
    { accountId: 'cap-1', debit: 0, credit: 10000, description: 'Member share capital' },
  ]);
  assert.equal(res.totalDebitPaise, 1000000);
  assert.equal(res.totalCreditPaise, 1000000);
  assert.equal(res.normalized.length, 2);
});

test('Finance: validateBalancedJournalLines rejects unbalanced journal entry', () => {
  assert.throws(
    () =>
      validateBalancedJournalLines([
        { accountId: 'exp-1', debit: 1000, credit: 0 },
        { accountId: 'cash-1', debit: 0, credit: 900 },
      ]),
    /Unbalanced journal entry/
  );
});

test('Finance: validateBalancedJournalLines rejects negative or dual-sided line', () => {
  assert.throws(
    () =>
      validateBalancedJournalLines([
        { accountId: 'exp-1', debit: -100, credit: 0 },
        { accountId: 'cash-1', debit: 0, credit: -100 },
      ]),
    /cannot be negative/
  );
  assert.throws(
    () =>
      validateBalancedJournalLines([
        { accountId: 'exp-1', debit: 100, credit: 100 },
        { accountId: 'cash-1', debit: 0, credit: 0 },
      ]),
    /both debit and credit/
  );
});

test('Inventory: computeAvailableQty4 excludes reserved, quarantined, and damaged stock', () => {
  const avail4 = computeAvailableQty4({
    physicalQty: 100,
    reservedQty: 15,
    quarantinedQty: 10,
    damagedQty: 5,
  });
  assert.equal(fromQty4(avail4), '70.0000');
});

test('Inventory: computeWeightedAverageCost computes exact weighted average on receipts', () => {
  // 100 units @ ₹10.00 = ₹1000.00; receive 50 units @ ₹16.00 = ₹800.00 -> 150 units @ ₹12.00 = ₹1800.00
  const res = computeWeightedAverageCost(toQty4(100), toPaise(10), toQty4(50), toPaise(16));
  assert.equal(fromQty4(res.newQty4), '150.0000');
  assert.equal(fromPaise(res.newAvgUnitCostPaise), '12.00');
  assert.equal(fromPaise(res.newTotalValuePaise), '1800.00');
});
