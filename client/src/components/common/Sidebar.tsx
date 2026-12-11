import React, { useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  LayoutDashboard,
  BookOpen,
  Award,
  CheckSquare,
  Bot,
  PlusCircle,
  Users,
  Network,
  Clock,
  Calendar,
  DollarSign,
  FileText,
  Cpu,
  GraduationCap,
  Briefcase,
  Search,
  UserCheck,
  FileSpreadsheet,
  Target,
  Sparkles,
  X,
  ChevronDown,
  ChevronRight,
  Truck,
  ShoppingCart,
  Boxes,
  Factory,
  Wrench,
  BarChart3,
  Sliders,
  Shield,
} from 'lucide-react';

interface NavLinkItem {
  to: string;
  label: string;
  icon: any;
  isAi?: boolean;
  isCrossModule?: boolean;
  isPlanned?: boolean;
  moduleKey?: string;
}

interface NavGroup {
  key: string;
  label: string;
  items: NavLinkItem[];
}

interface SidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { activeWorkspace, hasRole } = useAuth();
  const { t } = useTranslation(['common', 'erp']);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    overview: true,
    cooperative: true,
    supplyChain: false,
    financePeople: false,
    manufacturingAssets: false,
    intelligenceAdmin: true,
  });

  const [disabledModules, setDisabledModules] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (activeWorkspace !== 'ERP') return;
    let mounted = true;
    api
      .get<{ modules: { moduleKey: string; isEnabled: boolean }[] }>('/erp/foundation/modules')
      .then((res) => {
        if (!mounted) return;
        const disabled = new Set(
          (res.modules || []).filter((m) => !m.isEnabled).map((m) => m.moduleKey)
        );
        setDisabledModules(disabled);
      })
      .catch(() => {
        // Ignore if user lacks access or offline
      });
    return () => {
      mounted = false;
    };
  }, [activeWorkspace]);

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const lmsLinks: NavLinkItem[] = [
    { to: '/lms/dashboard', label: t('common:sidebar.nav.learnerDashboard'), icon: LayoutDashboard },
    { to: '/lms/courses', label: t('common:sidebar.nav.courseCatalogue'), icon: BookOpen },
    { to: '/lms/my-courses', label: t('common:sidebar.nav.myCourses'), icon: GraduationCap },
    { to: '/lms/assessments', label: t('common:sidebar.nav.assessments'), icon: CheckSquare },
    { to: '/lms/certificates', label: t('common:sidebar.nav.certificates'), icon: Award },
    { to: '/lms/ai-assistant', label: t('common:sidebar.nav.aiLearningAssistant'), icon: Bot, isAi: true },
    ...(hasRole('TRAINER') || hasRole('SUPER_ADMIN')
      ? [{ to: '/lms/trainer', label: t('common:sidebar.nav.trainerStudio'), icon: PlusCircle }]
      : []),
  ];

  const isCoopAdmin = hasRole('COOPERATIVE_ADMIN') || hasRole('SUPER_ADMIN');

  const erpGroups: NavGroup[] = [
    {
      key: 'overview',
      label: t('erp:navGroups.overview'),
      items: [
        { to: '/erp/dashboard', label: t('common:sidebar.nav.erpOverview'), icon: LayoutDashboard, moduleKey: 'EXECUTIVE_OVERVIEW' },
        { to: '/erp/approvals', label: t('erp:nav.approvalCenter'), icon: CheckSquare, moduleKey: 'APPROVALS' },
        { to: '/erp/tasks', label: t('common:sidebar.nav.taskManagement'), icon: CheckSquare, moduleKey: 'PROJECTS_TASKS' },
        { to: '/erp/search', label: t('erp:nav.globalSearch'), icon: Search, moduleKey: 'EXECUTIVE_OVERVIEW' },
      ],
    },
    {
      key: 'cooperative',
      label: t('erp:navGroups.cooperative'),
      items: [
        { to: '/erp/attendance', label: t('common:sidebar.nav.attendance'), icon: Clock, moduleKey: 'COOPERATIVE_GOVERNANCE' },
        { to: '/erp/meetings', label: t('common:sidebar.nav.meetings'), icon: Calendar, moduleKey: 'COOPERATIVE_GOVERNANCE' },
        { to: '/erp/documents', label: t('common:sidebar.nav.documents'), icon: FileText, moduleKey: 'DOCUMENTS' },
        ...(isCoopAdmin
          ? [
              { to: '/erp/members', label: t('common:sidebar.nav.memberDirectory'), icon: Users, moduleKey: 'COOPERATIVE_GOVERNANCE' },
              { to: '/erp/departments', label: t('common:sidebar.nav.orgHierarchy'), icon: Network, moduleKey: 'COOPERATIVE_GOVERNANCE' },
              { to: '/erp/hardware', label: t('common:sidebar.nav.hardware'), icon: Cpu, moduleKey: 'COOPERATIVE_GOVERNANCE' },
              { to: '/erp/assign-training', label: t('common:sidebar.nav.assignTraining'), icon: GraduationCap, isCrossModule: true, moduleKey: 'COOPERATIVE_GOVERNANCE' },
            ]
          : []),
      ],
    },
    ...(isCoopAdmin
      ? [
          {
            key: 'supplyChain',
            label: t('erp:navGroups.supplyChain'),
            items: [
              { to: '/erp/supply-chain', label: t('erp:nav.supplyChainHub'), icon: Truck, moduleKey: 'SUPPLY_CHAIN' },
              { to: '/erp/procurement', label: t('erp:nav.procurement'), icon: ShoppingCart, moduleKey: 'PROCUREMENT' },
              { to: '/erp/inventory', label: t('erp:nav.inventory'), icon: Boxes, moduleKey: 'INVENTORY' },
              { to: '/erp/logistics', label: t('erp:nav.logistics'), icon: Truck, moduleKey: 'LOGISTICS' },
            ],
          },
          {
            key: 'financePeople',
            label: t('erp:navGroups.financePeople'),
            items: [
              { to: '/erp/financials', label: t('common:sidebar.nav.financials'), icon: DollarSign, moduleKey: 'REPORTS' },
              { to: '/erp/finance-gl', label: t('erp:nav.financeGl'), icon: DollarSign, moduleKey: 'FINANCE' },
              { to: '/erp/hr-payroll', label: t('erp:nav.hrPayroll'), icon: Users, isPlanned: true, moduleKey: 'HR' },
            ],
          },
          {
            key: 'manufacturingAssets',
            label: t('erp:navGroups.manufacturingAssets'),
            items: [
              { to: '/erp/sales-crm', label: t('erp:nav.salesCrm'), icon: Briefcase, moduleKey: 'SALES' },
              { to: '/erp/manufacturing', label: t('erp:nav.manufacturing'), icon: Factory, isPlanned: true, moduleKey: 'MANUFACTURING' },
              { to: '/erp/assets-projects', label: t('erp:nav.assetsProjects'), icon: Wrench, isPlanned: true, moduleKey: 'ASSETS' },
            ],
          },
          {
            key: 'intelligenceAdmin',
            label: t('erp:navGroups.intelligenceAdmin'),
            items: [
              { to: '/erp/bi-reports', label: t('erp:nav.biReports'), icon: BarChart3, isPlanned: true, moduleKey: 'BI_ANALYTICS' },
              { to: '/erp/modules', label: t('erp:nav.moduleConfig'), icon: Sliders, moduleKey: 'ADMIN_CONFIG' },
              { to: '/erp/governance-admin', label: t('erp:nav.governanceAdmin'), icon: Shield, moduleKey: 'ADMIN_CONFIG' },
            ],
          },
        ]
      : []),
  ];

  const employmentLinks: NavLinkItem[] = [
    { to: '/employment/dashboard', label: t('common:sidebar.nav.careerDashboard'), icon: LayoutDashboard },
    { to: '/employment/jobs', label: t('common:sidebar.nav.discoverVacancies'), icon: Search },
    { to: '/employment/profile', label: t('common:sidebar.nav.candidateProfile'), icon: UserCheck },
    { to: '/employment/my-applications', label: t('common:sidebar.nav.myApplications'), icon: FileSpreadsheet },
    { to: '/employment/skill-gap', label: t('common:sidebar.nav.skillGap'), icon: Target, isCrossModule: true },
    { to: '/employment/ai-advisor', label: t('common:sidebar.nav.aiCareerAdvisor'), icon: Sparkles, isAi: true },
    ...(hasRole('EMPLOYER') || hasRole('SUPER_ADMIN')
      ? [{ to: '/employment/employer', label: t('common:sidebar.nav.employerPortal'), icon: Briefcase }]
      : []),
  ];

  const activeFlatLinks = activeWorkspace === 'LMS' ? lmsLinks : employmentLinks;

  const workspaceTheme =
    activeWorkspace === 'LMS'
      ? {
          name: t('common:workspaces.LMS.sidebarName'),
          tag: t('common:workspaces.LMS.sidebarTag'),
          activeBg: 'bg-teal-50 text-teal-800 font-semibold border-r-4 border-teal-600',
          hoverBg: 'hover:bg-teal-50/50 hover:text-teal-700',
        }
      : activeWorkspace === 'ERP'
      ? {
          name: t('common:workspaces.ERP.sidebarName'),
          tag: t('common:workspaces.ERP.sidebarTag'),
          activeBg: 'bg-blue-50 text-blue-900 font-semibold border-r-4 border-blue-800',
          hoverBg: 'hover:bg-blue-50/50 hover:text-blue-800',
        }
      : {
          name: t('common:workspaces.EMPLOYMENT.sidebarName'),
          tag: t('common:workspaces.EMPLOYMENT.sidebarTag'),
          activeBg: 'bg-emerald-50 text-emerald-900 font-semibold border-r-4 border-emerald-600',
          hoverBg: 'hover:bg-emerald-50/50 hover:text-emerald-800',
        };

  const renderNavLink = (item: NavLinkItem, isMobileDrawer: boolean) => {
    const Icon = item.icon;
    return (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={isMobileDrawer ? onCloseMobile : undefined}
        className={({ isActive }) =>
          `flex items-center px-3 py-2 rounded-lg text-xs transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
            isActive ? workspaceTheme.activeBg : `text-slate-600 ${workspaceTheme.hoverBg}`
          }`
        }
      >
        <Icon className="w-4 h-4 mr-2.5 flex-shrink-0" aria-hidden="true" />
        <span className="truncate flex-1">{item.label}</span>
        {item.isAi && (
          <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
            {t('common:sidebar.aiBadge')}
          </span>
        )}
        {item.isCrossModule && (
          <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
            {t('common:sidebar.syncBadge')}
          </span>
        )}
        {item.isPlanned && (
          <span className="ml-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-100 text-slate-500">
            {t('erp:badges.planned')}
          </span>
        )}
      </NavLink>
    );
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Workspace Context Card */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('common:sidebar.activeWorkspace')}
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-white text-slate-600 shadow-xs border border-slate-200">
              {activeWorkspace}
            </span>
          </div>
          <p className="mt-1 text-sm font-bold text-slate-900 truncate">{workspaceTheme.name}</p>
          <p className="text-xs text-slate-500 font-medium truncate">{workspaceTheme.tag}</p>
        </div>

        {isMobileDrawer && onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={t('common:header.closeMenu')}
            className="ml-2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav
        aria-label={`${workspaceTheme.name} Navigation`}
        className="flex-1 px-3 py-3 space-y-2 overflow-y-auto"
      >
        {activeWorkspace === 'ERP'
          ? erpGroups.map((group) => {
              const visibleItems = group.items.filter(
                (it) => !it.moduleKey || !disabledModules.has(it.moduleKey)
              );
              if (visibleItems.length === 0) return null;
              const isExpanded = expandedGroups[group.key] ?? true;

              return (
                <div key={group.key} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    aria-expanded={isExpanded}
                    className="w-full flex items-center justify-between px-2 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 hover:text-slate-700 rounded transition-colors"
                  >
                    <span className="truncate">{group.label}</span>
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                  {isExpanded && (
                    <div className="space-y-0.5">
                      {visibleItems.map((item) => renderNavLink(item, isMobileDrawer))}
                    </div>
                  )}
                </div>
              );
            })
          : activeFlatLinks.map((item) => renderNavLink(item, isMobileDrawer))}
      </nav>

      {/* Footer Info Box */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/80">
        <div className="text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700">{t('common:sidebar.footerTitle')}</p>
          <p className="text-[10px] text-slate-400">{t('common:sidebar.footerSubtitle')}</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:flex w-64 flex-shrink-0 bg-white border-r border-slate-200 flex-col min-h-[calc(100vh-4rem)]">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Out Navigation Drawer */}
      {isMobileOpen && (
        <div
          id="mobile-workspace-sidebar"
          role="dialog"
          aria-modal="true"
          aria-label={workspaceTheme.name}
          className="fixed inset-0 z-50 flex md:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl border-r border-slate-200 z-10 animate-in slide-in-from-left duration-200">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
