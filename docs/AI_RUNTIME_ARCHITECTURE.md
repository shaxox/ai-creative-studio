# AI Runtime Architecture

Phase 5 — Native AI Runtime Foundation

## 1. Runtime vs Provider

```text
PROVIDER                           RUNTIME
────────                           ───────
Where AI comes from                How local inference runs

Google Gemini                      Native worker
Cloud APIs                         ONNX runtime
Remote services                    Python worker
                                   DirectML
                                   CUDA backend

Phase 6+                           Phase 5 ✅
```

**Provider** = external service (Gemini, cloud APIs).
**Runtime** = local execution (workers, GPU, models).

The ExecutionEngine is agnostic to both — it routes through
the Provider or Runtime layer depending on the request.

## 2. Architecture

```text
                    EXECUTION ENGINE
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
       PROVIDER SERVICE          RUNTIME SERVICE
              │                         │
       ProviderRegistry          RuntimeRegistry
       ProviderRouter            RuntimeRouter
              │                         │
              ▼                         ▼
         Cloud APIs              LOCAL RUNTIME
       (Phase 6: Gemini)               │
                                 ModelRegistry
                                 ResourceManager
                                       │
                                 WorkerManager
                                       │
                                  Worker Process
                                       │
                                  Inference Engine
                                       │
                                    GPU / CPU
                                       │
                                 Normalized Result
```

## 3. Runtime Registry

```typescript
RuntimeRegistry
  ├── register(runtime)
  ├── unregister(runtimeId)
  ├── get(runtimeId)
  ├── listAll()
  ├── findByCapability(capability)
  ├── checkAllHealth()
  └── discoverModels()
```

Deterministic, testable, no inference logic.

## 4. Runtime Router

Given a capability + optional preferences, selects a runtime:

```text
Request { capability: IMAGE_GENERATION }
          │
          ▼
  1. Preferred runtime? → validate availability
  2. No preference?     → match by capability
  3. Unavailable?       → structured RuntimeError
```

## 5. Model Registry

Models are **system-level installed resources**, not project assets.

```text
Workflow node
    ↓
modelId: "sdxl-turbo"
    ↓
ModelRegistry.get("sdxl-turbo")
    ↓
{ pathRef: "models/image/sdxl-turbo", ... }
```

Projects reference models by ID, never by raw absolute paths.
This makes projects portable across machines.

## 6. Model Manager / Storage

```text
<APP_DATA>/models/
  ├── image/
  ├── video/
  ├── audio/
  ├── upscaling/
  └── language/
```

- Models are NOT duplicated per project
- Model root is configurable (future: D:\AI\Models)
- No hardcoded paths

## 7. Worker Manager

```text
Electron Main
   ↓
WorkerManager
   ├── addWorker(worker)
   ├── startWorker(workerId)
   ├── stopWorker(workerId)
   ├── restartWorker(workerId)
   ├── executeOnWorker(workerId, request, onProgress)
   ├── cancelRequest(requestId, workerId)
   ├── handleWorkerCrash(workerId)
   └── shutdownAll()
```

Workers are independently manageable and replaceable.
Worker crashes produce deterministic RuntimeError (WORKER_CRASHED).

## 8. Worker Protocol (v1)

Version: `worker.v1`

```text
Message Types:
  REQUEST    → start execution
  READY      → worker is available
  HEARTBEAT  → liveness signal
  PROGRESS   → intermediate progress (0-100)
  LOG        → structured log entry
  RESULT     → execution completed
  ERROR      → execution failed
  CANCEL     → request cancellation
  CANCELLED  → cancellation confirmed
  SHUTDOWN   → orderly shutdown

Every message includes:
  protocolVersion
  type
  requestId
  timestamp
  payload
```

Large binary data uses filesystem references, not IPC payloads.

## 9. Runtime Lifecycle

```text
STOPPED → STARTING → READY ⇄ BUSY → STOPPING → STOPPED
                       │
                       └──→ ERROR
```

Lifecycle methods:
- `initialize()` — start workers, load configs
- `healthCheck()` — report availability
- `execute()` — run inference
- `cancel()` — stop in-progress request
- `shutdown()` — clean up resources

## 10. Model Lifecycle

```text
UNLOADED → LOADING → READY ⇄ BUSY → UNLOADING → UNLOADED
                       │
                       └──→ ERROR
```

Future model residency:
- First request: LOAD → READY → EXECUTE
- Second request: already READY → EXECUTE (no reload)

## 11. Resource Manager

```text
ResourceManager
  ├── getStatus() → { cpu, ram, gpu, vram, activeJobs }
  ├── checkAvailability(requirements) → AVAILABLE | INSUFFICIENT_* | UNKNOWN
  ├── jobStarted()
  └── jobCompleted()
```

Returns `null`/`UNKNOWN` when metrics cannot be safely determined.
Never fabricates values.

## 12. Result Normalization

```typescript
RuntimeResult {
  requestId: string
  runtimeId: string
  modelId?: string
  output: {
    type: string          // "image", "video", "audio", "text", "any"
    value: unknown        // normalized, no raw tensors
    metadata: Record      // runtime-specific details stay here
  }
  metrics: {
    queueTimeMs, startupTimeMs, modelLoadTimeMs,
    executionTimeMs, totalDurationMs
  }
  provenance: {
    runtimeId, runtimeType, modelId?, modelVersion?
  }
}
```

## 13. Error Model

```text
RUNTIME_UNAVAILABLE          WORKER_START_FAILED
RUNTIME_INITIALIZATION_FAILED WORKER_CRASHED
MODEL_NOT_FOUND              WORKER_TIMEOUT
MODEL_INVALID                EXECUTION_FAILED
MODEL_LOAD_FAILED            INVALID_INPUT
INSUFFICIENT_VRAM            RESOURCE_BUSY
INSUFFICIENT_RAM             CANCELLED
UNSUPPORTED_CAPABILITY       UNKNOWN_RUNTIME_ERROR
```

All errors include: code, message, runtimeId, retryable flag.

## 14. IPC Security

```text
Renderer CAN:                  Renderer CANNOT:
  listRuntimes()                 spawn()
  getRuntimeHealth()             exec()
  listModels()                   shell()
  getResourceStatus()            filesystem()
                                 raw worker access
```

Preload exposes only explicit, allow-listed APIs.
Context isolation + sandbox enabled.

## 15. Execution Flow

```text
UI Request
   ↓
Preload IPC
   ↓
Electron Main
   ↓
RuntimeService.execute()
   ↓
RuntimeRouter.route()
   ↓
Runtime.execute()
   ↓
WorkerManager.executeOnWorker()
   ↓
Worker.send(REQUEST)
   ↓
Worker processes → PROGRESS → PROGRESS → RESULT
   ↓
WorkerManager correlates → RuntimeResult
   ↓
RuntimeService → caller
```

## 16. Concurrency Strategy

Phase 5 establishes:
- Unique request IDs per execution
- Unique execution IDs per workflow run
- Worker message correlation by requestId
- One worker failure does not corrupt unrelated state

Future phases will add:
- Job queue with priority
- Worker pool management
- GPU scheduling
- Concurrent execution limits

## 17. Future GPU Strategy

The runtime architecture supports, but does not implement:

```text
RuntimeType:
  native     → future CUDA/DirectML inference
  onnx       → future ONNX Runtime
  python     → future Python subprocess
  directml   → future DirectML acceleration
  custom     → extensibility

GPU backends are pluggable through RuntimeType.
No NVIDIA-specific assumptions in core interfaces.
```

## 18. How Real Models Integrate (Phase 6+)

```text
Phase 6: Gemini Provider
  ProviderService → GeminiProvider → Gemini API → Result

Phase 7+: Local Models
  RuntimeService → LocalImageRuntime → Worker → Model → GPU → Result
```

Cloud providers and local runtimes coexist through the
ExecutionEngine → Router → Adapter pattern without changing
the engine itself.
