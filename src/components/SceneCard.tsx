import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Edit3,
  Image as ImageIcon,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  Zap,
} from 'lucide-react';
import { isChoiceUnlocked, type NodeEditableFields } from '../engine/storyEngine';
import { NodeInlineEditor } from './NodeInlineEditor';
import type {
  CharacterRelationship,
  ImageResolution,
  InventoryItem,
  StoryChoice,
  StoryNode,
} from '../types/story';

export type NarratorVoiceId = 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';

const NARRATOR_VOICES: Array<{ id: NarratorVoiceId; label: string }> = [
  { id: 'Charon', label: 'Charon · Deep Narrator' },
  { id: 'Kore', label: 'Kore · Warm Literary' },
  { id: 'Fenrir', label: 'Fenrir · Gravelly' },
  { id: 'Puck', label: 'Puck · Brisk' },
  { id: 'Zephyr', label: 'Zephyr · Clear' },
];

interface SceneCardProps {
  storyTitle: string;
  storyGenre: string;
  node: StoryNode;
  allNodes: StoryNode[];
  isStartNode: boolean;
  inventory: InventoryItem[];
  characters: CharacterRelationship[];
  lastEventSummary: string | null;
  canUndoRevision: boolean;
  onUndoRevision: () => void;
  imageSize: ImageResolution;
  onChangeImageSize: (size: ImageResolution) => void;
  onIllustrateScene: () => void;
  isIllustrating: boolean;
  illustrateError: string | null;
  onNarrateScene: (voice: NarratorVoiceId) => Promise<string>;
  onSelectChoice: (choice: StoryChoice) => void;
  onCustomContinue: (actionText: string) => void;
  isContinuing: boolean;
  continueError: string | null;
  onSaveNodeEdit: (nodeId: string, patch: NodeEditableFields) => void;
  onCreateChildNode: (
    parentNodeId: string,
    input: {
      choiceLabel: string;
      childTitle: string;
      childLocation: string;
      childProse: string;
    }
  ) => void;
}

const RESOLUTIONS: ImageResolution[] = ['1K', '2K', '4K'];

export const SceneCard: React.FC<SceneCardProps> = ({
  storyTitle,
  storyGenre,
  node,
  allNodes,
  isStartNode,
  inventory,
  characters,
  lastEventSummary,
  canUndoRevision,
  onUndoRevision,
  imageSize,
  onChangeImageSize,
  onIllustrateScene,
  isIllustrating,
  illustrateError,
  onNarrateScene,
  onSelectChoice,
  onCustomContinue,
  isContinuing,
  continueError,
  onSaveNodeEdit,
  onCreateChildNode,
}) => {
  const [customAction, setCustomAction] = useState('');
  const [imgBroken, setImgBroken] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [narratorVoice, setNarratorVoice] = useState<NarratorVoiceId>('Charon');
  const [isNarratingLoading, setIsNarratingLoading] = useState(false);
  const [audioStatus, setAudioStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [narrateError, setNarrateError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const loadedAudioKeyRef = useRef<string | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    loadedAudioKeyRef.current = null;
    setAudioStatus('idle');
  };

  useEffect(() => {
    setImgBroken(false);
    setIsEditing(false);
    setNarrateError(null);
    stopAudio();
  }, [node.id]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  useEffect(() => {
    setImgBroken(false);
  }, [node.imageUrl]);

  const handleToggleNarration = async () => {
    setNarrateError(null);
    const activeKey = `${node.id}::${narratorVoice}::${node.prose.length}`;

    if (audioRef.current && loadedAudioKeyRef.current === activeKey) {
      if (audioStatus === 'playing') {
        audioRef.current.pause();
        setAudioStatus('paused');
      } else {
        await audioRef.current.play();
        setAudioStatus('playing');
      }
      return;
    }

    stopAudio();
    setIsNarratingLoading(true);
    try {
      const audioUrl = await onNarrateScene(narratorVoice);
      const audio = new Audio(audioUrl);
      audio.onended = () => {
        setAudioStatus('idle');
      };
      audio.onerror = () => {
        setNarrateError('Unable to decode scene audio playback.');
        setAudioStatus('idle');
      };
      audioRef.current = audio;
      loadedAudioKeyRef.current = activeKey;
      await audio.play();
      setAudioStatus('playing');
    } catch (err) {
      setNarrateError(
        err instanceof Error ? err.message : 'Unable to generate scene narration.'
      );
      setAudioStatus('idle');
    } finally {
      setIsNarratingLoading(false);
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customAction.trim();
    if (!trimmed || isContinuing) return;
    onCustomContinue(trimmed);
    setCustomAction('');
  };

  return (
    <article className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
      {/* Editorial Scene Header */}
      <div className="px-6 pt-6 pb-5 border-b border-zinc-200 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-500">
            <span className="font-mono tabular-nums text-zinc-700">
              Scene {String(node.chapterNumber).padStart(2, '0')}
            </span>
            <span aria-hidden="true">·</span>
            <span>{node.location}</span>
            <span aria-hidden="true">·</span>
            <span>{storyTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{storyGenre}</span>
            {node.isAiGenerated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#1D4ED8]">Fast AI Branch</span>
              </>
            )}
          </div>
          <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 [text-wrap:balance]">
            {node.title}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setIsEditing((prev) => !prev)}
          aria-pressed={isEditing}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
            isEditing
              ? 'bg-zinc-950 text-white border-zinc-950'
              : 'bg-white text-zinc-700 border-zinc-300 hover:border-zinc-400 hover:text-zinc-950'
          }`}
        >
          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isEditing ? 'Close Editor' : 'Edit Scene'}</span>
        </button>
      </div>

      {/* Illustrated Scene Canvas */}
      <div className="bg-zinc-100 border-b border-zinc-200">
        <div className="relative aspect-[16/9] max-h-[360px] w-full overflow-hidden bg-zinc-900">
          {node.imageUrl && !imgBroken ? (
            <img
              src={node.imageUrl}
              alt={`${node.title} — ${node.location}`}
              referrerPolicy="no-referrer"
              onError={() => setImgBroken(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-gradient-to-br from-zinc-900 via-zinc-800 to-slate-900 text-zinc-200">
              <ImageIcon className="w-8 h-8 text-zinc-400 mb-3" aria-hidden="true" />
              <p className="font-display text-lg font-medium text-white">{node.title}</p>
              <p className="mt-1 text-xs text-zinc-400 max-w-md">
                {node.imagePrompt}
              </p>
            </div>
          )}

          {isIllustrating && (
            <div
              className="absolute inset-0 bg-zinc-950/70 backdrop-blur-[2px] flex flex-col items-center justify-center text-white px-4 text-center"
              role="status"
              aria-live="polite"
            >
              <div className="w-7 h-7 border-2 border-white/30 border-t-white rounded-full animate-spin mb-3" />
              <p className="text-sm font-medium">
                Illustrating scene at {imageSize} resolution...
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                Using Nano Banana 3 studio renderer
              </p>
            </div>
          )}
        </div>

        {/* Illustration Resolution & Render Toolbar */}
        <div className="px-6 py-3 bg-[#FAFAFA] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 flex items-center gap-2">
            <span>Scene Illustration</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-800">
              {node.imageSize ? `Rendered at ${node.imageSize}` : 'Editorial Artwork'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Illustration resolution"
              className="inline-flex items-center p-0.5 bg-zinc-200/80 rounded-lg"
            >
              {RESOLUTIONS.map((size) => {
                const active = imageSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeImageSize(size)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                      active
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onIllustrateScene}
              disabled={isIllustrating}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isIllustrating ? 'Generating...' : `Generate ${imageSize} Art`}</span>
            </button>
          </div>
        </div>

        {illustrateError && (
          <div
            role="alert"
            className="px-6 py-2.5 bg-rose-50 border-t border-rose-200 text-xs text-rose-800"
          >
            {illustrateError}
          </div>
        )}
      </div>

      {isEditing ? (
        <div className="p-6 sm:p-8 bg-white">
          <NodeInlineEditor
            node={node}
            allNodes={allNodes}
            inventory={inventory}
            characters={characters}
            isStartNode={isStartNode}
            onSave={onSaveNodeEdit}
            onCreateChildNode={onCreateChildNode}
            onClose={() => setIsEditing(false)}
          />
        </div>
      ) : (
        <>
          {/* Narrative Prose & Voiceover */}
          <div className="px-6 py-6 sm:px-8 sm:py-7">
            <div className="pb-4 mb-5 border-b border-zinc-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-zinc-600">
                <Volume2 className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                <span className="font-medium text-zinc-800">Scene Voiceover</span>
                {audioStatus === 'playing' && (
                  <span className="font-mono text-[11px] text-[#1D4ED8]">Playing</span>
                )}
                {audioStatus === 'paused' && (
                  <span className="font-mono text-[11px] text-zinc-500">Paused</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="scene-narrator-voice" className="sr-only">
                  Narrator voice
                </label>
                <select
                  id="scene-narrator-voice"
                  value={narratorVoice}
                  onChange={(e) => {
                    stopAudio();
                    setNarratorVoice(e.target.value as NarratorVoiceId);
                  }}
                  disabled={isNarratingLoading}
                  className="px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-800 focus:outline-none focus:border-[#1D4ED8]"
                >
                  {NARRATOR_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={handleToggleNarration}
                  disabled={isNarratingLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-900 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-300 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  {audioStatus === 'playing' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause Audio</span>
                    </>
                  ) : audioStatus === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resume Audio</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isNarratingLoading ? 'Generating Audio...' : 'Listen to Scene'}</span>
                    </>
                  )}
                </button>

                {audioStatus !== 'idle' && (
                  <button
                    type="button"
                    onClick={stopAudio}
                    aria-label="Stop scene narration"
                    className="inline-flex items-center justify-center p-1.5 text-zinc-600 hover:text-zinc-950 bg-white border border-zinc-300 rounded-lg transition-colors"
                  >
                    <Square className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {narrateError && (
              <div role="alert" className="mb-4 px-3 py-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {narrateError}
              </div>
            )}

            {(lastEventSummary || canUndoRevision) && (
              <div className="mb-5 px-3.5 py-2.5 rounded-lg bg-[#FAFAFA] border border-zinc-200 text-xs text-zinc-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="font-semibold text-zinc-900">Outcome:</strong>{' '}
                  {lastEventSummary || 'Scene prose updated'}
                </span>
                {canUndoRevision && (
                  <button
                    type="button"
                    onClick={onUndoRevision}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Undo Revision</span>
                  </button>
                )}
              </div>
            )}

            <div className="max-w-[65ch] text-[15.5px] leading-[1.75] text-zinc-800 whitespace-pre-line">
              {node.prose}
            </div>
          </div>

          {/* Interactive Branch Choices */}
          <div className="px-6 pb-6 sm:px-8 sm:pb-8 pt-4 border-t border-zinc-200 bg-[#FAFAFA]/60">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-zinc-900">Choose Your Branch</h2>
              <span className="text-xs text-zinc-500 tabular-nums">
                {node.choices.length} available {node.choices.length === 1 ? 'path' : 'paths'}
              </span>
            </div>

            <div className="space-y-2.5">
              {node.choices.map((choice) => {
                const gate = isChoiceUnlocked(choice, inventory, characters);
                return (
                  <button
                    key={choice.id}
                    type="button"
                    disabled={!gate.unlocked || isContinuing}
                    onClick={() => onSelectChoice(choice)}
                    className={`w-full text-left px-4 py-3.5 rounded-lg border transition-colors flex items-center justify-between gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                      gate.unlocked
                        ? 'bg-white border-zinc-200 hover:border-[#1D4ED8] hover:bg-blue-50/30 text-zinc-950'
                        : 'bg-zinc-100 border-zinc-200 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium leading-snug">{choice.label}</div>
                      <div className="mt-1 text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                        {gate.unlocked ? (
                          <span>{choice.consequenceHint || 'Advance story'}</span>
                        ) : (
                          <span className="text-amber-800">{gate.reason}</span>
                        )}
                      </div>
                    </div>
                    {gate.unlocked ? (
                      <ArrowRight className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Lock className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Low-latency Custom AI Continuation */}
            <form onSubmit={handleCustomSubmit} className="mt-5 pt-5 border-t border-zinc-200">
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="custom-branch-input"
                  className="text-xs font-semibold text-zinc-800 flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  <span>Improvise Custom Branch</span>
                </label>
                <span className="text-xs text-zinc-500">Fast response · Gemini 3.5 Flash Lite</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="custom-branch-input"
                  type="text"
                  value={customAction}
                  onChange={(e) => setCustomAction(e.target.value)}
                  disabled={isContinuing}
                  placeholder="Describe what you inspect, say, or attempt next..."
                  className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white border border-zinc-300 rounded-lg text-zinc-950 placeholder:text-zinc-400 focus:outline-none focus:border-[#1D4ED8] focus:ring-2 focus:ring-[#1D4ED8]/20"
                />
                <button
                  type="submit"
                  disabled={!customAction.trim() || isContinuing}
                  className="px-4 py-2.5 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1"
                >
                  {isContinuing ? 'Branching...' : 'Continue Story'}
                </button>
              </div>

              {continueError && (
                <p role="alert" className="mt-2 text-xs text-rose-700">
                  {continueError}
                </p>
              )}
            </form>
          </div>
        </>
      )}
    </article>
  );
};
