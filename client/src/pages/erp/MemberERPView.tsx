import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { formatCurrencyINR, formatDateIN } from '../../utils/formatters';
import {
  Building2,
  Wallet,
  PiggyBank,
  Landmark,
  Calendar,
  CheckSquare,
  GraduationCap,
  Plus,
  ArrowUpDown,
  X,
  AlertCircle,
} from 'lucide-react';

export const MemberERPView: React.FC = () => {
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Loan Application Modal
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [loanPurpose, setLoanPurpose] = useState('');
  const [loanAmount, setLoanAmount] = useState<number>(25000);
  const [loanTenure, setLoanTenure] = useState<number>(12);
  const [loanSubmitting, setLoanSubmitting] = useState(false);
  const [loanError, setLoanError] = useState<string | null>(null);

  // Savings / Share Modal
  const [showSavingsModal, setShowSavingsModal] = useState(false);
  const [txnType, setTxnType] = useState<'SAVINGS_DEPOSIT' | 'SAVINGS_WITHDRAWAL' | 'SHARE_DEPOSIT'>('SAVINGS_DEPOSIT');
  const [txnAmount, setTxnAmount] = useState<number>(2000);
  const [txnDesc, setTxnDesc] = useState('');
  const [txnSubmitting, setTxnSubmitting] = useState(false);
  const [txnError, setTxnError] = useState<string | null>(null);

  useEffect(() => {
    fetchMemberOverview();
  }, []);

  const fetchMemberOverview = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.get<any>('/erp/member/overview');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load member portal.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoanError(null);
    try {
      setLoanSubmitting(true);
      await api.post('/erp/loans', {
        purpose: loanPurpose,
        principalAmount: loanAmount,
        tenureMonths: loanTenure,
      });
      window.dispatchEvent(new CustomEvent('hexora:refresh-notifications'));
      setShowLoanModal(false);
      setLoanPurpose('');
      setLoanAmount(25000);
      setLoanTenure(12);
      await fetchMemberOverview();
    } catch (err: any) {
      setLoanError(err.message || 'Failed to submit loan application.');
    } finally {
      setLoanSubmitting(false);
    }
  };

  const handleSavingsTxn = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxnError(null);
    try {
      setTxnSubmitting(true);
      await api.post('/erp/member/savings', {
        type: txnType,
        amount: txnAmount,
        description: txnDesc,
      });
      setShowSavingsModal(false);
      setTxnDesc('');
      setTxnAmount(2000);
      await fetchMemberOverview();
    } catch (err: any) {
      setTxnError(err.message || 'Transaction failed.');
    } finally {
      setTxnSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 bg-slate-200 rounded-2xl"></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-xl"></div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-sm flex items-center">
        <AlertCircle className="w-5 h-5 mr-2 shrink-0" />
        <span>{error}</span>
      </div>
    );
  }

  const member = data?.member;
  const coop = member?.cooperative;
  const fin = data?.financials || {
    shareCapital: 0,
    savingsBalance: 0,
    activeLoanOutstanding: 0,
    nextEmiAmount: 0,
    nextEmiDate: null,
  };
  const loans = data?.loans || [];
  const ledgerEntries = data?.ledgerEntries || [];
  const myTasks = data?.myTasks || [];
  const myTraining = data?.myTrainingAssignments || [];
  const announcements = data?.announcements || [];

  const getStatusBadge = (status: string) => {
    if (status === 'APPROVED' || status === 'ACTIVE') return 'bg-emerald-100 text-emerald-800';
    if (status === 'REJECTED' || status === 'SUSPENDED') return 'bg-rose-100 text-rose-800';
    return 'bg-amber-100 text-amber-800';
  };

  return (
    <div className="space-y-8">
      {/* Member Identity Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-6 sm:p-8 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold uppercase tracking-wider mb-2">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('dashboard:erp.memberBadge')}</span>
          </div>
          <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight">
            {coop?.name || 'Cooperative Society'}
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            {t('dashboard:erp.membershipId')}:{' '}
            <span className="font-mono font-semibold text-blue-300">{member?.membershipId}</span> •{' '}
            {member?.designation}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowLoanModal(true)}
            className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm inline-flex items-center transition-colors"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            {t('dashboard:erp.applyLoanBtn')}
          </button>
          <button
            type="button"
            onClick={() => setShowSavingsModal(true)}
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition-colors inline-flex items-center"
          >
            <ArrowUpDown className="w-4 h-4 mr-1.5 text-blue-300" />
            {t('dashboard:erp.savingsTxnBtn')}
          </button>
        </div>
      </div>

      {/* Member Financial KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.shareCapital')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-700 rounded-lg shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">
            {formatCurrencyINR(fin.shareCapital, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.savingsBalance')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <PiggyBank className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">
            {formatCurrencyINR(fin.savingsBalance, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.activeLoanBalance')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">
            {formatCurrencyINR(fin.activeLoanOutstanding, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.nextEmi')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">
            {fin.nextEmiAmount > 0 ? formatCurrencyINR(fin.nextEmiAmount, i18n.language) : '—'}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {fin.nextEmiDate
              ? t('dashboard:erp.dueOn', { date: formatDateIN(fin.nextEmiDate, i18n.language) })
              : t('dashboard:erp.noActiveLoan')}
          </p>
        </div>
      </div>

      {/* Loans & Personal Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* My Cooperative Loans */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900">{t('dashboard:erp.myLoansTitle')}</h2>
            <button
              type="button"
              onClick={() => setShowLoanModal(true)}
              className="text-xs font-bold text-blue-700 hover:text-blue-800"
            >
              + {t('dashboard:erp.applyLoanBtn')}
            </button>
          </div>

          {loans.length > 0 ? (
            <div className="space-y-3">
              {loans.map((loan: any) => (
                <div key={loan.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{loan.purpose}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatCurrencyINR(loan.principalAmount, i18n.language)} • {loan.tenureMonths} mo •{' '}
                        {t('dashboard:erp.nextEmi')}: {formatCurrencyINR(loan.monthlyEmi, i18n.language)}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${getStatusBadge(
                        loan.status
                      )}`}
                    >
                      {t(`dashboard:erp.status.${loan.status}`, { defaultValue: loan.status })}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1.5">
                    {formatDateIN(loan.appliedAt, i18n.language)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">{t('dashboard:erp.noLoans')}</p>
          )}
        </div>

        {/* Personal Ledger History */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900">{t('dashboard:erp.myLedgerTitle')}</h2>
            <button
              type="button"
              onClick={() => setShowSavingsModal(true)}
              className="text-xs font-bold text-blue-700 hover:text-blue-800"
            >
              + {t('dashboard:erp.savingsTxnBtn')}
            </button>
          </div>

          {ledgerEntries.length > 0 ? (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
              {ledgerEntries.map((entry: any) => {
                const isDebit = entry.type === 'SAVINGS_WITHDRAWAL';
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{entry.description}</p>
                      <p className="text-[10px] text-slate-400">
                        {formatDateIN(entry.recordedAt, i18n.language)} • {entry.referenceNumber}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-extrabold shrink-0 ${
                        isDebit ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {isDebit ? '-' : '+'}
                      {formatCurrencyINR(entry.amount, i18n.language)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">{t('dashboard:erp.noLedger')}</p>
          )}
        </div>
      </div>

      {/* Tasks, Training Directives & Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Assigned Tasks */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center">
              <CheckSquare className="w-4 h-4 mr-1.5 text-blue-700" />
              {t('dashboard:erp.myTasksTitle')}
            </h2>
            <Link to="/erp/tasks" className="text-xs font-bold text-blue-700">
              {t('common:actions.viewAll')}
            </Link>
          </div>
          {myTasks.length > 0 ? (
            <div className="space-y-2">
              {myTasks.map((task: any) => (
                <div key={task.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                  <p className="text-xs font-bold text-slate-900">{task.title}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {task.status} • {formatDateIN(task.dueDate, i18n.language)}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4 text-center">{t('dashboard:erp.noTasks')}</p>
          )}
        </div>

        {/* Assigned Capacity Training */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center mb-3">
            <GraduationCap className="w-4 h-4 mr-1.5 text-teal-600" />
            {t('dashboard:erp.myTrainingTitle')}
          </h2>
          {myTraining.length > 0 ? (
            <div className="space-y-2">
              {myTraining.map((tr: any) => (
                <Link
                  key={tr.id}
                  to={`/lms/course/${tr.course?.slug || tr.course?.id}`}
                  className="block p-2.5 rounded-lg bg-teal-50/50 border border-teal-100 hover:border-teal-300 transition-colors"
                >
                  <p className="text-xs font-bold text-slate-900">{tr.course?.title}</p>
                  <p className="text-[10px] text-teal-700 mt-0.5">
                    {tr.completionStatus} • {formatDateIN(tr.dueDate, i18n.language)}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4 text-center">—</p>
          )}
        </div>

        {/* Society Notices & Meetings */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center">
              <Calendar className="w-4 h-4 mr-1.5 text-blue-700" />
              {t('dashboard:erp.announcementsTitle')}
            </h2>
            <Link to="/erp/meetings" className="text-xs font-bold text-blue-700">
              {t('common:actions.viewAll')}
            </Link>
          </div>
          <div className="space-y-2">
            {announcements.map((m: any) => (
              <div key={m.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <p className="text-xs font-bold text-slate-900">{m.title}</p>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  {formatDateIN(m.meetingDate, i18n.language)} • {m.locationOrLink}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Loan Application Modal */}
      {showLoanModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">{t('dashboard:erp.loanModalTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowLoanModal(false)}
                aria-label={t('common:actions.cancel')}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {loanError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {loanError}
              </div>
            )}

            <form onSubmit={handleApplyLoan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:erp.loanPurpose')}
                </label>
                <input
                  type="text"
                  required
                  value={loanPurpose}
                  onChange={(e) => setLoanPurpose(e.target.value)}
                  placeholder="e.g. Solar Water Pump & Drip Irrigation"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:erp.loanAmount')}
                  </label>
                  <input
                    type="number"
                    required
                    min={1000}
                    max={1000000}
                    value={loanAmount}
                    onChange={(e) => setLoanAmount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:erp.loanTenure')}
                  </label>
                  <input
                    type="number"
                    required
                    min={3}
                    max={60}
                    value={loanTenure}
                    onChange={(e) => setLoanTenure(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowLoanModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('common:actions.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={loanSubmitting}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {loanSubmitting ? t('common:actions.loading') : t('dashboard:erp.submitLoan')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Savings / Share Capital Transaction Modal */}
      {showSavingsModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">{t('dashboard:erp.savingsModalTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowSavingsModal(false)}
                aria-label={t('common:actions.cancel')}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {txnError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {txnError}
              </div>
            )}

            <form onSubmit={handleSavingsTxn} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:erp.txnType')}
                </label>
                <select
                  value={txnType}
                  onChange={(e) => setTxnType(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <option value="SAVINGS_DEPOSIT">{t('dashboard:erp.savingsDeposit')}</option>
                  <option value="SAVINGS_WITHDRAWAL">{t('dashboard:erp.savingsWithdrawal')}</option>
                  <option value="SHARE_DEPOSIT">{t('dashboard:erp.shareDeposit')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:erp.txnAmount')}
                </label>
                <input
                  type="number"
                  required
                  min={100}
                  value={txnAmount}
                  onChange={(e) => setTxnAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:erp.txnDesc')}
                </label>
                <input
                  type="text"
                  value={txnDesc}
                  onChange={(e) => setTxnDesc(e.target.value)}
                  placeholder="Monthly thrift deposit"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSavingsModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('common:actions.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={txnSubmitting}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {txnSubmitting ? t('common:actions.loading') : t('dashboard:erp.submitTxn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
