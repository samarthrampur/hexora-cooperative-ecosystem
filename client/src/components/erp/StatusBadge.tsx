import React from 'react';

interface StatusBadgeProps {
  status: string;
  label?: string;
}

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  COMPLETED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  IN_PROGRESS: 'bg-blue-100 text-blue-800 border-blue-200',
  RETURNED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  SUSPENDED: 'bg-rose-100 text-rose-800 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  PLANNED: 'bg-slate-100 text-slate-600 border-slate-200',
  BETA: 'bg-purple-100 text-purple-800 border-purple-200',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const key = String(status || '').toUpperCase();
  const cls = STATUS_STYLES[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border shrink-0 ${cls}`}
    >
      {label || status}
    </span>
  );
};
