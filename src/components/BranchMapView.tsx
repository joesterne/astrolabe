import React, { useEffect, useState } from 'react';
import { Download, FileText, Play, RotateCcw } from 'lucide-react';
import {
  layoutBranchGraph,
  NODE_CARD_HEIGHT,
  NODE_CARD_WIDTH,
} from '../engine/graphLayout';
import { getMergedNodes, type NodeEditableFields } from '../engine/storyEngine';
import { NodeInlineEditor } from './NodeInlineEditor';
import type { StorySessionState, StoryWorld } from '../types/story';

interface BranchMapViewProps {
  world: StoryWorld;
  session: StorySessionState;
  onJumpToNode: (nodeId: string) => void;
  onRewindToNodeSnapshot: (nodeId: string) => void;
  onSaveNodeEdit: (nodeId: string, patch: NodeEditableFields) => void;
  onCreateChildNode: (
    parentNodeId: string,
    input: {
      choiceLabel: string;
      childTitle: string;
      childLocation: string;
      childProse: string;
    }
  ) => string;
  onDeleteNode: (nodeId: string) => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
}

export const BranchMapView: React.FC<BranchMapViewProps> = ({
  world,
  session,
  onJumpToNode,
  onRewindToNodeSnapshot,
  onSaveNodeEdit,
  onCreateChildNode,
  onDeleteNode,
  onExportJson,
  onExportMarkdown,
}) => {
  const merged = getMergedNodes(world, session);
  const allNodes = Object.values(merged);
  const [selectedNodeId, setSelectedNodeId] = useState<string>(session.currentNodeId);

  useEffect(() => {
    if (!merged[selectedNodeId]) {
      setSelectedNodeId(session.currentNodeId);
    }
  }, [merged, selectedNodeId, session.currentNodeId]);

  const layout = layoutBranchGraph(merged, world.startNodeId);
  const selectedNode = merged[selectedNodeId] ?? merged[session.currentNodeId];

  const handleSpawnAndSelect = (
    parentNodeId: string,
    input: {
      choiceLabel: string;
      childTitle: string;
      childLocation: string;
      childProse: string;
    }
  ) => {
    const newId = onCreateChildNode(parentNodeId, input);
    if (newId) {
      setSelectedNodeId(newId);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-zinc-200">
          <div>
            <div className="text-xs text-zinc-500 flex items-center gap-2">
              <span>{world.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {session.visitedNodeIds.length} of {allNodes.length} scenes explored
              </span>
            </div>
            <h1 className="mt-1 font-display text-2xl font-semibold text-zinc-950">
              Visual Branch Graph
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportMarkdown}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export Markdown</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-300 hover:border-zinc-400 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {/* Scrollable Node-Link SVG + HTML Graph Canvas */}
        <div
          data-testid="branch-graph-canvas"
          className="mt-5 overflow-x-auto bg-[#FAFAFA] border border-zinc-200 rounded-xl"
        >
          <div
            className="relative"
            style={{ width: `${layout.width}px`, height: `${layout.height}px` }}
          >
            <svg
              width={layout.width}
              height={layout.height}
              className="absolute inset-0 pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="edge-arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#A1A1AA" />
                </marker>
                <marker
                  id="edge-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#1D4ED8" />
                </marker>
              </defs>
              {layout.edges.map((edge) => {
                const isSelectedEdge =
                  edge.fromId === selectedNode?.id || edge.toId === selectedNode?.id;
                return (
                  <path
                    key={edge.id}
                    d={edge.pathD}
                    fill="none"
                    stroke={isSelectedEdge ? '#1D4ED8' : '#D4D4D8'}
                    strokeWidth={isSelectedEdge ? 2 : 1.5}
                    markerEnd={
                      isSelectedEdge ? 'url(#edge-arrow-active)' : 'url(#edge-arrow)'
                    }
                  />
                );
              })}
            </svg>

            {layout.nodes.map(({ node, x, y }) => {
              const isSelected = node.id === selectedNode?.id;
              const isCurrent = node.id === session.currentNodeId;
              const isVisited = session.visitedNodeIds.includes(node.id);

              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(node.id)}
                  style={{
                    left: `${x}px`,
                    top: `${y}px`,
                    width: `${NODE_CARD_WIDTH}px`,
                    height: `${NODE_CARD_HEIGHT}px`,
                  }}
                  aria-pressed={isSelected}
                  className={`absolute text-left p-3 rounded-xl border transition-colors flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                    isSelected
                      ? 'bg-white border-[#1D4ED8] ring-2 ring-[#1D4ED8]/15 shadow-sm'
                      : isCurrent
                      ? 'bg-blue-50/40 border-blue-300 hover:border-[#1D4ED8]'
                      : isVisited
                      ? 'bg-white border-zinc-300 hover:border-zinc-500'
                      : 'bg-zinc-50 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <span className="font-mono tabular-nums text-zinc-700">
                        Scene {String(node.chapterNumber).padStart(2, '0')}
                      </span>
                      <span className="truncate">
                        {isCurrent ? 'Active' : isVisited ? 'Visited' : 'Branch'}
                      </span>
                    </div>
                    <div className="mt-1 font-display text-sm font-semibold text-zinc-950 line-clamp-1">
                      {node.title}
                    </div>
                    <div className="text-[11px] text-zinc-500 line-clamp-1">
                      {node.location}
                    </div>
                  </div>

                  <div className="text-[11px] font-mono tabular-nums text-zinc-500 flex items-center justify-between">
                    <span>
                      {node.choices.length}{' '}
                      {node.choices.length === 1 ? 'choice' : 'choices'}
                    </span>
                    {node.isAiGenerated && (
                      <span className="text-[#1D4ED8] font-sans">AI</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Inline Selected Node Inspector & Editor */}
      {selectedNode && (
        <section
          aria-labelledby="selected-node-heading"
          className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-zinc-200">
            <div>
              <p className="text-xs text-zinc-500">
                Inline Node Editor · Scene{' '}
                {String(selectedNode.chapterNumber).padStart(2, '0')}
              </p>
              <h2
                id="selected-node-heading"
                className="mt-0.5 font-display text-xl font-semibold text-zinc-950"
              >
                {selectedNode.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(session.snapshotsByNodeId?.[selectedNode.id] ||
                selectedNode.id === world.startNodeId) && (
                <button
                  type="button"
                  onClick={() => onRewindToNodeSnapshot(selectedNode.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-800 bg-[#FAFAFA] hover:bg-zinc-100 border border-zinc-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rewind Snapshot</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onJumpToNode(selectedNode.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Play from This Scene</span>
              </button>
            </div>
          </div>

          <NodeInlineEditor
            node={selectedNode}
            allNodes={allNodes}
            inventory={session.inventory}
            characters={session.characters}
            isStartNode={selectedNode.id === world.startNodeId}
            onSave={onSaveNodeEdit}
            onCreateChildNode={handleSpawnAndSelect}
            onDeleteNode={(id) => {
              onDeleteNode(id);
              setSelectedNodeId(world.startNodeId);
            }}
          />
        </section>
      )}
    </div>
  );
};
