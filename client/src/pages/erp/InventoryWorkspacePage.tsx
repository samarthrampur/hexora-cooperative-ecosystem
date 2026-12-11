import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  ClipboardCheck,
  Package,
  Plus,
  RefreshCw,
  Warehouse as WarehouseIcon,
} from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrencyINR, formatDateIN } from '../../utils/formatters';
import { DataTable, DataTableColumn } from '../../components/erp/DataTable';
import { StatusBadge } from '../../components/erp/StatusBadge';

type InventoryTab = 'dashboard' | 'products' | 'balances' | 'movements' | 'transfers_res' | 'reconcile';

export default function InventoryWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [activeTab, setActiveTab] = useState<InventoryTab>('dashboard');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<any>(null);
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [uoms, setUoms] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [balances, setBalances] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [counts, setCounts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);

  // Forms
  const [catForm, setCatForm] = useState({ code: '', name: '' });
  const [prodForm, setProdForm] = useState({
    sku: '',
    name: '',
    categoryId: '',
    productType: 'TRADING_GOODS',
    baseUomId: '',
    purchasePrice: '',
    sellingPrice: '',
    reorderPoint: '10',
  });
  const [whForm, setWhForm] = useState({ code: '', name: '', location: '', managerName: '' });
  const [movForm, setMovForm] = useState({
    productId: '',
    warehouseId: '',
    movementType: 'RECEIPT',
    quantity: '',
    unitCost: '',
    referenceNumber: '',
    reason: '',
    postToFinance: false,
  });
  const [resForm, setResForm] = useState({ productId: '', warehouseId: '', quantity: '', sourceRef: '' });
  const [trfForm, setTrfForm] = useState({ sourceWarehouseId: '', destinationWarehouseId: '', productId: '', quantity: '' });
  const [cntForm, setCntForm] = useState({ warehouseId: '', productId: '', countedQty: '', reason: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [dash, prod, cat, uom, wh, bal, mov, resv, trf, cnt, bat]: any[] = await Promise.all([
        api.get('/erp/inventory/dashboard'),
        api.get('/erp/inventory/products'),
        api.get('/erp/inventory/categories'),
        api.get('/erp/inventory/uoms'),
        api.get('/erp/inventory/warehouses'),
        api.get('/erp/inventory/balances'),
        api.get('/erp/inventory/movements'),
        api.get('/erp/inventory/reservations'),
        api.get('/erp/inventory/transfers'),
        api.get('/erp/inventory/counts'),
        api.get('/erp/inventory/batches'),
      ]);
      setDashboard(dash.data);
      setProducts(prod.data.products || []);
      setCategories(cat.data.categories || []);
      setUoms(uom.data.uoms || []);
      setWarehouses(wh.data.warehouses || []);
      setBalances(bal.data.balances || []);
      setMovements(mov.data.movements || []);
      setReservations(resv.data.reservations || []);
      setTransfers(trf.data.transfers || []);
      setCounts(cnt.data.counts || []);
      setBatches(bat.data.batches || []);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:inventory.loadError'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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

  const balanceCols: DataTableColumn<any>[] = [
    { key: 'product', header: t('erp:inventory.product'), render: (r: any) => `${r.product?.sku} — ${r.product?.name}` },
    { key: 'warehouse', header: t('erp:inventory.warehouse'), render: (r: any) => `${r.warehouse?.code} (${r.warehouse?.name})` },
    { key: 'physicalQty', header: t('erp:inventory.physical'), className: 'text-right', render: (r: any) => Number(r.physicalQty).toFixed(2) },
    { key: 'reservedQty', header: t('erp:inventory.reserved'), className: 'text-right', render: (r: any) => Number(r.reservedQty).toFixed(2) },
    { key: 'availableQty', header: t('erp:inventory.available'), className: 'text-right', render: (r: any) => <span className="font-semibold text-emerald-600">{Number(r.availableQty).toFixed(2)}</span> },
    { key: 'inTransitQty', header: t('erp:inventory.inTransit'), className: 'text-right', render: (r: any) => Number(r.inTransitQty).toFixed(2) },
    { key: 'totalValue', header: t('erp:inventory.valuation'), className: 'text-right', render: (r: any) => formatCurrencyINR(r.totalValue, i18n.language) },
  ];

  const tabs: { id: InventoryTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: t('erp:inventory.tabs.dashboard'), icon: <Boxes className="w-4 h-4" /> },
    { id: 'products', label: t('erp:inventory.tabs.products'), icon: <Package className="w-4 h-4" /> },
    { id: 'balances', label: t('erp:inventory.tabs.balances'), icon: <WarehouseIcon className="w-4 h-4" /> },
    { id: 'movements', label: t('erp:inventory.tabs.movements'), icon: <ArrowLeftRight className="w-4 h-4" /> },
    { id: 'transfers_res', label: t('erp:inventory.tabs.transfersRes'), icon: <AlertTriangle className="w-4 h-4" /> },
    { id: 'reconcile', label: t('erp:inventory.tabs.reconcile'), icon: <ClipboardCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:inventory.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('erp:inventory.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {uoms.length === 0 && !loading && (
            <button
              onClick={() => runAction(() => api.post('/erp/inventory/uoms/initialize'), t('erp:inventory.uomsInitialized'))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
            >
              <Plus className="w-4 h-4" />
              {t('erp:inventory.initUoms')}
            </button>
          )}
          <button
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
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
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap ${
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
              { label: t('erp:inventory.kpis.activeProducts'), value: dashboard.kpis.totalActiveProducts },
              { label: t('erp:inventory.kpis.warehouses'), value: dashboard.kpis.totalWarehouses },
              { label: t('erp:inventory.kpis.totalValuation'), value: formatCurrencyINR(dashboard.kpis.totalValuation, i18n.language) },
              { label: t('erp:inventory.kpis.lowStock'), value: `${dashboard.kpis.lowStockCount} / ${dashboard.kpis.outOfStockCount}` },
            ].map((kpi, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-500 uppercase">{kpi.label}</p>
                <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{kpi.value}</p>
              </div>
            ))}
          </div>

          {dashboard.lowStockProducts?.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800">
              <h3 className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-2">{t('erp:inventory.reorderAlerts')}</h3>
              <div className="space-y-1 text-sm">
                {dashboard.lowStockProducts.map((p: any) => (
                  <div key={p.id} className="flex justify-between">
                    <span>
                      <span className="font-mono font-semibold mr-2">{p.sku}</span>
                      {p.name}
                    </span>
                    <span>
                      {t('erp:inventory.available')}: {p.availableQty} (<StatusBadge status={p.alertType} />)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'products' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/inventory/categories', catForm), t('erp:inventory.categoryCreated'));
                setCatForm({ code: '', name: '' });
              }}
              className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <h3 className="font-semibold text-sm">{t('erp:inventory.addCategory')}</h3>
              <input value={catForm.code} onChange={(e) => setCatForm({ ...catForm, code: e.target.value })} placeholder={t('erp:finance.code')} className="w-full px-3 py-2 rounded-lg border text-sm bg-transparent" required />
              <input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} placeholder={t('erp:inventory.categoryName')} className="w-full px-3 py-2 rounded-lg border text-sm bg-transparent" required />
              <button type="submit" className="w-full py-2 rounded-lg bg-slate-800 text-white text-sm font-medium">{t('erp:inventory.saveCategory')}</button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/inventory/products', prodForm), t('erp:inventory.productCreated'));
                setProdForm({ ...prodForm, sku: '', name: '', purchasePrice: '', sellingPrice: '' });
              }}
              className="lg:col-span-2 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2"
            >
              <h3 className="sm:col-span-3 font-semibold text-sm">{t('erp:inventory.addProduct')}</h3>
              <input value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} placeholder="SKU" className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
              <input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} placeholder={t('erp:inventory.productName')} className="px-3 py-2 rounded-lg border text-sm bg-transparent sm:col-span-2" required />
              <select value={prodForm.productType} onChange={(e) => setProdForm({ ...prodForm, productType: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900">
                <option value="TRADING_GOODS">TRADING_GOODS</option>
                <option value="RAW_MATERIAL">RAW_MATERIAL</option>
                <option value="FINISHED_GOODS">FINISHED_GOODS</option>
                <option value="CONSUMABLES">CONSUMABLES</option>
                <option value="SERVICE">SERVICE</option>
              </select>
              <select value={prodForm.baseUomId} onChange={(e) => setProdForm({ ...prodForm, baseUomId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectUom')}</option>
                {uoms.map((u) => <option key={u.id} value={u.id}>{u.code} ({u.symbol})</option>)}
              </select>
              <select value={prodForm.categoryId} onChange={(e) => setProdForm({ ...prodForm, categoryId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900">
                <option value="">{t('erp:inventory.selectCategory')}</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <input type="number" step="0.01" value={prodForm.purchasePrice} onChange={(e) => setProdForm({ ...prodForm, purchasePrice: e.target.value })} placeholder={t('erp:inventory.purchasePrice')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
              <input type="number" step="0.01" value={prodForm.sellingPrice} onChange={(e) => setProdForm({ ...prodForm, sellingPrice: e.target.value })} placeholder={t('erp:inventory.sellingPrice')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
              <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.saveProduct')}</button>
            </form>
          </div>

          <DataTable
            data={products}
            rowKey={(r: any) => r.id}
            loading={loading}
            columns={[
              { key: 'sku', header: 'SKU', render: (r: any) => <span className="font-mono font-semibold">{r.sku}</span> },
              { key: 'name', header: t('erp:inventory.productName'), render: (r: any) => r.name },
              { key: 'productType', header: t('erp:finance.category'), render: (r: any) => <StatusBadge status={r.productType} /> },
              { key: 'baseUom', header: 'UoM', render: (r: any) => r.baseUom?.symbol },
              { key: 'purchasePrice', header: t('erp:inventory.purchasePrice'), render: (r: any) => formatCurrencyINR(r.purchasePrice, i18n.language) },
            ]}
          />
        </div>
      )}

      {activeTab === 'balances' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/inventory/warehouses', whForm), t('erp:inventory.warehouseCreated'));
              setWhForm({ code: '', name: '', location: '', managerName: '' });
            }}
            className="grid grid-cols-1 sm:grid-cols-5 gap-2 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <input value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} placeholder={t('erp:finance.code')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder={t('erp:inventory.warehouseName')} className="px-3 py-2 rounded-lg border text-sm bg-transparent sm:col-span-2" required />
            <input value={whForm.location} onChange={(e) => setWhForm({ ...whForm, location: e.target.value })} placeholder={t('erp:inventory.location')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.addWarehouse')}</button>
          </form>

          <DataTable data={balances} rowKey={(r: any) => r.id} columns={balanceCols} loading={loading} emptyMessage={t('erp:inventory.emptyBalances')} />
        </div>
      )}

      {activeTab === 'movements' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/inventory/movements', movForm), t('erp:inventory.movementRecorded'));
              setMovForm({ ...movForm, quantity: '', unitCost: '', referenceNumber: '', reason: '' });
            }}
            className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3"
          >
            <select value={movForm.productId} onChange={(e) => setMovForm({ ...movForm, productId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectProduct')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
            </select>
            <select value={movForm.warehouseId} onChange={(e) => setMovForm({ ...movForm, warehouseId: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
            </select>
            <select value={movForm.movementType} onChange={(e) => setMovForm({ ...movForm, movementType: e.target.value })} className="px-3 py-2 rounded-lg border text-sm bg-white dark:bg-slate-900">
              <option value="OPENING">OPENING</option>
              <option value="RECEIPT">RECEIPT</option>
              <option value="ISSUE">ISSUE</option>
              <option value="DAMAGE">DAMAGE</option>
              <option value="WRITE_OFF">WRITE_OFF</option>
            </select>
            <input type="number" step="0.01" value={movForm.quantity} onChange={(e) => setMovForm({ ...movForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
            <input type="number" step="0.01" value={movForm.unitCost} onChange={(e) => setMovForm({ ...movForm, unitCost: e.target.value })} placeholder={t('erp:inventory.unitCost')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <input value={movForm.referenceNumber} onChange={(e) => setMovForm({ ...movForm, referenceNumber: e.target.value })} placeholder={t('erp:finance.reference')} className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={movForm.postToFinance} onChange={(e) => setMovForm({ ...movForm, postToFinance: e.target.checked })} />
              {t('erp:inventory.postToFinance')}
            </label>
            <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.recordMovement')}</button>
          </form>

          <DataTable
            data={movements}
            rowKey={(r: any) => r.id}
            columns={[
              { key: 'movementDate', header: t('erp:common.date'), render: (r: any) => formatDateIN(r.movementDate, i18n.language) },
              { key: 'movementType', header: t('erp:finance.category'), render: (r: any) => <StatusBadge status={r.movementType} /> },
              { key: 'product', header: t('erp:inventory.product'), render: (r: any) => `${r.product?.sku} — ${r.product?.name}` },
              { key: 'warehouse', header: t('erp:inventory.warehouse'), render: (r: any) => r.warehouse?.code },
              { key: 'quantity', header: t('erp:inventory.quantity'), className: 'text-right', render: (r: any) => Number(r.quantity).toFixed(2) },
              { key: 'totalCost', header: t('erp:inventory.valuation'), className: 'text-right', render: (r: any) => formatCurrencyINR(r.totalCost, i18n.language) },
            ]}
          />
        </div>
      )}

      {activeTab === 'transfers_res' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold">{t('erp:inventory.reservations')}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/inventory/reservations', resForm), t('erp:inventory.reservationCreated'));
              }}
              className="grid grid-cols-2 gap-2"
            >
              <select value={resForm.productId} onChange={(e) => setResForm({ ...resForm, productId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectProduct')}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
              </select>
              <select value={resForm.warehouseId} onChange={(e) => setResForm({ ...resForm, warehouseId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectWarehouse')}</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
              </select>
              <input type="number" step="0.01" value={resForm.quantity} onChange={(e) => setResForm({ ...resForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-2 py-1.5 rounded border text-sm bg-transparent" required />
              <button type="submit" className="py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.reserveStock')}</button>
            </form>
            {reservations.map((r) => (
              <div key={r.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
                <span>{r.product?.sku} @ {r.warehouse?.code} ({Number(r.quantity).toFixed(2)})</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={r.status} />
                  {(r.status === 'ACTIVE' || r.status === 'PARTIAL') && (
                    <button onClick={() => runAction(() => api.post(`/erp/inventory/reservations/${r.id}/release`, {}), t('erp:inventory.reservationReleased'))} className="text-xs text-indigo-600 font-medium">
                      {t('erp:inventory.release')}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold">{t('erp:inventory.transfers')}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/inventory/transfers', trfForm), t('erp:inventory.transferCreated'));
              }}
              className="grid grid-cols-2 gap-2"
            >
              <select value={trfForm.sourceWarehouseId} onChange={(e) => setTrfForm({ ...trfForm, sourceWarehouseId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">From Warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
              </select>
              <select value={trfForm.destinationWarehouseId} onChange={(e) => setTrfForm({ ...trfForm, destinationWarehouseId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">To Warehouse</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
              </select>
              <select value={trfForm.productId} onChange={(e) => setTrfForm({ ...trfForm, productId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectProduct')}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
              </select>
              <input type="number" step="0.01" value={trfForm.quantity} onChange={(e) => setTrfForm({ ...trfForm, quantity: e.target.value })} placeholder={t('erp:inventory.quantity')} className="px-2 py-1.5 rounded border text-sm bg-transparent" required />
              <button type="submit" className="col-span-2 py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.createTransfer')}</button>
            </form>
            {transfers.map((tr) => (
              <div key={tr.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
                <span>{tr.transferNumber}: {tr.sourceWarehouse?.code} → {tr.destinationWarehouse?.code} ({Number(tr.quantity).toFixed(2)})</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={tr.status} />
                  {(tr.status === 'REQUESTED' || tr.status === 'APPROVED') && (
                    <button onClick={() => runAction(() => api.post(`/erp/inventory/transfers/${tr.id}/advance`, { action: 'DISPATCH' }), t('erp:inventory.transferDispatched'))} className="text-xs text-indigo-600 font-medium">
                      Dispatch
                    </button>
                  )}
                  {tr.status === 'IN_TRANSIT' && (
                    <button onClick={() => runAction(() => api.post(`/erp/inventory/transfers/${tr.id}/advance`, { action: 'RECEIVE' }), t('erp:inventory.transferReceived'))} className="text-xs text-emerald-600 font-medium">
                      Receive
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'reconcile' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold">{t('erp:inventory.stockCounts')}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(() => api.post('/erp/inventory/counts', cntForm), t('erp:inventory.countRecorded'));
              }}
              className="grid grid-cols-3 gap-2"
            >
              <select value={cntForm.warehouseId} onChange={(e) => setCntForm({ ...cntForm, warehouseId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectWarehouse')}</option>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
              </select>
              <select value={cntForm.productId} onChange={(e) => setCntForm({ ...cntForm, productId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
                <option value="">{t('erp:inventory.selectProduct')}</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
              </select>
              <input type="number" step="0.01" value={cntForm.countedQty} onChange={(e) => setCntForm({ ...cntForm, countedQty: e.target.value })} placeholder={t('erp:inventory.countedQty')} className="px-2 py-1.5 rounded border text-sm bg-transparent" required />
              <button type="submit" className="col-span-3 py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:inventory.submitCount')}</button>
            </form>
            {counts.map((c) => (
              <div key={c.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
                <span>{c.countNumber}: {c.product?.sku} (Diff: {Number(c.discrepancyQty).toFixed(2)})</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={c.status} />
                  {c.status === 'PENDING_APPROVAL' && (
                    <button onClick={() => runAction(() => api.post(`/erp/inventory/counts/${c.id}/review`, { decision: 'APPROVED' }), t('erp:inventory.countApproved'))} className="text-xs text-emerald-600 font-medium">
                      Approve
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="font-semibold">{t('erp:inventory.batches')}</h3>
            {batches.length === 0 ? (
              <p className="text-sm text-slate-500">{t('erp:inventory.emptyBatches')}</p>
            ) : (
              batches.map((b) => (
                <div key={b.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
                  <span>{b.batchNumber} — {b.product?.sku} ({Number(b.quantity).toFixed(2)})</span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={b.status} />
                    {b.status === 'ACTIVE' && (
                      <button onClick={() => runAction(() => api.patch(`/erp/inventory/batches/${b.id}/status`, { status: 'QUARANTINED' }), t('erp:inventory.batchUpdated'))} className="text-xs text-rose-600 font-medium">
                        Quarantine
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
