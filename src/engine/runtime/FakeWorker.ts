/**
 * FakeWorker — Phase 5 test/development worker.
 *
 * Behaves like a real worker: READY → PROGRESS → RESULT.
 * Supports error simulation, cancellation, and crash simulation.
 * Results are clearly marked as fake/test data.
 */

import type { WorkerMessage } from './types';
import { WORKER_PROTOCOL_VERSION } from './types';
import type { Worker, WorkerState } from './WorkerManager';

export interface FakeWorkerOptions {
  executionTimeMs?: number;
  progressSteps?: number;
  simulateCrash?: boolean;
  simulateError?: boolean;
  errorMessage?: string;
}

export class FakeWorker implements Worker {
  readonly id: string;
  readonly runtimeId: string;
  private state: WorkerState = 'STOPPED';
  private handlers: ((msg: WorkerMessage) => void)[] = [];
  private activeTimers: ReturnType<typeof setTimeout>[] = [];
  private cancelledRequests = new Set<string>();

  /** Configurable behavior for testing. */
  options: FakeWorkerOptions;

  constructor(id: string, runtimeId: string, options?: FakeWorkerOptions) {
    this.id = id;
    this.runtimeId = runtimeId;
    this.options = {
      executionTimeMs: 500,
      progressSteps: 5,
      simulateCrash: false,
      simulateError: false,
      ...options,
    };
  }

  getState(): WorkerState {
    return this.state;
  }

  async start(): Promise<void> {
    this.state = 'STARTING';
    await this.delay(10);
    this.state = 'READY';

    this.emit({
      protocolVersion: WORKER_PROTOCOL_VERSION,
      type: 'READY',
      requestId: '',
      timestamp: new Date().toISOString(),
      payload: { workerId: this.id },
    });
  }

  async stop(): Promise<void> {
    this.state = 'STOPPING';
    // Clear all pending timers
    for (const timer of this.activeTimers) clearTimeout(timer);
    this.activeTimers = [];
    this.cancelledRequests.clear();
    await this.delay(5);
    this.state = 'STOPPED';
  }

  send(message: WorkerMessage): void {
    if (message.type === 'CANCEL') {
      this.cancelledRequests.add(message.requestId);
      this.emit({
        protocolVersion: WORKER_PROTOCOL_VERSION,
        type: 'CANCELLED',
        requestId: message.requestId,
        timestamp: new Date().toISOString(),
        payload: {},
      });
      return;
    }

    if (message.type === 'REQUEST') {
      this.processRequest(message);
    }
  }

  onMessage(handler: (msg: WorkerMessage) => void): void {
    this.handlers.push(handler);
  }

  removeMessageHandler(handler: (msg: WorkerMessage) => void): void {
    this.handlers = this.handlers.filter((h) => h !== handler);
  }

  /** Simulate a crash for testing. */
  simulateCrash(): void {
    this.state = 'CRASHED';
    for (const timer of this.activeTimers) clearTimeout(timer);
    this.activeTimers = [];
  }

  // ---- Private ----

  private processRequest(msg: WorkerMessage): void {
    const requestId = msg.requestId;
    const steps = this.options.progressSteps ?? 5;
    const totalTime = this.options.executionTimeMs ?? 500;
    const stepTime = totalTime / steps;

    this.state = 'BUSY';

    // Simulate crash before execution
    if (this.options.simulateCrash) {
      this.simulateCrash();
      return;
    }

    // Simulate error
    if (this.options.simulateError) {
      const timer = setTimeout(() => {
        this.emit({
          protocolVersion: WORKER_PROTOCOL_VERSION,
          type: 'ERROR',
          requestId,
          timestamp: new Date().toISOString(),
          payload: {
            code: 'EXECUTION_FAILED',
            message: this.options.errorMessage ?? 'Simulated worker error',
            retryable: false,
          },
        });
        this.state = 'READY';
      }, stepTime);
      this.activeTimers.push(timer);
      return;
    }

    // Normal execution: progress steps → result
    for (let i = 1; i <= steps; i++) {
      const timer = setTimeout(() => {
        if (this.cancelledRequests.has(requestId)) return;
        if (this.state === 'CRASHED') return;

        this.emit({
          protocolVersion: WORKER_PROTOCOL_VERSION,
          type: 'PROGRESS',
          requestId,
          timestamp: new Date().toISOString(),
          payload: {
            progress: Math.round((i / steps) * 100),
            message: `[Fake] Step ${i}/${steps}`,
          },
        });
      }, stepTime * i);
      this.activeTimers.push(timer);
    }

    // Emit result after all progress
    const resultTimer = setTimeout(() => {
      if (this.cancelledRequests.has(requestId)) return;
      if (this.state === 'CRASHED') return;

      this.emit({
        protocolVersion: WORKER_PROTOCOL_VERSION,
        type: 'RESULT',
        requestId,
        timestamp: new Date().toISOString(),
        payload: {
          type: (msg.payload.capability as string) === 'IMAGE_GENERATION' ? 'image' : 'any',
          value: null,
          metadata: {
            runtime: 'fake',
            nodeType: msg.payload.nodeType,
            mockLabel: `[FAKE WORKER] Output for ${msg.payload.nodeType}`,
          },
        },
      });
      this.state = 'READY';
    }, totalTime + stepTime);
    this.activeTimers.push(resultTimer);
  }

  private emit(msg: WorkerMessage): void {
    for (const handler of this.handlers) {
      handler(msg);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise((r) => setTimeout(r, ms));
  }
}
