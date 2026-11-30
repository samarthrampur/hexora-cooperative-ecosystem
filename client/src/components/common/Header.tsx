import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { WorkspaceType } from '../../types';
import { getDefaultRouteForWorkspace } from '../../utils/roleRouting';
import { LanguageSelector } from './LanguageSelector';
import {
  GraduationCap,
  Building2,
  Briefcase,
  ChevronDown,
  Bell,
  LogOut,
  User,
  Sparkles,
  Layers,
  CheckCircle,
  Menu,
  X,
} from 'lucide-react';

interface HeaderProps {
  isMobileMenuOpen?: boolean;
  onToggleMobileMenu?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  isMobileMenuOpen = false,
  onToggleMobileMenu,
}) => {
  const { user, activeWorkspace, selectWorkspace, logout } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation('common');
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const workspaces: {
    type: WorkspaceType;
    label: string;
    sublabel: string;
    icon: any;
    color: string;
    badgeBg: string;
    badgeText: string;
  }[] = [
    {
      type: 'LMS',
      label: t('workspaces.LMS.label'),
      sublabel: t('workspaces.LMS.sublabel'),
      icon: GraduationCap,
      color: 'text-teal-600',
      badgeBg: 'bg-teal-50',
      badgeText: 'text-teal-700 border-teal-200',
    },
    {
      type: 'ERP',
      label: t('workspaces.ERP.label'),
      sublabel: t('workspaces.ERP.sublabel'),
      icon: Building2,
      color: 'text-blue-700',
      badgeBg: 'bg-blue-50',
      badgeText: 'text-blue-800 border-blue-200',
    },
    {
      type: 'EMPLOYMENT',
      label: t('workspaces.EMPLOYMENT.label'),
      sublabel: t('workspaces.EMPLOYMENT.sublabel'),
      icon: Briefcase,
      color: 'text-emerald-600',
      badgeBg: 'bg-emerald-50',
      badgeText: 'text-emerald-700 border-emerald-200',
    },
  ];

  const currentWsConfig = workspaces.find((w) => w.type === activeWorkspace) || workspaces[0];

  const handleSwitchWorkspace = async (ws: WorkspaceType) => {
    setShowWorkspaceMenu(false);
    try {
      await selectWorkspace(ws);
      navigate(getDefaultRouteForWorkspace(ws, user));
    } catch (err: any) {
      alert(err.message || 'Unable to switch workspace.');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 gap-2 min-w-0">
          {/* Left: Mobile Drawer Toggle + Brand Logo & Name */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 overflow-hidden">
            {onToggleMobileMenu && (
              <button
                type="button"
                onClick={onToggleMobileMenu}
                aria-label={isMobileMenuOpen ? t('header.closeMenu') : t('header.openMenu')}
                aria-expanded={isMobileMenuOpen}
                aria-controls="mobile-workspace-sidebar"
                className="md:hidden shrink-0 p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            <Link
              to="/"
              className="flex items-center space-x-2 group min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-slate-900 via-blue-900 to-teal-600 flex items-center justify-center shadow-md shadow-teal-500/10 group-hover:scale-105 transition-transform shrink-0">
                <span className="text-white font-black text-lg sm:text-xl tracking-wider">H</span>
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-base sm:text-xl font-extrabold tracking-tight text-slate-900 leading-none truncate">
                  {t('brand.name')}
                </span>
                <span className="hidden sm:block text-[10px] uppercase font-bold tracking-widest text-teal-600 truncate mt-0.5">
                  {t('brand.subtitle')}
                </span>
              </div>
            </Link>

            {/* Active Workspace Pill */}
            <div className="hidden lg:flex items-center ml-4 shrink-0">
              <div
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${currentWsConfig.badgeBg} ${currentWsConfig.badgeText}`}
              >
                <currentWsConfig.icon className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                <span className="truncate max-w-[180px]">{currentWsConfig.label}</span>
              </div>
            </div>
          </div>

          {/* Right Header Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Language Switcher */}
            <LanguageSelector variant="light" />

            {/* Instant Workspace Switcher Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowWorkspaceMenu(!showWorkspaceMenu)}
                aria-expanded={showWorkspaceMenu}
                aria-haspopup="menu"
                aria-label={t('header.switchWorkspace')}
                className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 transition-colors shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <Layers className="w-4 h-4 text-slate-600 shrink-0" />
                <span className="hidden sm:inline max-w-[96px] md:max-w-none truncate">
                  {t('header.switchWorkspace')}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              </button>

              {showWorkspaceMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 sm:w-80 rounded-xl bg-white shadow-xl ring-1 ring-black/5 p-2 z-50 border border-slate-100 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                  <div className="px-3 py-2 border-b border-slate-100 mb-1">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                      {t('header.selectWorkspace')}
                    </p>
                  </div>
                  <div className="space-y-1">
                    {workspaces.map((ws) => {
                      const isCurrent = ws.type === activeWorkspace;
                      const Icon = ws.icon;
                      return (
                        <button
                          key={ws.type}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSwitchWorkspace(ws.type)}
                          className={`w-full flex items-start p-2.5 rounded-lg text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                            isCurrent
                              ? 'bg-slate-100 font-semibold'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div
                            className={`p-2 rounded-lg mr-3 ${
                              isCurrent ? 'bg-white shadow-sm' : 'bg-slate-100'
                            }`}
                          >
                            <Icon className={`w-5 h-5 ${ws.color}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {ws.label}
                              </span>
                              {isCurrent && (
                                <CheckCircle className="w-4 h-4 text-emerald-600 ml-1 flex-shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate">{ws.sublabel}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => {
                        setShowWorkspaceMenu(false);
                        navigate('/workspace-select');
                      }}
                      className="w-full text-center py-1.5 text-xs font-medium text-teal-600 hover:text-teal-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded"
                    >
                      {t('header.viewPurposeHub')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Notifications Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowNotifications(!showNotifications)}
                aria-label={t('header.notifications')}
                aria-expanded={showNotifications}
                className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                title={t('header.notifications')}
              >
                <span className="relative inline-flex">
                  <Bell className="w-5 h-5" />
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-teal-500 rounded-full ring-2 ring-white" />
                </span>
              </button>

              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-100 p-3 z-50 animate-in fade-in">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {t('header.notifications')}
                    </span>
                    <span className="text-[11px] font-semibold text-teal-600">
                      {t('header.newCount')}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="p-2 bg-teal-50/70 border border-teal-100 rounded-lg">
                      <p className="font-semibold text-slate-800">{t('header.notifSkillTitle')}</p>
                      <p className="text-slate-600">{t('header.notifSkillDesc')}</p>
                    </div>
                    <div className="p-2 bg-slate-50 border border-slate-100 rounded-lg">
                      <p className="font-semibold text-slate-800">{t('header.notifMeetingTitle')}</p>
                      <p className="text-slate-600">{t('header.notifMeetingDesc')}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Menu */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowUserMenu(!showUserMenu)}
                aria-expanded={showUserMenu}
                aria-haspopup="menu"
                aria-label={t('header.profileSecurity')}
                className="flex items-center space-x-1.5 sm:space-x-2 p-1 sm:p-1.5 rounded-lg hover:bg-slate-100 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <div className="w-8 h-8 rounded-full bg-slate-900 text-teal-400 font-bold flex items-center justify-center text-xs shadow-inner shrink-0">
                  {user?.fullName?.charAt(0) || 'U'}
                </div>
                <div className="hidden md:flex flex-col text-left">
                  <span className="text-xs font-bold text-slate-900 leading-tight">
                    {user?.fullName || 'User'}
                  </span>
                  <span className="text-[10px] text-slate-500 font-medium">
                    {user?.intendedRole
                      ? t(`roles.${user.intendedRole}`, { defaultValue: user.intendedRole.replace('_', ' ') })
                      : 'Member'}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {showUserMenu && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl bg-white shadow-xl border border-slate-100 p-2 z-50 animate-in fade-in"
                >
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900">{user?.fullName}</p>
                    <p className="text-xs text-slate-500 truncate">{user?.email}</p>
                    <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded-md">
                      {user?.intendedRole
                        ? t(`roles.${user.intendedRole}`, { defaultValue: user.intendedRole })
                        : ''}
                    </span>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowUserMenu(false);
                        navigate('/workspace-select');
                      }}
                      className="w-full flex items-center px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                    >
                      <Sparkles className="w-4 h-4 mr-2 text-teal-600" />
                      {t('header.workspacePurposeHub')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setShowUserMenu(false);
                        navigate('/profile');
                      }}
                      className="w-full flex items-center px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                    >
                      <User className="w-4 h-4 mr-2 text-slate-500" />
                      {t('header.profileSecurity')}
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      {t('header.signOut')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
