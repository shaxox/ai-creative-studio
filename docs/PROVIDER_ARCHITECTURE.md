# Provider Architecture

> Phase 4 — Production-grade provider abstraction and routing.

## Overview

The provider architecture decouples the **execution engine** from any specific AI backend. Providers are plug-in components that implement a standard contract, enabling the system to use Mock, ComfyUI, Local AI, or Cloud AI providers interchangeably.

```
                    EXECUTION ENGINE
                           │
                     ProviderService
                           │
                    PROVIDER ROUTER
                           │
             ┌─────────────┼─────────────┐
             ▼             ▼             ▼
          MOCK          COMFYUI         CLOUD
             │             │             │
             ▼             ▼             ▼
         Test Data      Workflows       APIs
```

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    Renderer (React)                              │
│   ┌──────────────────────────────────────────────────────────┐  │
│   │  Zustand Store  │  Components  │  Node Editor             │  │
│   └──────────────────────────────────────────────────────────┘  │
└─────────────────────────┬───────────────────────────────────────┘
                          │ IPC (contextBridge)
                          │ providers:list / providers:health / etc.
┌─────────────────────────┴───────────────────────────────────────┐
│                    Main Process (Electron)                       │
│                                                                  │
│   ┌──────────────────────────────────────────┐                  │
│   │          ProviderService (facade)         │                  │
│   │                                           │                  │
│   │   ┌─────────────────────────────────┐    │                  │
│   │   │      ProviderRegistry           │    │                  │
│   │   │  - register / unregister        │    │                  │
│   │   │  - capability queries           │    │                  │
│   │   │  - model discovery              │    │                  │
│   │   │  - health aggregation           │    │                  │
│   │   └─────────────────────────────────┘    │                  │
│   │                                           │                  │
│   │   ┌─────────────────────────────────┐    │                  │
│   │   │       ProviderRouter            │    │                  │
│   │   │  - capability matching          │    │                  │
│   │   │  - health-aware selection       │    │                  │
│   │   │  - preferred provider/model     │    │                  │
│   │   └─────────────────────────────────┘    │                  │
│   │                                           │                  │
│   │   ┌─────────────────────────────────┐    │                  │
│   │   │       Config Store              │    │                  │
│   │   │  - provider configs             │    │                  │
│   │   │  - credential references        │    │                  │
│   │   │  - health cache                 │    │                  │
│   │   └─────────────────────────────────┘    │                  │
│   └──────────────────────────────────────────┘                  │
│                          │                                       │
│             ┌────────────┼────────────┐                          │
│             ▼            ▼            ▼                          │
│       MockProvider  (ComfyUI)    (Cloud)                        │
│                    (Phase 5+)   (Phase 6+)                      │
└──────────────────────────────────────────────────────────────────┘
```

## Provider Contract

Every provider implements the `Provider` interface:

```typescript
interface Provider {
  readonly metadata: ProviderMetadata;
  healthCheck(): Promise<ProviderHealth>;
  validateConfig(config: ProviderConfig): Promise<{ valid: boolean; errors: string[] }>;
  listModels(): Promise<ModelDescriptor[]>;
  supportsCapability(capability: ProviderCapability): boolean;
  execute(request: ProviderRequest, onProgress: OnProgress): Promise<ProviderResult>;
}
```

### Design Principles

- **Small interface** — only essential methods
- **Capability-aware** — providers declare what they can do
- **Health-aware** — providers report availability
- **Normalized outputs** — no provider-specific leakage into the core
- **Async-first** — all operations return Promises

## Registry

`ProviderRegistry` is the central store for all provider instances.

| Method | Purpose |
|--------|---------|
| `register(provider)` | Add or replace a provider |
| `unregister(providerId)` | Remove a provider |
| `get(providerId)` | Get provider by ID |
| `listAll()` | List all providers |
| `findByCapability(cap)` | Find providers supporting a capability |
| `checkAllHealth()` | Aggregate health status |
| `discoverModels()` | Discover all models across providers |
| `findModels(cap)` | Find models for a specific capability |

**No provider-specific execution logic** lives in the registry.

## Router

`ProviderRouter` resolves which provider should handle a request.

**Resolution order:**
1. If `preferredProviderId` is set and supports the capability → use it
2. Otherwise, find any available provider that supports the capability
3. If none found → throw `UNSUPPORTED_CAPABILITY`

Phase 4 supports:
- ✅ Capability matching
- ✅ Provider availability (health-based)
- ✅ Model availability
- ✅ Explicit user/provider selection
- ❌ Autonomous provider selection (future)
- ❌ Cost optimization (future)

## Capability System

Capabilities are explicit string literals:

| Capability | Description |
|-----------|-------------|
| `IMAGE_GENERATION` | Generate images from text/parameters |
| `IMAGE_EDITING` | Edit/modify existing images |
| `IMAGE_UPSCALING` | Upscale image resolution |
| `IMAGE_TO_VIDEO` | Animate images into video |
| `TEXT_TO_VIDEO` | Generate video from text |
| `TEXT_TO_SPEECH` | Convert text to spoken audio |
| `MUSIC_GENERATION` | Generate music tracks |
| `SOUND_EFFECT_GENERATION` | Generate sound effects |
| `TEXT_GENERATION` | Generate/process text |
| `BACKGROUND_REMOVAL` | Remove image backgrounds |
| `COMPOSITING` | Composite multiple visual elements |

### Capability Discovery

```typescript
// "Which providers can generate images?"
const providers = registry.findByCapability('IMAGE_GENERATION');

// "Does any provider support TTS?"
const hasTTS = registry.hasCapability('TEXT_TO_SPEECH');

// Build a capability matrix
const matrix = service.buildCapabilityMatrix([
  'IMAGE_GENERATION',
  'TEXT_TO_SPEECH',
  'VIDEO_GENERATION',
]);
```

## Model System

`ModelDescriptor` describes a model available through a provider:

```typescript
interface ModelDescriptor {
  modelId: string;
  providerId: ProviderId;
  displayName: string;
  capabilities: ProviderCapability[];
  inputTypes: string[];
  outputTypes: string[];
  supportedResolutions?: string[];
  metadata: Record<string, unknown>;
}
```

Models are **dynamically discovered** — providers expose their available models at runtime. No hardcoded model lists.

## Error Model

Structured error codes enable the execution engine to distinguish errors without parsing strings:

| Code | Meaning | Retryable? |
|------|---------|-----------|
| `PROVIDER_UNAVAILABLE` | Provider is down or unreachable | Maybe |
| `INVALID_CONFIGURATION` | Config is wrong or missing | No |
| `AUTHENTICATION_ERROR` | Credentials invalid | No |
| `MODEL_NOT_FOUND` | Requested model doesn't exist | No |
| `UNSUPPORTED_CAPABILITY` | No provider supports this | No |
| `INVALID_REQUEST` | Malformed request parameters | No |
| `RATE_LIMITED` | Too many requests | Yes |
| `TIMEOUT` | Operation timed out | Yes |
| `CANCELLED` | User/system cancelled | No |
| `PROVIDER_EXECUTION_ERROR` | Provider-internal failure | Maybe |
| `UNKNOWN` | Unclassified error | Maybe |

```typescript
class ProviderError extends Error {
  readonly code: ProviderErrorCode;
  readonly providerId: ProviderId;
  readonly retryable: boolean;
}
```

## Credential Boundary

**Security rules:**

1. ❌ NEVER store raw API keys in workflow JSON, node definitions, Redux/Zustand state, logs, execution results, or source code
2. ✅ Use `CredentialRef` — a reference to credentials stored outside the app state
3. ✅ Provider configurations use `credentialRef: { source: 'env' | 'keychain' | 'config-file', key: string }`
4. ✅ Provider execution stays behind controlled IPC boundaries
5. ✅ Renderer cannot access provider credentials or arbitrary networking

```typescript
interface CredentialRef {
  source: 'env' | 'keychain' | 'config-file';
  key: string;
}
```

## IPC Surface

Provider operations are exposed to the renderer through controlled IPC handlers:

| Channel | Purpose |
|---------|---------|
| `providers:list` | List all providers with capabilities/health |
| `providers:health` | Check health for one/all providers |
| `providers:capabilities` | Query capability support |
| `providers:models` | Discover available models |
| `providers:validateConfig` | Validate provider configuration |

**Execution** is NOT directly exposed — it goes through the execution engine.

## Result Normalization

All providers return a normalized `ProviderResult`:

```
Provider-specific response
        ↓
Provider Adapter (inside provider.execute())
        ↓
Normalized ProviderResult
        ↓
Execution Engine (no provider knowledge)
```

```typescript
interface ProviderResult {
  output: ProviderOutput;   // { type, value, metadata }
  requestId: string;
  providerId: ProviderId;
  modelId?: string;
  durationMs: number;
  timestamp: string;
}
```

The execution engine and workflow system operate exclusively on `ProviderResult` and `ProviderOutput` — never on provider-specific response shapes.

## How ComfyUI Will Plug In (Phase 5)

```typescript
class ComfyUIProvider implements Provider {
  readonly metadata: ProviderMetadata = {
    id: 'comfyui',
    name: 'ComfyUI',
    type: 'comfyui',
    version: '1.0.0',
    capabilities: {
      supported: ['IMAGE_GENERATION', 'IMAGE_EDITING', 'IMAGE_UPSCALING', 'IMAGE_TO_VIDEO'],
    },
  };

  async healthCheck(): Promise<ProviderHealth> {
    // GET /system_stats → check connectivity
  }

  async listModels(): Promise<ModelDescriptor[]> {
    // GET /object_info → list available checkpoints
  }

  async execute(request: ProviderRequest, onProgress: OnProgress): Promise<ProviderResult> {
    // 1. Convert ProviderRequest → ComfyUI workflow JSON
    // 2. POST /prompt → submit workflow
    // 3. WebSocket /ws → monitor progress
    // 4. GET /history → retrieve result
    // 5. Convert ComfyUI response → ProviderResult
  }
}
```

**Registration:**
```typescript
const comfyui = new ComfyUIProvider({ endpoint: 'http://localhost:8188' });
providerService.registerProvider(comfyui, {
  providerId: 'comfyui',
  enabled: true,
  settings: { endpoint: 'http://localhost:8188' },
});
```

After registration, the execution engine can route IMAGE_GENERATION requests to ComfyUI automatically — no engine changes needed.

## File Structure

```
src/engine/providers/
├── index.ts              # Barrel export
├── types.ts              # All provider domain types
├── ProviderRegistry.ts   # Provider registration & discovery
├── ProviderRouter.ts     # Capability-based routing
├── ProviderService.ts    # Coordinating facade
└── MockProvider.ts       # Development/test provider
```
