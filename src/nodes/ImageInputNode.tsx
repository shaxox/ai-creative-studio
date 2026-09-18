import { BaseNode } from './BaseNode';
import './nodes.css';

interface ImageInputNodeProps {
  data: {
    imageUrl?: string;
  };
  selected?: boolean;
}

export function ImageInputNode({ data, selected }: ImageInputNodeProps) {
  return (
    <BaseNode type="image-input" selected={selected}>
      <div className="node-content">
        {data.imageUrl ? (
          <img src={data.imageUrl} alt="Node input" style={{ width: '100%', borderRadius: '4px' }} />
        ) : (
          <div className="node-placeholder-box">
            Click to upload
          </div>
        )}
      </div>
    </BaseNode>
  );
}
