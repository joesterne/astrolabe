import React, { useRef, useState } from 'react';
import { BookOpen, Download, FileText, Plus, Upload, Wand2 } from 'lucide-react';
import type { StoryWorld } from '../types/story';

interface StoryLibraryViewProps {
  worlds: StoryWorld[];
  activeWorldId: string;
  onSelectWorld: (worldId: string) => void;
  onCreateCustomWorld: (input: {
    title: string;
    genre: string;
    premise: string;
    openingSceneTitle: string;
    openingLocation: string;
    openingProse: string;
    companionName: string;
    companionRole: string;
    startingItemName: string;
  }) => void;
  onGenerateWorldWithAi: (input: { prompt: string; genre: string }) => Promise<void>;
  isGeneratingWorld: boolean;
  onExportActiveJson: () => void;
  onExportActiveMarkdown: () => void;
  onImportStoryJson: (jsonText: string) => void;
  importError: string | null;
}

export const StoryLibraryView: React.FC<StoryLibraryViewProps> = ({
  worlds,
  activeWorldId,
  onSelectWorld,
  onCreateCustomWorld,
  onGenerateWorldWithAi,
  isGeneratingWorld,
  onExportActiveJson,
  onExportActiveMarkdown,
  onImportStoryJson,
  importError,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [showAiGenerator, setShowAiGenerator] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGenre, setAiGenre] = useState('Atmospheric Mystery');
  const [aiError, setAiError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('Literary Mystery');
  const [premise, setPremise] = useState('');
  const [openingSceneTitle, setOpeningSceneTitle] = useState('');
  const [openingLocation, setOpeningLocation] = useState('');
  const [openingProse, setOpeningProse] = useState('');
  const [companionName, setCompanionName] = useState('');
  const [companionRole, setCompanionRole] = useState('');
  const [startingItemName, setStartingItemName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleGenerateWorld = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = aiPrompt.trim();
    if (!trimmed) {
      setAiError('Describe the world concept, setting, or mystery you want to generate.');
      return;
    }
    setAiError(null);
    try {
      await onGenerateWorldWithAi({
        prompt: trimmed,
        genre: aiGenre.trim() || 'Interactive Fiction',
      });
      setAiPrompt('');
      setShowAiGenerator(false);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to generate story world.'
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !premise.trim() || !openingProse.trim()) {
      setFormError('Please provide a story title, premise, and opening scene prose.');
      return;
    }
    setFormError(null);
    onCreateCustomWorld({
      title: title.trim(),
      genre: genre.trim() || 'Interactive Fiction',
      premise: premise.trim(),
      openingSceneTitle: openingSceneTitle.trim() || 'Opening Scene',
      openingLocation: openingLocation.trim() || 'First Threshold',
      openingProse: openingProse.trim(),
      companionName: companionName.trim() || 'Elena Ward',
      companionRole: companionRole.trim() || 'Travel Companion',
      startingItemName: startingItemName.trim() || 'Field Notebook',
    });
    setShowCreate(false);
    setTitle('');
    setPremise('');
    setOpeningSceneTitle('');
    setOpeningLocation('');
    setOpeningProse('');
    setCompanionName('');
    setCompanionRole('');
    setStartingItemName('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportStoryJson(text);
    e.target.value = '';
  };

  return (
    <section className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-zinc-200">
        <div>
          <p className="text-xs text-zinc-500">
            Studio Archive · {worlds.length} {worlds.length === 1 ? 'manuscript' : 'manuscripts'}
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-zinc-950">
            Story Library
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Import story JSON file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={onExportActiveMarkdown}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export Markdown</span>
          </button>
          <button
            type="button"
            onClick={onExportActiveJson}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCreate((prev) => !prev);
              setShowAiGenerator(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showCreate ? 'Close Author Form' : 'New Custom Story'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAiGenerator((prev) => !prev);
              setShowCreate(false);
              setAiError(null);
            }}
            aria-expanded={showAiGenerator}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-4 h-4" aria-hidden="true" />
            <span>{showAiGenerator ? 'Close World Generator' : 'Generate World with AI'}</span>
          </button>
        </div>
      </div>

      {importError && (
        <div role="alert" className="mt-4 px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
          {importError}
        </div>
      )}

      {showAiGenerator && (
        <form
          onSubmit={handleGenerateWorld}
          className="mt-6 p-5 bg-[#FAFAFA] border border-zinc-200 rounded-xl space-y-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-zinc-950">
                AI Multi-Scene World Architect
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Generate a complete 4–5 scene branching story with starting items, NPCs, trades, and crafting secrets from one prompt.
              </p>
            </div>
            <span className="text-[11px] font-mono text-zinc-500">Gemini Helium</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="ai-world-prompt" className="block text-xs font-medium text-zinc-700 mb-1">
                Story Premise &amp; Setting
              </label>
              <textarea
                id="ai-world-prompt"
                rows={3}
                value={aiPrompt}
                onChange={(e) => {
                  setAiPrompt(e.target.value);
                  setAiError(null);
                }}
                disabled={isGeneratingWorld}
                placeholder="e.g., A snowbound Alpine cable-car observatory where two archivists hide a coded weather ledger..."
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="ai-world-genre" className="block text-xs font-medium text-zinc-700 mb-1">
                Genre / Tone
              </label>
              <input
                id="ai-world-genre"
                type="text"
                value={aiGenre}
                onChange={(e) => setAiGenre(e.target.value)}
                disabled={isGeneratingWorld}
                placeholder="Atmospheric Mystery"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
              <div className="mt-2 space-y-1">
                <p className="text-[11px] text-zinc-500">Quick prompts:</p>
                <button
                  type="button"
                  disabled={isGeneratingWorld}
                  onClick={() => {
                    setAiPrompt(
                      'A moonlit botanical conservatory sealed during a storm where a stolen seed vault key triggers three rival suspects.'
                    );
                    setAiError(null);
                  }}
                  className="block text-left text-[11px] text-[#1D4ED8] hover:underline"
                >
                  Glass Conservatory Heist
                </button>
                <button
                  type="button"
                  disabled={isGeneratingWorld}
                  onClick={() => {
                    setAiPrompt(
                      'A silent relay station orbiting a bruised gas giant where the station logbook replays tomorrow morning.'
                    );
                    setAiError(null);
                  }}
                  className="block text-left text-[11px] text-[#1D4ED8] hover:underline"
                >
                  Orbital Relay Anomaly
                </button>
              </div>
            </div>
          </div>

          {aiError && (
            <p role="alert" className="text-xs text-rose-700">
              {aiError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isGeneratingWorld}
              onClick={() => setShowAiGenerator(false)}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isGeneratingWorld}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg"
            >
              <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isGeneratingWorld ? 'Architecting multi-scene world...' : 'Generate Branching World'}
              </span>
            </button>
          </div>
        </form>
      )}

      {showCreate && (
        <form onSubmit={handleSubmit} className="mt-6 p-5 bg-[#FAFAFA] border border-zinc-200 rounded-xl space-y-4">
          <h2 className="font-display text-lg font-semibold text-zinc-950">
            Draft a New Interactive World
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-story-title" className="block text-xs font-medium text-zinc-700 mb-1">
                Story Title
              </label>
              <input
                id="new-story-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., The Glass Conservatory"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>

            <div>
              <label htmlFor="new-story-genre" className="block text-xs font-medium text-zinc-700 mb-1">
                Genre
              </label>
              <input
                id="new-story-genre"
                type="text"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-story-premise" className="block text-xs font-medium text-zinc-700 mb-1">
              Premise
            </label>
            <input
              id="new-story-premise"
              type="text"
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder="One-sentence central mystery or conflict..."
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-scene-title" className="block text-xs font-medium text-zinc-700 mb-1">
                Opening Scene Title
              </label>
              <input
                id="new-scene-title"
                type="text"
                value={openingSceneTitle}
                onChange={(e) => setOpeningSceneTitle(e.target.value)}
                placeholder="e.g., Rain on the Atrium"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="new-scene-location" className="block text-xs font-medium text-zinc-700 mb-1">
                Opening Location
              </label>
              <input
                id="new-scene-location"
                type="text"
                value={openingLocation}
                onChange={(e) => setOpeningLocation(e.target.value)}
                placeholder="e.g., East Botanical Wing"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="new-scene-prose" className="block text-xs font-medium text-zinc-700 mb-1">
              Opening Narrative Prose
            </label>
            <textarea
              id="new-scene-prose"
              rows={3}
              value={openingProse}
              onChange={(e) => setOpeningProse(e.target.value)}
              placeholder="Write the opening lines of your first scene..."
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-companion-name" className="block text-xs font-medium text-zinc-700 mb-1">
                Key Character Name
              </label>
              <input
                id="new-companion-name"
                type="text"
                value={companionName}
                onChange={(e) => setCompanionName(e.target.value)}
                placeholder="Elena Ward"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="new-companion-role" className="block text-xs font-medium text-zinc-700 mb-1">
                Character Role
              </label>
              <input
                id="new-companion-role"
                type="text"
                value={companionRole}
                onChange={(e) => setCompanionRole(e.target.value)}
                placeholder="Lead Botanist"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="new-starting-item" className="block text-xs font-medium text-zinc-700 mb-1">
                Starting Item
              </label>
              <input
                id="new-starting-item"
                type="text"
                value={startingItemName}
                onChange={(e) => setStartingItemName(e.target.value)}
                placeholder="Brass Key"
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-700">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg"
            >
              Launch Story
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-5">
        {worlds.map((world) => {
          const isCurrent = world.id === activeWorldId;
          const startNode = world.nodes[world.startNodeId];
          return (
            <div
              key={world.id}
              className={`rounded-xl border overflow-hidden flex flex-col justify-between ${
                isCurrent ? 'border-[#1D4ED8] bg-blue-50/20' : 'border-zinc-200 bg-white'
              }`}
            >
              <div>
                <div className="aspect-[16/9] bg-zinc-900 overflow-hidden">
                  {startNode?.imageUrl ? (
                    <img
                      src={startNode.imageUrl}
                      alt={world.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-900 to-slate-800 text-zinc-300 px-4 text-center">
                      <span className="font-display text-lg">{world.title}</span>
                    </div>
                  )}
                </div>

                <div className="p-5">
                  <div className="text-xs text-zinc-500 flex items-center gap-2">
                    <span>{world.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span>By {world.author}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{Object.keys(world.nodes).length} base scenes</span>
                  </div>
                  <h2 className="mt-1.5 font-display text-xl font-semibold text-zinc-950">
                    {world.title}
                  </h2>
                  <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
                    {world.premise}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2">
                <button
                  type="button"
                  onClick={() => onSelectWorld(world.id)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-colors ${
                    isCurrent
                      ? 'bg-zinc-950 text-white hover:bg-zinc-800'
                      : 'bg-[#FAFAFA] border border-zinc-300 text-zinc-900 hover:border-[#1D4ED8] hover:text-[#1D4ED8]'
                  }`}
                >
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>{isCurrent ? 'Resume Active Story' : 'Open Story'}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
