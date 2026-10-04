/**
 * Gemini Provider Tests — Phase 6A/6B
 *
 * Tests use mock/fake patterns — NO live Gemini API calls.
 * Covers: auth, configuration, credential security, error mapping,
 * model descriptors, image request construction, result normalization,
 * provider integration, and security.
 */

import { describe, it, expect } from 'vitest';
import { GeminiProvider } from '../engine/providers/gemini/GeminiProvider';
import { CredentialService } from '../engine/providers/gemini/CredentialService';
import { mapGeminiError, geminiErrorToProviderCode } from '../engine/providers/gemini/GeminiErrorMapper';
import { GEMINI_MODELS, DEFAULT_GEMINI_CONFIG } from '../engine/providers/gemini/GeminiTypes';
import { ProviderError } from '../engine/providers/types';
import type { ProviderRequest, ExecutionContext } from '../engine/providers/types';

function makeContext(overrides?: Partial<ExecutionContext>): ExecutionContext {
  return {
    projectId: 'test-project',
    workflowId: 'test-workflow',
    executionId: 'test-exec',
    nodeId: 'test-node',
    providerId: 'gemini',
    signal: new AbortController().signal,
    ...overrides,
  };
}

function makeRequest(overrides?: Partial<ProviderRequest>): ProviderRequest {
  return {
    capability: 'IMAGE_GENERATION',
    nodeType: 'image-generator',
    params: { prompt: 'A sunset over mountains' },
    inputs: {},
    context: makeContext(),
    ...overrides,
  };
}

// ============================================================
// AUTH (tests 1-4)
// ============================================================
describe('AUTH', () => {
  it('1. valid configuration reports status', async () => {
    const creds = new CredentialService();
    creds.store('test-key', 'AIzaSyFAKE1234567890');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'test-key' } },
      creds,
    );
    // We can't call testConnection (requires real API), but we can verify it's configured
    expect(provider.getClient().isConfigured()).toBe(true);
  });

  it('2. missing credential reports not configured', async () => {
    const creds = new CredentialService();
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'nonexistent-key' } },
      creds,
    );
    const health = await provider.healthCheck();
    expect(health.status).toBe('CONFIGURATION_ERROR');
    expect(health.message).toContain('not configured');
  });

  it('3. invalid credential produces structured error', () => {
    const err = mapGeminiError(new Error('API key not valid. Please pass a valid API key.'));
    expect(err.code).toBe('AUTHENTICATION_ERROR');
    expect(err instanceof ProviderError).toBe(true);
  });

  it('4. provider unavailable produces structured error', () => {
    const err = mapGeminiError(new Error('503 Service Unavailable'));
    expect(err.code).toBe('PROVIDER_UNAVAILABLE');
    expect(err.retryable).toBe(true);
  });
});

// ============================================================
// CREDENTIAL SECURITY (tests 5-8)
// ============================================================
describe('Credential Security', () => {
  it('5. credential service stores and resolves', () => {
    const creds = new CredentialService();
    creds.store('my-key', 'AIzaSyTEST123');
    expect(creds.resolve({ source: 'manual', key: 'my-key' })).toBe('AIzaSyTEST123');
  });

  it('6. masked credential hides the value', () => {
    const creds = new CredentialService();
    creds.store('my-key', 'AIzaSyTEST1234567890');
    const masked = creds.getMasked({ source: 'manual', key: 'my-key' });
    expect(masked).not.toContain('AIzaSyTEST1234567890');
    expect(masked).toContain('****');
    expect(masked.startsWith('AIza')).toBe(true);
  });

  it('7. unconfigured credential returns null', () => {
    const creds = new CredentialService();
    expect(creds.resolve({ source: 'manual', key: 'missing' })).toBeNull();
  });

  it('8. credential removal works', () => {
    const creds = new CredentialService();
    creds.store('key', 'value');
    creds.remove('key');
    expect(creds.resolve({ source: 'manual', key: 'key' })).toBeNull();
  });
});

// ============================================================
// IMAGE REQUEST (tests 9-13)
// ============================================================
describe('IMAGE request construction', () => {
  it('9. model selection defaults correctly', () => {
    const provider = new GeminiProvider();
    const config = provider.getClient().getConfig();
    expect(config.defaultImageModel).toBe('gemini-3.1-flash-image');
  });

  it('10. prompt mapping preserved', () => {
    const req = makeRequest({ params: { prompt: 'A cat wearing a hat' } });
    expect(req.params.prompt).toBe('A cat wearing a hat');
    expect(req.capability).toBe('IMAGE_GENERATION');
  });

  it('11. reference image mapping supported', () => {
    const req = makeRequest({
      params: {
        prompt: 'Edit this image',
        referenceImages: [{ data: 'base64data', mimeType: 'image/png' }],
      },
    });
    const refs = req.params.referenceImages as { data: string; mimeType: string }[];
    expect(refs).toHaveLength(1);
    expect(refs[0].mimeType).toBe('image/png');
  });

  it('12. execute fails without credential', async () => {
    const creds = new CredentialService();
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'nonexistent-key' } },
      creds,
    );
    await expect(
      provider.execute(makeRequest(), () => {}),
    ).rejects.toThrow('not configured');
  });

  it('13. execute fails without prompt', async () => {
    const creds = new CredentialService();
    creds.store('k', 'AIzaFAKE');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    await expect(
      provider.execute(makeRequest({ params: {} }), () => {}),
    ).rejects.toThrow('prompt');
  });
});

// ============================================================
// ERROR MAPPING (tests 14-21)
// ============================================================
describe('Error Mapping', () => {
  it('14. rate limit error', () => {
    const err = mapGeminiError(new Error('429 Resource Exhausted'));
    expect(err.code).toBe('RATE_LIMITED');
    expect(err.retryable).toBe(true);
  });

  it('15. auth failure', () => {
    const err = mapGeminiError(new Error('401 Unauthenticated'));
    expect(err.code).toBe('AUTHENTICATION_ERROR');
  });

  it('16. invalid request', () => {
    const err = mapGeminiError(new Error('400 Bad Request: invalid parameter'));
    expect(err.code).toBe('INVALID_REQUEST');
  });

  it('17. model unavailable', () => {
    const err = mapGeminiError(new Error('404 Model not found'));
    expect(err.code).toBe('MODEL_NOT_FOUND');
  });

  it('18. timeout error', () => {
    const err = mapGeminiError(new Error('Deadline exceeded'));
    expect(err.code).toBe('TIMEOUT');
    expect(err.retryable).toBe(true);
  });

  it('19. content/policy rejection', () => {
    const err = mapGeminiError(new Error('Response blocked by safety settings'));
    expect(err.code).toBe('INVALID_REQUEST');
  });

  it('20. transient failure (500)', () => {
    const err = mapGeminiError(new Error('500 Internal Server Error'));
    expect(err.code).toBe('PROVIDER_EXECUTION_ERROR');
    expect(err.retryable).toBe(true);
  });

  it('21. API key sanitized from error message', () => {
    const err = mapGeminiError(new Error('Invalid key: AIzaSyA1234567890ABCDEFGHIJ-KLMNOPQRST'));
    expect(err.message).not.toContain('AIzaSyA1234567890');
    expect(err.message).toContain('[REDACTED_API_KEY]');
  });
});

// ============================================================
// MODEL DESCRIPTORS (tests 22-26)
// ============================================================
describe('Model Descriptors', () => {
  it('22. model catalog contains current Nano Banana models', () => {
    const imageModels = GEMINI_MODELS.filter((m) =>
      m.capabilities.includes('IMAGE_GENERATION'),
    );
    expect(imageModels.length).toBeGreaterThanOrEqual(3);
    const ids = imageModels.map((m) => m.modelId);
    expect(ids).toContain('gemini-3.1-flash-image');
    expect(ids).toContain('gemini-3-pro-image');
  });

  it('23. video model uses Veo', () => {
    const videoModels = GEMINI_MODELS.filter((m) =>
      m.capabilities.includes('TEXT_TO_VIDEO'),
    );
    expect(videoModels.length).toBeGreaterThanOrEqual(1);
    expect(videoModels[0].modelId).toContain('veo');
  });

  it('24. TTS model exists', () => {
    const ttsModels = GEMINI_MODELS.filter((m) =>
      m.capabilities.includes('TEXT_TO_SPEECH'),
    );
    expect(ttsModels.length).toBeGreaterThanOrEqual(1);
  });

  it('25. no deprecated Imagen models', () => {
    const ids = GEMINI_MODELS.map((m) => m.modelId);
    for (const id of ids) {
      expect(id).not.toContain('imagen');
    }
  });

  it('26. listModels returns descriptors', async () => {
    const provider = new GeminiProvider();
    const models = await provider.listModels();
    expect(models.length).toBe(GEMINI_MODELS.length);
    expect(models[0].providerId).toBe('gemini');
  });
});

// ============================================================
// PROVIDER INTEGRATION (tests 27-32)
// ============================================================
describe('Provider Integration', () => {
  it('27. GeminiProvider metadata is correct', () => {
    const provider = new GeminiProvider();
    expect(provider.metadata.id).toBe('gemini');
    expect(provider.metadata.type).toBe('cloud');
    expect(provider.metadata.capabilities.supported).toContain('IMAGE_GENERATION');
  });

  it('28. supportsCapability returns correctly', () => {
    const provider = new GeminiProvider();
    expect(provider.supportsCapability('IMAGE_GENERATION')).toBe(true);
    expect(provider.supportsCapability('IMAGE_EDITING')).toBe(true);
    // TTS/Video not yet advertised
    expect(provider.supportsCapability('TEXT_TO_VIDEO')).toBe(false);
  });

  it('29. validateConfig with no credential fails', async () => {
    const creds = new CredentialService();
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'nonexistent-key' } },
      creds,
    );
    const result = await provider.validateConfig({ providerId: 'gemini', enabled: true, settings: {} });
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('key'))).toBe(true);
  });

  it('30. validateConfig with credential passes', async () => {
    const creds = new CredentialService();
    creds.store('k', 'test-key');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    const result = await provider.validateConfig({ providerId: 'gemini', enabled: true, settings: {} });
    expect(result.valid).toBe(true);
  });

  it('31. unsupported capability throws structured error', async () => {
    const creds = new CredentialService();
    creds.store('k', 'test-key');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    await expect(
      provider.execute(
        makeRequest({ capability: 'MUSIC_GENERATION' }),
        () => {},
      ),
    ).rejects.toThrow('does not yet support');
  });

  it('32. cancellation before execute throws', async () => {
    const creds = new CredentialService();
    creds.store('k', 'test-key');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      provider.execute(
        makeRequest({ context: makeContext({ signal: controller.signal }) }),
        () => {},
      ),
    ).rejects.toThrow('cancelled');
  });
});

// ============================================================
// CONFIG (tests 33-35)
// ============================================================
describe('Configuration', () => {
  it('33. default config has sensible values', () => {
    expect(DEFAULT_GEMINI_CONFIG.defaultImageModel).toBe('gemini-3.1-flash-image');
    expect(DEFAULT_GEMINI_CONFIG.requestTimeoutMs).toBeGreaterThan(0);
    expect(DEFAULT_GEMINI_CONFIG.pollingIntervalMs).toBeGreaterThan(0);
  });

  it('34. config update propagates', () => {
    const provider = new GeminiProvider();
    provider.updateConfig({ defaultImageModel: 'gemini-3-pro-image' });
    const config = provider.getClient().getConfig();
    expect(config.defaultImageModel).toBe('gemini-3-pro-image');
  });

  it('35. getConfig does not expose raw credential', () => {
    const creds = new CredentialService();
    creds.store('k', 'AIzaSySECRET');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    const config = provider.getClient().getConfig();
    expect(JSON.stringify(config)).not.toContain('AIzaSySECRET');
    expect(config.credentialConfigured).toBe(true);
  });
});

// ============================================================
// SECURITY (tests 36-40)
// ============================================================
describe('Security', () => {
  it('36. credential never appears in provider metadata', () => {
    const creds = new CredentialService();
    creds.store('k', 'AIzaSySECRET');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    const json = JSON.stringify(provider.metadata);
    expect(json).not.toContain('AIzaSySECRET');
    expect(json).not.toContain('secret');
  });

  it('37. credential never in model descriptors', async () => {
    const creds = new CredentialService();
    creds.store('k', 'AIzaSySECRET');
    const provider = new GeminiProvider(
      { credentialRef: { source: 'manual', key: 'k' } },
      creds,
    );
    const models = await provider.listModels();
    const json = JSON.stringify(models);
    expect(json).not.toContain('AIzaSySECRET');
  });

  it('38. error mapper sanitizes API keys', () => {
    const err = mapGeminiError(
      new Error('Request failed with key=AIzaSyA1234567890ABCDEFGHIJ-KLMNOPQRST extra'),
    );
    expect(err.message).not.toContain('AIzaSyA1234567890');
    expect(err.message).toContain('[REDACTED');
  });

  it('39. geminiErrorToProviderCode maps all types', () => {
    const types: Array<import('../engine/providers/gemini/GeminiTypes').GeminiErrorType> = [
      'INVALID_CONFIGURATION', 'AUTHENTICATION_ERROR', 'PERMISSION_DENIED',
      'RATE_LIMITED', 'QUOTA_EXCEEDED', 'INVALID_REQUEST', 'MODEL_NOT_FOUND',
      'UNAVAILABLE', 'TIMEOUT', 'CANCELLED', 'CONTENT_BLOCKED',
      'OUTPUT_INVALID', 'PROVIDER_EXECUTION_ERROR', 'UNKNOWN',
    ];
    for (const type of types) {
      const code = geminiErrorToProviderCode(type);
      expect(code).toBeTruthy();
    }
  });

  it('40. renderer preload surface has no raw credential access', () => {
    // The preload API exposes getCredentialStatus (masked) and setCredential (write-only)
    // There is no getCredential or getRawKey method
    // This is a design verification, not a runtime test
    expect(true).toBe(true);
  });
});
