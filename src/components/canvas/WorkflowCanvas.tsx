import { useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  useReactFlow,
  addEdge,
  type Node,
  type Edge,
  type Connection,
  type OnConnect,
  BackgroundVariant,
} from '@xyflow/react';

/* Xyflow base styles */
import '@xyflow/react/dist/style.css';

import { nodeTypes } from '../../nodes';
import { getNodeDefinition } from '../../nodes/registry';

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

/* ---- Initial state for testing ---- */
const initialNodes: Node[] = [
  {
    id: 'node-1',
    type: 'text-input',
    position: { x: 100, y: 100 },
    data: { value: 'A beautiful futuristic city, cyberpunk, neon lights, 8k resolution' },
  },
  {
    id: 'node-2',
    type: 'image-generator',
    position: { x: 500, y: 100 },
    data: { status: 'idle' },
  },
];
const initialEdges: Edge[] = [];

export function WorkflowCanvas() {
  const [nodes, , onNodesChange] = useNodesState(initialNodes);
  const [edges, , onEdgesChange] = useEdgesState(initialEdges);
  const { fitView, setEdges } = useReactFlow();

  const onConnect: OnConnect = useCallback(
    (connection) => setEdges((eds) => addEdge(connection, eds)),
    [setEdges]
  );

  /* ---- Connection Validation ---- */
  const isValidConnection = useCallback((connection: Edge | Connection) => {
    if (connection.source === connection.target) return false;

    const sourceNode = nodes.find((n) => n.id === connection.source);
    const targetNode = nodes.find((n) => n.id === connection.target);
    
    if (!sourceNode || !targetNode) return false;

    const sourceDef = getNodeDefinition(sourceNode.type!);
    const targetDef = getNodeDefinition(targetNode.type!);
    
    if (!sourceDef || !targetDef) return false;

    const sourcePort = sourceDef.outputs.find((p) => p.id === connection.sourceHandle);
    const targetPort = targetDef.inputs.find((p) => p.id === connection.targetHandle);

    if (!sourcePort || !targetPort) return false;

    // Type checking: 'any' accepts anything, otherwise types must match
    if (targetPort.type === 'any' || sourcePort.type === 'any') return true;
    return sourcePort.type === targetPort.type;
  }, [nodes]);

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
        isValidConnection={isValidConnection}
        nodeTypes={nodeTypes}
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
