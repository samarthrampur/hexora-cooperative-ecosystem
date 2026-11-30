import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { formatDateIN, formatNumberIN } from '../../utils/formatters';
import {
  Briefcase,
  Search,
  Award,
  CheckCircle2,
  Clock,
  ArrowRight,
  Target,
  Building2,
  MapPin,
  Sparkles,
  FileSpreadsheet,
} from 'lucide-react';

export const EmploymentDashboard: React.FC = () => {
  const { user } = useAuth();
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.get<any>('/employment/seeker/overview');
      setData(res);
    } catch (err) {
      console.error('Failed to load seeker overview:', err);
    } finally {
      setLoading(false);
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

  const stats = data?.stats || {
    totalApplications: 0,
    shortlistedOrInterview: 0,
    verifiedSkills: 0,
    totalSkills: 0,
    activeJobsAvailable: 0,
    profileReadinessPercent: 0,
  };
  const recommendedJobs = data?.recommendedJobs || [];
  const applications = data?.applications || [];

  const getStageBadge = (status: string) => {
    if (['SELECTED', 'OFFERED', 'SHORTLISTED'].includes(status)) {
      return 'bg-emerald-100 text-emerald-800';
    }
    if (status === 'INTERVIEW') return 'bg-blue-100 text-blue-800';
    if (status === 'REJECTED') return 'bg-rose-100 text-rose-800';
    return 'bg-amber-100 text-amber-800';
  };

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-emerald-950 to-slate-900 text-white p-6 sm:p-8 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="min-w-0">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
            <Briefcase className="w-3.5 h-3.5 shrink-0" />
            <span>{t('dashboard:employment.bannerBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t('dashboard:employment.welcome', {
              name: user?.fullName || t('common:roles.JOB_SEEKER'),
            })}
          </h1>
          <p className="mt-1 text-xs text-slate-300 max-w-xl">
            {t('dashboard:employment.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            to="/employment/jobs"
            className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold rounded-lg shadow-sm inline-flex items-center transition-colors"
          >
            <Search className="w-4 h-4 mr-1.5" />
            {t('dashboard:employment.discoverVacancies')}
          </Link>
          <Link
            to="/employment/skill-gap"
            className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg border border-white/20 transition-colors inline-flex items-center"
          >
            <Target className="w-4 h-4 mr-1.5 text-teal-300" />
            {t('dashboard:employment.skillGapAnalyzer')}
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employment.activeOpenings')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.activeJobsAvailable, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employment.verifiedSkills')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.verifiedSkills, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employment.applicationsSent')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.totalApplications, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-blue-600 font-semibold truncate">
            {formatNumberIN(stats.shortlistedOrInterview, i18n.language)}{' '}
            {t('dashboard:employment.shortlistedCount')}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employment.profileReadiness')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.profileReadinessPercent}%</p>
        </div>
      </div>

      {/* Recommended Jobs */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 flex items-center">
              <Sparkles className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
              <span className="truncate">{t('dashboard:employment.recommendedMatches')}</span>
            </h2>
          </div>
          <Link to="/employment/jobs" className="text-xs font-bold text-emerald-600 hover:text-emerald-700 shrink-0">
            {t('common:actions.viewAll')} →
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {recommendedJobs.map((job: any) => (
            <div
              key={job.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs hover:shadow-lg transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <Target className="w-3.5 h-3.5 mr-1 text-emerald-600 shrink-0" />
                    {t('dashboard:employment.matchScore', { score: job.matchScore })}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 truncate">
                    {job.employmentType?.replace('_', ' ')}
                  </span>
                </div>

                <h3 className="text-base font-extrabold text-slate-900 leading-snug">{job.title}</h3>
                <p className="text-xs font-semibold text-slate-600 mt-1 flex items-center">
                  <Building2 className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" />
                  <span className="truncate">{job.employer?.companyName}</span>
                </p>
                <p className="text-xs text-slate-500 mt-1 flex items-center">
                  <MapPin className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" />
                  <span className="truncate">{job.location}</span>
                </p>

                {job.matchingReasons?.length > 0 && (
                  <p className="mt-3 text-[11px] text-teal-700 bg-teal-50/70 px-2.5 py-1.5 rounded-lg border border-teal-100">
                    {job.matchingReasons[0]}
                  </p>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 truncate">{job.salaryRange || '—'}</span>
                <Link
                  to={`/employment/job/${job.id}`}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg inline-flex items-center shrink-0"
                >
                  <span>{t('dashboard:employment.viewDetails')}</span>
                  <ArrowRight className="w-3.5 h-3.5 ml-1 text-emerald-400" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Application Tracker */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center">
            <FileSpreadsheet className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
            <span>{t('dashboard:employment.recentApplications')}</span>
          </h2>
          <Link to="/employment/my-applications" className="text-xs font-bold text-emerald-600 hover:text-emerald-700">
            {t('common:actions.viewAll')} →
          </Link>
        </div>

        {applications.length > 0 ? (
          <div className="space-y-3">
            {applications.slice(0, 6).map((app: any) => (
              <div
                key={app.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">{app.jobPosting?.title}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {app.jobPosting?.employer?.companyName} •{' '}
                    {t('dashboard:employment.appliedOn', {
                      date: formatDateIN(app.appliedAt, i18n.language),
                    })}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase self-start sm:self-center shrink-0 ${getStageBadge(
                    app.status
                  )}`}
                >
                  {t(`dashboard:employment.stage.${app.status}`, { defaultValue: app.status })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-6 text-center">
            {t('dashboard:employment.noApplications')}
          </p>
        )}
      </div>
    </div>
  );
};
