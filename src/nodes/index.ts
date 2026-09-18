import type { NodeTypes } from '@xyflow/react';
import { TextInputNode } from './TextInputNode';
import { ImageInputNode } from './ImageInputNode';
import { ImageGeneratorNode } from './ImageGeneratorNode';

export const nodeTypes: NodeTypes = {
  'text-input': TextInputNode,
  'image-input': ImageInputNode,
  'image-generator': ImageGeneratorNode,
};
