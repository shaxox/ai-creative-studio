/**
 * MockProvider — Development/test implementation of the Provider interface.
 * 
 * Simulates execution time, progress, success, failure, and cancellation.
 * Does NOT generate real AI content. Returns clearly marked mock data.
 */

import type {
  Provider,
  ProviderInfo,
  ProviderInput,
  ProviderOutput,
  OnProgress,
} from './types';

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

/** Configurable failure rate for testing error handling. */
const MOCK_FAILURE_RATE = 0.0;  // 0 = never fail, 0.1 = 10% chance

export class MockProvider implements Provider {
  readonly info: ProviderInfo = {
    id: 'mock',
    name: 'Mock Provider',
    version: '1.0.0',
    capabilities: [
      'text-generation',
      'image-generation',
      'video-generation',
      'voice-generation',
      'music-generation',
      'upscaling',
      'background-removal',
      'compositing',
    ],
  };

  canExecute(_nodeType: string): boolean {
    // Mock provider can execute any node type
    return true;
  }

  async execute(
    input: ProviderInput,
    onProgress: OnProgress,
    signal: AbortSignal,
  ): Promise<ProviderOutput> {
    const executionTime =
      MOCK_EXECUTION_TIMES[input.nodeType] ?? MOCK_EXECUTION_TIMES['default'];

    // Simulate progress in 10 steps
    const steps = 10;
    const stepTime = executionTime / steps;

    for (let i = 1; i <= steps; i++) {
      // Check cancellation
      if (signal.aborted) {
        throw new DOMException('Execution cancelled', 'AbortError');
      }

      await this.delay(stepTime);

      // Simulate random failure
      if (MOCK_FAILURE_RATE > 0 && Math.random() < MOCK_FAILURE_RATE / steps) {
        throw new Error(
          `[MockProvider] Simulated failure for node type "${input.nodeType}"`,
        );
      }

      onProgress(
        Math.round((i / steps) * 100),
        `Processing step ${i}/${steps}...`,
      );
    }

    // Generate mock output based on node type
    return this.generateMockOutput(input);
  }

  private generateMockOutput(input: ProviderInput): ProviderOutput {
    const { nodeType, params } = input;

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
          value: null,  // no real image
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
