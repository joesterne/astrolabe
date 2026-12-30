import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type {
  CharacterRelationship,
  InventoryItem,
  StoryChoice,
  StoryNode,
} from '../types/story';
import type { NodeEditableFields } from '../engine/storyEngine';

interface NodeInlineEditorProps {
  node: StoryNode;
  allNodes: StoryNode[];
  inventory: InventoryItem[];
  characters: CharacterRelationship[];
  isStartNode: boolean;
  onSave: (nodeId: string, patch: NodeEditableFields) => void;
  onCreateChildNode?: (
    parentNodeId: string,
    input: {
      choiceLabel: string;
      childTitle: string;
      childLocation: string;
      childProse: string;
    }
  ) => void;
  onDeleteNode?: (nodeId: string) => void;
  onClose?: () => void;
}

export const NodeInlineEditor: React.FC<NodeInlineEditorProps> = ({
  node,
  allNodes,
  inventory,
  characters,
  isStartNode,
  onSave,
  onCreateChildNode,
  onDeleteNode,
  onClose,
}) => {
  const [title, setTitle] = useState(node.title);
  const [location, setLocation] = useState(node.location);
  const [prose, setProse] = useState(node.prose);
  const [imagePrompt, setImagePrompt] = useState(node.imagePrompt);
  const [choices, setChoices] = useState<StoryChoice[]>(node.choices);
  const [savedNotice, setSavedNotice] = useState(false);

  const [showNewChildForm, setShowNewChildForm] = useState(false);
  const [childChoiceLabel, setChildChoiceLabel] = useState('');
  const [childTitle, setChildTitle] = useState('');
  const [childLocation, setChildLocation] = useState('');
  const [childProse, setChildProse] = useState('');

  useEffect(() => {
    setTitle(node.title);
    setLocation(node.location);
    setProse(node.prose);
    setImagePrompt(node.imagePrompt);
    setChoices(node.choices);
    setSavedNotice(false);
    setShowNewChildForm(false);
  }, [node.id, node.title, node.location, node.prose, node.imagePrompt, node.choices]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(node.id, {
      title: title.trim() || node.title,
      location: location.trim() || node.location,
      prose: prose.trim() || node.prose,
      imagePrompt: imagePrompt.trim() || node.imagePrompt,
      choices,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleAddChoice = () => {
    const nextChoice: StoryChoice = {
      id: `choice_${Date.now()}`,
      label: 'Investigate the new lead',
      targetNodeId: null,
      consequenceHint: 'Fast AI continuation',
    };
    const next = [...choices, nextChoice];
    setChoices(next);
    onSave(node.id, { choices: next });
  };

  const handleUpdateChoice = (idx: number, patch: Partial<StoryChoice>) => {
    setChoices((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const handleRemoveChoice = (idx: number) => {
    const next = choices.filter((_, i) => i !== idx);
    setChoices(next);
    onSave(node.id, { choices: next });
  };

  const handleSpawnChild = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateChildNode) return;
    onCreateChildNode(node.id, {
      choiceLabel: childChoiceLabel.trim() || `Proceed to ${childTitle.trim() || 'next scene'}`,
      childTitle: childTitle.trim() || 'New Branch Scene',
      childLocation: childLocation.trim() || node.location,
      childProse: childProse.trim() || 'New scene unfolding from this choice.',
    });
    setChildChoiceLabel('');
    setChildTitle('');
    setChildLocation('');
    setChildProse('');
    setShowNewChildForm(false);
  };

  // Collect known item ids from inventory + node choices for clean gate selection
  const knownItemIds = Array.from(
    new Set([
      ...inventory.map((i) => i.id),
      ...allNodes.flatMap((n) =>
        n.choices.flatMap((c) => (c.addItems ? c.addItems.map((a) => a.id) : []))
      ),
    ])
  );

  return (
    <div className="space-y-5">
      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`edit-title-${node.id}`} className="block text-xs font-medium text-zinc-700 mb-1">
              Scene Title
            </label>
            <input
              id={`edit-title-${node.id}`}
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
          <div>
            <label htmlFor={`edit-location-${node.id}`} className="block text-xs font-medium text-zinc-700 mb-1">
              Location
            </label>
            <input
              id={`edit-location-${node.id}`}
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>
        </div>

        <div>
          <label htmlFor={`edit-prose-${node.id}`} className="block text-xs font-medium text-zinc-700 mb-1">
            Scene Narrative Prose
          </label>
          <textarea
            id={`edit-prose-${node.id}`}
            rows={5}
            value={prose}
            onChange={(e) => setProse(e.target.value)}
            className="w-full px-3 py-2 text-sm leading-relaxed bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div>
          <label htmlFor={`edit-prompt-${node.id}`} className="block text-xs font-medium text-zinc-700 mb-1">
            Illustration Prompt
          </label>
          <input
            id={`edit-prompt-${node.id}`}
            type="text"
            value={imagePrompt}
            onChange={(e) => setImagePrompt(e.target.value)}
            className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        {/* Choice Editor List */}
        <div className="pt-3 border-t border-zinc-200">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-semibold text-zinc-900">
              Branch Choices ({choices.length})
            </h3>
            <div className="flex items-center gap-2">
              {onCreateChildNode && (
                <button
                  type="button"
                  onClick={() => setShowNewChildForm((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-blue-50/70 hover:bg-blue-100/70 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>New Child Scene</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleAddChoice}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-800 bg-zinc-100 hover:bg-zinc-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Choice</span>
              </button>
            </div>
          </div>

          {choices.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No outgoing choices on this scene yet. Add a choice or spawn a new child scene.
            </p>
          ) : (
            <div className="space-y-3">
              {choices.map((choice, idx) => (
                <div
                  key={choice.id}
                  className="p-3 bg-[#FAFAFA] border border-zinc-200 rounded-lg space-y-2.5"
                >
                  <div className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <label htmlFor={`choice-label-${choice.id}`} className="sr-only">
                        Choice label
                      </label>
                      <input
                        id={`choice-label-${choice.id}`}
                        type="text"
                        value={choice.label}
                        onChange={(e) => handleUpdateChoice(idx, { label: e.target.value })}
                        placeholder="Choice button label"
                        className="w-full px-2.5 py-1.5 text-xs font-medium bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveChoice(idx)}
                      aria-label={`Delete choice ${choice.label}`}
                      className="p-1.5 text-zinc-500 hover:text-rose-700 bg-white border border-zinc-200 rounded-md"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label htmlFor={`choice-target-${choice.id}`} className="block text-[11px] text-zinc-500 mb-0.5">
                        Target Scene
                      </label>
                      <select
                        id={`choice-target-${choice.id}`}
                        value={choice.targetNodeId ?? ''}
                        onChange={(e) =>
                          handleUpdateChoice(idx, {
                            targetNodeId: e.target.value ? e.target.value : null,
                          })
                        }
                        className="w-full px-2 py-1.5 text-xs bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      >
                        <option value="">Fast AI Continuation (Dynamic)</option>
                        {allNodes
                          .filter((n) => n.id !== node.id)
                          .map((target) => (
                            <option key={target.id} value={target.id}>
                              Scene {String(target.chapterNumber).padStart(2, '0')}: {target.title}
                            </option>
                          ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`choice-hint-${choice.id}`} className="block text-[11px] text-zinc-500 mb-0.5">
                        Consequence Hint
                      </label>
                      <input
                        id={`choice-hint-${choice.id}`}
                        type="text"
                        value={choice.consequenceHint ?? ''}
                        onChange={(e) => handleUpdateChoice(idx, { consequenceHint: e.target.value })}
                        placeholder="e.g. Gains clue · +1 Trust"
                        className="w-full px-2 py-1.5 text-xs bg-white border border-zinc-300 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label htmlFor={`choice-req-item-${choice.id}`} className="block text-[11px] text-zinc-500 mb-0.5">
                        Requires Item
                      </label>
                      <select
                        id={`choice-req-item-${choice.id}`}
                        value={choice.requiresItemId ?? ''}
                        onChange={(e) =>
                          handleUpdateChoice(idx, {
                            requiresItemId: e.target.value || undefined,
                          })
                        }
                        className="w-full px-2 py-1 text-xs bg-white border border-zinc-300 rounded-md"
                      >
                        <option value="">None</option>
                        {knownItemIds.map((itemId) => (
                          <option key={itemId} value={itemId}>
                            {itemId.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`choice-req-char-${choice.id}`} className="block text-[11px] text-zinc-500 mb-0.5">
                        Requires Trust With
                      </label>
                      <select
                        id={`choice-req-char-${choice.id}`}
                        value={choice.requiresCharacterId ?? ''}
                        onChange={(e) =>
                          handleUpdateChoice(idx, {
                            requiresCharacterId: e.target.value || undefined,
                            minTrust: e.target.value ? choice.minTrust ?? 1 : undefined,
                          })
                        }
                        className="w-full px-2 py-1 text-xs bg-white border border-zinc-300 rounded-md"
                      >
                        <option value="">None</option>
                        {characters.map((ch) => (
                          <option key={ch.id} value={ch.id}>
                            {ch.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor={`choice-min-trust-${choice.id}`} className="block text-[11px] text-zinc-500 mb-0.5">
                        Min Trust (-5 to 5)
                      </label>
                      <input
                        id={`choice-min-trust-${choice.id}`}
                        type="number"
                        min={-5}
                        max={5}
                        disabled={!choice.requiresCharacterId}
                        value={choice.minTrust ?? 1}
                        onChange={(e) =>
                          handleUpdateChoice(idx, {
                            minTrust: Number(e.target.value),
                          })
                        }
                        className="w-full px-2 py-1 text-xs bg-white border border-zinc-300 rounded-md disabled:bg-zinc-100"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            {onDeleteNode && !isStartNode && (
              <button
                type="button"
                onClick={() => onDeleteNode(node.id)}
                className="px-3 py-1.5 text-xs font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors"
              >
                Delete Scene
              </button>
            )}
            {savedNotice && (
              <span className="text-xs font-medium text-emerald-700">
                Changes saved
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50"
              >
                Done
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-zinc-950 hover:bg-zinc-800 rounded-lg transition-colors"
            >
              Save Scene Changes
            </button>
          </div>
        </div>
      </form>

      {/* Inline Child Node Spawner */}
      {showNewChildForm && onCreateChildNode && (
        <form
          onSubmit={handleSpawnChild}
          className="p-4 bg-blue-50/40 border border-blue-200 rounded-xl space-y-3"
        >
          <h4 className="text-xs font-semibold text-zinc-900">
            Spawn Linked Child Scene from “{node.title}”
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="spawn-choice-label" className="block text-[11px] font-medium text-zinc-700 mb-1">
                Choice Label
              </label>
              <input
                id="spawn-choice-label"
                type="text"
                value={childChoiceLabel}
                onChange={(e) => setChildChoiceLabel(e.target.value)}
                placeholder="e.g., Climb the spiral belfry"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
              />
            </div>
            <div>
              <label htmlFor="spawn-child-title" className="block text-[11px] font-medium text-zinc-700 mb-1">
                New Scene Title
              </label>
              <input
                id="spawn-child-title"
                type="text"
                value={childTitle}
                onChange={(e) => setChildTitle(e.target.value)}
                placeholder="e.g., The Wind-Swept Belfry"
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label htmlFor="spawn-child-location" className="block text-[11px] font-medium text-zinc-700 mb-1">
              Location
            </label>
            <input
              id="spawn-child-location"
              type="text"
              value={childLocation}
              onChange={(e) => setChildLocation(e.target.value)}
              placeholder={node.location}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="spawn-child-prose" className="block text-[11px] font-medium text-zinc-700 mb-1">
              Opening Prose
            </label>
            <textarea
              id="spawn-child-prose"
              rows={2}
              value={childProse}
              onChange={(e) => setChildProse(e.target.value)}
              placeholder="Write what happens when the player arrives..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewChildForm(false)}
              className="px-3 py-1.5 text-xs text-zinc-700 bg-white border border-zinc-300 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md"
            >
              Create &amp; Link Scene
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
