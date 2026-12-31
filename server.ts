import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const CHAT_MODELS = new Set([
  'gemini-3.5-flash-lite',
  'gemini-helium',
  'gemini-4-neon',
  'gemini-4-carbon',
]);

const IMAGE_SIZES = new Set(['1K', '2K', '4K']);
const NARRATOR_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

let cachedAudioAi: GoogleGenAI | null = null;
function getAudioGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAudioAi;
}

function deriveServerTrustLabel(score: number): string {
  if (score <= -3) return 'Hostile';
  if (score <= -1) return 'Guarded';
  if (score === 0) return 'Neutral';
  if (score <= 2) return 'Cordial';
  return 'Trusted';
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|503)\b/);
  const status = statusMatch ? Number(statusMatch[1]) : 500;

  if (rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'API key permission error. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (rawMessage.includes('RESOURCE_EXHAUSTED') || status === 429) {
    return {
      status: 429,
      message: 'Gemini quota or rate limit reached. If using a paid model, select a billing-enabled API key in Settings > Secrets.',
    };
  }
  return { status, message: rawMessage };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Low-latency branching scene continuation using gemini-3.5-flash-lite
  app.post('/api/ai/continue', async (req: Request, res: Response) => {
    try {
      const {
        storyTitle,
        storyPremise,
        currentNodeTitle,
        currentNodeProse,
        playerAction,
        inventory,
        relationships,
        recentHistory,
      } = req.body ?? {};

      if (typeof playerAction !== 'string' || !playerAction.trim()) {
        res.status(400).json({ error: 'Please enter an action or direction to continue the scene.' });
        return;
      }

      const ai = getGeminiClient();

      const inventorySummary = Array.isArray(inventory) && inventory.length > 0
        ? inventory.map((i: { name: string; quantity: number }) => `${i.name} (x${i.quantity})`).join(', ')
        : 'None';

      const relationshipSummary = Array.isArray(relationships) && relationships.length > 0
        ? relationships.map((r: { id: string; name: string; score: number; statusLabel: string }) => `${r.id} (${r.name}): ${r.score} [${r.statusLabel}]`).join('; ')
        : 'None';

      const historySummary = Array.isArray(recentHistory) && recentHistory.length > 0
        ? recentHistory.slice(-4).join(' -> ')
        : currentNodeTitle || 'Opening';

      const prompt = [
        `Story Title: ${storyTitle || 'Interactive Fiction'}`,
        `Premise: ${storyPremise || ''}`,
        `Recent Path: ${historySummary}`,
        `Current Scene: ${currentNodeTitle || 'Scene'}`,
        `Current Narrative: ${currentNodeProse || ''}`,
        `Current Inventory: ${inventorySummary}`,
        `Current Character Relationships: ${relationshipSummary}`,
        `Player Action / Branch Intent: ${playerAction.trim()}`,
        '',
        'Generate the next branching scene immediately following the player action.',
        'Keep the prose vivid, literary, and concise (2 short paragraphs, 90-140 words total).',
        'Include 2 or 3 distinct branching choices for what the player can do next.',
        'Only modify inventory or character relationships when logically triggered by the action.',
        'If this scene introduces a notable faction, historical event, or world term, include 1 optional codexEntry (category: faction | history | terminology); otherwise leave codexEntries empty.',
        'If an NPC is present in the scene and a barter/exchange fits naturally, include 1 optional tradeOffer using an exact item id from Current Inventory and an exact character id from Current Character Relationships; otherwise leave tradeOffers empty.',
        'For relationshipChanges, use the exact character id from Current Character Relationships.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'You are a fast, literary interactive-fiction game master. Respond strictly in JSON matching the requested schema. Maintain narrative continuity, crisp pacing, and meaningful consequences.',
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short evocative scene title (2 to 5 words).' },
              location: { type: 'string', description: 'Concise location label (2 to 4 words).' },
              prose: { type: 'string', description: 'Vivid narrative scene prose in 2 paragraphs.' },
              imagePrompt: {
                type: 'string',
                description: 'Detailed editorial illustration prompt describing this exact scene, environment, lighting, and mood without text overlays.',
              },
              addItems: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    description: { type: 'string' },
                    quantity: { type: 'integer' },
                  },
                  required: ['id', 'name', 'description', 'quantity'],
                },
              },
              removeItemIds: {
                type: 'array',
                items: { type: 'string' },
              },
              relationshipChanges: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    characterId: { type: 'string' },
                    delta: { type: 'integer' },
                    note: { type: 'string' },
                  },
                  required: ['characterId', 'delta', 'note'],
                },
              },
              choices: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string', description: 'Concise choice action (5 to 11 words).' },
                    consequenceHint: { type: 'string', description: 'Short 2 to 4 word tone/risk hint.' },
                  },
                  required: ['label', 'consequenceHint'],
                },
              },
              tradeOffers: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    npcId: { type: 'string' },
                    npcName: { type: 'string' },
                    dialogueLine: { type: 'string' },
                    giveItemId: { type: 'string' },
                    giveItemName: { type: 'string' },
                    receiveItemId: { type: 'string' },
                    receiveItemName: { type: 'string' },
                    receiveItemDescription: { type: 'string' },
                    minTrust: { type: 'integer' },
                    trustDeltaOnTrade: { type: 'integer' },
                  },
                  required: [
                    'npcId',
                    'npcName',
                    'dialogueLine',
                    'giveItemId',
                    'giveItemName',
                    'receiveItemId',
                    'receiveItemName',
                    'receiveItemDescription',
                    'minTrust',
                    'trustDeltaOnTrade',
                  ],
                },
              },
              codexEntries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    category: { type: 'string', enum: ['faction', 'history', 'terminology'] },
                    summary: { type: 'string' },
                  },
                  required: ['id', 'title', 'category', 'summary'],
                },
              },
            },
            required: ['title', 'location', 'prose', 'imagePrompt', 'addItems', 'removeItemIds', 'relationshipChanges', 'choices'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The model returned an empty scene response.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({
        model: 'gemini-3.5-flash-lite',
        scene: parsed,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Low-latency NPC custom barter negotiation using gemini-3.5-flash-lite
  app.post('/api/ai/barter', async (req: Request, res: Response) => {
    try {
      const {
        storyTitle,
        sceneTitle,
        sceneProse,
        npcName,
        npcRole,
        npcScore,
        npcStatusLabel,
        offeredItemName,
        offeredItemDescription,
        requestedTerms,
      } = req.body ?? {};

      if (typeof npcName !== 'string' || !npcName.trim()) {
        res.status(400).json({ error: 'Please select an NPC to barter with.' });
        return;
      }
      if (typeof offeredItemName !== 'string' || !offeredItemName.trim()) {
        res.status(400).json({ error: 'Please select an inventory item to offer.' });
        return;
      }
      if (typeof requestedTerms !== 'string' || !requestedTerms.trim()) {
        res.status(400).json({ error: 'Describe what item or favor you want in return.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        `Story: ${storyTitle || 'Interactive Fiction'}`,
        `Current Scene: ${sceneTitle || 'Scene'}`,
        `Scene Context: ${sceneProse || ''}`,
        `NPC: ${npcName} (${npcRole || 'Character'}), current trust score: ${npcScore ?? 0} [${npcStatusLabel || 'Neutral'}]`,
        `Player Offers: ${offeredItemName} — ${offeredItemDescription || 'Inventory item'}`,
        `Player Asks For: ${requestedTerms.trim()}`,
        '',
        'Evaluate whether the NPC accepts this barter based on their role, trust score, and the fairness/relevance of the trade.',
        'Respond strictly in JSON. Keep npcDialogue to 1-2 crisp in-character sentences.',
        'If accepted, provide a concrete item id (snake_case), concise item name, and 1-sentence item description.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'You adjudicate interactive fiction NPC barters in character. Be fair: cordial/trusted NPCs usually accept reasonable trades; hostile or mismatched demands may be declined with a counter-hint. Respond strictly in JSON.',
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              accepted: { type: 'boolean' },
              npcDialogue: { type: 'string' },
              receiveItemId: { type: 'string' },
              receiveItemName: { type: 'string' },
              receiveItemDescription: { type: 'string' },
              trustDelta: { type: 'integer' },
            },
            required: [
              'accepted',
              'npcDialogue',
              'receiveItemId',
              'receiveItemName',
              'receiveItemDescription',
              'trustDelta',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The model returned an empty barter response.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({
        model: 'gemini-3.5-flash-lite',
        barter: parsed,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Low-latency crafting bench evaluation using gemini-3.5-flash-lite
  app.post('/api/ai/craft', async (req: Request, res: Response) => {
    try {
      const {
        storyTitle,
        sceneTitle,
        sceneProse,
        itemAName,
        itemADescription,
        itemBName,
        itemBDescription,
      } = req.body ?? {};

      if (typeof itemAName !== 'string' || !itemAName.trim() || typeof itemBName !== 'string' || !itemBName.trim()) {
        res.status(400).json({ error: 'Select two distinct items to combine on the bench.' });
        return;
      }

      const ai = getGeminiClient();
      const prompt = [
        `Story: ${storyTitle || 'Interactive Fiction'}`,
        `Current Scene: ${sceneTitle || 'Scene'}`,
        `Scene Context: ${sceneProse || ''}`,
        `Item 1: ${itemAName} — ${itemADescription || ''}`,
        `Item 2: ${itemBName} — ${itemBDescription || ''}`,
        '',
        'The player combines these two items on a crafting/analysis bench to uncover a clue, crafted tool, or hidden secret.',
        'Evaluate whether combining them yields a plausible, atmospheric discovery in this world.',
        'If plausible (discovered: true), invent a concise resulting item/insight (resultItemId in snake_case, resultItemName 2-4 words, resultItemDescription 1 sentence) and a 1-2 sentence secretDiscovery.',
        'Set consumeInputs to true only if physically merging/consuming both parts makes sense; keep false for inspection/cipher combinations.',
        'Respond strictly in JSON.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'You adjudicate interactive fiction item combinations on a crafting bench. Be imaginative yet grounded in the story genre. Respond strictly in JSON.',
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              discovered: { type: 'boolean' },
              resultItemId: { type: 'string' },
              resultItemName: { type: 'string' },
              resultItemDescription: { type: 'string' },
              secretDiscovery: { type: 'string' },
              consumeInputs: { type: 'boolean' },
            },
            required: [
              'discovered',
              'resultItemId',
              'resultItemName',
              'resultItemDescription',
              'secretDiscovery',
              'consumeInputs',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The model returned an empty crafting response.' });
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({
        model: 'gemini-3.5-flash-lite',
        craft: parsed,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Scene voiceover narration using gemini-3.8-flash-lite-tts (v1beta audioAi)
  app.post('/api/ai/narrate', async (req: Request, res: Response) => {
    try {
      const { text, sceneTitle, voice } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Scene text is required for narration.' });
        return;
      }

      const selectedVoice =
        typeof voice === 'string' && NARRATOR_VOICES.has(voice) ? voice : 'Charon';
      const audioAi = getAudioGeminiClient();
      const script = sceneTitle
        ? `${String(sceneTitle).trim()}.\n\n${text.trim()}`
        : text.trim();

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: script.slice(0, 3500),
            annotations: [
              {
                type: 'speech_metadata',
                style: 'Literary fiction narrator, calm pacing, atmospheric and clear diction',
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'en-US',
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      let audioData = interaction.output_audio?.data;
      let mimeType = interaction.output_audio?.mime_type || 'audio/wav';

      if (!audioData) {
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'audio' && block.data) {
                audioData = block.data;
                mimeType = block.mime_type || 'audio/wav';
                break;
              }
            }
          }
          if (audioData) break;
        }
      }

      if (!audioData) {
        res.status(502).json({ error: 'Narration completed without returning audio data.' });
        return;
      }

      res.json({
        audioBase64: audioData,
        mimeType,
        voice: selectedVoice,
        model: 'gemini-3.8-flash-lite-tts',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Full multi-scene branching story world generator using gemini-helium
  app.post('/api/ai/generate-world', async (req: Request, res: Response) => {
    try {
      const { prompt, genre } = req.body ?? {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Please describe the story premise or world to generate.' });
        return;
      }

      const ai = getGeminiClient();
      const generationPrompt = [
        `World Concept / Premise Prompt: ${prompt.trim()}`,
        typeof genre === 'string' && genre.trim() ? `Preferred Genre: ${genre.trim()}` : '',
        '',
        'Generate a complete, cohesive, playable branching interactive fiction story world.',
        'Include:',
        '- 1 evocative title, genre, and 1-sentence premise.',
        '- 2 or 3 distinct starting inventory items (snake_case ids, concise descriptions).',
        '- 2 or 3 named NPC characters with roles, starting trust scores (-2 to +2), and initial notes.',
        '- 4 or 5 interconnected scenes (node_1 is the opening scene at chapterNumber 1, branching into node_2, node_3, node_4, and optional node_5).',
        '- Each scene must have vivid 2-paragraph prose (90-140 words), an editorial imagePrompt, and 2 or 3 choices.',
        '- Link choices cleanly to targetNodeId (using exact node ids like "node_2", "node_3") or empty string "" for open-ended AI exploration branches.',
        '- Include 1 or 2 meaningful item-gated choices (requiresItemId) or item/relationship rewards.',
        '- Include 1 or 2 NPC tradeOffers and 1 or 2 craftingRecipes combining two starting inventory item ids to discover a secret item.',
        '- Include 3 initialCodexEntries covering at least one faction, one historical event, and one key world term.',
        'Respond strictly in JSON.',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: generationPrompt,
        system_instruction:
          'You are an interactive fiction architect. Build coherent, replayable multi-scene story worlds with meaningful branching, puzzles, crafting secrets, and character dynamics. Respond strictly in JSON.',
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              genre: { type: 'string' },
              premise: { type: 'string' },
              initialInventory: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['id', 'name', 'description'],
                },
              },
              initialCharacters: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    name: { type: 'string' },
                    role: { type: 'string' },
                    score: { type: 'integer' },
                    latestNote: { type: 'string' },
                  },
                  required: ['id', 'name', 'role', 'score', 'latestNote'],
                },
              },
              scenes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    chapterNumber: { type: 'integer' },
                    title: { type: 'string' },
                    location: { type: 'string' },
                    prose: { type: 'string' },
                    imagePrompt: { type: 'string' },
                    parentId: { type: 'string' },
                    choices: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          id: { type: 'string' },
                          label: { type: 'string' },
                          targetNodeId: { type: 'string' },
                          consequenceHint: { type: 'string' },
                          requiresItemId: { type: 'string' },
                          addItemId: { type: 'string' },
                          addItemName: { type: 'string' },
                          addItemDescription: { type: 'string' },
                          relationshipCharacterId: { type: 'string' },
                          relationshipDelta: { type: 'integer' },
                          relationshipNote: { type: 'string' },
                        },
                        required: ['id', 'label', 'targetNodeId', 'consequenceHint'],
                      },
                    },
                  },
                  required: ['id', 'chapterNumber', 'title', 'location', 'prose', 'imagePrompt', 'choices'],
                },
              },
              tradeOffers: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    npcId: { type: 'string' },
                    npcName: { type: 'string' },
                    dialogueLine: { type: 'string' },
                    giveItemId: { type: 'string' },
                    giveItemName: { type: 'string' },
                    receiveItemId: { type: 'string' },
                    receiveItemName: { type: 'string' },
                    receiveItemDescription: { type: 'string' },
                    trustDeltaOnTrade: { type: 'integer' },
                  },
                  required: [
                    'id',
                    'npcId',
                    'npcName',
                    'dialogueLine',
                    'giveItemId',
                    'giveItemName',
                    'receiveItemId',
                    'receiveItemName',
                    'receiveItemDescription',
                  ],
                },
              },
              craftingRecipes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    itemAId: { type: 'string' },
                    itemBId: { type: 'string' },
                    resultItemId: { type: 'string' },
                    resultItemName: { type: 'string' },
                    resultItemDescription: { type: 'string' },
                    secretText: { type: 'string' },
                  },
                  required: [
                    'id',
                    'itemAId',
                    'itemBId',
                    'resultItemId',
                    'resultItemName',
                    'resultItemDescription',
                    'secretText',
                  ],
                },
              },
              initialCodexEntries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string' },
                    title: { type: 'string' },
                    category: { type: 'string', enum: ['faction', 'history', 'terminology'] },
                    summary: { type: 'string' },
                  },
                  required: ['id', 'title', 'category', 'summary'],
                },
              },
            },
            required: [
              'title',
              'genre',
              'premise',
              'initialInventory',
              'initialCharacters',
              'scenes',
              'tradeOffers',
              'craftingRecipes',
              'initialCodexEntries',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'The model returned an empty world generation response.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        title?: string;
        genre?: string;
        premise?: string;
        initialInventory?: Array<{ id: string; name: string; description: string }>;
        initialCharacters?: Array<{
          id: string;
          name: string;
          role: string;
          score: number;
          latestNote: string;
        }>;
        scenes?: Array<{
          id: string;
          chapterNumber: number;
          title: string;
          location: string;
          prose: string;
          imagePrompt: string;
          parentId?: string;
          choices: Array<{
            id: string;
            label: string;
            targetNodeId: string;
            consequenceHint: string;
            requiresItemId?: string;
            addItemId?: string;
            addItemName?: string;
            addItemDescription?: string;
            relationshipCharacterId?: string;
            relationshipDelta?: number;
            relationshipNote?: string;
          }>;
        }>;
        tradeOffers?: Array<{
          id: string;
          npcId: string;
          npcName: string;
          dialogueLine: string;
          giveItemId: string;
          giveItemName: string;
          receiveItemId: string;
          receiveItemName: string;
          receiveItemDescription: string;
          trustDeltaOnTrade?: number;
        }>;
        craftingRecipes?: Array<{
          id: string;
          itemAId: string;
          itemBId: string;
          resultItemId: string;
          resultItemName: string;
          resultItemDescription: string;
          secretText: string;
        }>;
        initialCodexEntries?: Array<{
          id: string;
          title: string;
          category: 'faction' | 'history' | 'terminology';
          summary: string;
        }>;
      };

      const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
      if (rawScenes.length === 0) {
        res.status(502).json({ error: 'Generated world did not contain any scenes.' });
        return;
      }

      const worldId = `ai_world_${Date.now()}`;
      const validNodeIds = new Set(rawScenes.map((s, idx) => s.id?.trim() || `node_${idx + 1}`));
      const startNodeId = rawScenes[0].id?.trim() || 'node_1';

      const nodes: Record<string, unknown> = {};
      rawScenes.forEach((scene, idx) => {
        const nodeId = scene.id?.trim() || `node_${idx + 1}`;
        const parentId =
          idx === 0
            ? undefined
            : scene.parentId && validNodeIds.has(scene.parentId.trim()) && scene.parentId.trim() !== nodeId
            ? scene.parentId.trim()
            : startNodeId;

        const normalizedChoices = (scene.choices ?? []).slice(0, 4).map((ch, cIdx) => {
          const rawTarget = ch.targetNodeId?.trim();
          const targetNodeId =
            rawTarget && validNodeIds.has(rawTarget) && rawTarget !== nodeId ? rawTarget : null;
          return {
            id: ch.id?.trim() || `${nodeId}_choice_${cIdx + 1}`,
            label: ch.label?.trim() || 'Continue onward',
            targetNodeId,
            consequenceHint: ch.consequenceHint?.trim() || 'Branch onward',
            ...(ch.requiresItemId?.trim() ? { requiresItemId: ch.requiresItemId.trim() } : {}),
            ...(ch.addItemId?.trim() && ch.addItemName?.trim()
              ? {
                  addItems: [
                    {
                      id: ch.addItemId.trim(),
                      name: ch.addItemName.trim(),
                      description: ch.addItemDescription?.trim() || 'Found during exploration.',
                      quantity: 1,
                    },
                  ],
                }
              : {}),
            ...(ch.relationshipCharacterId?.trim() &&
            typeof ch.relationshipDelta === 'number' &&
            ch.relationshipDelta !== 0
              ? {
                  relationshipChanges: [
                    {
                      characterId: ch.relationshipCharacterId.trim(),
                      delta: ch.relationshipDelta,
                      note: ch.relationshipNote?.trim() || 'Shifted after your choice.',
                    },
                  ],
                }
              : {}),
          };
        });

        nodes[nodeId] = {
          id: nodeId,
          chapterNumber:
            typeof scene.chapterNumber === 'number' && scene.chapterNumber > 0
              ? scene.chapterNumber
              : idx + 1,
          title: scene.title?.trim() || `Scene ${idx + 1}`,
          location: scene.location?.trim() || 'Uncharted Wing',
          prose: scene.prose?.trim() || 'The path unfolds ahead.',
          imageUrl: null,
          imagePrompt:
            scene.imagePrompt?.trim() || `${scene.title || 'Scene'} at ${scene.location || 'location'}`,
          ...(parentId ? { parentId } : {}),
          isAiGenerated: true,
          choices: normalizedChoices,
        };
      });

      const initialInventory = (parsed.initialInventory ?? [])
        .filter((i) => i.id?.trim() && i.name?.trim())
        .slice(0, 4)
        .map((i) => ({
          id: i.id.trim(),
          name: i.name.trim(),
          description: i.description?.trim() || 'Starting equipment.',
          quantity: 1,
          originScene: 'Opening Kit',
        }));

      const initialCharacters = (parsed.initialCharacters ?? [])
        .filter((c) => c.id?.trim() && c.name?.trim())
        .slice(0, 4)
        .map((c) => {
          const score = Math.max(-5, Math.min(5, Number(c.score) || 0));
          return {
            id: c.id.trim(),
            name: c.name.trim(),
            role: c.role?.trim() || 'Key Contact',
            score,
            statusLabel: deriveServerTrustLabel(score),
            latestNote: c.latestNote?.trim() || 'Watching your first move.',
          };
        });

      const tradeOffers = (parsed.tradeOffers ?? [])
        .filter((t) => t.npcId?.trim() && t.giveItemId?.trim() && t.receiveItemName?.trim())
        .slice(0, 2)
        .map((t, idx) => ({
          id: t.id?.trim() || `${worldId}_trade_${idx + 1}`,
          npcId: t.npcId.trim(),
          npcName: t.npcName?.trim() || t.npcId.trim(),
          dialogueLine: t.dialogueLine?.trim() || 'Let us make an exchange.',
          giveItemId: t.giveItemId.trim(),
          giveItemName: t.giveItemName?.trim() || t.giveItemId.trim(),
          giveQuantity: 1,
          receiveItem: {
            id: t.receiveItemId?.trim() || `trade_item_${idx + 1}`,
            name: t.receiveItemName.trim(),
            description: t.receiveItemDescription?.trim() || 'Acquired via trade.',
            quantity: 1,
          },
          trustDeltaOnTrade: typeof t.trustDeltaOnTrade === 'number' ? t.trustDeltaOnTrade : 1,
          repeatable: false,
        }));

      const craftingRecipes = (parsed.craftingRecipes ?? [])
        .filter(
          (r) =>
            r.itemAId?.trim() &&
            r.itemBId?.trim() &&
            r.itemAId.trim() !== r.itemBId.trim() &&
            r.resultItemName?.trim()
        )
        .slice(0, 2)
        .map((r, idx) => ({
          id: r.id?.trim() || `${worldId}_recipe_${idx + 1}`,
          ingredientIds: [r.itemAId.trim(), r.itemBId.trim()] as [string, string],
          resultItem: {
            id: r.resultItemId?.trim() || `secret_item_${idx + 1}`,
            name: r.resultItemName.trim(),
            description: r.resultItemDescription?.trim() || 'Uncovered on the crafting bench.',
            quantity: 1,
          },
          secretText: r.secretText?.trim() || 'Combining these items exposes a hidden clue.',
        }));

      const initialCodexEntries = (parsed.initialCodexEntries ?? [])
        .filter((e) => e.title?.trim() && e.summary?.trim())
        .slice(0, 6)
        .map((e, idx) => ({
          id: e.id?.trim() || `${worldId}_codex_${idx + 1}`,
          title: e.title.trim(),
          category:
            e.category === 'faction' || e.category === 'history' || e.category === 'terminology'
              ? e.category
              : 'terminology',
          summary: e.summary.trim(),
        }));

      const world = {
        id: worldId,
        title: parsed.title?.trim() || 'Generated Chronicle',
        author: 'Gemini Studio Architect',
        genre: parsed.genre?.trim() || genre?.trim() || 'Interactive Fiction',
        premise: parsed.premise?.trim() || prompt.trim(),
        startNodeId,
        initialInventory,
        initialCharacters,
        nodes,
        ...(initialCodexEntries.length > 0 ? { initialCodexEntries } : {}),
        ...(tradeOffers.length > 0 ? { tradeOffers } : {}),
        ...(craftingRecipes.length > 0 ? { craftingRecipes } : {}),
      };

      res.json({
        model: 'gemini-helium',
        world,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Revise existing scene prose in place based on Co-Author feedback
  app.post('/api/ai/revise', async (req: Request, res: Response) => {
    try {
      const {
        storyTitle,
        sceneTitle,
        currentProse,
        direction,
        model,
      } = req.body ?? {};

      if (typeof currentProse !== 'string' || !currentProse.trim()) {
        res.status(400).json({ error: 'Current scene prose is required.' });
        return;
      }
      if (typeof direction !== 'string' || !direction.trim()) {
        res.status(400).json({ error: 'Revision direction is required.' });
        return;
      }

      const selectedModel =
        typeof model === 'string' && CHAT_MODELS.has(model)
          ? model
          : 'gemini-3.5-flash-lite';

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: selectedModel,
        input: [
          `Story: ${storyTitle || 'Interactive Fiction'}`,
          `Scene: ${sceneTitle || 'Scene'}`,
          `Current Prose:\n${currentProse}`,
          '',
          `Apply this Co-Author direction to rewrite the scene prose in place:\n${direction.trim()}`,
          '',
          'Return ONLY the revised scene prose (2 paragraphs, literary tone, 90-160 words). Do not include commentary or markdown headings.',
        ].join('\n'),
        system_instruction:
          'You are a literary interactive-fiction editor. Output only the polished revised scene prose.',
        store: false,
      });

      const revisedProse = interaction.output_text?.trim();
      if (!revisedProse) {
        res.status(502).json({ error: 'Model returned empty revised prose.' });
        return;
      }

      res.json({ revisedProse, model: selectedModel });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // High-quality scene illustration using gemini-nano-banana-3 (1K, 2K, 4K)
  app.post('/api/ai/illustrate', async (req: Request, res: Response) => {
    try {
      const { prompt, sceneTitle, imageSize } = req.body ?? {};
      const selectedSize = typeof imageSize === 'string' && IMAGE_SIZES.has(imageSize) ? imageSize : '1K';

      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Scene visual prompt is required to generate an illustration.' });
        return;
      }

      const ai = getGeminiClient();
      const fullPrompt = `${prompt.trim()}. Editorial literary book illustration style, atmospheric lighting, rich architectural and environmental detail, no text, no watermarks, no borders. Scene: ${sceneTitle || ''}.`;

      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-3',
        input: fullPrompt,
        response_format: {
          type: 'image',
          aspect_ratio: '16:9',
          image_size: selectedSize as '1K' | '2K' | '4K',
        },
        store: false,
      });

      let imgData = interaction.output_image?.data;
      let mimeType = interaction.output_image?.mime_type || 'image/png';

      if (!imgData) {
        for (const step of interaction.steps ?? []) {
          if (step.type === 'model_output') {
            for (const block of step.content ?? []) {
              if (block.type === 'image' && block.data) {
                imgData = block.data;
                mimeType = block.mime_type || 'image/png';
                break;
              }
            }
          }
          if (imgData) break;
        }
      }

      if (!imgData) {
        res.status(502).json({ error: 'Image generation completed without returning image data.' });
        return;
      }

      res.json({
        imageUrl: `data:${mimeType};base64,${imgData}`,
        imageSize: selectedSize,
        model: 'gemini-nano-banana-3',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multi-turn story co-author chatbot with selectable role & Gemini model
  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const { messages, model, systemInstruction, storyContext, stream: useStream } = req.body ?? {};
      const selectedModel = typeof model === 'string' && CHAT_MODELS.has(model) ? model : 'gemini-helium';

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'At least one message is required.' });
        return;
      }

      const ai = getGeminiClient();

      const inputTurns = messages
        .filter((m: { role?: string; text?: string }) => typeof m?.text === 'string' && m.text.trim().length > 0)
        .map((m: { role?: string; text: string }) => ({
          type: m.role === 'model' ? ('model_output' as const) : ('user_input' as const),
          content: [{ type: 'text' as const, text: m.text }],
        }));

      if (inputTurns.length === 0) {
        res.status(400).json({ error: 'Message text cannot be empty.' });
        return;
      }

      const combinedSystemInstruction = [
        typeof systemInstruction === 'string' && systemInstruction.trim()
          ? systemInstruction.trim()
          : 'You are an expert interactive fiction co-author.',
        storyContext ? `\nActive Story Context:\n${storyContext}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      if (useStream) {
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        const interactionStream = await ai.interactions.create({
          model: selectedModel,
          input: inputTurns,
          system_instruction: combinedSystemInstruction,
          stream: true,
          store: false,
        });

        for await (const event of interactionStream) {
          if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
            res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
          }
        }

        res.write(`data: ${JSON.stringify({ done: true, model: selectedModel })}\n\n`);
        res.end();
        return;
      }

      const interaction = await ai.interactions.create({
        model: selectedModel,
        input: inputTurns,
        system_instruction: combinedSystemInstruction,
        store: false,
      });

      res.json({
        reply: interaction.output_text || '',
        model: selectedModel,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
        res.end();
      } else {
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio & Branch server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
