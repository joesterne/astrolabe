import { getMergedNodes } from '../engine/storyEngine';
import type { StorySessionState, StoryWorld } from '../types/story';

export interface ExportedStoryPackage {
  format: 'folio-and-branch-v1';
  exportedAt: string;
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
  const pkg: ExportedStoryPackage = {
    format: 'folio-and-branch-v1',
    exportedAt: new Date().toISOString(),
    world: mergedWorld,
  };
  return JSON.stringify(pkg, null, 2);
}

export function exportStoryToMarkdown(
  world: StoryWorld,
  session: StorySessionState
): string {
  const mergedWorld = buildMergedWorldForExport(world, session);
  const nodes = Object.values(mergedWorld.nodes).sort(
    (a, b) => a.chapterNumber - b.chapterNumber || a.title.localeCompare(b.title)
  );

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

  return {
    ...candidate,
    id: `imported_${Date.now()}_${candidate.id.replace(/[^a-z0-9_-]/gi, '')}`.slice(0, 48),
  };
}
