import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { formatDateIN, formatNumberIN } from '../../utils/formatters';
import {
  Building2,
  Plus,
  Users,
  Briefcase,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Award,
  X,
  MapPin,
} from 'lucide-react';

export const EmployerPortal: React.FC = () => {
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showPostModal, setShowPostModal] = useState(false);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [updatingAppId, setUpdatingAppId] = useState<string | null>(null);

  // New Job Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [requirements, setRequirements] = useState('');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [experienceYears, setExperienceYears] = useState(1);
  const [location, setLocation] = useState('Bengaluru / Karnataka');
  const [salaryRange, setSalaryRange] = useState('₹4,50,000 - ₹6,50,000');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchEmployerData();
  }, []);

  const fetchEmployerData = async () => {
    try {
      setLoading(true);
      const res = await api.get<any>('/employment/employer/overview');
      setData(res);
    } catch (err) {
      console.error('Failed to load employer overview:', err);
    } finally {
      setLoading(false);
    }
  };

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await api.post('/employment/employer/job', {
        title,
        description,
        requirements,
        employmentType,
        experienceYears,
        location,
        salaryRange,
      });

      setShowPostModal(false);
      setTitle('');
      setDescription('');
      setRequirements('');
      await fetchEmployerData();
    } catch (err: any) {
      alert(err.message || 'Failed to post vacancy.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (appId: string, status: string) => {
    try {
      setUpdatingAppId(appId);
      await api.patch(`/employment/employer/application/${appId}/status`, {
        status,
        employerNotes: `Candidate moved to ${status} stage by recruiter review.`,
      });
      window.dispatchEvent(new CustomEvent('hexora:refresh-notifications'));
      await fetchEmployerData();
    } catch (err: any) {
      alert(err.message || 'Failed to update status.');
    } finally {
      setUpdatingAppId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-slate-200 rounded-2xl"></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-xl"></div>
          ))}
        </div>
      </div>
    );
  }

  const stats = data?.stats || {
    totalJobs: 0,
    activeJobs: 0,
    totalApplicants: 0,
    shortlistedCount: 0,
    interviewCount: 0,
    offeredCount: 0,
  };
  const jobs = data?.jobs || [];
  const applicants = data?.applicants || [];

  const filteredApplicants =
    stageFilter === 'ALL'
      ? applicants
      : applicants.filter((a: any) => a.status === stageFilter);

  const stageOptions = ['ALL', 'APPLIED', 'SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED'];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
            <Building2 className="w-6 h-6 mr-2 text-emerald-600 shrink-0" />
            <span>{t('dashboard:employer.title')}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{t('dashboard:employer.subtitle')}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowPostModal(true)}
          className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-sm inline-flex items-center self-start shrink-0"
        >
          <Plus className="w-4 h-4 mr-1.5 text-emerald-400" />
          {t('dashboard:employer.postVacancy')}
        </button>
      </div>

      {/* Employer KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employer.totalJobs')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <Briefcase className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.activeJobs, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employer.totalApplicants')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.totalApplicants, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employer.shortlisted')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.shortlistedCount, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:employer.offeredCount')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.interviewCount + stats.offeredCount, i18n.language)}
          </p>
        </div>
      </div>

      {/* Candidate Pipeline */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            {t('dashboard:employer.pipelineTitle')}
          </h2>

          <div className="flex flex-wrap gap-1.5">
            {stageOptions.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStageFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  stageFilter === st
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {st === 'ALL'
                  ? t('dashboard:employer.filterAllStages')
                  : t(`dashboard:employment.stage.${st}`, { defaultValue: st })}
              </button>
            ))}
          </div>
        </div>

        {filteredApplicants.length > 0 ? (
          <div className="space-y-3">
            {filteredApplicants.map((app: any) => {
              const verifiedSkills = (app.candidateProfile?.candidateSkills || []).filter(
                (cs: any) => cs.isVerified
              );
              const certs = app.candidateProfile?.user?.certificates || [];

              return (
                <div
                  key={app.id}
                  className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-extrabold text-slate-900">
                        {app.candidateProfile?.user?.fullName}
                      </p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">
                        {t(`dashboard:employment.stage.${app.status}`, { defaultValue: app.status })}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">
                      {app.jobPosting?.title} • {app.candidateProfile?.user?.email} •{' '}
                      {formatDateIN(app.appliedAt, i18n.language)}
                    </p>

                    {(verifiedSkills.length > 0 || certs.length > 0) && (
                      <div className="pt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-teal-700 flex items-center mr-1">
                          <ShieldCheck className="w-3.5 h-3.5 mr-0.5" />
                          {t('dashboard:employer.verifiedLmsBadges')}:
                        </span>
                        {verifiedSkills.map((vs: any) => (
                          <span
                            key={vs.id}
                            className="px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-semibold"
                          >
                            ✓ {vs.skill?.name}
                          </span>
                        ))}
                        {certs.map((c: any) => (
                          <span
                            key={c.id}
                            className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold inline-flex items-center"
                          >
                            <Award className="w-3 h-3 mr-0.5" />
                            {c.course?.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Stage Action Buttons */}
                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    {(['SHORTLISTED', 'INTERVIEW', 'OFFERED', 'REJECTED'] as const).map((nextStage) => (
                      <button
                        key={nextStage}
                        type="button"
                        disabled={updatingAppId === app.id || app.status === nextStage}
                        onClick={() => handleUpdateStatus(app.id, nextStage)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-40 ${
                          nextStage === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                            : 'bg-white text-slate-800 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200'
                        }`}
                      >
                        {t(`dashboard:employment.stage.${nextStage}`)}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-8 text-center">
            {t('dashboard:employer.noApplicants')}
          </p>
        )}
      </div>

      {/* Active Job Postings */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          {t('dashboard:employer.activePostingsTitle')}
        </h2>
        {jobs.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {jobs.map((job: any) => (
              <div key={job.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{job.title}</h3>
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                    {job._count?.applications || 0} {t('dashboard:employer.totalApplicants')}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 flex items-center">
                  <MapPin className="w-3.5 h-3.5 mr-1 shrink-0" />
                  {job.location} • {job.salaryRange}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-6 text-center">{t('dashboard:employer.noPostings')}</p>
        )}
      </div>

      {/* Post New Vacancy Modal */}
      {showPostModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-bold text-slate-900">{t('dashboard:employer.modalTitle')}</h3>
              <button
                type="button"
                onClick={() => setShowPostModal(false)}
                aria-label={t('common:actions.cancel')}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePostJob} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:employer.jobTitleLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Cooperative Dairy Cold-Chain Supervisor"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:employer.locationLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:employer.salaryLabel')}
                  </label>
                  <input
                    type="text"
                    value={salaryRange}
                    onChange={(e) => setSalaryRange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:employer.employmentTypeLabel')}
                  </label>
                  <select
                    value={employmentType}
                    onChange={(e) => setEmploymentType(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="FULL_TIME">Full Time</option>
                    <option value="PART_TIME">Part Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="INTERNSHIP">Internship</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                    {t('dashboard:employer.experienceLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:employer.descriptionLabel')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  {t('dashboard:employer.requirementsLabel')}
                </label>
                <input
                  type="text"
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPostModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t('common:actions.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                >
                  {submitting ? t('common:actions.loading') : t('dashboard:employer.publishJobBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
