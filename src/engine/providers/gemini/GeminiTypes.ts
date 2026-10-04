/**
 * Gemini Provider Types — Domain types for Google Gemini integration.
 *
 * Model IDs and capabilities are data-driven, not hardcoded in logic.
 */

import type { ProviderCapability } from '../types';

// ============================================================
// Configuration
// ============================================================

export interface GeminiProviderConfig {
  /** Reference to stored credential (never the raw key). */
  credentialRef: GeminiCredentialRef;

  /** Default image generation model. */
  defaultImageModel: string;

  /** Default video generation model. */
  defaultVideoModel: string;

  /** Default TTS model. */
  defaultTTSModel: string;

  /** Request timeout in milliseconds. */
  requestTimeoutMs: number;

  /** Polling interval for async operations (ms). */
  pollingIntervalMs: number;

  /** Max polling attempts for async operations. */
  maxPollingAttempts: number;
}

export const DEFAULT_GEMINI_CONFIG: GeminiProviderConfig = {
  credentialRef: { source: 'env', key: 'GEMINI_API_KEY' },
  defaultImageModel: 'gemini-3.1-flash-image',
  defaultVideoModel: 'veo-3.1',
  defaultTTSModel: 'gemini-2.5-flash-preview-tts',
  requestTimeoutMs: 120_000,
  pollingIntervalMs: 5_000,
  maxPollingAttempts: 60,
};

// ============================================================
// Credentials
// ============================================================

export interface GeminiCredentialRef {
  source: 'env' | 'keychain' | 'config-file' | 'manual';
  key: string;
}

// ============================================================
// Model Descriptors
// ============================================================

export interface GeminiModelDescriptor {
  modelId: string;
  displayName: string;
  capabilities: ProviderCapability[];
  inputTypes: string[];
  outputTypes: string[];
  status: 'stable' | 'preview' | 'legacy' | 'deprecated';
  metadata: Record<string, unknown>;
}

/** Current Gemini model catalog (data, not logic). */
export const GEMINI_MODELS: GeminiModelDescriptor[] = [
  {
    modelId: 'gemini-3.1-flash-image',
    displayName: 'Nano Banana 2',
    capabilities: ['IMAGE_GENERATION', 'IMAGE_EDITING'],
    inputTypes: ['text', 'image'],
    outputTypes: ['image'],
    status: 'stable',
    metadata: {
      family: 'nano-banana',
      generation: 2,
      tier: 'standard',
      supports4K: true,
      multiReference: true,
    },
  },
  {
    modelId: 'gemini-3.1-flash-lite-image',
    displayName: 'Nano Banana 2 Lite',
    capabilities: ['IMAGE_GENERATION'],
    inputTypes: ['text'],
    outputTypes: ['image'],
    status: 'stable',
    metadata: {
      family: 'nano-banana',
      generation: 2,
      tier: 'lite',
      description: 'Fastest, most cost-efficient for high-volume tasks',
    },
  },
  {
    modelId: 'gemini-3-pro-image',
    displayName: 'Nano Banana Pro',
    capabilities: ['IMAGE_GENERATION', 'IMAGE_EDITING'],
    inputTypes: ['text', 'image'],
    outputTypes: ['image'],
    status: 'stable',
    metadata: {
      family: 'nano-banana',
      generation: 'pro',
      tier: 'premium',
      description: 'Complex visual tasks, high world knowledge, precise creative control',
    },
  },
  {
    modelId: 'veo-3.1',
    displayName: 'Veo 3.1',
    capabilities: ['TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO'],
    inputTypes: ['text', 'image'],
    outputTypes: ['video'],
    status: 'stable',
    metadata: {
      family: 'veo',
      generation: '3.1',
      shortClips: true,
      supportsExtension: true,
      supportsFirstLastFrame: true,
      supportsReferenceImages: true,
      generatedAudio: true,
    },
  },
  {
    modelId: 'gemini-2.5-flash-preview-tts',
    displayName: 'Gemini TTS',
    capabilities: ['TEXT_TO_SPEECH'],
    inputTypes: ['text'],
    outputTypes: ['audio'],
    status: 'preview',
    metadata: {
      family: 'gemini-tts',
      singleSpeaker: true,
      multiSpeaker: true,
    },
  },
];

// ============================================================
// Image Generation
// ============================================================

export interface GeminiImageRequest {
  prompt: string;
  modelId: string;
  referenceImages?: { data: string; mimeType: string }[];
  aspectRatio?: string;
  numberOfImages?: number;
  metadata?: Record<string, unknown>;
}

export interface GeminiImageResult {
  images: {
    data: Buffer;
    mimeType: string;
    width?: number;
    height?: number;
  }[];
  modelId: string;
  promptUsed: string;
}

// ============================================================
// Video Generation
// ============================================================

export interface GeminiVideoRequest {
  prompt: string;
  modelId: string;
  referenceImage?: { data: string; mimeType: string };
  aspectRatio?: string;
  durationSeconds?: number;
  metadata?: Record<string, unknown>;
}

export interface GeminiVideoResult {
  videoData: Buffer;
  mimeType: string;
  durationSeconds?: number;
  modelId: string;
  operationId: string;
  hasAudio: boolean;
}

// ============================================================
// TTS
// ============================================================

export interface GeminiTTSRequest {
  text: string;
  modelId: string;
  voiceName?: string;
  speakerLabel?: string;
  metadata?: Record<string, unknown>;
}

export interface GeminiTTSResult {
  audioData: Buffer;
  mimeType: string;
  durationSeconds?: number;
  modelId: string;
}

// ============================================================
// Error Mapping
// ============================================================

export type GeminiErrorType =
  | 'INVALID_CONFIGURATION'
  | 'AUTHENTICATION_ERROR'
  | 'PERMISSION_DENIED'
  | 'RATE_LIMITED'
  | 'QUOTA_EXCEEDED'
  | 'INVALID_REQUEST'
  | 'MODEL_NOT_FOUND'
  | 'UNAVAILABLE'
  | 'TIMEOUT'
  | 'CANCELLED'
  | 'CONTENT_BLOCKED'
  | 'OUTPUT_INVALID'
  | 'PROVIDER_EXECUTION_ERROR'
  | 'UNKNOWN';

// ============================================================
// Async Operation
// ============================================================

export type AsyncOperationStatus =
  | 'SUBMITTING'
  | 'QUEUED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCEL_REQUESTED'
  | 'CANCELLED'
  | 'TIMEOUT';

// ============================================================
// Connection Test
// ============================================================

export type ConnectionTestResult =
  | 'CONNECTED'
  | 'INVALID_CREDENTIAL'
  | 'RATE_LIMITED'
  | 'UNAVAILABLE'
  | 'CONFIGURATION_ERROR'
  | 'UNKNOWN_ERROR';
