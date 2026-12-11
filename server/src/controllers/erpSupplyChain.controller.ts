import { Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { createAndOptionallyPostJournalEntry, fromPaise, toPaise } from '../services/finance.service';
import { computeAvailableQty4, fromQty4, toQty4 } from '../services/inventory.service';

const getCoopId = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id'] ? String(req.headers['x-cooperative-id']) : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const handleError = (res: Response, err: any, fallback: string) => {
  if (err?.code === 'P2021' || String(err?.message || '').includes('does not exist')) {
    res.status(503).json({
      error: 'Supply Chain & Logistics tables are not initialized yet. Please apply the Wave 3 database migration.',
      moduleUnavailable: true,
    });
    return;
  }
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Duplicate record: code or number already exists.' });
    return;
  }
  res.status(err?.status || 500).json({ error: err?.message || fallback });
};

/**
 * Pure projected inventory & replenishment formula (unit-testable).
 * Projected = Available + Incoming PO Supply - Open Sales Demand (no double counting).
 */
export const computeProjectedStockAndReplenishment = (params: {
  availableQty4: number;
  incomingPoQty4: number;
  openSalesDemandQty4: number;
  reorderPoint4: number;
  safetyStock4: number;
  maxStockLevel4: number;
}) => {
  const projected4 = params.availableQty4 + params.incomingPoQty4 - params.openSalesDemandQty4;
  const threshold4 = Math.max(params.reorderPoint4, params.safetyStock4);
  const needsReplenishment = projected4 <= threshold4;
  const target4 = params.maxStockLevel4 > threshold4 ? params.maxStockLevel4 : threshold4 * 2;
  const recommended4 = needsReplenishment ? Math.max(0, target4 - projected4) : 0;
  return { projected4, threshold4, needsReplenishment, recommended4 };
};

// 1. Supply Chain Control Tower
export const getControlTower = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const now = new Date();

    const [pos, grns, inspections, matches, balances, products, sos, shipments, custReturns] = await Promise.all([
      prisma.purchaseOrder.findMany({ where: { cooperativeId: coopId } }),
      prisma.goodsReceipt.count({ where: { cooperativeId: coopId, status: 'PENDING_INSPECTION' } }),
      prisma.qualityInspection.count({ where: { cooperativeId: coopId, status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
      prisma.invoiceMatch.count({ where: { cooperativeId: coopId, status: 'DISCREPANCY' } }),
      prisma.inventoryBalance.findMany({ where: { cooperativeId: coopId } }),
      prisma.product.findMany({ where: { cooperativeId: coopId, isActive: true, productType: { not: 'SERVICE' } } }),
      prisma.salesOrder.findMany({ where: { cooperativeId: coopId } }),
      prisma.shipment.findMany({ where: { cooperativeId: coopId } }),
      prisma.customerReturn.count({ where: { cooperativeId: coopId, status: { not: 'CLOSED' } } }),
    ]);

    const openPos = pos.filter((p) => ['APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'].includes(p.status));
    const overduePos = openPos.filter((p) => new Date(p.expectedDate) < now);

    const totalAvail4 = balances.reduce((s, b) => s + computeAvailableQty4(b), 0);
    const totalReserved4 = balances.reduce((s, b) => s + toQty4(b.reservedQty), 0);
    const totalQuarantined4 = balances.reduce((s, b) => s + toQty4(b.quarantinedQty), 0);
    const totalInTransit4 = balances.reduce((s, b) => s + toQty4(b.inTransitQty), 0);

    const openSos = sos.filter((s) => ['CONFIRMED', 'PARTIALLY_FULFILLED'].includes(s.status));
    const pendingShipments = shipments.filter((s) => ['PLANNED', 'READY', 'DISPATCHED', 'IN_TRANSIT'].includes(s.status));
    const delayedShipments = shipments.filter((s) => s.status === 'DELAYED');

    const exceptions: { severity: string; module: string; message: string }[] = [];
    if (overduePos.length > 0) exceptions.push({ severity: 'HIGH', module: 'PROCUREMENT', message: `${overduePos.length} Purchase Order(s) past expected delivery date.` });
    if (inspections > 0) exceptions.push({ severity: 'MEDIUM', module: 'QUALITY', message: `${inspections} Goods Receipt(s) awaiting quality inspection.` });
    if (matches > 0) exceptions.push({ severity: 'HIGH', module: 'FINANCE', message: `${matches} Supplier Invoice(s) flagged with 3-way match discrepancy.` });
    if (delayedShipments.length > 0) exceptions.push({ severity: 'HIGH', module: 'LOGISTICS', message: `${delayedShipments.length} Shipment(s) marked DELAYED.` });

    res.json({
      generatedAt: now.toISOString(),
      kpis: {
        openPurchaseOrders: openPos.length,
        overduePurchaseOrders: overduePos.length,
        pendingReceipts: grns,
        pendingInspections: inspections,
        invoiceDiscrepancies: matches,
        availableStock: Number(fromQty4(totalAvail4)),
        reservedStock: Number(fromQty4(totalReserved4)),
        quarantinedStock: Number(fromQty4(totalQuarantined4)),
        inTransitStock: Number(fromQty4(totalInTransit4)),
        activeProducts: products.length,
        openSalesOrders: openSos.length,
        pendingShipments: pendingShipments.length,
        delayedShipments: delayedShipments.length,
        pendingReturns: custReturns,
      },
      exceptions,
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to load Supply Chain Control Tower.');
  }
};

// 2. Demand Forecasting & Replenishment Planning
export const getPlanningData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [forecasts, recommendations] = await Promise.all([
      prisma.demandForecast.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
      prisma.replenishmentRecommendation.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
    ]);
    res.json({ forecasts, recommendations });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch planning data.');
  }
};

export const generateDemandForecast = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { productId, warehouseId, periodLabel, method, manualQty, overrideReason } = req.body;
    if (!productId || !warehouseId || !periodLabel?.trim()) {
      res.status(400).json({ error: 'productId, warehouseId, and periodLabel are required.' });
      return;
    }

    const issues = await prisma.inventoryMovement.findMany({
      where: { cooperativeId: coopId, productId: String(productId), warehouseId: String(warehouseId), movementType: 'ISSUE' },
      orderBy: { movementDate: 'desc' },
      take: 12,
    });

    if (method === 'MANUAL_OVERRIDE' && manualQty !== undefined) {
      const f = await prisma.demandForecast.create({
        data: {
          cooperativeId: coopId,
          productId: String(productId),
          warehouseId: String(warehouseId),
          periodLabel: String(periodLabel).trim(),
          method: 'MANUAL_OVERRIDE',
          historicalPeriods: issues.length,
          forecastQty: new Prisma.Decimal(fromQty4(toQty4(manualQty))),
          overrideReason: overrideReason ? String(overrideReason) : 'Manual planner override',
          createdById: req.user.id,
        },
      });
      res.status(201).json(f);
      return;
    }

    if (issues.length < 2) {
      res.status(400).json({
        error: 'Insufficient historical demand data (requires at least 2 historical stock issue records). Use manual override if needed.',
        insufficientData: true,
      });
      return;
    }

    const avg4 = Math.round(issues.reduce((s, m) => s + toQty4(m.quantity), 0) / issues.length);
    const forecast = await prisma.demandForecast.create({
      data: {
        cooperativeId: coopId,
        productId: String(productId),
        warehouseId: String(warehouseId),
        periodLabel: String(periodLabel).trim(),
        method: 'MOVING_AVERAGE',
        historicalPeriods: issues.length,
        forecastQty: new Prisma.Decimal(fromQty4(avg4)),
        confidenceNote: `Computed from ${issues.length} historical issue movements`,
        createdById: req.user.id,
      },
    });
    res.status(201).json(forecast);
  } catch (err: any) {
    handleError(res, err, 'Failed to generate demand forecast.');
  }
};

export const runReplenishmentPlanning = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [products, balances, openPoLines, openSoLines] = await Promise.all([
      prisma.product.findMany({ where: { cooperativeId: coopId, isActive: true, productType: { not: 'SERVICE' } } }),
      prisma.inventoryBalance.findMany({ where: { cooperativeId: coopId } }),
      prisma.purchaseOrderLine.findMany({
        where: { purchaseOrder: { cooperativeId: coopId, status: { in: ['APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'] } } },
        include: { purchaseOrder: { select: { warehouseId: true } } },
      }),
      prisma.salesOrderLine.findMany({
        where: { salesOrder: { cooperativeId: coopId, status: { in: ['CONFIRMED', 'PARTIALLY_FULFILLED'] } } },
        include: { salesOrder: { select: { warehouseId: true } } },
      }),
    ]);

    const created: any[] = [];
    for (const bal of balances) {
      const prod = products.find((p) => p.id === bal.productId);
      if (!prod) continue;

      const availableQty4 = computeAvailableQty4(bal);
      const incomingPoQty4 = openPoLines
        .filter((l) => l.productId === bal.productId && l.purchaseOrder.warehouseId === bal.warehouseId)
        .reduce((s, l) => s + Math.max(0, toQty4(l.orderedQty) - toQty4(l.receivedQty)), 0);
      const openSalesDemandQty4 = openSoLines
        .filter((l) => l.productId === bal.productId && l.salesOrder.warehouseId === bal.warehouseId)
        .reduce((s, l) => s + Math.max(0, toQty4(l.orderedQty) - toQty4(l.deliveredQty) - toQty4(l.reservedQty)), 0);

      const calc = computeProjectedStockAndReplenishment({
        availableQty4,
        incomingPoQty4,
        openSalesDemandQty4,
        reorderPoint4: toQty4(prod.reorderPoint),
        safetyStock4: toQty4(prod.safetyStock),
        maxStockLevel4: toQty4(prod.maxStockLevel),
      });

      if (calc.needsReplenishment && calc.recommended4 > 0) {
        const rec = await prisma.replenishmentRecommendation.create({
          data: {
            cooperativeId: coopId,
            productId: prod.id,
            warehouseId: bal.warehouseId,
            availableQty: new Prisma.Decimal(fromQty4(availableQty4)),
            incomingQty: new Prisma.Decimal(fromQty4(incomingPoQty4)),
            openDemandQty: new Prisma.Decimal(fromQty4(openSalesDemandQty4)),
            projectedQty: new Prisma.Decimal(fromQty4(calc.projected4)),
            recommendedQty: new Prisma.Decimal(fromQty4(calc.recommended4)),
            reason: `Projected stock (${fromQty4(calc.projected4)}) <= threshold (${fromQty4(calc.threshold4)})`,
            status: 'OPEN',
          },
        });
        created.push(rec);
      }
    }

    res.status(201).json({ generatedCount: created.length, recommendations: created });
  } catch (err: any) {
    handleError(res, err, 'Failed to run replenishment planning.');
  }
};

export const convertReplenishmentToPr = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);

    const rec = await prisma.replenishmentRecommendation.findFirst({ where: { id, cooperativeId: coopId } });
    if (!rec || rec.status !== 'OPEN') {
      res.status(400).json({ error: 'Open replenishment recommendation not found.' });
      return;
    }

    const pr = await prisma.$transaction(async (tx) => {
      const count = await tx.purchaseRequisition.count({ where: { cooperativeId: coopId } });
      const createdPr = await tx.purchaseRequisition.create({
        data: {
          cooperativeId: coopId,
          reqNumber: `PR-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
          requestedById: req.user.id,
          warehouseId: rec.warehouseId,
          requiredDate: new Date(Date.now() + 7 * 86400000),
          priority: 'HIGH',
          justification: `Auto-drafted from Replenishment: ${rec.reason}`,
          status: 'DRAFT',
          lines: {
            create: [{ productId: rec.productId, requestedQty: rec.recommendedQty }],
          },
        },
        include: { lines: true },
      });

      await tx.replenishmentRecommendation.update({
        where: { id: rec.id },
        data: { status: 'CONVERTED_TO_PR', convertedRecordId: createdPr.id },
      });
      return createdPr;
    });

    res.status(201).json(pr);
  } catch (err: any) {
    handleError(res, err, 'Failed to convert recommendation to draft requisition.');
  }
};

// 3. Warehouse Storage Locations
export const getStorageLocations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const locations = await prisma.storageLocation.findMany({ where: { cooperativeId: coopId }, orderBy: { code: 'asc' } });
    res.json({ locations });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch storage locations.');
  }
};

export const createStorageLocation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { warehouseId, code, zone, aisle, rack, shelf, bin, locationType } = req.body;
    if (!warehouseId || !code?.trim()) {
      res.status(400).json({ error: 'warehouseId and code are required.' });
      return;
    }
    const loc = await prisma.storageLocation.create({
      data: {
        cooperativeId: coopId,
        warehouseId: String(warehouseId),
        code: String(code).trim().toUpperCase(),
        zone: zone ? String(zone) : null,
        aisle: aisle ? String(aisle) : null,
        rack: rack ? String(rack) : null,
        shelf: shelf ? String(shelf) : null,
        bin: bin ? String(bin) : null,
        locationType: locationType || 'STORAGE',
      },
    });
    res.status(201).json(loc);
  } catch (err: any) {
    handleError(res, err, 'Failed to create storage location.');
  }
};

// 4. Transportation & Logistics (Transporters, Vehicles, Shipments, Tracking, POD, Freight)
export const getLogisticsData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [transporters, vehicles, shipments] = await Promise.all([
      prisma.transporter.findMany({ where: { cooperativeId: coopId }, orderBy: { name: 'asc' } }),
      prisma.vehicle.findMany({ where: { cooperativeId: coopId }, orderBy: { vehicleNumber: 'asc' } }),
      prisma.shipment.findMany({
        where: { cooperativeId: coopId },
        include: { trackingEvents: { orderBy: { eventTime: 'desc' } } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({ transporters, vehicles, shipments });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch logistics data.');
  }
};

export const createTransporter = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { code, name, serviceArea, transportType, contactPhone, ratePerKm } = req.body;
    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Transporter code and name are required.' });
      return;
    }
    const t = await prisma.transporter.create({
      data: {
        cooperativeId: coopId,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        serviceArea: serviceArea ? String(serviceArea) : null,
        transportType: transportType || 'ROAD',
        contactPhone: contactPhone ? String(contactPhone) : null,
        ratePerKm: new Prisma.Decimal(Number(ratePerKm || 0).toFixed(2)),
      },
    });
    res.status(201).json(t);
  } catch (err: any) {
    handleError(res, err, 'Failed to create transporter.');
  }
};

export const createShipment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { shipmentType, referenceType, referenceId, origin, destination, transporterId, vehicleId, freightCost, postFreightToFinance } = req.body;
    if (!origin?.trim() || !destination?.trim() || !referenceId) {
      res.status(400).json({ error: 'origin, destination, and referenceId are required.' });
      return;
    }

    const shipment = await prisma.$transaction(async (tx) => {
      const count = await tx.shipment.count({ where: { cooperativeId: coopId } });
      const freightPaise = toPaise(freightCost || 0);
      const created = await tx.shipment.create({
        data: {
          cooperativeId: coopId,
          shipmentNumber: `SHP-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
          shipmentType: shipmentType || 'OUTBOUND_SO',
          referenceType: referenceType || 'SALES_ORDER',
          referenceId: String(referenceId),
          origin: String(origin).trim(),
          destination: String(destination).trim(),
          transporterId: transporterId || null,
          vehicleId: vehicleId || null,
          freightCost: new Prisma.Decimal(fromPaise(freightPaise)),
          status: 'PLANNED',
          createdById: req.user.id,
        },
      });

      if (postFreightToFinance && freightPaise > 0) {
        const finConfig = await tx.financialConfig.findUnique({ where: { cooperativeId: coopId } });
        if (finConfig?.freightExpenseAccountId && (finConfig?.apControlAccountId || finConfig?.cashAccountId)) {
          await createAndOptionallyPostJournalEntry(
            {
              cooperativeId: coopId,
              userId: req.user.id,
              description: `Freight Expense for Shipment ${created.shipmentNumber}`,
              referenceNumber: created.shipmentNumber,
              sourceModule: 'LOGISTICS',
              sourceRecordId: created.id,
              postImmediately: true,
              lines: [
                { accountId: finConfig.freightExpenseAccountId, debit: fromPaise(freightPaise), credit: 0, description: 'Freight & Logistics' },
                { accountId: (finConfig.apControlAccountId || finConfig.cashAccountId)!, debit: 0, credit: fromPaise(freightPaise), description: 'Freight Payable/Cash' },
              ],
              ipAddress: req.ip,
            },
            tx
          );
        }
      }

      return created;
    });

    res.status(201).json(shipment);
  } catch (err: any) {
    handleError(res, err, 'Failed to create shipment.');
  }
};

export const addShipmentTrackingOrPod = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { status, location, notes, podReceiver, podDeliveredQty } = req.body;

    const shipment = await prisma.shipment.findFirst({ where: { id, cooperativeId: coopId } });
    if (!shipment) {
      res.status(404).json({ error: 'Shipment not found.' });
      return;
    }

    if (shipment.status === 'DELIVERED' || shipment.status === 'CANCELLED') {
      res.status(400).json({ error: `Shipment is already ${shipment.status} and cannot be modified.` });
      return;
    }

    const allowedNext: Record<string, string[]> = {
      PLANNED: ['READY', 'DISPATCHED', 'IN_TRANSIT', 'CANCELLED'],
      READY: ['DISPATCHED', 'IN_TRANSIT', 'CANCELLED'],
      DISPATCHED: ['IN_TRANSIT', 'DELIVERED', 'DELAYED', 'FAILED'],
      IN_TRANSIT: ['IN_TRANSIT', 'DELIVERED', 'DELAYED', 'FAILED'],
      DELAYED: ['IN_TRANSIT', 'DELIVERED', 'FAILED'],
      FAILED: ['READY', 'CANCELLED'],
    };

    if (status && allowedNext[shipment.status] && !allowedNext[shipment.status].includes(status)) {
      res.status(400).json({ error: `Invalid shipment transition from ${shipment.status} to ${status}.` });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.shipmentTrackingEvent.create({
        data: {
          shipmentId: shipment.id,
          status: status || shipment.status,
          location: location || shipment.destination,
          notes: notes ? String(notes) : null,
          recordedById: req.user.id,
        },
      });

      return tx.shipment.update({
        where: { id: shipment.id },
        data: {
          status: status || shipment.status,
          ...(status === 'DELIVERED' ? { actualDelivery: new Date(), podReceiver: podReceiver || null, podNotes: notes || null, podDeliveredQty: podDeliveredQty ? new Prisma.Decimal(fromQty4(toQty4(podDeliveredQty))) : undefined } : {}),
        },
        include: { trackingEvents: { orderBy: { eventTime: 'desc' } } },
      });
    });

    res.json(updated);
  } catch (err: any) {
    handleError(res, err, 'Failed to update shipment tracking.');
  }
};
