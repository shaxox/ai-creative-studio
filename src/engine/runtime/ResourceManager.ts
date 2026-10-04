/**
 * ResourceManager — Tracks system resource availability.
 *
 * Reports CPU, RAM, GPU, VRAM status where safely determinable.
 * Returns UNKNOWN (null) when metrics cannot be safely determined.
 * Does NOT fabricate values.
 */

import type { ResourceStatus, ResourceAvailability, RuntimeResourceRequirements } from './types';

export class ResourceManager {
  private activeJobs = 0;

  /** Get current resource status. Returns null for unknown metrics. */
  getStatus(): ResourceStatus {
    // In Phase 5, we report what we can safely determine.
    // OS-level metrics require native modules — return UNKNOWN for now.
    return {
      cpuUsagePercent: null,
      ramUsedBytes: null,
      ramTotalBytes: null,
      gpuAvailable: null,
      gpuName: null,
      vramUsedBytes: null,
      vramTotalBytes: null,
      activeJobs: this.activeJobs,
    };
  }

  /** Check if resources are sufficient for requirements. */
  checkAvailability(requirements: RuntimeResourceRequirements): ResourceAvailability {
    const status = this.getStatus();

    // If we can't determine resources, report UNKNOWN
    if (requirements.minVramBytes && status.vramTotalBytes === null) {
      return 'UNKNOWN';
    }
    if (requirements.minRamBytes && status.ramTotalBytes === null) {
      return 'UNKNOWN';
    }

    // Check VRAM if we have data
    if (requirements.minVramBytes && status.vramTotalBytes !== null) {
      const freeVram = status.vramTotalBytes - (status.vramUsedBytes ?? 0);
      if (freeVram < requirements.minVramBytes) {
        return 'INSUFFICIENT_VRAM';
      }
    }

    // Check RAM if we have data
    if (requirements.minRamBytes && status.ramTotalBytes !== null) {
      const freeRam = status.ramTotalBytes - (status.ramUsedBytes ?? 0);
      if (freeRam < requirements.minRamBytes) {
        return 'INSUFFICIENT_RAM';
      }
    }

    return 'AVAILABLE';
  }

  /** Track a job starting. */
  jobStarted(): void {
    this.activeJobs++;
  }

  /** Track a job completing. */
  jobCompleted(): void {
    this.activeJobs = Math.max(0, this.activeJobs - 1);
  }

  /** Get active job count. */
  getActiveJobCount(): number {
    return this.activeJobs;
  }

  /** Reset state (for testing). */
  reset(): void {
    this.activeJobs = 0;
  }
}
