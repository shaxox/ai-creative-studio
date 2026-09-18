import type { NodeDefinition } from '../types/nodes';

const NODE_DEFINITIONS: NodeDefinition[] = [
  {
    id: 'text-input',
    label: 'Text Input',
    description: 'Provides a simple text string (e.g. a prompt).',
    category: 'inputs',
    color: 'var(--node-input)',
    inputs: [],
    outputs: [
      { id: 'text', name: 'Text', type: 'string', allowMultiple: true },
    ],
  },
  {
    id: 'image-input',
    label: 'Image Input',
    description: 'Loads an image from disk.',
    category: 'inputs',
    color: 'var(--node-input)',
    inputs: [],
    outputs: [
      { id: 'image', name: 'Image', type: 'image', allowMultiple: true },
    ],
  },
  {
    id: 'image-generator',
    label: 'Image Generator',
    description: 'Generates an image from a text prompt.',
    category: 'processing',
    color: 'var(--node-processing)',
    inputs: [
      { id: 'prompt', name: 'Prompt', type: 'string', allowMultiple: false },
      { id: 'negative_prompt', name: 'Negative Prompt', type: 'string', allowMultiple: false },
    ],
    outputs: [
      { id: 'image', name: 'Image', type: 'image', allowMultiple: true },
    ],
  },
];

/**
 * Get all registered node definitions.
 */
export function getAllNodeDefinitions(): NodeDefinition[] {
  return NODE_DEFINITIONS;
}

/**
 * Get a specific node definition by ID.
 */
export function getNodeDefinition(id: string): NodeDefinition | undefined {
  return NODE_DEFINITIONS.find((def) => def.id === id);
}

/**
 * Get node definitions grouped by category for the library panel.
 */
export function getNodeDefinitionsByCategory() {
  const groups: Record<string, NodeDefinition[]> = {
    inputs: [],
    processing: [],
    outputs: [],
    utilities: [],
  };

  NODE_DEFINITIONS.forEach((def) => {
    groups[def.category].push(def);
  });

  return [
    { id: 'inputs', label: 'Inputs', color: 'var(--node-input)', nodes: groups.inputs },
    { id: 'processing', label: 'AI / Processing', color: 'var(--node-processing)', nodes: groups.processing },
    { id: 'outputs', label: 'Outputs', color: 'var(--node-output)', nodes: groups.outputs },
    { id: 'utilities', label: 'Utilities', color: 'var(--node-utility)', nodes: groups.utilities },
  ].filter(group => group.nodes.length > 0);
}
