import { useEffect, useState } from 'react';
import type { HistoryEntry } from './types/translator';
import { TextStudio } from './components/TextStudio';
import { DocumentStudio } from './components/DocumentStudio';
import { HistoryPanel } from './components/HistoryPanel';

type ActiveView = 'text' | 'document' | 'history';

const HISTORY_STORAGE_KEY = 'bhashadesk_history_v1';
const MAX_HISTORY_ITEMS = 25;

function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as HistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('text');
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [selectedTextEntry, setSelectedTextEntry] = useState<HistoryEntry | null>(null);
  const [selectedDocEntry, setSelectedDocEntry] = useState<HistoryEntry | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const handleSaveHistory = (entry: HistoryEntry) => {
    setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
  };

  const handleOpenEntry = (entry: HistoryEntry) => {
    if (entry.kind === 'document') {
      setSelectedDocEntry(entry);
      setActiveView('document');
    } else {
      setSelectedTextEntry(entry);
      setActiveView('text');
    }
  };

  const handleDeleteEntry = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearAll = () => {
    setHistory([]);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-slate-900">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line Wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('text')}
            className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            BhashaDesk
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav aria-label="Workspace sections" className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('text')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'text'
                  ? 'border-indigo-700 text-slate-950'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Text Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveView('document')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'document'
                  ? 'border-indigo-700 text-slate-950'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Documents
            </button>
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'history'
                  ? 'border-indigo-700 text-slate-950'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              History
              {history.length > 0 && (
                <span className="ml-1.5 font-mono-tabular text-xs text-slate-400">
                  {history.length}
                </span>
              )}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveView(activeView === 'document' ? 'text' : 'document')}
              className="rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeView === 'document' ? 'Translate Text' : 'Upload Document'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {/* Focused Workspace Title Header */}
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              {activeView === 'text'
                ? 'Text Translation'
                : activeView === 'document'
                  ? 'Document Translation'
                  : 'Recent Translations'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {activeView === 'text'
                ? 'Translate between English, Hindi, Urdu, and Kannada with native script formatting and instant file export.'
                : activeView === 'document'
                  ? 'Upload PDF, MS Word, or text documents, review the translation side by side, and export to PDF or Word.'
                  : 'Reopen or export previous text and document translations saved in this browser.'}
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 whitespace-nowrap">
            <span>English</span>
            <span aria-hidden="true">·</span>
            <span className="font-hindi">हिन्दी</span>
            <span aria-hidden="true">·</span>
            <span className="font-urdu text-sm leading-none">اردو</span>
            <span aria-hidden="true">·</span>
            <span className="font-kannada">ಕನ್ನಡ</span>
          </div>
        </div>

        {activeView === 'text' && (
          <TextStudio
            initialEntry={selectedTextEntry}
            onSaveHistory={handleSaveHistory}
          />
        )}

        {activeView === 'document' && (
          <DocumentStudio
            initialEntry={selectedDocEntry}
            onSaveHistory={handleSaveHistory}
          />
        )}

        {activeView === 'history' && (
          <HistoryPanel
            entries={history}
            onOpenEntry={handleOpenEntry}
            onDeleteEntry={handleDeleteEntry}
            onClearAll={handleClearAll}
            onStartNew={(mode) => setActiveView(mode)}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>BhashaDesk · Text &amp; Document Translation</span>
          <span>Exports native MS Word (.docx) and print-ready PDF with Devanagari, Nastaliq RTL, and Kannada scripts</span>
        </div>
      </footer>
    </div>
  );
}
