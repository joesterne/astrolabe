import type {
  AiGeneratedScenePayload,
  CharacterRelationship,
  CodexCategory,
  CodexEntry,
  CodexSeedEntry,
  CraftingRecipe,
  DiscoveredSecret,
  ImageResolution,
  InventoryItem,
  RelationshipChange,
  ScratchpadNote,
  ScratchpadNoteKind,
  StateSnapshot,
  StoryChoice,
  StoryNode,
  StorySessionState,
  StoryWorld,
  TradeOffer,
} from '../types/story';

export function buildSeededCodexEntries(
  world: StoryWorld,
  now = 0
): CodexEntry[] {
  const startNode = world.nodes[world.startNodeId];
  const startLabel = startNode
    ? `Scene ${String(startNode.chapterNumber).padStart(2, '0')} · ${startNode.title}`
    : 'Opening';
  const rawSeeds = [
    ...(world.initialCodexEntries ?? []),
    ...(startNode?.unlockCodexEntries ?? []),
  ];
  const result: CodexEntry[] = [];
  const seenKeys = new Set<string>();

  for (const seed of rawSeeds) {
    if (!seed?.title?.trim() || !seed?.summary?.trim()) continue;
    const normKey = `${seed.category}:${seed.title.trim().toLowerCase()}`;
    if (seenKeys.has(normKey)) continue;
    seenKeys.add(normKey);
    result.push({
      id: seed.id?.trim() || `codex_${normKey.replace(/[^a-z0-9]+/g, '_')}`,
      title: seed.title.trim(),
      category: seed.category,
      summary: seed.summary.trim(),
      discoveredIn: seed.discoveredIn || startLabel,
      source: 'story',
      createdAt: now,
      updatedAt: now,
    });
  }
  return result;
}

export function getResolvedCodexEntries(
  world: StoryWorld,
  session: StorySessionState
): CodexEntry[] {
  if (Array.isArray(session.codexEntries)) {
    return session.codexEntries;
  }
  return buildSeededCodexEntries(world, 0);
}

export function captureStateSnapshot(session: StorySessionState): StateSnapshot {
  return {
    currentNodeId: session.currentNodeId,
    visitedNodeIds: [...session.visitedNodeIds],
    inventory: session.inventory.map((i) => ({ ...i })),
    characters: session.characters.map((c) => ({ ...c })),
    completedTradeIds: [...(session.completedTradeIds ?? [])],
    completedCraftRecipeIds: [...(session.completedCraftRecipeIds ?? [])],
    discoveredSecrets: (session.discoveredSecrets ?? []).map((s) => ({
      ...s,
      ingredientNames: [...s.ingredientNames] as [string, string],
    })),
    scratchpadNotes: (session.scratchpadNotes ?? []).map((n) => ({ ...n })),
    codexEntries: (session.codexEntries ?? []).map((e) => ({ ...e })),
    lastEventSummary: session.lastEventSummary,
  };
}

export function deriveTrustLabel(score: number): string {
  if (score <= -3) return 'Hostile';
  if (score <= -1) return 'Guarded';
  if (score === 0) return 'Neutral';
  if (score <= 2) return 'Cordial';
  return 'Trusted';
}

export function clampTrustScore(score: number): number {
  return Math.max(-5, Math.min(5, score));
}

export function createInitialSession(world: StoryWorld): StorySessionState {
  const base: StorySessionState = {
    worldId: world.id,
    currentNodeId: world.startNodeId,
    visitedNodeIds: [world.startNodeId],
    history: [],
    inventory: world.initialInventory.map((item) => ({ ...item })),
    characters: world.initialCharacters.map((char) => ({
      ...char,
      score: clampTrustScore(char.score),
      statusLabel: deriveTrustLabel(clampTrustScore(char.score)),
    })),
    customNodes: {},
    completedTradeIds: [],
    completedCraftRecipeIds: [],
    discoveredSecrets: [],
    scratchpadNotes: [],
    scratchpadFreeform: '',
    codexEntries: buildSeededCodexEntries(world, 0),
    lastEventSummary: null,
  };

  return {
    ...base,
    snapshotsByNodeId: {
      [world.startNodeId]: captureStateSnapshot(base),
    },
  };
}

export function getMergedNodes(
  world: StoryWorld,
  session: StorySessionState
): Record<string, StoryNode> {
  return {
    ...world.nodes,
    ...session.customNodes,
  };
}

export function isChoiceUnlocked(
  choice: StoryChoice,
  inventory: InventoryItem[],
  characters: CharacterRelationship[]
): { unlocked: boolean; reason?: string } {
  if (choice.requiresItemId) {
    const owned = inventory.find((item) => item.id === choice.requiresItemId && item.quantity > 0);
    if (!owned) {
      return {
        unlocked: false,
        reason: `Requires item: ${choice.requiresItemId.replace(/_/g, ' ')}`,
      };
    }
  }

  if (choice.requiresCharacterId && typeof choice.minTrust === 'number') {
    const char = characters.find((c) => c.id === choice.requiresCharacterId);
    if (!char || char.score < choice.minTrust) {
      const charName = char ? char.name : choice.requiresCharacterId;
      return {
        unlocked: false,
        reason: `Requires ${charName} trust >= ${choice.minTrust}`,
      };
    }
  }

  return { unlocked: true };
}

export function applyInventoryUpdates(
  current: InventoryItem[],
  addItems: InventoryItem[] = [],
  removeItemIds: string[] = [],
  originSceneTitle?: string
): { items: InventoryItem[]; changesText: string[] } {
  const next = current.map((item) => ({ ...item }));
  const changesText: string[] = [];

  for (const itemToAdd of addItems) {
    if (!itemToAdd.id || !itemToAdd.name) continue;
    const qty = Math.max(1, itemToAdd.quantity || 1);
    const existing = next.find(
      (i) => i.id === itemToAdd.id || i.name.toLowerCase() === itemToAdd.name.toLowerCase()
    );
    if (existing) {
      existing.quantity += qty;
    } else {
      next.push({
        ...itemToAdd,
        quantity: qty,
        originScene: itemToAdd.originScene || originSceneTitle,
      });
    }
    changesText.push(`+${qty} ${itemToAdd.name}`);
  }

  for (const removeId of removeItemIds) {
    const idx = next.findIndex(
      (i) => i.id === removeId || i.name.toLowerCase() === removeId.toLowerCase()
    );
    if (idx !== -1) {
      const removed = next[idx];
      changesText.push(`-1 ${removed.name}`);
      if (removed.quantity > 1) {
        removed.quantity -= 1;
      } else {
        next.splice(idx, 1);
      }
    }
  }

  return { items: next, changesText };
}

export function applyRelationshipUpdates(
  current: CharacterRelationship[],
  changes: RelationshipChange[] = []
): { characters: CharacterRelationship[]; changesText: string[] } {
  const next = current.map((c) => ({ ...c }));
  const changesText: string[] = [];

  for (const change of changes) {
    if (!change.characterId || change.delta === 0) continue;
    const char = next.find(
      (c) =>
        c.id.toLowerCase() === change.characterId.toLowerCase() ||
        c.name.toLowerCase() === change.characterId.toLowerCase()
    );
    if (char) {
      const prevScore = char.score;
      const updatedScore = clampTrustScore(prevScore + change.delta);
      char.score = updatedScore;
      char.statusLabel = deriveTrustLabel(updatedScore);
      if (change.note) {
        char.latestNote = change.note;
      }
      const sign = change.delta > 0 ? `+${change.delta}` : `${change.delta}`;
      changesText.push(`${char.name} (${sign})`);
    }
  }

  return { characters: next, changesText };
}

export function applyPrebuiltChoice(
  world: StoryWorld,
  session: StorySessionState,
  choice: StoryChoice,
  now = Date.now()
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  if (!currentNode || !choice.targetNodeId || !nodes[choice.targetNodeId]) {
    return session;
  }

  const gate = isChoiceUnlocked(choice, session.inventory, session.characters);
  if (!gate.unlocked) {
    return session;
  }

  const targetNode = nodes[choice.targetNodeId];
  const snapshotBefore = captureStateSnapshot(session);
  const invResult = applyInventoryUpdates(
    session.inventory,
    choice.addItems,
    choice.removeItemIds,
    targetNode.title
  );
  const relResult = applyRelationshipUpdates(
    session.characters,
    choice.relationshipChanges
  );

  const sceneLabel = `Scene ${String(targetNode.chapterNumber).padStart(2, '0')} · ${targetNode.title}`;
  const codexUnlockSeeds = [
    ...(choice.unlockCodexEntries ?? []),
    ...(targetNode.unlockCodexEntries ?? []),
  ];
  const unlockedCodex = mergeCodexSeeds(
    session.codexEntries ?? buildSeededCodexEntries(world, 0),
    codexUnlockSeeds,
    sceneLabel,
    now
  );

  const combinedDeltas = [
    ...invResult.changesText,
    ...relResult.changesText,
    ...(unlockedCodex.addedCount > 0 ? [`+${unlockedCodex.addedCount} Codex`] : []),
  ].join(' · ');
  const visitedNodeIds = session.visitedNodeIds.includes(targetNode.id)
    ? session.visitedNodeIds
    : [...session.visitedNodeIds, targetNode.id];

  const nextState: StorySessionState = {
    ...session,
    currentNodeId: targetNode.id,
    visitedNodeIds,
    inventory: invResult.items,
    characters: relResult.characters,
    codexEntries: unlockedCodex.entries,
    lastEventSummary: combinedDeltas || `Entered ${targetNode.title}`,
    history: [
      ...session.history,
      {
        id: `hist_${now}_${targetNode.id}`,
        fromNodeId: currentNode.id,
        toNodeId: targetNode.id,
        choiceLabel: choice.label,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };

  return {
    ...nextState,
    snapshotsByNodeId: {
      ...(session.snapshotsByNodeId ?? {}),
      [targetNode.id]: captureStateSnapshot(nextState),
    },
  };
}

export function applyAiGeneratedBranch(
  world: StoryWorld,
  session: StorySessionState,
  actionLabel: string,
  payload: AiGeneratedScenePayload,
  now = Date.now()
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  if (!currentNode) return session;

  const snapshotBefore = captureStateSnapshot(session);
  const newNodeId = `ai_node_${now}`;
  const nextChapterNumber = currentNode.chapterNumber + 1;

  const invResult = applyInventoryUpdates(
    session.inventory,
    payload.addItems?.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      quantity: item.quantity,
      originScene: payload.title,
    })) ?? [],
    payload.removeItemIds ?? [],
    payload.title
  );

  const relResult = applyRelationshipUpdates(
    session.characters,
    payload.relationshipChanges ?? []
  );

  const newChoices: StoryChoice[] = (payload.choices ?? []).slice(0, 3).map((ch, idx) => ({
    id: `${newNodeId}_choice_${idx}`,
    label: ch.label,
    targetNodeId: null,
    consequenceHint: ch.consequenceHint,
  }));

  const generatedTradeOffers: TradeOffer[] = (payload.tradeOffers ?? [])
    .filter((t) => t.npcId && t.giveItemId && t.receiveItemId && t.receiveItemName)
    .slice(0, 2)
    .map((t, idx) => ({
      id: `${newNodeId}_trade_${idx}`,
      npcId: t.npcId,
      npcName: t.npcName,
      dialogueLine: t.dialogueLine,
      giveItemId: t.giveItemId,
      giveItemName: t.giveItemName,
      giveQuantity: 1,
      receiveItem: {
        id: t.receiveItemId,
        name: t.receiveItemName,
        description: t.receiveItemDescription,
        quantity: 1,
      },
      minTrust: typeof t.minTrust === 'number' ? t.minTrust : undefined,
      trustDeltaOnTrade: typeof t.trustDeltaOnTrade === 'number' ? t.trustDeltaOnTrade : 1,
      repeatable: false,
      sceneIds: [newNodeId],
    }));

  const newNode: StoryNode = {
    id: newNodeId,
    chapterNumber: nextChapterNumber,
    title: payload.title || 'Uncharted Branch',
    location: payload.location || 'Unknown Location',
    prose: payload.prose,
    imageUrl: null,
    imagePrompt: payload.imagePrompt || `${payload.title} in ${payload.location}`,
    parentId: currentNode.id,
    sourceChoiceLabel: actionLabel,
    isAiGenerated: true,
    choices: newChoices,
    ...(generatedTradeOffers.length > 0 ? { tradeOffers: generatedTradeOffers } : {}),
  };

  // Attach a concrete link on the parent node if the user picked an unlinked choice
  const updatedCustomNodes: Record<string, StoryNode> = {
    ...session.customNodes,
    [newNodeId]: newNode,
  };

  const parentChoices = currentNode.choices.map((c) =>
    c.label === actionLabel && c.targetNodeId === null
      ? { ...c, targetNodeId: newNodeId }
      : c
  );

  const hasExistingChoice = currentNode.choices.some((c) => c.label === actionLabel);
  const updatedParentChoices = hasExistingChoice
    ? parentChoices
    : [
        ...parentChoices,
        {
          id: `${currentNode.id}_custom_${now}`,
          label: actionLabel,
          targetNodeId: newNodeId,
          consequenceHint: 'Custom branch',
        },
      ];

  updatedCustomNodes[currentNode.id] = {
    ...currentNode,
    choices: updatedParentChoices,
  };

  const sceneLabel = `Scene ${String(nextChapterNumber).padStart(2, '0')} · ${newNode.title}`;
  const codexSeeds: CodexSeedEntry[] = (payload.codexEntries ?? [])
    .filter((c) => c.title?.trim() && c.summary?.trim())
    .map((c, idx) => ({
      id: c.id?.trim() || `${newNodeId}_codex_${idx}`,
      title: c.title.trim(),
      category: c.category,
      summary: c.summary.trim(),
      discoveredIn: sceneLabel,
    }));

  const unlockedCodex = mergeCodexSeeds(
    session.codexEntries ?? buildSeededCodexEntries(world, 0),
    codexSeeds,
    sceneLabel,
    now
  );

  const combinedDeltas = [
    ...invResult.changesText,
    ...relResult.changesText,
    ...(unlockedCodex.addedCount > 0 ? [`+${unlockedCodex.addedCount} Codex`] : []),
  ].join(' · ');

  const nextState: StorySessionState = {
    ...session,
    currentNodeId: newNodeId,
    visitedNodeIds: [...session.visitedNodeIds, newNodeId],
    inventory: invResult.items,
    characters: relResult.characters,
    customNodes: updatedCustomNodes,
    codexEntries: unlockedCodex.entries,
    lastEventSummary: combinedDeltas || `Branched to ${newNode.title}`,
    history: [
      ...session.history,
      {
        id: `hist_${now}_${newNodeId}`,
        fromNodeId: currentNode.id,
        toNodeId: newNodeId,
        choiceLabel: actionLabel,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };

  return {
    ...nextState,
    snapshotsByNodeId: {
      ...(session.snapshotsByNodeId ?? {}),
      [newNodeId]: captureStateSnapshot(nextState),
    },
  };
}

export function attachSceneIllustration(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string,
  imageUrl: string,
  imageSize: ImageResolution
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const target = nodes[nodeId];
  if (!target) return session;

  return {
    ...session,
    customNodes: {
      ...session.customNodes,
      [nodeId]: {
        ...target,
        imageUrl,
        imageSize,
      },
    },
  };
}

export function jumpToVisitedNode(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  if (!nodes[nodeId]) return session;
  return {
    ...session,
    currentNodeId: nodeId,
    visitedNodeIds: session.visitedNodeIds.includes(nodeId)
      ? session.visitedNodeIds
      : [...session.visitedNodeIds, nodeId],
    lastEventSummary: `Revisited ${nodes[nodeId].title}`,
  };
}

export interface NodeEditableFields {
  title?: string;
  location?: string;
  prose?: string;
  imagePrompt?: string;
  choices?: StoryChoice[];
}

export function updateStoryNode(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string,
  patch: NodeEditableFields
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const existing = nodes[nodeId];
  if (!existing) return session;

  const updatedNode: StoryNode = {
    ...existing,
    ...(typeof patch.title === 'string' ? { title: patch.title } : {}),
    ...(typeof patch.location === 'string' ? { location: patch.location } : {}),
    ...(typeof patch.prose === 'string' ? { prose: patch.prose } : {}),
    ...(typeof patch.imagePrompt === 'string' ? { imagePrompt: patch.imagePrompt } : {}),
    ...(Array.isArray(patch.choices) ? { choices: patch.choices } : {}),
  };

  return {
    ...session,
    customNodes: {
      ...session.customNodes,
      [nodeId]: updatedNode,
    },
  };
}

export function upsertNodeChoice(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string,
  choice: StoryChoice
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const existing = nodes[nodeId];
  if (!existing) return session;

  const idx = existing.choices.findIndex((c) => c.id === choice.id);
  const nextChoices =
    idx >= 0
      ? existing.choices.map((c, i) => (i === idx ? choice : c))
      : [...existing.choices, choice];

  return updateStoryNode(world, session, nodeId, { choices: nextChoices });
}

export function deleteNodeChoice(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string,
  choiceId: string
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const existing = nodes[nodeId];
  if (!existing) return session;

  return updateStoryNode(world, session, nodeId, {
    choices: existing.choices.filter((c) => c.id !== choiceId),
  });
}

export function createLinkedChildNode(
  world: StoryWorld,
  session: StorySessionState,
  parentNodeId: string,
  input: {
    choiceLabel: string;
    childTitle: string;
    childLocation: string;
    childProse: string;
    consequenceHint?: string;
  },
  now = Date.now()
): { session: StorySessionState; newNodeId: string } {
  const nodes = getMergedNodes(world, session);
  const parent = nodes[parentNodeId];
  if (!parent) {
    return { session, newNodeId: '' };
  }

  const newNodeId = `node_custom_${now}`;
  const newNode: StoryNode = {
    id: newNodeId,
    chapterNumber: parent.chapterNumber + 1,
    title: input.childTitle.trim() || 'New Branch Scene',
    location: input.childLocation.trim() || parent.location,
    prose:
      input.childProse.trim() ||
      'Write the unfolding events of this scene or use Co-Author Chat to draft it.',
    imageUrl: null,
    imagePrompt: `${input.childTitle || 'Scene'} at ${input.childLocation || parent.location}`,
    parentId: parent.id,
    sourceChoiceLabel: input.choiceLabel.trim() || 'Continue onward',
    choices: [],
  };

  const newChoice: StoryChoice = {
    id: `choice_${now}`,
    label: input.choiceLabel.trim() || `Proceed to ${newNode.title}`,
    targetNodeId: newNodeId,
    consequenceHint: input.consequenceHint?.trim() || 'Authored branch',
  };

  const nextSession: StorySessionState = {
    ...session,
    customNodes: {
      ...session.customNodes,
      [parent.id]: {
        ...parent,
        choices: [...parent.choices, newChoice],
      },
      [newNodeId]: newNode,
    },
  };

  return { session: nextSession, newNodeId };
}

export function deleteNodeAndUnlink(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string
): StorySessionState {
  if (nodeId === world.startNodeId) {
    return session;
  }

  const nodes = getMergedNodes(world, session);
  if (!nodes[nodeId]) return session;

  const nextCustomNodes: Record<string, StoryNode> = { ...session.customNodes };
  delete nextCustomNodes[nodeId];

  // Unlink choices pointing to deleted node
  for (const node of Object.values(nodes)) {
    if (node.id === nodeId) continue;
    const hasLink = node.choices.some((c) => c.targetNodeId === nodeId);
    if (hasLink) {
      nextCustomNodes[node.id] = {
        ...(nextCustomNodes[node.id] ?? node),
        choices: (nextCustomNodes[node.id] ?? node).choices.filter(
          (c) => c.targetNodeId !== nodeId
        ),
      };
    }
  }

  const fallbackCurrent =
    session.currentNodeId === nodeId ? world.startNodeId : session.currentNodeId;

  return {
    ...session,
    currentNodeId: fallbackCurrent,
    visitedNodeIds: session.visitedNodeIds.filter((id) => id !== nodeId),
    customNodes: nextCustomNodes,
    lastEventSummary: `Removed branch node`,
  };
}

export function getAvailableTradesForNode(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string
): TradeOffer[] {
  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[nodeId];
  const worldLevelTrades = (world.tradeOffers ?? []).filter(
    (offer) => !offer.sceneIds || offer.sceneIds.length === 0 || offer.sceneIds.includes(nodeId)
  );
  const nodeLevelTrades = currentNode?.tradeOffers ?? [];

  const seenIds = new Set<string>();
  const combined: TradeOffer[] = [];
  for (const offer of [...nodeLevelTrades, ...worldLevelTrades]) {
    if (!seenIds.has(offer.id)) {
      seenIds.add(offer.id);
      combined.push(offer);
    }
  }
  return combined;
}

export function evaluateTradeOffer(
  offer: TradeOffer,
  inventory: InventoryItem[],
  characters: CharacterRelationship[],
  completedTradeIds: string[] = []
): { unlocked: boolean; completed: boolean; reason?: string } {
  const completed = !offer.repeatable && completedTradeIds.includes(offer.id);
  if (completed) {
    return {
      unlocked: false,
      completed: true,
      reason: 'Trade completed',
    };
  }

  const requiredQty = Math.max(1, offer.giveQuantity || 1);
  const ownedItem = inventory.find(
    (item) =>
      item.id === offer.giveItemId ||
      item.name.toLowerCase() === offer.giveItemName.toLowerCase()
  );

  if (!ownedItem || ownedItem.quantity < requiredQty) {
    return {
      unlocked: false,
      completed: false,
      reason: `Requires ${requiredQty}x ${offer.giveItemName}`,
    };
  }

  if (typeof offer.minTrust === 'number') {
    const npc = characters.find(
      (c) =>
        c.id.toLowerCase() === offer.npcId.toLowerCase() ||
        c.name.toLowerCase() === offer.npcName.toLowerCase()
    );
    if (!npc || npc.score < offer.minTrust) {
      return {
        unlocked: false,
        completed: false,
        reason: `Requires ${offer.npcName} trust >= ${offer.minTrust}`,
      };
    }
  }

  return { unlocked: true, completed: false };
}

export function executeNpcTrade(
  world: StoryWorld,
  session: StorySessionState,
  offer: TradeOffer,
  now = Date.now()
): StorySessionState {
  const completedIds = session.completedTradeIds ?? [];
  const check = evaluateTradeOffer(offer, session.inventory, session.characters, completedIds);
  if (!check.unlocked) {
    return session;
  }

  const snapshotBefore = captureStateSnapshot(session);
  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  const sceneId = currentNode?.id ?? session.currentNodeId;
  const requiredQty = Math.max(1, offer.giveQuantity || 1);
  const removeIds = Array.from({ length: requiredQty }, () => offer.giveItemId);

  const invResult = applyInventoryUpdates(
    session.inventory,
    [
      {
        ...offer.receiveItem,
        quantity: Math.max(1, offer.receiveItem.quantity || 1),
        originScene: `Traded with ${offer.npcName}`,
      },
    ],
    removeIds,
    `Traded with ${offer.npcName}`
  );

  const trustDelta = typeof offer.trustDeltaOnTrade === 'number' ? offer.trustDeltaOnTrade : 1;
  const relResult =
    trustDelta !== 0
      ? applyRelationshipUpdates(session.characters, [
          {
            characterId: offer.npcId,
            delta: trustDelta,
            note: `Exchanged ${offer.giveItemName} for ${offer.receiveItem.name}.`,
          },
        ])
      : { characters: session.characters, changesText: [] };

  const combinedDeltas = [...invResult.changesText, ...relResult.changesText].join(' · ');
  const nextCompletedIds =
    !offer.repeatable && !completedIds.includes(offer.id)
      ? [...completedIds, offer.id]
      : completedIds;

  return {
    ...session,
    inventory: invResult.items,
    characters: relResult.characters,
    completedTradeIds: nextCompletedIds,
    lastEventSummary: combinedDeltas || `Traded with ${offer.npcName}`,
    history: [
      ...session.history,
      {
        id: `hist_trade_${now}_${offer.id}`,
        fromNodeId: sceneId,
        toNodeId: sceneId,
        choiceLabel: `Traded ${offer.giveItemName} for ${offer.receiveItem.name} (${offer.npcName})`,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };
}

export function executeCustomBarter(
  world: StoryWorld,
  session: StorySessionState,
  params: {
    npcId: string;
    npcName: string;
    giveItemId: string;
    giveItemName: string;
    receiveItem: InventoryItem;
    trustDelta: number;
    npcDialogue: string;
  },
  now = Date.now()
): StorySessionState {
  const owned = session.inventory.find(
    (item) =>
      (item.id === params.giveItemId ||
        item.name.toLowerCase() === params.giveItemName.toLowerCase()) &&
      item.quantity > 0
  );
  if (!owned) {
    return session;
  }

  const snapshotBefore = captureStateSnapshot(session);
  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  const sceneId = currentNode?.id ?? session.currentNodeId;

  const invResult = applyInventoryUpdates(
    session.inventory,
    [
      {
        ...params.receiveItem,
        quantity: Math.max(1, params.receiveItem.quantity || 1),
        originScene: `Bartered with ${params.npcName}`,
      },
    ],
    [owned.id],
    `Bartered with ${params.npcName}`
  );

  const relResult =
    params.trustDelta !== 0
      ? applyRelationshipUpdates(session.characters, [
          {
            characterId: params.npcId,
            delta: params.trustDelta,
            note: params.npcDialogue || `Bartered ${owned.name} for ${params.receiveItem.name}.`,
          },
        ])
      : { characters: session.characters, changesText: [] };

  const combinedDeltas = [...invResult.changesText, ...relResult.changesText].join(' · ');

  return {
    ...session,
    inventory: invResult.items,
    characters: relResult.characters,
    lastEventSummary: combinedDeltas || `Bartered with ${params.npcName}`,
    history: [
      ...session.history,
      {
        id: `hist_barter_${now}`,
        fromNodeId: sceneId,
        toNodeId: sceneId,
        choiceLabel: `Bartered ${owned.name} for ${params.receiveItem.name} (${params.npcName})`,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };
}

export function addScratchpadNote(
  session: StorySessionState,
  input: {
    kind: ScratchpadNoteKind;
    text: string;
    sceneTitle?: string;
  },
  now = Date.now()
): StorySessionState {
  const trimmed = input.text.trim();
  if (!trimmed) {
    return session;
  }

  const existing = session.scratchpadNotes ?? [];
  const nextNote: ScratchpadNote = {
    id: `note_${now}_${existing.length}`,
    kind: input.kind,
    text: trimmed,
    sceneTitle: input.sceneTitle,
    resolved: false,
    createdAt: now,
    updatedAt: now,
  };

  return {
    ...session,
    scratchpadNotes: [nextNote, ...existing],
  };
}

export function toggleScratchpadNoteResolved(
  session: StorySessionState,
  noteId: string,
  now = Date.now()
): StorySessionState {
  const existing = session.scratchpadNotes ?? [];
  return {
    ...session,
    scratchpadNotes: existing.map((note) =>
      note.id === noteId
        ? { ...note, resolved: !note.resolved, updatedAt: now }
        : note
    ),
  };
}

export function updateScratchpadNoteText(
  session: StorySessionState,
  noteId: string,
  text: string,
  now = Date.now()
): StorySessionState {
  const trimmed = text.trim();
  if (!trimmed) return session;
  const existing = session.scratchpadNotes ?? [];
  return {
    ...session,
    scratchpadNotes: existing.map((note) =>
      note.id === noteId ? { ...note, text: trimmed, updatedAt: now } : note
    ),
  };
}

export function deleteScratchpadNote(
  session: StorySessionState,
  noteId: string
): StorySessionState {
  const existing = session.scratchpadNotes ?? [];
  return {
    ...session,
    scratchpadNotes: existing.filter((note) => note.id !== noteId),
  };
}

export function updateScratchpadFreeform(
  session: StorySessionState,
  text: string
): StorySessionState {
  return {
    ...session,
    scratchpadFreeform: text,
  };
}

const VALID_CODEX_CATEGORIES = new Set<CodexCategory>([
  'faction',
  'history',
  'terminology',
]);

function normalizeCodexCategory(category?: string): CodexCategory {
  return category && VALID_CODEX_CATEGORIES.has(category as CodexCategory)
    ? (category as CodexCategory)
    : 'terminology';
}

export function mergeCodexSeeds(
  existing: CodexEntry[],
  seeds: CodexSeedEntry[],
  defaultSceneLabel: string,
  now = Date.now()
): { entries: CodexEntry[]; addedCount: number } {
  if (!seeds || seeds.length === 0) {
    return { entries: existing, addedCount: 0 };
  }

  const next = existing.map((e) => ({ ...e }));
  let addedCount = 0;

  for (const seed of seeds) {
    const title = seed?.title?.trim();
    const summary = seed?.summary?.trim();
    if (!title || !summary) continue;

    const category = normalizeCodexCategory(seed.category);
    const id = seed.id?.trim() || `codex_${category}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const alreadyExists = next.some(
      (e) =>
        e.id === id ||
        (e.category === category && e.title.toLowerCase() === title.toLowerCase())
    );
    if (alreadyExists) continue;

    next.unshift({
      id,
      title,
      category,
      summary,
      discoveredIn: seed.discoveredIn || defaultSceneLabel,
      source: 'story',
      createdAt: now,
      updatedAt: now,
    });
    addedCount += 1;
  }

  return { entries: next, addedCount };
}

export function addManualCodexEntry(
  world: StoryWorld,
  session: StorySessionState,
  input: {
    title: string;
    category: CodexCategory;
    summary: string;
    discoveredIn?: string;
  },
  now = Date.now()
): StorySessionState {
  const title = input.title.trim();
  const summary = input.summary.trim();
  if (!title || !summary) {
    return session;
  }

  const category = normalizeCodexCategory(input.category);
  const existing = session.codexEntries ?? buildSeededCodexEntries(world, 0);
  const existingIdx = existing.findIndex(
    (e) => e.category === category && e.title.toLowerCase() === title.toLowerCase()
  );

  if (existingIdx >= 0) {
    return {
      ...session,
      codexEntries: existing.map((e, i) =>
        i === existingIdx
          ? {
              ...e,
              summary,
              updatedAt: now,
            }
          : e
      ),
    };
  }

  const newEntry: CodexEntry = {
    id: `codex_player_${now}_${existing.length}`,
    title,
    category,
    summary,
    discoveredIn: input.discoveredIn,
    source: 'player',
    createdAt: now,
    updatedAt: now,
  };

  return {
    ...session,
    codexEntries: [newEntry, ...existing],
  };
}

export function deleteCodexEntry(
  world: StoryWorld,
  session: StorySessionState,
  entryId: string
): StorySessionState {
  const existing = session.codexEntries ?? buildSeededCodexEntries(world, 0);
  return {
    ...session,
    codexEntries: existing.filter((e) => e.id !== entryId),
  };
}

export function findMatchingCraftingRecipe(
  world: StoryWorld,
  itemAId: string,
  itemBId: string,
  completedCraftRecipeIds: string[] = []
): CraftingRecipe | null {
  if (!itemAId || !itemBId || itemAId === itemBId) {
    return null;
  }

  const recipes = world.craftingRecipes ?? [];
  for (const recipe of recipes) {
    if (completedCraftRecipeIds.includes(recipe.id)) continue;
    const [r1, r2] = recipe.ingredientIds;
    const matchesOrder =
      (r1 === itemAId && r2 === itemBId) || (r1 === itemBId && r2 === itemAId);
    if (matchesOrder) {
      return recipe;
    }
  }
  return null;
}

export function executeCraftingRecipe(
  world: StoryWorld,
  session: StorySessionState,
  recipe: CraftingRecipe,
  now = Date.now()
): StorySessionState {
  const completed = session.completedCraftRecipeIds ?? [];
  if (completed.includes(recipe.id)) {
    return session;
  }

  const [idA, idB] = recipe.ingredientIds;
  const itemA = session.inventory.find((i) => i.id === idA && i.quantity > 0);
  const itemB = session.inventory.find((i) => i.id === idB && i.quantity > 0);
  if (!itemA || !itemB) {
    return session;
  }

  const snapshotBefore = captureStateSnapshot(session);
  const consumeIds = (recipe.consumeIngredientIds ?? []).filter(
    (id) => id === idA || id === idB
  );

  const originText = `Crafted from ${itemA.name} + ${itemB.name}`;
  const invResult = applyInventoryUpdates(
    session.inventory,
    [
      {
        ...recipe.resultItem,
        quantity: Math.max(1, recipe.resultItem.quantity || 1),
        originScene: originText,
      },
    ],
    consumeIds,
    originText
  );

  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  const sceneId = currentNode?.id ?? session.currentNodeId;
  const sceneLabel = currentNode
    ? `Scene ${String(currentNode.chapterNumber).padStart(2, '0')} · ${currentNode.title}`
    : undefined;

  const newSecret: DiscoveredSecret = {
    id: `secret_${now}_${recipe.id}`,
    title: recipe.resultItem.name,
    detail: recipe.secretText,
    ingredientNames: [itemA.name, itemB.name],
    timestamp: now,
  };

  const withClue = addScratchpadNote(
    {
      ...session,
      inventory: invResult.items,
      completedCraftRecipeIds: [...completed, recipe.id],
      discoveredSecrets: [newSecret, ...(session.discoveredSecrets ?? [])],
    },
    {
      kind: 'clue',
      text: `${recipe.resultItem.name}: ${recipe.secretText}`,
      sceneTitle: sceneLabel,
    },
    now
  );

  const withCodex =
    recipe.unlockCodexEntries && recipe.unlockCodexEntries.length > 0
      ? mergeCodexSeeds(
          withClue.codexEntries ?? buildSeededCodexEntries(world, 0),
          recipe.unlockCodexEntries,
          sceneLabel ?? 'Crafting Bench',
          now
        ).entries
      : withClue.codexEntries;

  const combinedDeltas = invResult.changesText.join(' · ');

  return {
    ...withClue,
    ...(withCodex ? { codexEntries: withCodex } : {}),
    lastEventSummary: `Discovered ${recipe.resultItem.name} (${combinedDeltas})`,
    history: [
      ...session.history,
      {
        id: `hist_craft_${now}_${recipe.id}`,
        fromNodeId: sceneId,
        toNodeId: sceneId,
        choiceLabel: `Combined ${itemA.name} + ${itemB.name} → ${recipe.resultItem.name}`,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };
}

export function executeCustomCraft(
  world: StoryWorld,
  session: StorySessionState,
  params: {
    itemAId: string;
    itemBId: string;
    resultItem: InventoryItem;
    secretText: string;
    consumeInputs?: boolean;
  },
  now = Date.now()
): StorySessionState {
  if (!params.itemAId || !params.itemBId || params.itemAId === params.itemBId) {
    return session;
  }

  const itemA = session.inventory.find((i) => i.id === params.itemAId && i.quantity > 0);
  const itemB = session.inventory.find((i) => i.id === params.itemBId && i.quantity > 0);
  if (!itemA || !itemB) {
    return session;
  }

  const snapshotBefore = captureStateSnapshot(session);
  const consumeIds = params.consumeInputs ? [itemA.id, itemB.id] : [];
  const originText = `Crafted from ${itemA.name} + ${itemB.name}`;
  const invResult = applyInventoryUpdates(
    session.inventory,
    [
      {
        ...params.resultItem,
        quantity: Math.max(1, params.resultItem.quantity || 1),
        originScene: originText,
      },
    ],
    consumeIds,
    originText
  );

  const nodes = getMergedNodes(world, session);
  const currentNode = nodes[session.currentNodeId];
  const sceneId = currentNode?.id ?? session.currentNodeId;
  const sceneLabel = currentNode
    ? `Scene ${String(currentNode.chapterNumber).padStart(2, '0')} · ${currentNode.title}`
    : undefined;

  const newSecret: DiscoveredSecret = {
    id: `secret_custom_${now}`,
    title: params.resultItem.name,
    detail: params.secretText,
    ingredientNames: [itemA.name, itemB.name],
    timestamp: now,
  };

  const withClue = addScratchpadNote(
    {
      ...session,
      inventory: invResult.items,
      discoveredSecrets: [newSecret, ...(session.discoveredSecrets ?? [])],
    },
    {
      kind: 'clue',
      text: `${params.resultItem.name}: ${params.secretText}`,
      sceneTitle: sceneLabel,
    },
    now
  );

  const combinedDeltas = invResult.changesText.join(' · ');

  return {
    ...withClue,
    lastEventSummary: `Discovered ${params.resultItem.name} (${combinedDeltas})`,
    history: [
      ...session.history,
      {
        id: `hist_craft_custom_${now}`,
        fromNodeId: sceneId,
        toNodeId: sceneId,
        choiceLabel: `Combined ${itemA.name} + ${itemB.name} → ${params.resultItem.name}`,
        timestamp: now,
        deltasSummary: combinedDeltas,
        snapshotBefore,
      },
    ],
  };
}

function applySnapshotToSession(
  world: StoryWorld,
  session: StorySessionState,
  snapshot: StateSnapshot,
  trimmedHistory: StorySessionState['history'],
  summary: string
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const validNodeId = nodes[snapshot.currentNodeId]
    ? snapshot.currentNodeId
    : world.startNodeId;

  const nextSnapshotsByNodeId: Record<string, StateSnapshot> = {};
  for (const [nId, snap] of Object.entries(session.snapshotsByNodeId ?? {})) {
    if (snapshot.visitedNodeIds.includes(nId)) {
      nextSnapshotsByNodeId[nId] = snap;
    }
  }
  nextSnapshotsByNodeId[validNodeId] = {
    ...snapshot,
    currentNodeId: validNodeId,
  };

  return {
    ...session,
    currentNodeId: validNodeId,
    visitedNodeIds: [...snapshot.visitedNodeIds],
    inventory: snapshot.inventory.map((i) => ({ ...i })),
    characters: snapshot.characters.map((c) => ({ ...c })),
    completedTradeIds: [...snapshot.completedTradeIds],
    completedCraftRecipeIds: [...snapshot.completedCraftRecipeIds],
    discoveredSecrets: snapshot.discoveredSecrets.map((s) => ({
      ...s,
      ingredientNames: [...s.ingredientNames] as [string, string],
    })),
    scratchpadNotes: snapshot.scratchpadNotes.map((n) => ({ ...n })),
    ...(Array.isArray(snapshot.codexEntries)
      ? { codexEntries: snapshot.codexEntries.map((e) => ({ ...e })) }
      : {}),
    history: trimmedHistory,
    snapshotsByNodeId: nextSnapshotsByNodeId,
    lastEventSummary: summary,
  };
}

export function rewindToHistoryEntry(
  world: StoryWorld,
  session: StorySessionState,
  entryId: string
): StorySessionState {
  const idx = session.history.findIndex((h) => h.id === entryId);
  if (idx === -1) return session;
  const entry = session.history[idx];
  if (!entry.snapshotBefore) return session;

  return applySnapshotToSession(
    world,
    session,
    entry.snapshotBefore,
    session.history.slice(0, idx),
    `Rewound before: ${entry.choiceLabel}`
  );
}

export function rewindToNodeSnapshot(
  world: StoryWorld,
  session: StorySessionState,
  nodeId: string
): StorySessionState {
  const nodes = getMergedNodes(world, session);
  const targetNode = nodes[nodeId];
  if (!targetNode) return session;

  const storedSnapshot = session.snapshotsByNodeId?.[nodeId];
  const fallbackStartSnapshot =
    nodeId === world.startNodeId
      ? captureStateSnapshot(createInitialSession(world))
      : undefined;
  const snapshot = storedSnapshot ?? fallbackStartSnapshot;
  if (!snapshot) return session;

  let trimmedHistory = session.history;
  if (nodeId === world.startNodeId) {
    trimmedHistory = [];
  } else {
    let lastArrivalIdx = -1;
    for (let i = session.history.length - 1; i >= 0; i--) {
      const item = session.history[i];
      if (item.toNodeId === nodeId && item.fromNodeId !== item.toNodeId) {
        lastArrivalIdx = i;
        break;
      }
    }
    if (lastArrivalIdx >= 0) {
      trimmedHistory = session.history.slice(0, lastArrivalIdx + 1);
    }
  }

  return applySnapshotToSession(
    world,
    session,
    snapshot,
    trimmedHistory,
    `Rewound snapshot to ${targetNode.title}`
  );
}





