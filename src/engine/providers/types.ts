/**
 * Provider Domain Types — Production-grade provider abstraction.
 *
 * This module defines the complete type system for the provider layer.
 * All providers (Mock, ComfyUI, Local AI, Cloud) share these types.
 * Provider-specific details NEVER leak into the execution engine.
 */

// ============================================================
// Identity
// ============================================================

export type ProviderId = string;

export type ProviderType =
  | 'mock'
  | 'comfyui'
  | 'local'
  | 'cloud';

// ============================================================
// Capabilities
// ============================================================

export type ProviderCapability =
  | 'IMAGE_GENERATION'
  | 'IMAGE_EDITING'
  | 'IMAGE_UPSCALING'
  | 'IMAGE_TO_VIDEO'
  | 'TEXT_TO_VIDEO'
  | 'TEXT_TO_SPEECH'
  | 'MUSIC_GENERATION'
  | 'SOUND_EFFECT_GENERATION'
  | 'TEXT_GENERATION'
  | 'BACKGROUND_REMOVAL'
  | 'COMPOSITING';

export interface ProviderCapabilities {
  supported: ProviderCapability[];
}

// ============================================================
// Status / Health
// ============================================================

export type ProviderStatus =
  | 'UNKNOWN'
  | 'AVAILABLE'
  | 'UNAVAILABLE'
  | 'CONFIGURATION_ERROR'
  | 'AUTH_ERROR'
  | 'BUSY';

export interface ProviderHealth {
  status: ProviderStatus;
  message?: string;
  checkedAt: string;
  latencyMs?: number;
}

// ============================================================
// Metadata
// ============================================================

export interface ProviderMetadata {
  id: ProviderId;
  name: string;
  type: ProviderType;
  version: string;
  description?: string;
  capabilities: ProviderCapabilities;
}

// ============================================================
// Configuration
// ============================================================

/**
 * Provider configuration. Each provider type defines its own config shape.
 * Credentials are NEVER stored inline — use CredentialRef.
 */
export interface ProviderConfig {
  providerId: ProviderId;
  enabled: boolean;
  settings: Record<string, unknown>;
  credentialRef?: CredentialRef;
}

/**
 * Reference to a credential stored outside the application state.
 * NEVER contains the actual secret.
 */
export interface CredentialRef {
  source: 'env' | 'keychain' | 'config-file' | 'manual';
  key: string;
}

// ============================================================
// Models
// ============================================================

export interface ModelDescriptor {
  modelId: string;
  providerId: ProviderId;
  displayName: string;
  capabilities: ProviderCapability[];
  inputTypes: string[];
  outputTypes: string[];
  supportedResolutions?: string[];
  metadata: Record<string, unknown>;
}

// ============================================================
// Execution Context
// ============================================================

export interface ExecutionContext {
  projectId: string;
  workflowId: string;
  executionId: string;
  nodeId: string;
  providerId: ProviderId;
  modelId?: string;
  signal: AbortSignal;
  workingDir?: string;
  metadata?: Record<string, unknown>;
}

// ============================================================
// Request / Response
// ============================================================

export interface ProviderRequest {
  capability: ProviderCapability;
  nodeType: string;
  params: Record<string, unknown>;
  inputs: Record<string, ProviderOutput>;
  context: ExecutionContext;
}

/**
 * Normalized provider output. All providers return this format.
 * Provider-specific response structures are converted to this
 * by the provider adapter before reaching the execution engine.
 */
export interface ProviderOutput {
  type: string;
  value: unknown;
  metadata: Record<string, unknown>;
}

/**
 * Full result returned by a provider execution.
 */
export interface ProviderResult {
  output: ProviderOutput;
  requestId: string;
  providerId: ProviderId;
  modelId?: string;
  durationMs: number;
  timestamp: string;
}

// ============================================================
// Progress
// ============================================================

export type OnProgress = (progress: number, message?: string) => void;

// ============================================================
// Errors
// ============================================================

export type ProviderErrorCode =
  | 'PROVIDER_UNAVAILABLE'
  | 'INVALID_CONFIGURATION'
  | 'AUTHENTICATION_ERROR'
  | 'MODEL_NOT_FOUND'
  | 'UNSUPPORTED_CAPABILITY'
  | 'INVALID_REQUEST'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'PROVIDER_EXECUTION_ERROR'
  | 'UNKNOWN';

export class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly providerId: ProviderId;
  readonly retryable: boolean;

  constructor(
    code: ProviderErrorCode,
    message: string,
    providerId: ProviderId,
    retryable = false,
  ) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.providerId = providerId;
    this.retryable = retryable;
  }
}

// ============================================================
// Provider Interface
// ============================================================

/**
 * The Provider contract. All backends implement this.
 *
 * Design principles:
 * - Small interface — only essential methods
 * - Capability-aware — providers declare what they can do
 * - Health-aware — providers report availability
 * - Normalized outputs — no provider-specific leakage
 */
export interface Provider {
  readonly metadata: ProviderMetadata;

  /** Check provider availability and configuration. */
  healthCheck(): Promise<ProviderHealth>;

  /** Validate that this provider is correctly configured. */
  validateConfig(config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }>;

  /** List available models. */
  listModels(): Promise<ModelDescriptor[]>;

  /** Check if this provider supports a specific capability. */
  supportsCapability(capability: ProviderCapability): boolean;

  /**
   * Execute a provider request.
   * Returns a normalized ProviderResult.
   */
  execute(
    request: ProviderRequest,
    onProgress: OnProgress,
  ): Promise<ProviderResult>;
}

// ============================================================
// Capability Labels (display-friendly)
// ============================================================

export const CAPABILITY_LABELS: Record<ProviderCapability, string> = {
  IMAGE_GENERATION: 'Image Generation',
  IMAGE_EDITING: 'Image Editing',
  IMAGE_UPSCALING: 'Image Upscaling',
  IMAGE_TO_VIDEO: 'Image to Video',
  TEXT_TO_VIDEO: 'Text to Video',
  TEXT_TO_SPEECH: 'Text to Speech',
  MUSIC_GENERATION: 'Music Generation',
  SOUND_EFFECT_GENERATION: 'Sound Effect Generation',
  TEXT_GENERATION: 'Text Generation',
  BACKGROUND_REMOVAL: 'Background Removal',
  COMPOSITING: 'Compositing',
};

// ============================================================
// All capabilities list
// ============================================================

export const ALL_CAPABILITIES: ProviderCapability[] = [
  'IMAGE_GENERATION',
  'IMAGE_EDITING',
  'IMAGE_UPSCALING',
  'IMAGE_TO_VIDEO',
  'TEXT_TO_VIDEO',
  'TEXT_TO_SPEECH',
  'MUSIC_GENERATION',
  'SOUND_EFFECT_GENERATION',
  'TEXT_GENERATION',
  'BACKGROUND_REMOVAL',
  'COMPOSITING',
];
