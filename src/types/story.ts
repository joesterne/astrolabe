export type ImageResolution = '1K' | '2K' | '4K';

export type ChatModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-helium'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export type ChatbotRoleId =
  | 'lorekeeper'
  | 'architect'
  | 'dialogue'
  | 'director';

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  quantity: number;
  originScene?: string;
}

export interface RelationshipChange {
  characterId: string;
  delta: number;
  note: string;
}

export interface CharacterRelationship {
  id: string;
  name: string;
  role: string;
  avatarUrl?: string;
  score: number;
  statusLabel: string;
  latestNote: string;
}

export type CodexCategory = 'faction' | 'history' | 'terminology';

export interface CodexSeedEntry {
  id: string;
  title: string;
  category: CodexCategory;
  summary: string;
  discoveredIn?: string;
}

export interface CodexEntry extends CodexSeedEntry {
  source: 'story' | 'player';
  createdAt: number;
  updatedAt: number;
}

export interface StoryChoice {
  id: string;
  label: string;
  targetNodeId: string | null;
  consequenceHint?: string;
  requiresItemId?: string;
  requiresCharacterId?: string;
  minTrust?: number;
  addItems?: InventoryItem[];
  removeItemIds?: string[];
  relationshipChanges?: RelationshipChange[];
  unlockCodexEntries?: CodexSeedEntry[];
}

export interface TradeOffer {
  id: string;
  npcId: string;
  npcName: string;
  dialogueLine: string;
  giveItemId: string;
  giveItemName: string;
  giveQuantity: number;
  receiveItem: InventoryItem;
  minTrust?: number;
  trustDeltaOnTrade?: number;
  repeatable?: boolean;
  sceneIds?: string[];
}

export interface StoryNode {
  id: string;
  chapterNumber: number;
  title: string;
  location: string;
  prose: string;
  imageUrl: string | null;
  imagePrompt: string;
  imageSize?: ImageResolution;
  parentId?: string;
  sourceChoiceLabel?: string;
  isAiGenerated?: boolean;
  choices: StoryChoice[];
  tradeOffers?: TradeOffer[];
  unlockCodexEntries?: CodexSeedEntry[];
}

export interface CraftingRecipe {
  id: string;
  ingredientIds: [string, string];
  resultItem: InventoryItem;
  secretText: string;
  consumeIngredientIds?: string[];
  unlockCodexEntries?: CodexSeedEntry[];
}

export interface DiscoveredSecret {
  id: string;
  title: string;
  detail: string;
  ingredientNames: [string, string];
  timestamp: number;
}

export interface StoryWorld {
  id: string;
  title: string;
  author: string;
  genre: string;
  premise: string;
  startNodeId: string;
  initialInventory: InventoryItem[];
  initialCharacters: CharacterRelationship[];
  initialCodexEntries?: CodexSeedEntry[];
  nodes: Record<string, StoryNode>;
  tradeOffers?: TradeOffer[];
  craftingRecipes?: CraftingRecipe[];
}

export interface StateSnapshot {
  currentNodeId: string;
  visitedNodeIds: string[];
  inventory: InventoryItem[];
  characters: CharacterRelationship[];
  completedTradeIds: string[];
  completedCraftRecipeIds: string[];
  discoveredSecrets: DiscoveredSecret[];
  scratchpadNotes: ScratchpadNote[];
  codexEntries?: CodexEntry[];
  lastEventSummary: string | null;
}

export interface HistoryEntry {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  choiceLabel: string;
  timestamp: number;
  deltasSummary: string;
  snapshotBefore?: StateSnapshot;
}

export type ScratchpadNoteKind = 'clue' | 'theory';

export interface ScratchpadNote {
  id: string;
  kind: ScratchpadNoteKind;
  text: string;
  sceneTitle?: string;
  resolved?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StorySessionState {
  worldId: string;
  currentNodeId: string;
  visitedNodeIds: string[];
  history: HistoryEntry[];
  inventory: InventoryItem[];
  characters: CharacterRelationship[];
  customNodes: Record<string, StoryNode>;
  completedTradeIds?: string[];
  completedCraftRecipeIds?: string[];
  discoveredSecrets?: DiscoveredSecret[];
  scratchpadNotes?: ScratchpadNote[];
  scratchpadFreeform?: string;
  codexEntries?: CodexEntry[];
  snapshotsByNodeId?: Record<string, StateSnapshot>;
  lastEventSummary: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  model?: ChatModelId;
  roleLabel?: string;
  timestamp: number;
}

export interface AiGeneratedScenePayload {
  title: string;
  location: string;
  prose: string;
  imagePrompt: string;
  addItems: Array<{
    id: string;
    name: string;
    description: string;
    quantity: number;
  }>;
  removeItemIds: string[];
  relationshipChanges: Array<{
    characterId: string;
    delta: number;
    note: string;
  }>;
  choices: Array<{
    label: string;
    consequenceHint: string;
  }>;
  tradeOffers?: Array<{
    npcId: string;
    npcName: string;
    dialogueLine: string;
    giveItemId: string;
    giveItemName: string;
    receiveItemId: string;
    receiveItemName: string;
    receiveItemDescription: string;
    minTrust: number;
    trustDeltaOnTrade: number;
  }>;
  codexEntries?: Array<{
    id: string;
    title: string;
    category: CodexCategory;
    summary: string;
  }>;
}
