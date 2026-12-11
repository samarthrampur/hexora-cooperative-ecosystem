import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInventoryPostingAccounts, toQty4, fromQty4 } from '../src/services/inventory.service';
import { computeProjectedStockAndReplenishment } from '../src/controllers/erpSupplyChain.controller';

const mockFinConfig = {
  inventoryAssetAccountId: 'ACC-INV',
  openingInventoryAccountId: 'ACC-OPEN-EQ',
  grniAccountId: 'ACC-GRNI',
  apControlAccountId: 'ACC-AP',
  cashAccountId: 'ACC-CASH',
  cogsAccountId: 'ACC-COGS',
  internalExpenseAccountId: 'ACC-EXP',
  wipAccountId: 'ACC-WIP',
  inventoryAdjustmentAccountId: 'ACC-ADJ',
  inventoryLossAccountId: 'ACC-LOSS',
};

test('Wave 3 Accounting: GRN_ACCRUAL posts Dr Inventory / Cr GRNI (no duplicate AP)', () => {
  const res = resolveInventoryPostingAccounts('RECEIPT', 'GRN_ACCRUAL', mockFinConfig);
  assert.equal(res.debitAccountId, 'ACC-INV');
  assert.equal(res.creditAccountId, 'ACC-GRNI');
  assert.notEqual(res.creditAccountId, 'ACC-AP');
});

test('Wave 3 Accounting: Source-aware issue postings route to COGS, WIP, or Internal Expense', () => {
  const sales = resolveInventoryPostingAccounts('ISSUE', 'SALES_ISSUE', mockFinConfig);
  assert.deepEqual(sales, { debitAccountId: 'ACC-COGS', creditAccountId: 'ACC-INV' });

  const mfg = resolveInventoryPostingAccounts('ISSUE', 'MANUFACTURING_CONSUMPTION', mockFinConfig);
  assert.deepEqual(mfg, { debitAccountId: 'ACC-WIP', creditAccountId: 'ACC-INV' });

  const internal = resolveInventoryPostingAccounts('ISSUE', 'INTERNAL_CONSUMPTION', mockFinConfig);
  assert.deepEqual(internal, { debitAccountId: 'ACC-EXP', creditAccountId: 'ACC-INV' });
});

test('Wave 3 Accounting: Warehouse transfers skip expense/GL posting', () => {
  const out = resolveInventoryPostingAccounts('TRANSFER_OUT', 'TRANSFER', mockFinConfig);
  const inn = resolveInventoryPostingAccounts('TRANSFER_IN', 'TRANSFER', mockFinConfig);
  assert.equal(out.skipPosting, true);
  assert.equal(inn.skipPosting, true);
});

test('Wave 3 Accounting: Customer and Supplier returns post symmetric reversals', () => {
  const custRet = resolveInventoryPostingAccounts('RECEIPT', 'CUSTOMER_RETURN', mockFinConfig);
  assert.deepEqual(custRet, { debitAccountId: 'ACC-INV', creditAccountId: 'ACC-COGS' });

  const supRet = resolveInventoryPostingAccounts('ISSUE', 'SUPPLIER_RETURN', mockFinConfig);
  assert.deepEqual(supRet, { debitAccountId: 'ACC-GRNI', creditAccountId: 'ACC-INV' });
});

test('Wave 3 SCM: Projected inventory = Available + Incoming PO - Open Demand without double counting', () => {
  // Available 30 + Incoming PO 20 - Open Sales Demand 40 = Projected 10 <= Reorder 25 -> Recommend (Max 100 - 10) = 90
  const plan = computeProjectedStockAndReplenishment({
    availableQty4: toQty4(30),
    incomingPoQty4: toQty4(20),
    openSalesDemandQty4: toQty4(40),
    reorderPoint4: toQty4(25),
    safetyStock4: toQty4(15),
    maxStockLevel4: toQty4(100),
  });
  assert.equal(fromQty4(plan.projected4), '10.0000');
  assert.equal(plan.needsReplenishment, true);
  assert.equal(fromQty4(plan.recommended4), '90.0000');
});
