import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatCurrencyINR, formatDateIN } from '../../utils/formatters';
import { DataTable, DataTableColumn } from '../../components/erp/DataTable';
import { StatusBadge } from '../../components/erp/StatusBadge';
import { CheckSquare, Plus, CheckCircle2, XCircle, RotateCcw, X } from 'lucide-react';

interface ApprovalRequestItem {
  id: string;
  moduleKey: string;
  entityType: string;
  title: string;
  description?: string;
  amount?: number | string | null;
  status: string;
  requestedById: string;
  createdAt: string;
}

export const ApprovalCenter: React.FC = () => {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const { hasRole } = useAuth();
  const canApprove = hasRole('COOPERATIVE_ADMIN') || hasRole('SUPER_ADMIN');

  const [items, setItems] = useState<ApprovalRequestItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // New Request Modal
  const [showModal, setShowModal] = useState(false);
  const [moduleKey, setModuleKey] = useState('COOPERATIVE_GOVERNANCE');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchApprovals = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: '10',
      });
      if (statusFilter !== 'ALL') params.append('status', statusFilter);
      if (search.trim()) params.append('search', search.trim());

      const res = await api.get<any>(`/erp/foundation/approvals?${params.toString()}`);
      setItems(res.items || []);
      setTotal(res.total || 0);
      setPendingCount(res.pendingCount || 0);
    } catch (err: any) {
      setError(err.message || t('erp:table.errorLoading'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, search, t]);

  useEffect(() => {
    fetchApprovals();
  }, [fetchApprovals]);

  const handleAction = async (id: string, action: 'APPROVED' | 'REJECTED' | 'RETURNED') => {
    try {
      setActingId(id);
      setActionError(null);
      await api.post(`/erp/foundation/approvals/${id}/act`, { action });
      window.dispatchEvent(new CustomEvent('hexora:refresh-notifications'));
      await fetchApprovals();
    } catch (err: any) {
      setActionError(err.message || 'Unable to process approval.');
    } finally {
      setActingId(null);
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.post('/erp/foundation/approvals', {
        moduleKey,
        entityType: moduleKey,
        title,
        amount: amount ? Number(amount) : undefined,
        description,
      });
      setShowModal(false);
      setTitle('');
      setAmount('');
      setDescription('');
      await fetchApprovals();
    } catch (err: any) {
      alert(err.message || 'Failed to submit approval request.');
    } finally {
      setSubmitting(false);
    }
  };

  const columns: DataTableColumn<ApprovalRequestItem>[] = [
    {
      key: 'title',
      header: t('erp:approvals.colTitle'),
      render: (row) => (
        <div className="min-w-[180px]">
          <p className="font-bold text-slate-900">{row.title}</p>
          {row.description && <p className="text-[11px] text-slate-500 line-clamp-1">{row.description}</p>}
        </div>
      ),
    },
    {
      key: 'moduleKey',
      header: t('erp:approvals.colModule'),
      render: (row) => (
        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
          {row.moduleKey}
        </span>
      ),
    },
    {
      key: 'amount',
      header: t('erp:approvals.colAmount'),
      render: (row) => (
        <span className="font-bold text-slate-800">
          {row.amount !== null && row.amount !== undefined
            ? formatCurrencyINR(Number(row.amount), i18n.language)
            : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: t('erp:approvals.colStatus'),
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'createdAt',
      header: t('erp:approvals.colDate'),
      render: (row) => <span className="text-slate-500">{formatDateIN(row.createdAt, i18n.language)}</span>,
    },
    {
      key: 'actions',
      header: t('erp:approvals.colActions'),
      className: 'text-right',
      render: (row) =>
        canApprove && row.status === 'PENDING' ? (
          <div className="inline-flex items-center gap-1.5 justify-end">
            <button
              type="button"
              disabled={actingId === row.id}
              onClick={() => handleAction(row.id, 'APPROVED')}
              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg inline-flex items-center disabled:opacity-50"
            >
              <CheckCircle2 className="w-3 h-3 mr-1" />
              {t('erp:approvals.approve')}
            </button>
            <button
              type="button"
              disabled={actingId === row.id}
              onClick={() => handleAction(row.id, 'RETURNED')}
              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold rounded-lg inline-flex items-center disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3 mr-1" />
              {t('erp:approvals.return')}
            </button>
            <button
              type="button"
              disabled={actingId === row.id}
              onClick={() => handleAction(row.id, 'REJECTED')}
              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg inline-flex items-center disabled:opacity-50"
            >
              <XCircle className="w-3 h-3 mr-1" />
              {t('erp:approvals.reject')}
            </button>
          </div>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
              <CheckSquare className="w-6 h-6 mr-2 text-blue-700 shrink-0" />
              <span>{t('erp:approvals.title')}</span>
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
              {t('erp:approvals.pendingCount', { count: pendingCount })}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">{t('erp:approvals.subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center self-start shrink-0"
        >
          <Plus className="w-4 h-4 mr-1.5 text-teal-400" />
          {t('erp:approvals.newRequest')}
        </button>
      </div>

      {actionError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          {actionError}
        </div>
      )}

      <DataTable
        columns={columns}
        data={items}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={fetchApprovals}
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        filters={
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <option value="ALL">{t('erp:approvals.allStatuses')}</option>
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="RETURNED">RETURNED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
        }
        page={page}
        limit={10}
        total={total}
        onPageChange={setPage}
        emptyMessage={t('erp:approvals.empty')}
      />

      {showModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">{t('erp:approvals.newRequest')}</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('erp:approvals.moduleLabel')}
                </label>
                <select
                  value={moduleKey}
                  onChange={(e) => setModuleKey(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="COOPERATIVE_GOVERNANCE">Cooperative Governance</option>
                  <option value="FINANCE">Finance & Budgets</option>
                  <option value="PROCUREMENT">Procurement</option>
                  <option value="HR">HR & Leave</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('erp:approvals.titleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('erp:approvals.amountLabel')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('erp:approvals.descLabel')}
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('common:actions.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {submitting ? t('common:actions.saving') : t('erp:approvals.submitRequest')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
