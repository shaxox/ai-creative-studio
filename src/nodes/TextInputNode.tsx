import { BaseNode } from './BaseNode';
import './nodes.css';

interface TextInputNodeProps {
  data: {
    value?: string;
  };
  selected?: boolean;
}

export function TextInputNode({ data, selected }: TextInputNodeProps) {
  return (
    <BaseNode type="text-input" selected={selected}>
      <div className="node-content">
        <textarea
          placeholder="Enter prompt..."
          defaultValue={data.value}
          rows={3}
          className="nodrag nowheel node-input-textarea"
        />
      </div>
    </BaseNode>
  );
}
