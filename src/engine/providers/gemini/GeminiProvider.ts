/**
 * GeminiProvider — Google Gemini AI provider implementation.
 *
 * Implements the Phase 4 Provider interface.
 * Routes to capability-specific services (image, video, TTS).
 * Advertises only implemented, tested capabilities.
 *
 * Phase 6A: Configuration + credential architecture
 * Phase 6B: IMAGE_GENERATION (first real capability)
 */

import type {
  Provider,
  ProviderMetadata,
  ProviderHealth,
  ProviderConfig,
  ProviderCapability,
  ProviderRequest,
  ProviderResult,
  OnProgress,
  ModelDescriptor,
} from '../types';
import { ProviderError } from '../types';
import {
  type GeminiProviderConfig,
  DEFAULT_GEMINI_CONFIG,
  GEMINI_MODELS,
} from './GeminiTypes';
import { CredentialService } from './CredentialService';
import { GeminiClient } from './GeminiClient';
import { GeminiImageService } from './GeminiImageService';
import { mapGeminiError } from './GeminiErrorMapper';

export class GeminiProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'gemini',
    name: 'Google Gemini',
    type: 'cloud',
    version: '1.0.0',
    description: 'Google Gemini AI — image generation via Nano Banana, video via Veo, TTS',
    capabilities: {
      // Only advertise implemented capabilities
      supported: [
        'IMAGE_GENERATION',
        'IMAGE_EDITING',
        // VIDEO and TTS will be added when implemented
      ],
    },
  };

  private config: GeminiProviderConfig;
  private credentials: CredentialService;
  private client: GeminiClient;
  private imageService: GeminiImageService;

  constructor(
    config?: Partial<GeminiProviderConfig>,
    credentials?: CredentialService,
  ) {
    this.config = { ...DEFAULT_GEMINI_CONFIG, ...config };
    this.credentials = credentials ?? new CredentialService();
    this.client = new GeminiClient(this.config, this.credentials);
    this.imageService = new GeminiImageService(this.client, this.config);
  }

  // ---- Provider Interface ----

  async healthCheck(): Promise<ProviderHealth> {
    if (!this.client.isConfigured()) {
      return {
        status: 'CONFIGURATION_ERROR',
        message: 'Gemini API key not configured',
        checkedAt: new Date().toISOString(),
      };
    }

    const result = await this.client.testConnection();
    switch (result) {
      case 'CONNECTED':
        return {
          status: 'AVAILABLE',
          message: 'Connected to Gemini API',
          checkedAt: new Date().toISOString(),
        };
      case 'INVALID_CREDENTIAL':
        return {
          status: 'AUTH_ERROR',
          message: 'Invalid Gemini API key',
          checkedAt: new Date().toISOString(),
        };
      default:
        return {
          status: 'UNAVAILABLE',
          message: `Gemini connection test: ${result}`,
          checkedAt: new Date().toISOString(),
        };
    }
  }

  async validateConfig(config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    if (!config.enabled) {
      errors.push('Provider is disabled');
    }

    if (!this.client.isConfigured()) {
      errors.push('Gemini API key not configured');
    }

    return { valid: errors.length === 0, errors };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return GEMINI_MODELS.map((m) => ({
      modelId: m.modelId,
      providerId: 'gemini',
      displayName: m.displayName,
      capabilities: m.capabilities,
      inputTypes: m.inputTypes,
      outputTypes: m.outputTypes,
      metadata: { ...m.metadata, status: m.status },
    }));
  }

  supportsCapability(capability: ProviderCapability): boolean {
    return this.metadata.capabilities.supported.includes(capability);
  }

  async execute(
    request: ProviderRequest,
    onProgress: OnProgress,
  ): Promise<ProviderResult> {
    const startTime = Date.now();

    if (!this.client.isConfigured()) {
      throw new ProviderError(
        'INVALID_CONFIGURATION',
        'Gemini API key not configured',
        'gemini',
      );
    }

    // Check cancellation
    if (request.context.signal.aborted) {
      throw new ProviderError('CANCELLED', 'Execution cancelled', 'gemini');
    }

    try {
      switch (request.capability) {
        case 'IMAGE_GENERATION':
        case 'IMAGE_EDITING':
          return await this.executeImageGeneration(request, onProgress, startTime);

        // Phase 6D: VIDEO
        // Phase 6E: TTS

        default:
          throw new ProviderError(
            'UNSUPPORTED_CAPABILITY',
            `Gemini does not yet support: ${request.capability}`,
            'gemini',
          );
      }
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw mapGeminiError(err, 'gemini');
    }
  }

  // ---- Gemini-specific public API ----

  /** Get the credential service for credential management. */
  getCredentialService(): CredentialService {
    return this.credentials;
  }

  /** Get the client for connection testing. */
  getClient(): GeminiClient {
    return this.client;
  }

  /** Update provider configuration. */
  updateConfig(updates: Partial<GeminiProviderConfig>): void {
    Object.assign(this.config, updates);
    this.client.updateConfig(updates);
  }

  // ---- Private ----

  private async executeImageGeneration(
    request: ProviderRequest,
    onProgress: OnProgress,
    startTime: number,
  ): Promise<ProviderResult> {
    const modelId = (request.params.modelId as string) || this.config.defaultImageModel;
    const prompt = (request.params.prompt as string) || '';

    if (!prompt) {
      throw new ProviderError('INVALID_REQUEST', 'Image generation requires a prompt', 'gemini');
    }

    const result = await this.imageService.generateImage(
      {
        prompt,
        modelId,
        aspectRatio: request.params.aspectRatio as string | undefined,
        numberOfImages: request.params.numberOfImages as number | undefined,
        referenceImages: request.params.referenceImages as
          | { data: string; mimeType: string }[]
          | undefined,
      },
      onProgress,
      request.context.signal,
    );

    const durationMs = Date.now() - startTime;

    return {
      output: {
        type: 'image',
        value: result.images[0]?.data ?? null,
        metadata: {
          provider: 'gemini',
          modelId: result.modelId,
          prompt: result.promptUsed,
          mimeType: result.images[0]?.mimeType ?? 'image/png',
          imageCount: result.images.length,
          width: result.images[0]?.width,
          height: result.images[0]?.height,
          allImages: result.images.map((img) => ({
            mimeType: img.mimeType,
            sizeBytes: img.data.length,
          })),
        },
      },
      requestId: crypto.randomUUID(),
      providerId: 'gemini',
      modelId: result.modelId,
      durationMs,
      timestamp: new Date().toISOString(),
    };
  }
}
