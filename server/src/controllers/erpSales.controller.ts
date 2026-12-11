import { Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';
import { createAndOptionallyPostJournalEntry, fromPaise, toPaise } from '../services/finance.service';
import { computeAvailableQty4, fromQty4, processStockMovement, toQty4 } from '../services/inventory.service';
import { withSerializableRetry } from '../utils/prismaRetry';

const getCoopId = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id'] ? String(req.headers['x-cooperative-id']) : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const handleError = (res: Response, err: any, fallback: string) => {
  if (err?.code === 'P2021' || String(err?.message || '').includes('does not exist')) {
    res.status(503).json({
      error: 'Sales & CRM module tables are not initialized yet. Please apply the Wave 3 database migration.',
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

// 1. Sales & CRM Dashboard
export const getSalesDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [customers, leads, opportunities, quotations, orders, returns] = await Promise.all([
      prisma.financeParty.count({ where: { cooperativeId: coopId, partyType: { in: ['CUSTOMER', 'BOTH'] }, isActive: true } }),
      prisma.lead.count({ where: { cooperativeId: coopId, status: { notIn: ['CONVERTED', 'LOST'] } } }),
      prisma.opportunity.findMany({ where: { cooperativeId: coopId } }),
      prisma.salesQuotation.count({ where: { cooperativeId: coopId } }),
      prisma.salesOrder.findMany({ where: { cooperativeId: coopId }, orderBy: { orderDate: 'desc' } }),
      prisma.customerReturn.count({ where: { cooperativeId: coopId, status: { not: 'CLOSED' } } }),
    ]);

    const confirmedSalesPaise = orders
      .filter((o) => !['DRAFT', 'CANCELLED'].includes(o.status))
      .reduce((s, o) => s + toPaise(o.totalAmount), 0);
    const pipelinePaise = opportunities
      .filter((o) => !['WON', 'LOST'].includes(o.stage))
      .reduce((s, o) => s + toPaise(o.estimatedValue), 0);

    res.json({
      kpis: {
        activeCustomers: customers,
        openLeads: leads,
        pipelineEstimatedValue: Number(fromPaise(pipelinePaise)),
        totalQuotations: quotations,
        totalSalesOrders: orders.length,
        confirmedOrderValue: Number(fromPaise(confirmedSalesPaise)),
        pendingReturns: returns,
      },
      recentOrders: orders.slice(0, 8),
    });
  } catch (err: any) {
    handleError(res, err, 'Failed to load Sales & CRM dashboard.');
  }
};

// 2. CRM: Leads, Opportunities, Activities
export const getCrmData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [leads, opportunities, activities, customers, priceLists] = await Promise.all([
      prisma.lead.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
      prisma.opportunity.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
      prisma.customerActivity.findMany({ where: { cooperativeId: coopId }, orderBy: { createdAt: 'desc' } }),
      prisma.financeParty.findMany({
        where: { cooperativeId: coopId, partyType: { in: ['CUSTOMER', 'BOTH'] } },
        orderBy: { name: 'asc' },
      }),
      prisma.priceList.findMany({ where: { cooperativeId: coopId } }),
    ]);
    res.json({ leads, opportunities, activities, customers, priceLists });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch CRM data.');
  }
};

export const createLead = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { name, email, phone, source, interestedProducts, estimatedValue, notes } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ error: 'Lead name is required.' });
      return;
    }
    const count = await prisma.lead.count({ where: { cooperativeId: coopId } });
    const lead = await prisma.lead.create({
      data: {
        cooperativeId: coopId,
        leadNumber: `LD-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
        name: String(name).trim(),
        email: email ? String(email) : null,
        phone: phone ? String(phone) : null,
        source: source ? String(source) : null,
        interestedProducts: interestedProducts ? String(interestedProducts) : null,
        estimatedValue: new Prisma.Decimal(fromPaise(toPaise(estimatedValue || 0))),
        notes: notes ? String(notes) : null,
        assignedToId: req.user.id,
      },
    });
    res.status(201).json(lead);
  } catch (err: any) {
    handleError(res, err, 'Failed to create lead.');
  }
};

export const convertLeadToCustomer = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const lead = await prisma.lead.findFirst({ where: { id, cooperativeId: coopId } });
    if (!lead) {
      res.status(404).json({ error: 'Lead not found.' });
      return;
    }
    if (lead.status === 'CONVERTED' && lead.convertedPartyId) {
      res.status(400).json({ error: 'Lead has already been converted to a customer.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const partyCount = await tx.financeParty.count({ where: { cooperativeId: coopId } });
      const customer = await tx.financeParty.create({
        data: {
          cooperativeId: coopId,
          partyType: 'CUSTOMER',
          code: `CUST-${String(partyCount + 1).padStart(4, '0')}`,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
        },
      });
      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: { status: 'CONVERTED', convertedPartyId: customer.id },
      });
      return { customer, lead: updatedLead };
    });

    res.status(201).json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to convert lead.');
  }
};

// 3. Sales Quotations & Sales Orders
export const getSalesQuotations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const quotations = await prisma.salesQuotation.findMany({
      where: { cooperativeId: coopId },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ quotations });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch sales quotations.');
  }
};

export const createSalesQuotation = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { partyId, warehouseId, validUntil, lines } = req.body;
    if (!partyId || !warehouseId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'partyId, warehouseId, and lines are required.' });
      return;
    }

    let totalPaise = 0;
    const prepared = lines.map((l: any) => {
      const q4 = toQty4(l.quantity);
      const pPaise = toPaise(l.unitPrice);
      const ltPaise = Math.round((q4 / 10000) * pPaise);
      totalPaise += ltPaise;
      return {
        productId: String(l.productId),
        quantity: new Prisma.Decimal(fromQty4(q4)),
        unitPrice: new Prisma.Decimal(fromPaise(pPaise)),
        discountPct: new Prisma.Decimal(Number(l.discountPct || 0).toFixed(2)),
        lineTotal: new Prisma.Decimal(fromPaise(ltPaise)),
      };
    });

    const count = await prisma.salesQuotation.count({ where: { cooperativeId: coopId } });
    const quote = await prisma.salesQuotation.create({
      data: {
        cooperativeId: coopId,
        quoteNumber: `QT-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
        partyId: String(partyId),
        warehouseId: String(warehouseId),
        validUntil: validUntil ? new Date(validUntil) : new Date(Date.now() + 14 * 86400000),
        totalAmount: new Prisma.Decimal(fromPaise(totalPaise)),
        status: 'ACCEPTED',
        createdById: req.user.id,
        lines: { create: prepared },
      },
      include: { lines: true },
    });
    res.status(201).json(quote);
  } catch (err: any) {
    handleError(res, err, 'Failed to create sales quotation.');
  }
};

export const convertQuotationToOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const quote = await prisma.salesQuotation.findFirst({
      where: { id, cooperativeId: coopId },
      include: { lines: true },
    });
    if (!quote) {
      res.status(404).json({ error: 'Sales quotation not found.' });
      return;
    }
    if (quote.status === 'CONVERTED' || quote.convertedOrderId) {
      res.status(400).json({ error: 'Quotation has already been converted to a sales order.' });
      return;
    }

    const order = await prisma.$transaction(async (tx) => {
      const count = await tx.salesOrder.count({ where: { cooperativeId: coopId } });
      const so = await tx.salesOrder.create({
        data: {
          cooperativeId: coopId,
          soNumber: `SO-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
          partyId: quote.partyId,
          warehouseId: quote.warehouseId,
          quotationId: quote.id,
          requestedDeliveryDate: new Date(Date.now() + 5 * 86400000),
          totalAmount: quote.totalAmount,
          status: 'DRAFT',
          createdById: req.user.id,
          lines: {
            create: quote.lines.map((l) => ({
              productId: l.productId,
              orderedQty: l.quantity,
              unitPrice: l.unitPrice,
              discountPct: l.discountPct,
              lineTotal: l.lineTotal,
            })),
          },
        },
        include: { lines: true },
      });

      await tx.salesQuotation.update({
        where: { id: quote.id },
        data: { status: 'CONVERTED', convertedOrderId: so.id },
      });
      return so;
    });

    res.status(201).json(order);
  } catch (err: any) {
    handleError(res, err, 'Failed to convert quotation to sales order.');
  }
};

export const getSalesOrders = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const orders = await prisma.salesOrder.findMany({
      where: { cooperativeId: coopId },
      include: { lines: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ salesOrders: orders });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch sales orders.');
  }
};

export const createSalesOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { partyId, warehouseId, requestedDeliveryDate, lines } = req.body;
    if (!partyId || !warehouseId || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: 'partyId, warehouseId, and lines are required.' });
      return;
    }

    let totalPaise = 0;
    const prepared = lines.map((l: any) => {
      const q4 = toQty4(l.quantity);
      const pPaise = toPaise(l.unitPrice);
      const ltPaise = Math.round((q4 / 10000) * pPaise);
      totalPaise += ltPaise;
      return {
        productId: String(l.productId),
        orderedQty: new Prisma.Decimal(fromQty4(q4)),
        unitPrice: new Prisma.Decimal(fromPaise(pPaise)),
        discountPct: new Prisma.Decimal(Number(l.discountPct || 0).toFixed(2)),
        lineTotal: new Prisma.Decimal(fromPaise(ltPaise)),
      };
    });

    const count = await prisma.salesOrder.count({ where: { cooperativeId: coopId } });
    const so = await prisma.salesOrder.create({
      data: {
        cooperativeId: coopId,
        soNumber: `SO-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
        partyId: String(partyId),
        warehouseId: String(warehouseId),
        requestedDeliveryDate: requestedDeliveryDate ? new Date(requestedDeliveryDate) : new Date(Date.now() + 5 * 86400000),
        totalAmount: new Prisma.Decimal(fromPaise(totalPaise)),
        status: 'DRAFT',
        createdById: req.user.id,
        lines: { create: prepared },
      },
      include: { lines: true },
    });

    res.status(201).json(so);
  } catch (err: any) {
    handleError(res, err, 'Failed to create sales order.');
  }
};

/**
 * Confirms Sales Order & atomically reserves available stock (prevents concurrent overselling).
 */
export const confirmSalesOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);

    const confirmed = await withSerializableRetry(() =>
      prisma.$transaction(
        async (tx) => {
          const so = await tx.salesOrder.findFirst({
            where: { id, cooperativeId: coopId },
            include: { lines: true },
          });
          if (!so) throw Object.assign(new Error('Sales order not found.'), { status: 404 });
          if (so.status !== 'DRAFT' && so.status !== 'SUBMITTED' && so.status !== 'APPROVED') {
            throw Object.assign(new Error(`Sales order is already ${so.status}.`), { status: 400 });
          }

          const customer = await tx.financeParty.findFirst({ where: { id: so.partyId, cooperativeId: coopId } });
          if (customer) {
            if (customer.creditStatus === 'BLOCKED' || customer.creditStatus === 'ON_HOLD') {
              throw Object.assign(new Error(`Customer credit status is ${customer.creditStatus}. Order confirmation blocked.`), { status: 400 });
            }
            const limitPaise = toPaise(customer.creditLimit);
            if (limitPaise > 0) {
              const openAr = await tx.financeInvoice.findMany({
                where: { cooperativeId: coopId, partyId: customer.id, invoiceType: 'RECEIVABLE', status: { notIn: ['PAID', 'VOID'] } },
                select: { totalAmount: true, paidAmount: true },
              });
              const openArPaise = openAr.reduce((s, inv) => s + (toPaise(inv.totalAmount) - toPaise(inv.paidAmount)), 0);
              if (openArPaise + toPaise(so.totalAmount) > limitPaise) {
                throw Object.assign(new Error('Customer credit limit exceeded. Increase credit limit or settle open receivables.'), { status: 400 });
              }
            }
          }

        for (const line of so.lines) {
          const req4 = toQty4(line.orderedQty);
          const balance = await tx.inventoryBalance.findUnique({
            where: {
              cooperativeId_productId_warehouseId: {
                cooperativeId: coopId,
                productId: line.productId,
                warehouseId: so.warehouseId,
              },
            },
          });
          const avail4 = balance ? computeAvailableQty4(balance) : 0;
          if (req4 > avail4 || !balance) {
            throw Object.assign(
              new Error(`Insufficient available stock to confirm order. Available: ${fromQty4(avail4)}.`),
              { status: 400 }
            );
          }

          await tx.inventoryBalance.update({
            where: { id: balance.id },
            data: { reservedQty: new Prisma.Decimal(fromQty4(toQty4(balance.reservedQty) + req4)) },
          });

          const resv = await tx.stockReservation.create({
            data: {
              cooperativeId: coopId,
              productId: line.productId,
              warehouseId: so.warehouseId,
              quantity: new Prisma.Decimal(fromQty4(req4)),
              sourceRef: so.soNumber,
              status: 'ACTIVE',
              createdById: req.user.id,
            },
          });

          await tx.salesOrderLine.update({
            where: { id: line.id },
            data: { reservedQty: line.orderedQty, reservationId: resv.id },
          });
        }

        return tx.salesOrder.update({
          where: { id: so.id },
          data: { status: 'CONFIRMED', approvedById: req.user.id },
          include: { lines: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
      )
    );

    res.json(confirmed);
  } catch (err: any) {
    handleError(res, err, 'Failed to confirm sales order.');
  }
};

export const cancelSalesOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);

    const cancelled = await prisma.$transaction(async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { id, cooperativeId: coopId },
        include: { lines: true },
      });
      if (!so) throw Object.assign(new Error('Sales order not found.'), { status: 404 });
      if (['FULFILLED', 'CLOSED', 'CANCELLED'].includes(so.status)) {
        throw Object.assign(new Error(`Cannot cancel sales order in ${so.status} status.`), { status: 400 });
      }

      for (const line of so.lines) {
        if (line.reservationId) {
          const resv = await tx.stockReservation.findUnique({ where: { id: line.reservationId } });
          if (resv && (resv.status === 'ACTIVE' || resv.status === 'PARTIAL')) {
            const rel4 = toQty4(resv.quantity) - toQty4(resv.releasedQty) - toQty4(resv.fulfilledQty);
            if (rel4 > 0) {
              const bal = await tx.inventoryBalance.findUnique({
                where: {
                  cooperativeId_productId_warehouseId: {
                    cooperativeId: coopId,
                    productId: line.productId,
                    warehouseId: so.warehouseId,
                  },
                },
              });
              if (bal) {
                await tx.inventoryBalance.update({
                  where: { id: bal.id },
                  data: { reservedQty: new Prisma.Decimal(fromQty4(Math.max(0, toQty4(bal.reservedQty) - rel4))) },
                });
              }
              await tx.stockReservation.update({
                where: { id: resv.id },
                data: { releasedQty: new Prisma.Decimal(fromQty4(toQty4(resv.releasedQty) + rel4)), status: 'RELEASED' },
              });
            }
          }
        }
      }

      return tx.salesOrder.update({ where: { id: so.id }, data: { status: 'CANCELLED' } });
    });

    res.json(cancelled);
  } catch (err: any) {
    handleError(res, err, 'Failed to cancel sales order.');
  }
};

/**
 * Dispatches Sales Order: consumes reservation, issues stock (Dr COGS / Cr Inventory), idempotent.
 */
export const dispatchSalesOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { idempotencyKey, deliveryRef, postToFinance } = req.body;

    const result = await prisma.$transaction(async (tx) => {
      if (idempotencyKey) {
        const dup = await tx.fulfilmentOrder.findUnique({
          where: { cooperativeId_idempotencyKey: { cooperativeId: coopId, idempotencyKey: String(idempotencyKey) } },
        });
        if (dup) return { fulfilment: dup, duplicate: true };
      }

      const so = await tx.salesOrder.findFirst({
        where: { id, cooperativeId: coopId },
        include: { lines: true },
      });
      if (!so) throw Object.assign(new Error('Sales order not found.'), { status: 404 });
      if (so.status !== 'CONFIRMED' && so.status !== 'PARTIALLY_FULFILLED') {
        throw Object.assign(new Error(`Sales order must be CONFIRMED to dispatch (current: ${so.status}).`), { status: 400 });
      }

      let totalDispatched4 = 0;

      for (const line of so.lines) {
        const remaining4 = toQty4(line.orderedQty) - toQty4(line.deliveredQty);
        if (remaining4 <= 0) continue;

        // Release reservation first so available stock permits the issue
        if (line.reservationId) {
          const resv = await tx.stockReservation.findUnique({ where: { id: line.reservationId } });
          if (resv && (resv.status === 'ACTIVE' || resv.status === 'PARTIAL')) {
            const bal = await tx.inventoryBalance.findUnique({
              where: {
                cooperativeId_productId_warehouseId: {
                  cooperativeId: coopId,
                  productId: line.productId,
                  warehouseId: so.warehouseId,
                },
              },
            });
            if (bal) {
              await tx.inventoryBalance.update({
                where: { id: bal.id },
                data: { reservedQty: new Prisma.Decimal(fromQty4(Math.max(0, toQty4(bal.reservedQty) - remaining4))) },
              });
            }
            await tx.stockReservation.update({
              where: { id: resv.id },
              data: { fulfilledQty: new Prisma.Decimal(fromQty4(remaining4)), status: 'FULFILLED' },
            });
          }
        }

        await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: line.productId,
            warehouseId: so.warehouseId,
            movementType: 'ISSUE',
            quantity: fromQty4(remaining4),
            referenceNumber: so.soNumber,
            idempotencyKey: idempotencyKey ? `${idempotencyKey}-${line.id}` : `SO-DISP-${line.id}`,
            sourceModule: 'SALES',
            sourceRecordId: so.id,
            reason: `Sales Order Dispatch ${so.soNumber}`,
            postToFinance: Boolean(postToFinance ?? true),
            postingContext: 'SALES_ISSUE',
            ipAddress: req.ip,
          },
          tx
        );

        await tx.salesOrderLine.update({
          where: { id: line.id },
          data: { deliveredQty: line.orderedQty, reservedQty: new Prisma.Decimal('0.0000') },
        });
        totalDispatched4 += remaining4;
      }

      const fCount = await tx.fulfilmentOrder.count({ where: { cooperativeId: coopId } });
      const fulfilment = await tx.fulfilmentOrder.create({
        data: {
          cooperativeId: coopId,
          fulfilmentNumber: `FUL-${new Date().getFullYear()}-${String(fCount + 1).padStart(5, '0')}`,
          salesOrderId: so.id,
          warehouseId: so.warehouseId,
          pickingStatus: 'DISPATCHED',
          dispatchedQty: new Prisma.Decimal(fromQty4(totalDispatched4)),
          idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
          deliveryRef: deliveryRef ? String(deliveryRef) : null,
          dispatchedAt: new Date(),
          createdById: req.user.id,
        },
      });

      await tx.salesOrder.update({ where: { id: so.id }, data: { status: 'FULFILLED' } });
      return { fulfilment, duplicate: false };
    });

    res.status(result.duplicate ? 200 : 201).json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to dispatch sales order.');
  }
};

/**
 * Creates Customer Invoice (AR) for delivered Sales Order without duplicating COGS/Inventory.
 */
export const invoiceSalesOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { invoiceNumber, idempotencyKey } = req.body;

    const result = await prisma.$transaction(async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { id, cooperativeId: coopId },
        include: { lines: true },
      });
      if (!so) throw Object.assign(new Error('Sales order not found.'), { status: 404 });
      if (so.status !== 'FULFILLED' && so.status !== 'PARTIALLY_FULFILLED') {
        throw Object.assign(new Error('Cannot invoice before delivery/fulfilment.'), { status: 400 });
      }

      const finConfig = await tx.financialConfig.findUnique({ where: { cooperativeId: coopId } });
      if (!finConfig?.arControlAccountId || !finConfig?.salesRevenueAccountId) {
        throw Object.assign(new Error('Configure AR Control and Sales Revenue accounts in Finance Settings.'), { status: 400 });
      }

      const invNo = invoiceNumber?.trim() || `SINV-${so.soNumber}`;
      const totalPaise = toPaise(so.totalAmount);
      const party = await tx.financeParty.findUnique({ where: { id: so.partyId } });

      const { entry } = await createAndOptionallyPostJournalEntry(
        {
          cooperativeId: coopId,
          userId: req.user.id,
          description: `Customer Invoice ${invNo} for ${so.soNumber}`,
          referenceNumber: invNo,
          idempotencyKey: idempotencyKey ? `SINV-${idempotencyKey}` : `SINV-${so.id}`,
          sourceModule: 'SALES',
          sourceRecordId: so.id,
          postImmediately: true,
          lines: [
            { accountId: finConfig.arControlAccountId, debit: fromPaise(totalPaise), credit: 0, description: `Receivable from ${party?.name || 'Customer'}` },
            { accountId: finConfig.salesRevenueAccountId, debit: 0, credit: fromPaise(totalPaise), description: `Sales Revenue ${so.soNumber}` },
          ],
          ipAddress: req.ip,
        },
        tx
      );

      const inv = await tx.financeInvoice.create({
        data: {
          cooperativeId: coopId,
          partyId: so.partyId,
          invoiceType: 'RECEIVABLE',
          invoiceNumber: invNo,
          dueDate: new Date(Date.now() + 15 * 86400000),
          subtotal: so.totalAmount,
          totalAmount: so.totalAmount,
          accountId: finConfig.salesRevenueAccountId,
          status: 'POSTED',
          journalEntryId: entry.id,
          idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
          createdById: req.user.id,
        },
      });

      await tx.salesOrder.update({ where: { id: so.id }, data: { status: 'CLOSED' } });
      return { invoice: inv, journalEntry: entry };
    });

    res.status(201).json(result);
  } catch (err: any) {
    handleError(res, err, 'Failed to invoice sales order.');
  }
};

// 4. Customer Returns & Reverse Logistics
export const getCustomerReturns = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const returns = await prisma.customerReturn.findMany({
      where: { cooperativeId: coopId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ customerReturns: returns });
  } catch (err: any) {
    handleError(res, err, 'Failed to fetch customer returns.');
  }
};

export const createAndProcessCustomerReturn = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { salesOrderId, financeInvoiceId, productId, quantity, reason, disposition, creditAmount } = req.body;
    const qty4 = toQty4(quantity);
    if (!salesOrderId || !productId || qty4 <= 0 || !reason?.trim()) {
      res.status(400).json({ error: 'salesOrderId, productId, positive quantity, and reason are required.' });
      return;
    }

    const rma = await prisma.$transaction(async (tx) => {
      const so = await tx.salesOrder.findFirst({
        where: { id: String(salesOrderId), cooperativeId: coopId },
        include: { lines: true },
      });
      if (!so) throw Object.assign(new Error('Sales order not found.'), { status: 404 });

      const delivered4 = so.lines
        .filter((l) => l.productId === String(productId))
        .reduce((s, l) => s + toQty4(l.deliveredQty), 0);
      const prevReturns = await tx.customerReturn.findMany({
        where: { cooperativeId: coopId, salesOrderId: so.id, productId: String(productId) },
      });
      const prevReturned4 = prevReturns.reduce((s, r) => s + toQty4(r.quantity), 0);
      if (qty4 > delivered4 - prevReturned4) {
        throw Object.assign(
          new Error(`Over-return prevented: max returnable quantity is ${fromQty4(Math.max(0, delivered4 - prevReturned4))}.`),
          { status: 400 }
        );
      }

      const finalDisposition = disposition || 'RETURN_TO_STOCK';
      let movementId: string | null = null;
      if (finalDisposition === 'RETURN_TO_STOCK') {
        const { movement } = await processStockMovement(
          {
            cooperativeId: coopId,
            userId: req.user.id,
            productId: String(productId),
            warehouseId: so.warehouseId,
            movementType: 'RECEIPT',
            quantity: fromQty4(qty4),
            referenceNumber: so.soNumber,
            sourceModule: 'SALES',
            reason: `Customer Return (${reason})`,
            postToFinance: true,
            postingContext: 'CUSTOMER_RETURN',
            ipAddress: req.ip,
          },
          tx
        );
        movementId = movement.id;
      }

      const credPaise = toPaise(creditAmount || 0);
      if (credPaise > 0) {
        const finConfig = await tx.financialConfig.findUnique({ where: { cooperativeId: coopId } });
        if (finConfig?.salesRevenueAccountId && finConfig?.arControlAccountId) {
          await createAndOptionallyPostJournalEntry(
            {
              cooperativeId: coopId,
              userId: req.user.id,
              description: `Customer Return Credit Note for ${so.soNumber}`,
              referenceNumber: `CN-${so.soNumber}`,
              sourceModule: 'SALES',
              sourceRecordId: so.id,
              postImmediately: true,
              lines: [
                { accountId: finConfig.salesRevenueAccountId, debit: fromPaise(credPaise), credit: 0, description: 'Sales Return' },
                { accountId: finConfig.arControlAccountId, debit: 0, credit: fromPaise(credPaise), description: 'AR Credit Note' },
              ],
              ipAddress: req.ip,
            },
            tx
          );
        }
      }

      const count = await tx.customerReturn.count({ where: { cooperativeId: coopId } });
      return tx.customerReturn.create({
        data: {
          cooperativeId: coopId,
          rmaNumber: `RMA-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`,
          salesOrderId: so.id,
          financeInvoiceId: financeInvoiceId || null,
          partyId: so.partyId,
          productId: String(productId),
          warehouseId: so.warehouseId,
          quantity: new Prisma.Decimal(fromQty4(qty4)),
          reason: String(reason).trim(),
          disposition: finalDisposition,
          creditAmount: new Prisma.Decimal(fromPaise(credPaise)),
          status: 'CLOSED',
          movementId,
          createdById: req.user.id,
        },
      });
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'SALES',
      action: 'CUSTOMER_RETURN',
      entity: 'CustomerReturn',
      recordId: rma.id,
      details: `Processed Customer Return ${rma.rmaNumber} (${rma.disposition})`,
      ipAddress: req.ip,
    });

    res.status(201).json(rma);
  } catch (err: any) {
    handleError(res, err, 'Failed to process customer return.');
  }
};
