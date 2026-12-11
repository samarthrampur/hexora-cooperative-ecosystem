import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Layers, ArrowLeft, Info } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

interface ModulePlaceholderProps {
  title: string;
  wave: string;
  dependencies: string[];
  icon?: React.ComponentType<{ className?: string }>;
}

export const ModulePlaceholder: React.FC<ModulePlaceholderProps> = ({
  title,
  wave,
  dependencies,
  icon: Icon = Layers,
}) => {
  const { t } = useTranslation('erp');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-blue-50 text-blue-700 shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                {t('planned.bannerBadge', { wave })}
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{title}</h1>
            </div>
          </div>
          <StatusBadge status="PLANNED" label={t('badges.planned')} />
        </div>

        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex items-start gap-3">
          <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-xs font-bold text-amber-900">{t('planned.noticeTitle')}</p>
            <p className="text-xs text-amber-800 mt-1 leading-relaxed">
              {t('planned.noticeDesc', { wave })}
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            {t('planned.dependenciesLabel')}
          </p>
          <div className="flex flex-wrap gap-2">
            {dependencies.map((dep) => (
              <span
                key={dep}
                className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold border border-slate-200"
              >
                {dep}
              </span>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <Link
            to="/erp/dashboard"
            className="inline-flex items-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg"
          >
            <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
            {t('planned.backToOverview')}
          </Link>
        </div>
      </div>
    </div>
  );
};
