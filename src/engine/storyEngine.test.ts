import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addManualCodexEntry,
  addScratchpadNote,
  applyAiGeneratedBranch,
  applyInventoryUpdates,
  applyPrebuiltChoice,
  applyRelationshipUpdates,
  attachSceneIllustration,
  createInitialSession,
  createLinkedChildNode,
  deleteCodexEntry,
  deleteNodeAndUnlink,
  deleteNodeChoice,
  deleteScratchpadNote,
  deriveTrustLabel,
  evaluateTradeOffer,
  executeCraftingRecipe,
  executeCustomBarter,
  executeCustomCraft,
  executeNpcTrade,
  findMatchingCraftingRecipe,
  getAvailableTradesForNode,
  getMergedNodes,
  isChoiceUnlocked,
  rewindToHistoryEntry,
  rewindToNodeSnapshot,
  toggleScratchpadNoteResolved,
  updateScratchpadFreeform,
  updateScratchpadNoteText,
  updateStoryNode,
  upsertNodeChoice,
} from './storyEngine';
import { layoutBranchGraph } from './graphLayout';
import {
  exportStoryToJson,
  exportStoryToMarkdown,
  parseImportedStoryJson,
} from '../utils/exportStory';
import type { StoryWorld, TradeOffer } from '../types/story';

const mockWorld: StoryWorld = {
  id: 'test-world',
  title: 'Test Chronicle',
  author: 'Studio',
  genre: 'Mystery',
  premise: 'A test world.',
  startNodeId: 'n1',
  initialInventory: [
    { id: 'lantern', name: 'Brass Lantern', description: 'Lights dark halls.', quantity: 1 },
  ],
  initialCharacters: [
    {
      id: 'vance',
      name: 'Archivist Vance',
      role: 'Curator',
      score: 0,
      statusLabel: 'Neutral',
      latestNote: 'Observing carefully.',
    },
  ],
  nodes: {
    n1: {
      id: 'n1',
      chapterNumber: 1,
      title: 'The Hall',
      location: 'Main Wing',
      prose: 'You stand in the hall.',
      imageUrl: null,
      imagePrompt: 'A quiet hall.',
      choices: [
        {
          id: 'c1',
          label: 'Inspect desk',
          targetNodeId: 'n2',
          addItems: [{ id: 'key', name: 'Iron Key', description: 'Opens vault.', quantity: 1 }],
          relationshipChanges: [{ characterId: 'vance', delta: 2, note: 'Appreciated your care.' }],
        },
        {
          id: 'c2',
          label: 'Unlock vault',
          targetNodeId: 'n3',
          requiresItemId: 'key',
        },
      ],
    },
    n2: {
      id: 'n2',
      chapterNumber: 2,
      title: 'The Study',
      location: 'Upper Study',
      prose: 'You find an iron key.',
      imageUrl: null,
      imagePrompt: 'An upper study.',
      parentId: 'n1',
      choices: [
        {
          id: 'c3',
          label: 'Return with key',
          targetNodeId: 'n3',
          requiresItemId: 'key',
          removeItemIds: ['lantern'],
        },
      ],
    },
    n3: {
      id: 'n3',
      chapterNumber: 3,
      title: 'The Vault',
      location: 'Lower Vault',
      prose: 'Inside the vault.',
      imageUrl: null,
      imagePrompt: 'A stone vault.',
      parentId: 'n2',
      choices: [],
    },
  },
};

test('deriveTrustLabel maps scores to expected labels', () => {
  assert.equal(deriveTrustLabel(-4), 'Hostile');
  assert.equal(deriveTrustLabel(-1), 'Guarded');
  assert.equal(deriveTrustLabel(0), 'Neutral');
  assert.equal(deriveTrustLabel(2), 'Cordial');
  assert.equal(deriveTrustLabel(4), 'Trusted');
});

test('isChoiceUnlocked blocks missing inventory and unlocks after gaining item', () => {
  const session = createInitialSession(mockWorld);
  const lockedChoice = mockWorld.nodes.n1.choices[1];
  assert.equal(isChoiceUnlocked(lockedChoice, session.inventory, session.characters).unlocked, false);

  const next = applyPrebuiltChoice(mockWorld, session, mockWorld.nodes.n1.choices[0], 1000);
  assert.equal(next.currentNodeId, 'n2');
  assert.equal(isChoiceUnlocked(lockedChoice, next.inventory, next.characters).unlocked, true);
  assert.equal(next.characters[0].score, 2);
  assert.equal(next.characters[0].statusLabel, 'Cordial');
});

test('applyInventoryUpdates adds and removes items accurately', () => {
  const { items } = applyInventoryUpdates(
    [{ id: 'lantern', name: 'Brass Lantern', description: 'Light', quantity: 1 }],
    [{ id: 'key', name: 'Iron Key', description: 'Key', quantity: 1 }],
    ['lantern'],
    'Study'
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'key');
  assert.equal(items[0].originScene, 'Study');
});

test('applyRelationshipUpdates clamps scores between -5 and +5', () => {
  const { characters } = applyRelationshipUpdates(
    [{ id: 'vance', name: 'Archivist Vance', role: 'Curator', score: 4, statusLabel: 'Trusted', latestNote: '' }],
    [{ characterId: 'vance', delta: 4, note: 'Unbreakable trust.' }]
  );
  assert.equal(characters[0].score, 5);
  assert.equal(characters[0].statusLabel, 'Trusted');
  assert.equal(characters[0].latestNote, 'Unbreakable trust.');
});

test('applyAiGeneratedBranch appends new node and links parent custom choice', () => {
  const session = createInitialSession(mockWorld);
  const next = applyAiGeneratedBranch(
    mockWorld,
    session,
    'Climb onto the skylight',
    {
      title: 'Rooftop Mist',
      location: 'Observatory Roof',
      prose: 'Cold wind sweeps across the slate tiles.',
      imagePrompt: 'Misty slate rooftop at dusk',
      addItems: [{ id: 'lens_shard', name: 'Lens Shard', description: 'Refracts starlight.', quantity: 1 }],
      removeItemIds: [],
      relationshipChanges: [{ characterId: 'vance', delta: -1, note: 'Alarmed by your recklessness.' }],
      choices: [
        { label: 'Signal the moored airship', consequenceHint: 'Bold gambit' },
        { label: 'Slip back inside quietly', consequenceHint: 'Cautious retreat' },
      ],
    },
    2000
  );

  assert.equal(next.currentNodeId, 'ai_node_2000');
  assert.equal(next.customNodes['ai_node_2000'].isAiGenerated, true);
  assert.equal(next.customNodes['ai_node_2000'].choices.length, 2);
  assert.equal(next.inventory.some((i) => i.id === 'lens_shard'), true);
  assert.equal(next.characters[0].score, -1);
  assert.equal(next.characters[0].statusLabel, 'Guarded');
});

test('attachSceneIllustration stores imageUrl and resolution on target node', () => {
  const session = createInitialSession(mockWorld);
  const updated = attachSceneIllustration(mockWorld, session, 'n1', 'data:image/png;base64,abc', '4K');
  assert.equal(updated.customNodes['n1'].imageUrl, 'data:image/png;base64,abc');
  assert.equal(updated.customNodes['n1'].imageSize, '4K');
});

test('inline editing updates node fields, choices, and creates/deletes linked child nodes', () => {
  let session = createInitialSession(mockWorld);
  session = updateStoryNode(mockWorld, session, 'n1', {
    title: 'The Grand Hall',
    prose: 'Revised opening prose.',
  });
  let merged = getMergedNodes(mockWorld, session);
  assert.equal(merged.n1.title, 'The Grand Hall');
  assert.equal(merged.n1.prose, 'Revised opening prose.');

  session = upsertNodeChoice(mockWorld, session, 'n1', {
    id: 'c_new',
    label: 'Climb the tower',
    targetNodeId: null,
    consequenceHint: 'New path',
  });
  merged = getMergedNodes(mockWorld, session);
  assert.equal(merged.n1.choices.some((c) => c.id === 'c_new'), true);

  session = deleteNodeChoice(mockWorld, session, 'n1', 'c_new');
  merged = getMergedNodes(mockWorld, session);
  assert.equal(merged.n1.choices.some((c) => c.id === 'c_new'), false);

  const created = createLinkedChildNode(
    mockWorld,
    session,
    'n1',
    {
      choiceLabel: 'Enter the bell tower',
      childTitle: 'The Belfry',
      childLocation: 'North Spire',
      childProse: 'Bronze bells hang silent in the wind.',
    },
    5000
  );
  session = created.session;
  merged = getMergedNodes(mockWorld, session);
  assert.equal(Boolean(merged[created.newNodeId]), true);
  assert.equal(merged[created.newNodeId].chapterNumber, 2);

  session = deleteNodeAndUnlink(mockWorld, session, created.newNodeId);
  merged = getMergedNodes(mockWorld, session);
  assert.equal(Boolean(merged[created.newNodeId]), false);
  assert.equal(merged.n1.choices.some((c) => c.targetNodeId === created.newNodeId), false);
});

test('layoutBranchGraph produces non-overlapping coordinates and edges', () => {
  const layout = layoutBranchGraph(mockWorld.nodes, mockWorld.startNodeId);
  assert.equal(layout.nodes.length, 3);
  assert.equal(layout.edges.length, 3);
  const n1Pos = layout.nodes.find((n) => n.node.id === 'n1')!;
  const n2Pos = layout.nodes.find((n) => n.node.id === 'n2')!;
  assert.ok(n2Pos.x > n1Pos.x);
});

test('exportStoryToJson and exportStoryToMarkdown preserve edited scenes and roundtrip cleanly', () => {
  let session = createInitialSession(mockWorld);
  session = updateStoryNode(mockWorld, session, 'n1', { title: 'Edited Hall' });
  const json = exportStoryToJson(mockWorld, session);
  const reimported = parseImportedStoryJson(json);
  assert.equal(reimported.title, 'Test Chronicle');
  assert.equal(reimported.nodes.n1.title, 'Edited Hall');

  const md = exportStoryToMarkdown(mockWorld, session);
  assert.ok(md.includes('# Test Chronicle'));
  assert.ok(md.includes('## Scene 01: Edited Hall'));
});

test('NPC trade offers gate by item and trust, exchange items, update trust, and log history', () => {
  const tradeWorld: StoryWorld = {
    ...mockWorld,
    tradeOffers: [
      {
        id: 't_world_cross_scene',
        npcId: 'vance',
        npcName: 'Archivist Vance',
        dialogueLine: 'Available in both hall and study.',
        giveItemId: 'lantern',
        giveItemName: 'Brass Lantern',
        giveQuantity: 1,
        receiveItem: {
          id: 'cross_charm',
          name: 'Brass Compass',
          description: 'Aligned to the meridian.',
          quantity: 1,
        },
        trustDeltaOnTrade: 1,
        repeatable: false,
        sceneIds: ['n1', 'n2'],
      },
    ],
    nodes: {
      ...mockWorld.nodes,
      n1: {
        ...mockWorld.nodes.n1,
        tradeOffers: [
          {
            id: 't_loupe',
            npcId: 'vance',
            npcName: 'Archivist Vance',
            dialogueLine: 'Swap that lantern for my loupe.',
            giveItemId: 'lantern',
            giveItemName: 'Brass Lantern',
            giveQuantity: 1,
            receiveItem: {
              id: 'loupe',
              name: 'Quartz Loupe',
              description: 'Precision magnifier.',
              quantity: 1,
            },
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['n1'],
          },
          {
            id: 't_trust_gate',
            npcId: 'vance',
            npcName: 'Archivist Vance',
            dialogueLine: 'Only when you earn trust >= 2.',
            giveItemId: 'loupe',
            giveItemName: 'Quartz Loupe',
            giveQuantity: 1,
            receiveItem: {
              id: 'master_key',
              name: 'Master Key',
              description: 'Opens inner archives.',
              quantity: 1,
            },
            minTrust: 2,
            trustDeltaOnTrade: 1,
            repeatable: false,
            sceneIds: ['n1'],
          },
        ],
      },
    },
  };

  let session = createInitialSession(tradeWorld);
  const offers = getAvailableTradesForNode(tradeWorld, session, 'n1');
  assert.equal(offers.length, 3);
  const n2Offers = getAvailableTradesForNode(tradeWorld, session, 'n2');
  assert.equal(n2Offers.length, 1);
  assert.equal(n2Offers[0].id, 't_world_cross_scene');

  const loupeOffer = offers[0] as TradeOffer;
  const gatedOffer = offers[1] as TradeOffer;

  assert.equal(evaluateTradeOffer(loupeOffer, session.inventory, session.characters, []).unlocked, true);
  assert.equal(evaluateTradeOffer(gatedOffer, session.inventory, session.characters, []).unlocked, false);

  session = executeNpcTrade(tradeWorld, session, loupeOffer, 9000);
  assert.equal(session.inventory.some((i) => i.id === 'lantern'), false);
  assert.equal(session.inventory.some((i) => i.id === 'loupe'), true);
  assert.equal(session.inventory.find((i) => i.id === 'loupe')?.originScene, 'Traded with Archivist Vance');
  assert.equal(session.characters[0].score, 1);
  assert.equal(session.completedTradeIds?.includes('t_loupe'), true);
  assert.equal(session.history.length, 1);
  assert.ok(session.history[0].choiceLabel.includes('Traded Brass Lantern for Quartz Loupe'));

  // Non-repeatable offer stays marked completed
  const afterEval = evaluateTradeOffer(
    loupeOffer,
    session.inventory,
    session.characters,
    session.completedTradeIds ?? []
  );
  assert.equal(afterEval.completed, true);
  assert.equal(afterEval.unlocked, false);

  // Custom barter swaps carried item for new item and records history
  session = executeCustomBarter(
    tradeWorld,
    session,
    {
      npcId: 'vance',
      npcName: 'Archivist Vance',
      giveItemId: 'loupe',
      giveItemName: 'Quartz Loupe',
      receiveItem: {
        id: 'seal_ring',
        name: 'Brass Seal Ring',
        description: 'Stamped guild ring.',
        quantity: 1,
      },
      trustDelta: 1,
      npcDialogue: 'Fair trade.',
    },
    9500
  );
  assert.equal(session.inventory.some((i) => i.id === 'loupe'), false);
  assert.equal(session.inventory.some((i) => i.id === 'seal_ring'), true);
  assert.equal(session.characters[0].score, 2);
  assert.equal(session.history.length, 2);
});

test('applyAiGeneratedBranch maps optional tradeOffers onto the generated node', () => {
  const session = createInitialSession(mockWorld);
  const next = applyAiGeneratedBranch(
    mockWorld,
    session,
    'Approach the watchmaker',
    {
      title: 'Watchmaker Alcove',
      location: 'East Gallery',
      prose: 'A bench watchmaker eyes your lantern.',
      imagePrompt: 'Watchmaker workbench with brass gears',
      addItems: [],
      removeItemIds: [],
      relationshipChanges: [],
      choices: [{ label: 'Ask about the missing plate', consequenceHint: 'Seek clue' }],
      tradeOffers: [
        {
          npcId: 'vance',
          npcName: 'Archivist Vance',
          dialogueLine: 'Trade your lantern for my pocket barometer.',
          giveItemId: 'lantern',
          giveItemName: 'Brass Lantern',
          receiveItemId: 'pocket_barometer',
          receiveItemName: 'Pocket Barometer',
          receiveItemDescription: 'Reads atmospheric pressure drops.',
          minTrust: 0,
          trustDeltaOnTrade: 1,
        },
      ],
    },
    3000
  );

  const generatedNode = next.customNodes['ai_node_3000'];
  assert.equal(generatedNode.tradeOffers?.length, 1);
  assert.equal(generatedNode.tradeOffers?.[0].receiveItem.name, 'Pocket Barometer');
});

test('scratchpad notes support clues, theories, resolving, editing, deleting, and freeform text', () => {
  let session = createInitialSession(mockWorld);

  // Blank note is ignored
  session = addScratchpadNote(session, { kind: 'clue', text: '   ' }, 1000);
  assert.equal((session.scratchpadNotes ?? []).length, 0);

  session = addScratchpadNote(
    session,
    { kind: 'clue', text: 'Escapement spring snapped cleanly', sceneTitle: 'The Hall' },
    1001
  );
  session = addScratchpadNote(
    session,
    { kind: 'theory', text: 'Vance routed the gear to Station 4', sceneTitle: 'The Hall' },
    1002
  );
  assert.equal(session.scratchpadNotes?.length, 2);
  assert.equal(session.scratchpadNotes?.[0].kind, 'theory');
  assert.equal(session.scratchpadNotes?.[1].kind, 'clue');

  const clueId = session.scratchpadNotes![1].id;
  session = toggleScratchpadNoteResolved(session, clueId, 1003);
  assert.equal(session.scratchpadNotes?.find((n) => n.id === clueId)?.resolved, true);

  session = updateScratchpadNoteText(session, clueId, 'Escapement filed before snapping', 1004);
  assert.equal(
    session.scratchpadNotes?.find((n) => n.id === clueId)?.text,
    'Escapement filed before snapping'
  );

  session = deleteScratchpadNote(session, clueId);
  assert.equal(session.scratchpadNotes?.length, 1);

  session = updateScratchpadFreeform(session, 'Check meridian alignment 42.');
  assert.equal(session.scratchpadFreeform, 'Check meridian alignment 42.');
});

test('crafting bench matches recipes order-independently, discovers secrets, logs clues, and handles consumed inputs', () => {
  const craftWorld: StoryWorld = {
    ...mockWorld,
    initialInventory: [
      { id: 'lantern', name: 'Brass Lantern', description: 'Lights dark halls.', quantity: 1 },
      { id: 'seal', name: 'Guild Seal', description: 'Engraved bronze token.', quantity: 1 },
      { id: 'wire', name: 'Copper Wire', description: 'Thin coil.', quantity: 1 },
    ],
    craftingRecipes: [
      {
        id: 'recipe_seal_uv',
        ingredientIds: ['lantern', 'seal'],
        resultItem: {
          id: 'decoded_seal',
          name: 'Decoded Seal Map',
          description: 'Pinpoints the hidden shaft.',
          quantity: 1,
        },
        secretText: 'Heat from the lantern reveals a cipher etched into the wax.',
      },
      {
        id: 'recipe_fused_coil',
        ingredientIds: ['seal', 'wire'],
        resultItem: {
          id: 'tuned_ring',
          name: 'Tuned Brass Ring',
          description: 'Resonates with vault locks.',
          quantity: 1,
        },
        secretText: 'Wrapping the copper wire fuses into a resonant key.',
        consumeIngredientIds: ['wire'],
      },
    ],
  };

  let session = createInitialSession(craftWorld);

  // Reject identical item pairing
  assert.equal(findMatchingCraftingRecipe(craftWorld, 'lantern', 'lantern', []), null);

  // Order-independent lookup (seal + lantern matches lantern + seal)
  const matched = findMatchingCraftingRecipe(craftWorld, 'seal', 'lantern', []);
  assert.equal(matched?.id, 'recipe_seal_uv');

  session = executeCraftingRecipe(craftWorld, session, matched!, 8000);
  assert.equal(session.completedCraftRecipeIds?.includes('recipe_seal_uv'), true);
  assert.equal(session.inventory.some((i) => i.id === 'decoded_seal'), true);
  assert.equal(
    session.inventory.find((i) => i.id === 'decoded_seal')?.originScene,
    'Crafted from Brass Lantern + Guild Seal'
  );
  // Both non-consumed ingredients remain
  assert.equal(session.inventory.some((i) => i.id === 'lantern'), true);
  assert.equal(session.inventory.some((i) => i.id === 'seal'), true);
  assert.equal(session.discoveredSecrets?.length, 1);
  assert.equal(session.discoveredSecrets?.[0].title, 'Decoded Seal Map');
  // Auto-logs a clue to Scratchpad and records history
  assert.equal(session.scratchpadNotes?.length, 1);
  assert.equal(session.scratchpadNotes?.[0].kind, 'clue');
  assert.ok(session.scratchpadNotes?.[0].text.includes('Decoded Seal Map'));
  assert.equal(session.history.length, 1);

  // Already completed recipe is skipped
  assert.equal(
    findMatchingCraftingRecipe(craftWorld, 'lantern', 'seal', session.completedCraftRecipeIds),
    null
  );

  // Recipe with consumeIngredientIds removes only consumed ingredient
  const secondMatch = findMatchingCraftingRecipe(craftWorld, 'wire', 'seal', session.completedCraftRecipeIds);
  assert.equal(secondMatch?.id, 'recipe_fused_coil');
  session = executeCraftingRecipe(craftWorld, session, secondMatch!, 8100);
  assert.equal(session.inventory.some((i) => i.id === 'wire'), false);
  assert.equal(session.inventory.some((i) => i.id === 'seal'), true);
  assert.equal(session.inventory.some((i) => i.id === 'tuned_ring'), true);

  // Custom AI-evaluated craft ignores identical items and consumes inputs when requested
  const unchanged = executeCustomCraft(
    craftWorld,
    session,
    {
      itemAId: 'lantern',
      itemBId: 'lantern',
      resultItem: { id: 'bad', name: 'Bad', description: 'Invalid', quantity: 1 },
      secretText: 'Nope',
    },
    8200
  );
  assert.equal(unchanged.discoveredSecrets?.length, 2);

  session = executeCustomCraft(
    craftWorld,
    session,
    {
      itemAId: 'lantern',
      itemBId: 'seal',
      resultItem: {
        id: 'signal_flare',
        name: 'Amber Signal Lens',
        description: 'Focuses a sharp meridian beam.',
        quantity: 1,
      },
      secretText: 'Focusing the flame through the seal projects a meridian bearing.',
      consumeInputs: true,
    },
    8300
  );
  assert.equal(session.inventory.some((i) => i.id === 'lantern'), false);
  assert.equal(session.inventory.some((i) => i.id === 'seal'), false);
  assert.equal(session.inventory.some((i) => i.id === 'signal_flare'), true);
  assert.equal(session.discoveredSecrets?.length, 3);
  assert.equal(session.scratchpadNotes?.length, 3);
});

test('snapshot rewind restores inventory, character trust, craft secrets, and history on step and node rewind', () => {
  const snapWorld: StoryWorld = {
    ...mockWorld,
    initialInventory: [
      { id: 'lantern', name: 'Brass Lantern', description: 'Lights dark halls.', quantity: 1 },
      { id: 'seal', name: 'Guild Seal', description: 'Engraved token.', quantity: 1 },
    ],
    craftingRecipes: [
      {
        id: 'r_seal',
        ingredientIds: ['lantern', 'seal'],
        resultItem: { id: 'decoded_seal', name: 'Decoded Seal', description: 'Cipher exposed.', quantity: 1 },
        secretText: 'Hidden vault bearing revealed.',
        consumeIngredientIds: ['seal'],
      },
    ],
  };

  let session = createInitialSession(snapWorld);
  assert.ok(session.snapshotsByNodeId?.n1);

  // Step 1: advance from n1 -> n2 (gains Iron Key, Vance +2)
  session = applyPrebuiltChoice(snapWorld, session, snapWorld.nodes.n1.choices[0], 1000);
  assert.equal(session.currentNodeId, 'n2');
  assert.equal(session.characters[0].score, 2);
  assert.equal(session.inventory.some((i) => i.id === 'key'), true);

  // Step 2: craft on n2 (consumes Guild Seal, adds Decoded Seal + Clue)
  const recipe = findMatchingCraftingRecipe(snapWorld, 'lantern', 'seal', session.completedCraftRecipeIds);
  session = executeCraftingRecipe(snapWorld, session, recipe!, 1100);
  assert.equal(session.inventory.some((i) => i.id === 'seal'), false);
  assert.equal(session.inventory.some((i) => i.id === 'decoded_seal'), true);
  assert.equal(session.discoveredSecrets?.length, 1);

  // Step 3: advance from n2 -> n3 (removes Brass Lantern)
  session = applyPrebuiltChoice(snapWorld, session, snapWorld.nodes.n2.choices[0], 1200);
  assert.equal(session.currentNodeId, 'n3');
  assert.equal(session.inventory.some((i) => i.id === 'lantern'), false);
  assert.equal(session.history.length, 3);

  // Rewind via Decision Log before step 2 (the craft): should land back on n2 before crafting
  const craftEntryId = session.history[1].id;
  const rewoundBeforeCraft = rewindToHistoryEntry(snapWorld, session, craftEntryId);
  assert.equal(rewoundBeforeCraft.currentNodeId, 'n2');
  assert.equal(rewoundBeforeCraft.history.length, 1);
  assert.equal(rewoundBeforeCraft.inventory.some((i) => i.id === 'seal'), true);
  assert.equal(rewoundBeforeCraft.inventory.some((i) => i.id === 'decoded_seal'), false);
  assert.equal(rewoundBeforeCraft.inventory.some((i) => i.id === 'lantern'), true);
  assert.equal(rewoundBeforeCraft.discoveredSecrets?.length, 0);
  assert.equal(rewoundBeforeCraft.characters[0].score, 2);

  // Rewind via Branch Map node snapshot back to n1: restores initial items, score 0, empty history
  const rewoundToStart = rewindToNodeSnapshot(snapWorld, session, 'n1');
  assert.equal(rewoundToStart.currentNodeId, 'n1');
  assert.equal(rewoundToStart.history.length, 0);
  assert.equal(rewoundToStart.characters[0].score, 0);
  assert.equal(rewoundToStart.inventory.some((i) => i.id === 'key'), false);
  assert.equal(rewoundToStart.inventory.some((i) => i.id === 'lantern'), true);
  assert.equal(rewoundToStart.inventory.some((i) => i.id === 'seal'), true);
});

test('lore codex seeds initial entries, unlocks on scenes/choices/AI without duplicates, supports manual CRUD, and rewinds on snapshots', () => {
  const codexWorld: StoryWorld = {
    ...mockWorld,
    initialCodexEntries: [
      {
        id: 'c_faction_guild',
        title: 'Horology Guild',
        category: 'faction',
        summary: 'Custodians of the civic clockwork spires.',
      },
      {
        id: 'c_history_audit',
        title: 'The Stilling of 1894',
        category: 'history',
        summary: 'Three-minute silence across all city bells.',
      },
    ],
    nodes: {
      ...mockWorld.nodes,
      n1: {
        ...mockWorld.nodes.n1,
        unlockCodexEntries: [
          {
            id: 'c_term_azimuth',
            title: 'Azimuth Ring',
            category: 'terminology',
            summary: 'Bronze calibration collar around the main lens.',
          },
        ],
      },
      n2: {
        ...mockWorld.nodes.n2,
        unlockCodexEntries: [
          {
            id: 'c_term_station4',
            title: 'Pneumatic Station 4',
            category: 'terminology',
            summary: 'Subterranean dispatch line beneath the study.',
          },
        ],
      },
    },
  };

  let session = createInitialSession(codexWorld);
  assert.equal(session.codexEntries?.length, 3);

  // Blank title or summary is ignored
  const unchanged = addManualCodexEntry(codexWorld, session, {
    title: '   ',
    category: 'faction',
    summary: 'Missing title',
  });
  assert.equal(unchanged.codexEntries?.length, 3);

  // Manual entry adds player-sourced lore
  session = addManualCodexEntry(
    codexWorld,
    session,
    {
      title: 'Harbor Signal Code',
      category: 'terminology',
      summary: 'Two amber pulses mean mooring hold.',
      discoveredIn: 'Scene 01 · The Hall',
    },
    1000
  );
  assert.equal(session.codexEntries?.length, 4);
  assert.equal(session.codexEntries?.[0].source, 'player');

  // Entering n2 unlocks Station 4 automatically
  session = applyPrebuiltChoice(codexWorld, session, codexWorld.nodes.n1.choices[0], 2000);
  assert.equal(session.codexEntries?.some((e) => e.id === 'c_term_station4'), true);
  assert.equal(session.codexEntries?.length, 5);

  // AI branch unlocks new codex entries without duplicating existing titles
  session = applyAiGeneratedBranch(
    codexWorld,
    session,
    'Ask Vance about the archive',
    {
      title: 'Lower Vault',
      location: 'Vault',
      prose: 'Lantern light sweeps over brass canisters.',
      imagePrompt: 'Brass vault canisters',
      addItems: [],
      removeItemIds: [],
      relationshipChanges: [],
      choices: [{ label: 'Continue', consequenceHint: 'Explore' }],
      codexEntries: [
        {
          id: 'c_hist_schism',
          title: 'Cartographer Schism',
          category: 'history',
          summary: 'Split between dome astronomers and pier navigators.',
        },
        {
          id: 'dup_station4',
          title: 'pneumatic station 4',
          category: 'terminology',
          summary: 'Duplicate title should not double-add.',
        },
      ],
    },
    3000
  );
  assert.equal(session.codexEntries?.length, 6);
  assert.equal(session.codexEntries?.[0].title, 'Cartographer Schism');

  // Snapshot rewind back to n1 restores initial 4 entries (before n2 & AI discoveries)
  const rewound = rewindToNodeSnapshot(codexWorld, session, 'n1');
  assert.equal(rewound.codexEntries?.length, 3);

  // Delete entry removes it cleanly
  const afterDelete = deleteCodexEntry(codexWorld, session, 'c_hist_schism');
  assert.equal(afterDelete.codexEntries?.some((e) => e.id === 'c_hist_schism'), false);
});

test('exportStoryToJson and exportStoryToMarkdown include discovered and player codex entries and preserve them on import', () => {
  const codexWorld: StoryWorld = {
    ...mockWorld,
    initialCodexEntries: [
      {
        id: 'codex_faction_1',
        title: 'Horology Guild',
        category: 'faction',
        summary: 'Keepers of the dome astrolabe.',
      },
      {
        id: 'codex_hist_1',
        title: 'The Great Stilling',
        category: 'history',
        summary: 'Three-minute solstice halt in 1894.',
      },
    ],
    nodes: {
      ...mockWorld.nodes,
      n2: {
        ...mockWorld.nodes.n2,
        unlockCodexEntries: [
          {
            id: 'codex_term_station4',
            title: 'Pneumatic Station 4',
            category: 'terminology',
            summary: 'Subterranean canister trunk.',
          },
        ],
      },
    },
  };

  let session = createInitialSession(codexWorld);
  session = applyPrebuiltChoice(codexWorld, session, codexWorld.nodes.n1.choices[0], 1000);
  session = addManualCodexEntry(
    codexWorld,
    session,
    {
      title: 'Rigging Whistle Code',
      category: 'terminology',
      summary: 'Two blasts signal mooring clear.',
      discoveredIn: 'Scene 02 · The Study',
    },
    1100
  );

  const json = exportStoryToJson(codexWorld, session);
  const parsedPkg = JSON.parse(json) as { codexEntries?: Array<{ title: string }> };
  assert.equal(parsedPkg.codexEntries?.length, 4);
  assert.ok(parsedPkg.codexEntries?.some((e) => e.title === 'Pneumatic Station 4'));
  assert.ok(parsedPkg.codexEntries?.some((e) => e.title === 'Rigging Whistle Code'));

  const reimported = parseImportedStoryJson(json);
  assert.equal(reimported.initialCodexEntries?.length, 4);
  assert.ok(reimported.initialCodexEntries?.some((e) => e.title === 'Rigging Whistle Code'));

  const md = exportStoryToMarkdown(codexWorld, session);
  assert.ok(md.includes('## Lore Codex'));
  assert.ok(md.includes('### Factions'));
  assert.ok(md.includes('**Horology Guild** *(Discovered · Scene 01 · The Hall)*: Keepers of the dome astrolabe.'));
  assert.ok(md.includes('### History'));
  assert.ok(md.includes('**The Great Stilling**'));
  assert.ok(md.includes('### Terminology'));
  assert.ok(md.includes('**Pneumatic Station 4** *(Discovered · Scene 02 · The Study)*: Subterranean canister trunk.'));
  assert.ok(md.includes('**Rigging Whistle Code** *(Player Entry · Scene 02 · The Study)*: Two blasts signal mooring clear.'));
});
