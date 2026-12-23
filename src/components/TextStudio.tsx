import { useState, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  FileDown,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  countWords,
  LANGUAGES,
  LANGUAGE_LIST,
} from '../types/translator';
import type {
  HistoryEntry,
  LanguageCode,
  SourceLanguageCode,
  TranslationTone,
} from '../types/translator';
import { translateTextApi } from '../lib/api';
import {
  buildTextExportPayload,
  exportDocumentToDocx,
  exportDocumentToPdf,
} from '../lib/exporter';
import { LanguageToolbar } from './LanguageToolbar';

interface TextStudioProps {
  initialEntry?: HistoryEntry | null;
  onSaveHistory: (entry: HistoryEntry) => void;
}

export function TextStudio({ initialEntry, onSaveHistory }: TextStudioProps) {
  const [sourceLang, setSourceLang] = useState<SourceLanguageCode>('en');
  const [targetLang, setTargetLang] = useState<LanguageCode>('hi');
  const [tone, setTone] = useState<TranslationTone>('standard');
  const [sourceText, setSourceText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [transliteration, setTransliteration] = useState<string | undefined>(undefined);
  const [includeTransliteration, setIncludeTransliteration] = useState(false);
  const [detectedLang, setDetectedLang] = useState<LanguageCode | 'other' | undefined>(undefined);
  const [detectedLangName, setDetectedLangName] = useState<string | undefined>(undefined);

  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(null);

  useEffect(() => {
    if (initialEntry && initialEntry.kind === 'text') {
      setSourceLang(initialEntry.sourceLang);
      setTargetLang(initialEntry.targetLang);
      setTone(initialEntry.tone);
      setSourceText(initialEntry.fullSource || initialEntry.sourcePreview);
      setTranslatedText(initialEntry.fullTranslated || initialEntry.translatedPreview);
      setTransliteration(initialEntry.transliteration);
      setDetectedLangName(initialEntry.detectedLangName);
      setError(null);
    }
  }, [initialEntry]);

  const effectiveSourceCode: LanguageCode | undefined =
    sourceLang !== 'auto'
      ? sourceLang
      : detectedLang && detectedLang !== 'other'
        ? detectedLang
        : undefined;

  const sourceMeta = effectiveSourceCode ? LANGUAGES[effectiveSourceCode] : undefined;
  const targetMeta = LANGUAGES[targetLang];

  const handleSourceChange = (next: SourceLanguageCode) => {
    if (next !== 'auto' && next === targetLang) {
      const prev = sourceLang !== 'auto' ? sourceLang : next === 'en' ? 'hi' : 'en';
      setTargetLang(prev);
    }
    setSourceLang(next);
  };

  const handleTargetChange = (next: LanguageCode) => {
    if (sourceLang !== 'auto' && next === sourceLang) {
      setSourceLang(targetLang);
    }
    setTargetLang(next);
  };

  const handleSwap = () => {
    const resolvedSource =
      sourceLang !== 'auto'
        ? sourceLang
        : detectedLang && detectedLang !== 'other'
          ? detectedLang
          : null;
    if (!resolvedSource) return;

    const prevTranslated = translatedText;
    setSourceLang(targetLang);
    setTargetLang(resolvedSource);
    setDetectedLang(undefined);
    setDetectedLangName(undefined);
    if (prevTranslated.trim()) {
      setSourceText(prevTranslated);
      setTranslatedText('');
      setTransliteration(undefined);
    }
  };

  const handleTranslate = async () => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setError('Enter or paste text to translate.');
      return;
    }

    setIsTranslating(true);
    setError(null);
    setCopied(false);

    try {
      const result = await translateTextApi({
        text: trimmed,
        sourceLang,
        targetLang,
        tone,
        includeTransliteration: includeTransliteration && targetLang !== 'en',
      });

      setTranslatedText(result.translatedText);
      setDetectedLang(result.detectedLanguage);
      setDetectedLangName(result.detectedLanguageName);
      setTransliteration(result.transliteration);

      onSaveHistory({
        id: `txt-${Date.now()}`,
        kind: 'text',
        timestamp: Date.now(),
        sourceLang,
        detectedLangName: result.detectedLanguageName,
        targetLang,
        tone,
        sourcePreview: trimmed.slice(0, 140),
        translatedPreview: result.translatedText.slice(0, 140),
        fullSource: trimmed,
        fullTranslated: result.translatedText,
        transliteration: result.transliteration,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Translation failed. Please try again.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCopy = async () => {
    if (!translatedText) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Could not access clipboard. Select and copy the text manually.');
    }
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    if (!translatedText.trim()) return;
    setExportingFormat(format);
    setError(null);
    try {
      const payload = buildTextExportPayload({
        sourceText,
        translatedText,
        sourceLang: effectiveSourceCode || 'other',
        sourceLanguageName:
          sourceLang === 'auto'
            ? detectedLangName || 'Detected Language'
            : LANGUAGES[sourceLang].name,
        targetLang,
        bilingual: false,
      });
      if (format === 'docx') {
        await exportDocumentToDocx(payload);
      } else {
        await exportDocumentToPdf(payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleLoadSample = (code: LanguageCode) => {
    const sample = LANGUAGES[code];
    setSourceLang(code);
    if (targetLang === code) {
      setTargetLang(code === 'en' ? 'hi' : 'en');
    }
    setSourceText(sample.sampleText);
    setTranslatedText('');
    setTransliteration(undefined);
    setDetectedLang(undefined);
    setDetectedLangName(undefined);
    setError(null);
  };

  const sourceWordCount = countWords(sourceText);
  const translatedWordCount = countWords(translatedText);

  return (
    <section aria-label="Text translation studio" className="space-y-5">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <LanguageToolbar
          sourceLang={sourceLang}
          targetLang={targetLang}
          tone={tone}
          detectedLang={detectedLang}
          disabled={isTranslating}
          onSourceChange={handleSourceChange}
          onTargetChange={handleTargetChange}
          onToneChange={setTone}
          onSwap={handleSwap}
        />

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2.5 border-b border-red-200 bg-red-50 px-5 py-3 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Dual-pane workbench separated by a crisp hairline */}
        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
          {/* Source Pane */}
          <div className="flex min-h-[380px] flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-700">
                  {sourceLang === 'auto'
                    ? detectedLangName
                      ? `Detected: ${detectedLangName}`
                      : 'Source Text (Auto-detect)'
                    : `${LANGUAGES[sourceLang].name} · ${LANGUAGES[sourceLang].nativeName}`}
                </span>
                {sourceMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{sourceMeta.script}</span>
                  </>
                )}
              </div>

              {sourceText.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setSourceText('');
                    setTranslatedText('');
                    setTransliteration(undefined);
                    setDetectedLang(undefined);
                    setDetectedLangName(undefined);
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-slate-500 transition-colors hover:text-slate-800 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="relative flex flex-1 flex-col p-5">
              <textarea
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleTranslate();
                  }
                }}
                dir={sourceMeta?.dir || 'auto'}
                placeholder={
                  sourceLang === 'auto'
                    ? 'Type or paste text in English, Hindi, Urdu, or Kannada...'
                    : `Type or paste ${LANGUAGES[sourceLang].name} text here...`
                }
                aria-label="Source text"
                className={`min-h-[240px] w-full flex-1 resize-none bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none ${
                  sourceMeta?.code === 'ur' ? 'text-xl font-urdu' : 'text-base'
                } ${sourceMeta ? sourceMeta.fontClass : 'font-latin'}`}
              />

              {sourceText.length === 0 && (
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                    <span>Try a sample:</span>
                    {LANGUAGE_LIST.map((lang) => (
                      <button
                        key={`sample-${lang.code}`}
                        type="button"
                        onClick={() => handleLoadSample(lang.code)}
                        className="font-medium text-indigo-700 hover:text-indigo-900 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {lang.sampleLabel}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <div className="flex items-center gap-4 text-xs text-slate-500">
                <span className="font-mono-tabular">
                  {sourceWordCount.toLocaleString()} {sourceWordCount === 1 ? 'word' : 'words'} ·{' '}
                  {sourceText.length.toLocaleString()} / 50,000 chars
                </span>
              </div>

              <div className="flex items-center gap-4">
                {targetLang !== 'en' && (
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeTransliteration}
                      onChange={(e) => setIncludeTransliteration(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                    />
                    <span>Pronunciation guide</span>
                  </label>
                )}

                <button
                  type="button"
                  disabled={isTranslating || !sourceText.trim()}
                  onClick={handleTranslate}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isTranslating && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isTranslating ? 'Translating...' : 'Translate'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Target Output Pane */}
          <div className="flex min-h-[380px] flex-col bg-slate-50/40">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-700">
                  {targetMeta.name} · {targetMeta.nativeName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{targetMeta.script}</span>
                {targetMeta.dir === 'rtl' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Right-to-Left</span>
                  </>
                )}
              </div>

              <button
                type="button"
                disabled={!translatedText}
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 font-medium text-slate-600 transition-colors hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                    <span className="text-emerald-700">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-1 flex-col p-5">
              {isTranslating ? (
                <div className="space-y-3 py-2" aria-live="polite" aria-busy="true">
                  <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-9/12 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-10/12 animate-pulse rounded bg-slate-200" />
                  <div className="h-4 w-6/12 animate-pulse rounded bg-slate-200" />
                </div>
              ) : translatedText ? (
                <div className="flex flex-1 flex-col justify-between gap-5">
                  <div
                    dir={targetMeta.dir}
                    className={`whitespace-pre-wrap break-words text-slate-900 ${
                      targetMeta.code === 'ur' ? 'text-xl font-urdu' : 'text-base'
                    } ${targetMeta.fontClass}`}
                  >
                    {translatedText}
                  </div>

                  {transliteration && (
                    <div className="border-t border-slate-200/80 pt-3.5">
                      <p className="mb-1 text-xs font-medium text-slate-500">
                        Pronunciation guide
                      </p>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                        {transliteration}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col items-start justify-center py-8 text-slate-400">
                  <p className="text-sm text-slate-500">
                    Your {targetMeta.name} ({targetMeta.nativeName}) translation will appear here.
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Press Ctrl + Enter or click Translate to convert text.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <span className="font-mono-tabular text-xs text-slate-500">
                {translatedWordCount.toLocaleString()}{' '}
                {translatedWordCount === 1 ? 'word' : 'words'}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!translatedText || exportingFormat !== null}
                  onClick={() => handleExport('docx')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingFormat === 'docx' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  <span>Download Word</span>
                </button>

                <button
                  type="button"
                  disabled={!translatedText || exportingFormat !== null}
                  onClick={() => handleExport('pdf')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
