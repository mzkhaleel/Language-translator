import { useMemo, useState } from 'react';
import { FileText, Search, Trash2, Type } from 'lucide-react';
import { LANGUAGES } from '../types/translator';
import type { HistoryEntry } from '../types/translator';

interface HistoryPanelProps {
  entries: HistoryEntry[];
  onOpenEntry: (entry: HistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onStartNew: (mode: 'text' | 'document') => void;
}

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function HistoryPanel({
  entries,
  onOpenEntry,
  onDeleteEntry,
  onClearAll,
  onStartNew,
}: HistoryPanelProps) {
  const [query, setQuery] = useState('');
  const [filterKind, setFilterKind] = useState<'all' | 'text' | 'document'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filterKind !== 'all' && entry.kind !== filterKind) return false;
      if (!q) return true;
      return (
        entry.sourcePreview.toLowerCase().includes(q) ||
        entry.translatedPreview.toLowerCase().includes(q) ||
        LANGUAGES[entry.targetLang].name.toLowerCase().includes(q)
      );
    });
  }, [entries, query, filterKind]);

  return (
    <section aria-label="Translation history" className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Filter & Search Toolbar */}
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start">
            {(['all', 'text', 'document'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setFilterKind(kind)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                  filterKind === kind
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {kind === 'all' ? 'All' : kind === 'text' ? 'Text' : 'Documents'}
              </button>
            ))}
          </div>

          <div className="flex flex-1 items-center justify-end gap-3">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search recent translations..."
                aria-label="Search recent translations"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="text-xs font-medium text-slate-500 transition-colors hover:text-red-700 cursor-pointer whitespace-nowrap shrink-0"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {/* Empty State */}
        {entries.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h2 className="font-display text-base font-semibold text-slate-900">
              No saved translations yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              Text and document translations you complete are stored locally in this browser so you
              can reopen or re-export them anytime.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onStartNew('text')}
                className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-800 cursor-pointer whitespace-nowrap"
              >
                Translate Text
              </button>
              <button
                type="button"
                onClick={() => onStartNew('document')}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                Upload Document
              </button>
            </div>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No translations match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((entry) => {
              const targetMeta = LANGUAGES[entry.targetLang];
              const sourceLabel =
                entry.sourceLang === 'auto'
                  ? entry.detectedLangName || 'Auto'
                  : LANGUAGES[entry.sourceLang].name;

              return (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50/80"
                >
                  <button
                    type="button"
                    onClick={() => onOpenEntry(entry)}
                    className="flex min-w-0 flex-1 items-start gap-3.5 text-left cursor-pointer"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
                      {entry.kind === 'document' ? (
                        <FileText className="h-4 w-4" />
                      ) : (
                        <Type className="h-4 w-4" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {sourceLabel} → {targetMeta.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{entry.kind}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {formatTimestamp(entry.timestamp)}
                        </span>
                      </div>

                      <p className="truncate text-sm text-slate-600">{entry.sourcePreview}</p>
                      <p
                        dir={targetMeta.dir}
                        className={`truncate text-sm font-medium text-slate-900 ${targetMeta.fontClass}`}
                      >
                        {entry.translatedPreview}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label="Remove from history"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
