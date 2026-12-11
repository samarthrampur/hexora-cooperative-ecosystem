import React from 'react';
import { useTranslation } from 'react-i18next';
import { Search, ArrowUpDown, ChevronLeft, ChevronRight, AlertCircle, RefreshCw } from 'lucide-react';
import { formatNumberIN } from '../../utils/formatters';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  className?: string;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (key: string) => void;
  page?: number;
  limit?: number;
  total?: number;
  onPageChange?: (nextPage: number) => void;
  emptyMessage?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  sortKey,
  sortDir,
  onSortChange,
  page = 1,
  limit = 15,
  total,
  onPageChange,
  emptyMessage,
}: DataTableProps<T>) {
  const { t, i18n } = useTranslation('erp');
  const totalCount = total ?? data.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  const from = totalCount === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, totalCount);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Toolbar */}
      {(onSearchChange || filters) && (
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          {onSearchChange && (
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search ?? ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder || t('table.searchPlaceholder')}
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              />
            </div>
          )}
          {filters && <div className="flex flex-wrap items-center gap-2">{filters}</div>}
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="p-6 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <p className="text-xs font-bold text-rose-700">{error || t('table.errorLoading')}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center px-3 py-1.5 text-xs font-bold bg-slate-900 text-white rounded-lg"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1" />
              {t('table.retry')}
            </button>
          )}
        </div>
      )}

      {/* Loading Skeleton */}
      {!error && loading && (
        <div className="p-6 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 bg-slate-100 rounded-lg" />
          ))}
        </div>
      )}

      {/* Table */}
      {!error && !loading && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {columns.map((col) => (
                  <th key={col.key} className={`py-3 px-4 whitespace-nowrap ${col.className || ''}`}>
                    {col.sortable && onSortChange ? (
                      <button
                        type="button"
                        onClick={() => onSortChange(col.key)}
                        className="inline-flex items-center gap-1 hover:text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        <span>{col.header}</span>
                        <ArrowUpDown
                          className={`w-3 h-3 ${
                            sortKey === col.key ? 'text-blue-700' : 'text-slate-400'
                          }`}
                          aria-label={sortDir || 'sort'}
                        />
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.length > 0 ? (
                data.map((row) => (
                  <tr key={rowKey(row)} className="hover:bg-slate-50/70 transition-colors">
                    {columns.map((col) => (
                      <td key={col.key} className={`py-3 px-4 ${col.className || ''}`}>
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={columns.length} className="py-10 px-4 text-center text-xs text-slate-500">
                    {emptyMessage || t('table.noResults')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {onPageChange && totalCount > 0 && (
        <div className="px-4 py-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50/40">
          <span>
            {t('table.showing', {
              from: formatNumberIN(from, i18n.language),
              to: formatNumberIN(to, i18n.language),
              total: formatNumberIN(totalCount, i18n.language),
            })}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center font-semibold text-slate-700"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
              {t('table.previous')}
            </button>
            <span className="font-bold text-slate-700">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 inline-flex items-center font-semibold text-slate-700"
            >
              {t('table.next')}
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
