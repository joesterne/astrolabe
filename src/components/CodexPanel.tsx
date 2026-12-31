import React, { useMemo, useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp, Download, FileText, Plus, Search, Trash2, X } from 'lucide-react';
import type { CodexCategory, CodexEntry } from '../types/story';

interface CodexPanelProps {
  entries: CodexEntry[];
  currentSceneLabel: string;
  onAddEntry: (input: {
    title: string;
    category: CodexCategory;
    summary: string;
  }) => void;
  onDeleteEntry: (entryId: string) => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
}

type CodexFilter = 'all' | CodexCategory;

const CATEGORY_LABELS: Record<CodexCategory, string> = {
  faction: 'Faction',
  history: 'History',
  terminology: 'Terminology',
};

export const CodexPanel: React.FC<CodexPanelProps> = ({
  entries,
  currentSceneLabel,
  onAddEntry,
  onDeleteEntry,
  onExportMarkdown,
  onExportJson,
}) => {
  const [filter, setFilter] = useState<CodexFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [category, setCategory] = useState<CodexCategory>('faction');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const counts = useMemo(() => {
    let faction = 0;
    let history = 0;
    let terminology = 0;
    for (const entry of entries) {
      if (entry.category === 'faction') faction += 1;
      else if (entry.category === 'history') history += 1;
      else if (entry.category === 'terminology') terminology += 1;
    }
    return { faction, history, terminology };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter !== 'all' && entry.category !== filter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        (entry.discoveredIn ?? '').toLowerCase().includes(q)
      );
    });
  }, [entries, filter, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedSummary = summary.trim();
    if (!trimmedTitle) {
      setFormError('Enter a lore title before saving.');
      return;
    }
    if (!trimmedSummary) {
      setFormError('Enter a summary describing this faction, event, or term.');
      return;
    }
    setFormError(null);
    onAddEntry({
      title: trimmedTitle,
      category,
      summary: trimmedSummary,
    });
    setTitle('');
    setSummary('');
    setIsFormOpen(false);
  };

  return (
    <div className="flex-1 flex flex-col min-h-[460px] lg:min-h-0">
      {/* Header & Add Entry Toggle */}
      <div className="p-4 border-b border-zinc-200 bg-[#FAFAFA] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
              <BookMarked className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
              <span>Lore Codex</span>
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-500 font-mono tabular-nums">
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'} recorded
            </p>
          </div>

          <button
            type="button"
            aria-expanded={isFormOpen}
            onClick={() => {
              setIsFormOpen((prev) => !prev);
              setFormError(null);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            {isFormOpen ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{isFormOpen ? 'Close' : 'Add Lore'}</span>
          </button>
        </div>

        {isFormOpen && (
          <form onSubmit={handleSubmit} className="pt-2.5 border-t border-zinc-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-700">Category</span>
              <div
                className="inline-flex p-0.5 bg-zinc-200/80 rounded-md"
                role="group"
                aria-label="Lore entry category"
              >
                {(['faction', 'history', 'terminology'] as CodexCategory[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      if (formError) setFormError(null);
                    }}
                    aria-pressed={category === cat}
                    className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      category === cat
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="codex-title-input" className="block text-[11px] font-medium text-zinc-700 mb-1">
                Entry Title
              </label>
              <input
                id="codex-title-input"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={
                  category === 'faction'
                    ? 'e.g., West Cliff Rigging Guild'
                    : category === 'history'
                    ? 'e.g., The Eclipse Audit of 1899'
                    : 'e.g., Pneumatic Station 4'
                }
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="codex-summary-input" className="block text-[11px] font-medium text-zinc-700 mb-1">
                Lore Summary
              </label>
              <textarea
                id="codex-summary-input"
                rows={3}
                value={summary}
                onChange={(e) => {
                  setSummary(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Record origins, allegiance, historical significance, or technical definition..."
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-950 placeholder:text-zinc-400 resize-y focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-500 truncate">
                Scene: {currentSceneLabel}
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save Entry</span>
              </button>
            </div>

            {formError && (
              <p role="alert" className="text-[11px] text-rose-700">
                {formError}
              </p>
            )}
          </form>
        )}

        {/* Search & Category Filter */}
        <div className="space-y-2 pt-1">
          <div className="relative">
            <label htmlFor="codex-search-input" className="sr-only">
              Search lore codex
            </label>
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="codex-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search factions, history, terms..."
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#1D4ED8]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear codex search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-4 gap-1 p-1 bg-zinc-200/70 rounded-lg"
            role="group"
            aria-label="Filter lore by category"
          >
            <button
              type="button"
              onClick={() => setFilter('all')}
              aria-pressed={filter === 'all'}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                filter === 'all'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              All ({entries.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('faction')}
              aria-pressed={filter === 'faction'}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                filter === 'faction'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Factions ({counts.faction})
            </button>
            <button
              type="button"
              onClick={() => setFilter('history')}
              aria-pressed={filter === 'history'}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                filter === 'history'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              History ({counts.history})
            </button>
            <button
              type="button"
              onClick={() => setFilter('terminology')}
              aria-pressed={filter === 'terminology'}
              className={`py-1 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                filter === 'terminology'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Terms ({counts.terminology})
            </button>
          </div>
        </div>
      </div>

      {/* Codex Entries List */}
      <div className="flex-1 overflow-y-auto p-4">
        {filteredEntries.length === 0 ? (
          <div className="py-4 text-xs text-zinc-500 leading-relaxed">
            {entries.length === 0
              ? 'No lore entries recorded yet. Explore branching scenes or add your own reference entry above.'
              : 'No codex entries match your current category or search filter.'}
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {filteredEntries.map((entry) => (
              <li key={entry.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                      <span className="font-semibold text-zinc-700">
                        {CATEGORY_LABELS[entry.category]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.source === 'player' ? 'Player Entry' : 'Discovered'}
                      </span>
                      {entry.discoveredIn && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{entry.discoveredIn}</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-0.5 text-sm font-semibold text-zinc-950 break-words">
                      {entry.title}
                    </h3>
                    <p className="mt-1 text-xs text-zinc-600 leading-relaxed break-words">
                      {entry.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteEntry(entry.id)}
                    aria-label={`Delete codex entry: ${entry.title}`}
                    className="mt-0.5 p-1 text-zinc-400 hover:text-rose-700 rounded transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Export Footer */}
      <div className="px-4 py-3 border-t border-zinc-200 bg-[#FAFAFA] flex items-center justify-between gap-2">
        <span className="text-[11px] text-zinc-500 truncate">
          Export story + {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onExportMarkdown}
            aria-label="Export story and codex as Markdown"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <FileText className="w-3 h-3" aria-hidden="true" />
            <span>Export MD</span>
          </button>
          <button
            type="button"
            onClick={onExportJson}
            aria-label="Export story and codex as JSON"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-md transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
          >
            <Download className="w-3 h-3" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>
    </div>
  );
};
