import { getMergedNodes, getResolvedCodexEntries } from '../engine/storyEngine';
import type { CodexCategory, CodexEntry, StorySessionState, StoryWorld } from '../types/story';

export interface ExportedStoryPackage {
  format: 'folio-and-branch-v1';
  exportedAt: string;
  codexEntries?: CodexEntry[];
  world: StoryWorld;
}

export function buildMergedWorldForExport(
  world: StoryWorld,
  session: StorySessionState
): StoryWorld {
  const mergedNodes = getMergedNodes(world, session);
  return {
    ...world,
    nodes: mergedNodes,
  };
}

export function exportStoryToJson(
  world: StoryWorld,
  session: StorySessionState
): string {
  const mergedWorld = buildMergedWorldForExport(world, session);
  const codexEntries = getResolvedCodexEntries(world, session);
  const pkg: ExportedStoryPackage = {
    format: 'folio-and-branch-v1',
    exportedAt: new Date().toISOString(),
    codexEntries,
    world: mergedWorld,
  };
  return JSON.stringify(pkg, null, 2);
}

const CODEX_SECTION_ORDER: Array<{ category: CodexCategory; heading: string }> = [
  { category: 'faction', heading: 'Factions' },
  { category: 'history', heading: 'History' },
  { category: 'terminology', heading: 'Terminology' },
];

export function exportStoryToMarkdown(
  world: StoryWorld,
  session: StorySessionState
): string {
  const mergedWorld = buildMergedWorldForExport(world, session);
  const codexEntries = getResolvedCodexEntries(world, session);
  const nodes = Object.values(mergedWorld.nodes).sort(
    (a, b) => a.chapterNumber - b.chapterNumber || a.title.localeCompare(b.title)
  );

  const codexLines: string[] = [`## Lore Codex`];
  if (codexEntries.length === 0) {
    codexLines.push('- None');
  } else {
    for (const { category, heading } of CODEX_SECTION_ORDER) {
      const matching = codexEntries.filter((e) => e.category === category);
      if (matching.length === 0) continue;
      codexLines.push('');
      codexLines.push(`### ${heading}`);
      for (const entry of matching) {
        const originParts = [
          entry.source === 'player' ? 'Player Entry' : 'Discovered',
          ...(entry.discoveredIn ? [entry.discoveredIn] : []),
        ];
        codexLines.push(
          `- **${entry.title}** *(${originParts.join(' · ')})*: ${entry.summary}`
        );
      }
    }
  }

  const lines: string[] = [
    `# ${mergedWorld.title}`,
    ``,
    `**Genre:** ${mergedWorld.genre} | **Author:** ${mergedWorld.author}`,
    ``,
    `> ${mergedWorld.premise}`,
    ``,
    `## Starting Inventory`,
    ...(mergedWorld.initialInventory.length > 0
      ? mergedWorld.initialInventory.map(
          (item) => `- **${item.name}** (x${item.quantity}): ${item.description}`
        )
      : ['- None']),
    ``,
    `## Cast & Initial Trust`,
    ...(mergedWorld.initialCharacters.length > 0
      ? mergedWorld.initialCharacters.map(
          (char) => `- **${char.name}** (${char.role}) — ${char.score} (${char.statusLabel})`
        )
      : ['- None']),
    ``,
    ...codexLines,
    ``,
    `---`,
    ``,
  ];

  for (const node of nodes) {
    lines.push(`## Scene ${String(node.chapterNumber).padStart(2, '0')}: ${node.title}`);
    lines.push(`*Location: ${node.location}*`);
    lines.push('');
    lines.push(node.prose);
    lines.push('');
    if (node.choices.length > 0) {
      lines.push('**Choices:**');
      for (const ch of node.choices) {
        const targetTitle = ch.targetNodeId
          ? mergedWorld.nodes[ch.targetNodeId]?.title || ch.targetNodeId
          : 'AI Continuation';
        const reqs: string[] = [];
        if (ch.requiresItemId) reqs.push(`Item: ${ch.requiresItemId}`);
        if (ch.requiresCharacterId && typeof ch.minTrust === 'number') {
          reqs.push(`${ch.requiresCharacterId} >= ${ch.minTrust}`);
        }
        const reqText = reqs.length > 0 ? ` [${reqs.join(', ')}]` : '';
        lines.push(`- ${ch.label} -> *${targetTitle}*${reqText}`);
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export function parseImportedStoryJson(rawJson: string): StoryWorld {
  const parsed = JSON.parse(rawJson) as Partial<ExportedStoryPackage> & Partial<StoryWorld>;
  const candidate = parsed.format === 'folio-and-branch-v1' && parsed.world
    ? parsed.world
    : (parsed as StoryWorld);

  if (
    !candidate ||
    typeof candidate.title !== 'string' ||
    !candidate.startNodeId ||
    !candidate.nodes ||
    !candidate.nodes[candidate.startNodeId]
  ) {
    throw new Error('Invalid Folio & Branch JSON file: missing title, startNodeId, or nodes.');
  }

  const exportedCodexSeeds = Array.isArray(parsed.codexEntries)
    ? parsed.codexEntries
        .filter((e) => e?.title?.trim() && e?.summary?.trim())
        .map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category,
          summary: e.summary,
          ...(e.discoveredIn ? { discoveredIn: e.discoveredIn } : {}),
        }))
    : undefined;

  return {
    ...candidate,
    ...(exportedCodexSeeds && exportedCodexSeeds.length > 0
      ? { initialCodexEntries: exportedCodexSeeds }
      : {}),
    id: `imported_${Date.now()}_${candidate.id.replace(/[^a-z0-9_-]/gi, '')}`.slice(0, 48),
  };
}
