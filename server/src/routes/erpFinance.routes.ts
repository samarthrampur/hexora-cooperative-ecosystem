import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  createBankAccount,
  createBudget,
  createChartOfAccount,
  createFinancialYear,
  createInvoice,
  createJournalEntry,
  createParty,
  deleteChartOfAccount,
  getBankAccounts,
  getBudgets,
  getChartOfAccounts,
  getFinanceDashboard,
  getFinancialConfig,
  getFinancialReports,
  getFinancialYears,
  getInvoices,
  getJournalEntries,
  getParties,
  initializeCoa,
  recordInvoicePayment,
  reverseJournalEntry,
  toggleAccountingPeriodStatus,
  transferFunds,
  transitionJournalEntry,
  updateFinancialConfig,
} from '../controllers/erpFinance.controller';

const router = Router();
router.use(authenticate, requireWorkspace('ERP'));

// Dashboard
router.get('/dashboard', requireErpPermission('FINANCE', 'VIEW'), getFinanceDashboard);

// Chart of Accounts
router.get('/accounts', requireErpPermission('FINANCE', 'VIEW'), getChartOfAccounts);
router.post('/accounts/initialize', requireErpPermission('FINANCE', 'CONFIGURE'), initializeCoa);
router.post('/accounts', requireErpPermission('FINANCE', 'CREATE'), createChartOfAccount);
router.delete('/accounts/:id', requireErpPermission('FINANCE', 'CONFIGURE'), deleteChartOfAccount);

// Financial Years & Accounting Periods
router.get('/financial-years', requireErpPermission('FINANCE', 'VIEW'), getFinancialYears);
router.post('/financial-years', requireErpPermission('FINANCE', 'CONFIGURE'), createFinancialYear);
router.patch('/periods/:id/status', requireErpPermission('FINANCE', 'CONFIGURE'), toggleAccountingPeriodStatus);

// General Ledger & Journal Entries
router.get('/journal-entries', requireErpPermission('FINANCE', 'VIEW'), getJournalEntries);
router.post('/journal-entries', requireErpPermission('FINANCE', 'CREATE'), createJournalEntry);
router.post('/journal-entries/:id/transition', requireErpPermission('FINANCE', 'APPROVE'), transitionJournalEntry);
router.post('/journal-entries/:id/reverse', requireErpPermission('FINANCE', 'REVERSE'), reverseJournalEntry);

// AP & AR Parties, Invoices, Payments
router.get('/parties', requireErpPermission('FINANCE', 'VIEW'), getParties);
router.post('/parties', requireErpPermission('FINANCE', 'CREATE'), createParty);
router.get('/invoices', requireErpPermission('FINANCE', 'VIEW'), getInvoices);
router.post('/invoices', requireErpPermission('FINANCE', 'CREATE'), createInvoice);
router.post('/invoices/:invoiceId/payments', requireErpPermission('FINANCE', 'POST'), recordInvoicePayment);

// Cash & Bank
router.get('/bank-accounts', requireErpPermission('FINANCE', 'VIEW'), getBankAccounts);
router.post('/bank-accounts', requireErpPermission('FINANCE', 'CREATE'), createBankAccount);
router.post('/bank-transfers', requireErpPermission('FINANCE', 'POST'), transferFunds);

// Budgets & Config
router.get('/budgets', requireErpPermission('FINANCE', 'VIEW'), getBudgets);
router.post('/budgets', requireErpPermission('FINANCE', 'CREATE'), createBudget);
router.get('/config', requireErpPermission('FINANCE', 'VIEW'), getFinancialConfig);
router.put('/config', requireErpPermission('FINANCE', 'CONFIGURE'), updateFinancialConfig);

// Financial Reports
router.get('/reports', requireErpPermission('REPORTS', 'VIEW'), getFinancialReports);

export default router;
