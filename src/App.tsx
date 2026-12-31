import React, { useEffect, useRef, useState } from 'react';
import { STORY_WORLDS } from './data/stories';
import {
  addManualCodexEntry,
  addScratchpadNote,
  applyAiGeneratedBranch,
  applyPrebuiltChoice,
  attachSceneIllustration,
  createInitialSession,
  createLinkedChildNode,
  deleteCodexEntry,
  deleteNodeAndUnlink,
  deleteScratchpadNote,
  executeCraftingRecipe,
  executeCustomBarter,
  executeCustomCraft,
  executeNpcTrade,
  findMatchingCraftingRecipe,
  getAvailableTradesForNode,
  getMergedNodes,
  getResolvedCodexEntries,
  jumpToVisitedNode,
  rewindToHistoryEntry,
  rewindToNodeSnapshot,
  toggleScratchpadNoteResolved,
  updateScratchpadFreeform,
  updateStoryNode,
  type NodeEditableFields,
} from './engine/storyEngine';
import {
  exportStoryToJson,
  exportStoryToMarkdown,
  parseImportedStoryJson,
} from './utils/exportStory';
import {
  deleteWorldImagesFromIdb,
  loadAllSceneImagesFromIdb,
  makeSceneImageKey,
  saveSceneImageToIdb,
  type StoredImageRecord,
} from './utils/imageStore';
import { Header, type ActiveView } from './components/Header';
import { SceneCard, type NarratorVoiceId } from './components/SceneCard';
import {
  CHATBOT_ROLES,
  LiveSidebar,
  type BarterProposalResult,
  type CraftAttemptResult,
  type SidebarTab,
} from './components/LiveSidebar';
import { BranchMapView } from './components/BranchMapView';
import { StoryLibraryView } from './components/StoryLibraryView';
import type {
  AiGeneratedScenePayload,
  ChatbotRoleId,
  ChatMessage,
  ChatModelId,
  CodexCategory,
  ImageResolution,
  ScratchpadNoteKind,
  StoryChoice,
  StorySessionState,
  StoryWorld,
  TradeOffer,
} from './types/story';

const STORAGE_KEY_WORLDS = 'folio_branch_custom_worlds_v1';
const STORAGE_KEY_ACTIVE_WORLD = 'folio_branch_active_world_v1';
const STORAGE_KEY_SESSIONS = 'folio_branch_sessions_v1';
const STORAGE_KEY_CHAT = 'folio_branch_chat_v1';

function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function stripDataImagesForLocalStorage(
  sessions: Record<string, StorySessionState>
): Record<string, StorySessionState> {
  const compact: Record<string, StorySessionState> = {};
  for (const [worldId, session] of Object.entries(sessions)) {
    const compactCustomNodes: typeof session.customNodes = {};
    for (const [nodeId, node] of Object.entries(session.customNodes)) {
      compactCustomNodes[nodeId] = {
        ...node,
        imageUrl:
          node.imageUrl && node.imageUrl.startsWith('data:')
            ? null
            : node.imageUrl,
      };
    }
    compact[worldId] = {
      ...session,
      customNodes: compactCustomNodes,
    };
  }
  return compact;
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [customWorlds, setCustomWorlds] = useState<StoryWorld[]>(() =>
    loadStoredJson<StoryWorld[]>(STORAGE_KEY_WORLDS, [])
  );

  const allWorlds = [...STORY_WORLDS, ...customWorlds];

  const [activeWorldId, setActiveWorldId] = useState<string>(() => {
    const saved = loadStoredJson<string>(STORAGE_KEY_ACTIVE_WORLD, STORY_WORLDS[0].id);
    return saved || STORY_WORLDS[0].id;
  });

  const activeWorld =
    allWorlds.find((w) => w.id === activeWorldId) ?? STORY_WORLDS[0];

  const [sessions, setSessions] = useState<Record<string, StorySessionState>>(() =>
    loadStoredJson<Record<string, StorySessionState>>(STORAGE_KEY_SESSIONS, {})
  );

  const [idbImages, setIdbImages] = useState<Record<string, StoredImageRecord>>({});

  useEffect(() => {
    let active = true;
    loadAllSceneImagesFromIdb().then((loaded) => {
      if (active) setIdbImages(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const currentSessionRaw: StorySessionState =
    sessions[activeWorld.id] ?? createInitialSession(activeWorld);

  // Merge IndexedDB hydrated images into currentSession view transparently
  const hydratedCustomNodes = { ...currentSessionRaw.customNodes };
  const baseNodes = getMergedNodes(activeWorld, currentSessionRaw);
  for (const [nodeId, node] of Object.entries(baseNodes)) {
    const key = makeSceneImageKey(activeWorld.id, nodeId);
    const storedImg = idbImages[key];
    if (storedImg?.imageUrl) {
      hydratedCustomNodes[nodeId] = {
        ...node,
        imageUrl: storedImg.imageUrl,
        imageSize: storedImg.imageSize,
      };
    }
  }
  const currentSession: StorySessionState = {
    ...currentSessionRaw,
    customNodes: hydratedCustomNodes,
  };

  const mergedNodes = getMergedNodes(activeWorld, currentSession);
  const allMergedNodeList = Object.values(mergedNodes);
  const currentNode =
    mergedNodes[currentSession.currentNodeId] ??
    activeWorld.nodes[activeWorld.startNodeId];
  const availableTrades = getAvailableTradesForNode(
    activeWorld,
    currentSession,
    currentNode.id
  );

  const [activeView, setActiveView] = useState<ActiveView>('play');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('tracker');
  const [imageSize, setImageSize] = useState<ImageResolution>('1K');
  const [isIllustrating, setIsIllustrating] = useState(false);
  const [illustrateError, setIllustrateError] = useState<string | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);
  const [continueError, setContinueError] = useState<string | null>(null);
  const [isApplyingAction, setIsApplyingAction] = useState(false);
  const [isGeneratingWorld, setIsGeneratingWorld] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const audioCacheRef = useRef<Record<string, string>>({});
  const [undoRevision, setUndoRevision] = useState<{
    worldId: string;
    nodeId: string;
    previousProse: string;
  } | null>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    loadStoredJson<ChatMessage[]>(STORAGE_KEY_CHAT, [])
  );
  const [selectedRole, setSelectedRole] = useState<ChatbotRoleId>('lorekeeper');
  const [selectedModel, setSelectedModel] = useState<ChatModelId>('gemini-3.5-flash-lite');
  const [isChatStreaming, setIsChatStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WORLDS, JSON.stringify(customWorlds));
    } catch {
      // Ignore quota errors
    }
  }, [customWorlds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACTIVE_WORLD, JSON.stringify(activeWorld.id));
    } catch {
      // Ignore quota errors
    }
  }, [activeWorld.id]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_SESSIONS,
        JSON.stringify(stripDataImagesForLocalStorage(sessions))
      );
    } catch {
      // Ignore quota errors
    }
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(chatMessages.slice(-40)));
    } catch {
      // Ignore quota errors
    }
  }, [chatMessages]);

  const updateActiveSession = (updater: (prev: StorySessionState) => StorySessionState) => {
    setSessions((prev) => {
      const base = prev[activeWorld.id] ?? createInitialSession(activeWorld);
      return {
        ...prev,
        [activeWorld.id]: updater(base),
      };
    });
  };

  const handleRestartStory = () => {
    setIllustrateError(null);
    setContinueError(null);
    setUndoRevision(null);
    void deleteWorldImagesFromIdb(activeWorld.id);
    setIdbImages((prev) => {
      const next = { ...prev };
      const prefix = `${activeWorld.id}::`;
      for (const key of Object.keys(next)) {
        if (key.startsWith(prefix)) delete next[key];
      }
      return next;
    });
    setSessions((prev) => ({
      ...prev,
      [activeWorld.id]: createInitialSession(activeWorld),
    }));
    setActiveView('play');
  };

  const handleContinueWithAi = async (actionText: string) => {
    setIsContinuing(true);
    setContinueError(null);
    try {
      const res = await fetch('/api/ai/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyTitle: activeWorld.title,
          storyPremise: activeWorld.premise,
          currentNodeTitle: currentNode.title,
          currentNodeProse: currentNode.prose,
          playerAction: actionText,
          inventory: currentSession.inventory,
          relationships: currentSession.characters,
          recentHistory: currentSession.history.map((h) => h.choiceLabel),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to generate next scene.');
      }

      const scenePayload = data.scene as AiGeneratedScenePayload;
      updateActiveSession((prev) =>
        applyAiGeneratedBranch(activeWorld, prev, actionText, scenePayload)
      );
      setUndoRevision(null);
    } catch (err) {
      setContinueError(
        err instanceof Error ? err.message : 'Failed to generate fast AI branch.'
      );
    } finally {
      setIsContinuing(false);
    }
  };

  const handleSelectChoice = (choice: StoryChoice) => {
    setContinueError(null);
    setIllustrateError(null);
    setUndoRevision(null);
    if (choice.targetNodeId && mergedNodes[choice.targetNodeId]) {
      updateActiveSession((prev) => applyPrebuiltChoice(activeWorld, prev, choice));
      return;
    }
    void handleContinueWithAi(choice.label);
  };

  const handleExecuteTrade = (offer: TradeOffer) => {
    updateActiveSession((prev) => executeNpcTrade(activeWorld, prev, offer));
  };

  const handleAddScratchpadNote = (input: { kind: ScratchpadNoteKind; text: string }) => {
    const sceneLabel = `Scene ${String(currentNode.chapterNumber).padStart(2, '0')} · ${currentNode.title}`;
    updateActiveSession((prev) =>
      addScratchpadNote(prev, {
        kind: input.kind,
        text: input.text,
        sceneTitle: sceneLabel,
      })
    );
  };

  const handleToggleScratchpadNote = (noteId: string) => {
    updateActiveSession((prev) => toggleScratchpadNoteResolved(prev, noteId));
  };

  const handleDeleteScratchpadNote = (noteId: string) => {
    updateActiveSession((prev) => deleteScratchpadNote(prev, noteId));
  };

  const handleChangeScratchpadFreeform = (text: string) => {
    updateActiveSession((prev) => updateScratchpadFreeform(prev, text));
  };

  const handleAddCodexEntry = (input: {
    title: string;
    category: CodexCategory;
    summary: string;
  }) => {
    const sceneLabel = `Scene ${String(currentNode.chapterNumber).padStart(2, '0')} · ${currentNode.title}`;
    updateActiveSession((prev) =>
      addManualCodexEntry(activeWorld, prev, {
        ...input,
        discoveredIn: sceneLabel,
      })
    );
  };

  const handleDeleteCodexEntry = (entryId: string) => {
    updateActiveSession((prev) => deleteCodexEntry(activeWorld, prev, entryId));
  };

  const handleProposeBarter = async (input: {
    npcId: string;
    giveItemId: string;
    requestedTerms: string;
  }): Promise<BarterProposalResult> => {
    const npc = currentSession.characters.find((c) => c.id === input.npcId);
    const item = currentSession.inventory.find((i) => i.id === input.giveItemId);
    if (!npc || !item) {
      throw new Error('Select both a character and a carried item to barter.');
    }

    const res = await fetch('/api/ai/barter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storyTitle: activeWorld.title,
        sceneTitle: currentNode.title,
        sceneProse: currentNode.prose,
        npcName: npc.name,
        npcRole: npc.role,
        npcScore: npc.score,
        npcStatusLabel: npc.statusLabel,
        offeredItemName: item.name,
        offeredItemDescription: item.description,
        requestedTerms: input.requestedTerms,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Barter proposal failed.');
    }

    const barter = data.barter as {
      accepted: boolean;
      npcDialogue: string;
      receiveItemId: string;
      receiveItemName: string;
      receiveItemDescription: string;
      trustDelta: number;
    };

    if (barter.accepted && barter.receiveItemName) {
      const receiveId =
        barter.receiveItemId?.trim() ||
        barter.receiveItemName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
      updateActiveSession((prev) =>
        executeCustomBarter(activeWorld, prev, {
          npcId: npc.id,
          npcName: npc.name,
          giveItemId: item.id,
          giveItemName: item.name,
          receiveItem: {
            id: receiveId,
            name: barter.receiveItemName,
            description:
              barter.receiveItemDescription || `Acquired from ${npc.name} via barter.`,
            quantity: 1,
          },
          trustDelta: Number.isFinite(barter.trustDelta) ? barter.trustDelta : 1,
          npcDialogue: barter.npcDialogue,
        })
      );
      return {
        accepted: true,
        npcDialogue: barter.npcDialogue,
        receiveItemName: barter.receiveItemName,
        trustDelta: Number.isFinite(barter.trustDelta) ? barter.trustDelta : 1,
      };
    }

    return {
      accepted: false,
      npcDialogue: barter.npcDialogue,
      trustDelta: 0,
    };
  };

  const handleCombineItems = async (
    itemAId: string,
    itemBId: string
  ): Promise<CraftAttemptResult> => {
    if (!itemAId || !itemBId || itemAId === itemBId) {
      throw new Error('Select two different items to combine.');
    }

    const itemA = currentSession.inventory.find((i) => i.id === itemAId && i.quantity > 0);
    const itemB = currentSession.inventory.find((i) => i.id === itemBId && i.quantity > 0);
    if (!itemA || !itemB) {
      throw new Error('Carry both selected items before combining them.');
    }

    const matchedRecipe = findMatchingCraftingRecipe(
      activeWorld,
      itemA.id,
      itemB.id,
      currentSession.completedCraftRecipeIds ?? []
    );

    if (matchedRecipe) {
      updateActiveSession((prev) => executeCraftingRecipe(activeWorld, prev, matchedRecipe));
      return {
        discovered: true,
        resultItemName: matchedRecipe.resultItem.name,
        secretText: matchedRecipe.secretText,
      };
    }

    const res = await fetch('/api/ai/craft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storyTitle: activeWorld.title,
        sceneTitle: currentNode.title,
        sceneProse: currentNode.prose,
        itemAName: itemA.name,
        itemADescription: itemA.description,
        itemBName: itemB.name,
        itemBDescription: itemB.description,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Crafting evaluation failed.');
    }

    const craft = data.craft as {
      discovered: boolean;
      resultItemId: string;
      resultItemName: string;
      resultItemDescription: string;
      secretDiscovery: string;
      consumeInputs: boolean;
    };

    if (craft.discovered && craft.resultItemName) {
      const resultId =
        craft.resultItemId?.trim() ||
        craft.resultItemName.toLowerCase().replace(/[^a-z0-9]+/g, '_');

      updateActiveSession((prev) =>
        executeCustomCraft(activeWorld, prev, {
          itemAId: itemA.id,
          itemBId: itemB.id,
          resultItem: {
            id: resultId,
            name: craft.resultItemName,
            description:
              craft.resultItemDescription ||
              `Uncovered by combining ${itemA.name} and ${itemB.name}.`,
            quantity: 1,
          },
          secretText: craft.secretDiscovery,
          consumeInputs: Boolean(craft.consumeInputs),
        })
      );

      return {
        discovered: true,
        resultItemName: craft.resultItemName,
        secretText: craft.secretDiscovery,
      };
    }

    return {
      discovered: false,
      secretText:
        craft.secretDiscovery ||
        `${itemA.name} and ${itemB.name} reveal nothing unusual when examined together.`,
    };
  };

  const runIllustratePrompt = async (promptText: string) => {
    setIsIllustrating(true);
    setIllustrateError(null);
    try {
      const res = await fetch('/api/ai/illustrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          sceneTitle: currentNode.title,
          imageSize,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to illustrate scene.');
      }

      const record: StoredImageRecord = {
        imageUrl: data.imageUrl,
        imageSize,
        updatedAt: Date.now(),
      };
      const key = makeSceneImageKey(activeWorld.id, currentNode.id);
      setIdbImages((prev) => ({ ...prev, [key]: record }));
      void saveSceneImageToIdb(activeWorld.id, currentNode.id, record);

      updateActiveSession((prev) =>
        attachSceneIllustration(
          activeWorld,
          prev,
          currentNode.id,
          data.imageUrl,
          imageSize
        )
      );
    } catch (err) {
      setIllustrateError(
        err instanceof Error ? err.message : 'Image generation failed.'
      );
    } finally {
      setIsIllustrating(false);
    }
  };

  const handleIllustrateScene = () => {
    void runIllustratePrompt(currentNode.imagePrompt);
  };

  const handleSendChatMessage = async (text: string) => {
    setChatError(null);
    const roleConfig =
      CHATBOT_ROLES.find((r) => r.id === selectedRole) ?? CHATBOT_ROLES[0];

    const userMsg: ChatMessage = {
      id: `msg_user_${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };

    const assistantId = `msg_model_${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'model',
      text: '',
      model: selectedModel,
      roleLabel: roleConfig.label,
      timestamp: Date.now() + 1,
    };

    const updatedHistory = [...chatMessages, userMsg];
    setChatMessages([...updatedHistory, placeholderAssistant]);
    setIsChatStreaming(true);

    const storyContext = [
      `Story: ${activeWorld.title} (${activeWorld.genre})`,
      `Current Scene ${currentNode.chapterNumber}: ${currentNode.title} at ${currentNode.location}`,
      `Scene Excerpt: ${currentNode.prose}`,
      `Inventory: ${
        currentSession.inventory.map((i) => `${i.name} (x${i.quantity})`).join(', ') ||
        'Empty'
      }`,
      `Relationships: ${currentSession.characters
        .map((c) => `${c.name} [${c.score} ${c.statusLabel}]`)
        .join(', ')}`,
    ].join('\n');

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          systemInstruction: roleConfig.systemInstruction,
          storyContext,
          stream: true,
          messages: updatedHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Chat request failed.');
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;
            const event = JSON.parse(jsonStr);
            if (event.error) {
              throw new Error(event.error);
            }
            if (event.delta) {
              accumulated += event.delta;
              setChatMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: accumulated } : m
                )
              );
            }
          }
        }
      } else {
        const data = await res.json();
        setChatMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: data.reply || '' } : m
          )
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Gemini co-author.';
      setChatError(msg);
      setChatMessages((prev) => prev.filter((m) => m.id !== assistantId));
    } finally {
      setIsChatStreaming(false);
    }
  };

  // Actionable Co-Author integrations
  const handleApplyChatAsBranch = async (text: string) => {
    setIsApplyingAction(true);
    setActiveView('play');
    const summaryPrompt = `Turn this Co-Author pitch into the next playable scene branch:\n${text.slice(0, 700)}`;
    try {
      await handleContinueWithAi(summaryPrompt);
    } finally {
      setIsApplyingAction(false);
    }
  };

  const handleReviseSceneFromChat = async (text: string, model?: ChatModelId) => {
    setIsApplyingAction(true);
    setChatError(null);
    setActiveView('play');
    const prevProse = currentNode.prose;
    const targetNodeId = currentNode.id;

    try {
      const res = await fetch('/api/ai/revise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyTitle: activeWorld.title,
          sceneTitle: currentNode.title,
          currentProse: currentNode.prose,
          direction: text.slice(0, 900),
          model: model || selectedModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to revise scene prose.');
      }
      setUndoRevision({
        worldId: activeWorld.id,
        nodeId: targetNodeId,
        previousProse: prevProse,
      });
      updateActiveSession((prev) =>
        updateStoryNode(activeWorld, prev, targetNodeId, {
          prose: data.revisedProse,
        })
      );
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Failed to revise scene prose.'
      );
    } finally {
      setIsApplyingAction(false);
    }
  };

  const handleIllustrateFromChat = async (text: string) => {
    setIsApplyingAction(true);
    setActiveView('play');
    const promptCandidate = text.replace(/\*\*/g, '').slice(0, 360);
    updateActiveSession((prev) =>
      updateStoryNode(activeWorld, prev, currentNode.id, {
        imagePrompt: promptCandidate,
      })
    );
    try {
      await runIllustratePrompt(promptCandidate);
    } finally {
      setIsApplyingAction(false);
    }
  };

  const handleUndoRevision = () => {
    if (
      !undoRevision ||
      undoRevision.worldId !== activeWorld.id ||
      undoRevision.nodeId !== currentNode.id
    ) {
      return;
    }
    updateActiveSession((prev) =>
      updateStoryNode(activeWorld, prev, currentNode.id, {
        prose: undoRevision.previousProse,
      })
    );
    setUndoRevision(null);
  };

  const handleSaveNodeEdit = (nodeId: string, patch: NodeEditableFields) => {
    updateActiveSession((prev) => updateStoryNode(activeWorld, prev, nodeId, patch));
  };

  const handleCreateChildNode = (
    parentNodeId: string,
    input: {
      choiceLabel: string;
      childTitle: string;
      childLocation: string;
      childProse: string;
    }
  ): string => {
    let createdId = '';
    updateActiveSession((prev) => {
      const res = createLinkedChildNode(activeWorld, prev, parentNodeId, input);
      createdId = res.newNodeId;
      return res.session;
    });
    return createdId;
  };

  const handleDeleteNode = (nodeId: string) => {
    updateActiveSession((prev) => deleteNodeAndUnlink(activeWorld, prev, nodeId));
  };

  const handleJumpToNode = (nodeId: string) => {
    setUndoRevision(null);
    updateActiveSession((prev) => jumpToVisitedNode(activeWorld, prev, nodeId));
    setActiveView('play');
  };

  const handleRewindToNodeSnapshot = (nodeId: string) => {
    setUndoRevision(null);
    updateActiveSession((prev) => rewindToNodeSnapshot(activeWorld, prev, nodeId));
    setActiveView('play');
  };

  const handleRewindHistoryEntry = (entryId: string) => {
    setUndoRevision(null);
    updateActiveSession((prev) => rewindToHistoryEntry(activeWorld, prev, entryId));
  };

  const handleNarrateScene = async (voice: NarratorVoiceId): Promise<string> => {
    const cacheKey = `${activeWorld.id}::${currentNode.id}::${voice}::${currentNode.prose.length}`;
    const cached = audioCacheRef.current[cacheKey];
    if (cached) {
      return cached;
    }

    const res = await fetch('/api/ai/narrate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sceneTitle: currentNode.title,
        text: currentNode.prose,
        voice,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.audioBase64) {
      throw new Error(data.error || 'Unable to generate scene voiceover.');
    }

    const mime = data.mimeType || 'audio/wav';
    const dataUri = `data:${mime};base64,${data.audioBase64}`;
    audioCacheRef.current[cacheKey] = dataUri;
    return dataUri;
  };

  const handleGenerateWorldWithAi = async (input: {
    prompt: string;
    genre: string;
  }) => {
    setIsGeneratingWorld(true);
    try {
      const res = await fetch('/api/ai/generate-world', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data.world) {
        throw new Error(data.error || 'Unable to generate multi-scene story world.');
      }

      const generatedWorld = data.world as StoryWorld;
      setCustomWorlds((prev) => [generatedWorld, ...prev]);
      setActiveWorldId(generatedWorld.id);
      setActiveView('play');
      setIllustrateError(null);
      setContinueError(null);
      setUndoRevision(null);
    } finally {
      setIsGeneratingWorld(false);
    }
  };

  const handleSelectWorld = (worldId: string) => {
    setActiveWorldId(worldId);
    setActiveView('play');
    setIllustrateError(null);
    setContinueError(null);
    setUndoRevision(null);
  };

  const handleExportJson = () => {
    const slug = activeWorld.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const json = exportStoryToJson(activeWorld, currentSession);
    triggerDownload(`${slug}.json`, json, 'application/json');
  };

  const handleExportMarkdown = () => {
    const slug = activeWorld.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const md = exportStoryToMarkdown(activeWorld, currentSession);
    triggerDownload(`${slug}.md`, md, 'text/markdown;charset=utf-8');
  };

  const handleImportStoryJson = (jsonText: string) => {
    try {
      setImportError(null);
      const importedWorld = parseImportedStoryJson(jsonText);
      setCustomWorlds((prev) => [...prev, importedWorld]);
      setActiveWorldId(importedWorld.id);
      setActiveView('play');
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Unable to import JSON manuscript.'
      );
    }
  };

  const handleCreateCustomWorld = (input: {
    title: string;
    genre: string;
    premise: string;
    openingSceneTitle: string;
    openingLocation: string;
    openingProse: string;
    companionName: string;
    companionRole: string;
    startingItemName: string;
  }) => {
    const id = `custom_${Date.now()}`;
    const startNodeId = `${id}_start`;
    const newWorld: StoryWorld = {
      id,
      title: input.title,
      author: 'Studio Author',
      genre: input.genre,
      premise: input.premise,
      startNodeId,
      initialInventory: [
        {
          id: `${id}_item_1`,
          name: input.startingItemName,
          description: 'Carried from the opening scene.',
          quantity: 1,
          originScene: input.openingSceneTitle,
        },
      ],
      initialCharacters: [
        {
          id: 'companion',
          name: input.companionName,
          role: input.companionRole,
          score: 0,
          statusLabel: 'Neutral',
          latestNote: 'Joining you at the beginning of this branch.',
        },
      ],
      nodes: {
        [startNodeId]: {
          id: startNodeId,
          chapterNumber: 1,
          title: input.openingSceneTitle,
          location: input.openingLocation,
          prose: input.openingProse,
          imageUrl: null,
          imagePrompt: `${input.openingSceneTitle} at ${input.openingLocation}. ${input.premise}`,
          choices: [
            {
              id: `${startNodeId}_c1`,
              label: `Consult ${input.companionName} about the first clue`,
              targetNodeId: null,
              consequenceHint: 'Fast AI continuation',
            },
            {
              id: `${startNodeId}_c2`,
              label: `Examine ${input.openingLocation} using your ${input.startingItemName}`,
              targetNodeId: null,
              consequenceHint: 'Fast AI continuation',
            },
          ],
        },
      },
    };

    setCustomWorlds((prev) => [...prev, newWorld]);
    setActiveWorldId(id);
    setActiveView('play');
  };

  const canUndoRevision = Boolean(
    undoRevision &&
      undoRevision.worldId === activeWorld.id &&
      undoRevision.nodeId === currentNode.id
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        onRestartStory={handleRestartStory}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="flex flex-col lg:flex-row items-start gap-6 lg:gap-8">
          <div className="w-full lg:flex-1 min-w-0">
            {activeView === 'play' && (
              <SceneCard
                storyTitle={activeWorld.title}
                storyGenre={activeWorld.genre}
                node={currentNode}
                allNodes={allMergedNodeList}
                isStartNode={currentNode.id === activeWorld.startNodeId}
                inventory={currentSession.inventory}
                characters={currentSession.characters}
                lastEventSummary={currentSession.lastEventSummary}
                canUndoRevision={canUndoRevision}
                onUndoRevision={handleUndoRevision}
                imageSize={imageSize}
                onChangeImageSize={setImageSize}
                onIllustrateScene={handleIllustrateScene}
                isIllustrating={isIllustrating}
                illustrateError={illustrateError}
                onNarrateScene={handleNarrateScene}
                onSelectChoice={handleSelectChoice}
                onCustomContinue={handleContinueWithAi}
                isContinuing={isContinuing}
                continueError={continueError}
                onSaveNodeEdit={handleSaveNodeEdit}
                onCreateChildNode={handleCreateChildNode}
              />
            )}

            {activeView === 'map' && (
              <BranchMapView
                world={activeWorld}
                session={currentSession}
                onJumpToNode={handleJumpToNode}
                onRewindToNodeSnapshot={handleRewindToNodeSnapshot}
                onSaveNodeEdit={handleSaveNodeEdit}
                onCreateChildNode={handleCreateChildNode}
                onDeleteNode={handleDeleteNode}
                onExportJson={handleExportJson}
                onExportMarkdown={handleExportMarkdown}
              />
            )}

            {activeView === 'library' && (
              <StoryLibraryView
                worlds={allWorlds}
                activeWorldId={activeWorld.id}
                onSelectWorld={handleSelectWorld}
                onCreateCustomWorld={handleCreateCustomWorld}
                onGenerateWorldWithAi={handleGenerateWorldWithAi}
                isGeneratingWorld={isGeneratingWorld}
                onExportActiveJson={handleExportJson}
                onExportActiveMarkdown={handleExportMarkdown}
                onImportStoryJson={handleImportStoryJson}
                importError={importError}
              />
            )}
          </div>

          <div className="w-full lg:w-[360px] xl:w-[390px] shrink-0 lg:sticky lg:top-22 lg:self-start">
            <LiveSidebar
              activeTab={sidebarTab}
              onChangeTab={setSidebarTab}
              inventory={currentSession.inventory}
              characters={currentSession.characters}
              history={currentSession.history}
              availableTrades={availableTrades}
              completedTradeIds={currentSession.completedTradeIds ?? []}
              onExecuteTrade={handleExecuteTrade}
              onProposeBarter={handleProposeBarter}
              discoveredSecrets={currentSession.discoveredSecrets ?? []}
              onCombineItems={handleCombineItems}
              onRewindHistoryEntry={handleRewindHistoryEntry}
              scratchpadNotes={currentSession.scratchpadNotes ?? []}
              scratchpadFreeform={currentSession.scratchpadFreeform ?? ''}
              currentSceneLabel={`Scene ${String(currentNode.chapterNumber).padStart(2, '0')} · ${currentNode.title}`}
              onAddScratchpadNote={handleAddScratchpadNote}
              onToggleScratchpadNote={handleToggleScratchpadNote}
              onDeleteScratchpadNote={handleDeleteScratchpadNote}
              onChangeScratchpadFreeform={handleChangeScratchpadFreeform}
              codexEntries={getResolvedCodexEntries(activeWorld, currentSession)}
              onAddCodexEntry={handleAddCodexEntry}
              onDeleteCodexEntry={handleDeleteCodexEntry}
              onExportMarkdown={handleExportMarkdown}
              onExportJson={handleExportJson}
              chatMessages={chatMessages}
              selectedRole={selectedRole}
              onChangeRole={setSelectedRole}
              selectedModel={selectedModel}
              onChangeModel={setSelectedModel}
              onSendChatMessage={handleSendChatMessage}
              onClearChat={() => setChatMessages([])}
              isChatStreaming={isChatStreaming}
              chatError={chatError}
              onApplyChatAsBranch={handleApplyChatAsBranch}
              onReviseSceneFromChat={handleReviseSceneFromChat}
              onIllustrateFromChat={handleIllustrateFromChat}
              isApplyingAction={isApplyingAction || isContinuing || isIllustrating}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
