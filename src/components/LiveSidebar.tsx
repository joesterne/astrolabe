import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Backpack,
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  GitBranchPlus,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  NotebookPen,
  PenLine,
  RotateCcw,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { evaluateTradeOffer } from '../engine/storyEngine';
import { ScratchpadPanel } from './ScratchpadPanel';
import { CodexPanel } from './CodexPanel';
import type {
  CharacterRelationship,
  ChatbotRoleId,
  ChatMessage,
  ChatModelId,
  CodexCategory,
  CodexEntry,
  DiscoveredSecret,
  HistoryEntry,
  InventoryItem,
  ScratchpadNote,
  ScratchpadNoteKind,
  TradeOffer,
} from '../types/story';

export type SidebarTab = 'tracker' | 'scratchpad' | 'codex' | 'chat';

export const CHATBOT_ROLES: Array<{
  id: ChatbotRoleId;
  label: string;
  description: string;
  systemInstruction: string;
}> = [
  {
    id: 'lorekeeper',
    label: 'Story Lorekeeper',
    description: 'Tracks clues, world rules, and character motives',
    systemInstruction:
      'You are the Story Lorekeeper for an interactive fiction studio. Keep track of clues, inventory items, character motivations, and world consistency. Give concise, actionable answers grounded in the active story context.',
  },
  {
    id: 'architect',
    label: 'Plot Architect',
    description: 'Designs branching twists and high-stakes choices',
    systemInstruction:
      'You are the Plot Architect for an interactive fiction studio. Propose compelling branching paths, dilemma-driven choices, and unexpected consequences that make use of the player’s current inventory and relationships.',
  },
  {
    id: 'dialogue',
    label: 'Dialogue Coach',
    description: 'Crafts character voice and tense exchanges',
    systemInstruction:
      'You are a literary Dialogue Coach. Help the writer craft distinct character voices, subtext-rich exchanges, and memorable lines tailored to each character’s current trust level.',
  },
  {
    id: 'director',
    label: 'Scene Director',
    description: 'Refines sensory prose and illustration prompts',
    systemInstruction:
      'You are a Scene Director for illustrated interactive fiction. Suggest atmospheric lighting, sensory details, and visual framing for scene cards without cliché tropes.',
  },
];

export const CHAT_MODELS: Array<{
  id: ChatModelId;
  label: string;
  bestFor: string;
}> = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', bestFor: 'Fast responses' },
  { id: 'gemini-helium', label: 'Gemini Helium', bestFor: 'General tasks' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', bestFor: 'Complex interactive tasks' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', bestFor: 'Deep reasoning' },
];

export interface BarterProposalResult {
  accepted: boolean;
  npcDialogue: string;
  receiveItemName?: string;
  trustDelta: number;
}

export interface CraftAttemptResult {
  discovered: boolean;
  resultItemName?: string;
  secretText: string;
}

interface LiveSidebarProps {
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  inventory: InventoryItem[];
  characters: CharacterRelationship[];
  history: HistoryEntry[];
  availableTrades: TradeOffer[];
  completedTradeIds: string[];
  onExecuteTrade: (offer: TradeOffer) => void;
  onProposeBarter: (input: {
    npcId: string;
    giveItemId: string;
    requestedTerms: string;
  }) => Promise<BarterProposalResult>;
  discoveredSecrets: DiscoveredSecret[];
  onCombineItems: (itemAId: string, itemBId: string) => Promise<CraftAttemptResult>;
  onRewindHistoryEntry: (entryId: string) => void;
  scratchpadNotes: ScratchpadNote[];
  scratchpadFreeform: string;
  currentSceneLabel: string;
  onAddScratchpadNote: (input: { kind: ScratchpadNoteKind; text: string }) => void;
  onToggleScratchpadNote: (noteId: string) => void;
  onDeleteScratchpadNote: (noteId: string) => void;
  onChangeScratchpadFreeform: (text: string) => void;
  codexEntries: CodexEntry[];
  onAddCodexEntry: (input: {
    title: string;
    category: CodexCategory;
    summary: string;
  }) => void;
  onDeleteCodexEntry: (entryId: string) => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  chatMessages: ChatMessage[];
  selectedRole: ChatbotRoleId;
  onChangeRole: (role: ChatbotRoleId) => void;
  selectedModel: ChatModelId;
  onChangeModel: (model: ChatModelId) => void;
  onSendChatMessage: (text: string) => void;
  onClearChat: () => void;
  isChatStreaming: boolean;
  chatError: string | null;
  onApplyChatAsBranch: (text: string) => void;
  onReviseSceneFromChat: (text: string, model?: ChatModelId) => void;
  onIllustrateFromChat: (text: string) => void;
  isApplyingAction: boolean;
}

export const LiveSidebar: React.FC<LiveSidebarProps> = ({
  activeTab,
  onChangeTab,
  inventory,
  characters,
  history,
  availableTrades,
  completedTradeIds,
  onExecuteTrade,
  onProposeBarter,
  discoveredSecrets,
  onCombineItems,
  onRewindHistoryEntry,
  scratchpadNotes,
  scratchpadFreeform,
  currentSceneLabel,
  onAddScratchpadNote,
  onToggleScratchpadNote,
  onDeleteScratchpadNote,
  onChangeScratchpadFreeform,
  codexEntries,
  onAddCodexEntry,
  onDeleteCodexEntry,
  onExportMarkdown,
  onExportJson,
  chatMessages,
  selectedRole,
  onChangeRole,
  selectedModel,
  onChangeModel,
  onSendChatMessage,
  onClearChat,
  isChatStreaming,
  chatError,
  onApplyChatAsBranch,
  onReviseSceneFromChat,
  onIllustrateFromChat,
  isApplyingAction,
}) => {
  const [draftMessage, setDraftMessage] = useState('');
  const [isBarterOpen, setIsBarterOpen] = useState(false);
  const [barterNpcId, setBarterNpcId] = useState(() => characters[0]?.id ?? '');
  const [barterItemId, setBarterItemId] = useState(() => inventory[0]?.id ?? '');
  const [barterRequest, setBarterRequest] = useState('');
  const [isBartering, setIsBartering] = useState(false);
  const [barterError, setBarterError] = useState<string | null>(null);
  const [barterResult, setBarterResult] = useState<BarterProposalResult | null>(null);
  const [craftItemAId, setCraftItemAId] = useState(() => inventory[0]?.id ?? '');
  const [craftItemBId, setCraftItemBId] = useState(
    () => inventory[1]?.id ?? inventory[0]?.id ?? ''
  );
  const [isCrafting, setIsCrafting] = useState(false);
  const [craftError, setCraftError] = useState<string | null>(null);
  const [craftResult, setCraftResult] = useState<CraftAttemptResult | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (characters.length > 0 && !characters.some((c) => c.id === barterNpcId)) {
      setBarterNpcId(characters[0].id);
    }
  }, [characters, barterNpcId]);

  useEffect(() => {
    if (inventory.length > 0 && !inventory.some((i) => i.id === barterItemId)) {
      setBarterItemId(inventory[0].id);
    } else if (inventory.length === 0 && barterItemId) {
      setBarterItemId('');
    }
  }, [inventory, barterItemId]);

  useEffect(() => {
    if (inventory.length === 0) {
      if (craftItemAId) setCraftItemAId('');
      if (craftItemBId) setCraftItemBId('');
      return;
    }

    const nextA = inventory.some((i) => i.id === craftItemAId)
      ? craftItemAId
      : inventory[0].id;
    if (nextA !== craftItemAId) {
      setCraftItemAId(nextA);
    }

    const validB = inventory.some((i) => i.id === craftItemBId);
    if (!validB) {
      const fallbackB = inventory.find((i) => i.id !== nextA)?.id ?? inventory[0].id;
      setCraftItemBId(fallbackB);
    }
  }, [inventory, craftItemAId, craftItemBId]);

  useEffect(() => {
    if (activeTab === 'chat') {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, activeTab]);

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMessage.trim();
    if (!trimmed || isChatStreaming) return;
    onSendChatMessage(trimmed);
    setDraftMessage('');
  };

  const handleSubmitBarter = async (e: React.FormEvent) => {
    e.preventDefault();
    setBarterError(null);
    const trimmedTerms = barterRequest.trim();
    if (!barterNpcId) {
      setBarterError('Select an NPC to barter with.');
      return;
    }
    if (!barterItemId) {
      setBarterError('Carry at least one item to propose a barter.');
      return;
    }
    if (!trimmedTerms) {
      setBarterError('Describe what item or favor you want in return.');
      return;
    }

    setIsBartering(true);
    try {
      const result = await onProposeBarter({
        npcId: barterNpcId,
        giveItemId: barterItemId,
        requestedTerms: trimmedTerms,
      });
      setBarterResult(result);
      if (result.accepted) {
        setBarterRequest('');
      }
    } catch (err) {
      setBarterError(
        err instanceof Error ? err.message : 'Unable to evaluate barter proposal.'
      );
    } finally {
      setIsBartering(false);
    }
  };

  const handleSubmitCraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setCraftError(null);

    if (inventory.length < 2) {
      setCraftError('Carry at least two items to combine on the bench.');
      return;
    }
    if (!craftItemAId || !craftItemBId || craftItemAId === craftItemBId) {
      setCraftError('Select two different items to combine.');
      return;
    }

    setIsCrafting(true);
    try {
      const result = await onCombineItems(craftItemAId, craftItemBId);
      setCraftResult(result);
    } catch (err) {
      setCraftError(
        err instanceof Error ? err.message : 'Unable to test item combination.'
      );
    } finally {
      setIsCrafting(false);
    }
  };

  const currentRoleInfo = CHATBOT_ROLES.find((r) => r.id === selectedRole) ?? CHATBOT_ROLES[0];

  return (
    <aside
      aria-label="Live story sidebar"
      className="bg-white border border-zinc-200 rounded-xl flex flex-col overflow-hidden lg:h-[calc(100vh-7rem)]"
    >
      {/* Segmented Sidebar Switch */}
      <div className="p-2 border-b border-zinc-200 bg-[#FAFAFA]">
        <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeTab('tracker')}
            aria-pressed={activeTab === 'tracker'}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              activeTab === 'tracker'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <Backpack className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Live State</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('scratchpad')}
            aria-pressed={activeTab === 'scratchpad'}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              activeTab === 'scratchpad'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <NotebookPen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Scratchpad</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('codex')}
            aria-pressed={activeTab === 'codex'}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              activeTab === 'codex'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Codex</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('chat')}
            aria-pressed={activeTab === 'chat'}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
              activeTab === 'chat'
                ? 'bg-white text-zinc-950 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Co-Author</span>
          </button>
        </div>
      </div>

      {activeTab === 'tracker' ? (
        <div className="flex-1 overflow-y-auto divide-y divide-zinc-200">
          {/* Inventory Section */}
          <section className="p-5" aria-labelledby="inventory-heading">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h2 id="inventory-heading" className="text-sm font-semibold text-zinc-950 flex items-center gap-2">
                <Backpack className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                <span>Inventory</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {inventory.length} {inventory.length === 1 ? 'item' : 'items'}
              </span>
            </div>

            {inventory.length === 0 ? (
              <p className="text-xs text-zinc-500 py-2">
                Your satchel is empty. Choices and branches can uncover new clues or tools.
              </p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {inventory.map((item) => (
                  <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-zinc-900">{item.name}</span>
                      <span className="text-xs font-mono tabular-nums text-zinc-500 shrink-0">
                        x{item.quantity}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-600 leading-relaxed">
                      {item.description}
                    </p>
                    {item.originScene && (
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {item.originScene.startsWith('Traded') ||
                        item.originScene.startsWith('Bartered') ||
                        item.originScene.startsWith('Crafted')
                          ? item.originScene
                          : `Found at ${item.originScene}`}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {/* Crafting Bench Subsection */}
            <div className="mt-4 pt-4 border-t border-zinc-200">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h3 className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                  <span>Crafting Bench</span>
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                  {discoveredSecrets.length} discovered
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 leading-relaxed mb-2.5">
                Combine two carried items to uncover hidden inscriptions, passkeys, or secrets.
              </p>

              <form onSubmit={handleSubmitCraft} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="craft-item-a-select"
                      className="block text-[11px] font-medium text-zinc-700 mb-1"
                    >
                      First Item
                    </label>
                    <select
                      id="craft-item-a-select"
                      value={craftItemAId}
                      onChange={(e) => {
                        setCraftItemAId(e.target.value);
                        setCraftError(null);
                      }}
                      disabled={inventory.length === 0 || isCrafting}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 disabled:bg-zinc-100 focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {inventory.length === 0 ? (
                        <option value="">No items</option>
                      ) : (
                        inventory.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="craft-item-b-select"
                      className="block text-[11px] font-medium text-zinc-700 mb-1"
                    >
                      Second Item
                    </label>
                    <select
                      id="craft-item-b-select"
                      value={craftItemBId}
                      onChange={(e) => {
                        setCraftItemBId(e.target.value);
                        setCraftError(null);
                      }}
                      disabled={inventory.length === 0 || isCrafting}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 disabled:bg-zinc-100 focus:outline-none focus:border-[#1D4ED8]"
                    >
                      {inventory.length === 0 ? (
                        <option value="">No items</option>
                      ) : (
                        inventory.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {craftError && (
                  <p role="alert" className="text-[11px] text-rose-700">
                    {craftError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isCrafting || inventory.length < 2}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isCrafting ? 'Examining items...' : 'Combine Items'}</span>
                </button>
              </form>

              {craftResult && (
                <div
                  role="status"
                  className="mt-2.5 py-2 px-2.5 bg-[#FAFAFA] border border-zinc-200 rounded-md text-xs text-zinc-800 leading-relaxed"
                >
                  <p
                    className={`font-medium ${
                      craftResult.discovered ? 'text-emerald-800' : 'text-zinc-900'
                    }`}
                  >
                    {craftResult.discovered
                      ? `Secret Discovered${
                          craftResult.resultItemName
                            ? ` · +1 ${craftResult.resultItemName}`
                            : ''
                        }`
                      : 'No Combination Found'}
                  </p>
                  <p className="mt-0.5 text-zinc-600">{craftResult.secretText}</p>
                </div>
              )}

              {discoveredSecrets.length > 0 && (
                <div className="mt-3 pt-2.5 border-t border-zinc-100">
                  <p className="text-[11px] font-semibold text-zinc-700 mb-1.5">
                    Discovered Secrets
                  </p>
                  <ul className="divide-y divide-zinc-100">
                    {discoveredSecrets.map((secret) => (
                      <li key={secret.id} className="py-2 first:pt-0 last:pb-0">
                        <p className="text-xs font-medium text-zinc-900">{secret.title}</p>
                        <p className="text-[11px] font-mono text-zinc-400">
                          {secret.ingredientNames[0]} + {secret.ingredientNames[1]}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-600 leading-relaxed">
                          {secret.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* NPC Trade & Barter Subsection */}
            <div className="mt-4 pt-4 border-t border-zinc-200">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                  <span>Dialogue Trades &amp; Barter</span>
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                  {availableTrades.length} {availableTrades.length === 1 ? 'offer' : 'offers'}
                </span>
              </div>

              {availableTrades.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  No preset NPC trade offers in this scene. You can still propose a custom barter below.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {availableTrades.map((offer) => {
                    const status = evaluateTradeOffer(
                      offer,
                      inventory,
                      characters,
                      completedTradeIds
                    );
                    const trustBonus =
                      typeof offer.trustDeltaOnTrade === 'number' && offer.trustDeltaOnTrade !== 0
                        ? `${offer.trustDeltaOnTrade > 0 ? '+' : ''}${offer.trustDeltaOnTrade} Trust`
                        : null;

                    return (
                      <li key={offer.id} className="py-3 first:pt-1 last:pb-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-950">
                            {offer.npcName}
                          </span>
                          {trustBonus && (
                            <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                              {trustBonus}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs italic text-zinc-600 leading-relaxed">
                          &ldquo;{offer.dialogueLine}&rdquo;
                        </p>
                        <div className="mt-2 text-[11px] text-zinc-700 leading-snug">
                          <span className="font-medium">Give:</span>{' '}
                          {offer.giveQuantity}x {offer.giveItemName}
                          <span className="mx-1.5 text-zinc-400">·</span>
                          <span className="font-medium">Receive:</span>{' '}
                          {offer.receiveItem.quantity}x {offer.receiveItem.name}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          {status.completed ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Traded</span>
                            </span>
                          ) : status.unlocked ? (
                            <button
                              type="button"
                              onClick={() => onExecuteTrade(offer)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                            >
                              <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                              <span>Trade for {offer.receiveItem.name}</span>
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{status.reason}</span>
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Custom Barter Proposal Disclosure */}
              <div className="mt-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  aria-expanded={isBarterOpen}
                  onClick={() => {
                    setIsBarterOpen((prev) => !prev);
                    setBarterError(null);
                  }}
                  className="w-full flex items-center justify-between text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                >
                  <span>Propose Custom Barter</span>
                  {isBarterOpen ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                {isBarterOpen && (
                  <form onSubmit={handleSubmitBarter} className="mt-2.5 space-y-2.5">
                    <div>
                      <label htmlFor="barter-npc-select" className="block text-[11px] font-medium text-zinc-700 mb-1">
                        Trade Partner
                      </label>
                      <select
                        id="barter-npc-select"
                        value={barterNpcId}
                        onChange={(e) => setBarterNpcId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {characters.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.score > 0 ? `+${c.score}` : c.score} · {c.statusLabel})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="barter-item-select" className="block text-[11px] font-medium text-zinc-700 mb-1">
                        Item to Offer
                      </label>
                      <select
                        id="barter-item-select"
                        value={barterItemId}
                        onChange={(e) => setBarterItemId(e.target.value)}
                        disabled={inventory.length === 0}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 disabled:bg-zinc-100 focus:outline-none focus:border-[#1D4ED8]"
                      >
                        {inventory.length === 0 ? (
                          <option value="">No items available</option>
                        ) : (
                          inventory.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name} (x{item.quantity})
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="barter-request-input" className="block text-[11px] font-medium text-zinc-700 mb-1">
                        Desired Item or Favor
                      </label>
                      <input
                        id="barter-request-input"
                        type="text"
                        value={barterRequest}
                        onChange={(e) => setBarterRequest(e.target.value)}
                        placeholder="e.g., Vault spare key or rigging pass"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#1D4ED8]"
                      />
                    </div>

                    {barterError && (
                      <p role="alert" className="text-[11px] text-rose-700">
                        {barterError}
                      </p>
                    )}

                    {barterResult && (
                      <div className="py-2 px-2.5 bg-[#FAFAFA] border border-zinc-200 rounded-md text-xs text-zinc-800 leading-relaxed">
                        <p className="font-medium text-zinc-950">
                          {barterResult.accepted ? 'Barter Accepted' : 'Barter Declined'}
                          {barterResult.receiveItemName ? ` · +1 ${barterResult.receiveItemName}` : ''}
                        </p>
                        <p className="mt-0.5 italic text-zinc-600">
                          &ldquo;{barterResult.npcDialogue}&rdquo;
                        </p>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isBartering || inventory.length === 0 || characters.length === 0}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 hover:bg-zinc-800 disabled:opacity-50 rounded-md transition-colors"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isBartering ? 'Negotiating...' : 'Offer Barter'}</span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          </section>

          {/* Character Relationships Section */}
          <section className="p-5" aria-labelledby="relationships-heading">
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <h2 id="relationships-heading" className="text-sm font-semibold text-zinc-950 flex items-center gap-2">
                <Users className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                <span>Relationships</span>
              </h2>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {characters.length} cast
              </span>
            </div>

            <ul className="space-y-4">
              {characters.map((char) => {
                const meterPercent = Math.round(((char.score + 5) / 10) * 100);
                const scoreFormatted = char.score > 0 ? `+${char.score}` : `${char.score}`;
                const meterColor =
                  char.score >= 2
                    ? 'bg-[#1D4ED8]'
                    : char.score <= -1
                    ? 'bg-amber-600'
                    : 'bg-zinc-500';

                return (
                  <li key={char.id} className="pb-4 border-b border-zinc-100 last:border-b-0 last:pb-0">
                    <div className="flex items-start gap-3">
                      {char.avatarUrl ? (
                        <img
                          src={char.avatarUrl}
                          alt={char.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover border border-zinc-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-zinc-100 border border-zinc-200 flex items-center justify-center text-xs font-semibold text-zinc-700 shrink-0">
                          {char.name
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')}
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-medium text-zinc-950 truncate">
                            {char.name}
                          </span>
                          <span className="text-xs font-mono tabular-nums font-medium text-zinc-800 shrink-0">
                            {scoreFormatted} · {char.statusLabel}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500">{char.role}</p>

                        <div
                          className="mt-2 h-1.5 w-full bg-zinc-100 rounded-full overflow-hidden"
                          aria-hidden="true"
                        >
                          <div
                            className={`h-full ${meterColor} transition-all duration-200`}
                            style={{ width: `${meterPercent}%` }}
                          />
                        </div>

                        <p className="mt-2 text-xs text-zinc-600 leading-relaxed">
                          {char.latestNote}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Recent Decision Log */}
          <section className="p-5" aria-labelledby="trail-heading">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 id="trail-heading" className="text-sm font-semibold text-zinc-950">
                Decision Log
              </h2>
              <span className="text-xs font-mono tabular-nums text-zinc-500">
                {history.length} {history.length === 1 ? 'step' : 'steps'}
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No choices recorded yet. Select a branch to begin your trail.
              </p>
            ) : (
              <ol className="space-y-3">
                {history
                  .slice(-8)
                  .reverse()
                  .map((entry, idx) => (
                    <li key={entry.id} className="text-xs text-zinc-700 leading-snug">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono tabular-nums text-zinc-400 mr-1.5">
                            {String(history.length - idx).padStart(2, '0')}.
                          </span>
                          <span className="font-medium text-zinc-900">{entry.choiceLabel}</span>
                          {entry.deltasSummary && (
                            <div className="mt-0.5 pl-6 text-[11px] text-zinc-500">
                              {entry.deltasSummary}
                            </div>
                          )}
                        </div>
                        {entry.snapshotBefore && (
                          <button
                            type="button"
                            onClick={() => onRewindHistoryEntry(entry.id)}
                            aria-label={`Rewind before ${entry.choiceLabel}`}
                            title="Rewind items, trust, and scene back before this step"
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] hover:bg-blue-50 border border-zinc-200 rounded transition-colors whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Rewind</span>
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
              </ol>
            )}
          </section>
        </div>
      ) : activeTab === 'scratchpad' ? (
        <ScratchpadPanel
          notes={scratchpadNotes}
          freeformText={scratchpadFreeform}
          currentSceneLabel={currentSceneLabel}
          onAddNote={onAddScratchpadNote}
          onToggleResolved={onToggleScratchpadNote}
          onDeleteNote={onDeleteScratchpadNote}
          onChangeFreeform={onChangeScratchpadFreeform}
        />
      ) : activeTab === 'codex' ? (
        <CodexPanel
          entries={codexEntries}
          currentSceneLabel={currentSceneLabel}
          onAddEntry={onAddCodexEntry}
          onDeleteEntry={onDeleteCodexEntry}
          onExportMarkdown={onExportMarkdown}
          onExportJson={onExportJson}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-[460px] lg:min-h-0">
          {/* Role & Model Selectors */}
          <div className="p-4 border-b border-zinc-200 bg-[#FAFAFA] space-y-3">
            <div>
              <label htmlFor="chatbot-role-select" className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Assistant Role
              </label>
              <select
                id="chatbot-role-select"
                value={selectedRole}
                onChange={(e) => onChangeRole(e.target.value as ChatbotRoleId)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 focus:outline-none focus:border-[#1D4ED8]"
              >
                {CHATBOT_ROLES.map((role) => (
                  <option key={role.id} value={role.id}>
                    {role.label} — {role.description}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="chatbot-model-select" className="block text-[11px] font-semibold text-zinc-600 mb-1">
                Gemini Model
              </label>
              <select
                id="chatbot-model-select"
                value={selectedModel}
                onChange={(e) => onChangeModel(e.target.value as ChatModelId)}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-zinc-300 rounded-md text-zinc-900 focus:outline-none focus:border-[#1D4ED8]"
              >
                {CHAT_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} · {m.bestFor}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Scrollable Message Thread */}
          <div
            className="flex-1 overflow-y-auto p-4 space-y-4 min-h-[260px]"
            aria-label="Co-author conversation history"
          >
            {chatMessages.length === 0 ? (
              <div className="py-4 text-center">
                <p className="text-xs font-medium text-zinc-800">
                  {currentRoleInfo.label} ready
                </p>
                <p className="mt-1 text-xs text-zinc-500 leading-relaxed">
                  Ask for branching plot ideas, scene rewrites, or visual direction—then apply any reply directly to your story.
                </p>
                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => onSendChatMessage('Suggest two surprising next branches using my current inventory.')}
                    className="w-full text-left px-3 py-2 text-xs text-zinc-700 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 rounded-lg transition-colors"
                  >
                    Suggest two branches using my current inventory
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendChatMessage('Rewrite this scene with sharper tension and a vivid visual focus.')}
                    className="w-full text-left px-3 py-2 text-xs text-zinc-700 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-200 rounded-lg transition-colors"
                  >
                    Rewrite this scene with sharper tension
                  </button>
                </div>
              </div>
            ) : (
              chatMessages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isLatestFinished =
                  !isUser &&
                  Boolean(msg.text) &&
                  !(isChatStreaming && idx === chatMessages.length - 1);

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-1 text-[11px] text-zinc-500">
                      {isUser ? (
                        <span>You</span>
                      ) : (
                        <span>
                          {msg.roleLabel || currentRoleInfo.label} · {msg.model || selectedModel}
                        </span>
                      )}
                    </div>
                    <div
                      className={`max-w-[94%] px-3.5 py-2.5 rounded-xl text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-zinc-950 text-white'
                          : 'bg-[#FAFAFA] border border-zinc-200 text-zinc-800'
                      }`}
                    >
                      {msg.text
                        ? msg.text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                            part.startsWith('**') && part.endsWith('**') ? (
                              <strong key={i} className="font-semibold">
                                {part.slice(2, -2)}
                              </strong>
                            ) : (
                              <React.Fragment key={i}>{part}</React.Fragment>
                            )
                          )
                        : isChatStreaming
                        ? 'Thinking...'
                        : ''}
                    </div>

                    {isLatestFinished && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isApplyingAction}
                          onClick={() => onApplyChatAsBranch(msg.text)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1D4ED8] bg-blue-50/70 hover:bg-blue-100/80 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          <GitBranchPlus className="w-3 h-3" aria-hidden="true" />
                          <span>Apply as Next Branch</span>
                        </button>
                        <button
                          type="button"
                          disabled={isApplyingAction}
                          onClick={() => onReviseSceneFromChat(msg.text, msg.model)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          <PenLine className="w-3 h-3" aria-hidden="true" />
                          <span>Revise Scene Prose</span>
                        </button>
                        <button
                          type="button"
                          disabled={isApplyingAction}
                          onClick={() => onIllustrateFromChat(msg.text)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
                        >
                          <ImageIcon className="w-3 h-3" aria-hidden="true" />
                          <span>Illustrate with This</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={threadEndRef} />
          </div>

          {chatError && (
            <div role="alert" className="px-4 py-2 bg-rose-50 border-t border-rose-200 text-xs text-rose-700">
              {chatError}
            </div>
          )}

          {/* Chat Composer */}
          <form onSubmit={handleSubmitChat} className="p-3 border-t border-zinc-200 bg-[#FAFAFA]">
            <div className="flex items-end gap-2">
              <div className="flex-1 min-w-0">
                <label htmlFor="chat-composer-input" className="sr-only">
                  Message Co-Author
                </label>
                <textarea
                  id="chat-composer-input"
                  rows={2}
                  value={draftMessage}
                  onChange={(e) => setDraftMessage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmitChat(e);
                    }
                  }}
                  placeholder={`Ask ${currentRoleInfo.label}...`}
                  className="w-full px-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg text-zinc-950 placeholder:text-zinc-400 resize-none focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex flex-col gap-1.5 shrink-0">
                <button
                  type="submit"
                  disabled={!draftMessage.trim() || isChatStreaming}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center px-3 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 rounded-lg transition-colors"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                {chatMessages.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearChat}
                    aria-label="Clear chat history"
                    title="Clear chat history"
                    className="inline-flex items-center justify-center px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-900 bg-white border border-zinc-200 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      )}
    </aside>
  );
};
