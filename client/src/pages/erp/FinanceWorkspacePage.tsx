import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BarChart3,
  BookOpen,
  Building2,
  Download,
  FileSpreadsheet,
  Landmark,
  Plus,
  RefreshCw,
  Settings,
  Wallet,
} from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrencyINR, formatDateIN } from '../../utils/formatters';
import { DataTable, DataTableColumn } from '../../components/erp/DataTable';
import { StatusBadge } from '../../components/erp/StatusBadge';

type FinanceTab = 'dashboard' | 'coa' | 'journals' | 'apar' | 'cash_budgets' | 'reports' | 'settings';

export default function FinanceWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [activeTab, setActiveTab] = useState<FinanceTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [parties, setParties] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [financialYears, setFinancialYears] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [reportType, setReportType] = useState('TRIAL_BALANCE');
  const [reportData, setReportData] = useState<any>(null);

  // Forms
  const [accForm, setAccForm] = useState({ code: '', name: '', category: 'EXPENSE', accountType: 'OPERATING_EXPENSE' });
  const [jeDesc, setJeDesc] = useState('');
  const [jeRef, setJeRef] = useState('');
  const [jePostNow, setJePostNow] = useState(true);
  const [jeLines, setJeLines] = useState<{ accountId: string; debit: string; credit: string }[]>([
    { accountId: '', debit: '', credit: '' },
    { accountId: '', debit: '', credit: '' },
  ]);
  const [partyForm, setPartyForm] = useState({ partyType: 'SUPPLIER', code: '', name: '', gstin: '' });
  const [invForm, setInvForm] = useState({
    partyId: '',
    invoiceType: 'PAYABLE',
    invoiceNumber: '',
    dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    subtotal: '',
    taxAmount: '0',
    accountId: '',
  });
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [bankForm, setBankForm] = useState({ accountName: '', accountType: 'BANK', bankName: '', glAccountId: '' });
  const [transferForm, setTransferForm] = useState({ fromBankAccountId: '', toBankAccountId: '', amount: '', description: '' });
  const [fyStartYear, setFyStartYear] = useState(String(new Date().getFullYear()));
  const [budgetForm, setBudgetForm] = useState({ financialYearId: '', accountId: '', name: '', plannedAmount: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, accRes, jeRes, partyRes, invRes, bankRes, budRes, fyRes, cfgRes]: any[] = await Promise.all([
        api.get('/erp/finance/dashboard'),
        api.get('/erp/finance/accounts'),
        api.get('/erp/finance/journal-entries'),
        api.get('/erp/finance/parties'),
        api.get('/erp/finance/invoices'),
        api.get('/erp/finance/bank-accounts'),
        api.get('/erp/finance/budgets'),
        api.get('/erp/finance/financial-years'),
        api.get('/erp/finance/config'),
      ]);
      setDashboard(dashRes.data);
      setAccounts(accRes.data.accounts || []);
      setJournals(jeRes.data.entries || []);
      setParties(partyRes.data.parties || []);
      setInvoices(invRes.data.invoices || []);
      setBankAccounts(bankRes.data.bankAccounts || []);
      setBudgets(budRes.data.budgets || []);
      setFinancialYears(fyRes.data.financialYears || []);
      setConfig(cfgRes.data.config || null);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:finance.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadReport = useCallback(async (type: string) => {
    try {
      const res: any = await api.get(`/erp/finance/reports?reportType=${type}`);
      setReportData(res.data);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:finance.loadError'));
    }
  }, [t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (activeTab === 'reports') loadReport(reportType);
  }, [activeTab, reportType, loadReport]);

  const runAction = async (fn: () => Promise<void>, successMsg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(successMsg);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.error || t('common:errors.generic'));
    }
  };

  const totalDebit = jeLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
  const totalCredit = jeLines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
  const isJeBalanced = totalDebit > 0 && Math.abs(totalDebit - totalCredit) < 0.005;

  const exportReportCsv = () => {
    if (!reportData?.rows) return;
    const headers = ['Code', 'Name', 'Category', 'Debit', 'Credit', 'Balance'];
    const lines = [
      headers.join(','),
      ...reportData.rows.map((r: any) =>
        [r.code || '', `"${r.name || r.party?.name || ''}"`, r.category || r.bucket || '', r.debitTotal ?? '', r.creditTotal ?? '', r.balance ?? r.outstanding ?? ''].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hexora_${reportType.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const coaColumns: DataTableColumn<any>[] = [
    { key: 'code', header: t('erp:finance.code'), sortable: true, render: (r: any) => <span className="font-mono font-semibold">{r.code}</span> },
    { key: 'name', header: t('erp:finance.accountName'), sortable: true, render: (r: any) => r.name },
    { key: 'category', header: t('erp:finance.category'), sortable: true, render: (r: any) => <StatusBadge status={r.category} /> },
    { key: 'debitTotal', header: t('erp:finance.debit'), className: 'text-right', render: (r: any) => formatCurrencyINR(r.debitTotal, i18n.language) },
    { key: 'creditTotal', header: t('erp:finance.credit'), className: 'text-right', render: (r: any) => formatCurrencyINR(r.creditTotal, i18n.language) },
    { key: 'balance', header: t('erp:finance.balance'), className: 'text-right', render: (r: any) => <span className="font-semibold">{formatCurrencyINR(r.balance, i18n.language)}</span> },
  ];

  const tabs: { id: FinanceTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t('erp:finance.tabs.dashboard'), icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'coa', label: t('erp:finance.tabs.coa'), icon: <BookOpen className="w-4 h-4" /> },
    { id: 'journals', label: t('erp:finance.tabs.journals'), icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'apar', label: t('erp:finance.tabs.apar'), icon: <Wallet className="w-4 h-4" /> },
    { id: 'cash_budgets', label: t('erp:finance.tabs.cashBudgets'), icon: <Landmark className="w-4 h-4" /> },
    { id: 'reports', label: t('erp:finance.tabs.reports'), icon: <Building2 className="w-4 h-4" /> },
    { id: 'settings', label: t('erp:finance.tabs.settings'), icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:finance.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('erp:finance.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length === 0 && !loading && (
            <button
              onClick={() => runAction(() => api.post('/erp/finance/accounts/initialize'), t('erp:finance.coaInitialized'))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              {t('erp:finance.initializeCoa')}
            </button>
          )}
          <button
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-4 h-4" />
            {t('erp:common.refresh')}
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-b-2 border-indigo-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && dashboard && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: t('erp:finance.kpis.totalIncome'), value: formatCurrencyINR(dashboard.kpis.totalIncome, i18n.language) },
              { label: t('erp:finance.kpis.totalExpenditure'), value: formatCurrencyINR(dashboard.kpis.totalExpenditure, i18n.language) },
              { label: t('erp:finance.kpis.netResult'), value: formatCurrencyINR(dashboard.kpis.netOperatingResult, i18n.language) },
              { label: t('erp:finance.kpis.cashAndBank'), value: formatCurrencyINR(dashboard.kpis.cashBalance + dashboard.kpis.bankBalance, i18n.language) },
              { label: t('erp:finance.kpis.totalAssets'), value: formatCurrencyINR(dashboard.kpis.totalAssets, i18n.language) },
              { label: t('erp:finance.kpis.totalLiabilities'), value: formatCurrencyINR(dashboard.kpis.totalLiabilities, i18n.language) },
              { label: t('erp:finance.kpis.accountsPayable'), value: formatCurrencyINR(dashboard.kpis.accountsPayable, i18n.language) },
              { label: t('erp:finance.kpis.accountsReceivable'), value: formatCurrencyINR(dashboard.kpis.accountsReceivable, i18n.language) },
            ].map((kpi, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">{kpi.label}</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">{t('erp:finance.recentJournals')}</h2>
            {dashboard.recentTransactions?.length === 0 ? (
              <p className="text-sm text-slate-500">{t('erp:finance.emptyJournals')}</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {dashboard.recentTransactions.map((je: any) => (
                  <div key={je.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 mr-2">{je.entryNumber}</span>
                      <span className="text-slate-800 dark:text-slate-200">{je.description}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">{formatDateIN(je.entryDate, i18n.language)}</span>
                      <StatusBadge status={je.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'coa' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/finance/accounts', accForm), t('erp:finance.accountCreated'));
              setAccForm({ code: '', name: '', category: 'EXPENSE', accountType: 'OPERATING_EXPENSE' });
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <input
              value={accForm.code}
              onChange={(e) => setAccForm({ ...accForm, code: e.target.value })}
              placeholder={t('erp:finance.code')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              required
            />
            <input
              value={accForm.name}
              onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
              placeholder={t('erp:finance.accountName')}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm sm:col-span-2"
              required
            />
            <select
              value={accForm.category}
              onChange={(e) => setAccForm({ ...accForm, category: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="ASSET">ASSET</option>
              <option value="LIABILITY">LIABILITY</option>
              <option value="EQUITY">EQUITY</option>
              <option value="INCOME">INCOME</option>
              <option value="EXPENSE">EXPENSE</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
              {t('erp:finance.addAccount')}
            </button>
          </form>

          <DataTable data={accounts} rowKey={(r: any) => r.id} columns={coaColumns} loading={loading} emptyMessage={t('erp:finance.emptyCoa')} />
        </div>
      )}

      {activeTab === 'journals' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () =>
                  api.post('/erp/finance/journal-entries', {
                    description: jeDesc,
                    referenceNumber: jeRef,
                    postImmediately: jePostNow,
                    lines: jeLines,
                  }),
                t('erp:finance.journalSaved')
              );
              setJeDesc('');
              setJeRef('');
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={jeDesc}
                onChange={(e) => setJeDesc(e.target.value)}
                placeholder={t('erp:finance.description')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm sm:col-span-2"
                required
              />
              <input
                value={jeRef}
                onChange={(e) => setJeRef(e.target.value)}
                placeholder={t('erp:finance.reference')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
              />
            </div>

            {jeLines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={line.accountId}
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx].accountId = e.target.value;
                    setJeLines(next);
                  }}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:col-span-2"
                  required
                >
                  <option value="">{t('erp:finance.selectAccount')}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={line.debit}
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx].debit = e.target.value;
                    if (Number(e.target.value) > 0) next[idx].credit = '';
                    setJeLines(next);
                  }}
                  placeholder={t('erp:finance.debit')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={line.credit}
                  onChange={(e) => {
                    const next = [...jeLines];
                    next[idx].credit = e.target.value;
                    if (Number(e.target.value) > 0) next[idx].debit = '';
                    setJeLines(next);
                  }}
                  placeholder={t('erp:finance.credit')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-3 text-sm">
                <button
                  type="button"
                  onClick={() => setJeLines([...jeLines, { accountId: '', debit: '', credit: '' }])}
                  className="text-indigo-600 dark:text-indigo-400 font-medium"
                >
                  + {t('erp:finance.addLine')}
                </button>
                <span className={isJeBalanced ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                  {t('erp:finance.debit')}: {formatCurrencyINR(totalDebit, i18n.language)} | {t('erp:finance.credit')}:{' '}
                  {formatCurrencyINR(totalCredit, i18n.language)}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={jePostNow} onChange={(e) => setJePostNow(e.target.checked)} />
                  {t('erp:finance.postImmediately')}
                </label>
                <button
                  type="submit"
                  disabled={!isJeBalanced}
                  className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
                >
                  {t('erp:finance.saveJournal')}
                </button>
              </div>
            </div>
          </form>

          <div className="space-y-3">
            {journals.map((je) => (
              <div key={je.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <div>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mr-2">{je.entryNumber}</span>
                    <span className="font-medium text-slate-900 dark:text-white">{je.description}</span>
                    <span className="ml-2 text-xs text-slate-500">{formatDateIN(je.entryDate, i18n.language)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={je.status} />
                    {je.status === 'POSTED' && !je.reversedEntryId && (
                      <button
                        onClick={() =>
                          runAction(
                            () => api.post(`/erp/finance/journal-entries/${je.id}/reverse`, { reason: 'Authorized reversal' }),
                            t('erp:finance.journalReversed')
                          )
                        }
                        className="px-2.5 py-1 rounded border border-rose-300 text-rose-600 text-xs font-medium hover:bg-rose-50"
                      >
                        {t('erp:finance.reverse')}
                      </button>
                    )}
                    {je.status === 'DRAFT' && (
                      <button
                        onClick={() =>
                          runAction(() => api.post(`/erp/finance/journal-entries/${je.id}/transition`, { action: 'POST' }), t('erp:finance.journalSaved'))
                        }
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium"
                      >
                        {t('erp:finance.post')}
                      </button>
                    )}
                  </div>
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  {je.lines?.map((l: any) => (
                    <div key={l.id} className="flex justify-between">
                      <span>
                        {l.account?.code} — {l.account?.name}
                      </span>
                      <span>
                        {Number(l.debit) > 0 ? `Dr ${formatCurrencyINR(l.debit, i18n.language)}` : `Cr ${formatCurrencyINR(l.credit, i18n.language)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'apar' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/finance/parties', partyForm), t('erp:finance.partyCreated'));
                setPartyForm({ partyType: 'SUPPLIER', code: '', name: '', gstin: '' });
              }}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.addParty')}</h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={partyForm.partyType}
                  onChange={(e) => setPartyForm({ ...partyForm, partyType: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="SUPPLIER">SUPPLIER</option>
                  <option value="CUSTOMER">CUSTOMER</option>
                </select>
                <input
                  value={partyForm.code}
                  onChange={(e) => setPartyForm({ ...partyForm, code: e.target.value })}
                  placeholder={t('erp:finance.code')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  required
                />
                <input
                  value={partyForm.name}
                  onChange={(e) => setPartyForm({ ...partyForm, name: e.target.value })}
                  placeholder={t('erp:finance.partyName')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  required
                />
                <input
                  value={partyForm.gstin}
                  onChange={(e) => setPartyForm({ ...partyForm, gstin: e.target.value })}
                  placeholder="GSTIN"
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                {t('erp:finance.saveParty')}
              </button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/finance/invoices', invForm), t('erp:finance.invoiceCreated'));
                setInvForm({ ...invForm, invoiceNumber: '', subtotal: '' });
              }}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.createInvoice')}</h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={invForm.invoiceType}
                  onChange={(e) => setInvForm({ ...invForm, invoiceType: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="PAYABLE">PAYABLE (AP)</option>
                  <option value="RECEIVABLE">RECEIVABLE (AR)</option>
                </select>
                <select
                  value={invForm.partyId}
                  onChange={(e) => setInvForm({ ...invForm, partyId: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  required
                >
                  <option value="">{t('erp:finance.selectParty')}</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name} ({p.partyType})
                    </option>
                  ))}
                </select>
                <input
                  value={invForm.invoiceNumber}
                  onChange={(e) => setInvForm({ ...invForm, invoiceNumber: e.target.value })}
                  placeholder={t('erp:finance.invoiceNumber')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  required
                />
                <input
                  type="number"
                  step="0.01"
                  value={invForm.subtotal}
                  onChange={(e) => setInvForm({ ...invForm, subtotal: e.target.value })}
                  placeholder={t('erp:finance.amount')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  required
                />
                <select
                  value={invForm.accountId}
                  onChange={(e) => setInvForm({ ...invForm, accountId: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  required
                >
                  <option value="">{t('erp:finance.selectAccount')}</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={invForm.dueDate}
                  onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  required
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                {t('erp:finance.postInvoice')}
              </button>
            </form>
          </div>

          <div className="space-y-2">
            {invoices.map((inv) => {
              const rem = Number(inv.totalAmount) - Number(inv.paidAmount);
              return (
                <div key={inv.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold">{inv.invoiceNumber}</span>
                      <StatusBadge status={inv.invoiceType} />
                      <StatusBadge status={inv.status} />
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      {inv.party?.name} | {t('erp:finance.dueDate')}: {formatDateIN(inv.dueDate, i18n.language)} | {t('erp:finance.total')}:{' '}
                      {formatCurrencyINR(inv.totalAmount, i18n.language)} | {t('erp:finance.outstanding')}: {formatCurrencyINR(rem, i18n.language)}
                    </p>
                  </div>
                  {rem > 0 && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        placeholder={String(rem)}
                        value={payAmounts[inv.id] || ''}
                        onChange={(e) => setPayAmounts({ ...payAmounts, [inv.id]: e.target.value })}
                        className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                      />
                      <button
                        onClick={() =>
                          runAction(
                            () =>
                              api.post(`/erp/finance/invoices/${inv.id}/payments`, {
                                amount: payAmounts[inv.id] || rem,
                              }),
                            t('erp:finance.paymentRecorded')
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium"
                      >
                        {t('erp:finance.recordPayment')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'cash_budgets' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.cashBankAccounts')}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/finance/bank-accounts', bankForm), t('erp:finance.bankCreated'));
                setBankForm({ accountName: '', accountType: 'BANK', bankName: '', glAccountId: '' });
              }}
              className="grid grid-cols-2 gap-2"
            >
              <input
                value={bankForm.accountName}
                onChange={(e) => setBankForm({ ...bankForm, accountName: e.target.value })}
                placeholder={t('erp:finance.accountName')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                required
              />
              <select
                value={bankForm.glAccountId}
                onChange={(e) => setBankForm({ ...bankForm, glAccountId: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                required
              >
                <option value="">{t('erp:finance.selectAccount')}</option>
                {accounts.filter((a) => a.category === 'ASSET').map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="col-span-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                {t('erp:finance.addBankAccount')}
              </button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {bankAccounts.map((b) => (
                <div key={b.id} className="py-2 flex justify-between text-sm">
                  <span>{b.accountName} ({b.accountType})</span>
                  <span className="font-semibold">{formatCurrencyINR(b.currentGlBalance, i18n.language)}</span>
                </div>
              ))}
            </div>

            {bankAccounts.length >= 2 && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(() => api.post('/erp/finance/bank-transfers', transferForm), t('erp:finance.transferComplete'));
                }}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2"
              >
                <select
                  value={transferForm.fromBankAccountId}
                  onChange={(e) => setTransferForm({ ...transferForm, fromBankAccountId: e.target.value })}
                  className="px-2 py-1.5 rounded border text-xs bg-white dark:bg-slate-900"
                  required
                >
                  <option value="">From</option>
                  {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.accountName}</option>)}
                </select>
                <select
                  value={transferForm.toBankAccountId}
                  onChange={(e) => setTransferForm({ ...transferForm, toBankAccountId: e.target.value })}
                  className="px-2 py-1.5 rounded border text-xs bg-white dark:bg-slate-900"
                  required
                >
                  <option value="">To</option>
                  {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.accountName}</option>)}
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder={t('erp:finance.amount')}
                  value={transferForm.amount}
                  onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })}
                  className="px-2 py-1.5 rounded border text-xs bg-transparent"
                  required
                />
                <button type="submit" className="col-span-3 py-1.5 rounded bg-slate-800 text-white text-xs font-medium">
                  {t('erp:finance.transferFunds')}
                </button>
              </form>
            )}
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.budgets')}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/finance/budgets', budgetForm), t('erp:finance.budgetCreated'));
              }}
              className="grid grid-cols-2 gap-2"
            >
              <select
                value={budgetForm.financialYearId}
                onChange={(e) => setBudgetForm({ ...budgetForm, financialYearId: e.target.value })}
                className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900"
                required
              >
                <option value="">{t('erp:finance.selectFy')}</option>
                {financialYears.map((fy) => <option key={fy.id} value={fy.id}>{fy.name}</option>)}
              </select>
              <select
                value={budgetForm.accountId}
                onChange={(e) => setBudgetForm({ ...budgetForm, accountId: e.target.value })}
                className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900"
                required
              >
                <option value="">{t('erp:finance.selectAccount')}</option>
                {accounts.filter((a) => a.category === 'EXPENSE').map((a) => (
                  <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                ))}
              </select>
              <input
                value={budgetForm.name}
                onChange={(e) => setBudgetForm({ ...budgetForm, name: e.target.value })}
                placeholder={t('erp:finance.budgetName')}
                className="px-3 py-2 rounded-lg border text-sm bg-transparent"
                required
              />
              <input
                type="number"
                step="0.01"
                value={budgetForm.plannedAmount}
                onChange={(e) => setBudgetForm({ ...budgetForm, plannedAmount: e.target.value })}
                placeholder={t('erp:finance.amount')}
                className="px-3 py-2 rounded-lg border text-sm bg-transparent"
                required
              />
              <button type="submit" className="col-span-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">
                {t('erp:finance.addBudget')}
              </button>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {budgets.map((b) => (
                <div key={b.id} className="py-2 flex justify-between text-sm">
                  <span>{b.name} ({b.account?.code})</span>
                  <span>
                    {formatCurrencyINR(b.actualAmount, i18n.language)} / {formatCurrencyINR(b.plannedAmountNum, i18n.language)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium"
            >
              <option value="TRIAL_BALANCE">Trial Balance</option>
              <option value="INCOME_STATEMENT">Income & Expenditure (P&L)</option>
              <option value="BALANCE_SHEET">Balance Sheet</option>
              <option value="AP_AGING">Accounts Payable Aging</option>
              <option value="AR_AGING">Accounts Receivable Aging</option>
            </select>
            <button
              onClick={exportReportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium"
            >
              <Download className="w-4 h-4" />
              {t('erp:finance.exportCsv')}
            </button>
          </div>

          {reportData && (
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              {reportData.totals && (
                <div className="flex flex-wrap gap-4 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  {Object.entries(reportData.totals).map(([k, v]) => (
                    <span key={k}>
                      {k}: {typeof v === 'number' ? formatCurrencyINR(v, i18n.language) : String(v)}
                    </span>
                  ))}
                </div>
              )}
              {Array.isArray(reportData.rows) && (
                <DataTable
                  data={reportData.rows}
                  rowKey={(r: any) => r.id || r.code || r.invoiceNumber || Math.random().toString()}
                  columns={[
                    { key: 'code', header: t('erp:finance.code'), render: (r: any) => r.code || r.invoiceNumber || '—' },
                    { key: 'name', header: t('erp:finance.accountName'), render: (r: any) => r.name || r.party?.name || '—' },
                    { key: 'debitTotal', header: t('erp:finance.debit'), render: (r: any) => r.debitTotal !== undefined ? formatCurrencyINR(r.debitTotal, i18n.language) : r.bucket || '—' },
                    { key: 'creditTotal', header: t('erp:finance.credit'), render: (r: any) => r.creditTotal !== undefined ? formatCurrencyINR(r.creditTotal, i18n.language) : formatCurrencyINR(r.outstanding || 0, i18n.language) },
                  ]}
                />
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.indianFyTitle')}</h3>
            <div className="flex gap-2">
              <input
                type="number"
                value={fyStartYear}
                onChange={(e) => setFyStartYear(e.target.value)}
                className="px-3 py-2 rounded-lg border text-sm bg-transparent w-32"
              />
              <button
                onClick={() =>
                  runAction(
                    () => api.post('/erp/finance/financial-years', { indianFyStartYear: Number(fyStartYear), isCurrent: true }),
                    t('erp:finance.fyCreated')
                  )
                }
                className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
              >
                {t('erp:finance.createIndianFy')}
              </button>
            </div>
            {financialYears.map((fy) => (
              <div key={fy.id} className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center text-sm font-semibold">
                  <span>{fy.name}</span>
                  <StatusBadge status={fy.status} />
                </div>
                <div className="grid grid-cols-3 gap-1.5 mt-2">
                  {fy.periods?.map((p: any) => (
                    <button
                      key={p.id}
                      onClick={() =>
                        runAction(
                          () => api.patch(`/erp/finance/periods/${p.id}/status`, { status: p.status === 'OPEN' ? 'CLOSED' : 'OPEN' }),
                          t('erp:finance.periodUpdated')
                        )
                      }
                      className={`px-2 py-1 rounded text-xs border ${
                        p.status === 'OPEN' ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500 bg-slate-100'
                      }`}
                    >
                      {p.name} ({p.status})
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold text-slate-900 dark:text-white">{t('erp:finance.indianConfigTitle')}</h3>
            <p className="text-xs text-slate-500">{t('erp:finance.gstDisclaimer')}</p>
            {config && (
              <div className="text-sm space-y-1.5">
                <div>Currency: <span className="font-semibold">{config.currency}</span></div>
                <div>GSTIN: <span className="font-mono">{config.gstin || 'Not configured'}</span></div>
                <div>Inventory Asset GL: <span className="font-mono">{config.inventoryAssetAccountId ? 'Configured' : 'Unmapped'}</span></div>
                <div>AP / AR Control GL: <span className="font-mono">{config.apControlAccountId && config.arControlAccountId ? 'Configured' : 'Unmapped'}</span></div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
