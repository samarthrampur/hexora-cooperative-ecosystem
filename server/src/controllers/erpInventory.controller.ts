import { Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';
import {
  computeAvailableQty4,
  fromQty4,
  InventoryDomainError,
  processStockMovement,
  StockMovementType,
  toQty4,
} from '../services/inventory.service';
import { fromPaise, toPaise } from '../services/finance.service';
import { withSerializableRetry } from '../utils/prismaRetry';

const getCoopId = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id'] ? String(req.headers['x-cooperative-id']) : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const handleInventoryError = (res: Response, err: any, fallback: string) => {
  if (err?.code === 'P2021' || String(err?.message || '').includes('does not exist')) {
    res.status(503).json({
      error: 'Inventory module tables are not initialized yet. Please apply the Wave 2 database migration.',
      moduleUnavailable: true,
    });
    return;
  }
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Duplicate record: SKU, code, number, or idempotency key already exists.' });
    return;
  }
  res.status(err?.status || 500).json({ error: err?.message || fallback });
};

// 1. Inventory Dashboard
export const getInventoryDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);

    const [products, warehouses, balances, recentMovements, pendingTransfers, pendingCounts, expiringBatches] =
      await Promise.all([
        prisma.product.findMany({
          where: { cooperativeId: coopId, isActive: true },
          include: { category: { select: { name: true } }, baseUom: { select: { symbol: true } } },
        }),
        prisma.warehouse.findMany({ where: { cooperativeId: coopId, isActive: true } }),
        prisma.inventoryBalance.findMany({
          where: { cooperativeId: coopId },
          include: {
            product: { select: { id: true, sku: true, name: true, reorderPoint: true, minStockLevel: true, productType: true } },
            warehouse: { select: { id: true, code: true, name: true } },
          },
        }),
        prisma.inventoryMovement.findMany({
          where: { cooperativeId: coopId },
          include: {
            product: { select: { sku: true, name: true } },
            warehouse: { select: { code: true, name: true } },
          },
          orderBy: { movementDate: 'desc' },
          take: 10,
        }),
        prisma.stockTransfer.count({
          where: { cooperativeId: coopId, status: { in: ['REQUESTED', 'APPROVED', 'IN_TRANSIT'] } },
        }),
        prisma.stockCount.count({ where: { cooperativeId: coopId, status: 'PENDING_APPROVAL' } }),
        prisma.productBatch.findMany({
          where: {
            cooperativeId: coopId,
            expiryDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
          },
          include: { product: { select: { sku: true, name: true } }, warehouse: { select: { code: true } } },
          take: 10,
        }),
      ]);

    const totalValuationPaise = balances.reduce((s, b) => s + toPaise(b.totalValue), 0);
    const totalReserved4 = balances.reduce((s, b) => s + toQty4(b.reservedQty), 0);

    // Aggregate per product for reorder & out-of-stock alerts
    const productAvailMap = new Map<string, number>();
    for (const b of balances) {
      const cur = productAvailMap.get(b.productId) || 0;
      productAvailMap.set(b.productId, cur + computeAvailableQty4(b));
    }

    const lowStockProducts: any[] = [];
    let outOfStockCount = 0;

    for (const p of products) {
      if (p.productType === 'SERVICE') continue;
      const avail4 = productAvailMap.get(p.id) || 0;
      const reorder4 = toQty4(p.reorderPoint);
      const min4 = toQty4(p.minStockLevel);
      if (avail4 <= 0) {
        outOfStockCount += 1;
        lowStockProducts.push({
          id: p.id,
          sku: p.sku,
          name: p.name,
          availableQty: Number(fromQty4(avail4)),
          reorderPoint: Number(p.reorderPoint.toString()),
          alertType: 'OUT_OF_STOCK',
        });
      } else if (avail4 <= Math.max(reorder4, min4) && Math.max(reorder4, min4) > 0) {
        lowStockProducts.push({
          id: p.id,
          sku: p.sku,
          name: p.name,
          availableQty: Number(fromQty4(avail4)),
          reorderPoint: Number(p.reorderPoint.toString()),
          alertType: 'LOW_STOCK',
        });
      }
    }

    const warehouseSummary = warehouses.map((wh) => {
      const whBalances = balances.filter((b) => b.warehouseId === wh.id);
      const valPaise = whBalances.reduce((s, b) => s + toPaise(b.totalValue), 0);
      const phys4 = whBalances.reduce((s, b) => s + toQty4(b.physicalQty), 0);
      return {
        id: wh.id,
        code: wh.code,
        name: wh.name,
        skuCount: whBalances.length,
        totalPhysicalQty: Number(fromQty4(phys4)),
        totalValue: Number(fromPaise(valPaise)),
      };
    });

    res.json({
      kpis: {
        totalActiveProducts: products.length,
        totalWarehouses: warehouses.length,
        totalValuation: Number(fromPaise(totalValuationPaise)),
        lowStockCount: lowStockProducts.filter((p) => p.alertType === 'LOW_STOCK').length,
        outOfStockCount,
        reservedQty: Number(fromQty4(totalReserved4)),
        pendingTransfers,
        pendingReconciliations: pendingCounts,
      },
      lowStockProducts: lowStockProducts.slice(0, 10),
      warehouseSummary,
      recentMovements,
      expiringBatches,
    });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to load Inventory dashboard.');
  }
};

// 2. Categories & Units of Measure
export const getCategories = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const categories = await prisma.productCategory.findMany({
      where: { cooperativeId: coopId },
      include: { parent: { select: { id: true, name: true } }, _count: { select: { products: true } } },
      orderBy: { name: 'asc' },
    });
    res.json({ categories });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch product categories.');
  }
};

export const createCategory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { code, name, parentId, description } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'code and name are required.' });
      return;
    }

    if (parentId) {
      const parent = await prisma.productCategory.findFirst({ where: { id: String(parentId), cooperativeId: coopId } });
      if (!parent) {
        res.status(400).json({ error: 'Parent category not found in this organization.' });
        return;
      }
    }

    const created = await prisma.productCategory.create({
      data: {
        cooperativeId: coopId,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        parentId: parentId || null,
        description: description ? String(description).trim() : null,
      },
    });
    res.status(201).json(created);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create category.');
  }
};

export const getUoms = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const uoms = await prisma.unitOfMeasure.findMany({
      where: { cooperativeId: coopId },
      include: { baseUnit: { select: { id: true, code: true, symbol: true } } },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    res.json({ uoms });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch units of measurement.');
  }
};

export const initializeDefaultUoms = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const count = await prisma.unitOfMeasure.count({ where: { cooperativeId: coopId } });
    if (count > 0) {
      res.status(400).json({ error: 'Units of measurement already initialized.' });
      return;
    }

    const baseDefs = [
      { code: 'PCS', name: 'Piece', symbol: 'pcs', category: 'COUNT', isBaseUnit: true, conversionFactor: 1 },
      { code: 'KG', name: 'Kilogram', symbol: 'kg', category: 'WEIGHT', isBaseUnit: true, conversionFactor: 1 },
      { code: 'LTR', name: 'Litre', symbol: 'L', category: 'VOLUME', isBaseUnit: true, conversionFactor: 1 },
      { code: 'MTR', name: 'Metre', symbol: 'm', category: 'LENGTH', isBaseUnit: true, conversionFactor: 1 },
      { code: 'BOX', name: 'Box', symbol: 'box', category: 'PACK', isBaseUnit: true, conversionFactor: 1 },
    ];

    const created = await prisma.$transaction(async (tx) => {
      const list = [];
      for (const d of baseDefs) {
        const u = await tx.unitOfMeasure.create({
          data: {
            cooperativeId: coopId,
            code: d.code,
            name: d.name,
            symbol: d.symbol,
            category: d.category,
            isBaseUnit: d.isBaseUnit,
            conversionFactor: new Prisma.Decimal(d.conversionFactor),
          },
        });
        list.push(u);
      }
      return list;
    });

    res.status(201).json({ uoms: created });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to initialize units of measurement.');
  }
};

export const createUom = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { code, name, symbol, category, isBaseUnit, baseUnitId, conversionFactor } = req.body;
    if (!code?.trim() || !name?.trim() || !symbol?.trim() || !category) {
      res.status(400).json({ error: 'code, name, symbol, and category are required.' });
      return;
    }

    const factor = Number(conversionFactor ?? 1);
    if (!Number.isFinite(factor) || factor <= 0) {
      res.status(400).json({ error: 'conversionFactor must be a positive number.' });
      return;
    }

    if (baseUnitId) {
      const base = await prisma.unitOfMeasure.findFirst({ where: { id: String(baseUnitId), cooperativeId: coopId } });
      if (!base || base.category !== String(category).toUpperCase()) {
        res.status(400).json({ error: 'Incompatible unit conversion: baseUnit must share the same category.' });
        return;
      }
    }

    const uom = await prisma.unitOfMeasure.create({
      data: {
        cooperativeId: coopId,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        symbol: String(symbol).trim(),
        category: String(category).toUpperCase(),
        isBaseUnit: baseUnitId ? false : Boolean(isBaseUnit ?? true),
        baseUnitId: baseUnitId || null,
        conversionFactor: new Prisma.Decimal(factor.toFixed(6)),
      },
    });
    res.status(201).json(uom);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create unit of measurement.');
  }
};

// 3. Product Master
export const getProducts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const products = await prisma.product.findMany({
      where: { cooperativeId: coopId },
      include: {
        category: { select: { id: true, code: true, name: true } },
        baseUom: { select: { id: true, code: true, symbol: true } },
      },
      orderBy: { name: 'asc' },
    });
    res.json({ products });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch products.');
  }
};

export const createProduct = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const {
      sku,
      name,
      description,
      categoryId,
      productType,
      baseUomId,
      purchasePrice,
      sellingPrice,
      hsnSacCode,
      taxRate,
      barcode,
      minStockLevel,
      maxStockLevel,
      safetyStock,
      reorderPoint,
      trackBatch,
      trackSerial,
      trackExpiry,
    } = req.body;

    if (!sku?.trim() || !name?.trim() || !baseUomId) {
      res.status(400).json({ error: 'sku, name, and baseUomId are required.' });
      return;
    }

    const uom = await prisma.unitOfMeasure.findFirst({ where: { id: String(baseUomId), cooperativeId: coopId } });
    if (!uom) {
      res.status(400).json({ error: 'Invalid base unit of measurement for this organization.' });
      return;
    }

    const product = await prisma.product.create({
      data: {
        cooperativeId: coopId,
        sku: String(sku).trim().toUpperCase(),
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        categoryId: categoryId || null,
        productType: productType ? String(productType).toUpperCase() : 'TRADING_GOODS',
        baseUomId: uom.id,
        purchasePrice: new Prisma.Decimal(Number(purchasePrice || 0).toFixed(2)),
        sellingPrice: new Prisma.Decimal(Number(sellingPrice || 0).toFixed(2)),
        hsnSacCode: hsnSacCode ? String(hsnSacCode).trim() : null,
        taxRate: new Prisma.Decimal(Number(taxRate || 0).toFixed(2)),
        barcode: barcode ? String(barcode).trim() : null,
        minStockLevel: new Prisma.Decimal(Number(minStockLevel || 0).toFixed(4)),
        maxStockLevel: new Prisma.Decimal(Number(maxStockLevel || 0).toFixed(4)),
        safetyStock: new Prisma.Decimal(Number(safetyStock || 0).toFixed(4)),
        reorderPoint: new Prisma.Decimal(Number(reorderPoint || 0).toFixed(4)),
        trackBatch: Boolean(trackBatch),
        trackSerial: Boolean(trackSerial),
        trackExpiry: Boolean(trackExpiry),
      },
      include: { category: true, baseUom: true },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'INVENTORY',
      action: 'CREATE',
      entity: 'Product',
      recordId: product.id,
      details: `Created product ${product.sku} - ${product.name}`,
      ipAddress: req.ip,
    });

    res.status(201).json(product);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create product.');
  }
};

// 4. Warehouses
export const getWarehouses = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const warehouses = await prisma.warehouse.findMany({
      where: { cooperativeId: coopId },
      orderBy: { name: 'asc' },
    });
    res.json({ warehouses });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch warehouses.');
  }
};

export const createWarehouse = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { code, name, branchId, location, managerName, capacity, description } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Warehouse code and name are required.' });
      return;
    }

    const wh = await prisma.warehouse.create({
      data: {
        cooperativeId: coopId,
        branchId: branchId || null,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        location: location ? String(location).trim() : null,
        managerName: managerName ? String(managerName).trim() : null,
        capacity: capacity !== undefined && capacity !== '' ? new Prisma.Decimal(Number(capacity).toFixed(2)) : null,
        description: description ? String(description).trim() : null,
      },
    });
    res.status(201).json(wh);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create warehouse.');
  }
};

// 5. Stock Balances & Movements (Receipts, Issues, Opening, Write-offs)
export const getInventoryBalances = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const warehouseId = req.query.warehouseId ? String(req.query.warehouseId) : undefined;
    const balances = await prisma.inventoryBalance.findMany({
      where: { cooperativeId: coopId, ...(warehouseId ? { warehouseId } : {}) },
      include: {
        product: { include: { baseUom: { select: { symbol: true } }, category: { select: { name: true } } } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json({
      balances: balances.map((b) => ({
        ...b,
        availableQty: Number(fromQty4(computeAvailableQty4(b))),
      })),
    });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch inventory balances.');
  }
};

export const getInventoryMovements = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const movements = await prisma.inventoryMovement.findMany({
      where: { cooperativeId: coopId },
      include: {
        product: { select: { id: true, sku: true, name: true } },
        warehouse: { select: { id: true, code: true, name: true } },
      },
      orderBy: [{ movementDate: 'desc' }, { createdAt: 'desc' }],
      take: 150,
    });
    res.json({ movements });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch inventory movements.');
  }
};

export const recordStockMovement = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const {
      productId,
      warehouseId,
      movementType,
      quantity,
      unitCost,
      referenceNumber,
      idempotencyKey,
      reason,
      postToFinance,
      batchNumber,
      expiryDate,
    } = req.body;

    if (!productId || !warehouseId || !movementType || !quantity) {
      res.status(400).json({ error: 'productId, warehouseId, movementType, and quantity are required.' });
      return;
    }

    const result = await processStockMovement({
      cooperativeId: coopId,
      userId: req.user.id,
      productId: String(productId),
      warehouseId: String(warehouseId),
      movementType: String(movementType).toUpperCase() as StockMovementType,
      quantity,
      unitCost,
      referenceNumber: referenceNumber ? String(referenceNumber) : null,
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
      sourceModule: 'INVENTORY',
      reason: reason ? String(reason) : null,
      postToFinance: Boolean(postToFinance),
      batchNumber: batchNumber ? String(batchNumber) : null,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      ipAddress: req.ip,
    });

    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to record stock movement.');
  }
};

// 6. Concurrency-Safe Stock Reservations
export const getReservations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const reservations = await prisma.stockReservation.findMany({
      where: { cooperativeId: coopId },
      include: {
        product: { select: { sku: true, name: true } },
        warehouse: { select: { code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ reservations });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch stock reservations.');
  }
};

export const createReservation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { productId, warehouseId, quantity, sourceRef, expiresAt } = req.body;
    const reqQty4 = toQty4(quantity);
    if (!productId || !warehouseId || reqQty4 <= 0) {
      res.status(400).json({ error: 'productId, warehouseId, and positive quantity are required.' });
      return;
    }

    const reservation = await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
        const balance = await tx.inventoryBalance.findUnique({
          where: {
            cooperativeId_productId_warehouseId: {
              cooperativeId: coopId,
              productId: String(productId),
              warehouseId: String(warehouseId),
            },
          },
        });
        if (!balance) {
          throw new InventoryDomainError('No stock balance found for this product and warehouse.', 404);
        }
        const avail4 = computeAvailableQty4(balance);
        if (reqQty4 > avail4) {
          throw new InventoryDomainError(
            `Cannot reserve ${fromQty4(reqQty4)} units. Only ${fromQty4(avail4)} units available.`,
            400
          );
        }

        await tx.inventoryBalance.update({
          where: { id: balance.id },
          data: {
            reservedQty: new Prisma.Decimal(fromQty4(toQty4(balance.reservedQty) + reqQty4)),
          },
        });

        return tx.stockReservation.create({
          data: {
            cooperativeId: coopId,
            productId: String(productId),
            warehouseId: String(warehouseId),
            quantity: new Prisma.Decimal(fromQty4(reqQty4)),
            sourceRef: sourceRef ? String(sourceRef) : null,
            status: 'ACTIVE',
            expiresAt: expiresAt ? new Date(expiresAt) : null,
            createdById: req.user.id,
          },
          include: {
            product: { select: { sku: true, name: true } },
            warehouse: { select: { code: true, name: true } },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    );

    res.status(201).json(reservation);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create stock reservation.');
  }
};

export const releaseReservation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { releaseQuantity } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const resv = await tx.stockReservation.findFirst({ where: { id, cooperativeId: coopId } });
      if (!resv) throw new InventoryDomainError('Reservation not found.', 404);
      if (resv.status === 'RELEASED' || resv.status === 'FULFILLED') {
        throw new InventoryDomainError(`Reservation is already ${resv.status}.`, 400);
      }

      const activeRemaining4 = toQty4(resv.quantity) - toQty4(resv.releasedQty) - toQty4(resv.fulfilledQty);
      const rel4 = releaseQuantity !== undefined ? toQty4(releaseQuantity) : activeRemaining4;
      if (rel4 <= 0 || rel4 > activeRemaining4) {
        throw new InventoryDomainError(`Invalid release quantity. Remaining reserved: ${fromQty4(activeRemaining4)}.`, 400);
      }

      const balance = await tx.inventoryBalance.findUnique({
        where: {
          cooperativeId_productId_warehouseId: {
            cooperativeId: coopId,
            productId: resv.productId,
            warehouseId: resv.warehouseId,
          },
        },
      });
      if (balance) {
        const nextReserved4 = Math.max(0, toQty4(balance.reservedQty) - rel4);
        await tx.inventoryBalance.update({
          where: { id: balance.id },
          data: { reservedQty: new Prisma.Decimal(fromQty4(nextReserved4)) },
        });
      }

      const newReleased4 = toQty4(resv.releasedQty) + rel4;
      const nextStatus = newReleased4 + toQty4(resv.fulfilledQty) >= toQty4(resv.quantity) ? 'RELEASED' : 'PARTIAL';
      return tx.stockReservation.update({
        where: { id: resv.id },
        data: {
          releasedQty: new Prisma.Decimal(fromQty4(newReleased4)),
          status: nextStatus,
        },
      });
    });

    res.json(updated);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to release reservation.');
  }
};

// 7. Warehouse Transfers (No double-counting)
export const getTransfers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const transfers = await prisma.stockTransfer.findMany({
      where: { cooperativeId: coopId },
      include: {
        sourceWarehouse: { select: { id: true, code: true, name: true } },
        destinationWarehouse: { select: { id: true, code: true, name: true } },
        product: { select: { id: true, sku: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ transfers });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch warehouse transfers.');
  }
};

export const createTransfer = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { sourceWarehouseId, destinationWarehouseId, productId, quantity, notes } = req.body;
    const qty4 = toQty4(quantity);
    if (!sourceWarehouseId || !destinationWarehouseId || sourceWarehouseId === destinationWarehouseId || !productId || qty4 <= 0) {
      res.status(400).json({ error: 'Distinct source/destination warehouses, productId, and positive quantity are required.' });
      return;
    }

    const [src, dest, prod] = await Promise.all([
      prisma.warehouse.findFirst({ where: { id: String(sourceWarehouseId), cooperativeId: coopId } }),
      prisma.warehouse.findFirst({ where: { id: String(destinationWarehouseId), cooperativeId: coopId } }),
      prisma.product.findFirst({ where: { id: String(productId), cooperativeId: coopId } }),
    ]);
    if (!src || !dest || !prod) {
      res.status(404).json({ error: 'Source warehouse, destination warehouse, or product not found.' });
      return;
    }

    const count = await prisma.stockTransfer.count({ where: { cooperativeId: coopId } });
    const transferNumber = `TRF-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const transfer = await prisma.stockTransfer.create({
      data: {
        cooperativeId: coopId,
        transferNumber,
        sourceWarehouseId: src.id,
        destinationWarehouseId: dest.id,
        productId: prod.id,
        quantity: new Prisma.Decimal(fromQty4(qty4)),
        status: 'REQUESTED',
        requestedById: req.user.id,
        notes: notes ? String(notes) : null,
      },
      include: { sourceWarehouse: true, destinationWarehouse: true, product: true },
    });

    res.status(201).json(transfer);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to create warehouse transfer.');
  }
};

export const advanceTransfer = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { action } = req.body as { action: 'APPROVE' | 'DISPATCH' | 'RECEIVE' | 'CANCEL' };

    const result = await prisma.$transaction(async (tx) => {
      const trf = await tx.stockTransfer.findFirst({ where: { id, cooperativeId: coopId } });
      if (!trf) throw new InventoryDomainError('Transfer not found.', 404);

      if (action === 'APPROVE') {
        if (trf.status !== 'REQUESTED') throw new InventoryDomainError('Transfer must be REQUESTED to approve.', 400);
        if (trf.requestedById === req.user.id) {
          throw new InventoryDomainError('Separation of duties: You cannot approve your own transfer request.', 403);
        }
        return tx.stockTransfer.update({
          where: { id },
          data: { status: 'APPROVED', approvedById: req.user.id },
        });
      }

      if (action === 'DISPATCH') {
        if (trf.status !== 'APPROVED' && trf.status !== 'REQUESTED') {
          throw new InventoryDomainError('Transfer must be APPROVED or REQUESTED to dispatch.', 400);
        }
        const qty4 = toQty4(trf.quantity);
        const srcBal = await tx.inventoryBalance.findUnique({
          where: {
            cooperativeId_productId_warehouseId: {
              cooperativeId: coopId,
              productId: trf.productId,
              warehouseId: trf.sourceWarehouseId,
            },
          },
        });
        const unitCostStr = srcBal ? srcBal.avgUnitCost.toString() : '0';

        await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: trf.productId,
            warehouseId: trf.sourceWarehouseId,
            movementType: 'TRANSFER_OUT',
            quantity: trf.quantity.toString(),
            unitCost: unitCostStr,
            referenceNumber: trf.transferNumber,
            idempotencyKey: `TRF-OUT-${trf.id}`,
            sourceModule: 'INVENTORY',
            sourceRecordId: trf.id,
            reason: `Transfer dispatch ${trf.transferNumber}`,
            postToFinance: false,
            ipAddress: req.ip,
          },
          tx
        );

        // Track inTransitQty on destination without adding to physicalQty yet (prevents double-counting)
        const destBal = await tx.inventoryBalance.upsert({
          where: {
            cooperativeId_productId_warehouseId: {
              cooperativeId: coopId,
              productId: trf.productId,
              warehouseId: trf.destinationWarehouseId,
            },
          },
          create: {
            cooperativeId: coopId,
            productId: trf.productId,
            warehouseId: trf.destinationWarehouseId,
            inTransitQty: new Prisma.Decimal(fromQty4(qty4)),
          },
          update: {},
        });
        if (destBal) {
          await tx.inventoryBalance.update({
            where: { id: destBal.id },
            data: { inTransitQty: new Prisma.Decimal(fromQty4(toQty4(destBal.inTransitQty) + qty4)) },
          });
        }

        return tx.stockTransfer.update({
          where: { id },
          data: { status: 'IN_TRANSIT', dispatchedAt: new Date() },
        });
      }

      if (action === 'RECEIVE') {
        if (trf.status !== 'IN_TRANSIT') throw new InventoryDomainError('Transfer must be IN_TRANSIT to receive.', 400);
        const qty4 = toQty4(trf.quantity);
        const srcOut = await tx.inventoryMovement.findFirst({
          where: { cooperativeId: coopId, idempotencyKey: `TRF-OUT-${trf.id}` },
        });
        const unitCostStr = srcOut ? srcOut.unitCost.toString() : '0';

        const destBal = await tx.inventoryBalance.findUnique({
          where: {
            cooperativeId_productId_warehouseId: {
              cooperativeId: coopId,
              productId: trf.productId,
              warehouseId: trf.destinationWarehouseId,
            },
          },
        });
        if (destBal) {
          await tx.inventoryBalance.update({
            where: { id: destBal.id },
            data: { inTransitQty: new Prisma.Decimal(fromQty4(Math.max(0, toQty4(destBal.inTransitQty) - qty4))) },
          });
        }

        await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: trf.productId,
            warehouseId: trf.destinationWarehouseId,
            movementType: 'TRANSFER_IN',
            quantity: trf.quantity.toString(),
            unitCost: unitCostStr,
            referenceNumber: trf.transferNumber,
            idempotencyKey: `TRF-IN-${trf.id}`,
            sourceModule: 'INVENTORY',
            sourceRecordId: trf.id,
            reason: `Transfer receipt ${trf.transferNumber}`,
            postToFinance: false,
            ipAddress: req.ip,
          },
          tx
        );

        return tx.stockTransfer.update({
          where: { id },
          data: { status: 'RECEIVED', receivedAt: new Date() },
        });
      }

      if (action === 'CANCEL') {
        if (trf.status === 'IN_TRANSIT' || trf.status === 'RECEIVED') {
          throw new InventoryDomainError('Cannot cancel an in-transit or received transfer.', 400);
        }
        return tx.stockTransfer.update({ where: { id }, data: { status: 'CANCELLED' } });
      }

      throw new InventoryDomainError('Invalid transfer action.', 400);
    });

    res.json(result);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to process warehouse transfer.');
  }
};

// 8. Stock Count & Reconciliation
export const getStockCounts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const counts = await prisma.stockCount.findMany({
      where: { cooperativeId: coopId },
      include: {
        warehouse: { select: { code: true, name: true } },
        product: { select: { sku: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ counts });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch stock counts.');
  }
};

export const createStockCount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { warehouseId, productId, countedQty, reason } = req.body;
    const counted4 = toQty4(countedQty);
    if (!warehouseId || !productId || counted4 < 0) {
      res.status(400).json({ error: 'warehouseId, productId, and non-negative countedQty are required.' });
      return;
    }

    const bal = await prisma.inventoryBalance.findUnique({
      where: {
        cooperativeId_productId_warehouseId: {
          cooperativeId: coopId,
          productId: String(productId),
          warehouseId: String(warehouseId),
        },
      },
    });
    const expected4 = bal ? toQty4(bal.physicalQty) : 0;
    const discrepancy4 = counted4 - expected4;

    const count = await prisma.stockCount.count({ where: { cooperativeId: coopId } });
    const countNumber = `CNT-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const record = await prisma.stockCount.create({
      data: {
        cooperativeId: coopId,
        countNumber,
        warehouseId: String(warehouseId),
        productId: String(productId),
        expectedQty: new Prisma.Decimal(fromQty4(expected4)),
        countedQty: new Prisma.Decimal(fromQty4(counted4)),
        discrepancyQty: new Prisma.Decimal(fromQty4(discrepancy4)),
        status: discrepancy4 === 0 ? 'APPROVED' : 'PENDING_APPROVAL',
        countedById: req.user.id,
        reason: reason ? String(reason) : null,
      },
      include: { warehouse: true, product: true },
    });

    res.status(201).json(record);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to record stock count.');
  }
};

export const reviewStockCount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { decision, postToFinance } = req.body as { decision: 'APPROVED' | 'REJECTED'; postToFinance?: boolean };

    const updated = await prisma.$transaction(async (tx) => {
      const cnt = await tx.stockCount.findFirst({ where: { id, cooperativeId: coopId } });
      if (!cnt) throw new InventoryDomainError('Stock count not found.', 404);
      if (cnt.status !== 'PENDING_APPROVAL') {
        throw new InventoryDomainError(`Stock count is already ${cnt.status}.`, 400);
      }

      if (decision === 'REJECTED') {
        return tx.stockCount.update({
          where: { id },
          data: { status: 'REJECTED', approvedById: req.user.id },
        });
      }

      const disc4 = toQty4(cnt.discrepancyQty);
      let movementId: string | null = null;
      if (disc4 !== 0) {
        const { movement } = await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: cnt.productId,
            warehouseId: cnt.warehouseId,
            movementType: disc4 > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
            quantity: fromQty4(Math.abs(disc4)),
            referenceNumber: cnt.countNumber,
            idempotencyKey: `CNT-${cnt.id}`,
            sourceModule: 'INVENTORY',
            sourceRecordId: cnt.id,
            reason: cnt.reason || `Reconciliation adjustment for ${cnt.countNumber}`,
            postToFinance: Boolean(postToFinance),
            ipAddress: req.ip,
          },
          tx
        );
        movementId = movement.id;
      }

      return tx.stockCount.update({
        where: { id },
        data: { status: 'APPROVED', approvedById: req.user.id, movementId },
      });
    });

    res.json(updated);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to review stock count.');
  }
};

// 9. Batches & Quarantine
export const getBatches = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const batches = await prisma.productBatch.findMany({
      where: { cooperativeId: coopId },
      include: { product: { select: { sku: true, name: true } }, warehouse: { select: { code: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ batches });
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to fetch product batches.');
  }
};

export const updateBatchStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { status } = req.body as { status: 'ACTIVE' | 'QUARANTINED' | 'EXPIRED' };
    if (!['ACTIVE', 'QUARANTINED', 'EXPIRED'].includes(status)) {
      res.status(400).json({ error: 'status must be ACTIVE, QUARANTINED, or EXPIRED.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const batch = await tx.productBatch.findFirst({ where: { id, cooperativeId: coopId } });
      if (!batch) throw new InventoryDomainError('Batch not found.', 404);
      if (batch.status === status) return batch;

      const qty4 = toQty4(batch.quantity);
      const balance = await tx.inventoryBalance.findUnique({
        where: {
          cooperativeId_productId_warehouseId: {
            cooperativeId: coopId,
            productId: batch.productId,
            warehouseId: batch.warehouseId,
          },
        },
      });

      if (balance && qty4 > 0) {
        const wasUnavailable = batch.status === 'QUARANTINED' || batch.status === 'EXPIRED';
        const willBeUnavailable = status === 'QUARANTINED' || status === 'EXPIRED';
        let nextQuarantined4 = toQty4(balance.quarantinedQty);
        if (!wasUnavailable && willBeUnavailable) nextQuarantined4 += qty4;
        else if (wasUnavailable && !willBeUnavailable) nextQuarantined4 = Math.max(0, nextQuarantined4 - qty4);

        await tx.inventoryBalance.update({
          where: { id: balance.id },
          data: { quarantinedQty: new Prisma.Decimal(fromQty4(nextQuarantined4)) },
        });
      }

      return tx.productBatch.update({ where: { id }, data: { status } });
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'INVENTORY',
      action: 'BATCH_STATUS',
      entity: 'ProductBatch',
      recordId: id,
      details: `Updated batch status to ${status}`,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    handleInventoryError(res, err, 'Failed to update batch status.');
  }
};
