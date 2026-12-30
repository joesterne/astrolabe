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
