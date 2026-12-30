# Folio & Branch

A branching interactive fiction studio with low-latency AI scene continuation, live inventory, crafting, NPC trading, character relationship tracking, investigative scratchpad notes, visual branch mapping, and high-resolution illustrated scene cards.

---

## Features

### Interactive Scene Playback & Fast AI Branching
- **Curated & Improvised Paths**: Choose authored story branches (including item-gated and trust-gated options) or type custom actions to generate new scenes via `gemini-3.5-flash-lite`.
- **Illustrated Scene Cards & Voiceover Narration**: Generate 16:9 editorial illustrations in `1K`, `2K`, or `4K` resolution with `gemini-nano-banana-3` (cached in IndexedDB), and listen to any scene read aloud via `gemini-3.8-flash-lite-tts` with selectable narrator voices (`Charon`, `Kore`, `Fenrir`, `Puck`, `Zephyr`).
- **Snapshot Rewind**: Every choice, branch, trade, and crafting discovery records a state snapshot so you can rewind from the Decision Log or Branch Map (`Rewind Snapshot`) to restore exact inventory, trust scores, and secrets.
- **In-Place Scene & Choice Editing**: Edit any scene's title, location, prose, visual prompt, or choices directly on the active scene card or inside the Branch Map.

### Live Sidebar (`Live State`, `Scratchpad`, `Co-Author`)
- **Inventory & Crafting Bench**: Track carried items and their origins, and combine two items on the **Crafting Bench** to uncover preset secrets or dynamically evaluated discoveries (`gemini-3.5-flash-lite`). Discovered secrets automatically add a clue to your Scratchpad and record an entry in the Decision Log.
- **Dialogue Trades & Barter**: Complete trust-gated and item-gated preset NPC exchanges or propose open-ended custom barters evaluated in-character by Gemini.
- **Character Relationships & Decision Log**: Monitor trust scores (`Hostile` to `Trusted`) with character portraits, relationship notes, and a chronological trail of steps with one-click **Rewind** support.
- **Scratchpad**: Capture categorized **Clues** and **Theories** linked to the current scene, mark leads resolved, and keep freeform margin notes persisted per story.
- **Co-Author Chat**: Collaborate with selectable roles (*Story Lorekeeper*, *Plot Architect*, *Dialogue Coach*, *Scene Director*) and models (`gemini-3.5-flash-lite`, `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`). Turn any reply into a playable branch, revise the current scene's prose in place (with undo), or send a prompt straight to the scene illustrator.

### Branch Map & Story Library
- **Interactive Branch Map**: Inspect the full topological story graph, jump between nodes, rewind to saved scene snapshots, inspect/edit scenes inline, create linked child scenes, or delete custom branches.
- **AI Multi-Scene World Architect & Story Library**: Generate a complete 4–5 scene branching story world (with cast, starting items, trades, and crafting recipes) from a single prompt using `gemini-helium`, create worlds manually, export full stories as **JSON** or **Markdown**, and import exported JSON files.

---

## Built-in Stories

1. **The Clockwork Observatory** (*Clockwork Mystery* by E. Hawthorne) — Restore the Royal Astrolabe high above fog-bound Veridia before the eclipse closes.
2. **Signal at Meridian Nine** (*Abyssal Sci-Fi*) — Investigate a recurring acoustic ping rising from a deep-ocean trench station.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend**: Express (`server.ts`) with Vite dev middleware
- **AI**: `@google/genai` (Interactions API with `gemini-3.5-flash-lite`, `gemini-helium`, `gemini-4-neon`, `gemini-4-carbon`, and `gemini-nano-banana-3`)
- **Persistence**: `localStorage` for story worlds, sessions, inventory, relationships, scratchpad notes, and chat history; IndexedDB for `1K`/`2K`/`4K` scene illustrations

---

## Getting Started

### Prerequisites
- Node.js 20+
- A Gemini API key (`GEMINI_API_KEY`)

### Environment Variables
Copy `.env.example` to `.env` and configure your key:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
```

### Install & Run Locally

```bash
npm install
npm run dev
```

The Express + Vite application runs on `http://localhost:3000`.

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite development server on port `3000` |
| `npm run build` | Build the production frontend bundle into `dist/` |
| `npm run start` | Run the server via `tsx server.ts` |
| `npm run lint` | Run TypeScript typechecking (`tsc --noEmit`) |
| `npx tsx --test src/engine/storyEngine.test.ts` | Run the Node unit test suite for engine, graph layout, trades, crafting, scratchpad, and export logic |

---

## Server API Endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /api/health` | Health check (`{ ok: true }`) |
| `POST /api/ai/continue` | Generate the next branching scene, choices, item/trust deltas, and optional trade offers |
| `POST /api/ai/barter` | Evaluate a custom NPC barter proposal in character |
| `POST /api/ai/craft` | Evaluate two combined inventory items for emergent crafting secrets |
| `POST /api/ai/narrate` | Generate WAV scene voiceover narration (`gemini-3.8-flash-lite-tts`, `v1beta`) |
| `POST /api/ai/generate-world` | Generate a multi-scene branching story world from a single prompt (`gemini-helium`) |
| `POST /api/ai/revise` | Rewrite existing scene prose in place from Co-Author feedback |
| `POST /api/ai/illustrate` | Generate a 16:9 scene illustration at `1K`, `2K`, or `4K` |
| `POST /api/ai/chat` | Multi-turn Co-Author chat (supports SSE streaming) |

---

## Project Structure

```text
├── server.ts                      # Express server & Gemini Interactions API routes
├── index.html                     # HTML entry point & metadata
├── src/
│   ├── App.tsx                    # Top-level state, persistence, and AI action handlers
│   ├── components/
│   │   ├── Header.tsx             # Navigation bar (Play Scene, Branch Map, Story Library)
│   │   ├── SceneCard.tsx          # Active scene prose, illustration controls, and choices
│   │   ├── LiveSidebar.tsx        # Live State (Inventory, Crafting Bench, Trades), Scratchpad, Co-Author
│   │   ├── ScratchpadPanel.tsx    # Clues, theories, and freeform margin notes
│   │   ├── BranchMapView.tsx      # Interactive SVG story graph & inline editor panel
│   │   ├── NodeInlineEditor.tsx   # Scene and choice editing form
│   │   └── StoryLibraryView.tsx   # Story switcher, creator, and JSON/Markdown import/export
│   ├── data/
│   │   └── stories.ts             # Built-in story worlds, recipes, trade offers, and assets
│   ├── engine/
│   │   ├── storyEngine.ts         # Pure state transitions (choices, crafting, barter, scratchpad)
│   │   ├── graphLayout.ts         # Topological SVG layout for the Branch Map
│   │   └── storyEngine.test.ts    # Unit tests (node:test)
│   ├── types/
│   │   └── story.ts               # Core TypeScript interfaces
│   └── utils/
│       ├── exportStory.ts         # JSON & Markdown exporters and JSON importer
│       └── imageStore.ts          # IndexedDB storage for scene illustrations
└── package.json
```
