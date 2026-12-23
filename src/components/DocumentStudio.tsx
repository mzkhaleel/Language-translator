import { useRef, useState, useEffect } from 'react';
import {
  AlertCircle,
  Check,
  FileDown,
  FileText,
  Loader2,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { LANGUAGES } from '../types/translator';
import type {
  DocumentTranslationResponse,
  HistoryEntry,
  LanguageCode,
  SourceLanguageCode,
  TranslationTone,
} from '../types/translator';
import { translateDocumentApi } from '../lib/api';
import { exportDocumentToDocx, exportDocumentToPdf } from '../lib/exporter';
import { LanguageToolbar } from './LanguageToolbar';

interface DocumentStudioProps {
  initialEntry?: HistoryEntry | null;
  onSaveHistory: (entry: HistoryEntry) => void;
}

const ACCEPTED_TYPES = '.pdf,.docx,.txt,.md';
const MAX_SIZE_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const SAMPLE_DOC_CONTENT = `# Quarterly Municipal Services Bulletin

## Public Library & Digital Literacy Workshops

Starting this Saturday, the central municipal library will host weekly digital literacy sessions for students, senior citizens, and local business owners. Registration is completely free and open to all residents.

- Basic document preparation and online form assistance
- Safe digital payments and mobile banking awareness
- Multilingual reading corners in English, Hindi, Urdu, and Kannada

## Park Maintenance & Tree Planting Drive

The horticulture department invites neighborhood volunteers to join our Sunday morning sapling drive at Central Park from 8:00 AM to 11:00 AM. Saplings, gardening tools, and drinking water will be provided on site.

For inquiries or group registrations, please visit the Community Help Desk on the ground floor between 10:00 AM and 5:00 PM on weekdays.
`;

export function DocumentStudio({ initialEntry, onSaveHistory }: DocumentStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceLang, setSourceLang] = useState<SourceLanguageCode>('auto');
  const [targetLang, setTargetLang] = useState<LanguageCode>('ur');
  const [tone, setTone] = useState<TranslationTone>('standard');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [docResult, setDocResult] = useState<DocumentTranslationResponse | null>(null);
  const [viewMode, setViewMode] = useState<'translated' | 'bilingual'>('bilingual');
  const [exportBilingual, setExportBilingual] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialEntry && initialEntry.kind === 'document' && initialEntry.documentResult) {
      setDocResult(initialEntry.documentResult);
      setSourceLang(initialEntry.sourceLang);
      setTargetLang(initialEntry.targetLang);
      setTone(initialEntry.tone);
      setSelectedFile(null);
      setError(null);
    }
  }, [initialEntry]);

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
        : docResult?.detectedSourceLanguage && docResult.detectedSourceLanguage !== 'other'
          ? docResult.detectedSourceLanguage
          : null;
    if (!resolvedSource) return;
    setSourceLang(targetLang);
    setTargetLang(resolvedSource);
  };

  const validateAndSetFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.pdf', '.docx', '.txt', '.md'].includes(ext)) {
      setError('Unsupported file format. Please select a PDF, MS Word (.docx), TXT, or Markdown file.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError('File exceeds the 10 MB limit. Please upload a smaller document.');
      return;
    }
    setSelectedFile(file);
  };

  const handleTranslateFile = async (fileOverride?: File) => {
    const fileToSend = fileOverride || selectedFile;
    if (!fileToSend) {
      setError('Please select a document to translate.');
      return;
    }

    setIsTranslating(true);
    setError(null);
    setExportSuccess(null);

    try {
      const result = await translateDocumentApi({
        file: fileToSend,
        sourceLang,
        targetLang,
        tone,
      });

      setDocResult(result);

      const firstBlock = result.blocks[0];
      onSaveHistory({
        id: `doc-${Date.now()}`,
        kind: 'document',
        timestamp: Date.now(),
        sourceLang,
        detectedLangName: result.detectedSourceLanguageName,
        targetLang: result.targetLang,
        tone: result.tone,
        sourcePreview: result.fileName,
        translatedPreview:
          result.translatedTitle || firstBlock?.translatedText.slice(0, 120) || result.fileName,
        documentResult: result,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document translation failed.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleTrySampleDocument = () => {
    const sampleFile = new File([SAMPLE_DOC_CONTENT], 'municipal-bulletin-sample.txt', {
      type: 'text/plain',
    });
    setSelectedFile(sampleFile);
    setSourceLang('en');
    if (targetLang === 'en') {
      setTargetLang('hi');
    }
    void handleTranslateFile(sampleFile);
  };

  const handleBlockEdit = (blockId: string, nextValue: string) => {
    setDocResult((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        blocks: prev.blocks.map((b) =>
          b.id === blockId ? { ...b, translatedText: nextValue } : b
        ),
      };
    });
  };

  const handleTitleEdit = (nextTitle: string) => {
    setDocResult((prev) => (prev ? { ...prev, translatedTitle: nextTitle } : prev));
  };

  const handleExport = async (format: 'pdf' | 'docx') => {
    if (!docResult) return;
    setExportingFormat(format);
    setError(null);
    setExportSuccess(null);

    try {
      const payload = {
        title: docResult.translatedTitle || docResult.documentTitle,
        originalTitle: docResult.fileName,
        sourceLang: docResult.detectedSourceLanguage,
        sourceLanguageName: docResult.detectedSourceLanguageName,
        targetLang: docResult.targetLang,
        bilingual: exportBilingual,
        blocks: docResult.blocks,
      };

      if (format === 'docx') {
        await exportDocumentToDocx(payload);
        setExportSuccess('Downloaded MS Word (.docx) file');
      } else {
        await exportDocumentToPdf(payload);
        setExportSuccess('Downloaded PDF file');
      }
      setTimeout(() => setExportSuccess(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}.`);
    } finally {
      setExportingFormat(null);
    }
  };

  const targetMeta = docResult ? LANGUAGES[docResult.targetLang] : LANGUAGES[targetLang];
  const sourceMeta =
    docResult?.detectedSourceLanguage && docResult.detectedSourceLanguage !== 'other'
      ? LANGUAGES[docResult.detectedSourceLanguage]
      : undefined;

  return (
    <section aria-label="Document translation studio" className="space-y-6">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <LanguageToolbar
          sourceLang={sourceLang}
          targetLang={targetLang}
          tone={tone}
          detectedLang={docResult?.detectedSourceLanguage}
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

        {/* Upload / File Dropzone Area */}
        <div className="p-6">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            className="hidden"
            onChange={(e) => {
              validateAndSetFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              validateAndSetFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-indigo-500 bg-indigo-50/60'
                : 'border-slate-300 bg-slate-50/60 hover:border-slate-400'
            }`}
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
              <Upload className="h-5 w-5" />
            </div>

            <h2 className="font-display text-base font-semibold text-slate-900">
              Upload a document to translate into {LANGUAGES[targetLang].name}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Supports PDF, MS Word (.docx), Plain Text (.txt), and Markdown (.md) up to 10 MB.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isTranslating}
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Choose File
              </button>

              <button
                type="button"
                disabled={isTranslating}
                onClick={handleTrySampleDocument}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Translate Sample Document
              </button>
            </div>
          </div>

          {/* Selected file action bar */}
          {selectedFile && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-5 w-5 shrink-0 text-indigo-700" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {selectedFile.name}
                  </p>
                  <p className="font-mono-tabular text-xs text-slate-500">
                    {formatBytes(selectedFile.size)} · Target: {LANGUAGES[targetLang].name} (
                    {LANGUAGES[targetLang].nativeName})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={() => setSelectedFile(null)}
                  aria-label="Remove selected file"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:text-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={isTranslating}
                  onClick={() => handleTranslateFile()}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {isTranslating && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>{isTranslating ? 'Translating Document...' : 'Translate Document'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Loading State */}
      {isTranslating && (
        <div
          className="rounded-xl border border-slate-200 bg-white p-6"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="mb-4 flex items-center gap-3 text-sm font-medium text-slate-700">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-700" />
            <span>
              Extracting document structure and translating into {LANGUAGES[targetLang].name}...
            </span>
          </div>
          <div className="space-y-3">
            <div className="h-6 w-2/5 animate-pulse rounded bg-slate-200" />
            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-11/12 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      )}

      {/* Translated Document Review & Export Workbench */}
      {docResult && !isTranslating && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Document Summary & Export Header */}
          <div className="flex flex-col gap-4 border-b border-slate-200 bg-slate-50/70 px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-medium text-slate-700">{docResult.fileName}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {docResult.detectedSourceLanguageName} → {targetMeta.name} ({targetMeta.nativeName})
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {docResult.stats.blockCount} sections ·{' '}
                  {docResult.stats.translatedWordCount.toLocaleString()} words
                </span>
              </div>
              {exportSuccess && (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <Check className="h-3.5 w-3.5" />
                  <span>{exportSuccess}</span>
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* View mode segmented buttons */}
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('bilingual')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'bilingual'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('translated')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === 'translated'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Translated Only
                </button>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={exportBilingual}
                  onChange={(e) => setExportBilingual(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
                />
                <span>Include original in file</span>
              </label>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExport('docx')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingFormat === 'docx' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  <span>Download Word (.docx)</span>
                </button>

                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleExport('pdf')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileDown className="h-3.5 w-3.5" />
                  )}
                  <span>Download PDF (.pdf)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Document Title Editor */}
          <div className="border-b border-slate-200 px-6 py-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex-1">
                <label
                  htmlFor="translated-doc-title"
                  className="block text-xs text-slate-500 mb-1"
                >
                  Document title (editable before export)
                </label>
                <input
                  id="translated-doc-title"
                  type="text"
                  dir={targetMeta.dir}
                  value={docResult.translatedTitle}
                  onChange={(e) => handleTitleEdit(e.target.value)}
                  className={`w-full border-0 bg-transparent p-0 font-semibold text-slate-900 focus:outline-none focus:ring-0 ${
                    targetMeta.code === 'ur' ? 'text-2xl font-urdu' : 'text-xl'
                  } ${targetMeta.fontClass}`}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setDocResult(null);
                  setSelectedFile(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Document Blocks Table/Flow */}
          <div className="divide-y divide-slate-100">
            {docResult.blocks.map((block) => (
              <div
                key={block.id}
                className={
                  viewMode === 'bilingual'
                    ? 'grid grid-cols-1 divide-y divide-slate-100 lg:grid-cols-2 lg:divide-x lg:divide-y-0'
                    : 'block'
                }
              >
                {viewMode === 'bilingual' && (
                  <div className="bg-slate-50/50 px-6 py-4">
                    <div
                      dir={sourceMeta?.dir || 'auto'}
                      className={`whitespace-pre-wrap break-words text-slate-600 ${
                        block.type === 'heading'
                          ? 'font-semibold text-slate-800'
                          : 'text-sm'
                      } ${sourceMeta ? sourceMeta.fontClass : 'font-latin'}`}
                    >
                      {block.type === 'bullet' ? `• ${block.originalText}` : block.originalText}
                    </div>
                  </div>
                )}

                <div className="px-6 py-4">
                  <textarea
                    value={block.translatedText}
                    onChange={(e) => handleBlockEdit(block.id, e.target.value)}
                    dir={targetMeta.dir}
                    rows={Math.max(
                      1,
                      Math.min(10, Math.ceil(block.translatedText.length / (viewMode === 'bilingual' ? 58 : 105)))
                    )}
                    aria-label={`Translated ${block.type}`}
                    className={`w-full resize-y rounded-md border border-transparent bg-transparent px-2 py-1 text-slate-900 transition-colors hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none ${
                      block.type === 'heading'
                        ? targetMeta.code === 'ur'
                          ? 'text-xl font-bold font-urdu'
                          : 'text-lg font-semibold'
                        : targetMeta.code === 'ur'
                          ? 'text-lg font-urdu'
                          : 'text-base'
                    } ${targetMeta.fontClass}`}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
