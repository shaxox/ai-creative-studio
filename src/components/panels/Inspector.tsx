import { useState } from 'react';
import { useOnSelectionChange, type Node } from '@xyflow/react';
import { ExecutionPanel } from './ExecutionPanel';
import './Inspector.css';

export function Inspector() {
  const [selectedNodes, setSelectedNodes] = useState<Node[]>([]);

  useOnSelectionChange({
    onChange: ({ nodes }) => {
      setSelectedNodes(nodes);
    },
  });

  const selectedNode = selectedNodes.length === 1 ? selectedNodes[0] : null;

  return (
    <aside className="inspector" aria-label="Node inspector">
      <div className="inspector__header">
        <h2 className="inspector__title">Inspector</h2>
      </div>

      <div className="inspector__body">
        {selectedNode ? (
          <div className="inspector__content">
            <h3 className="inspector__node-type">{selectedNode.type}</h3>
            <p className="inspector__node-id">ID: {selectedNode.id}</p>
            <div className="inspector__node-data">
              <pre>{JSON.stringify(selectedNode.data, null, 2)}</pre>
            </div>
          </div>
        ) : selectedNodes.length > 1 ? (
          <div className="inspector__empty-state">
            <p className="inspector__empty-title">Multiple Selection</p>
            <p className="inspector__empty-description">
              {selectedNodes.length} nodes selected.
            </p>
          </div>
        ) : (
          <div className="inspector__empty-state">
            <div className="inspector__empty-icon" aria-hidden="true">
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="6" y="6" width="28" height="28" rx="4" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                <circle cx="20" cy="20" r="3" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </div>
            <p className="inspector__empty-title">No Selection</p>
            <p className="inspector__empty-description">
              Select a node on the canvas to view and edit its properties.
            </p>
          </div>
        )}
      </div>

      <ExecutionPanel />
    </aside>
  );
}
