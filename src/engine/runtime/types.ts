/**
 * Runtime Domain Types — Production-grade local AI runtime abstraction.
 *
 * PROVIDER vs RUNTIME:
 * - Provider: WHERE an AI service comes from (Gemini, cloud APIs)
 * - Runtime: HOW local inference is executed (workers, GPU, models)
 *
 * This module defines the complete type system for the runtime layer.
 * Runtime-specific details NEVER leak into the execution engine.
 */

// ============================================================
// Identity
// ============================================================

export type RuntimeId = string;

export type RuntimeType =
  | 'fake'          // Phase 5 test/dev runtime
  | 'native'        // future native inference
  | 'onnx'          // future ONNX runtime
  | 'python'        // future Python-backed
  | 'directml'      // future DirectML
  | 'custom';       // extensibility

// ============================================================
// Capabilities (shared vocabulary with Provider layer)
// ============================================================

export type RuntimeCapability =
  | 'IMAGE_GENERATION'
  | 'IMAGE_EDITING'
  | 'IMAGE_UPSCALING'
  | 'IMAGE_TO_VIDEO'
  | 'TEXT_TO_VIDEO'
  | 'TEXT_TO_SPEECH'
  | 'MUSIC_GENERATION'
  | 'SOUND_EFFECT_GENERATION'
  | 'TEXT_GENERATION';

// ============================================================
// Status / Health / Lifecycle
// ============================================================

export type RuntimeStatus =
  | 'STOPPED'
  | 'STARTING'
  | 'READY'
  | 'BUSY'
  | 'STOPPING'
  | 'ERROR'
  | 'UNKNOWN';

export type RuntimeHealthStatus =
  | 'HEALTHY'
  | 'DEGRADED'
  | 'UNAVAILABLE'
  | 'ERROR';

export interface RuntimeHealth {
  status: RuntimeHealthStatus;
  runtimeStatus: RuntimeStatus;
  message?: string;
  checkedAt: string;
  latencyMs?: number;
}

// ============================================================
// Metadata
// ============================================================

export interface RuntimeMetadata {
  id: RuntimeId;
  name: string;
  type: RuntimeType;
  version: string;
  description?: string;
  capabilities: RuntimeCapability[];
}

// ============================================================
// Configuration
// ============================================================

export interface RuntimeConfig {
  runtimeId: RuntimeId;
  enabled: boolean;
  settings: Record<string, unknown>;
}

// ============================================================
// Models
// ============================================================

export type ModelStatus =
  | 'NOT_INSTALLED'
  | 'INSTALLED'
  | 'INVALID'
  | 'DISABLED'
  | 'UNKNOWN';

export type ModelLifecycleState =
  | 'UNLOADED'
  | 'LOADING'
  | 'READY'
  | 'BUSY'
  | 'UNLOADING'
  | 'ERROR';

export interface RuntimeModel {
  modelId: string;
  displayName: string;
  runtimeId: RuntimeId;
  capabilities: RuntimeCapability[];
  format: string;
  version: string;
  pathRef: string;            // logical path reference, NOT raw absolute path
  estimatedSizeBytes?: number;
  estimatedVramBytes?: number;
  estimatedRamBytes?: number;
  precision?: string;
  status: ModelStatus;
  lifecycleState: ModelLifecycleState;
  metadata: Record<string, unknown>;
}

// ============================================================
// Resource Requirements / Status
// ============================================================

export type ResourceAvailability =
  | 'AVAILABLE'
  | 'INSUFFICIENT_VRAM'
  | 'INSUFFICIENT_RAM'
  | 'RESOURCE_BUSY'
  | 'UNKNOWN';

export interface ResourceStatus {
  cpuUsagePercent: number | null;    // null = unknown
  ramUsedBytes: number | null;
  ramTotalBytes: number | null;
  gpuAvailable: boolean | null;
  gpuName: string | null;
  vramUsedBytes: number | null;
  vramTotalBytes: number | null;
  activeJobs: number;
}

export interface RuntimeResourceRequirements {
  minVramBytes?: number;
  minRamBytes?: number;
  preferGpu?: boolean;
}

// ============================================================
// Execution Context
// ============================================================

export interface RuntimeExecutionContext {
  projectId: string;
  workflowId: string;
  executionId: string;
  nodeId: string;
  runtimeId: RuntimeId;
  modelId?: string;
  signal: AbortSignal;
  workingDir?: string;
  metadata?: Record<string, unknown>;
}

// ============================================================
// Request / Response
// ============================================================

export interface RuntimeRequest {
  requestId: string;
  capability: RuntimeCapability;
  nodeType: string;
  params: Record<string, unknown>;
  inputs: Record<string, RuntimeOutput>;
  context: RuntimeExecutionContext;
}

/** Normalized runtime output. */
export interface RuntimeOutput {
  type: string;
  value: unknown;
  metadata: Record<string, unknown>;
}

/** Full result returned by a runtime execution. */
export interface RuntimeResult {
  requestId: string;
  runtimeId: RuntimeId;
  modelId?: string;
  output: RuntimeOutput;
  metrics: RuntimeExecutionMetrics;
  provenance: RuntimeProvenance;
  timestamp: string;
}

// ============================================================
// Metrics
// ============================================================

export interface RuntimeExecutionMetrics {
  queueTimeMs: number;
  startupTimeMs: number;
  modelLoadTimeMs: number;
  executionTimeMs: number;
  totalDurationMs: number;
  peakRamBytes?: number;
  peakVramBytes?: number;
}

export interface RuntimeProvenance {
  runtimeId: RuntimeId;
  runtimeType: RuntimeType;
  modelId?: string;
  modelVersion?: string;
}

// ============================================================
// Progress
// ============================================================

export type OnRuntimeProgress = (progress: number, message?: string) => void;

// ============================================================
// Errors
// ============================================================

export type RuntimeErrorCode =
  | 'RUNTIME_UNAVAILABLE'
  | 'RUNTIME_INITIALIZATION_FAILED'
  | 'MODEL_NOT_FOUND'
  | 'MODEL_INVALID'
  | 'MODEL_LOAD_FAILED'
  | 'INSUFFICIENT_VRAM'
  | 'INSUFFICIENT_RAM'
  | 'UNSUPPORTED_CAPABILITY'
  | 'WORKER_START_FAILED'
  | 'WORKER_CRASHED'
  | 'WORKER_TIMEOUT'
  | 'EXECUTION_FAILED'
  | 'INVALID_INPUT'
  | 'RESOURCE_BUSY'
  | 'CANCELLED'
  | 'UNKNOWN_RUNTIME_ERROR';

export class RuntimeError extends Error {
  readonly code: RuntimeErrorCode;
  readonly runtimeId: RuntimeId;
  readonly modelId?: string;
  readonly retryable: boolean;

  constructor(
    code: RuntimeErrorCode,
    message: string,
    runtimeId: RuntimeId,
    options?: { modelId?: string; retryable?: boolean },
  ) {
    super(message);
    this.name = 'RuntimeError';
    this.code = code;
    this.runtimeId = runtimeId;
    this.modelId = options?.modelId;
    this.retryable = options?.retryable ?? false;
  }
}

// ============================================================
// Worker Protocol (v1)
// ============================================================

export const WORKER_PROTOCOL_VERSION = 'worker.v1';

export type WorkerMessageType =
  | 'REQUEST'
  | 'READY'
  | 'HEARTBEAT'
  | 'PROGRESS'
  | 'LOG'
  | 'RESULT'
  | 'ERROR'
  | 'CANCEL'
  | 'CANCELLED'
  | 'SHUTDOWN';

export interface WorkerMessage {
  protocolVersion: string;
  type: WorkerMessageType;
  requestId: string;
  executionId?: string;
  nodeId?: string;
  timestamp: string;
  payload: Record<string, unknown>;
}

// ============================================================
// Runtime Interface
// ============================================================

/**
 * The Runtime contract. All local execution backends implement this.
 *
 * Lifecycle: initialize → healthCheck → execute → shutdown
 */
export interface Runtime {
  readonly metadata: RuntimeMetadata;

  /** Initialize the runtime (start workers, load configs). */
  initialize(): Promise<void>;

  /** Check runtime health and availability. */
  healthCheck(): Promise<RuntimeHealth>;

  /** List models available through this runtime. */
  listModels(): Promise<RuntimeModel[]>;

  /** Check if this runtime supports a capability. */
  supportsCapability(capability: RuntimeCapability): boolean;

  /** Execute a runtime request. Returns normalized result. */
  execute(
    request: RuntimeRequest,
    onProgress: OnRuntimeProgress,
  ): Promise<RuntimeResult>;

  /** Cancel an in-progress request. */
  cancel(requestId: string): Promise<void>;

  /** Shut down the runtime and clean up resources. */
  shutdown(): Promise<void>;

  /** Get current status. */
  getStatus(): RuntimeStatus;
}
