import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { CourseCategory, Skill } from '../../types';
import { formatDateIN, formatNumberIN } from '../../utils/formatters';
import {
  PlusCircle,
  BookOpen,
  CheckCircle,
  Award,
  Users,
  TrendingUp,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

export const TrainerDashboard: React.FC = () => {
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [overview, setOverview] = useState<any>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);

  // Course Authoring Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [difficulty, setDifficulty] = useState('BEGINNER');
  const [durationHours, setDurationHours] = useState(3.0);
  const [objectives, setObjectives] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      setLoadingOverview(true);
      const [overviewRes, cats, jobs] = await Promise.all([
        api.get<any>('/lms/trainer/overview'),
        api.get<CourseCategory[]>('/lms/categories'),
        api.get<any[]>('/employment/jobs').catch(() => []),
      ]);

      setOverview(overviewRes);
      setCategories(cats);
      if (cats.length > 0) setCategoryId(cats[0].id);

      const allSkills: Skill[] = [];
      (jobs || []).forEach((j) => {
        j.jobSkills?.forEach((js: any) => {
          if (!allSkills.some((s) => s.id === js.skill.id)) {
            allSkills.push(js.skill);
          }
        });
      });
      setSkills(allSkills);
    } catch (err) {
      console.error('Failed to load trainer overview:', err);
    } finally {
      setLoadingOverview(false);
    }
  };

  const handleToggleSkill = (skillId: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);

    try {
      setSubmitting(true);
      await api.post('/lms/course', {
        title,
        description,
        categoryId,
        difficulty,
        durationHours,
        objectives,
        skillIds: selectedSkills,
      });

      setSuccessMsg(`"${title}"`);
      setTitle('');
      setDescription('');
      setObjectives('');
      setSelectedSkills([]);
      await fetchInitialData();
    } catch (err: any) {
      alert(err.message || 'Failed to create course.');
    } finally {
      setSubmitting(false);
    }
  };

  const stats = overview?.stats || {
    activeCourses: 0,
    enrolledLearners: 0,
    avgCompletionRate: 0,
    assessmentPassRate: 0,
  };
  const managedCourses = overview?.courses || [];
  const recentSubmissions = overview?.recentSubmissions || [];

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
          <PlusCircle className="w-6 h-6 mr-2 text-teal-600 shrink-0" />
          <span>{t('dashboard:trainer.title')}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">{t('dashboard:trainer.subtitle')}</p>
      </div>

      {/* Trainer KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:trainer.activeCourses')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.activeCourses, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:trainer.enrolledLearners')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.enrolledLearners, i18n.language)}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:trainer.avgCompletionRate')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.avgCompletionRate}%</p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:trainer.assessmentPassRate')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">{stats.assessmentPassRate}%</p>
        </div>
      </div>

      {/* Managed Courses Table */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          {t('dashboard:trainer.myCoursesTitle')}
        </h2>

        {loadingOverview ? (
          <div className="py-8 text-center text-xs text-slate-400">{t('common:actions.loading')}</div>
        ) : managedCourses.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 pr-4">{t('dashboard:trainer.colCourse')}</th>
                  <th className="py-3 px-3">{t('dashboard:trainer.colLessons')}</th>
                  <th className="py-3 px-3">{t('dashboard:trainer.colEnrolled')}</th>
                  <th className="py-3 px-3">{t('dashboard:trainer.colCompletion')}</th>
                  <th className="py-3 px-3">{t('dashboard:trainer.colPassRate')}</th>
                  <th className="py-3 pl-3 text-right">{t('dashboard:trainer.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {managedCourses.map((c: any) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <p className="font-bold text-slate-900">{c.title}</p>
                      <p className="text-[11px] text-slate-500">{c.categoryName} • {c.difficulty}</p>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-700">{c.lessonsCount}</td>
                    <td className="py-3 px-3 font-semibold text-slate-700">{c.enrolledCount}</td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 font-bold">
                        {c.avgCompletionRate}%
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 font-bold">
                        {c.assessmentPassRate}%
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <Link
                        to={`/lms/course/${c.slug || c.id}`}
                        className="inline-flex items-center text-teal-600 hover:text-teal-800 font-bold"
                      >
                        {t('dashboard:trainer.manageCourse')}
                        <ArrowRight className="w-3.5 h-3.5 ml-1" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-slate-500">
            {t('dashboard:trainer.noCourses')}
          </div>
        )}
      </div>

      {/* Recent Learner Assessment Attempts */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900 mb-4">
          {t('dashboard:trainer.recentAttemptsTitle')}
        </h2>

        {recentSubmissions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentSubmissions.map((sub: any) => (
              <div
                key={sub.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">{sub.learnerName}</p>
                  <p className="text-[11px] text-slate-500 truncate">
                    {sub.courseTitle} — {sub.assessmentTitle}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {formatDateIN(sub.submittedAt, i18n.language)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-black text-slate-900">{sub.score}%</p>
                  <span
                    className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      sub.passed
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {sub.passed ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 mr-1" />
                        {t('dashboard:trainer.passed')}
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-3 h-3 mr-1" />
                        {t('dashboard:trainer.needsRetake')}
                      </>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 py-4 text-center">{t('dashboard:trainer.noAttempts')}</p>
        )}
      </div>

      {/* Course Creator Form */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">{t('dashboard:trainer.createSectionTitle')}</h2>

        {successMsg && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center font-semibold">
            <CheckCircle className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
            <span>{successMsg} — {t('dashboard:trainer.createBtn')}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              {t('dashboard:trainer.courseTitle')}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Cooperative Cold Storage Management & IoT Sensor Calibration"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('dashboard:trainer.category')}
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('dashboard:trainer.difficulty')}
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              >
                <option value="BEGINNER">Beginner</option>
                <option value="INTERMEDIATE">Intermediate</option>
                <option value="ADVANCED">Advanced</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                {t('dashboard:trainer.duration')}
              </label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              {t('dashboard:trainer.description')}
            </label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Provide a comprehensive overview of skills covered in this capacity building course..."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
              {t('dashboard:trainer.objectives')}
            </label>
            <input
              type="text"
              value={objectives}
              onChange={(e) => setObjectives(e.target.value)}
              placeholder="e.g. Statutory compliance, Double-entry ledger balance, Dividend auditing"
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              {t('dashboard:trainer.skillsLabel')}
            </label>
            <div className="flex flex-wrap gap-2">
              {skills.map((s) => {
                const isSelected = selectedSkills.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleToggleSkill(s.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      isSelected
                        ? 'bg-teal-50 border-teal-500 text-teal-900 shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '}
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-md transition-all disabled:opacity-50"
            >
              {submitting ? t('dashboard:trainer.creating') : t('dashboard:trainer.createBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
