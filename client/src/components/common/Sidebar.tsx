import React from 'react';
import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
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
} from 'lucide-react';

interface NavLinkItem {
  to: string;
  label: string;
  icon: any;
  isAi?: boolean;
  isCrossModule?: boolean;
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
  const { t } = useTranslation('common');

  const lmsLinks: NavLinkItem[] = [
    { to: '/lms/dashboard', label: t('sidebar.nav.learnerDashboard'), icon: LayoutDashboard },
    { to: '/lms/courses', label: t('sidebar.nav.courseCatalogue'), icon: BookOpen },
    { to: '/lms/my-courses', label: t('sidebar.nav.myCourses'), icon: GraduationCap },
    { to: '/lms/assessments', label: t('sidebar.nav.assessments'), icon: CheckSquare },
    { to: '/lms/certificates', label: t('sidebar.nav.certificates'), icon: Award },
    { to: '/lms/ai-assistant', label: t('sidebar.nav.aiLearningAssistant'), icon: Bot, isAi: true },
    ...(hasRole('TRAINER') || hasRole('SUPER_ADMIN')
      ? [{ to: '/lms/trainer', label: t('sidebar.nav.trainerStudio'), icon: PlusCircle }]
      : []),
  ];

  const isCoopAdmin = hasRole('COOPERATIVE_ADMIN') || hasRole('SUPER_ADMIN');

  const erpLinks: NavLinkItem[] = [
    { to: '/erp/dashboard', label: t('sidebar.nav.erpOverview'), icon: LayoutDashboard },
    { to: '/erp/tasks', label: t('sidebar.nav.taskManagement'), icon: CheckSquare },
    { to: '/erp/attendance', label: t('sidebar.nav.attendance'), icon: Clock },
    { to: '/erp/meetings', label: t('sidebar.nav.meetings'), icon: Calendar },
    { to: '/erp/documents', label: t('sidebar.nav.documents'), icon: FileText },
    ...(isCoopAdmin
      ? [
          { to: '/erp/members', label: t('sidebar.nav.memberDirectory'), icon: Users },
          { to: '/erp/departments', label: t('sidebar.nav.orgHierarchy'), icon: Network },
          { to: '/erp/financials', label: t('sidebar.nav.financials'), icon: DollarSign },
          { to: '/erp/hardware', label: t('sidebar.nav.hardware'), icon: Cpu },
          { to: '/erp/assign-training', label: t('sidebar.nav.assignTraining'), icon: GraduationCap, isCrossModule: true },
        ]
      : []),
  ];

  const employmentLinks: NavLinkItem[] = [
    { to: '/employment/dashboard', label: t('sidebar.nav.careerDashboard'), icon: LayoutDashboard },
    { to: '/employment/jobs', label: t('sidebar.nav.discoverVacancies'), icon: Search },
    { to: '/employment/profile', label: t('sidebar.nav.candidateProfile'), icon: UserCheck },
    { to: '/employment/my-applications', label: t('sidebar.nav.myApplications'), icon: FileSpreadsheet },
    { to: '/employment/skill-gap', label: t('sidebar.nav.skillGap'), icon: Target, isCrossModule: true },
    { to: '/employment/ai-advisor', label: t('sidebar.nav.aiCareerAdvisor'), icon: Sparkles, isAi: true },
    ...(hasRole('EMPLOYER') || hasRole('SUPER_ADMIN')
      ? [{ to: '/employment/employer', label: t('sidebar.nav.employerPortal'), icon: Briefcase }]
      : []),
  ];

  const activeLinks =
    activeWorkspace === 'LMS'
      ? lmsLinks
      : activeWorkspace === 'ERP'
      ? erpLinks
      : employmentLinks;

  const workspaceTheme =
    activeWorkspace === 'LMS'
      ? {
          name: t('workspaces.LMS.sidebarName'),
          tag: t('workspaces.LMS.sidebarTag'),
          activeBg: 'bg-teal-50 text-teal-800 font-semibold border-r-4 border-teal-600',
          hoverBg: 'hover:bg-teal-50/50 hover:text-teal-700',
        }
      : activeWorkspace === 'ERP'
      ? {
          name: t('workspaces.ERP.sidebarName'),
          tag: t('workspaces.ERP.sidebarTag'),
          activeBg: 'bg-blue-50 text-blue-900 font-semibold border-r-4 border-blue-800',
          hoverBg: 'hover:bg-blue-50/50 hover:text-blue-800',
        }
      : {
          name: t('workspaces.EMPLOYMENT.sidebarName'),
          tag: t('workspaces.EMPLOYMENT.sidebarTag'),
          activeBg: 'bg-emerald-50 text-emerald-900 font-semibold border-r-4 border-emerald-600',
          hoverBg: 'hover:bg-emerald-50/50 hover:text-emerald-800',
        };

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <div className="flex flex-col h-full">
      {/* Workspace Context Card */}
      <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex items-start justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {t('sidebar.activeWorkspace')}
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
            aria-label={t('header.closeMenu')}
            className="ml-2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav
        aria-label={`${workspaceTheme.name} Navigation`}
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
      >
        {activeLinks.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={isMobileDrawer ? onCloseMobile : undefined}
              className={({ isActive }) =>
                `flex items-center px-3 py-2.5 rounded-lg text-xs sm:text-sm transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                  isActive
                    ? workspaceTheme.activeBg
                    : `text-slate-600 ${workspaceTheme.hoverBg}`
                }`
              }
            >
              <Icon className="w-4 h-4 mr-3 flex-shrink-0" aria-hidden="true" />
              <span className="truncate flex-1">{item.label}</span>
              {item.isAi && (
                <span className="ml-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-100 text-purple-700">
                  {t('sidebar.aiBadge')}
                </span>
              )}
              {item.isCrossModule && (
                <span className="ml-1 px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-800">
                  {t('sidebar.syncBadge')}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer Info Box */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/80">
        <div className="text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700">{t('sidebar.footerTitle')}</p>
          <p className="text-[10px] text-slate-400">{t('sidebar.footerSubtitle')}</p>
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
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          {/* Drawer Panel */}
          <aside className="relative w-72 max-w-[85vw] bg-white h-full shadow-2xl border-r border-slate-200 z-10 animate-in slide-in-from-left duration-200">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
