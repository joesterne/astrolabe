import React, { useState } from 'react';
import { CheckCircle2, Circle, NotebookPen, Plus, Trash2 } from 'lucide-react';
import type { ScratchpadNote, ScratchpadNoteKind } from '../types/story';

interface ScratchpadPanelProps {
  notes: ScratchpadNote[];
  freeformText: string;
  currentSceneLabel: string;
  onAddNote: (input: { kind: ScratchpadNoteKind; text: string }) => void;
  onToggleResolved: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onChangeFreeform: (text: string) => void;
}

type NoteFilter = 'all' | ScratchpadNoteKind;

export const ScratchpadPanel: React.FC<ScratchpadPanelProps> = ({
  notes,
  freeformText,
  currentSceneLabel,
  onAddNote,
  onToggleResolved,
  onDeleteNote,
  onChangeFreeform,
}) => {
  const [noteKind, setNoteKind] = useState<ScratchpadNoteKind>('clue');
  const [draftText, setDraftText] = useState('');
  const [filter, setFilter] = useState<NoteFilter>('all');
  const [formError, setFormError] = useState<string | null>(null);

  const clueCount = notes.filter((n) => n.kind === 'clue').length;
  const theoryCount = notes.filter((n) => n.kind === 'theory').length;

  const filteredNotes =
    filter === 'all' ? notes : notes.filter((n) => n.kind === filter);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) {
      setFormError('Enter a clue or theory before saving.');
      return;
    }
    setFormError(null);
    onAddNote({ kind: noteKind, text: trimmed });
    setDraftText('');
  };

  return (
    <div className="flex-1 flex flex-col min-h-[460px] lg:min-h-0">
      {/* Add Clue or Theory Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 border-b border-zinc-200 bg-[#FAFAFA] space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
            <NotebookPen className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>Log Clue or Theory</span>
          </span>
          <div className="inline-flex p-0.5 bg-zinc-200/80 rounded-md" role="group" aria-label="Note category">
            <button
              type="button"
              onClick={() => setNoteKind('clue')}
              aria-pressed={noteKind === 'clue'}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                noteKind === 'clue'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Clue
            </button>
            <button
              type="button"
              onClick={() => setNoteKind('theory')}
              aria-pressed={noteKind === 'theory'}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                noteKind === 'theory'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Theory
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="scratchpad-note-input" className="sr-only">
            Clue or theory note
          </label>
          <div className="flex items-center gap-2">
            <input
              id="scratchpad-note-input"
              type="text"
              value={draftText}
              onChange={(e) => {
                setDraftText(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={
                noteKind === 'clue'
                  ? 'Record a clue, cipher, or observation...'
                  : 'Note a suspect, motive, or theory...'
              }
              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#1D4ED8]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Note</span>
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span className="truncate">Scene: {currentSceneLabel}</span>
          <span className="font-mono tabular-nums shrink-0">
            {clueCount} clues · {theoryCount} theories
          </span>
        </div>

        {formError && (
          <p role="alert" className="text-[11px] text-rose-700">
            {formError}
          </p>
        )}
      </form>

      {/* Filter & Entries List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg" role="group" aria-label="Filter notes">
          <button
            type="button"
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
            className={`flex-1 py-1 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            All ({notes.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('clue')}
            aria-pressed={filter === 'clue'}
            className={`flex-1 py-1 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === 'clue'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Clues ({clueCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('theory')}
            aria-pressed={filter === 'theory'}
            className={`flex-1 py-1 px-2 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
              filter === 'theory'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            Theories ({theoryCount})
          </button>
        </div>

        {filteredNotes.length === 0 ? (
          <p className="py-3 text-xs text-zinc-500 leading-relaxed">
            {notes.length === 0
              ? 'No clues or theories logged yet. Record discoveries as you explore each branch.'
              : `No ${filter === 'clue' ? 'clues' : 'theories'} saved yet.`}
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {filteredNotes.map((note) => (
              <li key={note.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleResolved(note.id)}
                    aria-label={
                      note.resolved
                        ? `Mark unverified: ${note.text}`
                        : `Mark verified: ${note.text}`
                    }
                    className="mt-0.5 text-zinc-400 hover:text-[#1D4ED8] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                  >
                    {note.resolved ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Circle className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
                      <span className="font-semibold text-zinc-700">
                        {note.kind === 'clue' ? 'Clue' : 'Theory'}
                      </span>
                      {note.sceneTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{note.sceneTitle}</span>
                        </>
                      )}
                      {note.resolved && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 font-medium">Verified</span>
                        </>
                      )}
                    </div>
                    <p
                      className={`mt-0.5 text-xs leading-relaxed break-words ${
                        note.resolved ? 'line-through text-zinc-400' : 'text-zinc-900'
                      }`}
                    >
                      {note.text}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteNote(note.id)}
                    aria-label={`Delete note: ${note.text}`}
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

      {/* Freeform Margin Notes */}
      <div className="p-4 border-t border-zinc-200 bg-[#FAFAFA]">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label htmlFor="scratchpad-freeform-textarea" className="text-xs font-semibold text-zinc-900">
            Margin Notes
          </label>
          <span className="text-[11px] font-mono tabular-nums text-zinc-500">
            {freeformText.length} chars
          </span>
        </div>
        <textarea
          id="scratchpad-freeform-textarea"
          rows={4}
          value={freeformText}
          onChange={(e) => onChangeFreeform(e.target.value)}
          placeholder="Scribble cipher fragments, suspect timelines, or open questions..."
          className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-950 placeholder:text-zinc-400 resize-y focus:outline-none focus:border-[#1D4ED8]"
        />
      </div>
    </div>
  );
};
