import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import confetti from 'canvas-confetti';
import { api } from '../../services/api';
import {
  Award,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  BookOpen,
  CheckSquare,
} from 'lucide-react';

export const AssessmentsPage: React.FC = () => {
  const { assessmentId } = useParams<{ assessmentId: string }>();

  const [catalog, setCatalog] = useState<any[]>([]);
  const [assessment, setAssessment] = useState<any>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    setResult(null);
    setAnswers({});
    if (assessmentId) {
      fetchAssessment(assessmentId);
    } else {
      fetchAssessmentCatalog();
    }
  }, [assessmentId]);

  const fetchAssessmentCatalog = async () => {
    try {
      setLoading(true);
      const data = await api.get<any[]>('/lms/assessments');
      setCatalog(data);
    } catch (err) {
      console.error('Failed to load assessments catalog:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAssessment = async (targetId: string) => {
    try {
      setLoading(true);
      const courses = await api.get<any[]>('/lms/courses');
      let targetAssess: any = null;
      for (const c of courses) {
        const fullCourse = await api.get<any>(`/lms/course/${c.id}`);
        const found = fullCourse.assessments?.find((a: any) => a.id === targetId);
        if (found) {
          targetAssess = { ...found, courseTitle: fullCourse.title };
          break;
        }
      }
      setAssessment(targetAssess);
    } catch (err) {
      console.error('Failed to load assessment:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectOption = (questionId: string, option: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessment) return;

    try {
      setSubmitting(true);
      const res = await api.post<any>(`/lms/assessment/${assessment.id}/submit`, { answers });
      setResult(res);

      if (res.passed) {
        // Trigger celebratory confetti!
        confetti({
          particleCount: 120,
          spread: 70,
          origin: { y: 0.6 },
        });
      }
    } catch (err: any) {
      alert(err.message || 'Failed to submit assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (!assessmentId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
            <CheckSquare className="w-6 h-6 mr-2 text-teal-600" />
            Assessments & Certification Quizzes
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete course assessments to earn official HEXORA certificates and verify skills on your Employment profile.
          </p>
        </div>

        {catalog.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {catalog.map((item) => {
              const latestSub = item.submissions?.[0];
              const isPassed = latestSub?.passed;
              const isEnrolled = item.course?.enrollments?.length > 0;

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs hover:border-teal-300 transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                        {item.course?.category?.name || 'Capacity Building'}
                      </span>
                      {latestSub ? (
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full flex items-center ${
                            isPassed
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {isPassed ? (
                            <>
                              <CheckCircle2 className="w-3 h-3 mr-1" />
                              Passed ({latestSub.score}%)
                            </>
                          ) : (
                            <>
                              <AlertCircle className="w-3 h-3 mr-1" />
                              Last Score: {latestSub.score}%
                            </>
                          )}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Not Attempted
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs font-semibold text-teal-700 mt-1 flex items-center">
                      <BookOpen className="w-3.5 h-3.5 mr-1 flex-shrink-0" />
                      {item.course?.title}
                    </p>
                    {item.description && (
                      <p className="text-xs text-slate-500 mt-2 line-clamp-2">{item.description}</p>
                    )}

                    <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-medium">
                      <span>{item._count?.questions || 0} Questions</span>
                      <span>•</span>
                      <span className="inline-flex items-center">
                        <Clock className="w-3 h-3 mr-1 text-slate-400" />
                        {item.timeLimitMinutes} mins
                      </span>
                      <span>•</span>
                      <span>Pass: {item.passingScore}%</span>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                    <Link
                      to={`/lms/course/${item.course?.slug || item.course?.id}`}
                      className="text-xs font-semibold text-slate-600 hover:text-teal-700"
                    >
                      {isEnrolled ? 'Review Course' : 'View Course'}
                    </Link>

                    <Link
                      to={`/lms/assessment/${item.id}`}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-xs inline-flex items-center transition-colors"
                    >
                      <span>{latestSub ? 'Retake Assessment' : 'Start Assessment'}</span>
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5 text-teal-400" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
            <CheckSquare className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">No assessments available yet</h3>
            <p className="text-xs text-slate-500 mt-1">
              Explore the course catalogue to enroll in capacity building programmes.
            </p>
            <Link
              to="/lms/courses"
              className="mt-4 inline-flex items-center px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg shadow-sm"
            >
              Browse Courses
            </Link>
          </div>
        )}
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="p-8 text-center bg-white rounded-2xl border border-slate-200">
        <p className="text-base font-bold text-slate-800">Assessment not found</p>
        <Link to="/lms/assessments" className="mt-2 text-xs text-teal-600 font-bold inline-block">
          ← Back to Assessments
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Assessment Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center space-x-2 text-xs text-slate-500 mb-1">
          <Link to="/lms/dashboard" className="hover:text-teal-600">
            LMS
          </Link>
          <span>/</span>
          <span>{assessment.courseTitle}</span>
        </div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight">
          {assessment.title}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          Passing Threshold: <span className="font-bold text-teal-600">{assessment.passingScore}%</span> • Time Limit:{' '}
          <span className="font-semibold text-slate-700">{assessment.timeLimitMinutes} minutes</span>
        </p>
      </div>

      {/* Result Display Card if submitted */}
      {result && (
        <div
          className={`p-6 rounded-2xl border shadow-md ${
            result.passed
              ? 'bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-300'
              : 'bg-rose-50 border-rose-200'
          }`}
        >
          <div className="flex items-start space-x-4">
            <div
              className={`p-3 rounded-2xl ${
                result.passed ? 'bg-emerald-500 text-white shadow-md' : 'bg-rose-500 text-white'
              }`}
            >
              {result.passed ? <Award className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
            </div>
            <div className="flex-1">
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                  result.passed ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'
                }`}
              >
                {result.passed ? 'Assessment Passed' : 'Assessment Incomplete'}
              </span>
              <h2 className="text-xl font-black text-slate-900 mt-1">
                You Scored {result.score}%
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{result.submission?.feedback}</p>

              {result.passed && result.certificate && (
                <div className="mt-4 pt-4 border-t border-emerald-200/60 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-emerald-900">
                    <p className="font-bold flex items-center">
                      <ShieldCheck className="w-4 h-4 mr-1 text-emerald-600" />
                      Certificate #{result.certificate.certificateNumber} Generated!
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      Cross-module sync active: Verified skills applied to your Employment profile.
                    </p>
                  </div>
                  <Link
                    to={`/lms/certificate/${result.certificate.certificateNumber}`}
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-sm"
                  >
                    View Official Certificate →
                  </Link>
                </div>
              )}

              {!result.passed && (
                <button
                  onClick={() => setResult(null)}
                  className="mt-4 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-lg shadow-sm flex items-center"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  Reattempt Assessment
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quiz Form (visible before pass or on retake) */}
      {!result?.passed && (
        <form onSubmit={handleSubmit} className="space-y-5">
          {assessment.questions?.map((q: any, idx: number) => {
            const options: string[] = JSON.parse(q.optionsJson || '[]');
            const selectedOption = answers[q.id];

            return (
              <div key={q.id} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-teal-600 bg-teal-50 px-2 py-0.5 rounded">
                    Question {idx + 1} of {assessment.questions.length}
                  </span>
                  <span className="text-xs text-slate-400 font-medium">{q.points} pt</span>
                </div>

                <p className="text-sm font-bold text-slate-900 mb-4">{q.questionText}</p>

                <div className="space-y-2">
                  {options.map((opt: string) => {
                    const isChecked = selectedOption === opt;
                    return (
                      <label
                        key={opt}
                        onClick={() => handleSelectOption(q.id, opt)}
                        className={`w-full p-3 rounded-xl border flex items-center space-x-3 cursor-pointer transition-all ${
                          isChecked
                            ? 'border-teal-500 bg-teal-50/60 ring-1 ring-teal-500'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={isChecked}
                          onChange={() => handleSelectOption(q.id, opt)}
                          className="h-4 w-4 text-teal-600 focus:ring-teal-500 border-slate-300"
                        />
                        <span className={`text-xs font-medium ${isChecked ? 'text-teal-950 font-bold' : 'text-slate-700'}`}>
                          {opt}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting || Object.keys(answers).length === 0}
              className="px-6 py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center disabled:opacity-50"
            >
              {submitting ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <>
                  <span>Submit Assessment for Grading</span>
                  <ArrowRight className="w-4 h-4 ml-2 text-teal-400" />
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
