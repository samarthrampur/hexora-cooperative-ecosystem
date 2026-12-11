import { Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';
import { createAndOptionallyPostJournalEntry, fromPaise, toPaise } from '../services/finance.service';
import { fromQty4, processStockMovement, toQty4 } from '../services/inventory.service';

const getCoopId = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id'] ? String(req.headers['x-cooperative-id']) : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const handleError = (res: Response, err: any, fallback: string) => {
  if (err?.code === 'P2021' || String(err?.message || '').includes('does not exist')) {
    res.status(503).json({
      error: 'Procurement module tables are not initialized yet. Please apply the Wave 3 database migration.',
      moduleUnavailable: true,
    });
    return;
  }
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Duplicate record: number, code, or idempotency key already exists.' });
    return;
  }
  res.status(err?.status || 500).json({ error: err?.message || fallback });
};

// 1. Procurement Dashboard
export const getProcurementDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [reqCount, pendingReq, openRfqs, pos, pendingGrns, pendingInspections, pendingMatches, suppliers] =
      await Promise.all([
        prisma.purchaseRequisition.count({ where: { cooperativeId: coopId } }),
        prisma.purchaseRequisition.count({ where: { cooperativeId: coopId, status: 'SUBMITTED' } }),
        prisma.requestForQuotation.count({ where: { cooperativeId: coopId, status: 'OPEN' } }),
        prisma.purchaseOrder.findMany({ where: { cooperativeId: coopId }, orderBy: { orderDate: 'desc' } }),
        prisma.goodsReceipt.count({ where: { cooperativeId: coopId, status: 'PENDING_INSPECTION' } }),
        prisma.qualityInspection.count({ where: { cooperativeId: coopId, status: { in: ['PENDING', 'IN_PROGRESS'] } } }),
        prisma.invoiceMatch.count({ where: { cooperativeId: coopId, status: { in: ['UNMATCHED', 'DISCREPANCY'] } } }),
        prisma.financeParty.findMany({
          where: { cooperativeId: coopId, partyType: { in: ['SUPPLIER', 'BOTH'] } },
          orderBy: { name: 'asc' },
        }),
      ]);

    const openPos = pos.filter((p) => ['APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'].includes(p.status)).length;
    const totalSpendPaise = pos
      .filter((p) => !['DRAFT', 'CANCELLED'].includes(p.status))
      .reduce((s, p) => s + toPaise(p.totalAmount), 0);

    res.json({
      kpis: {
        totalRequisitions: reqCount,
        pendingRequisitionApprovals: pendingReq,
        openRfqs,
        totalPurchaseOrders: pos.length,
        openPurchaseOrders: openPos,
        pendingGrns,
        pendingQualityInspections: pendingInspections,
        pendingInvoiceMatches: pendingMatches,
        purchaseExpenditure: Number(fromPaise(totalSpendPaise)),
        activeSuppliers: suppliers.filter((s) => s.isActive).length,
      },
      recentPurchaseOrders: pos.slice(0, 8),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to load Procurement dashboard.');
  }
};

// 2. Supplier Catalogue, Agreements & Performance (Reusing FinanceParty)
export const getSupplierCatalogue = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [items, agreements, parties, inspections, pos] = await Promise.all([
      prisma.supplierProduct.findMany({ where: { cooperativeId: coopId } }),
      prisma.supplierAgreement.findMany({ where: { cooperativeId: coopId }, orderBy: { endDate: 'asc' } }),
      prisma.financeParty.findMany({
        where: { cooperativeId: coopId, partyType: { in: ['SUPPLIER', 'BOTH'] } },
        orderBy: { name: 'asc' },
      }),
      prisma.qualityInspection.findMany({ where: { cooperativeId: coopId } }),
      prisma.purchaseOrder.findMany({ where: { cooperativeId: coopId } }),
    ]);

    const performance = parties.map((sup) => {
      const supPos = pos.filter((p) => p.partyId === sup.id && p.status !== 'DRAFT' && p.status !== 'CANCELLED');
      if (supPos.length === 0) {
        return { partyId: sup.id, code: sup.code, name: sup.name, totalOrders: 0, qualityAcceptanceRate: null, status: 'INSUFFICIENT_DATA' };
      }
      const supGrnIds = new Set<string>();
      const acceptedTotal = inspections.reduce((s, i) => {
        supGrnIds.add(i.goodsReceiptId);
        return s + Number(i.acceptedQty);
      }, 0);
      const inspectedTotal = inspections.reduce((s, i) => s + Number(i.inspectedQty), 0);
      const qualityRate = inspectedTotal > 0 ? Math.round((acceptedTotal / inspectedTotal) * 1000) / 10 : null;
      return {
        partyId: sup.id,
        code: sup.code,
        name: sup.name,
        totalOrders: supPos.length,
        qualityAcceptanceRate: qualityRate,
        status: 'ACTIVE',
      };
    });

    res.json({ supplierProducts: items, agreements, suppliers: parties, performance });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch supplier data.');
  }
};

export const createSupplierProduct = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { partyId, productId, supplierSku, quotedPrice, minOrderQty, leadTimeDays, isPreferred } = req.body;
    if (!partyId || !productId || toPaise(quotedPrice) <= 0) {
      res.status(400).json({ error: 'partyId, productId, and positive quotedPrice are required.' });
      return;
    }

    const record = await prisma.supplierProduct.upsert({
      where: { cooperativeId_partyId_productId: { cooperativeId: coopId, partyId: String(partyId), productId: String(productId) } },
      create: {
        cooperativeId: coopId,
        partyId: String(partyId),
        productId: String(productId),
        supplierSku: supplierSku ? String(supplierSku) : null,
        quotedPrice: new Prisma.Decimal(fromPaise(toPaise(quotedPrice))),
        minOrderQty: new Prisma.Decimal(fromQty4(toQty4(minOrderQty || 1))),
        leadTimeDays: Number(leadTimeDays || 7),
        isPreferred: Boolean(isPreferred),
      },
      update: {
        quotedPrice: new Prisma.Decimal(fromPaise(toPaise(quotedPrice))),
        leadTimeDays: Number(leadTimeDays || 7),
        isPreferred: Boolean(isPreferred),
      },
    });
    res.status(201).json(record);
  } catch (err: any) {
    handleError(res, err, 'Failed to save supplier product.');
  }
};

// 3. Purchase Requisitions
export const getRequisitions = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const requisitions = await prisma.purchaseRequisition.findMany({
      where: { cooperativeId: coopId },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ requisitions });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch purchase requisitions.');
  }
};

export const createRequisition = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { warehouseId, departmentId, branchId, requiredDate, priority, justification, lines } = req.body;
    if (!warehouseId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'warehouseId and at least one product line are required.' });
      return;
    }

    const count = await prisma.purchaseRequisition.count({ where: { cooperativeId: coopId } });
    const reqNumber = `PR-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const pr = await prisma.purchaseRequisition.create({
      data: {
        cooperativeId: coopId,
        reqNumber,
        requestedById: req.user.id,
        warehouseId: String(warehouseId),
        departmentId: departmentId || null,
        branchId: branchId || null,
        requiredDate: requiredDate ? new Date(requiredDate) : new Date(Date.now() + 7 * 86400000),
        priority: priority || 'NORMAL',
        justification: justification ? String(justification) : null,
        status: 'SUBMITTED',
        lines: {
          create: lines.map((l: any) => ({
            productId: String(l.productId),
            requestedQty: new Prisma.Decimal(fromQty4(toQty4(l.quantity))),
            estimatedCost: new Prisma.Decimal(fromPaise(toPaise(l.estimatedCost || 0))),
          })),
        },
      },
      include: { lines: true },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'PROCUREMENT',
      action: 'CREATE',
      entity: 'PurchaseRequisition',
      recordId: pr.id,
      details: `Created Purchase Requisition ${pr.reqNumber}`,
      ipAddress: req.ip,
    });

    res.status(201).json(pr);
  } catch (err: any) {
    handleError(res, err, 'Failed to create purchase requisition.');
  }
};

export const reviewRequisition = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { decision } = req.body as { decision: 'APPROVED' | 'REJECTED' | 'CANCELLED' };

    const pr = await prisma.purchaseRequisition.findFirst({ where: { id, cooperativeId: coopId } });
    if (!pr) {
      res.status(404).json({ error: 'Purchase requisition not found.' });
      return;
    }
    if (decision === 'APPROVED' && pr.requestedById === req.user.id) {
      res.status(403).json({ error: 'Separation of duties: You cannot approve your own purchase requisition.' });
      return;
    }

    const updated = await prisma.purchaseRequisition.update({
      where: { id },
      data: {
        status: decision,
        ...(decision === 'APPROVED' ? { approvedById: req.user.id } : {}),
      },
    });
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, 'Failed to review purchase requisition.');
  }
};

// 4. RFQs & Supplier Quotations
export const getRfqs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const rfqs = await prisma.requestForQuotation.findMany({
      where: { cooperativeId: coopId },
      include: { quotations: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ rfqs });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch RFQs.');
  }
};

export const createRfq = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { requisitionId, title, deadline, terms } = req.body;
    if (!title?.trim()) {
      res.status(400).json({ error: 'RFQ title is required.' });
      return;
    }
    const count = await prisma.requestForQuotation.count({ where: { cooperativeId: coopId } });
    const rfqNumber = `RFQ-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const rfq = await prisma.requestForQuotation.create({
      data: {
        cooperativeId: coopId,
        rfqNumber,
        requisitionId: requisitionId || null,
        title: String(title).trim(),
        deadline: deadline ? new Date(deadline) : new Date(Date.now() + 5 * 86400000),
        terms: terms ? String(terms) : null,
        createdById: req.user.id,
      },
    });
    res.status(201).json(rfq);
  } catch (err: any) {
    handleError(res, err, 'Failed to create RFQ.');
  }
};

export const recordSupplierQuotation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const rfqId = String(req.params.rfqId);
    const { partyId, productId, quantity, unitPrice, deliveryCharges, leadTimeDays, paymentTerms } = req.body;
    const qty4 = toQty4(quantity);
    const unitPaise = toPaise(unitPrice);
    const delivPaise = toPaise(deliveryCharges || 0);
    if (!partyId || !productId || qty4 <= 0 || unitPaise <= 0) {
      res.status(400).json({ error: 'partyId, productId, positive quantity, and unitPrice are required.' });
      return;
    }

    const totalLandedPaise = Math.round((qty4 / 10000) * unitPaise) + delivPaise;
    const count = await prisma.supplierQuotation.count({ where: { cooperativeId: coopId } });
    const quotationNumber = `SQ-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const quote = await prisma.supplierQuotation.create({
      data: {
        cooperativeId: coopId,
        rfqId,
        partyId: String(partyId),
        quotationNumber,
        productId: String(productId),
        quantity: new Prisma.Decimal(fromQty4(qty4)),
        unitPrice: new Prisma.Decimal(fromPaise(unitPaise)),
        deliveryCharges: new Prisma.Decimal(fromPaise(delivPaise)),
        totalLandedCost: new Prisma.Decimal(fromPaise(totalLandedPaise)),
        leadTimeDays: Number(leadTimeDays || 7),
        paymentTerms: paymentTerms ? String(paymentTerms) : null,
      },
    });
    res.status(201).json(quote);
  } catch (err: any) {
    handleError(res, err, 'Failed to record supplier quotation.');
  }
};

export const selectSupplierQuotation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { selectionReason } = req.body;

    const quote = await prisma.supplierQuotation.findFirst({ where: { id, cooperativeId: coopId } });
    if (!quote) {
      res.status(404).json({ error: 'Supplier quotation not found.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supplierQuotation.updateMany({
        where: { rfqId: quote.rfqId, id: { not: id } },
        data: { status: 'REJECTED' },
      });
      await tx.requestForQuotation.update({ where: { id: quote.rfqId }, data: { status: 'AWARDED' } });
      return tx.supplierQuotation.update({
        where: { id },
        data: { status: 'SELECTED', selectionReason: selectionReason || 'Authorized supplier selection' },
      });
    });
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, 'Failed to select supplier quotation.');
  }
};

// 5. Purchase Orders (No physical stock or AP liability on PO creation)
export const getPurchaseOrders = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const orders = await prisma.purchaseOrder.findMany({
      where: { cooperativeId: coopId },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ purchaseOrders: orders });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch purchase orders.');
  }
};

export const createPurchaseOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { partyId, warehouseId, requisitionId, quotationId, expectedDate, paymentTerms, lines } = req.body;
    if (!partyId || !warehouseId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'partyId, warehouseId, and lines are required.' });
      return;
    }

    const party = await prisma.financeParty.findFirst({ where: { id: String(partyId), cooperativeId: coopId } });
    if (!party) {
      res.status(404).json({ error: 'Supplier not found in this organization.' });
      return;
    }

    let orderTotalPaise = 0;
    const preparedLines = lines.map((l: any) => {
      const q4 = toQty4(l.quantity);
      const pPaise = toPaise(l.unitPrice);
      const ltPaise = Math.round((q4 / 10000) * pPaise);
      orderTotalPaise += ltPaise;
      return {
        productId: String(l.productId),
        orderedQty: new Prisma.Decimal(fromQty4(q4)),
        unitPrice: new Prisma.Decimal(fromPaise(pPaise)),
        taxRate: new Prisma.Decimal(Number(l.taxRate || 0).toFixed(2)),
        lineTotal: new Prisma.Decimal(fromPaise(ltPaise)),
      };
    });

    const count = await prisma.purchaseOrder.count({ where: { cooperativeId: coopId } });
    const poNumber = `PO-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const po = await prisma.purchaseOrder.create({
      data: {
        cooperativeId: coopId,
        poNumber,
        partyId: party.id,
        warehouseId: String(warehouseId),
        requisitionId: requisitionId || null,
        quotationId: quotationId || null,
        expectedDate: expectedDate ? new Date(expectedDate) : new Date(Date.now() + 7 * 86400000),
        paymentTerms: paymentTerms || party.paymentTerms || 'NET_30',
        totalAmount: new Prisma.Decimal(fromPaise(orderTotalPaise)),
        status: 'APPROVED',
        createdById: req.user.id,
        approvedById: req.user.id,
        lines: { create: preparedLines },
      },
      include: { lines: true },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'PROCUREMENT',
      action: 'CREATE',
      entity: 'PurchaseOrder',
      recordId: po.id,
      details: `Created PO ${po.poNumber} for ${party.name} (${fromPaise(orderTotalPaise)})`,
      ipAddress: req.ip,
    });

    res.status(201).json(po);
  } catch (err: any) {
    handleError(res, err, 'Failed to create purchase order.');
  }
};

export const issuePurchaseOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const po = await prisma.purchaseOrder.findFirst({ where: { id, cooperativeId: coopId } });
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }
    const updated = await prisma.purchaseOrder.update({ where: { id }, data: { status: 'ISSUED' } });
    res.json(updated);
  } catch (err: any) {
    handleError(res, err, 'Failed to issue purchase order.');
  }
};

// 6. Goods Receipt Notes (GRN) + Incoming Quality Inspection + GRNI Accrual
export const getGoodsReceipts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [grns, inspections] = await Promise.all([
      prisma.goodsReceipt.findMany({
        where: { cooperativeId: coopId },
        include: { lines: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.qualityInspection.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
    ]);
    res.json({ goodsReceipts: grns, inspections });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch goods receipts.');
  }
};

export const createGoodsReceipt = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { purchaseOrderId, deliveryRef, idempotencyKey, lines } = req.body;
    if (!purchaseOrderId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'purchaseOrderId and lines are required.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const existing = await tx.goodsReceipt.findUnique({
          where: { cooperativeId_idempotencyKey: { cooperativeId: coopId, idempotencyKey: String(idempotencyKey) } },
          include: { lines: true },
        });
        if (existing) return { grn: existing, duplicate: true };
      }

      const po = await tx.purchaseOrder.findFirst({
        where: { id: String(purchaseOrderId), cooperativeId: coopId },
        include: { lines: true },
      });
      if (!po) throw Object.assign(new Error('Purchase order not found.'), { status: 404 });

      const grnCount = await tx.goodsReceipt.count({ where: { cooperativeId: coopId } });
      const grnNumber = `GRN-${new Date().getFullYear()}-${String(grnCount + 1).padStart(5, '0')}`;

      const grn = await tx.goodsReceipt.create({
        data: {
          cooperativeId: coopId,
          grnNumber,
          purchaseOrderId: po.id,
          partyId: po.partyId,
          warehouseId: po.warehouseId,
          deliveryRef: deliveryRef ? String(deliveryRef) : null,
          idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
          status: 'PENDING_INSPECTION',
          receivedById: req.user.id,
        },
      });

      let inspCount = await tx.qualityInspection.count({ where: { cooperativeId: coopId } });

      for (const l of lines) {
        const poLine = po.lines.find((pl) => pl.id === l.poLineId || pl.productId === l.productId);
        if (!poLine) throw Object.assign(new Error('PO line not found for GRN line.'), { status: 400 });

        const rec4 = toQty4(l.receivedQty);
        const remaining4 = toQty4(poLine.orderedQty) - toQty4(poLine.receivedQty);
        if (rec4 <= 0 || rec4 > remaining4) {
          throw Object.assign(new Error(`Over-receipt prevented: max receivable quantity is ${fromQty4(remaining4)}.`), { status: 400 });
        }

        await tx.goodsReceiptLine.create({
          data: {
            goodsReceiptId: grn.id,
            poLineId: poLine.id,
            productId: poLine.productId,
            receivedQty: new Prisma.Decimal(fromQty4(rec4)),
            batchNumber: l.batchNumber ? String(l.batchNumber) : null,
            expiryDate: l.expiryDate ? new Date(l.expiryDate) : null,
          },
        });

        inspCount += 1;
        await tx.qualityInspection.create({
          data: {
            cooperativeId: coopId,
            inspectionNumber: `QI-${new Date().getFullYear()}-${String(inspCount).padStart(5, '0')}`,
            goodsReceiptId: grn.id,
            productId: poLine.productId,
            batchNumber: l.batchNumber ? String(l.batchNumber) : null,
            inspectedQty: new Prisma.Decimal(fromQty4(rec4)),
            status: 'PENDING',
          },
        });
      }

      const fullGrn = await tx.goodsReceipt.findUnique({ where: { id: grn.id }, include: { lines: true } });
      return { grn: fullGrn, duplicate: false };
    });

    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to create goods receipt.');
  }
};

export const completeQualityInspection = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { acceptedQty, rejectedQty, defectReason, postToFinance } = req.body;

    const acc4 = toQty4(acceptedQty || 0);
    const rej4 = toQty4(rejectedQty || 0);

    const updated = await prisma.$transaction(async (tx) => {
      const insp = await tx.qualityInspection.findFirst({ where: { id, cooperativeId: coopId } });
      if (!insp) throw Object.assign(new Error('Quality inspection not found.'), { status: 404 });
      if (insp.status !== 'PENDING' && insp.status !== 'IN_PROGRESS') {
        throw Object.assign(new Error(`Inspection is already ${insp.status}.`), { status: 400 });
      }
      const total4 = toQty4(insp.inspectedQty);
      if (acc4 < 0 || rej4 < 0 || acc4 + rej4 !== total4) {
        throw Object.assign(new Error(`Accepted + Rejected must equal inspected quantity (${fromQty4(total4)}).`), { status: 400 });
      }

      const grn = await tx.goodsReceipt.findUnique({
        where: { id: insp.goodsReceiptId },
        include: { lines: true },
      });
      if (!grn) throw Object.assign(new Error('Linked GRN not found.'), { status: 404 });

      const grnLine = grn.lines.find((gl) => gl.productId === insp.productId);
      const poLine = grnLine ? await tx.purchaseOrderLine.findUnique({ where: { id: grnLine.poLineId } }) : null;

      let movementId: string | null = null;
      if (acc4 > 0 && grnLine && poLine) {
        const { movement } = await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: insp.productId,
            warehouseId: grn.warehouseId,
            movementType: 'RECEIPT',
            quantity: fromQty4(acc4),
            unitCost: poLine.unitPrice.toString(),
            referenceNumber: grn.grnNumber,
            idempotencyKey: `GRN-QI-${insp.id}`,
            sourceModule: 'PROCUREMENT',
            sourceRecordId: grn.id,
            reason: `Accepted GRN ${grn.grnNumber} via ${insp.inspectionNumber}`,
            postToFinance: Boolean(postToFinance ?? true),
            postingContext: 'GRN_ACCRUAL',
            batchNumber: insp.batchNumber || undefined,
            ipAddress: req.ip,
          },
          tx
        );
        movementId = movement.id;

        await tx.purchaseOrderLine.update({
          where: { id: poLine.id },
          data: { receivedQty: new Prisma.Decimal(fromQty4(toQty4(poLine.receivedQty) + acc4)) },
        });
      }

      if (grnLine) {
        await tx.goodsReceiptLine.update({
          where: { id: grnLine.id },
          data: {
            acceptedQty: new Prisma.Decimal(fromQty4(acc4)),
            rejectedQty: new Prisma.Decimal(fromQty4(rej4)),
            movementId,
          },
        });
      }

      const nextStatus = acc4 === total4 ? 'ACCEPTED' : acc4 > 0 ? 'PARTIALLY_ACCEPTED' : 'REJECTED';
      await tx.goodsReceipt.update({ where: { id: grn.id }, data: { status: nextStatus } });

      // Update PO receipt status
      const poLines = await tx.purchaseOrderLine.findMany({ where: { purchaseOrderId: grn.purchaseOrderId } });
      const allReceived = poLines.every((pl) => toQty4(pl.receivedQty) >= toQty4(pl.orderedQty));
      const anyReceived = poLines.some((pl) => toQty4(pl.receivedQty) > 0);
      if (anyReceived) {
        await tx.purchaseOrder.update({
          where: { id: grn.purchaseOrderId },
          data: { status: allReceived ? 'FULLY_RECEIVED' : 'PARTIALLY_RECEIVED' },
        });
      }

      return tx.qualityInspection.update({
        where: { id },
        data: {
          acceptedQty: new Prisma.Decimal(fromQty4(acc4)),
          rejectedQty: new Prisma.Decimal(fromQty4(rej4)),
          defectReason: defectReason ? String(defectReason) : null,
          status: nextStatus,
          inspectorId: req.user.id,
          inspectedAt: new Date(),
        },
      });
    });

    res.json(updated);
  } catch (err: any) {
    handleError(res, err, 'Failed to complete quality inspection.');
  }
};

// 7. Three-Way Invoice Matching (Clears GRNI -> Accounts Payable without duplicate Inventory asset!)
export const getInvoiceMatches = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const matches = await prisma.invoiceMatch.findMany({
      where: { cooperativeId: coopId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ matches });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch invoice matches.');
  }
};

export const matchAndPostSupplierInvoice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { purchaseOrderId, goodsReceiptId, invoiceNumber, dueDate, invoiceAmount, idempotencyKey } = req.body;
    const invPaise = toPaise(invoiceAmount);
    if (!purchaseOrderId || !invoiceNumber?.trim() || invPaise <= 0) {
      res.status(400).json({ error: 'purchaseOrderId, invoiceNumber, and positive invoiceAmount are required.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: String(purchaseOrderId), cooperativeId: coopId },
        include: { lines: true },
      });
      if (!po) throw Object.assign(new Error('Purchase order not found.'), { status: 404 });

      const grn = goodsReceiptId
        ? await tx.goodsReceipt.findFirst({ where: { id: String(goodsReceiptId), cooperativeId: coopId }, include: { lines: true } })
        : await tx.goodsReceipt.findFirst({ where: { purchaseOrderId: po.id, cooperativeId: coopId }, include: { lines: true } });

      if (!grn || !['ACCEPTED', 'PARTIALLY_ACCEPTED'].includes(grn.status)) {
        throw Object.assign(new Error('Three-way match requires an accepted Goods Receipt Note.'), { status: 400 });
      }

      // Compute accepted GRN value from PO line prices
      let grnAcceptedPaise = 0;
      for (const gl of grn.lines) {
        const pl = po.lines.find((p) => p.id === gl.poLineId);
        if (pl) grnAcceptedPaise += Math.round((toQty4(gl.acceptedQty) / 10000) * toPaise(pl.unitPrice));
      }

      const variancePaise = invPaise - grnAcceptedPaise;
      const isMatched = Math.abs(variancePaise) <= 100; // ₹1 tolerance
      if (!isMatched) {
        throw Object.assign(
          new Error(
            `Three-way match discrepancy: Invoice (${fromPaise(invPaise)}) does not match accepted GRN value (${fromPaise(grnAcceptedPaise)}).`
          ),
          { status: 400 }
        );
      }

      const finConfig = await tx.financialConfig.findUnique({ where: { cooperativeId: coopId } });
      if (!finConfig?.grniAccountId || !finConfig?.apControlAccountId) {
        throw Object.assign(new Error('Configure GRNI Clearing and AP Control accounts in Finance Settings.'), { status: 400 });
      }

      const party = await tx.financeParty.findUnique({ where: { id: po.partyId } });
      const { entry } = await createAndOptionallyPostJournalEntry(
        {
          cooperativeId: coopId,
          userId: req.user.id,
          description: `3-Way Matched Supplier Invoice ${invoiceNumber} (PO ${po.poNumber} / GRN ${grn.grnNumber})`,
          referenceNumber: String(invoiceNumber).trim(),
          idempotencyKey: idempotencyKey ? `3WAY-${idempotencyKey}` : `3WAY-${po.id}-${invoiceNumber}`,
          sourceModule: 'PROCUREMENT',
          sourceRecordId: po.id,
          postImmediately: true,
          lines: [
            { accountId: finConfig.grniAccountId, debit: fromPaise(invPaise), credit: 0, description: `Clear GRNI for ${grn.grnNumber}` },
            { accountId: finConfig.apControlAccountId, debit: 0, credit: fromPaise(invPaise), description: `AP Liability to ${party?.name || 'Supplier'}` },
          ],
          ipAddress: req.ip,
        },
        tx
      );

      const finInv = await tx.financeInvoice.create({
        data: {
          cooperativeId: coopId,
          partyId: po.partyId,
          invoiceType: 'PAYABLE',
          invoiceNumber: String(invoiceNumber).trim(),
          dueDate: dueDate ? new Date(dueDate) : new Date(Date.now() + 30 * 86400000),
          subtotal: new Prisma.Decimal(fromPaise(invPaise)),
          totalAmount: new Prisma.Decimal(fromPaise(invPaise)),
          accountId: finConfig.grniAccountId,
          status: 'POSTED',
          journalEntryId: entry.id,
          idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
          createdById: req.user.id,
        },
      });

      const matchCount = await tx.invoiceMatch.count({ where: { cooperativeId: coopId } });
      const match = await tx.invoiceMatch.create({
        data: {
          cooperativeId: coopId,
          matchNumber: `MAT-${new Date().getFullYear()}-${String(matchCount + 1).padStart(5, '0')}`,
          purchaseOrderId: po.id,
          goodsReceiptId: grn.id,
          financeInvoiceId: finInv.id,
          poAmount: po.totalAmount,
          grnAmount: new Prisma.Decimal(fromPaise(grnAcceptedPaise)),
          invoiceAmount: new Prisma.Decimal(fromPaise(invPaise)),
          varianceAmount: new Prisma.Decimal(fromPaise(variancePaise)),
          status: 'POSTED',
          approvedById: req.user.id,
          journalEntryId: entry.id,
        },
      });

      return { match, financeInvoice: finInv, journalEntry: entry };
    });

    res.status(201).json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to match and post supplier invoice.');
  }
};

// 8. Supplier Returns
export const getSupplierReturns = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const returns = await prisma.supplierReturn.findMany({
      where: { cooperativeId: coopId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ supplierReturns: returns });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch supplier returns.');
  }
};

export const createSupplierReturn = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { purchaseOrderId, goodsReceiptId, partyId, productId, warehouseId, quantity, reason, isRejectedGoods } = req.body;
    const qty4 = toQty4(quantity);
    if (!partyId || !productId || !warehouseId || qty4 <= 0 || !reason?.trim()) {
      res.status(400).json({ error: 'partyId, productId, warehouseId, positive quantity, and reason are required.' });
      return;
    }

    const ret = await prisma.$transaction(async (tx) => {
      let movementId: string | null = null;
      if (!isRejectedGoods) {
        const { movement } = await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: String(productId),
            warehouseId: String(warehouseId),
            movementType: 'ISSUE',
            quantity: fromQty4(qty4),
            reason: `Supplier return: ${reason}`,
            sourceModule: 'PROCUREMENT',
            postToFinance: false,
            postingContext: 'SUPPLIER_RETURN',
            ipAddress: req.ip,
          },
          tx
        );
        movementId = movement.id;
      }

      const count = await tx.supplierReturn.count({ where: { cooperativeId: coopId } });
      return tx.supplierReturn.create({
        data: {
          cooperativeId: coopId,
          returnNumber: `SRET-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
          purchaseOrderId: purchaseOrderId || null,
          goodsReceiptId: goodsReceiptId || null,
          partyId: String(partyId),
          productId: String(productId),
          warehouseId: String(warehouseId),
          quantity: new Prisma.Decimal(fromQty4(qty4)),
          reason: String(reason).trim(),
          isRejectedGoods: Boolean(isRejectedGoods),
          status: 'DISPATCHED',
          movementId,
          createdById: req.user.id,
        },
      });
    });

    res.status(201).json(ret);
  } catch (err: any) {
    handleError(res, err, 'Failed to create supplier return.');
  }
};
