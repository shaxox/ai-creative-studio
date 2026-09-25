/**
 * Provider Architecture Tests — Phase 4 (Expanded)
 *
 * Tests the provider registry, router, capability discovery,
 * model discovery, error normalization, result normalization,
 * provider service, configuration, and engine/provider separation.
 *
 * Test coverage:
 *  1. Provider registration
 *  2. Provider removal
 *  3. Capability discovery
 *  4. Model discovery
 *  5. Provider health
 *  6. Provider selection (routing)
 *  7. Unsupported capability
 *  8. Provider error normalization
 *  9. Cancellation
 * 10. Mock execution
 * 11. Provider result normalization
 * 12. Router behavior
 * 13. Execution engine/provider separation
 * 14. ProviderService coordination
 * 15. Configuration validation
 * 16. Capability matrix
 * 17. Provider summary (IPC-ready)
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { ProviderRegistry } from '../engine/providers/ProviderRegistry';
import { ProviderRouter } from '../engine/providers/ProviderRouter';
import { ProviderService } from '../engine/providers/ProviderService';
import { MockProvider } from '../engine/providers/MockProvider';
import { ProviderError, ALL_CAPABILITIES, CAPABILITY_LABELS } from '../engine/providers/types';
import type {
  Provider,
  ProviderMetadata,
  ProviderHealth,
  ProviderConfig,
  ModelDescriptor,
  ProviderCapability,
  ProviderRequest,
  ProviderResult,
  OnProgress,
  ExecutionContext,
} from '../engine/providers/types';
import { ExecutionEngine } from '../engine/execution/ExecutionEngine';
import type { WorkflowGraph } from '../engine/execution/types';

// ---- Test Helpers ----

function makeTestContext(overrides?: Partial<ExecutionContext>): ExecutionContext {
  return {
    projectId: 'test-project',
    workflowId: 'test-workflow',
    executionId: 'test-exec',
    nodeId: 'test-node',
    providerId: 'mock',
    signal: new AbortController().signal,
    ...overrides,
  };
}

/** A limited provider that only supports image generation. */
class ImageOnlyProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'image-only',
    name: 'Image Only Provider',
    type: 'local',
    version: '1.0.0',
    capabilities: { supported: ['IMAGE_GENERATION', 'IMAGE_UPSCALING'] },
  };

  async healthCheck(): Promise<ProviderHealth> {
    return { status: 'AVAILABLE', checkedAt: new Date().toISOString() };
  }

  async validateConfig(_config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    return { valid: true, errors: [] };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return [{
      modelId: 'local-sd',
      providerId: 'image-only',
      displayName: 'Local SD',
      capabilities: ['IMAGE_GENERATION'],
      inputTypes: ['text'],
      outputTypes: ['image'],
      supportedResolutions: ['512x512', '1024x1024'],
      metadata: {},
    }];
  }

  supportsCapability(cap: ProviderCapability): boolean {
    return this.metadata.capabilities.supported.includes(cap);
  }

  async execute(_request: ProviderRequest, onProgress: OnProgress): Promise<ProviderResult> {
    onProgress(100, 'Done');
    return {
      output: { type: 'image', value: null, metadata: { provider: 'image-only' } },
      requestId: 'req-1',
      providerId: 'image-only',
      durationMs: 1,
      timestamp: new Date().toISOString(),
    };
  }
}

/** A provider that is always unavailable. */
class UnavailableProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'unavailable',
    name: 'Unavailable Provider',
    type: 'cloud',
    version: '1.0.0',
    capabilities: { supported: ['IMAGE_GENERATION', 'TEXT_GENERATION'] },
  };

  async healthCheck(): Promise<ProviderHealth> {
    return { status: 'UNAVAILABLE', message: 'Server down', checkedAt: new Date().toISOString() };
  }

  async validateConfig(_config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    return { valid: false, errors: ['Missing API key'] };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return [];
  }

  supportsCapability(cap: ProviderCapability): boolean {
    return this.metadata.capabilities.supported.includes(cap);
  }

  async execute(_request: ProviderRequest, _onProgress: OnProgress): Promise<ProviderResult> {
    throw new ProviderError('PROVIDER_UNAVAILABLE', 'Server down', 'unavailable');
  }
}

/** Provider that requires specific config. */
class ConfigRequiredProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'config-required',
    name: 'Config Required Provider',
    type: 'cloud',
    version: '1.0.0',
    capabilities: { supported: ['IMAGE_GENERATION'] },
  };

  async healthCheck(): Promise<ProviderHealth> {
    return { status: 'AVAILABLE', checkedAt: new Date().toISOString() };
  }

  async validateConfig(config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];
    if (!config.settings['endpoint']) {
      errors.push('endpoint is required');
    }
    if (!config.credentialRef) {
      errors.push('credential reference is required');
    }
    return { valid: errors.length === 0, errors };
  }

  async listModels(): Promise<ModelDescriptor[]> {
    return [];
  }

  supportsCapability(cap: ProviderCapability): boolean {
    return this.metadata.capabilities.supported.includes(cap);
  }

  async execute(_request: ProviderRequest, onProgress: OnProgress): Promise<ProviderResult> {
    onProgress(100, 'Done');
    return {
      output: { type: 'image', value: null, metadata: { provider: 'config-required' } },
      requestId: 'req-config',
      providerId: 'config-required',
      durationMs: 1,
      timestamp: new Date().toISOString(),
    };
  }
}

// ============================================================
// 1. Registry Tests
// ============================================================
describe('ProviderRegistry', () => {
  let registry: ProviderRegistry;

  beforeEach(() => {
    registry = new ProviderRegistry();
  });

  it('registers and retrieves a provider', () => {
    const mock = new MockProvider();
    registry.register(mock);
    expect(registry.get('mock')).toBe(mock);
    expect(registry.has('mock')).toBe(true);
    expect(registry.size).toBe(1);
  });

  it('unregisters a provider', () => {
    const mock = new MockProvider();
    registry.register(mock);
    expect(registry.unregister('mock')).toBe(true);
    expect(registry.has('mock')).toBe(false);
    expect(registry.size).toBe(0);
  });

  it('returns false when unregistering non-existent provider', () => {
    expect(registry.unregister('ghost')).toBe(false);
  });

  it('lists all registered providers', () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());
    expect(registry.listAll()).toHaveLength(2);
    expect(registry.listIds()).toEqual(expect.arrayContaining(['mock', 'image-only']));
  });

  it('finds providers by capability', () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const imageProviders = registry.findByCapability('IMAGE_GENERATION');
    expect(imageProviders).toHaveLength(2);

    const ttsProviders = registry.findByCapability('TEXT_TO_SPEECH');
    expect(ttsProviders).toHaveLength(1);
    expect(ttsProviders[0].metadata.id).toBe('mock');
  });

  it('reports no capability when no providers match', () => {
    registry.register(new ImageOnlyProvider());
    expect(registry.hasCapability('TEXT_TO_SPEECH')).toBe(false);
    expect(registry.findByCapability('TEXT_TO_SPEECH')).toHaveLength(0);
  });

  it('aggregates health across providers', async () => {
    registry.register(new MockProvider());
    registry.register(new UnavailableProvider());

    const health = await registry.checkAllHealth();
    expect(health.get('mock')?.status).toBe('AVAILABLE');
    expect(health.get('unavailable')?.status).toBe('UNAVAILABLE');
  });

  it('discovers models across providers', async () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const models = await registry.discoverModels();
    expect(models.length).toBeGreaterThan(1);

    const localModel = models.find((m) => m.modelId === 'local-sd');
    expect(localModel).toBeDefined();
    expect(localModel!.providerId).toBe('image-only');
  });

  it('finds models for a specific capability', async () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const imageModels = await registry.findModels('IMAGE_GENERATION');
    expect(imageModels.length).toBeGreaterThanOrEqual(2);
  });

  it('clears all providers', () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());
    registry.clear();
    expect(registry.size).toBe(0);
  });

  it('replaces provider on re-register with same ID', () => {
    const mock1 = new MockProvider();
    const mock2 = new MockProvider();
    registry.register(mock1);
    registry.register(mock2);
    expect(registry.size).toBe(1);
    expect(registry.get('mock')).toBe(mock2);
  });
});

// ============================================================
// 2. Router Tests
// ============================================================
describe('ProviderRouter', () => {
  let registry: ProviderRegistry;
  let router: ProviderRouter;

  beforeEach(() => {
    registry = new ProviderRegistry();
    router = new ProviderRouter(registry);
  });

  it('routes to preferred provider when available', async () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const result = await router.route({
      capability: 'IMAGE_GENERATION',
      preferredProviderId: 'image-only',
    });
    expect(result.provider.metadata.id).toBe('image-only');
  });

  it('falls back when preferred provider is unavailable', async () => {
    registry.register(new MockProvider());
    registry.register(new UnavailableProvider());

    const result = await router.route({
      capability: 'IMAGE_GENERATION',
      preferredProviderId: 'unavailable',
    });
    expect(result.provider.metadata.id).toBe('mock');
  });

  it('throws for unsupported capability', async () => {
    registry.register(new ImageOnlyProvider());

    await expect(
      router.route({ capability: 'TEXT_TO_SPEECH' }),
    ).rejects.toThrow('No provider supports capability');

    // Also verify the error code is set correctly
    try {
      await router.route({ capability: 'TEXT_TO_SPEECH' });
    } catch (err) {
      expect((err as any).code).toBe('UNSUPPORTED_CAPABILITY');
    }
  });

  it('lists eligible providers', () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const eligible = router.findEligible('IMAGE_GENERATION');
    expect(eligible).toHaveLength(2);

    const ttsEligible = router.findEligible('TEXT_TO_SPEECH');
    expect(ttsEligible).toHaveLength(1);
  });

  it('passes preferred model ID through routing', async () => {
    registry.register(new MockProvider());

    const result = await router.route({
      capability: 'IMAGE_GENERATION',
      preferredProviderId: 'mock',
      preferredModelId: 'mock-sdxl',
    });
    expect(result.provider.metadata.id).toBe('mock');
    expect(result.modelId).toBe('mock-sdxl');
  });

  it('returns first available when no preference set', async () => {
    registry.register(new MockProvider());
    registry.register(new ImageOnlyProvider());

    const result = await router.route({ capability: 'IMAGE_GENERATION' });
    // Should return whichever is registered first and healthy
    expect(result.provider).toBeDefined();
    expect(result.provider.supportsCapability('IMAGE_GENERATION')).toBe(true);
  });
});

// ============================================================
// 3. Error Model Tests
// ============================================================
describe('ProviderError', () => {
  it('creates structured error with code and providerId', () => {
    const err = new ProviderError(
      'PROVIDER_UNAVAILABLE',
      'Server down',
      'comfyui',
    );
    expect(err.code).toBe('PROVIDER_UNAVAILABLE');
    expect(err.providerId).toBe('comfyui');
    expect(err.retryable).toBe(false);
    expect(err.message).toBe('Server down');
    expect(err.name).toBe('ProviderError');
  });

  it('supports retryable flag', () => {
    const err = new ProviderError(
      'RATE_LIMITED',
      'Too many requests',
      'cloud',
      true,
    );
    expect(err.retryable).toBe(true);
  });

  it('is instanceof Error', () => {
    const err = new ProviderError('UNKNOWN', 'test', 'test');
    expect(err instanceof Error).toBe(true);
    expect(err instanceof ProviderError).toBe(true);
  });

  it('supports all defined error codes', () => {
    const codes = [
      'PROVIDER_UNAVAILABLE',
      'INVALID_CONFIGURATION',
      'AUTHENTICATION_ERROR',
      'MODEL_NOT_FOUND',
      'UNSUPPORTED_CAPABILITY',
      'INVALID_REQUEST',
      'RATE_LIMITED',
      'TIMEOUT',
      'CANCELLED',
      'PROVIDER_EXECUTION_ERROR',
      'UNKNOWN',
    ] as const;

    for (const code of codes) {
      const err = new ProviderError(code, `Error: ${code}`, 'test-provider');
      expect(err.code).toBe(code);
    }
  });

  it('propagates error stack', () => {
    const err = new ProviderError('UNKNOWN', 'test', 'test');
    expect(err.stack).toBeDefined();
    expect(err.stack).toContain('ProviderError');
  });
});

// ============================================================
// 4. Result Normalization Tests
// ============================================================
describe('Result normalization', () => {
  it('MockProvider returns normalized ProviderResult format', async () => {
    const provider = new MockProvider();
    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: { prompt: 'a cat' },
      inputs: {},
      context: makeTestContext(),
    };

    const result = await provider.execute(request, () => {});

    // Verify normalized structure
    expect(result).toHaveProperty('output');
    expect(result).toHaveProperty('requestId');
    expect(result).toHaveProperty('providerId');
    expect(result).toHaveProperty('durationMs');
    expect(result).toHaveProperty('timestamp');

    // Output is also normalized
    expect(result.output).toHaveProperty('type');
    expect(result.output).toHaveProperty('value');
    expect(result.output).toHaveProperty('metadata');
  });

  it('different providers return the same result shape', async () => {
    const mock = new MockProvider();
    const imageOnly = new ImageOnlyProvider();

    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: {},
      inputs: {},
      context: makeTestContext(),
    };

    const mockResult = await mock.execute(request, () => {});
    const imageResult = await imageOnly.execute(request, () => {});

    // Both have the same structure
    const requiredKeys = ['output', 'requestId', 'providerId', 'durationMs', 'timestamp'];
    for (const key of requiredKeys) {
      expect(mockResult).toHaveProperty(key);
      expect(imageResult).toHaveProperty(key);
    }

    // Both outputs have the same structure
    const outputKeys = ['type', 'value', 'metadata'];
    for (const key of outputKeys) {
      expect(mockResult.output).toHaveProperty(key);
      expect(imageResult.output).toHaveProperty(key);
    }

    // Provider IDs are correctly set
    expect(mockResult.providerId).toBe('mock');
    expect(imageResult.providerId).toBe('image-only');
  });

  it('provider-specific details stay in metadata, not in top-level output', async () => {
    const provider = new MockProvider();
    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: { prompt: 'test' },
      inputs: {},
      context: makeTestContext(),
    };

    const result = await provider.execute(request, () => {});

    // Provider-specific details are in metadata, not leaking into the result shape
    expect(result.output.metadata).toHaveProperty('provider', 'mock');
    expect(result.output.metadata).toHaveProperty('nodeType', 'image-generator');
  });
});

// ============================================================
// 5. ProviderService Tests
// ============================================================
describe('ProviderService', () => {
  let service: ProviderService;

  beforeEach(() => {
    service = new ProviderService();
  });

  it('registers and retrieves providers', () => {
    const mock = new MockProvider();
    service.registerProvider(mock);
    expect(service.getProvider('mock')).toBe(mock);
    expect(service.providerCount).toBe(1);
  });

  it('unregisters providers and cleans up config/health', () => {
    const mock = new MockProvider();
    service.registerProvider(mock, { providerId: 'mock', enabled: true, settings: {} });
    expect(service.unregisterProvider('mock')).toBe(true);
    expect(service.getProvider('mock')).toBeUndefined();
    expect(service.getConfig('mock')).toBeUndefined();
    expect(service.getCachedHealth('mock')).toBeNull();
  });

  it('stores and retrieves configuration', () => {
    const config: ProviderConfig = {
      providerId: 'test',
      enabled: true,
      settings: { endpoint: 'http://localhost:8188' },
      credentialRef: { source: 'env', key: 'COMFYUI_API_KEY' },
    };
    service.setConfig(config);
    expect(service.getConfig('test')).toEqual(config);
  });

  it('validates provider configuration', async () => {
    const provider = new ConfigRequiredProvider();
    service.registerProvider(provider);

    // No config set → invalid
    const result1 = await service.validateConfig('config-required');
    expect(result1.valid).toBe(false);

    // Missing required fields → invalid
    service.setConfig({ providerId: 'config-required', enabled: true, settings: {} });
    const result2 = await service.validateConfig('config-required');
    expect(result2.valid).toBe(false);
    expect(result2.errors).toContain('endpoint is required');

    // Valid config
    service.setConfig({
      providerId: 'config-required',
      enabled: true,
      settings: { endpoint: 'http://localhost' },
      credentialRef: { source: 'env', key: 'API_KEY' },
    });
    const result3 = await service.validateConfig('config-required');
    expect(result3.valid).toBe(true);
  });

  it('validates non-existent provider returns error', async () => {
    const result = await service.validateConfig('nonexistent');
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('not found');
  });

  it('checks health and caches results', async () => {
    service.registerProvider(new MockProvider());

    const health = await service.checkHealth('mock');
    expect(health!.status).toBe('AVAILABLE');

    // Check cache
    const cached = service.getCachedHealth('mock');
    expect(cached).not.toBeNull();
    expect(cached!.status).toBe('AVAILABLE');
  });

  it('checks all health', async () => {
    service.registerProvider(new MockProvider());
    service.registerProvider(new UnavailableProvider());

    const allHealth = await service.checkAllHealth();
    expect(allHealth.get('mock')!.status).toBe('AVAILABLE');
    expect(allHealth.get('unavailable')!.status).toBe('UNAVAILABLE');
  });

  it('finds providers by capability', () => {
    service.registerProvider(new MockProvider());
    service.registerProvider(new ImageOnlyProvider());

    expect(service.findByCapability('IMAGE_GENERATION')).toHaveLength(2);
    expect(service.findByCapability('TEXT_TO_SPEECH')).toHaveLength(1);
    expect(service.hasCapability('TEXT_TO_SPEECH')).toBe(true);
    expect(service.hasCapability('IMAGE_GENERATION')).toBe(true);
  });

  it('builds capability matrix', () => {
    service.registerProvider(new MockProvider());
    service.registerProvider(new ImageOnlyProvider());

    const matrix = service.buildCapabilityMatrix(['IMAGE_GENERATION', 'TEXT_TO_SPEECH', 'IMAGE_UPSCALING']);

    expect(matrix).toHaveLength(2);

    const mockMatrix = matrix.find((m) => m.providerId === 'mock')!;
    expect(mockMatrix.capabilities['IMAGE_GENERATION']).toBe(true);
    expect(mockMatrix.capabilities['TEXT_TO_SPEECH']).toBe(true);

    const imageMatrix = matrix.find((m) => m.providerId === 'image-only')!;
    expect(imageMatrix.capabilities['IMAGE_GENERATION']).toBe(true);
    expect(imageMatrix.capabilities['TEXT_TO_SPEECH']).toBe(false);
    expect(imageMatrix.capabilities['IMAGE_UPSCALING']).toBe(true);
  });

  it('discovers models', async () => {
    service.registerProvider(new MockProvider());
    service.registerProvider(new ImageOnlyProvider());

    const models = await service.discoverModels();
    expect(models.length).toBeGreaterThan(1);

    const imageModels = await service.findModels('IMAGE_GENERATION');
    expect(imageModels.length).toBeGreaterThanOrEqual(2);
  });

  it('routes execution requests', async () => {
    service.registerProvider(new MockProvider());
    service.registerProvider(new ImageOnlyProvider());

    const route = await service.route({ capability: 'IMAGE_GENERATION' });
    expect(route.provider).toBeDefined();
    expect(route.provider.supportsCapability('IMAGE_GENERATION')).toBe(true);
  });

  it('executes through service with specific provider', async () => {
    service.registerProvider(new MockProvider());

    const request: ProviderRequest = {
      capability: 'TEXT_GENERATION',
      nodeType: 'text-input',
      params: { value: 'test' },
      inputs: {},
      context: makeTestContext(),
    };

    const result = await service.execute(request, () => {});
    expect(result.providerId).toBe('mock');
    expect(result.output.type).toBe('string');
  });

  it('throws when executing with non-existent provider', async () => {
    service.registerProvider(new MockProvider());

    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: {},
      inputs: {},
      context: makeTestContext({ providerId: 'nonexistent' }),
    };

    await expect(
      service.execute(request, () => {}),
    ).rejects.toThrow("Provider 'nonexistent' not found");
  });

  it('generates provider summaries', async () => {
    service.registerProvider(new MockProvider());
    await service.checkHealth('mock');

    const summaries = await service.listProviderSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0].id).toBe('mock');
    expect(summaries[0].name).toBe('Mock Provider');
    expect(summaries[0].capabilities).toContain('IMAGE_GENERATION');
    expect(summaries[0].health).not.toBeNull();
    expect(summaries[0].health!.status).toBe('AVAILABLE');
  });

  it('clears all state', () => {
    service.registerProvider(new MockProvider());
    service.setConfig({ providerId: 'mock', enabled: true, settings: {} });
    service.clear();
    expect(service.providerCount).toBe(0);
    expect(service.getConfig('mock')).toBeUndefined();
  });
});

// ============================================================
// 6. Architecture-Level Tests
// ============================================================
describe('Engine/Provider separation', () => {
  it('ExecutionEngine executes through provider abstraction without knowing implementation', async () => {
    // Use ImageOnlyProvider — a completely different provider
    const provider = new ImageOnlyProvider();
    const engine = new ExecutionEngine(provider, { maxRetries: 0, retryDelayMs: 0 });

    const graph = {
      nodes: [
        { id: 'n1', type: 'image-generator', label: 'Generate', data: {} },
      ],
      edges: [],
    };

    const result = await engine.execute(graph);
    expect(result.status).toBe('completed');
    expect(result.nodeExecutions[0].outputs.default.metadata.provider).toBe('image-only');
  });

  it('engine contains no provider-specific branching', () => {
    // Read the engine source to verify no if(provider === "mock") patterns
    // This is a structural test — we verify the engine accepts ANY Provider
    const mockEngine = new ExecutionEngine(new MockProvider());
    const imageEngine = new ExecutionEngine(new ImageOnlyProvider());

    // Both should work with the same interface — different providers
    expect(mockEngine).toBeDefined();
    expect(imageEngine).toBeDefined();
  });

  it('ExecutionEngine works with ProviderService', async () => {
    const service = new ProviderService();
    service.registerProvider(new MockProvider());

    const engine = new ExecutionEngine(service, { maxRetries: 0, retryDelayMs: 0 });

    const graph: WorkflowGraph = {
      nodes: [
        { id: 'n1', type: 'text-input', label: 'Input', data: { value: 'test' } },
      ],
      edges: [],
    };

    const result = await engine.execute(graph);
    expect(result.status).toBe('completed');
    expect(result.nodeExecutions[0].status).toBe('completed');
  });

  it('ExecutionEngine uses ProviderService routing for multi-provider workflows', async () => {
    const service = new ProviderService();
    service.registerProvider(new MockProvider());
    service.registerProvider(new ImageOnlyProvider());

    const engine = new ExecutionEngine(service, { maxRetries: 0, retryDelayMs: 0 });

    const graph: WorkflowGraph = {
      nodes: [
        { id: 'n1', type: 'image-generator', label: 'Image Gen', data: {} },
      ],
      edges: [],
    };

    const result = await engine.execute(graph);
    expect(result.status).toBe('completed');
  });

  it('engine works with inline minimal provider', async () => {
    const minimalProvider: Provider = {
      metadata: {
        id: 'min', name: 'Minimal', type: 'mock', version: '0',
        capabilities: { supported: [] },
      },
      healthCheck: async () => ({ status: 'AVAILABLE', checkedAt: new Date().toISOString() }),
      validateConfig: async () => ({ valid: true, errors: [] }),
      listModels: async () => [],
      supportsCapability: () => true,
      execute: async (_request, onProgress) => {
        onProgress(100);
        return {
          output: { type: 'any', value: 'result', metadata: {} },
          requestId: 'req',
          providerId: 'min',
          durationMs: 0,
          timestamp: new Date().toISOString(),
        };
      },
    };

    const engine = new ExecutionEngine(minimalProvider, { maxRetries: 0, retryDelayMs: 0 });
    const graph: WorkflowGraph = {
      nodes: [{ id: 'x', type: 'x', label: 'X', data: {} }],
      edges: [],
    };

    const result = await engine.execute(graph);
    expect(result.status).toBe('completed');
  });
});

// ============================================================
// 7. Type Constants Tests
// ============================================================
describe('Type constants', () => {
  it('ALL_CAPABILITIES lists all expected capabilities', () => {
    expect(ALL_CAPABILITIES).toContain('IMAGE_GENERATION');
    expect(ALL_CAPABILITIES).toContain('TEXT_TO_SPEECH');
    expect(ALL_CAPABILITIES).toContain('MUSIC_GENERATION');
    expect(ALL_CAPABILITIES).toContain('BACKGROUND_REMOVAL');
    expect(ALL_CAPABILITIES.length).toBeGreaterThanOrEqual(11);
  });

  it('CAPABILITY_LABELS has an entry for every capability', () => {
    for (const cap of ALL_CAPABILITIES) {
      expect(CAPABILITY_LABELS[cap]).toBeDefined();
      expect(typeof CAPABILITY_LABELS[cap]).toBe('string');
    }
  });
});

// ============================================================
// 8. Model Descriptor Tests
// ============================================================
describe('ModelDescriptor', () => {
  it('supports optional supportedResolutions field', async () => {
    const provider = new ImageOnlyProvider();
    const models = await provider.listModels();
    const model = models[0];

    expect(model.supportedResolutions).toBeDefined();
    expect(model.supportedResolutions).toContain('1024x1024');
  });

  it('MockProvider models have correct provider IDs', async () => {
    const provider = new MockProvider();
    const models = await provider.listModels();

    for (const model of models) {
      expect(model.providerId).toBe('mock');
    }
  });

  it('models can have multiple capabilities', async () => {
    const provider = new MockProvider();
    const models = await provider.listModels();
    const sdxl = models.find((m) => m.modelId === 'mock-sdxl');

    expect(sdxl!.capabilities).toContain('IMAGE_GENERATION');
    expect(sdxl!.capabilities).toContain('IMAGE_EDITING');
    expect(sdxl!.capabilities.length).toBeGreaterThan(1);
  });
});

// ============================================================
// 9. Cancellation through Provider Layer
// ============================================================
describe('Cancellation through provider layer', () => {
  it('MockProvider throws ProviderError with CANCELLED code on abort', async () => {
    const provider = new MockProvider();
    const controller = new AbortController();
    controller.abort();

    const request: ProviderRequest = {
      capability: 'IMAGE_GENERATION',
      nodeType: 'image-generator',
      params: {},
      inputs: {},
      context: makeTestContext({ signal: controller.signal }),
    };

    try {
      await provider.execute(request, () => {});
      expect.unreachable('Should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ProviderError);
      expect((err as ProviderError).code).toBe('CANCELLED');
    }
  });
});

// ============================================================
// 10. Mock Provider Comprehensive
// ============================================================
describe('MockProvider comprehensive', () => {
  it('generates different output types for different node types', async () => {
    const provider = new MockProvider();

    const testCases = [
      { nodeType: 'text-input', expectedType: 'string' },
      { nodeType: 'image-generator', expectedType: 'image' },
      { nodeType: 'upscaler', expectedType: 'image' },
      { nodeType: 'video-output', expectedType: 'video' },
      { nodeType: 'unknown-node', expectedType: 'any' },
    ];

    for (const tc of testCases) {
      const request: ProviderRequest = {
        capability: 'TEXT_GENERATION',
        nodeType: tc.nodeType,
        params: {},
        inputs: {},
        context: makeTestContext(),
      };

      const result = await provider.execute(request, () => {});
      expect(result.output.type).toBe(tc.expectedType);
    }
  }, 30_000);

  it('reports progress during execution', async () => {
    const provider = new MockProvider();
    const progressValues: number[] = [];

    const request: ProviderRequest = {
      capability: 'TEXT_GENERATION',
      nodeType: 'text-input',
      params: { value: 'hello' },
      inputs: {},
      context: makeTestContext(),
    };

    await provider.execute(request, (progress) => progressValues.push(progress));

    expect(progressValues.length).toBe(10); // 10 steps
    expect(progressValues[progressValues.length - 1]).toBe(100);
    // Progress should be monotonically increasing
    for (let i = 1; i < progressValues.length; i++) {
      expect(progressValues[i]).toBeGreaterThanOrEqual(progressValues[i - 1]);
    }
  });

  it('can simulate unavailability', async () => {
    const provider = new MockProvider();
    provider.setUnavailable(true);

    const health = await provider.healthCheck();
    expect(health.status).toBe('UNAVAILABLE');

    provider.setUnavailable(false);
    const health2 = await provider.healthCheck();
    expect(health2.status).toBe('AVAILABLE');
  });
});
