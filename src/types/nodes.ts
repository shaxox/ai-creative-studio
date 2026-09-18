/**
 * Supported data types for node ports.
 * Used for connection validation and rendering.
 */
export type DataType = 'string' | 'image' | 'video' | 'file' | 'any';

/**
 * Defines a single input or output port on a node.
 */
export interface PortDefinition {
  id: string;
  name: string;
  type: DataType;
  description?: string;
  /** Whether this port accepts multiple connections (default: false for inputs, true for outputs) */
  allowMultiple?: boolean;
}

/**
 * Defines the static metadata for a node type.
 * This is used to render the node library and generate the node UI.
 */
export interface NodeDefinition {
  id: string;
  label: string;
  description: string;
  category: 'inputs' | 'processing' | 'outputs' | 'utilities';
  color: string;
  inputs: PortDefinition[];
  outputs: PortDefinition[];
}
