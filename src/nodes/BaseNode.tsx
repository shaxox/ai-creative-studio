import type { ReactNode } from 'react';
import { Handle, Position } from '@xyflow/react';
import { getNodeDefinition } from './registry';
import './BaseNode.css';

interface BaseNodeProps {
  type: string;
  selected?: boolean;
  children: ReactNode;
}

export function BaseNode({ type, selected, children }: BaseNodeProps) {
  const definition = getNodeDefinition(type);
  
  if (!definition) {
    return <div className="base-node base-node--error">Unknown Node</div>;
  }

  const hasInputs = definition.inputs.length > 0;
  const hasOutputs = definition.outputs.length > 0;

  return (
    <div className={`base-node ${selected ? 'base-node--selected' : ''}`}>
      {/* Node Header */}
      <div 
        className="base-node__header" 
        style={{ borderTopColor: definition.color }}
      >
        <span 
          className="base-node__dot" 
          style={{ backgroundColor: definition.color }} 
        />
        <span className="base-node__title">{definition.label}</span>
      </div>

      {/* Port Rows (inputs on left, outputs on right) */}
      {(hasInputs || hasOutputs) && (
        <div className="base-node__ports">
          <div className="base-node__ports-col">
            {definition.inputs.map((input) => (
              <div key={input.id} className="base-node__port-row">
                <Handle
                  type="target"
                  position={Position.Left}
                  id={input.id}
                  className={`port-handle port-handle--${input.type}`}
                />
                <span className="port-label port-label--input">{input.name}</span>
              </div>
            ))}
          </div>
          <div className="base-node__ports-col base-node__ports-col--right">
            {definition.outputs.map((output) => (
              <div key={output.id} className="base-node__port-row base-node__port-row--right">
                <span className="port-label port-label--output">{output.name}</span>
                <Handle
                  type="source"
                  position={Position.Right}
                  id={output.id}
                  className={`port-handle port-handle--${output.type}`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Node Body */}
      <div className="base-node__body">
        {children}
      </div>
    </div>
  );
}
