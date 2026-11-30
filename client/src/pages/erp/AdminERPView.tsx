import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { formatCurrencyINR, formatDateIN, formatNumberIN } from '../../utils/formatters';
import {
  Users,
  CheckSquare,
  Clock,
  DollarSign,
  Building2,
  GraduationCap,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Landmark,
  Cpu,
  Download,
} from 'lucide-react';

export const AdminERPView: React.FC = () => {
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    fetchAdminOverview();
  }, []);

  const fetchAdminOverview = async () => {
    try {
      setLoading(true);
      const res = await api.get<any>('/erp/admin/overview');
      setData(res);
    } catch (err) {
      console.error('Failed to load admin ERP overview:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleReviewLoan = async (loanId: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      setActionId(loanId);
      await api.patch(`/erp/loans/${loanId}/status`, { status });
      window.dispatchEvent(new CustomEvent('hexora:refresh-notifications'));
      await fetchAdminOverview();
    } catch (err: any) {
      alert(err.message || 'Failed to update loan status.');
    } finally {
      setActionId(null);
    }
  };

  const handleReviewMember = async (memberId: string, status: 'ACTIVE' | 'SUSPENDED') => {
    try {
      setActionId(memberId);
      await api.patch(`/erp/members/${memberId}/status`, { status });
      window.dispatchEvent(new CustomEvent('hexora:refresh-notifications'));
      await fetchAdminOverview();
    } catch (err: any) {
      alert(err.message || 'Failed to update member status.');
    } finally {
      setActionId(null);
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

  const coop = data?.cooperative;
  const stats = data?.stats || {
    totalMembers: 0,
    activeMembers: 0,
    pendingMembersCount: 0,
    pendingLoansCount: 0,
    pendingTasks: 0,
    todayAttendance: 0,
    attendanceRate: 0,
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0,
    totalShareCapital: 0,
    totalSavingsDeposits: 0,
    activeLoanPortfolio: 0,
  };
  const pendingLoans = data?.pendingLoans || [];
  const recentLoans = data?.recentLoans || [];
  const loanBreakdown = data?.loanBreakdown || {
    PENDING: { count: 0, amount: 0 },
    APPROVED: { count: 0, amount: 0 },
    REJECTED: { count: 0, amount: 0 },
  };
  const pendingMembers = data?.pendingMembers || [];
  const recentFinancials = data?.recentFinancials || [];

  const totalCapitalPool = (stats.totalShareCapital || 0) + (stats.totalSavingsDeposits || 0);
  const liquidityRatio =
    totalCapitalPool > 0
      ? Math.round(((stats.activeLoanPortfolio || 0) / totalCapitalPool) * 100)
      : 0;

  const verificationRate =
    stats.totalMembers > 0 ? Math.round((stats.activeMembers / stats.totalMembers) * 100) : 0;

  const liquidityBadge =
    liquidityRatio < 75
      ? { label: t('dashboard:erp.healthHealthy'), cls: 'bg-emerald-100 text-emerald-800' }
      : liquidityRatio <= 90
      ? { label: t('dashboard:erp.healthModerate'), cls: 'bg-amber-100 text-amber-800' }
      : { label: t('dashboard:erp.healthHigh'), cls: 'bg-rose-100 text-rose-800' };

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const handleExportAuditCsv = () => {
    const lines: string[] = [];
    lines.push('HEXORA Cooperative Governance & Financial Audit Report');
    lines.push(`Society,${escapeCsv(coop?.name || 'Cooperative')}`);
    lines.push(`Registration,${escapeCsv(coop?.registrationNumber || '')}`);
    lines.push(`Generated,${escapeCsv(new Date().toISOString().split('T')[0])}`);
    lines.push('');
    lines.push('Society Financial Summary');
    lines.push('Metric,Amount (INR)');
    lines.push(`Total Share Capital,${stats.totalShareCapital || 0}`);
    lines.push(`Member Savings Pool,${stats.totalSavingsDeposits || 0}`);
    lines.push(`Active Disbursed Loans,${stats.activeLoanPortfolio || 0}`);
    lines.push(`Pending Loans Requested,${loanBreakdown.PENDING?.amount || 0}`);
    lines.push(`Net Treasury Balance,${stats.netBalance || 0}`);
    lines.push('');
    lines.push('Loan Queue & Portfolio Table');
    lines.push('Loan ID,Member Name,Purpose,Principal (INR),Tenure (Months),Monthly EMI (INR),Status,Date');

    recentLoans.forEach((loan: any) => {
      lines.push(
        [
          escapeCsv(loan.id),
          escapeCsv(loan.member?.user?.fullName || 'Member'),
          escapeCsv(loan.purpose),
          loan.principalAmount || 0,
          loan.tenureMonths || 0,
          loan.monthlyEmi || 0,
          escapeCsv(loan.status),
          escapeCsv(formatDateIN(loan.appliedAt, 'en')),
        ].join(',')
      );
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    link.href = url;
    link.download = `hexora-cooperative-audit-${dateStr}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setExportNotice(t('dashboard:erp.exportSuccess'));
    setTimeout(() => setExportNotice(null), 4000);
  };

  return (
    <div className="space-y-8">
      {/* Cooperative Governance Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white p-6 sm:p-8 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold uppercase tracking-wider mb-2">
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span>{t('dashboard:erp.adminBadge')}</span>
          </div>
          <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight">
            {coop?.name || 'Green Valley Agro Producers Cooperative'}
          </h1>
          <p className="mt-1 text-xs text-slate-300">
            {t('dashboard:erp.regNo')}:{' '}
            <span className="font-mono font-semibold text-blue-300">{coop?.registrationNumber}</span> •{' '}
            {coop?.city}, {coop?.state}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/erp/assign-training"
            className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm inline-flex items-center transition-colors"
          >
            <GraduationCap className="w-4 h-4 mr-1.5" />
            {t('dashboard:erp.assignCourse')}
          </Link>
          <Link
            to="/erp/attendance"
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition-colors inline-flex items-center"
          >
            <Clock className="w-4 h-4 mr-1.5 text-blue-400" />
            {t('dashboard:erp.attendanceTracker')}
          </Link>
        </div>
      </div>

      {/* Admin KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.totalMembers')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-700 rounded-lg shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.totalMembers, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {formatNumberIN(stats.activeMembers, i18n.language)} {t('dashboard:erp.activeMembers')}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.pendingApprovals')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.pendingLoansCount + stats.pendingMembersCount, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-amber-700 font-semibold truncate">
            {t('dashboard:erp.pendingLoansCount', { count: stats.pendingLoansCount })}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.todayAttendance')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.todayAttendance, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-emerald-600 font-semibold truncate">
            {stats.attendanceRate}% {t('dashboard:erp.attendanceRate')}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:erp.netTreasury')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 truncate">
            {formatCurrencyINR(stats.netBalance, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {t('dashboard:erp.income')}: {formatCurrencyINR(stats.totalIncome, i18n.language)}
          </p>
        </div>
      </div>

      {/* Governance & Audit Highlights */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 flex items-center">
            <Landmark className="w-4 h-4 mr-2 text-blue-700 shrink-0" />
            <span>{t('dashboard:erp.auditHighlightsTitle')}</span>
          </h2>

          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs inline-flex items-center self-start sm:self-auto transition-colors"
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-teal-400" />
            {t('dashboard:erp.exportAuditCsv')}
          </button>
        </div>

        {exportNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center">
            <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
            <span>{exportNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('dashboard:erp.totalSharePool')}
            </p>
            <p className="text-xl font-black text-slate-900 mt-1">
              {formatCurrencyINR(stats.totalShareCapital, i18n.language)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('dashboard:erp.totalSavingsPool')}
            </p>
            <p className="text-xl font-black text-emerald-700 mt-1">
              {formatCurrencyINR(stats.totalSavingsDeposits, i18n.language)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {t('dashboard:erp.loanPortfolio')}
            </p>
            <p className="text-xl font-black text-blue-800 mt-1">
              {formatCurrencyINR(stats.activeLoanPortfolio, i18n.language)}
            </p>
          </div>
        </div>

        {/* Liquidity Ratio, Verification Progress & Loan Portfolio Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
          <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                {t('dashboard:erp.liquidityRatio')}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${liquidityBadge.cls}`}>
                {liquidityBadge.label}
              </span>
            </div>
            <p className="text-2xl font-black text-slate-900 mt-2">{liquidityRatio}%</p>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                {t('dashboard:erp.memberVerificationRate')}
              </span>
              <span className="text-xs font-black text-blue-700">{verificationRate}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-blue-600 rounded-full transition-all"
                style={{ width: `${verificationRate}%` }}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-100">
            <span className="text-xs font-bold text-slate-700 block mb-2">
              {t('dashboard:erp.loanPortfolioBreakdown')}
            </span>
            <div className="space-y-1 text-[11px]">
              {(['PENDING', 'APPROVED', 'REJECTED'] as const).map((st) => (
                <div key={st} className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">
                    {t(`dashboard:erp.status.${st}`)} ({loanBreakdown[st]?.count || 0})
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatCurrencyINR(loanBreakdown[st]?.amount || 0, i18n.language)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Pending Loan & Member Approval Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Loan Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            {t('dashboard:erp.pendingLoansTitle')}
          </h2>

          {pendingLoans.length > 0 ? (
            <div className="space-y-3">
              {pendingLoans.map((loan: any) => (
                <div
                  key={loan.id}
                  className="p-4 rounded-xl bg-amber-50/40 border border-amber-200/70 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900">
                        {loan.member?.user?.fullName} ({loan.member?.membershipId})
                      </p>
                      <p className="text-xs text-slate-700 mt-0.5">{loan.purpose}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatCurrencyINR(loan.principalAmount, i18n.language)} • {loan.tenureMonths} mo •{' '}
                        {formatDateIN(loan.appliedAt, i18n.language)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={actionId === loan.id}
                      onClick={() => handleReviewLoan(loan.id, 'APPROVED')}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg inline-flex items-center disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                      {t('dashboard:erp.approveBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={actionId === loan.id}
                      onClick={() => handleReviewLoan(loan.id, 'REJECTED')}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg inline-flex items-center disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5 mr-1" />
                      {t('dashboard:erp.rejectBtn')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">{t('dashboard:erp.noPendingLoans')}</p>
          )}
        </div>

        {/* Pending Membership Queue */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-4">
            {t('dashboard:erp.pendingMembersTitle')}
          </h2>

          {pendingMembers.length > 0 ? (
            <div className="space-y-3">
              {pendingMembers.map((m: any) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{m.user?.fullName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{m.user?.email}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={actionId === m.id}
                      onClick={() => handleReviewMember(m.id, 'ACTIVE')}
                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg"
                    >
                      {t('dashboard:erp.approveBtn')}
                    </button>
                    <button
                      type="button"
                      disabled={actionId === m.id}
                      onClick={() => handleReviewMember(m.id, 'SUSPENDED')}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded-lg"
                    >
                      {t('dashboard:erp.rejectBtn')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-6 text-center">{t('dashboard:erp.noPendingMembers')}</p>
          )}
        </div>
      </div>

      {/* Society Treasury Ledger & Quick Modules */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">{t('dashboard:erp.societyLedgerTitle')}</h2>
            <Link to="/erp/financials" className="text-xs font-bold text-blue-700 hover:text-blue-800">
              {t('common:actions.viewAll')} →
            </Link>
          </div>
          <div className="space-y-2.5">
            {recentFinancials.map((f: any) => (
              <div
                key={f.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">{f.description}</p>
                  <p className="text-[10px] text-slate-500">
                    {f.category} • {formatDateIN(f.transactionDate, i18n.language)}
                  </p>
                </div>
                <span
                  className={`text-xs font-extrabold shrink-0 ${
                    f.type === 'INCOME' ? 'text-emerald-700' : 'text-rose-600'
                  }`}
                >
                  {f.type === 'INCOME' ? '+' : '-'}
                  {formatCurrencyINR(f.amount, i18n.language)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <h2 className="text-base font-bold text-slate-900 mb-4">{t('dashboard:erp.quickModules')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <Link
              to="/erp/members"
              className="p-4 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <Users className="w-5 h-5 text-blue-700 mb-2" />
              <p className="text-xs font-bold text-slate-900">{t('common:sidebar.nav.memberDirectory')}</p>
            </Link>
            <Link
              to="/erp/tasks"
              className="p-4 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <CheckSquare className="w-5 h-5 text-blue-700 mb-2" />
              <p className="text-xs font-bold text-slate-900">{t('common:sidebar.nav.taskManagement')}</p>
            </Link>
            <Link
              to="/erp/financials"
              className="p-4 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <DollarSign className="w-5 h-5 text-blue-700 mb-2" />
              <p className="text-xs font-bold text-slate-900">{t('common:sidebar.nav.financials')}</p>
            </Link>
            <Link
              to="/erp/hardware"
              className="p-4 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors"
            >
              <Cpu className="w-5 h-5 text-blue-700 mb-2" />
              <p className="text-xs font-bold text-slate-900">{t('common:sidebar.nav.hardware')}</p>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
