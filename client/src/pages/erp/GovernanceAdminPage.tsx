import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { formatDateIN } from '../../utils/formatters';
import { DataTable, DataTableColumn } from '../../components/erp/DataTable';
import { StatusBadge } from '../../components/erp/StatusBadge';
import { Shield, Building, FileText, Plus, X } from 'lucide-react';

export const GovernanceAdminPage: React.FC = () => {
  const { t, i18n } = useTranslation(['erp', 'common']);
  const [activeTab, setActiveTab] = useState<'branches' | 'roles' | 'audit'>('branches');

  // Branches
  const [branches, setBranches] = useState<any[]>([]);
  const [showBranchModal, setShowBranchModal] = useState(false);
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchType, setBranchType] = useState('REGIONAL');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);

  // Roles
  const [roleData, setRoleData] = useState<any>({ assignments: [], roleCatalog: [], members: [] });
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedErpRole, setSelectedErpRole] = useState('FINANCE_OFFICER');
  const [assigningRole, setAssigningRole] = useState(false);

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditPage, setAuditPage] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadBranchesAndRoles = useCallback(async () => {
    try {
      setLoading(true);
      const [br, rl] = await Promise.all([
        api.get<any[]>('/erp/foundation/branches'),
        api.get<any>('/erp/foundation/roles'),
      ]);
      setBranches(br || []);
      setRoleData(rl || { assignments: [], roleCatalog: [], members: [] });
      if (rl?.members?.length > 0 && !selectedUserId) {
        setSelectedUserId(rl.members[0].userId);
      }
    } catch (err) {
      console.error('Failed to load governance admin data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedUserId]);

  const loadAuditLogs = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: String(auditPage),
        limit: '15',
      });
      if (auditSearch.trim()) params.append('search', auditSearch.trim());
      const res = await api.get<any>(`/erp/foundation/audit-logs?${params.toString()}`);
      setAuditLogs(res.items || []);
      setAuditTotal(res.total || 0);
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  }, [auditPage, auditSearch]);

  useEffect(() => {
    if (activeTab === 'audit') {
      loadAuditLogs();
    } else {
      loadBranchesAndRoles();
    }
  }, [activeTab, loadBranchesAndRoles, loadAuditLogs]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingBranch(true);
      await api.post('/erp/foundation/branches', {
        code: branchCode,
        name: branchName,
        type: branchType,
        city,
        state: stateName,
      });
      setShowBranchModal(false);
      setBranchCode('');
      setBranchName('');
      setCity('');
      setStateName('');
      await loadBranchesAndRoles();
    } catch (err: any) {
      alert(err.message || 'Failed to create branch.');
    } finally {
      setSavingBranch(false);
    }
  };

  const handleAssignRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) return;
    try {
      setAssigningRole(true);
      await api.post('/erp/foundation/roles', {
        userId: selectedUserId,
        erpRole: selectedErpRole,
      });
      await loadBranchesAndRoles();
    } catch (err: any) {
      alert(err.message || 'Failed to assign role.');
    } finally {
      setAssigningRole(false);
    }
  };

  const auditColumns: DataTableColumn<any>[] = [
    {
      key: 'action',
      header: t('erp:admin.auditAction'),
      render: (row) => <StatusBadge status={row.action} />,
    },
    {
      key: 'entity',
      header: t('erp:admin.auditEntity'),
      render: (row) => (
        <span className="font-bold text-slate-900">
          {row.module ? `${row.module} / ` : ''}
          {row.entity}
        </span>
      ),
    },
    {
      key: 'details',
      header: t('erp:admin.auditDetails'),
      render: (row) => <span className="text-slate-600">{row.details || '—'}</span>,
    },
    {
      key: 'user',
      header: t('erp:admin.auditUser'),
      render: (row) => <span className="text-slate-700">{row.user?.fullName || 'System'}</span>,
    },
    {
      key: 'createdAt',
      header: t('erp:admin.auditTime'),
      render: (row) => <span className="text-slate-500">{formatDateIN(row.createdAt, i18n.language)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
          <Shield className="w-6 h-6 mr-2 text-blue-700 shrink-0" />
          <span>{t('erp:admin.title')}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">{t('erp:admin.subtitle')}</p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('branches')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center ${
            activeTab === 'branches' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          <Building className="w-3.5 h-3.5 mr-1.5" />
          {t('erp:admin.tabBranches')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('roles')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center ${
            activeTab === 'roles' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          <Shield className="w-3.5 h-3.5 mr-1.5" />
          {t('erp:admin.tabRoles')}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('audit')}
          className={`px-3.5 py-2 rounded-lg text-xs font-bold inline-flex items-center ${
            activeTab === 'audit' ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 border border-slate-200'
          }`}
        >
          <FileText className="w-3.5 h-3.5 mr-1.5" />
          {t('erp:admin.tabAudit')}
        </button>
      </div>

      {/* Branches Tab */}
      {activeTab === 'branches' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowBranchModal(true)}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl inline-flex items-center"
            >
              <Plus className="w-4 h-4 mr-1.5 text-teal-400" />
              {t('erp:admin.addBranch')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {branches.length > 0 ? (
              branches.map((b) => (
                <div key={b.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                      {b.code}
                    </span>
                    <StatusBadge status={b.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900">{b.name}</h3>
                  <p className="text-xs text-slate-500">
                    {b.type} • {[b.city, b.state].filter(Boolean).join(', ') || 'India'}
                  </p>
                </div>
              ))
            ) : (
              <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                {loading ? t('common:actions.loading') : t('erp:table.noResults')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Roles Tab */}
      {activeTab === 'roles' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAssignRole}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('erp:admin.selectMember')}
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {(roleData.members || []).map((m: any) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName} ({m.membershipId})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('erp:admin.selectRole')}
              </label>
              <select
                value={selectedErpRole}
                onChange={(e) => setSelectedErpRole(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {(roleData.roleCatalog || []).map((r: any) => (
                  <option key={r.role} value={r.role}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={assigningRole || !selectedUserId}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
            >
              {assigningRole ? t('common:actions.saving') : t('erp:admin.assignRole')}
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            {(roleData.assignments || []).length > 0 ? (
              roleData.assignments.map((a: any) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-900">
                      {a.user?.fullName || a.userId} — <span className="text-blue-700">{a.erpRole}</span>
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {(a.permissions || []).map((p: string) => (
                        <span key={p} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-600">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                  <StatusBadge status={a.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 text-center py-4">{t('erp:table.noResults')}</p>
            )}
          </div>
        </div>
      )}

      {/* Audit Logs Tab */}
      {activeTab === 'audit' && (
        <DataTable
          columns={auditColumns}
          data={auditLogs}
          rowKey={(r) => r.id}
          loading={loading}
          search={auditSearch}
          onSearchChange={(val) => {
            setAuditSearch(val);
            setAuditPage(1);
          }}
          page={auditPage}
          limit={15}
          total={auditTotal}
          onPageChange={setAuditPage}
        />
      )}

      {/* Create Branch Modal */}
      {showBranchModal && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-slate-900">{t('erp:admin.addBranch')}</h2>
              <button type="button" onClick={() => setShowBranchModal(false)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBranch} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    {t('erp:admin.branchCode')}
                  </label>
                  <input
                    type="text"
                    required
                    value={branchCode}
                    onChange={(e) => setBranchCode(e.target.value)}
                    placeholder="BR-NSK-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    {t('erp:admin.branchType')}
                  </label>
                  <select
                    value={branchType}
                    onChange={(e) => setBranchType(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="HEAD_OFFICE">Head Office</option>
                    <option value="REGIONAL">Regional</option>
                    <option value="WAREHOUSE">Warehouse</option>
                    <option value="PROCESSING_UNIT">Processing Unit</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  {t('erp:admin.branchName')}
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Nashik Regional Agro Hub"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">{t('erp:admin.city')}</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">{t('erp:admin.state')}</label>
                  <input
                    type="text"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBranchModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('common:actions.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={savingBranch}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {savingBranch ? t('common:actions.saving') : t('common:actions.save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
