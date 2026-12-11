import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Briefcase, FileText, RefreshCw, RotateCcw, ShoppingBag, Users } from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrencyINR } from '../../utils/formatters';
import { StatusBadge } from '../../components/erp/StatusBadge';

type SalesTab = 'dashboard' | 'crm' | 'quotations' | 'orders' | 'returns';

export default function SalesCrmWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [tab, setTab] = useState<SalesTab>('dashboard');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [leads, setLeads] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  const [leadForm, setLeadForm] = useState({ name: '', email: '', phone: '', estimatedValue: '' });
  const [soForm, setSoForm] = useState({ partyId: '', warehouseId: '', productId: '', quantity: '', unitPrice: '' });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [dash, crm, qt, so, ret, prod, wh]: any[] = await Promise.all([
        api.get('/erp/sales/dashboard'),
        api.get('/erp/sales/crm'),
        api.get('/erp/sales/quotations'),
        api.get('/erp/sales/orders'),
        api.get('/erp/sales/returns'),
        api.get('/erp/inventory/products'),
        api.get('/erp/inventory/warehouses'),
      ]);
      setDashboard(dash.data);
      setLeads(crm.data.leads || []);
      setCustomers(crm.data.customers || []);
      setQuotations(qt.data.quotations || []);
      setOrders(so.data.salesOrders || []);
      setReturns(ret.data.customerReturns || []);
      setProducts(prod.data.products || []);
      setWarehouses(wh.data.warehouses || []);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:sales.loadError'));
    }
  }, [t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runAction = async (fn: () => Promise<any>, msg: string) => {
    setError(null);
    setNotice(null);
    try {
      await fn();
      setNotice(msg);
      await loadAll();
    } catch (err: any) {
      setError(err.response?.data?.error || t('common:errors.generic'));
    }
  };

  const tabs: { id: SalesTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t('erp:sales.tabs.dashboard'), icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'crm', label: t('erp:sales.tabs.crm'), icon: <Users className="w-4 h-4" /> },
    { id: 'quotations', label: t('erp:sales.tabs.quotations'), icon: <FileText className="w-4 h-4" /> },
    { id: 'orders', label: t('erp:sales.tabs.orders'), icon: <Briefcase className="w-4 h-4" /> },
    { id: 'returns', label: t('erp:sales.tabs.returns'), icon: <RotateCcw className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:sales.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('erp:sales.subtitle')}</p>
        </div>
        <button onClick={loadAll} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium">
          <RefreshCw className="w-4 h-4" />
          {t('erp:common.refresh')}
        </button>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {notice && <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">{notice}</div>}

      <div className="flex gap-1.5 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${
              tab === item.id ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-b-2 border-indigo-600' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && dashboard && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: t('erp:sales.kpis.customers'), value: dashboard.kpis.activeCustomers },
            { label: t('erp:sales.kpis.openLeads'), value: dashboard.kpis.openLeads },
            { label: t('erp:sales.kpis.salesOrders'), value: dashboard.kpis.totalSalesOrders },
            { label: t('erp:sales.kpis.confirmedValue'), value: formatCurrencyINR(dashboard.kpis.confirmedOrderValue, i18n.language) },
          ].map((k, i) => (
            <div key={i} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 uppercase">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'crm' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/sales/leads', leadForm), t('erp:sales.leadCreated'));
              setLeadForm({ name: '', email: '', phone: '', estimatedValue: '' });
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2"
          >
            <input value={leadForm.name} onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })} placeholder="Lead Name" className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input value={leadForm.email} onChange={(e) => setLeadForm({ ...leadForm, email: e.target.value })} placeholder="Email" className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <input value={leadForm.phone} onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })} placeholder="Phone" className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <input type="number" value={leadForm.estimatedValue} onChange={(e) => setLeadForm({ ...leadForm, estimatedValue: e.target.value })} placeholder="Est. Value (₹)" className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:sales.addLead')}</button>
          </form>

          {leads.map((l) => (
            <div key={l.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-mono font-semibold mr-2">{l.leadNumber}</span>
                <span className="font-medium">{l.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={l.status} />
                {l.status !== 'CONVERTED' && (
                  <button onClick={() => runAction(() => api.post(`/erp/sales/leads/${l.id}/convert`), t('erp:sales.leadConverted'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium">
                    Convert to Customer
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'quotations' && (
        <div className="space-y-3">
          {quotations.map((q) => (
            <div key={q.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-mono font-semibold mr-2">{q.quoteNumber}</span>
                <span>{formatCurrencyINR(q.totalAmount, i18n.language)}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={q.status} />
                {q.status !== 'CONVERTED' && (
                  <button onClick={() => runAction(() => api.post(`/erp/sales/quotations/${q.id}/convert`), t('erp:sales.quoteConverted'))} className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs font-medium">
                    Convert to Sales Order
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () =>
                  api.post('/erp/sales/orders', {
                    partyId: soForm.partyId,
                    warehouseId: soForm.warehouseId,
                    lines: [{ productId: soForm.productId, quantity: soForm.quantity, unitPrice: soForm.unitPrice }],
                  }),
                t('erp:sales.soCreated')
              );
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2"
          >
            <select value={soForm.partyId} onChange={(e) => setSoForm({ ...soForm, partyId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:finance.selectParty')}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.name}</option>)}
            </select>
            <select value={soForm.warehouseId} onChange={(e) => setSoForm({ ...soForm, warehouseId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
            </select>
            <select value={soForm.productId} onChange={(e) => setSoForm({ ...soForm, productId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectProduct')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
            </select>
            <input type="number" step="0.01" value={soForm.quantity} onChange={(e) => setSoForm({ ...soForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input type="number" step="0.01" value={soForm.unitPrice} onChange={(e) => setSoForm({ ...soForm, unitPrice: e.target.value })} placeholder={t('erp:inventory.sellingPrice')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:sales.createSo')}</button>
          </form>

          {orders.map((so) => (
            <div key={so.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">
              <div>
                <span className="font-mono font-semibold mr-2">{so.soNumber}</span>
                <span>{formatCurrencyINR(so.totalAmount, i18n.language)}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={so.status} />
                {so.status === 'DRAFT' && (
                  <button onClick={() => runAction(() => api.post(`/erp/sales/orders/${so.id}/confirm`), t('erp:sales.soConfirmed'))} className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs font-medium">
                    Confirm & Reserve
                  </button>
                )}
                {so.status === 'CONFIRMED' && (
                  <button onClick={() => runAction(() => api.post(`/erp/sales/orders/${so.id}/dispatch`, { postToFinance: true }), t('erp:sales.soDispatched'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium">
                    Dispatch & Post COGS
                  </button>
                )}
                {so.status === 'FULFILLED' && (
                  <button onClick={() => runAction(() => api.post(`/erp/sales/orders/${so.id}/invoice`, {}), t('erp:sales.soInvoiced'))} className="px-2.5 py-1 rounded bg-slate-800 text-white text-xs font-medium">
                    Generate Customer Invoice
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'returns' && (
        <div className="space-y-3">
          {returns.length === 0 ? (
            <p className="text-sm text-slate-500">{t('erp:sales.emptyReturns')}</p>
          ) : (
            returns.map((r) => (
              <div key={r.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center text-sm">
                <span><span className="font-mono font-semibold mr-2">{r.rmaNumber}</span> {r.reason} ({r.disposition})</span>
                <StatusBadge status={r.status} />
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
