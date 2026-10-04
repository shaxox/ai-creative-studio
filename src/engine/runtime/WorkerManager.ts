/**
 * WorkerManager — Manages worker lifecycle for local AI runtimes.
 *
 * Abstracts the worker process (fake in Phase 5, real in future).
 * Handles start, stop, restart, health, execute, cancel, crash detection.
 *
 * Workers must be independently manageable and replaceable.
 */

import type {
  WorkerMessage,
  RuntimeRequest,
  RuntimeResult,
  RuntimeExecutionMetrics,
  OnRuntimeProgress,
} from './types';
import { RuntimeError, WORKER_PROTOCOL_VERSION } from './types';

// ============================================================
// Worker Interface
// ============================================================

export type WorkerState =
  | 'STOPPED'
  | 'STARTING'
  | 'READY'
  | 'BUSY'
  | 'STOPPING'
  | 'CRASHED';

export interface Worker {
  readonly id: string;
  readonly runtimeId: string;
  getState(): WorkerState;
  start(): Promise<void>;
  stop(): Promise<void>;
  send(message: WorkerMessage): void;
  onMessage(handler: (message: WorkerMessage) => void): void;
  removeMessageHandler(handler: (message: WorkerMessage) => void): void;
}

// ============================================================
// WorkerManager
// ============================================================

export class WorkerManager {
  private workers = new Map<string, Worker>();
  private pendingRequests = new Map<string, {
    resolve: (result: RuntimeResult) => void;
    reject: (error: Error) => void;
    onProgress: OnRuntimeProgress;
    startTime: number;
    request: RuntimeRequest;
  }>();
  private messageHandlers = new Map<string, (message: WorkerMessage) => void>();

  /** Create and track a worker. */
  addWorker(worker: Worker): void {
    this.workers.set(worker.id, worker);

    // Wire up message handler
    const handler = (msg: WorkerMessage) => this.handleWorkerMessage(worker.id, msg);
    this.messageHandlers.set(worker.id, handler);
    worker.onMessage(handler);
  }

  /** Start a worker. */
  async startWorker(workerId: string): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) throw new RuntimeError('WORKER_START_FAILED', `Worker '${workerId}' not found`, 'unknown');
    await worker.start();
  }

  /** Stop a worker. */
  async stopWorker(workerId: string): Promise<void> {
    const worker = this.workers.get(workerId);
    if (!worker) return;

    // Fail any pending requests
    this.failPendingForWorker(workerId, 'Worker stopped');

    const handler = this.messageHandlers.get(workerId);
    if (handler) worker.removeMessageHandler(handler);
    this.messageHandlers.delete(workerId);

    await worker.stop();
  }

  /** Restart a worker. */
  async restartWorker(workerId: string): Promise<void> {
    await this.stopWorker(workerId);
    const worker = this.workers.get(workerId);
    if (worker) await worker.start();
  }

  /** Remove and dispose a worker. */
  async disposeWorker(workerId: string): Promise<void> {
    await this.stopWorker(workerId);
    this.workers.delete(workerId);
  }

  /** Get a worker by ID. */
  getWorker(workerId: string): Worker | undefined {
    return this.workers.get(workerId);
  }

  /** Get worker state. */
  getWorkerState(workerId: string): WorkerState | undefined {
    return this.workers.get(workerId)?.getState();
  }

  /** List all worker IDs and states. */
  listWorkers(): { id: string; runtimeId: string; state: WorkerState }[] {
    return Array.from(this.workers.values()).map((w) => ({
      id: w.id,
      runtimeId: w.runtimeId,
      state: w.getState(),
    }));
  }

  /**
   * Send an execution request to a worker.
   * Returns a promise that resolves when the worker produces a result.
   */
  executeOnWorker(
    workerId: string,
    request: RuntimeRequest,
    onProgress: OnRuntimeProgress,
  ): Promise<RuntimeResult> {
    const worker = this.workers.get(workerId);
    if (!worker) {
      return Promise.reject(
        new RuntimeError('WORKER_START_FAILED', `Worker '${workerId}' not found`, request.context.runtimeId),
      );
    }

    if (worker.getState() !== 'READY' && worker.getState() !== 'BUSY') {
      return Promise.reject(
        new RuntimeError('RUNTIME_UNAVAILABLE', `Worker '${workerId}' is not ready (state: ${worker.getState()})`, request.context.runtimeId),
      );
    }

    return new Promise((resolve, reject) => {
      this.pendingRequests.set(request.requestId, {
        resolve,
        reject,
        onProgress,
        startTime: Date.now(),
        request,
      });

      const msg: WorkerMessage = {
        protocolVersion: WORKER_PROTOCOL_VERSION,
        type: 'REQUEST',
        requestId: request.requestId,
        executionId: request.context.executionId,
        nodeId: request.context.nodeId,
        timestamp: new Date().toISOString(),
        payload: {
          capability: request.capability,
          nodeType: request.nodeType,
          params: request.params,
          modelId: request.context.modelId,
        },
      };

      worker.send(msg);
    });
  }

  /** Cancel a pending request. */
  cancelRequest(requestId: string, workerId: string): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;

    worker.send({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'CANCEL',
      requestId,
      timestamp: new Date().toISOString(),
      payload: {},
    });
  }

  /** Handle a worker crash — fail all pending requests. */
  handleWorkerCrash(workerId: string): void {
    this.failPendingForWorker(workerId, 'Worker crashed');
  }

  /** Shut down all workers. */
  async shutdownAll(): Promise<void> {
    const workerIds = Array.from(this.workers.keys());
    for (const id of workerIds) {
      await this.disposeWorker(id);
    }
  }

  get workerCount(): number {
    return this.workers.size;
  }

  // ---- Private ----

  private handleWorkerMessage(_workerId: string, msg: WorkerMessage): void {
    // Validate protocol version
    if (msg.protocolVersion !== WORKER_PROTOCOL_VERSION) return;

    const pending = this.pendingRequests.get(msg.requestId);
    if (!pending && msg.type !== 'READY' && msg.type !== 'HEARTBEAT') return;

    switch (msg.type) {
      case 'PROGRESS':
        pending?.onProgress(
          msg.payload.progress as number,
          msg.payload.message as string | undefined,
        );
        break;

      case 'RESULT':
        if (pending) {
          this.pendingRequests.delete(msg.requestId);
          const metrics: RuntimeExecutionMetrics = {
            queueTimeMs: 0,
            startupTimeMs: 0,
            modelLoadTimeMs: 0,
            executionTimeMs: Date.now() - pending.startTime,
            totalDurationMs: Date.now() - pending.startTime,
          };
          pending.resolve({
            requestId: msg.requestId,
            runtimeId: pending.request.context.runtimeId,
            modelId: pending.request.context.modelId,
            output: {
              type: (msg.payload.type as string) ?? 'any',
              value: msg.payload.value ?? null,
              metadata: (msg.payload.metadata as Record<string, unknown>) ?? {},
            },
            metrics,
            provenance: {
              runtimeId: pending.request.context.runtimeId,
              runtimeType: 'fake',
              modelId: pending.request.context.modelId,
            },
            timestamp: msg.timestamp,
          });
        }
        break;

      case 'ERROR':
        if (pending) {
          this.pendingRequests.delete(msg.requestId);
          pending.reject(
            new RuntimeError(
              (msg.payload.code as RuntimeError['code']) ?? 'EXECUTION_FAILED',
              (msg.payload.message as string) ?? 'Worker error',
              pending.request.context.runtimeId,
              { retryable: (msg.payload.retryable as boolean) ?? false },
            ),
          );
        }
        break;

      case 'CANCELLED':
        if (pending) {
          this.pendingRequests.delete(msg.requestId);
          pending.reject(
            new RuntimeError('CANCELLED', 'Execution cancelled', pending.request.context.runtimeId),
          );
        }
        break;

      case 'READY':
      case 'HEARTBEAT':
      case 'LOG':
        // Informational — no action needed on pending requests
        break;
    }
  }

  private failPendingForWorker(workerId: string, reason: string): void {
    for (const [requestId, pending] of this.pendingRequests) {
      const worker = this.workers.get(workerId);
      if (worker && pending.request.context.runtimeId === worker.runtimeId) {
        this.pendingRequests.delete(requestId);
        pending.reject(
          new RuntimeError('WORKER_CRASHED', reason, pending.request.context.runtimeId),
        );
      }
    }
  }
}
