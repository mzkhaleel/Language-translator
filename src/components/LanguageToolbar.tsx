import { ArrowLeftRight } from 'lucide-react';
import { LANGUAGE_LIST, TONE_OPTIONS } from '../types/translator';
import type { LanguageCode, SourceLanguageCode, TranslationTone } from '../types/translator';

interface LanguageToolbarProps {
  sourceLang: SourceLanguageCode;
  targetLang: LanguageCode;
  tone: TranslationTone;
  detectedLang?: LanguageCode | 'other';
  disabled?: boolean;
  onSourceChange: (lang: SourceLanguageCode) => void;
  onTargetChange: (lang: LanguageCode) => void;
  onToneChange: (tone: TranslationTone) => void;
  onSwap: () => void;
}

export function LanguageToolbar({
  sourceLang,
  targetLang,
  tone,
  detectedLang,
  disabled = false,
  onSourceChange,
  onTargetChange,
  onToneChange,
  onSwap,
}: LanguageToolbarProps) {
  const canSwap = sourceLang !== 'auto' || (detectedLang !== undefined && detectedLang !== 'other');

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        {/* Source language selector */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onSourceChange('auto')}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
              sourceLang === 'auto'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Detect
          </button>
          {LANGUAGE_LIST.map((lang) => (
            <button
              key={`src-${lang.code}`}
              type="button"
              disabled={disabled}
              onClick={() => onSourceChange(lang.code)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                sourceLang === lang.code
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title={`${lang.name} (${lang.nativeName})`}
            >
              <span>{lang.name}</span>
              {lang.code !== 'en' && (
                <span className="ml-1 hidden xl:inline text-slate-400 font-normal">
                  {lang.nativeName}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Swap button */}
        <button
          type="button"
          disabled={disabled || !canSwap}
          onClick={onSwap}
          aria-label="Swap source and target languages"
          title={canSwap ? 'Swap languages' : 'Select or detect a source language to swap'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer shrink-0"
        >
          <ArrowLeftRight className="h-4 w-4" />
        </button>

        {/* Target language selector */}
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {LANGUAGE_LIST.map((lang) => (
            <button
              key={`tgt-${lang.code}`}
              type="button"
              disabled={disabled}
              onClick={() => onTargetChange(lang.code)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                targetLang === lang.code
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title={`${lang.name} (${lang.nativeName})`}
            >
              <span>{lang.name}</span>
              {lang.code !== 'en' && (
                <span
                  className={`ml-1 hidden xl:inline font-normal ${
                    targetLang === lang.code ? 'text-indigo-200' : 'text-slate-400'
                  }`}
                >
                  {lang.nativeName}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Tone selector */}
      <div className="flex items-center gap-2 self-start lg:self-auto">
        <span className="text-xs text-slate-500 whitespace-nowrap">Tone</span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {TONE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              onClick={() => onToneChange(opt.value)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 ${
                tone === opt.value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
