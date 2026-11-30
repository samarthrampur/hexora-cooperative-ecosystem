export type SupportedLanguage = 'en' | 'kn' | 'hi';

export const getLocaleCode = (lang?: string): string => {
  if (lang === 'kn') return 'kn-IN';
  if (lang === 'hi') return 'hi-IN';
  return 'en-IN';
};

export const formatCurrencyINR = (
  amount: number,
  lang?: string,
  options?: Intl.NumberFormatOptions
): string => {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(getLocaleCode(lang), {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
    ...options,
  }).format(safeAmount);
};

export const formatNumberIN = (value: number, lang?: string): string => {
  const safeVal = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(getLocaleCode(lang)).format(safeVal);
};

export const formatDateIN = (
  date: string | Date | number | null | undefined,
  lang?: string
): string => {
  if (!date) return '—';
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) return '—';
  // Enforce DD/MM/YYYY order using Indian locale
  return new Intl.DateTimeFormat(getLocaleCode(lang), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
};
