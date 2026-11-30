import React from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';

interface LanguageSelectorProps {
  variant?: 'light' | 'dark';
  className?: string;
}

const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'hi', label: 'हिंदी' },
] as const;

export const LanguageSelector: React.FC<LanguageSelectorProps> = ({
  variant = 'light',
  className = '',
}) => {
  const { i18n, t } = useTranslation('common');
  const currentLang = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };

  const isDark = variant === 'dark';

  return (
    <div className={`inline-flex items-center relative shrink-0 ${className}`}>
      <Globe
        aria-hidden="true"
        className={`w-3.5 h-3.5 absolute left-2 pointer-events-none ${
          isDark ? 'text-teal-300' : 'text-slate-500'
        }`}
      />
      <select
        aria-label={t('header.language')}
        value={currentLang}
        onChange={handleChange}
        className={`pl-7 pr-5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer max-w-[92px] sm:max-w-none truncate focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
          isDark
            ? 'bg-slate-800/90 text-white border-slate-700 hover:bg-slate-800'
            : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
        }`}
      >
        {LANGUAGES.map((lang) => (
          <option
            key={lang.code}
            value={lang.code}
            className="bg-white text-slate-900"
          >
            {lang.label}
          </option>
        ))}
      </select>
    </div>
  );
};
