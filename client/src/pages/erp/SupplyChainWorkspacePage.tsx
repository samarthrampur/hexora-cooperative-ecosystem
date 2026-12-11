import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Activity, AlertTriangle, Play, RefreshCw, TrendingUp } from 'lucide-react';
import { api } from '../../services/api';
import { formatDateIN } from '../../utils/formatters';
import { StatusBadge } from '../../components/erp/StatusBadge';

export default function SupplyChainWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [tower, setTower] = useState<any>(null);
  const [forecasts, setForecasts] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fcForm, setFcForm] = useState({ productId: '', warehouseId: '', periodLabel: 'Next 30 Days', method: 'MOVING_AVERAGE' });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [ct, pl, prod, wh]: any[] = await Promise.all([
        api.get('/erp/supply-chain/control-tower'),
        api.get('/erp/supply-chain/planning'),
        api.get('/erp/inventory/products'),
        api.get('/erp/inventory/warehouses'),
      ]);
      setTower(ct.data);
      setForecasts(pl.data.forecasts || []);
      setRecommendations(pl.data.recommendations || []);
      setProducts(prod.data.products || []);
      setWarehouses(wh.data.warehouses || []);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:scm.loadError'));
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:scm.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {t('erp:scm.subtitle')} {tower?.generatedAt ? `• ${formatDateIN(tower.generatedAt, i18n.language)}` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => runAction(() => api.post('/erp/supply-chain/replenishment/run'), t('erp:scm.replenishmentRun'))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium"
          >
            <Play className="w-4 h-4" />
            {t('erp:scm.runReplenishment')}
          </button>
          <button onClick={loadAll} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium">
            <RefreshCw className="w-4 h-4" />
            {t('erp:common.refresh')}
          </button>
        </div>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {notice && <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">{notice}</div>}

      {tower && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: t('erp:scm.kpis.openPos'), value: tower.kpis.openPurchaseOrders },
            { label: t('erp:scm.kpis.availableStock'), value: tower.kpis.availableStock },
            { label: t('erp:scm.kpis.openSos'), value: tower.kpis.openSalesOrders },
            { label: t('erp:scm.kpis.pendingShipments'), value: tower.kpis.pendingShipments },
          ].map((k, i) => (
            <div key={i} className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 uppercase">{k.label}</p>
              <p className="mt-1.5 text-xl font-bold text-slate-900 dark:text-white">{k.value}</p>
            </div>
          ))}
        </div>
      )}

      {tower?.exceptions?.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 space-y-2">
          <h2 className="text-sm font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            {t('erp:scm.exceptionsTitle')}
          </h2>
          {tower.exceptions.map((ex: any, i: number) => (
            <div key={i} className="text-sm flex justify-between">
              <span>[{ex.module}] {ex.message}</span>
              <StatusBadge status={ex.severity} />
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-semibold flex items-center gap-1.5"><TrendingUp className="w-4 h-4 text-indigo-600" /> {t('erp:scm.demandPlanning')}</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/supply-chain/forecasts', fcForm), t('erp:scm.forecastCreated'));
            }}
            className="grid grid-cols-3 gap-2"
          >
            <select value={fcForm.productId} onChange={(e) => setFcForm({ ...fcForm, productId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectProduct')}</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.sku}</option>)}
            </select>
            <select value={fcForm.warehouseId} onChange={(e) => setFcForm({ ...fcForm, warehouseId: e.target.value })} className="px-2 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
            </select>
            <button type="submit" className="py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:scm.generateForecast')}</button>
          </form>
          {forecasts.map((f) => (
            <div key={f.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between text-sm">
              <span>{f.periodLabel} ({f.method})</span>
              <span className="font-semibold">{Number(f.forecastQty).toFixed(2)}</span>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-semibold flex items-center gap-1.5"><Activity className="w-4 h-4 text-emerald-600" /> {t('erp:scm.replenishment')}</h3>
          {recommendations.map((rec) => (
            <div key={rec.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
              <div>
                <div className="font-medium">Rec Qty: {Number(rec.recommendedQty).toFixed(2)}</div>
                <div className="text-xs text-slate-500">{rec.reason}</div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={rec.status} />
                {rec.status === 'OPEN' && (
                  <button
                    onClick={() => runAction(() => api.post(`/erp/supply-chain/replenishment/${rec.id}/convert-pr`), t('erp:scm.convertedToPr'))}
                    className="px-2 py-1 rounded bg-indigo-600 text-white text-xs font-medium"
                  >
                    Draft PR
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
