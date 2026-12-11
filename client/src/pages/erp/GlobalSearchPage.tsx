import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../../services/api';
import { Search, ArrowRight } from 'lucide-react';

export const GlobalSearchPage: React.FC = () => {
  const { t } = useTranslation(['erp', 'common']);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    try {
      setLoading(true);
      setHasSearched(true);
      const res = await api.get<{ results: any[] }>(
        `/erp/foundation/search?q=${encodeURIComponent(query.trim())}`
      );
      setResults(res.results || []);
    } catch (err) {
      console.error('Global search error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center">
          <Search className="w-6 h-6 mr-2 text-blue-700 shrink-0" />
          <span>{t('erp:search.title')}</span>
        </h1>
        <p className="text-xs text-slate-500 mt-1">{t('erp:search.subtitle')}</p>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('erp:search.placeholder')}
          className="flex-1 px-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        />
        <button
          type="submit"
          disabled={loading || query.trim().length < 2}
          className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl disabled:opacity-50 shrink-0"
        >
          {loading ? t('common:actions.loading') : t('erp:search.searchBtn')}
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
        {!hasSearched ? (
          <p className="text-xs text-slate-500 text-center py-8">{t('erp:search.noQuery')}</p>
        ) : results.length > 0 ? (
          <div className="divide-y divide-slate-100">
            {results.map((r) => (
              <Link
                key={`${r.category}-${r.id}`}
                to={r.route}
                className="py-3.5 px-2 flex items-center justify-between gap-3 hover:bg-slate-50 rounded-lg transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-blue-50 text-blue-800">
                    {r.category}
                  </span>
                  <p className="text-xs font-bold text-slate-900 mt-1 truncate">{r.title}</p>
                  <p className="text-[11px] text-slate-500 truncate">{r.subtitle}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500 text-center py-8">{t('erp:search.empty')}</p>
        )}
      </div>
    </div>
  );
};
