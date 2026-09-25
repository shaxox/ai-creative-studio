/**
 * MockProvider — Development/test implementation of the Provider interface.
 *
 * Simulates execution time, progress, success, failure, and cancellation.
 * Does NOT generate real AI content. Returns clearly marked mock data.
 *
 * Implements the full Phase 4 provider contract:
 * - metadata + capabilities
 * - health check
 * - model discovery
 * - config validation
 * - normalized execution
 */

import type {
  Provider,
  ProviderMetadata,
  ProviderHealth,
  ProviderConfig,
  ModelDescriptor,
  ProviderCapability,
  ProviderRequest,
  ProviderResult,
  ProviderOutput,
  OnProgress,
} from './types';
import { ProviderError } from './types';

const MOCK_EXECUTION_TIMES: Record<string, number> = {
  'text-input': 200,
  'image-input': 300,
  'image-generator': 3000,
  'upscaler': 2000,
  'image-output': 500,
  'video-output': 1000,
  'prompt-processor': 800,
  'background-remover': 1500,
  'default': 1000,
};

/** Mock models for testing model discovery. */
const MOCK_MODELS: ModelDescriptor[] = [
  {
    modelId: 'mock-sdxl',
    providerId: 'mock',
    displayName: 'Mock SDXL',
    capabilities: ['IMAGE_GENERATION', 'IMAGE_EDITING'],
    inputTypes: ['text'],
    outputTypes: ['image'],
    metadata: { resolution: '1024x1024' },
  },
  {
    modelId: 'mock-video',
    providerId: 'mock',
    displayName: 'Mock Video Gen',
    capabilities: ['TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO'],
    inputTypes: ['text', 'image'],
    outputTypes: ['video'],
    metadata: { maxDuration: 10 },
  },
  {
    modelId: 'mock-tts',
    providerId: 'mock',
    displayName: 'Mock TTS',
    capabilities: ['TEXT_TO_SPEECH'],
    inputTypes: ['text'],
    outputTypes: ['audio'],
    metadata: {},
  },
  {
    modelId: 'mock-music',
    providerId: 'mock',
    displayName: 'Mock Music Gen',
    capabilities: ['MUSIC_GENERATION', 'SOUND_EFFECT_GENERATION'],
    inputTypes: ['text'],
    outputTypes: ['audio'],
    metadata: {},
  },
  {
    modelId: 'mock-upscaler',
    providerId: 'mock',
    displayName: 'Mock Upscaler',
    capabilities: ['IMAGE_UPSCALING'],
    inputTypes: ['image'],
    outputTypes: ['image'],
    metadata: { maxScale: 4 },
  },
];

export class MockProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'mock',
    name: 'Mock Provider',
    type: 'mock',
    version: '2.0.0',
    description: 'Development/test provider. Returns mock data, no real AI execution.',
    capabilities: {
      supported: [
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
      ],
    },
  };

  /** Configurable failure rate for testing (0 = never, 0.1 = 10%). */
  failureRate = 0.0;

  /** Simulate unavailability for testing. */
  private _forceUnavailable = false;

  setUnavailable(unavailable: boolean): void {
    this._forceUnavailable = unavailable;
  }

  // ---- Provider Contract ----

  async healthCheck(): Promise<ProviderHealth> {
    if (this._forceUnavailable) {
      return {
        status: 'UNAVAILABLE',
        message: 'Mock provider forced unavailable for testing',
        checkedAt: new Date().toISOString(),
      };
    }
    return {
      status: 'AVAILABLE',
      message: 'Mock provider is always available',
      checkedAt: new Date().toISOString(),
      latencyMs: 1,
    };
  }

  async validateConfig(_config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    // Mock provider requires no configuration
    return { valid: true, errors: [] };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return [...MOCK_MODELS];
  }

  supportsCapability(capability: ProviderCapability): boolean {
    return this.metadata.capabilities.supported.includes(capability);
  }

  async execute(
    request: ProviderRequest,
    onProgress: OnProgress,
  ): Promise<ProviderResult> {
    const startTime = Date.now();

    // Check cancellation from context
    if (request.context.signal.aborted) {
      throw new ProviderError('CANCELLED', 'Execution cancelled', this.metadata.id);
    }

    const executionTime =
      MOCK_EXECUTION_TIMES[request.nodeType] ?? MOCK_EXECUTION_TIMES['default'];

    // Simulate progress in 10 steps
    const steps = 10;
    const stepTime = executionTime / steps;

    for (let i = 1; i <= steps; i++) {
      if (request.context.signal.aborted) {
        throw new ProviderError('CANCELLED', 'Execution cancelled', this.metadata.id);
      }

      await this.delay(stepTime);

      // Simulate random failure
      if (this.failureRate > 0 && Math.random() < this.failureRate / steps) {
        throw new ProviderError(
          'PROVIDER_EXECUTION_ERROR',
          `Simulated failure for node type "${request.nodeType}"`,
          this.metadata.id,
          true, // retryable
        );
      }

      onProgress(
        Math.round((i / steps) * 100),
        `Processing step ${i}/${steps}...`,
      );
    }

    const output = this.generateMockOutput(request);
    const durationMs = Date.now() - startTime;

    return {
      output,
      requestId: crypto.randomUUID(),
      providerId: this.metadata.id,
      modelId: request.context.modelId,
      durationMs,
      timestamp: new Date().toISOString(),
    };
  }

  // ---- Mock Output Generation ----

  private generateMockOutput(request: ProviderRequest): ProviderOutput {
    const { nodeType, params } = request;

    switch (nodeType) {
      case 'text-input':
        return {
          type: 'string',
          value: params['value'] ?? '[MOCK] Sample text output',
          metadata: { provider: 'mock', nodeType },
        };

      case 'image-generator':
        return {
          type: 'image',
          value: null,
          metadata: {
            provider: 'mock',
            nodeType,
            width: 1024,
            height: 1024,
            format: 'png',
            prompt: params['prompt'] ?? '',
            mockLabel: '[MOCK] Generated image placeholder',
          },
        };

      case 'upscaler':
        return {
          type: 'image',
          value: null,
          metadata: {
            provider: 'mock',
            nodeType,
            scale: 2,
            mockLabel: '[MOCK] Upscaled image placeholder',
          },
        };

      case 'image-input':
        return {
          type: 'image',
          value: null,
          metadata: {
            provider: 'mock',
            nodeType,
            mockLabel: '[MOCK] Loaded image placeholder',
          },
        };

      case 'image-output':
      case 'video-output':
        return {
          type: nodeType === 'video-output' ? 'video' : 'image',
          value: null,
          metadata: {
            provider: 'mock',
            nodeType,
            mockLabel: `[MOCK] ${nodeType} saved`,
          },
        };

      default:
        return {
          type: 'any',
          value: null,
          metadata: {
            provider: 'mock',
            nodeType,
            mockLabel: `[MOCK] Output for ${nodeType}`,
          },
        };
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
