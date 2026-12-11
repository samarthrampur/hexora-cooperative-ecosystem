import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, RefreshCw, Truck } from 'lucide-react';
import { api } from '../../services/api';
import { formatCurrencyINR } from '../../utils/formatters';
import { StatusBadge } from '../../components/erp/StatusBadge';

export default function LogisticsWorkspacePage() {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [transporters, setTransporters] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [trpForm, setTrpForm] = useState({ code: '', name: '', serviceArea: '', ratePerKm: '' });
  const [shpForm, setShpForm] = useState({ origin: '', destination: '', referenceId: '', freightCost: '' });
  const [locForm, setLocForm] = useState({ warehouseId: '', code: '', zone: '', locationType: 'STORAGE' });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [log, loc, wh]: any[] = await Promise.all([
        api.get('/erp/supply-chain/logistics'),
        api.get('/erp/supply-chain/warehouse-locations'),
        api.get('/erp/inventory/warehouses'),
      ]);
      setTransporters(log.data.transporters || []);
      setShipments(log.data.shipments || []);
      setLocations(loc.data.locations || []);
      setWarehouses(wh.data.warehouses || []);
    } catch (err: any) {
      setError(err.response?.data?.error || t('erp:logistics.loadError'));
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
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('erp:logistics.title')}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('erp:logistics.subtitle')}</p>
        </div>
        <button onClick={loadAll} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium">
          <RefreshCw className="w-4 h-4" />
          {t('erp:common.refresh')}
        </button>
      </div>

      {error && <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300">{error}</div>}
      {notice && <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-700 dark:text-emerald-300">{notice}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-semibold flex items-center gap-1.5"><Truck className="w-4 h-4 text-indigo-600" /> {t('erp:logistics.transporters')}</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/supply-chain/transporters', trpForm), t('erp:logistics.transporterCreated'));
              setTrpForm({ code: '', name: '', serviceArea: '', ratePerKm: '' });
            }}
            className="grid grid-cols-3 gap-2"
          >
            <input value={trpForm.code} onChange={(e) => setTrpForm({ ...trpForm, code: e.target.value })} placeholder={t('erp:finance.code')} className="px-2.5 py-1.5 rounded border text-sm bg-transparent" required />
            <input value={trpForm.name} onChange={(e) => setTrpForm({ ...trpForm, name: e.target.value })} placeholder="Transporter Name" className="px-2.5 py-1.5 rounded border text-sm bg-transparent" required />
            <button type="submit" className="py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:logistics.addTransporter')}</button>
          </form>
          {transporters.map((tr) => (
            <div key={tr.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between text-sm">
              <span><span className="font-mono font-semibold mr-2">{tr.code}</span> {tr.name}</span>
              <span className="text-xs text-slate-500">{tr.transportType}</span>
            </div>
          ))}
        </div>

        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-semibold flex items-center gap-1.5"><MapPin className="w-4 h-4 text-emerald-600" /> {t('erp:logistics.storageLocations')}</h3>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(() => api.post('/erp/supply-chain/warehouse-locations', locForm), t('erp:logistics.locationCreated'));
              setLocForm({ ...locForm, code: '', zone: '' });
            }}
            className="grid grid-cols-3 gap-2"
          >
            <select value={locForm.warehouseId} onChange={(e) => setLocForm({ ...locForm, warehouseId: e.target.value })} className="px-2.5 py-1.5 rounded border text-sm bg-white dark:bg-slate-900" required>
              <option value="">{t('erp:inventory.selectWarehouse')}</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.code}</option>)}
            </select>
            <input value={locForm.code} onChange={(e) => setLocForm({ ...locForm, code: e.target.value })} placeholder="Bin Code (e.g. Z1-A1)" className="px-2.5 py-1.5 rounded border text-sm bg-transparent" required />
            <button type="submit" className="py-1.5 rounded bg-indigo-600 text-white text-sm font-medium">{t('erp:logistics.addLocation')}</button>
          </form>
          {locations.map((loc) => (
            <div key={loc.id} className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between text-sm">
              <span className="font-mono font-semibold">{loc.code}</span>
              <StatusBadge status={loc.locationType} />
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="font-semibold">{t('erp:logistics.shipments')}</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction(() => api.post('/erp/supply-chain/shipments', shpForm), t('erp:logistics.shipmentCreated'));
            setShpForm({ origin: '', destination: '', referenceId: '', freightCost: '' });
          }}
          className="grid grid-cols-1 sm:grid-cols-5 gap-2"
        >
          <input value={shpForm.origin} onChange={(e) => setShpForm({ ...shpForm, origin: e.target.value })} placeholder="Origin" className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
          <input value={shpForm.destination} onChange={(e) => setShpForm({ ...shpForm, destination: e.target.value })} placeholder="Destination" className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
          <input value={shpForm.referenceId} onChange={(e) => setShpForm({ ...shpForm, referenceId: e.target.value })} placeholder="Order / Transfer Ref" className="px-3 py-2 rounded-lg border text-sm bg-transparent" required />
          <input type="number" step="0.01" value={shpForm.freightCost} onChange={(e) => setShpForm({ ...shpForm, freightCost: e.target.value })} placeholder="Freight (₹)" className="px-3 py-2 rounded-lg border text-sm bg-transparent" />
          <button type="submit" className="py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium">{t('erp:logistics.createShipment')}</button>
        </form>
        {shipments.map((s) => (
          <div key={s.id} className="p-3 rounded-lg border border-slate-100 dark:border-slate-800 flex flex-wrap justify-between items-center gap-2 text-sm">
            <div>
              <span className="font-mono font-semibold mr-2">{s.shipmentNumber}</span>
              <span>{s.origin} → {s.destination} ({formatCurrencyINR(s.freightCost, i18n.language)})</span>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={s.status} />
              {s.status === 'PLANNED' && (
                <button onClick={() => runAction(() => api.post(`/erp/supply-chain/shipments/${s.id}/events`, { status: 'IN_TRANSIT', location: s.origin }), t('erp:logistics.eventRecorded'))} className="px-2 py-1 rounded bg-indigo-600 text-white text-xs">
                  Dispatch
                </button>
              )}
              {s.status === 'IN_TRANSIT' && (
                <button onClick={() => runAction(() => api.post(`/erp/supply-chain/shipments/${s.id}/events`, { status: 'DELIVERED', location: s.destination, podReceiver: 'Receiver' }), t('erp:logistics.eventRecorded'))} className="px-2 py-1 rounded bg-emerald-600 text-white text-xs">
                  Confirm POD
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
