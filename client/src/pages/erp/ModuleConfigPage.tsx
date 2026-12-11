import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/erp/StatusBadge';
import { Sliders, Lock, CheckCircle2 } from 'lucide-react';

interface ErpModuleConfigItem {
  moduleKey: string;
  moduleName: string;
  category: string;
  status: 'ACTIVE' | 'PLANNED';
  wave: string;
  isEnabled: boolean;
  coreRequired?: boolean;
}

export const ModuleConfigPage: React.FC = () => {
  const { t } = useTranslation(['erp', 'common']);
  const [modules, setModules] = useState<ErpModuleConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    fetchModules();
  }, []);

  const fetchModules = async () => {
    try {
      setLoading(true);
      const res = await api.get<{ modules: ErpModuleConfigItem[] }>('/erp/foundation/modules');
      setModules(res.modules || []);
    } catch (err) {
      console.error('Failed to load modules:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = async (mod: ErpModuleConfigItem) => {
    if (mod.coreRequired) return;
    try {
      setTogglingKey(mod.moduleKey);
      setFeedback(null);
      await api.patch(`/erp/foundation/modules/${mod.moduleKey}`, {
        isEnabled: !mod.isEnabled,
      });
      setModules((prev) =>
        prev.map((m) => (m.moduleKey === mod.moduleKey ? { ...m, isEnabled: !m.isEnabled } : m))
      );
      setFeedback(`${mod.moduleName}: ${!mod.isEnabled ? t('erp:modules.enabled') : t('erp:modules.disabled')}`);
    } catch (err: any) {
      alert(err.message || 'Unable to update module configuration.');
    } finally {
      setTogglingKey(null);
    }
  };

  const categories = Array.from(new Set(modules.map((m) => m.category)));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
          <Sliders className="w-6 h-6 mr-2 text-blue-700 shrink-0" />
          <span>{t('erp:modules.title')}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">{t('erp:modules.subtitle')}</p>
      </div>

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-slate-200 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((cat) => (
            <div key={cat} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                {cat}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {modules
                  .filter((m) => m.category === cat)
                  .map((mod) => (
                    <div
                      key={mod.moduleKey}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-extrabold text-slate-900">{mod.moduleName}</p>
                          <StatusBadge
                            status={mod.status}
                            label={mod.status === 'ACTIVE' ? t('erp:badges.active') : t('erp:badges.planned')}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 mt-1">
                          {mod.coreRequired
                            ? t('erp:modules.coreLocked')
                            : mod.status === 'PLANNED'
                            ? t('erp:modules.plannedNote', { wave: mod.wave })
                            : mod.moduleKey}
                        </p>
                      </div>

                      {mod.coreRequired ? (
                        <span className="p-2 text-slate-400" title={t('erp:modules.coreLocked')}>
                          <Lock className="w-4 h-4" />
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={togglingKey === mod.moduleKey}
                          onClick={() => handleToggle(mod)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                            mod.isEnabled
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                          }`}
                        >
                          {mod.isEnabled ? t('erp:modules.enabled') : t('erp:modules.disabled')}
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
