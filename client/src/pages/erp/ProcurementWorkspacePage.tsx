import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList, FileCheck, PackageCheck, RefreshCw, ShoppingCart, Truck, Users } from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrencyINR, formatDateIN } from '../../utils/formatters';
import { StatusBadge } from '../../components/erp/StatusBadge';

type ProcTab = 'dashboard' | 'suppliers' | 'requisitions' | 'rfqs' | 'orders' | 'grn_qc' | 'matching_returns';

export default function ProcurementWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [tab, setTab] = useState<ProcTab>('dashboard');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [performance, setPerformance] = useState<any[]>([]);
  const [requisitions, setRequisitions] = useState<any[]>([]);
  const [rfqs, setRfqs] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [grns, setGrns] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [returns, setReturns] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);

  const [prForm, setPrForm] = useState({ warehouseId: '', productId: '', quantity: '', estimatedCost: '', justification: '' });
  const [rfqForm, setRfqForm] = useState({ title: '', requisitionId: '' });
  const [poForm, setPoForm] = useState({ partyId: '', warehouseId: '', productId: '', quantity: '', unitPrice: '' });
  const [matchForm, setMatchForm] = useState({ purchaseOrderId: '', invoiceNumber: '', invoiceAmount: '' });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [dash, sup, pr, rfq, po, grn, mat, ret, prod, wh]: any[] = await Promise.all([
        api.get('/erp/procurement/dashboard'),
        api.get('/erp/procurement/suppliers'),
        api.get('/erp/procurement/requisitions'),
        api.get('/erp/procurement/rfqs'),
        api.get('/erp/procurement/purchase-orders'),
        api.get('/erp/procurement/goods-receipts'),
        api.get('/erp/procurement/invoice-matches'),
        api.get('/erp/procurement/returns'),
        api.get('/erp/inventory/products'),
        api.get('/erp/inventory/warehouses'),
      ]);
      setDashboard(dash.data);
      setSuppliers(sup.data.suppliers || []);
      setPerformance(sup.data.performance || []);
      setRequisitions(pr.data.requisitions || []);
      setRfqs(rfq.data.rfqs || []);
      setOrders(po.data.purchaseOrders || []);
      setGrns(grn.data.goodsReceipts || []);
      setInspections(grn.data.inspections || []);
      setMatches(mat.data.matches || []);
      setReturns(ret.data.supplierReturns || []);
      setProducts(prod.data.products || []);
      setWarehouses(wh.data.warehouses || []);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:procurement.loadError'));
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

  const tabs: { id: ProcTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t('erp:procurement.tabs.dashboard'), icon: <ShoppingCart className="w-4 h-4" /> },
    { id: 'suppliers', label: t('erp:procurement.tabs.suppliers'), icon: <Users className="w-4 h-4" /> },
    { id: 'requisitions', label: t('erp:procurement.tabs.requisitions'), icon: <ClipboardList className="w-4 h-4" /> },
    { id: 'rfqs', label: t('erp:procurement.tabs.rfqs'), icon: <FileCheck className="w-4 h-4" /> },
    { id: 'orders', label: t('erp:procurement.tabs.orders'), icon: <Truck className="w-4 h-4" /> },
    { id: 'grn_qc', label: t('erp:procurement.tabs.grnQc'), icon: <PackageCheck className="w-4 h-4" /> },
    { id: 'matching_returns', label: t('erp:procurement.tabs.matchingReturns'), icon: <FileCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:procurement.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('erp:procurement.subtitle')}</p>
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
            { label: t('erp:procurement.kpis.openPos'), value: dashboard.kpis.openPurchaseOrders },
            { label: t('erp:procurement.kpis.pendingReqs'), value: dashboard.kpis.pendingRequisitionApprovals },
            { label: t('erp:procurement.kpis.pendingQc'), value: dashboard.kpis.pendingQualityInspections },
            { label: t('erp:procurement.kpis.expenditure'), value: formatCurrencyINR(dashboard.kpis.purchaseExpenditure, i18n.language) },
          ].map((k, i) => (
            <div key={i} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 uppercase">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="space-y-3">
          {performance.map((s) => (
            <div key={s.partyId} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">
              <div>
                <span className="font-mono font-semibold mr-2">{s.code}</span>
                <span className="font-medium">{s.name}</span>
              </div>
              <div className="flex items-center gap-3 text-sm">
                <span>Orders: {s.totalOrders}</span>
                <span>Quality Acceptance: {s.qualityAcceptanceRate !== null ? `${s.qualityAcceptanceRate}%` : 'Insufficient data'}</span>
                <StatusBadge status={s.status} />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'requisitions' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                () =>
                  api.post('/erp/procurement/requisitions', {
                    warehouseId: prForm.warehouseId,
                    justification: prForm.justification,
                    lines: [{ productId: prForm.productId, quantity: prForm.quantity, estimatedCost: prForm.estimatedCost }],
                  }),
                t('erp:procurement.prCreated')
              );
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-5 gap-2"
          >
            <select value={prForm.warehouseId} onChange={(e) => setPrForm({ ...prForm, warehouseId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
            <select value={prForm.productId} onChange={(e) => setPrForm({ ...prForm, productId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectProduct')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
            <input type="number" step="0.01" value={prForm.quantity} onChange={(e) => setPrForm({ ...prForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input value={prForm.justification} onChange={(e) => setPrForm({ ...prForm, justification: e.target.value })} placeholder={t('erp:finance.description')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:procurement.createPr')}</button>
          </form>

          {requisitions.map((r) => (
            <div key={r.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-mono font-semibold mr-2">{r.reqNumber}</span>
                <span className="text-sm text-slate-600 dark:text-slate-400">{r.justification || '—'}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={r.status} />
                {(r.status === 'SUBMITTED' || r.status === 'DRAFT') && (
                  <button onClick={() => runAction(() => api.post(`/erp/procurement/requisitions/${r.id}/review`, { decision: 'APPROVED' }), t('erp:procurement.prApproved'))} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium">
                    Approve
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'rfqs' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/procurement/rfqs', rfqForm), t('erp:procurement.rfqCreated'));
              setRfqForm({ title: '', requisitionId: '' });
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input value={rfqForm.title} onChange={(e) => setRfqForm({ ...rfqForm, title: e.target.value })} placeholder="RFQ Title" className="flex-1 px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:procurement.createRfq')}</button>
          </form>
          {rfqs.map((q) => (
            <div key={q.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-mono font-semibold mr-2">{q.rfqNumber}</span>
                <span>{q.title}</span>
              </div>
              <StatusBadge status={q.status} />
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
                  api.post('/erp/procurement/purchase-orders', {
                    partyId: poForm.partyId,
                    warehouseId: poForm.warehouseId,
                    lines: [{ productId: poForm.productId, quantity: poForm.quantity, unitPrice: poForm.unitPrice }],
                  }),
                t('erp:procurement.poCreated')
              );
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-6 gap-2"
          >
            <select value={poForm.partyId} onChange={(e) => setPoForm({ ...poForm, partyId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:finance.selectParty')}</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </select>
            <select value={poForm.warehouseId} onChange={(e) => setPoForm({ ...poForm, warehouseId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
            </select>
            <select value={poForm.productId} onChange={(e) => setPoForm({ ...poForm, productId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectProduct')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
            </select>
            <input type="number" step="0.01" value={poForm.quantity} onChange={(e) => setPoForm({ ...poForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input type="number" step="0.01" value={poForm.unitPrice} onChange={(e) => setPoForm({ ...poForm, unitPrice: e.target.value })} placeholder={t('erp:inventory.unitCost')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:procurement.createPo')}</button>
          </form>

          {orders.map((po) => (
            <div key={po.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap justify-between items-center gap-3">
              <div>
                <span className="font-mono font-semibold mr-2">{po.poNumber}</span>
                <span className="text-sm font-medium">{formatCurrencyINR(po.totalAmount, i18n.language)}</span>
                <span className="ml-2 text-xs text-slate-500">{formatDateIN(po.orderDate, i18n.language)}</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={po.status} />
                {po.status === 'APPROVED' && (
                  <button onClick={() => runAction(() => api.post(`/erp/procurement/purchase-orders/${po.id}/issue`), t('erp:procurement.poIssued'))} className="px-2.5 py-1 rounded bg-indigo-600 text-white text-xs font-medium">
                    Issue PO
                  </button>
                )}
                {(po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') && po.lines?.[0] && (
                  <button
                    onClick={() =>
                      runAction(
                        () =>
                          api.post('/erp/procurement/goods-receipts', {
                            purchaseOrderId: po.id,
                            lines: po.lines.map((l: any) => ({ poLineId: l.id, productId: l.productId, receivedQty: Number(l.orderedQty) - Number(l.receivedQty) })),
                          }),
                        t('erp:procurement.grnCreated')
                      )
                    }
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium"
                  >
                    Record GRN
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'grn_qc' && (
        <div className="space-y-4">
          <h3 className="font-semibold">{t('erp:procurement.inspections')}</h3>
          {inspections.map((insp) => (
            <div key={insp.id} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div>
                <span className="font-mono font-semibold mr-2">{insp.inspectionNumber}</span>
                <span className="text-sm">Qty: {Number(insp.inspectedQty).toFixed(2)} (Acc: {Number(insp.acceptedQty).toFixed(2)} / Rej: {Number(insp.rejectedQty).toFixed(2)})</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={insp.status} />
                {insp.status === 'PENDING' && (
                  <button
                    onClick={() =>
                      runAction(
                        () => api.post(`/erp/procurement/inspections/${insp.id}/complete`, { acceptedQty: insp.inspectedQty, rejectedQty: 0, postToFinance: true }),
                        t('erp:procurement.qcCompleted')
                      )
                    }
                    className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-medium"
                  >
                    Accept All & Post GRNI
                  </button>
                )}
              </div>
            </div>
          ))}
          <h3 className="font-semibold pt-2">{t('erp:procurement.grns')}</h3>
          {grns.map((g) => (
            <div key={g.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between text-sm">
              <span className="font-mono font-semibold">{g.grnNumber}</span>
              <StatusBadge status={g.status} />
            </div>
          ))}
        </div>
      )}

      {tab === 'matching_returns' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/procurement/invoice-matches', matchForm), t('erp:procurement.invoiceMatched'));
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <select value={matchForm.purchaseOrderId} onChange={(e) => setMatchForm({ ...matchForm, purchaseOrderId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">Select PO</option>
              {orders.map((po) => <option key={po.id} value={po.id}>{po.poNumber}</option>)}
            </select>
            <input value={matchForm.invoiceNumber} onChange={(e) => setMatchForm({ ...matchForm, invoiceNumber: e.target.value })} placeholder={t('erp:finance.invoiceNumber')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input type="number" step="0.01" value={matchForm.invoiceAmount} onChange={(e) => setMatchForm({ ...matchForm, invoiceAmount: e.target.value })} placeholder={t('erp:finance.amount')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:procurement.matchInvoice')}</button>
          </form>

          {matches.map((m) => (
            <div key={m.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between text-sm">
              <span><span className="font-mono font-semibold mr-2">{m.matchNumber}</span> {formatCurrencyINR(m.invoiceAmount, i18n.language)}</span>
              <StatusBadge status={m.status} />
            </div>
          ))}

          {returns.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="font-semibold text-sm">{t('erp:procurement.returns')}</h3>
              {returns.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between text-sm">
                  <span>{r.returnNumber} — {r.reason}</span>
                  <StatusBadge status={r.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
