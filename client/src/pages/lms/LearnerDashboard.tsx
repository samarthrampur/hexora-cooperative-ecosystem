import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useAIAdvisor } from '../../context/AIAdvisorContext';
import { api } from '../../services/api';
import { formatDateIN, formatNumberIN } from '../../utils/formatters';
import {
  GraduationCap,
  BookOpen,
  Award,
  CheckCircle,
  Clock,
  ArrowRight,
  Sparkles,
  Bot,
  CheckSquare,
  ShieldCheck,
} from 'lucide-react';

export const LearnerDashboard: React.FC = () => {
  const { user } = useAuth();
  const { openAdvisor } = useAIAdvisor();
  const { t, i18n } = useTranslation(['dashboard', 'common']);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const res = await api.get<any>('/lms/learner/overview');
      setData(res);
    } catch (err) {
      console.error('Failed to load LMS learner overview:', err);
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
    totalEnrolled: 0,
    ongoingCount: 0,
    completedCount: 0,
    lessonsCompleted: 0,
    totalLessonsInEnrolled: 0,
    assessmentsPassed: 0,
    certificatesEarned: 0,
  };

  const continueLearning = data?.continueLearning || [];
  const upcomingAssessments = data?.upcomingAssessments || [];
  const certificates = data?.certificates || [];
  const verifiedSkills = data?.verifiedSkills || [];
  const recommendedCourses = data?.recommendedCourses || [];

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-teal-900 to-slate-900 text-white p-6 sm:p-8 shadow-xl">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-500/30 text-teal-300 text-xs font-bold uppercase tracking-wider mb-3">
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span>{t('dashboard:lms.bannerBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t('dashboard:lms.welcome', { name: user?.fullName || t('common:roles.LEARNER') })}
          </h1>
          <p className="mt-2 text-sm text-slate-300 leading-relaxed">
            {t('dashboard:lms.subtitle')}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              to="/lms/courses"
              className="px-4 py-2 bg-teal-500 hover:bg-teal-600 text-slate-950 text-xs font-bold rounded-lg shadow-md transition-colors inline-flex items-center"
            >
              <BookOpen className="w-4 h-4 mr-1.5 shrink-0" />
              {t('dashboard:lms.exploreCatalogue')}
            </Link>
            <button
              type="button"
              onClick={() => openAdvisor('LMS')}
              className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-lg transition-colors inline-flex items-center border border-white/20"
            >
              <Bot className="w-4 h-4 mr-1.5 text-teal-400 shrink-0" />
              {t('dashboard:lms.askTutor')}
            </button>
          </div>
        </div>
        <div className="absolute -right-10 -bottom-10 w-72 h-72 bg-teal-500/20 rounded-full blur-3xl pointer-events-none"></div>
      </div>

      {/* KPI Stats Cards (mobile-safe flex-1 min-w-0 + shrink-0 icons) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:lms.enrolledCourses')}
            </span>
            <div className="p-2 bg-teal-50 text-teal-600 rounded-lg shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.totalEnrolled, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {formatNumberIN(stats.ongoingCount, i18n.language)} {t('dashboard:lms.inProgress')}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:lms.lessonsCompleted')}
            </span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.lessonsCompleted, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {t('dashboard:lms.lessonsProgress', {
              done: stats.lessonsCompleted,
              total: stats.totalLessonsInEnrolled,
            })}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:lms.assessmentsPassed')}
            </span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
              <CheckCircle className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.assessmentsPassed, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500 truncate">
            {formatNumberIN(stats.completedCount, i18n.language)} {t('dashboard:lms.completed')}
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 min-w-0 flex-1 leading-snug">
              {t('dashboard:lms.certificatesEarned')}
            </span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg shrink-0">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900">
            {formatNumberIN(stats.certificatesEarned, i18n.language)}
          </p>
          <p className="mt-1 text-[11px] text-teal-600 font-semibold truncate">
            {t('dashboard:lms.verifiedSkills')}
          </p>
        </div>
      </div>

      {/* Continue Learning Section */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900">{t('dashboard:lms.continueLearning')}</h2>
            <p className="text-xs text-slate-500">{t('dashboard:lms.continueSubtitle')}</p>
          </div>
          <Link to="/lms/my-courses" className="text-xs font-bold text-teal-600 hover:text-teal-700 shrink-0">
            {t('common:actions.viewAll')} →
          </Link>
        </div>

        {continueLearning.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {continueLearning.map((enr: any) => (
              <div
                key={enr.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs hover:border-teal-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-2 gap-2">
                    <span className="font-semibold text-teal-600 bg-teal-50 px-2 py-0.5 rounded truncate">
                      {enr.course.category?.name || 'General'}
                    </span>
                    <span className="shrink-0">
                      {t('dashboard:lms.lessonsProgress', {
                        done: enr.course.completedLessonsCount,
                        total: enr.course.lessonsCount,
                      })}
                    </span>
                  </div>
                  <h3 className="font-bold text-slate-900 text-base leading-snug">
                    {enr.course.title}
                  </h3>
                  {enr.nextLesson && (
                    <p className="text-xs text-teal-700 font-medium mt-1.5 truncate">
                      {t('dashboard:lms.nextLesson', { title: enr.nextLesson.title })}
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-slate-500 font-medium">{t('dashboard:lms.progress')}</span>
                    <span className="font-bold text-teal-700">{Math.round(enr.progressPercent)}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-500 rounded-full transition-all"
                      style={{ width: `${Math.round(enr.progressPercent)}%` }}
                    />
                  </div>
                  <Link
                    to={`/lms/course/${enr.course.slug || enr.course.id}`}
                    className="mt-4 w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg inline-flex items-center justify-center transition-colors"
                  >
                    <span>{t('dashboard:lms.resumeCourse')}</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5 text-teal-400" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-700">{t('dashboard:lms.noEnrollments')}</p>
            <Link
              to="/lms/courses"
              className="mt-3 inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg"
            >
              {t('dashboard:lms.browseCourses')}
            </Link>
          </div>
        )}
      </div>

      {/* Assessments & Verified Skills Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming / Course Assessments */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center min-w-0">
              <CheckSquare className="w-4 h-4 mr-2 text-teal-600 shrink-0" />
              <span className="truncate">{t('dashboard:lms.upcomingAssessments')}</span>
            </h2>
            <Link to="/lms/assessments" className="text-xs font-bold text-teal-600 hover:text-teal-700 shrink-0">
              {t('dashboard:lms.viewAllAssessments')} →
            </Link>
          </div>

          {upcomingAssessments.length > 0 ? (
            <div className="space-y-3">
              {upcomingAssessments.map((a: any) => (
                <div
                  key={a.id}
                  className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{a.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{a.courseTitle}</p>
                    <div className="mt-1 flex items-center gap-2 text-[10px]">
                      <span className="text-slate-500">{t('dashboard:lms.passingScore', { score: a.passingScore })}</span>
                      {a.passed ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                          {t('dashboard:lms.passedBadge', { score: a.bestScore })}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                          {t('dashboard:lms.notAttempted')}
                        </span>
                      )}
                    </div>
                  </div>
                  <Link
                    to={`/lms/assessment/${a.id}`}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shrink-0"
                  >
                    {t('dashboard:lms.takeQuiz')}
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4 text-center">{t('dashboard:lms.noEnrollments')}</p>
          )}
        </div>

        {/* Verified Skills & Certificates */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center min-w-0">
              <ShieldCheck className="w-4 h-4 mr-2 text-teal-600 shrink-0" />
              <span className="truncate">{t('dashboard:lms.verifiedSkills')}</span>
            </h2>
            <Link to="/lms/certificates" className="text-xs font-bold text-teal-600 hover:text-teal-700 shrink-0">
              {t('common:actions.viewAll')} →
            </Link>
          </div>

          {verifiedSkills.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-4">
              {verifiedSkills.map((vs: any) => (
                <span
                  key={vs.id}
                  className="inline-flex items-center px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold"
                >
                  <CheckCircle className="w-3 h-3 mr-1 text-teal-600 shrink-0" />
                  {vs.skill?.name}
                </span>
              ))}
            </div>
          )}

          {certificates.length > 0 ? (
            <div className="space-y-2.5">
              {certificates.slice(0, 4).map((cert: any) => (
                <Link
                  key={cert.id}
                  to={`/lms/certificate/${cert.certificateNumber}`}
                  className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/70 hover:border-amber-300 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">{cert.course?.title}</p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      {cert.certificateNumber} • {formatDateIN(cert.issuedAt, i18n.language)}
                    </p>
                  </div>
                  <Award className="w-5 h-5 text-amber-600 shrink-0" />
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-4 text-center">{t('dashboard:lms.noCertificates')}</p>
          )}
        </div>
      </div>

      {/* Recommended Courses */}
      {recommendedCourses.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-slate-900 flex items-center">
              <Sparkles className="w-4 h-4 mr-2 text-teal-600" />
              {t('dashboard:lms.recommendedCourses')}
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recommendedCourses.map((c: any) => (
              <div
                key={c.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs hover:border-teal-300 transition-all flex flex-col justify-between"
              >
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {c.category?.name || 'Course'}
                  </span>
                  <h3 className="font-bold text-slate-900 text-sm mt-2 line-clamp-2">{c.title}</h3>
                </div>
                <Link
                  to={`/lms/course/${c.slug || c.id}`}
                  className="mt-4 text-xs font-bold text-teal-600 hover:text-teal-700 inline-flex items-center"
                >
                  {t('dashboard:lms.viewCourse')} <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
