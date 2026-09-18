import { BaseNode } from './BaseNode';
import './nodes.css';

interface ImageGeneratorNodeProps {
  data: {
    status?: 'idle' | 'generating' | 'completed' | 'error';
    previewUrl?: string;
  };
  selected?: boolean;
}

export function ImageGeneratorNode({ data, selected }: ImageGeneratorNodeProps) {
  return (
    <BaseNode type="image-generator" selected={selected}>
      <div className="node-content">
        {data.previewUrl ? (
          <img src={data.previewUrl} alt="Generated output" style={{ width: '100%', borderRadius: '4px' }} />
        ) : (
          <div className="node-placeholder-box">
            {data.status === 'generating' ? 'Generating...' : 'No image generated'}
          </div>
        )}
      </div>
    </BaseNode>
  );
}
