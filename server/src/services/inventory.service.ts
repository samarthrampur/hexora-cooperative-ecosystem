import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { recordAuditLog } from './audit.service';
import { createAndOptionallyPostJournalEntry, fromPaise, toPaise } from './finance.service';

export class InventoryDomainError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Fixed-point 4-decimal quantity helper (scaled by 10,000) to avoid floating-point drift.
 */
export const toQty4 = (val: string | number | Prisma.Decimal | null | undefined): number => {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === 'object' ? Number(val.toString()) : Number(val);
  if (!Number.isFinite(num)) {
    throw new InventoryDomainError('Invalid numeric stock quantity.');
  }
  return Math.round(num * 10000);
};

export const fromQty4 = (scaled: number): string => {
  return (scaled / 10000).toFixed(4);
};

export const computeAvailableQty4 = (balance: {
  physicalQty: Prisma.Decimal | number | string;
  reservedQty: Prisma.Decimal | number | string;
  quarantinedQty: Prisma.Decimal | number | string;
  damagedQty: Prisma.Decimal | number | string;
}): number => {
  return (
    toQty4(balance.physicalQty) -
    toQty4(balance.reservedQty) -
    toQty4(balance.quarantinedQty) -
    toQty4(balance.damagedQty)
  );
};

/**
 * Weighted Average Cost valuation helper (pure & unit-testable).
 */
export const computeWeightedAverageCost = (
  currentQty4: number,
  currentAvgUnitCostPaise: number,
  incomingQty4: number,
  incomingUnitCostPaise: number
): { newQty4: number; newAvgUnitCostPaise: number; newTotalValuePaise: number } => {
  const newQty4 = currentQty4 + incomingQty4;
  if (newQty4 <= 0) {
    return { newQty4: 0, newAvgUnitCostPaise: 0, newTotalValuePaise: 0 };
  }
  const currentValuePaise = Math.round((currentQty4 / 10000) * currentAvgUnitCostPaise);
  const incomingValuePaise = Math.round((incomingQty4 / 10000) * incomingUnitCostPaise);
  const newTotalValuePaise = currentValuePaise + incomingValuePaise;
  const newAvgUnitCostPaise = Math.round(newTotalValuePaise / (newQty4 / 10000));
  return { newQty4, newAvgUnitCostPaise, newTotalValuePaise };
};

export type StockMovementType =
  | 'OPENING'
  | 'RECEIPT'
  | 'ISSUE'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'ADJUSTMENT_IN'
  | 'ADJUSTMENT_OUT'
  | 'DAMAGE'
  | 'EXPIRY'
  | 'WRITE_OFF';

export type InventoryPostingContext =
  | 'OPENING'
  | 'GRN_ACCRUAL'
  | 'DIRECT_CASH_PURCHASE'
  | 'MANUAL_RECEIPT'
  | 'SALES_ISSUE'
  | 'INTERNAL_CONSUMPTION'
  | 'MANUFACTURING_CONSUMPTION'
  | 'SUPPLIER_RETURN'
  | 'CUSTOMER_RETURN'
  | 'ADJUSTMENT'
  | 'LOSS'
  | 'TRANSFER';

export const resolveInventoryPostingAccounts = (
  movementType: StockMovementType,
  postingContext: InventoryPostingContext | undefined,
  finConfig: {
    inventoryAssetAccountId?: string | null;
    openingInventoryAccountId?: string | null;
    grniAccountId?: string | null;
    apControlAccountId?: string | null;
    cashAccountId?: string | null;
    cogsAccountId?: string | null;
    internalExpenseAccountId?: string | null;
    wipAccountId?: string | null;
    inventoryAdjustmentAccountId?: string | null;
    inventoryLossAccountId?: string | null;
  } | null
): { debitAccountId: string | null; creditAccountId: string | null; skipPosting?: boolean } => {
  if (!finConfig?.inventoryAssetAccountId) {
    return { debitAccountId: null, creditAccountId: null };
  }
  const invAssetId = finConfig.inventoryAssetAccountId;

  if (movementType === 'TRANSFER_OUT' || movementType === 'TRANSFER_IN' || postingContext === 'TRANSFER') {
    return { debitAccountId: null, creditAccountId: null, skipPosting: true };
  }

  if (movementType === 'OPENING' || postingContext === 'OPENING') {
    return { debitAccountId: invAssetId, creditAccountId: finConfig.openingInventoryAccountId || null };
  }

  if (postingContext === 'GRN_ACCRUAL') {
    return { debitAccountId: invAssetId, creditAccountId: finConfig.grniAccountId || null };
  }

  if (postingContext === 'DIRECT_CASH_PURCHASE') {
    return { debitAccountId: invAssetId, creditAccountId: finConfig.cashAccountId || null };
  }

  if (postingContext === 'CUSTOMER_RETURN') {
    return { debitAccountId: invAssetId, creditAccountId: finConfig.cogsAccountId || null };
  }

  if (postingContext === 'SUPPLIER_RETURN') {
    return { debitAccountId: finConfig.grniAccountId || finConfig.apControlAccountId || null, creditAccountId: invAssetId };
  }

  if (postingContext === 'INTERNAL_CONSUMPTION') {
    return { debitAccountId: finConfig.internalExpenseAccountId || null, creditAccountId: invAssetId };
  }

  if (postingContext === 'MANUFACTURING_CONSUMPTION') {
    return { debitAccountId: finConfig.wipAccountId || null, creditAccountId: invAssetId };
  }

  if (postingContext === 'SALES_ISSUE' || movementType === 'ISSUE') {
    return { debitAccountId: finConfig.cogsAccountId || null, creditAccountId: invAssetId };
  }

  if (movementType === 'RECEIPT') {
    // Manual receipt defaults to GRNI clearing if configured, else AP/Cash
    return {
      debitAccountId: invAssetId,
      creditAccountId: finConfig.grniAccountId || finConfig.apControlAccountId || finConfig.cashAccountId || null,
    };
  }

  if (movementType === 'ADJUSTMENT_IN') {
    return { debitAccountId: invAssetId, creditAccountId: finConfig.inventoryAdjustmentAccountId || null };
  }
  if (movementType === 'ADJUSTMENT_OUT') {
    return { debitAccountId: finConfig.inventoryAdjustmentAccountId || null, creditAccountId: invAssetId };
  }

  if (['DAMAGE', 'EXPIRY', 'WRITE_OFF'].includes(movementType) || postingContext === 'LOSS') {
    return { debitAccountId: finConfig.inventoryLossAccountId || null, creditAccountId: invAssetId };
  }

  return { debitAccountId: null, creditAccountId: null };
};

export interface ProcessStockMovementInput {
  cooperativeId: string;
  userId: string;
  productId: string;
  warehouseId: string;
  movementType: StockMovementType;
  quantity: number | string;
  unitCost?: number | string;
  referenceNumber?: string | null;
  idempotencyKey?: string | null;
  sourceModule?: string;
  sourceRecordId?: string | null;
  reason?: string | null;
  postToFinance?: boolean;
  postingContext?: InventoryPostingContext;
  batchNumber?: string | null;
  expiryDate?: Date | null;
  ipAddress?: string;
}

/**
 * Atomically processes a stock movement, updates InventoryBalance with Weighted Average Cost,
 * prevents negative available stock, enforces idempotency, and optionally posts to Finance GL
 * inside the SAME Prisma transaction so partial states cannot occur.
 */
export const processStockMovement = async (
  input: ProcessStockMovementInput,
  externalTx?: Prisma.TransactionClient
) => {
  const run = async (tx: Prisma.TransactionClient) => {
    if (input.idempotencyKey) {
      const existing = await tx.inventoryMovement.findUnique({
        where: {
          cooperativeId_idempotencyKey: {
            cooperativeId: input.cooperativeId,
            idempotencyKey: input.idempotencyKey,
          },
        },
      });
      if (existing) {
        return { movement: existing, duplicate: true };
      }
    }

    const qty4 = toQty4(input.quantity);
    if (qty4 <= 0) {
      throw new InventoryDomainError('Movement quantity must be greater than zero.');
    }

    const [product, warehouse] = await Promise.all([
      tx.product.findFirst({ where: { id: input.productId, cooperativeId: input.cooperativeId } }),
      tx.warehouse.findFirst({ where: { id: input.warehouseId, cooperativeId: input.cooperativeId } }),
    ]);

    if (!product || !product.isActive) {
      throw new InventoryDomainError('Product not found or inactive in this organization.', 404);
    }
    if (product.productType === 'SERVICE') {
      throw new InventoryDomainError('Services do not generate physical inventory movements.', 400);
    }
    if (!warehouse || !warehouse.isActive) {
      throw new InventoryDomainError('Warehouse not found or inactive in this organization.', 404);
    }

    let balance = await tx.inventoryBalance.findUnique({
      where: {
        cooperativeId_productId_warehouseId: {
          cooperativeId: input.cooperativeId,
          productId: product.id,
          warehouseId: warehouse.id,
        },
      },
    });

    if (!balance) {
      balance = await tx.inventoryBalance.create({
        data: {
          cooperativeId: input.cooperativeId,
          productId: product.id,
          warehouseId: warehouse.id,
        },
      });
    }

    const isInbound = ['OPENING', 'RECEIPT', 'TRANSFER_IN', 'ADJUSTMENT_IN'].includes(input.movementType);
    const isOutbound = ['ISSUE', 'TRANSFER_OUT', 'ADJUSTMENT_OUT', 'DAMAGE', 'EXPIRY', 'WRITE_OFF'].includes(
      input.movementType
    );

    if (!isInbound && !isOutbound) {
      throw new InventoryDomainError(`Unsupported movementType "${input.movementType}".`);
    }

    const curPhys4 = toQty4(balance.physicalQty);
    const curAvail4 = computeAvailableQty4(balance);
    const curAvgCostPaise = toPaise(balance.avgUnitCost);

    let effectiveUnitCostPaise =
      input.unitCost !== undefined && input.unitCost !== null && input.unitCost !== ''
        ? toPaise(input.unitCost)
        : isInbound
          ? toPaise(product.purchasePrice)
          : curAvgCostPaise || toPaise(product.purchasePrice);

    if (effectiveUnitCostPaise < 0) {
      throw new InventoryDomainError('Unit cost cannot be negative.');
    }

    let newPhys4 = curPhys4;
    let newAvgCostPaise = curAvgCostPaise;
    let newTotalValuePaise = toPaise(balance.totalValue);

    if (isInbound) {
      const wac = computeWeightedAverageCost(curPhys4, curAvgCostPaise, qty4, effectiveUnitCostPaise);
      newPhys4 = wac.newQty4;
      newAvgCostPaise = wac.newAvgUnitCostPaise;
      newTotalValuePaise = wac.newTotalValuePaise;
    } else {
      if (qty4 > curAvail4) {
        throw new InventoryDomainError(
          `Insufficient available stock for ${product.name} in ${warehouse.name}. Available: ${fromQty4(curAvail4)}, Requested: ${fromQty4(qty4)}.`,
          400
        );
      }
      newPhys4 = curPhys4 - qty4;
      effectiveUnitCostPaise = curAvgCostPaise || effectiveUnitCostPaise;
      newTotalValuePaise = Math.round((newPhys4 / 10000) * newAvgCostPaise);
    }

    const movementTotalCostPaise = Math.round((qty4 / 10000) * effectiveUnitCostPaise);

    // Handle optional batch tracking
    let batchId: string | null = null;
    if (input.batchNumber) {
      const batchNo = input.batchNumber.trim().toUpperCase();
      const existingBatch = await tx.productBatch.findUnique({
        where: {
          cooperativeId_productId_warehouseId_batchNumber: {
            cooperativeId: input.cooperativeId,
            productId: product.id,
            warehouseId: warehouse.id,
            batchNumber: batchNo,
          },
        },
      });
      if (isOutbound) {
        if (!existingBatch) {
          throw new InventoryDomainError(`Batch ${batchNo} not found in ${warehouse.name}.`, 404);
        }
        if (existingBatch.status === 'QUARANTINED' || existingBatch.status === 'EXPIRED') {
          throw new InventoryDomainError(`Batch ${batchNo} is ${existingBatch.status} and cannot be allocated.`, 400);
        }
        if (existingBatch.expiryDate && new Date(existingBatch.expiryDate) < new Date()) {
          throw new InventoryDomainError(`Batch ${batchNo} is expired and cannot be issued.`, 400);
        }
        const batchQty4 = toQty4(existingBatch.quantity);
        if (qty4 > batchQty4) {
          throw new InventoryDomainError(`Insufficient quantity in batch ${batchNo}.`, 400);
        }
        await tx.productBatch.update({
          where: { id: existingBatch.id },
          data: { quantity: new Prisma.Decimal(fromQty4(batchQty4 - qty4)) },
        });
        batchId = existingBatch.id;
      } else {
        const upsertedBatch = await tx.productBatch.upsert({
          where: {
            cooperativeId_productId_warehouseId_batchNumber: {
              cooperativeId: input.cooperativeId,
              productId: product.id,
              warehouseId: warehouse.id,
              batchNumber: batchNo,
            },
          },
          create: {
            cooperativeId: input.cooperativeId,
            productId: product.id,
            warehouseId: warehouse.id,
            batchNumber: batchNo,
            expiryDate: input.expiryDate || null,
            quantity: new Prisma.Decimal(fromQty4(qty4)),
            status: 'ACTIVE',
          },
          update: {
            quantity: new Prisma.Decimal(fromQty4(toQty4(existingBatch?.quantity || 0) + qty4)),
          },
        });
        batchId = upsertedBatch.id;
      }
    }

    // Finance-Inventory Integration (source-aware, atomic inside tx when requested and amount > 0)
    let journalEntryId: string | null = null;
    if (input.postToFinance && movementTotalCostPaise > 0) {
      const finConfig = await tx.financialConfig.findUnique({
        where: { cooperativeId: input.cooperativeId },
      });
      const resolved = resolveInventoryPostingAccounts(
        input.movementType,
        input.postingContext,
        finConfig
      );

      if (!resolved.skipPosting) {
        if (!resolved.debitAccountId || !resolved.creditAccountId) {
          throw new InventoryDomainError(
            'Financial posting failed: Configure Inventory/GRNI/COGS GL account mappings in Finance Settings before posting financial stock movements.',
            400
          );
        }

        const amountStr = fromPaise(movementTotalCostPaise);
        const lines = [
          { accountId: resolved.debitAccountId, debit: amountStr, credit: 0, description: `${input.movementType} ${product.sku}` },
          { accountId: resolved.creditAccountId, debit: 0, credit: amountStr, description: `Inventory ${input.postingContext || input.movementType}` },
        ];

        const { entry } = await createAndOptionallyPostJournalEntry(
          {
            cooperativeId: input.cooperativeId,
            userId: input.userId,
            description: `Inventory ${input.movementType}: ${product.name} (${fromQty4(qty4)} units @ ${warehouse.code})`,
            referenceNumber: input.referenceNumber || null,
            idempotencyKey: input.idempotencyKey ? `INV-GL-${input.idempotencyKey}` : null,
            sourceModule: input.sourceModule || 'INVENTORY',
            sourceRecordId: input.sourceRecordId || product.id,
            postImmediately: true,
            lines,
            ipAddress: input.ipAddress,
          },
          tx
        );
        journalEntryId = entry.id;
      }
    }

    await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: {
        physicalQty: new Prisma.Decimal(fromQty4(newPhys4)),
        avgUnitCost: new Prisma.Decimal((newAvgCostPaise / 100).toFixed(4)),
        totalValue: new Prisma.Decimal(fromPaise(newTotalValuePaise)),
      },
    });

    const movement = await tx.inventoryMovement.create({
      data: {
        cooperativeId: input.cooperativeId,
        productId: product.id,
        warehouseId: warehouse.id,
        batchId,
        movementType: input.movementType,
        quantity: new Prisma.Decimal(fromQty4(qty4)),
        unitCost: new Prisma.Decimal((effectiveUnitCostPaise / 100).toFixed(4)),
        totalCost: new Prisma.Decimal(fromPaise(movementTotalCostPaise)),
        referenceNumber: input.referenceNumber || null,
        idempotencyKey: input.idempotencyKey || null,
        sourceModule: input.sourceModule || 'INVENTORY',
        sourceRecordId: input.sourceRecordId || null,
        journalEntryId,
        reason: input.reason || null,
        performedById: input.userId,
      },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
    });

    return { movement, duplicate: false };
  };

  const result = externalTx ? await run(externalTx) : await prisma.$transaction(run);

  if (!result.duplicate) {
    await recordAuditLog({
      userId: input.userId,
      cooperativeId: input.cooperativeId,
      module: 'INVENTORY',
      action: input.movementType,
      entity: 'InventoryMovement',
      recordId: result.movement.id,
      details: `${input.movementType} ${result.movement.quantity} of ${(result.movement as any).product?.sku || input.productId} at ${(result.movement as any).warehouse?.code || input.warehouseId}`,
      ipAddress: input.ipAddress,
    });
  }

  return result;
};
