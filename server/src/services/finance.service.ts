import { Prisma } from '@prisma/client';
import prisma from '../prisma/client';
import { recordAuditLog } from './audit.service';

export class FinanceDomainError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Exact integer paise/cents conversion to avoid IEEE-754 floating-point drift.
 */
export const toPaise = (val: string | number | Prisma.Decimal | null | undefined): number => {
  if (val === null || val === undefined || val === '') return 0;
  const num = typeof val === 'object' ? Number(val.toString()) : Number(val);
  if (!Number.isFinite(num) || Math.abs(num) > 1e11) {
    throw new FinanceDomainError('Invalid or out-of-bounds financial amount.');
  }
  const paise = Math.round(num * 100);
  if (!Number.isSafeInteger(paise)) {
    throw new FinanceDomainError('Financial amount exceeds safe integer precision.');
  }
  return paise;
};

export const fromPaise = (paise: number): string => {
  return (paise / 100).toFixed(2);
};

export interface JournalLineInput {
  accountId: string;
  debit?: number | string;
  credit?: number | string;
  departmentId?: string | null;
  description?: string | null;
}

export const validateBalancedJournalLines = (lines: JournalLineInput[]): {
  totalDebitPaise: number;
  totalCreditPaise: number;
  normalized: {
    accountId: string;
    debit: string;
    credit: string;
    departmentId: string | null;
    description: string | null;
  }[];
} => {
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new FinanceDomainError('A journal entry must contain at least 2 balanced lines.');
  }

  let totalDebitPaise = 0;
  let totalCreditPaise = 0;
  const normalized: {
    accountId: string;
    debit: string;
    credit: string;
    departmentId: string | null;
    description: string | null;
  }[] = [];

  for (const line of lines) {
    if (!line.accountId) {
      throw new FinanceDomainError('Every journal line must specify an accountId.');
    }
    const d = toPaise(line.debit ?? 0);
    const c = toPaise(line.credit ?? 0);
    if (d < 0 || c < 0) {
      throw new FinanceDomainError('Debit and credit amounts cannot be negative.');
    }
    if (d === 0 && c === 0) {
      throw new FinanceDomainError('Journal line must have a non-zero debit or credit amount.');
    }
    if (d > 0 && c > 0) {
      throw new FinanceDomainError('A single journal line cannot have both debit and credit > 0.');
    }
    totalDebitPaise += d;
    totalCreditPaise += c;
    normalized.push({
      accountId: line.accountId,
      debit: fromPaise(d),
      credit: fromPaise(c),
      departmentId: line.departmentId || null,
      description: line.description || null,
    });
  }

  if (totalDebitPaise <= 0 || totalDebitPaise !== totalCreditPaise) {
    throw new FinanceDomainError(
      `Unbalanced journal entry: Total Debit (${fromPaise(totalDebitPaise)}) must equal Total Credit (${fromPaise(totalCreditPaise)}).`
    );
  }

  return { totalDebitPaise, totalCreditPaise, normalized };
};

export const resolveOpenAccountingPeriod = async (
  tx: Prisma.TransactionClient,
  cooperativeId: string,
  entryDate: Date
): Promise<{ financialYearId: string | null; accountingPeriodId: string | null }> => {
  const period = await tx.accountingPeriod.findFirst({
    where: {
      cooperativeId,
      startDate: { lte: entryDate },
      endDate: { gte: entryDate },
    },
    include: { financialYear: true },
  });

  if (period) {
    if (period.status === 'CLOSED' || period.financialYear.status === 'CLOSED') {
      throw new FinanceDomainError(
        `Cannot post transaction into closed accounting period "${period.name}".`,
        400
      );
    }
    return {
      financialYearId: period.financialYearId,
      accountingPeriodId: period.id,
    };
  }

  const fy = await tx.financialYear.findFirst({
    where: {
      cooperativeId,
      startDate: { lte: entryDate },
      endDate: { gte: entryDate },
    },
  });

  if (fy && fy.status === 'CLOSED') {
    throw new FinanceDomainError(`Financial year "${fy.name}" is closed.`, 400);
  }

  return {
    financialYearId: fy?.id || null,
    accountingPeriodId: null,
  };
};

export interface CreateJournalEntryInput {
  cooperativeId: string;
  userId: string;
  branchId?: string | null;
  entryDate?: Date;
  description: string;
  referenceNumber?: string | null;
  idempotencyKey?: string | null;
  sourceModule?: string;
  sourceRecordId?: string | null;
  postImmediately?: boolean;
  lines: JournalLineInput[];
  ipAddress?: string;
}

/**
 * Creates (and optionally posts) a balanced double-entry journal entry inside a transaction.
 * Supports idempotencyKey to prevent duplicate financial postings.
 */
export const createAndOptionallyPostJournalEntry = async (
  input: CreateJournalEntryInput,
  externalTx?: Prisma.TransactionClient
) => {
  const run = async (tx: Prisma.TransactionClient) => {
    if (input.idempotencyKey) {
      const existing = await tx.journalEntry.findUnique({
        where: {
          cooperativeId_idempotencyKey: {
            cooperativeId: input.cooperativeId,
            idempotencyKey: input.idempotencyKey,
          },
        },
        include: { lines: { include: { account: true } } },
      });
      if (existing) {
        return { entry: existing, duplicate: true };
      }
    }

    const { normalized } = validateBalancedJournalLines(input.lines);

    // Verify all referenced accounts belong to this cooperative and are active
    const accountIds = Array.from(new Set(normalized.map((l) => l.accountId)));
    const accounts = await tx.chartOfAccount.findMany({
      where: { cooperativeId: input.cooperativeId, id: { in: accountIds }, isActive: true },
      select: { id: true },
    });
    if (accounts.length !== accountIds.length) {
      throw new FinanceDomainError(
        'One or more Chart of Accounts references are invalid, inactive, or belong to another organization.',
        400
      );
    }

    const entryDate = input.entryDate || new Date();
    const { financialYearId, accountingPeriodId } = await resolveOpenAccountingPeriod(
      tx,
      input.cooperativeId,
      entryDate
    );

    const count = await tx.journalEntry.count({ where: { cooperativeId: input.cooperativeId } });
    const entryNumber = `JE-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const now = new Date();
    const postNow = Boolean(input.postImmediately);

    const entry = await tx.journalEntry.create({
      data: {
        cooperativeId: input.cooperativeId,
        branchId: input.branchId || null,
        financialYearId,
        accountingPeriodId,
        entryNumber,
        entryDate,
        description: input.description.trim(),
        referenceNumber: input.referenceNumber || null,
        idempotencyKey: input.idempotencyKey || null,
        sourceModule: input.sourceModule || 'FINANCE',
        sourceRecordId: input.sourceRecordId || null,
        status: postNow ? 'POSTED' : 'DRAFT',
        createdById: input.userId,
        approvedById: postNow ? input.userId : null,
        postedById: postNow ? input.userId : null,
        postedAt: postNow ? now : null,
        lines: {
          create: normalized.map((l) => ({
            accountId: l.accountId,
            departmentId: l.departmentId,
            debit: new Prisma.Decimal(l.debit),
            credit: new Prisma.Decimal(l.credit),
            description: l.description,
          })),
        },
      },
      include: { lines: { include: { account: true } } },
    });

    return { entry, duplicate: false };
  };

  const result = externalTx ? await run(externalTx) : await prisma.$transaction(run);

  if (!result.duplicate) {
    await recordAuditLog({
      userId: input.userId,
      cooperativeId: input.cooperativeId,
      module: 'FINANCE',
      action: result.entry.status === 'POSTED' ? 'POST' : 'CREATE',
      entity: 'JournalEntry',
      recordId: result.entry.id,
      details: `${result.entry.status} journal entry ${result.entry.entryNumber}: ${result.entry.description}`,
      newData: { entryNumber: result.entry.entryNumber, status: result.entry.status },
      ipAddress: input.ipAddress,
    });
  }

  return result;
};

/**
 * Generates standard Indian Cooperative Chart of Accounts template without fake transactions.
 */
export const initializeDefaultCoaForCoop = async (cooperativeId: string, userId: string) => {
  const existingCount = await prisma.chartOfAccount.count({ where: { cooperativeId } });
  if (existingCount > 0) {
    throw new FinanceDomainError('Chart of Accounts already initialized for this organization.', 400);
  }

  const template = [
    { code: '1001', name: 'Cash in Hand', category: 'ASSET', accountType: 'CASH', isSystem: true },
    { code: '1002', name: 'Cooperative Bank Account', category: 'ASSET', accountType: 'BANK', isSystem: true },
    { code: '1100', name: 'Accounts Receivable', category: 'ASSET', accountType: 'RECEIVABLE', isSystem: true },
    { code: '1200', name: 'Inventory Asset', category: 'ASSET', accountType: 'INVENTORY', isSystem: true },
    { code: '1250', name: 'Work in Progress (WIP)', category: 'ASSET', accountType: 'INVENTORY', isSystem: true },
    { code: '1500', name: 'Property, Plant & Equipment', category: 'ASSET', accountType: 'FIXED_ASSET', isSystem: false },
    { code: '2000', name: 'Accounts Payable', category: 'LIABILITY', accountType: 'PAYABLE', isSystem: true },
    { code: '2050', name: 'Goods Received Not Invoiced (GRNI)', category: 'LIABILITY', accountType: 'GRNI', isSystem: true },
    { code: '2100', name: 'GST Output / Input Payable', category: 'LIABILITY', accountType: 'TAX_PAYABLE', isSystem: true },
    { code: '3000', name: 'Member Share Capital', category: 'EQUITY', accountType: 'EQUITY', isSystem: true },
    { code: '3100', name: 'Retained Surplus / Reserves', category: 'EQUITY', accountType: 'EQUITY', isSystem: true },
    { code: '3200', name: 'Opening Balance & Inventory Equity', category: 'EQUITY', accountType: 'EQUITY', isSystem: true },
    { code: '4000', name: 'Sales & Cooperative Service Income', category: 'INCOME', accountType: 'REVENUE', isSystem: true },
    { code: '4100', name: 'Interest & Other Income', category: 'INCOME', accountType: 'REVENUE', isSystem: false },
    { code: '5000', name: 'Cost of Goods Sold (COGS)', category: 'EXPENSE', accountType: 'DIRECT_EXPENSE', isSystem: true },
    { code: '5100', name: 'Operating & Administrative Expenses', category: 'EXPENSE', accountType: 'OPERATING_EXPENSE', isSystem: true },
    { code: '5200', name: 'Inventory Adjustments & Write-Offs', category: 'EXPENSE', accountType: 'DIRECT_EXPENSE', isSystem: true },
    { code: '5300', name: 'Freight & Logistics Expense', category: 'EXPENSE', accountType: 'DIRECT_EXPENSE', isSystem: true },
  ];

  const created = await prisma.$transaction(async (tx) => {
    const accounts = [];
    for (const item of template) {
      const acc = await tx.chartOfAccount.create({
        data: { cooperativeId, ...item },
      });
      accounts.push(acc);
    }

    const byCode = new Map(accounts.map((a) => [a.code, a.id]));
    await tx.financialConfig.upsert({
      where: { cooperativeId },
      create: {
        cooperativeId,
        currency: 'INR',
        inventoryAssetAccountId: byCode.get('1200') || null,
        inventoryAdjustmentAccountId: byCode.get('5200') || null,
        openingInventoryAccountId: byCode.get('3200') || null,
        inventoryLossAccountId: byCode.get('5200') || null,
        cogsAccountId: byCode.get('5000') || null,
        apControlAccountId: byCode.get('2000') || null,
        arControlAccountId: byCode.get('1100') || null,
        cashAccountId: byCode.get('1001') || null,
        grniAccountId: byCode.get('2050') || null,
        wipAccountId: byCode.get('1250') || null,
        internalExpenseAccountId: byCode.get('5100') || null,
        salesRevenueAccountId: byCode.get('4000') || null,
        freightExpenseAccountId: byCode.get('5300') || null,
        taxPayableAccountId: byCode.get('2100') || null,
      },
      update: {
        inventoryAssetAccountId: byCode.get('1200') || null,
        inventoryAdjustmentAccountId: byCode.get('5200') || null,
        openingInventoryAccountId: byCode.get('3200') || null,
        inventoryLossAccountId: byCode.get('5200') || null,
        cogsAccountId: byCode.get('5000') || null,
        apControlAccountId: byCode.get('2000') || null,
        arControlAccountId: byCode.get('1100') || null,
        cashAccountId: byCode.get('1001') || null,
        grniAccountId: byCode.get('2050') || null,
        wipAccountId: byCode.get('1250') || null,
        internalExpenseAccountId: byCode.get('5100') || null,
        salesRevenueAccountId: byCode.get('4000') || null,
        freightExpenseAccountId: byCode.get('5300') || null,
        taxPayableAccountId: byCode.get('2100') || null,
      },
    });

    return accounts;
  });

  await recordAuditLog({
    userId,
    cooperativeId,
    module: 'FINANCE',
    action: 'INITIALIZE_COA',
    entity: 'ChartOfAccount',
    details: `Initialized standard cooperative Chart of Accounts (${created.length} accounts)`,
  });

  return created;
};

export const computeAccountBalancesFromPostedEntries = async (
  cooperativeId: string,
  filters?: { startDate?: Date; endDate?: Date; financialYearId?: string; branchId?: string; departmentId?: string }
) => {
  const entryWhere: any = {
    cooperativeId,
    status: 'POSTED',
  };
  if (filters?.financialYearId) entryWhere.financialYearId = filters.financialYearId;
  if (filters?.branchId) entryWhere.branchId = filters.branchId;
  if (filters?.startDate || filters?.endDate) {
    entryWhere.entryDate = {};
    if (filters.startDate) entryWhere.entryDate.gte = filters.startDate;
    if (filters.endDate) entryWhere.entryDate.lte = filters.endDate;
  }

  const lineWhere: any = { journalEntry: entryWhere };
  if (filters?.departmentId) lineWhere.departmentId = filters.departmentId;

  const [accounts, lines] = await Promise.all([
    prisma.chartOfAccount.findMany({
      where: { cooperativeId },
      orderBy: { code: 'asc' },
    }),
    prisma.journalEntryLine.findMany({
      where: lineWhere,
      select: { accountId: true, debit: true, credit: true },
    }),
  ]);

  const totals = new Map<string, { debitPaise: number; creditPaise: number }>();
  for (const l of lines) {
    const cur = totals.get(l.accountId) || { debitPaise: 0, creditPaise: 0 };
    cur.debitPaise += toPaise(l.debit);
    cur.creditPaise += toPaise(l.credit);
    totals.set(l.accountId, cur);
  }

  return accounts.map((acc) => {
    const t = totals.get(acc.id) || { debitPaise: 0, creditPaise: 0 };
    const isDebitNormal = acc.category === 'ASSET' || acc.category === 'EXPENSE';
    const netPaise = isDebitNormal ? t.debitPaise - t.creditPaise : t.creditPaise - t.debitPaise;
    return {
      ...acc,
      debitTotal: Number(fromPaise(t.debitPaise)),
      creditTotal: Number(fromPaise(t.creditPaise)),
      balance: Number(fromPaise(netPaise)),
      debitPaise: t.debitPaise,
      creditPaise: t.creditPaise,
      netPaise,
    };
  });
};
