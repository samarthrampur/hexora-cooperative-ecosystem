import { Response } from 'express';
import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import { resolveAuthorizedCooperativeId } from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';
import {
  computeAccountBalancesFromPostedEntries,
  createAndOptionallyPostJournalEntry,
  FinanceDomainError,
  fromPaise,
  initializeDefaultCoaForCoop,
  resolveOpenAccountingPeriod,
  toPaise,
} from '../services/finance.service';

const getCoopId = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id'] ? String(req.headers['x-cooperative-id']) : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const handleFinanceError = (res: Response, err: any, fallback: string) => {
  if (err?.code === 'P2021' || String(err?.message || '').includes('does not exist')) {
    res.status(503).json({
      error: 'Finance module tables are not initialized yet. Please apply the Wave 2 database migration.',
      moduleUnavailable: true,
    });
    return;
  }
  if (err?.code === 'P2002') {
    res.status(409).json({ error: 'Duplicate record: code, number, or idempotency key already exists.' });
    return;
  }
  res.status(err?.status || 500).json({ error: err?.message || fallback });
};

// 1. Finance Dashboard
export const getFinanceDashboard = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const financialYearId = req.query.financialYearId ? String(req.query.financialYearId) : undefined;
    const branchId = req.query.branchId ? String(req.query.branchId) : undefined;
    const departmentId = req.query.departmentId ? String(req.query.departmentId) : undefined;
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;

    const balances = await computeAccountBalancesFromPostedEntries(coopId, {
      financialYearId,
      branchId,
      departmentId,
      startDate,
      endDate,
    });

    const sumByCategory = (cat: string) =>
      balances.filter((b) => b.category === cat).reduce((s, b) => s + b.netPaise, 0);
    const sumByAccountType = (type: string) =>
      balances.filter((b) => b.accountType === type).reduce((s, b) => s + b.netPaise, 0);

    const totalIncomePaise = sumByCategory('INCOME');
    const totalExpensePaise = sumByCategory('EXPENSE');
    const netOperatingPaise = totalIncomePaise - totalExpensePaise;
    const cashBalancePaise = sumByAccountType('CASH');
    const bankBalancePaise = sumByAccountType('BANK');
    const totalAssetsPaise = sumByCategory('ASSET');
    const totalLiabilitiesPaise = sumByCategory('LIABILITY');
    const totalEquityPaise = sumByCategory('EQUITY');

    const [invoices, pendingJournals, budgets, recentJournals] = await Promise.all([
      prisma.financeInvoice.findMany({
        where: { cooperativeId: coopId, status: { not: 'VOID' } },
        include: { party: { select: { name: true, partyType: true } } },
        orderBy: { dueDate: 'asc' },
      }),
      prisma.journalEntry.count({
        where: { cooperativeId: coopId, status: { in: ['DRAFT', 'SUBMITTED', 'APPROVED'] } },
      }),
      prisma.budgetAllocation.findMany({
        where: { cooperativeId: coopId, ...(financialYearId ? { financialYearId } : {}) },
      }),
      prisma.journalEntry.findMany({
        where: { cooperativeId: coopId },
        include: { lines: { include: { account: { select: { code: true, name: true } } } } },
        orderBy: { entryDate: 'desc' },
        take: 8,
      }),
    ]);

    const now = new Date();
    let apOutstandingPaise = 0;
    let arOutstandingPaise = 0;
    let overdueCount = 0;
    let openInvoiceCount = 0;

    for (const inv of invoices) {
      const rem = toPaise(inv.totalAmount) - toPaise(inv.paidAmount);
      if (rem > 0) {
        openInvoiceCount += 1;
        if (inv.invoiceType === 'PAYABLE') apOutstandingPaise += rem;
        else arOutstandingPaise += rem;
        if (new Date(inv.dueDate) < now) overdueCount += 1;
      }
    }

    const plannedBudgetPaise = budgets.reduce(
      (s, b) => s + toPaise(b.revisedAmount ?? b.plannedAmount),
      0
    );
    const budgetUtilizationPct =
      plannedBudgetPaise > 0 ? Math.round((totalExpensePaise / plannedBudgetPaise) * 1000) / 10 : 0;

    const expenseBreakdown = balances
      .filter((b) => b.category === 'EXPENSE' && b.balance !== 0)
      .map((b) => ({ code: b.code, name: b.name, amount: b.balance }));

    res.json({
      kpis: {
        totalIncome: Number(fromPaise(totalIncomePaise)),
        totalExpenditure: Number(fromPaise(totalExpensePaise)),
        netOperatingResult: Number(fromPaise(netOperatingPaise)),
        cashBalance: Number(fromPaise(cashBalancePaise)),
        bankBalance: Number(fromPaise(bankBalancePaise)),
        totalAssets: Number(fromPaise(totalAssetsPaise)),
        totalLiabilities: Number(fromPaise(totalLiabilitiesPaise)),
        totalEquity: Number(fromPaise(totalEquityPaise)),
        accountsPayable: Number(fromPaise(apOutstandingPaise)),
        accountsReceivable: Number(fromPaise(arOutstandingPaise)),
        outstandingInvoices: openInvoiceCount,
        pendingApprovals: pendingJournals,
        overdueInvoices: overdueCount,
        budgetUtilizationPct,
      },
      expenseBreakdown,
      recentTransactions: recentJournals,
      hasCoa: balances.length > 0,
    });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to load Finance dashboard.');
  }
};

// 2. Chart of Accounts
export const getChartOfAccounts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const balances = await computeAccountBalancesFromPostedEntries(coopId);
    res.json({ accounts: balances });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch Chart of Accounts.');
  }
};

export const initializeCoa = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const created = await initializeDefaultCoaForCoop(coopId, req.user.id);
    res.status(201).json({ accounts: created, count: created.length });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to initialize Chart of Accounts.');
  }
};

export const createChartOfAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { code, name, category, accountType, parentId, description } = req.body;
    if (!code?.trim() || !name?.trim() || !category || !accountType) {
      res.status(400).json({ error: 'code, name, category, and accountType are required.' });
      return;
    }

    if (parentId) {
      const parent = await prisma.chartOfAccount.findFirst({
        where: { id: String(parentId), cooperativeId: coopId },
      });
      if (!parent) {
        res.status(400).json({ error: 'Invalid parent account for this organization.' });
        return;
      }
    }

    const account = await prisma.chartOfAccount.create({
      data: {
        cooperativeId: coopId,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        category: String(category).toUpperCase(),
        accountType: String(accountType).toUpperCase(),
        parentId: parentId || null,
        description: description ? String(description).trim() : null,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'FINANCE',
      action: 'CREATE',
      entity: 'ChartOfAccount',
      recordId: account.id,
      details: `Created GL account ${account.code} - ${account.name}`,
      newData: account,
      ipAddress: req.ip,
    });

    res.status(201).json(account);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create account.');
  }
};

export const deleteChartOfAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const acc = await prisma.chartOfAccount.findFirst({ where: { id, cooperativeId: coopId } });
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const [lineRefs, bankRefs, budgetRefs] = await Promise.all([
      prisma.journalEntryLine.count({ where: { accountId: id } }),
      prisma.bankAccount.count({ where: { glAccountId: id } }),
      prisma.budgetAllocation.count({ where: { accountId: id } }),
    ]);

    if (lineRefs > 0 || bankRefs > 0 || budgetRefs > 0) {
      res.status(400).json({
        error: 'Cannot delete account referenced by posted/draft financial records. Deactivate it instead.',
      });
      return;
    }

    await prisma.chartOfAccount.delete({ where: { id } });
    res.json({ deleted: true });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to delete account.');
  }
};

// 3. Financial Years & Accounting Periods
export const getFinancialYears = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const years = await prisma.financialYear.findMany({
      where: { cooperativeId: coopId },
      include: { periods: { orderBy: { periodNumber: 'asc' } } },
      orderBy: { startDate: 'desc' },
    });
    res.json({ financialYears: years });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch financial years.');
  }
};

export const createFinancialYear = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { name, startDate, endDate, indianFyStartYear, isCurrent } = req.body;

    let fyName = name ? String(name).trim() : '';
    let start: Date;
    let end: Date;

    if (indianFyStartYear) {
      const y = Number(indianFyStartYear);
      fyName = fyName || `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;
      start = new Date(Date.UTC(y, 3, 1, 0, 0, 0)); // April 1
      end = new Date(Date.UTC(y + 1, 2, 31, 23, 59, 59)); // March 31
    } else {
      if (!fyName || !startDate || !endDate) {
        res.status(400).json({ error: 'name, startDate, and endDate (or indianFyStartYear) are required.' });
        return;
      }
      start = new Date(startDate);
      end = new Date(endDate);
    }

    if (start >= end) {
      res.status(400).json({ error: 'Financial year startDate must be before endDate.' });
      return;
    }

    const fy = await prisma.$transaction(async (tx) => {
      if (isCurrent) {
        await tx.financialYear.updateMany({
          where: { cooperativeId: coopId },
          data: { isCurrent: false },
        });
      }

      const createdFy = await tx.financialYear.create({
        data: {
          cooperativeId: coopId,
          name: fyName,
          startDate: start,
          endDate: end,
          status: 'OPEN',
          isCurrent: Boolean(isCurrent),
        },
      });

      // Generate monthly accounting periods
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
      let periodNum = 1;
      while (cursor <= end && periodNum <= 12) {
        const y = cursor.getUTCFullYear();
        const m = cursor.getUTCMonth();
        const pStart = new Date(Date.UTC(y, m, 1, 0, 0, 0));
        const pEnd = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59));
        await tx.accountingPeriod.create({
          data: {
            cooperativeId: coopId,
            financialYearId: createdFy.id,
            name: `${months[m]} ${y}`,
            periodNumber: periodNum,
            startDate: pStart,
            endDate: pEnd,
            status: 'OPEN',
          },
        });
        cursor = new Date(Date.UTC(y, m + 1, 1));
        periodNum += 1;
      }

      return tx.financialYear.findUnique({
        where: { id: createdFy.id },
        include: { periods: { orderBy: { periodNumber: 'asc' } } },
      });
    });

    res.status(201).json(fy);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create financial year.');
  }
};

export const toggleAccountingPeriodStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { status } = req.body as { status: 'OPEN' | 'CLOSED' };
    if (status !== 'OPEN' && status !== 'CLOSED') {
      res.status(400).json({ error: 'status must be OPEN or CLOSED.' });
      return;
    }

    const period = await prisma.accountingPeriod.findFirst({ where: { id, cooperativeId: coopId } });
    if (!period) {
      res.status(404).json({ error: 'Accounting period not found.' });
      return;
    }

    const updated = await prisma.accountingPeriod.update({
      where: { id },
      data: {
        status,
        closedById: status === 'CLOSED' ? req.user.id : null,
        closedAt: status === 'CLOSED' ? new Date() : null,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'FINANCE',
      action: status === 'CLOSED' ? 'CLOSE_PERIOD' : 'REOPEN_PERIOD',
      entity: 'AccountingPeriod',
      recordId: id,
      details: `${status === 'CLOSED' ? 'Closed' : 'Reopened'} accounting period ${period.name}`,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to update accounting period.');
  }
};

// 4. General Ledger & Journal Entries
export const getJournalEntries = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const status = req.query.status ? String(req.query.status) : undefined;
    const entries = await prisma.journalEntry.findMany({
      where: {
        cooperativeId: coopId,
        ...(status && status !== 'ALL' ? { status } : {}),
      },
      include: {
        lines: { include: { account: { select: { id: true, code: true, name: true, category: true } } } },
        accountingPeriod: { select: { id: true, name: true, status: true } },
      },
      orderBy: [{ entryDate: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });
    res.json({ entries });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch journal entries.');
  }
};

export const createJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const {
      entryDate,
      description,
      referenceNumber,
      idempotencyKey,
      branchId,
      postImmediately,
      lines,
    } = req.body;

    if (!description?.trim()) {
      res.status(400).json({ error: 'Journal entry description is required.' });
      return;
    }

    const result = await createAndOptionallyPostJournalEntry({
      cooperativeId: coopId,
      userId: req.user.id,
      branchId: branchId || null,
      entryDate: entryDate ? new Date(entryDate) : new Date(),
      description: String(description),
      referenceNumber: referenceNumber ? String(referenceNumber) : null,
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
      sourceModule: 'FINANCE',
      postImmediately: Boolean(postImmediately),
      lines,
      ipAddress: req.ip,
    });

    res.status(result.duplicate ? 200 : 201).json({
      entry: result.entry,
      duplicate: result.duplicate,
    });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create journal entry.');
  }
};

export const transitionJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { action } = req.body as { action: 'SUBMIT' | 'APPROVE' | 'POST' | 'REJECT' };

    const entry = await prisma.journalEntry.findFirst({
      where: { id, cooperativeId: coopId },
      include: { lines: true },
    });
    if (!entry) {
      res.status(404).json({ error: 'Journal entry not found.' });
      return;
    }

    if (entry.status === 'POSTED' || entry.status === 'REVERSED') {
      res.status(400).json({
        error: 'Posted or reversed journal entries are immutable. Use reversal to correct.',
      });
      return;
    }

    const allowedTransitions: Record<string, string[]> = {
      DRAFT: ['SUBMIT', 'POST', 'REJECT'],
      SUBMITTED: ['APPROVE', 'POST', 'REJECT'],
      APPROVED: ['POST', 'REJECT'],
      REJECTED: ['SUBMIT'],
    };

    if (!allowedTransitions[entry.status]?.includes(action)) {
      res.status(400).json({ error: `Cannot perform "${action}" from status "${entry.status}".` });
      return;
    }

    if ((action === 'APPROVE' || action === 'REJECT') && entry.createdById === req.user.id) {
      res.status(403).json({ error: 'Separation of duties: You cannot approve or reject your own journal entry.' });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (action === 'POST') {
        await resolveOpenAccountingPeriod(tx, coopId, entry.entryDate);
      }
      const nextStatus =
        action === 'SUBMIT'
          ? 'SUBMITTED'
          : action === 'APPROVE'
            ? 'APPROVED'
            : action === 'POST'
              ? 'POSTED'
              : 'REJECTED';

      return tx.journalEntry.update({
        where: { id },
        data: {
          status: nextStatus,
          ...(action === 'APPROVE' ? { approvedById: req.user.id } : {}),
          ...(action === 'POST' ? { postedById: req.user.id, postedAt: new Date() } : {}),
        },
        include: { lines: { include: { account: true } } },
      });
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'FINANCE',
      action,
      entity: 'JournalEntry',
      recordId: id,
      details: `${action} journal entry ${entry.entryNumber}`,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to transition journal entry.');
  }
};

export const reverseJournalEntry = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const id = String(req.params.id);
    const { reason } = req.body as { reason?: string };

    const original = await prisma.journalEntry.findFirst({
      where: { id, cooperativeId: coopId },
      include: { lines: true },
    });
    if (!original) {
      res.status(404).json({ error: 'Journal entry not found.' });
      return;
    }
    if (original.status !== 'POSTED') {
      res.status(400).json({ error: 'Only POSTED journal entries can be reversed.' });
      return;
    }
    if (original.reversedEntryId) {
      res.status(400).json({ error: 'Journal entry has already been reversed.' });
      return;
    }

    const reversal = await prisma.$transaction(async (tx) => {
      const mirrorLines = original.lines.map((l) => ({
        accountId: l.accountId,
        departmentId: l.departmentId,
        debit: Number(l.credit.toString()),
        credit: Number(l.debit.toString()),
        description: `Reversal of ${original.entryNumber}${reason ? `: ${reason}` : ''}`,
      }));

      const { entry: revEntry } = await createAndOptionallyPostJournalEntry(
        {
          cooperativeId: coopId,
          userId: req.user.id,
          branchId: original.branchId,
          entryDate: new Date(),
          description: `Reversal of ${original.entryNumber} — ${reason || original.description}`,
          referenceNumber: `REV-${original.entryNumber}`,
          idempotencyKey: `REV-${original.id}`,
          sourceModule: 'FINANCE',
          sourceRecordId: original.id,
          postImmediately: true,
          lines: mirrorLines,
          ipAddress: req.ip,
        },
        tx
      );

      await tx.journalEntry.update({
        where: { id: original.id },
        data: { status: 'REVERSED', reversedEntryId: revEntry.id },
      });

      return revEntry;
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'FINANCE',
      action: 'REVERSE',
      entity: 'JournalEntry',
      recordId: id,
      details: `Reversed ${original.entryNumber} via ${reversal.entryNumber}`,
      reason: reason || undefined,
      ipAddress: req.ip,
    });

    res.status(201).json({ reversalEntry: reversal });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to reverse journal entry.');
  }
};

// 5. Parties (Suppliers & Customers) + Accounts Payable / Receivable
export const getParties = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const partyType = req.query.partyType ? String(req.query.partyType) : undefined;
    const parties = await prisma.financeParty.findMany({
      where: { cooperativeId: coopId, ...(partyType ? { partyType } : {}) },
      orderBy: { name: 'asc' },
    });
    res.json({ parties });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch parties.');
  }
};

export const createParty = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { partyType, code, name, gstin, email, phone, address } = req.body;
    if (!partyType || !code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'partyType, code, and name are required.' });
      return;
    }

    const party = await prisma.financeParty.create({
      data: {
        cooperativeId: coopId,
        partyType: String(partyType).toUpperCase(),
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        gstin: gstin ? String(gstin).trim().toUpperCase() : null,
        email: email ? String(email).trim() : null,
        phone: phone ? String(phone).trim() : null,
        address: address ? String(address).trim() : null,
      },
    });
    res.status(201).json(party);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create party.');
  }
};

export const getInvoices = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const invoiceType = req.query.invoiceType ? String(req.query.invoiceType) : undefined;
    const invoices = await prisma.financeInvoice.findMany({
      where: { cooperativeId: coopId, ...(invoiceType ? { invoiceType } : {}) },
      include: {
        party: { select: { id: true, code: true, name: true, partyType: true } },
        payments: { orderBy: { paymentDate: 'desc' } },
      },
      orderBy: { invoiceDate: 'desc' },
    });
    res.json({ invoices });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch invoices.');
  }
};

export const createInvoice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const {
      partyId,
      invoiceType,
      invoiceNumber,
      invoiceDate,
      dueDate,
      subtotal,
      taxAmount,
      accountId,
      hsnSacCode,
      taxRate,
      notes,
      idempotencyKey,
    } = req.body;

    if (!partyId || !invoiceType || !invoiceNumber?.trim() || !dueDate || !subtotal || !accountId) {
      res.status(400).json({
        error: 'partyId, invoiceType, invoiceNumber, dueDate, subtotal, and accountId are required.',
      });
      return;
    }

    const subPaise = toPaise(subtotal);
    const taxPaise = toPaise(taxAmount || 0);
    const totalPaise = subPaise + taxPaise;
    if (totalPaise <= 0) {
      res.status(400).json({ error: 'Invoice total must be greater than zero.' });
      return;
    }

    const config = await prisma.financialConfig.findUnique({ where: { cooperativeId: coopId } });
    const isPayable = String(invoiceType).toUpperCase() === 'PAYABLE';
    const controlAccId = isPayable ? config?.apControlAccountId : config?.arControlAccountId;

    if (!controlAccId) {
      res.status(400).json({
        error: `Please configure ${isPayable ? 'Accounts Payable' : 'Accounts Receivable'} control account in Finance Settings first.`,
      });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      const party = await tx.financeParty.findFirst({ where: { id: String(partyId), cooperativeId: coopId } });
      if (!party) throw new FinanceDomainError('Party not found in this organization.', 404);

      const glAcc = await tx.chartOfAccount.findFirst({ where: { id: String(accountId), cooperativeId: coopId, isActive: true } });
      if (!glAcc) throw new FinanceDomainError('GL account not found or inactive in this organization.', 400);

      const invDate = invoiceDate ? new Date(invoiceDate) : new Date();
      const lines = isPayable
        ? [
            { accountId: String(accountId), debit: fromPaise(totalPaise), credit: 0, description: `AP Invoice ${invoiceNumber}` },
            { accountId: controlAccId, debit: 0, credit: fromPaise(totalPaise), description: `Payable to ${party.name}` },
          ]
        : [
            { accountId: controlAccId, debit: fromPaise(totalPaise), credit: 0, description: `Receivable from ${party.name}` },
            { accountId: String(accountId), debit: 0, credit: fromPaise(totalPaise), description: `AR Invoice ${invoiceNumber}` },
          ];

      const { entry } = await createAndOptionallyPostJournalEntry(
        {
          cooperativeId: coopId,
          userId: req.user.id,
          entryDate: invDate,
          description: `${isPayable ? 'Supplier' : 'Customer'} Invoice ${invoiceNumber} (${party.name})`,
          referenceNumber: String(invoiceNumber).trim(),
          idempotencyKey: idempotencyKey ? `INV-${idempotencyKey}` : `INV-${invoiceType}-${invoiceNumber}`,
          sourceModule: isPayable ? 'AP' : 'AR',
          postImmediately: true,
          lines,
          ipAddress: req.ip,
        },
        tx
      );

      return tx.financeInvoice.create({
        data: {
          cooperativeId: coopId,
          partyId: party.id,
          invoiceType: isPayable ? 'PAYABLE' : 'RECEIVABLE',
          invoiceNumber: String(invoiceNumber).trim(),
          invoiceDate: invDate,
          dueDate: new Date(dueDate),
          subtotal: new Prisma.Decimal(fromPaise(subPaise)),
          taxAmount: new Prisma.Decimal(fromPaise(taxPaise)),
          totalAmount: new Prisma.Decimal(fromPaise(totalPaise)),
          paidAmount: new Prisma.Decimal('0.00'),
          accountId: String(accountId),
          hsnSacCode: hsnSacCode ? String(hsnSacCode) : null,
          taxRate: new Prisma.Decimal(Number(taxRate || 0).toFixed(2)),
          status: 'POSTED',
          journalEntryId: entry.id,
          idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
          notes: notes ? String(notes) : null,
          createdById: req.user.id,
        },
        include: { party: true },
      });
    });

    res.status(201).json(created);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create invoice.');
  }
};

export const recordInvoicePayment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const invoiceId = String(req.params.invoiceId);
    const { amount, paymentDate, mode, referenceNumber, bankAccountId, cashOrBankGlAccountId } = req.body;

    const payPaise = toPaise(amount);
    if (payPaise <= 0) {
      res.status(400).json({ error: 'Payment amount must be greater than zero.' });
      return;
    }

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.financeInvoice.findFirst({
        where: { id: invoiceId, cooperativeId: coopId },
        include: { party: true },
      });
      if (!invoice) throw new FinanceDomainError('Invoice not found.', 404);
      if (invoice.status === 'VOID' || invoice.status === 'PAID') {
        throw new FinanceDomainError(`Invoice is already ${invoice.status}.`, 400);
      }

      const totalPaise = toPaise(invoice.totalAmount);
      const alreadyPaidPaise = toPaise(invoice.paidAmount);
      const remainingPaise = totalPaise - alreadyPaidPaise;

      if (payPaise > remainingPaise) {
        throw new FinanceDomainError(
          `Payment (${fromPaise(payPaise)}) exceeds remaining balance (${fromPaise(remainingPaise)}).`,
          400
        );
      }

      const config = await tx.financialConfig.findUnique({ where: { cooperativeId: coopId } });
      const isPayable = invoice.invoiceType === 'PAYABLE';
      const controlAccId = isPayable ? config?.apControlAccountId : config?.arControlAccountId;

      let settlementGlId = cashOrBankGlAccountId ? String(cashOrBankGlAccountId) : null;
      if (!settlementGlId && bankAccountId) {
        const bank = await tx.bankAccount.findFirst({ where: { id: String(bankAccountId), cooperativeId: coopId } });
        settlementGlId = bank?.glAccountId || null;
      }
      if (!settlementGlId) {
        settlementGlId = config?.cashAccountId || null;
      }

      if (!controlAccId || !settlementGlId) {
        throw new FinanceDomainError('Configure AP/AR control and Cash/Bank accounts before recording payments.', 400);
      }

      const payCount = await tx.financePayment.count({ where: { cooperativeId: coopId } });
      const paymentNumber = `PAY-${new Date().getFullYear()}-${String(payCount + 1).padStart(5, '0')}`;
      const pDate = paymentDate ? new Date(paymentDate) : new Date();

      const lines = isPayable
        ? [
            { accountId: controlAccId, debit: fromPaise(payPaise), credit: 0, description: `Settlement for ${invoice.invoiceNumber}` },
            { accountId: settlementGlId, debit: 0, credit: fromPaise(payPaise), description: `Paid to ${invoice.party.name}` },
          ]
        : [
            { accountId: settlementGlId, debit: fromPaise(payPaise), credit: 0, description: `Receipt from ${invoice.party.name}` },
            { accountId: controlAccId, debit: 0, credit: fromPaise(payPaise), description: `Settlement for ${invoice.invoiceNumber}` },
          ];

      const { entry } = await createAndOptionallyPostJournalEntry(
        {
          cooperativeId: coopId,
          userId: req.user.id,
          entryDate: pDate,
          description: `${isPayable ? 'Supplier Payment' : 'Customer Receipt'} ${paymentNumber} for ${invoice.invoiceNumber}`,
          referenceNumber: referenceNumber || paymentNumber,
          sourceModule: isPayable ? 'AP' : 'AR',
          postImmediately: true,
          lines,
          ipAddress: req.ip,
        },
        tx
      );

      const payment = await tx.financePayment.create({
        data: {
          cooperativeId: coopId,
          partyId: invoice.partyId,
          invoiceId: invoice.id,
          bankAccountId: bankAccountId || null,
          paymentType: isPayable ? 'PAYABLE_PAYMENT' : 'RECEIVABLE_RECEIPT',
          paymentNumber,
          paymentDate: pDate,
          amount: new Prisma.Decimal(fromPaise(payPaise)),
          mode: mode || 'BANK_TRANSFER',
          referenceNumber: referenceNumber || null,
          journalEntryId: entry.id,
          createdById: req.user.id,
        },
      });

      const newPaidPaise = alreadyPaidPaise + payPaise;
      const nextStatus = newPaidPaise >= totalPaise ? 'PAID' : 'PARTIAL';
      const updatedInvoice = await tx.financeInvoice.update({
        where: { id: invoice.id },
        data: {
          paidAmount: new Prisma.Decimal(fromPaise(newPaidPaise)),
          status: nextStatus,
        },
        include: { party: true },
      });

      return { payment, invoice: updatedInvoice };
    });

    res.status(201).json(result);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to record invoice payment.');
  }
};

// 6. Cash & Bank Accounts + Internal Transfers
export const getBankAccounts = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [accounts, balances] = await Promise.all([
      prisma.bankAccount.findMany({
        where: { cooperativeId: coopId },
        include: { glAccount: { select: { id: true, code: true, name: true } } },
        orderBy: { accountName: 'asc' },
      }),
      computeAccountBalancesFromPostedEntries(coopId),
    ]);
    const balMap = new Map(balances.map((b) => [b.id, b.balance]));

    res.json({
      bankAccounts: accounts.map((a) => ({
        ...a,
        currentGlBalance: balMap.get(a.glAccountId) ?? 0,
      })),
    });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch cash/bank accounts.');
  }
};

export const createBankAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { accountName, accountType, bankName, accountNumberMasked, ifscCode, glAccountId, branchId } = req.body;
    if (!accountName?.trim() || !glAccountId) {
      res.status(400).json({ error: 'accountName and glAccountId are required.' });
      return;
    }

    const glAcc = await prisma.chartOfAccount.findFirst({ where: { id: String(glAccountId), cooperativeId: coopId, isActive: true } });
    if (!glAcc) {
      res.status(400).json({ error: 'GL account not found in this organization.' });
      return;
    }

    const created = await prisma.bankAccount.create({
      data: {
        cooperativeId: coopId,
        branchId: branchId || null,
        accountName: String(accountName).trim(),
        accountType: accountType === 'CASH' ? 'CASH' : 'BANK',
        bankName: bankName ? String(bankName).trim() : null,
        accountNumberMasked: accountNumberMasked ? String(accountNumberMasked).trim() : null,
        ifscCode: ifscCode ? String(ifscCode).trim().toUpperCase() : null,
        glAccountId: String(glAccountId),
      },
    });
    res.status(201).json(created);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create cash/bank account.');
  }
};

export const transferFunds = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { fromBankAccountId, toBankAccountId, amount, referenceNumber, description } = req.body;
    const amtPaise = toPaise(amount);
    if (!fromBankAccountId || !toBankAccountId || fromBankAccountId === toBankAccountId || amtPaise <= 0) {
      res.status(400).json({ error: 'Valid distinct source/destination accounts and positive amount are required.' });
      return;
    }

    const [fromAcc, toAcc] = await Promise.all([
      prisma.bankAccount.findFirst({ where: { id: String(fromBankAccountId), cooperativeId: coopId } }),
      prisma.bankAccount.findFirst({ where: { id: String(toBankAccountId), cooperativeId: coopId } }),
    ]);
    if (!fromAcc || !toAcc) {
      res.status(404).json({ error: 'Source or destination account not found.' });
      return;
    }

    const { entry } = await createAndOptionallyPostJournalEntry({
      cooperativeId: coopId,
      userId: req.user.id,
      description: description || `Internal fund transfer: ${fromAcc.accountName} -> ${toAcc.accountName}`,
      referenceNumber: referenceNumber || null,
      sourceModule: 'CASH_BANK',
      postImmediately: true,
      lines: [
        { accountId: toAcc.glAccountId, debit: fromPaise(amtPaise), credit: 0, description: `Transfer in to ${toAcc.accountName}` },
        { accountId: fromAcc.glAccountId, debit: 0, credit: fromPaise(amtPaise), description: `Transfer out from ${fromAcc.accountName}` },
      ],
      ipAddress: req.ip,
    });

    res.status(201).json({ entry });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to transfer funds.');
  }
};

// 7. Budgets & Financial Settings
export const getBudgets = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const [budgets, balances] = await Promise.all([
      prisma.budgetAllocation.findMany({
        where: { cooperativeId: coopId },
        include: {
          financialYear: { select: { id: true, name: true } },
          account: { select: { id: true, code: true, name: true, category: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      computeAccountBalancesFromPostedEntries(coopId),
    ]);
    const balMap = new Map(balances.map((b) => [b.id, b.balance]));

    res.json({
      budgets: budgets.map((b) => {
        const planned = Number((b.revisedAmount ?? b.plannedAmount).toString());
        const actual = balMap.get(b.accountId) ?? 0;
        return {
          ...b,
          plannedAmountNum: planned,
          actualAmount: actual,
          variance: Number((planned - actual).toFixed(2)),
        };
      }),
    });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch budgets.');
  }
};

export const createBudget = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const { financialYearId, accountId, departmentId, branchId, name, plannedAmount } = req.body;
    if (!financialYearId || !accountId || !name?.trim() || toPaise(plannedAmount) <= 0) {
      res.status(400).json({ error: 'financialYearId, accountId, name, and positive plannedAmount are required.' });
      return;
    }

    const [fy, acc] = await Promise.all([
      prisma.financialYear.findFirst({ where: { id: String(financialYearId), cooperativeId: coopId } }),
      prisma.chartOfAccount.findFirst({ where: { id: String(accountId), cooperativeId: coopId } }),
    ]);
    if (!fy || !acc) {
      res.status(400).json({ error: 'Financial year or GL account not found in this organization.' });
      return;
    }

    const budget = await prisma.budgetAllocation.create({
      data: {
        cooperativeId: coopId,
        financialYearId: String(financialYearId),
        accountId: String(accountId),
        departmentId: departmentId || null,
        branchId: branchId || null,
        name: String(name).trim(),
        plannedAmount: new Prisma.Decimal(fromPaise(toPaise(plannedAmount))),
        status: 'APPROVED',
        approvedById: req.user.id,
      },
    });
    res.status(201).json(budget);
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to create budget.');
  }
};

export const getFinancialConfig = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const config = await prisma.financialConfig.findUnique({ where: { cooperativeId: coopId } });
    res.json({ config });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to fetch financial configuration.');
  }
};

export const updateFinancialConfig = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const {
      gstin,
      defaultCgstRate,
      defaultSgstRate,
      defaultIgstRate,
      inventoryAssetAccountId,
      inventoryAdjustmentAccountId,
      openingInventoryAccountId,
      inventoryLossAccountId,
      cogsAccountId,
      apControlAccountId,
      arControlAccountId,
      cashAccountId,
    } = req.body;

    const config = await prisma.financialConfig.upsert({
      where: { cooperativeId: coopId },
      create: {
        cooperativeId: coopId,
        gstin: gstin ? String(gstin).trim().toUpperCase() : null,
        defaultCgstRate: new Prisma.Decimal(Number(defaultCgstRate || 0).toFixed(2)),
        defaultSgstRate: new Prisma.Decimal(Number(defaultSgstRate || 0).toFixed(2)),
        defaultIgstRate: new Prisma.Decimal(Number(defaultIgstRate || 0).toFixed(2)),
        inventoryAssetAccountId: inventoryAssetAccountId || null,
        inventoryAdjustmentAccountId: inventoryAdjustmentAccountId || null,
        openingInventoryAccountId: openingInventoryAccountId || null,
        inventoryLossAccountId: inventoryLossAccountId || null,
        cogsAccountId: cogsAccountId || null,
        apControlAccountId: apControlAccountId || null,
        arControlAccountId: arControlAccountId || null,
        cashAccountId: cashAccountId || null,
      },
      update: {
        gstin: gstin !== undefined ? (gstin ? String(gstin).trim().toUpperCase() : null) : undefined,
        defaultCgstRate: defaultCgstRate !== undefined ? new Prisma.Decimal(Number(defaultCgstRate).toFixed(2)) : undefined,
        defaultSgstRate: defaultSgstRate !== undefined ? new Prisma.Decimal(Number(defaultSgstRate).toFixed(2)) : undefined,
        defaultIgstRate: defaultIgstRate !== undefined ? new Prisma.Decimal(Number(defaultIgstRate).toFixed(2)) : undefined,
        inventoryAssetAccountId: inventoryAssetAccountId !== undefined ? inventoryAssetAccountId || null : undefined,
        inventoryAdjustmentAccountId: inventoryAdjustmentAccountId !== undefined ? inventoryAdjustmentAccountId || null : undefined,
        openingInventoryAccountId: openingInventoryAccountId !== undefined ? openingInventoryAccountId || null : undefined,
        inventoryLossAccountId: inventoryLossAccountId !== undefined ? inventoryLossAccountId || null : undefined,
        cogsAccountId: cogsAccountId !== undefined ? cogsAccountId || null : undefined,
        apControlAccountId: apControlAccountId !== undefined ? apControlAccountId || null : undefined,
        arControlAccountId: arControlAccountId !== undefined ? arControlAccountId || null : undefined,
        cashAccountId: cashAccountId !== undefined ? cashAccountId || null : undefined,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'FINANCE',
      action: 'CONFIGURE',
      entity: 'FinancialConfig',
      recordId: config.id,
      details: 'Updated Indian financial & account posting configuration',
      ipAddress: req.ip,
    });

    res.json({ config });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to update financial configuration.');
  }
};

// 8. Financial Reports (Generated strictly from POSTED GL records)
export const getFinancialReports = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopId(req);
    const reportType = String(req.query.reportType || 'TRIAL_BALANCE').toUpperCase();
    const financialYearId = req.query.financialYearId ? String(req.query.financialYearId) : undefined;
    const startDate = req.query.startDate ? new Date(String(req.query.startDate)) : undefined;
    const endDate = req.query.endDate ? new Date(String(req.query.endDate)) : undefined;

    const balances = await computeAccountBalancesFromPostedEntries(coopId, {
      financialYearId,
      startDate,
      endDate,
    });

    if (reportType === 'TRIAL_BALANCE') {
      const totalDebitPaise = balances.reduce((s, b) => s + b.debitPaise, 0);
      const totalCreditPaise = balances.reduce((s, b) => s + b.creditPaise, 0);
      res.json({
        reportType,
        rows: balances.filter((b) => b.debitPaise > 0 || b.creditPaise > 0),
        totals: {
          totalDebits: Number(fromPaise(totalDebitPaise)),
          totalCredits: Number(fromPaise(totalCreditPaise)),
          isBalanced: totalDebitPaise === totalCreditPaise,
        },
      });
      return;
    }

    if (reportType === 'INCOME_STATEMENT') {
      const incomeRows = balances.filter((b) => b.category === 'INCOME' && b.netPaise !== 0);
      const expenseRows = balances.filter((b) => b.category === 'EXPENSE' && b.netPaise !== 0);
      const totalIncomePaise = incomeRows.reduce((s, r) => s + r.netPaise, 0);
      const totalExpensePaise = expenseRows.reduce((s, r) => s + r.netPaise, 0);
      res.json({
        reportType,
        incomeRows,
        expenseRows,
        totals: {
          totalIncome: Number(fromPaise(totalIncomePaise)),
          totalExpenses: Number(fromPaise(totalExpensePaise)),
          netSurplus: Number(fromPaise(totalIncomePaise - totalExpensePaise)),
        },
      });
      return;
    }

    if (reportType === 'BALANCE_SHEET') {
      const assets = balances.filter((b) => b.category === 'ASSET' && b.netPaise !== 0);
      const liabilities = balances.filter((b) => b.category === 'LIABILITY' && b.netPaise !== 0);
      const equity = balances.filter((b) => b.category === 'EQUITY' && b.netPaise !== 0);
      const totalAssetsPaise = assets.reduce((s, r) => s + r.netPaise, 0);
      const totalLiabilitiesPaise = liabilities.reduce((s, r) => s + r.netPaise, 0);
      const totalEquityPaise = equity.reduce((s, r) => s + r.netPaise, 0);
      const netSurplusPaise =
        balances.filter((b) => b.category === 'INCOME').reduce((s, r) => s + r.netPaise, 0) -
        balances.filter((b) => b.category === 'EXPENSE').reduce((s, r) => s + r.netPaise, 0);

      res.json({
        reportType,
        assets,
        liabilities,
        equity,
        totals: {
          totalAssets: Number(fromPaise(totalAssetsPaise)),
          totalLiabilities: Number(fromPaise(totalLiabilitiesPaise)),
          totalEquity: Number(fromPaise(totalEquityPaise)),
          currentPeriodSurplus: Number(fromPaise(netSurplusPaise)),
          liabilitiesAndEquity: Number(fromPaise(totalLiabilitiesPaise + totalEquityPaise + netSurplusPaise)),
          equationBalanced: totalAssetsPaise === totalLiabilitiesPaise + totalEquityPaise + netSurplusPaise,
        },
      });
      return;
    }

    if (reportType === 'AP_AGING' || reportType === 'AR_AGING') {
      const invType = reportType === 'AP_AGING' ? 'PAYABLE' : 'RECEIVABLE';
      const invoices = await prisma.financeInvoice.findMany({
        where: { cooperativeId: coopId, invoiceType: invType, status: { notIn: ['PAID', 'VOID'] } },
        include: { party: { select: { name: true, code: true } } },
        orderBy: { dueDate: 'asc' },
      });
      const now = Date.now();
      const rows = invoices.map((inv) => {
        const outstanding = Number(fromPaise(toPaise(inv.totalAmount) - toPaise(inv.paidAmount)));
        const daysPastDue = Math.floor((now - new Date(inv.dueDate).getTime()) / (1000 * 60 * 60 * 24));
        const bucket =
          daysPastDue <= 0
            ? 'Current'
            : daysPastDue <= 30
              ? '1-30 Days'
              : daysPastDue <= 60
                ? '31-60 Days'
                : daysPastDue <= 90
                  ? '61-90 Days'
                  : '90+ Days';
        return { ...inv, outstanding, daysPastDue: Math.max(0, daysPastDue), bucket };
      });
      res.json({ reportType, rows });
      return;
    }

    res.json({ reportType, rows: balances });
  } catch (err: any) {
    handleFinanceError(res, err, 'Failed to generate financial report.');
  }
};
