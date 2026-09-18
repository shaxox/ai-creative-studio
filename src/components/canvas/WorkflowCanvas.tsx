import { useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
  type OnConnect,
  BackgroundVariant,
} from '@xyflow/react';

/* Xyflow base styles */
import '@xyflow/react/dist/style.css';

import {
  DEFAULT_VIEWPORT,
  DEFAULT_EDGE_OPTIONS,
  MIN_ZOOM,
  MAX_ZOOM,
  FIT_VIEW_OPTIONS,
  GRID_SIZE,
  GRID_COLOR,
  SNAP_GRID,
} from './canvasTheme';
import './WorkflowCanvas.css';

/* ---- Initial empty state ---- */
const initialNodes: Node[] = [];
const initialEdges: Edge[] = [];

export function WorkflowCanvas() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);
  const { fitView } = useReactFlow();

  const onConnect: OnConnect = useCallback((_connection) => {
    // Connection handling will be implemented in Phase 2 with typed ports
  }, []);

  /* ---- Keyboard shortcuts ---- */
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      // Ctrl+0 / Cmd+0 — fit view
      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        fitView(FIT_VIEW_OPTIONS);
      }
    },
    [fitView],
  );

  return (
    <div
      className="workflow-canvas"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        defaultViewport={DEFAULT_VIEWPORT}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        snapToGrid
        snapGrid={SNAP_GRID}
        fitView={false}
        selectionOnDrag
        panOnScroll={false}
        multiSelectionKeyCode="Shift"
        deleteKeyCode={['Backspace', 'Delete']}
        selectNodesOnDrag
        colorMode="dark"
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={GRID_SIZE}
          size={1}
          color={GRID_COLOR}
        />

        <Controls
          showInteractive={false}
          position="bottom-left"
          className="workflow-canvas__controls"
        />

        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          className="workflow-canvas__minimap"
          maskColor="rgba(0, 0, 0, 0.6)"
          nodeColor="rgba(108, 114, 255, 0.5)"
        />
      </ReactFlow>
    </div>
  );
}
