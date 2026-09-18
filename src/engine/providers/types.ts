/**
 * Provider Abstraction — Interface for all AI/execution backends.
 * 
 * Every provider (Mock, ComfyUI, Local AI, Cloud) must implement
 * this interface. The execution engine is provider-agnostic.
 */

export type ProviderCapability =
  | 'text-generation'
  | 'image-generation'
  | 'video-generation'
  | 'voice-generation'
  | 'music-generation'
  | 'upscaling'
  | 'background-removal'
  | 'compositing';

export interface ProviderInfo {
  id: string;
  name: string;
  version: string;
  capabilities: ProviderCapability[];
}

/**
 * Input passed to a provider for node execution.
 */
export interface ProviderInput {
  nodeType: string;
  params: Record<string, unknown>;
  inputs: Record<string, ProviderOutput>;  // outputs from upstream nodes
}

/**
 * Output returned by a provider after execution.
 */
export interface ProviderOutput {
  type: string;                            // matches the port data type
  value: unknown;                          // the actual data
  metadata: Record<string, unknown>;       // provider-specific info
}

/**
 * Progress callback signature.
 */
export type OnProgress = (progress: number, message?: string) => void;

/**
 * The provider interface. All backends implement this.
 */
export interface Provider {
  readonly info: ProviderInfo;

  /** Check if this provider can execute a given node type. */
  canExecute(nodeType: string): boolean;

  /**
   * Execute a node. Returns output data.
   * 
   * @param input - The node input (params + upstream outputs)
   * @param onProgress - Callback for progress updates (0-100)
   * @param signal - AbortSignal for cancellation support
   */
  execute(
    input: ProviderInput,
    onProgress: OnProgress,
    signal: AbortSignal,
  ): Promise<ProviderOutput>;
}
