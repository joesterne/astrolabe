import type { StoryNode } from '../types/story';

export interface GraphNodePosition {
  node: StoryNode;
  x: number;
  y: number;
  depth: number;
}

export interface GraphEdge {
  id: string;
  fromId: string;
  toId: string;
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  pathD: string;
}

export interface GraphLayoutResult {
  nodes: GraphNodePosition[];
  edges: GraphEdge[];
  width: number;
  height: number;
}

export const NODE_CARD_WIDTH = 228;
export const NODE_CARD_HEIGHT = 112;
const COL_GAP = 84;
const ROW_GAP = 32;
const PADDING = 28;

export function layoutBranchGraph(
  nodeMap: Record<string, StoryNode>,
  startNodeId: string
): GraphLayoutResult {
  const allNodes = Object.values(nodeMap);
  if (allNodes.length === 0) {
    return { nodes: [], edges: [], width: 640, height: 320 };
  }

  // BFS from startNodeId to compute deterministic topological depth
  const depthMap = new Map<string, number>();
  const queue: string[] = [];
  if (nodeMap[startNodeId]) {
    depthMap.set(startNodeId, 0);
    queue.push(startNodeId);
  }

  while (queue.length > 0) {
    const id = queue.shift()!;
    const currentDepth = depthMap.get(id) ?? 0;
    const node = nodeMap[id];
    if (!node) continue;

    for (const choice of node.choices) {
      if (choice.targetNodeId && nodeMap[choice.targetNodeId] && !depthMap.has(choice.targetNodeId)) {
        depthMap.set(choice.targetNodeId, currentDepth + 1);
        queue.push(choice.targetNodeId);
      }
    }
  }

  // Fallback depth for disconnected/orphan nodes based on chapterNumber
  for (const node of allNodes) {
    if (!depthMap.has(node.id)) {
      depthMap.set(node.id, Math.max(0, node.chapterNumber - 1));
    }
  }

  const columns = new Map<number, StoryNode[]>();
  let maxDepth = 0;
  for (const node of allNodes) {
    const d = depthMap.get(node.id) ?? 0;
    maxDepth = Math.max(maxDepth, d);
    const list = columns.get(d) ?? [];
    list.push(node);
    columns.set(d, list);
  }

  // Sort nodes inside each column stably by chapterNumber then title
  for (const [d, list] of columns.entries()) {
    list.sort((a, b) => a.chapterNumber - b.chapterNumber || a.title.localeCompare(b.title));
    columns.set(d, list);
  }

  let maxRows = 1;
  for (const list of columns.values()) {
    maxRows = Math.max(maxRows, list.length);
  }

  const totalHeight = Math.max(
    360,
    PADDING * 2 + maxRows * NODE_CARD_HEIGHT + (maxRows - 1) * ROW_GAP
  );
  const totalWidth = Math.max(
    680,
    PADDING * 2 + (maxDepth + 1) * NODE_CARD_WIDTH + maxDepth * COL_GAP
  );

  const posById = new Map<string, GraphNodePosition>();
  const positionedNodes: GraphNodePosition[] = [];

  for (let d = 0; d <= maxDepth; d++) {
    const list = columns.get(d) ?? [];
    const colHeight = list.length * NODE_CARD_HEIGHT + Math.max(0, list.length - 1) * ROW_GAP;
    const startY = Math.max(PADDING, (totalHeight - colHeight) / 2);
    const x = PADDING + d * (NODE_CARD_WIDTH + COL_GAP);

    list.forEach((node, idx) => {
      const y = startY + idx * (NODE_CARD_HEIGHT + ROW_GAP);
      const item: GraphNodePosition = { node, x, y, depth: d };
      posById.set(node.id, item);
      positionedNodes.push(item);
    });
  }

  const edges: GraphEdge[] = [];
  for (const sourcePos of positionedNodes) {
    for (const choice of sourcePos.node.choices) {
      if (!choice.targetNodeId) continue;
      const targetPos = posById.get(choice.targetNodeId);
      if (!targetPos) continue;

      const x1 = sourcePos.x + NODE_CARD_WIDTH;
      const y1 = sourcePos.y + NODE_CARD_HEIGHT / 2;
      const x2 = targetPos.x;
      const y2 = targetPos.y + NODE_CARD_HEIGHT / 2;
      const dx = Math.max(40, Math.abs(x2 - x1) * 0.5);

      const pathD =
        x2 >= x1
          ? `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
          : `M ${x1} ${y1} C ${x1 + 50} ${y1 - 60}, ${x2 - 50} ${y2 - 60}, ${x2} ${y2}`;

      edges.push({
        id: `${sourcePos.node.id}_${choice.id}_${targetPos.node.id}`,
        fromId: sourcePos.node.id,
        toId: targetPos.node.id,
        label: choice.label,
        x1,
        y1,
        x2,
        y2,
        pathD,
      });
    }
  }

  return {
    nodes: positionedNodes,
    edges,
    width: totalWidth,
    height: totalHeight,
  };
}
