/**
 * CredentialService — Secure credential management.
 *
 * Credentials are NEVER stored in:
 * - React state / Zustand
 * - Workflow JSON / project JSON
 * - Logs / source code / Git
 *
 * The renderer never receives the raw API key after saving.
 */

import type { GeminiCredentialRef } from './GeminiTypes';

export class CredentialService {
  /**
   * Store holding encrypted/obfuscated credentials in memory.
   * In production, this would use OS keychain (Windows Credential Manager).
   * Phase 6A uses in-memory + env variable approach.
   */
  private credentials = new Map<string, string>();

  /** Resolve a credential reference to the actual API key. */
  resolve(ref: GeminiCredentialRef): string | null {
    switch (ref.source) {
      case 'env':
        return process.env[ref.key] ?? null;

      case 'manual':
        return this.credentials.get(ref.key) ?? null;

      case 'keychain':
        // Future: OS keychain integration
        return this.credentials.get(ref.key) ?? null;

      case 'config-file':
        // Future: encrypted config file
        return null;

      default:
        return null;
    }
  }

  /**
   * Store a credential in memory.
   * In production, this would write to OS keychain.
   */
  store(key: string, value: string): void {
    this.credentials.set(key, value);
  }

  /** Check if a credential is configured (without revealing it). */
  isConfigured(ref: GeminiCredentialRef): boolean {
    return this.resolve(ref) !== null;
  }

  /** Remove a stored credential. */
  remove(key: string): void {
    this.credentials.delete(key);
  }

  /** Clear all stored credentials. */
  clear(): void {
    this.credentials.clear();
  }

  /**
   * Get a masked representation for UI display.
   * Never returns the actual key.
   */
  getMasked(ref: GeminiCredentialRef): string {
    const value = this.resolve(ref);
    if (!value) return '(not configured)';
    if (value.length <= 8) return '****';
    return value.substring(0, 4) + '****' + value.substring(value.length - 4);
  }
}
