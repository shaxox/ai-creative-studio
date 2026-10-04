/**
 * GeminiClient — Thin wrapper around the @google/genai SDK.
 *
 * All Gemini API calls go through this client.
 * Handles credential resolution, client construction, and connection testing.
 * Never exposes raw credentials outside this module.
 */

import { GoogleGenAI } from '@google/genai';
import type { GeminiProviderConfig, ConnectionTestResult } from './GeminiTypes';
import { CredentialService } from './CredentialService';
import { mapGeminiError } from './GeminiErrorMapper';

export class GeminiClient {
  private config: GeminiProviderConfig;
  private credentials: CredentialService;
  private client: GoogleGenAI | null = null;

  constructor(config: GeminiProviderConfig, credentials: CredentialService) {
    this.config = config;
    this.credentials = credentials;
  }

  /** Get or create the SDK client. */
  getClient(): GoogleGenAI {
    if (this.client) return this.client;

    const apiKey = this.credentials.resolve(this.config.credentialRef);
    if (!apiKey) {
      throw mapGeminiError(
        new Error('Gemini API key not configured. Set credential via provider settings.'),
        'gemini',
      );
    }

    this.client = new GoogleGenAI({ apiKey });
    return this.client;
  }

  /** Force re-creation of the client (e.g., after credential change). */
  resetClient(): void {
    this.client = null;
  }

  /** Test connection with minimal API call. */
  async testConnection(): Promise<ConnectionTestResult> {
    try {
      const apiKey = this.credentials.resolve(this.config.credentialRef);
      if (!apiKey) return 'CONFIGURATION_ERROR';

      const client = new GoogleGenAI({ apiKey });

      // Use a minimal listModels call to validate credentials
      await client.models.list({});

      return 'CONNECTED';
    } catch (err) {
      const providerErr = mapGeminiError(err);

      switch (providerErr.code) {
        case 'AUTHENTICATION_ERROR':
          return 'INVALID_CREDENTIAL';
        case 'RATE_LIMITED':
          return 'RATE_LIMITED';
        case 'PROVIDER_UNAVAILABLE':
          return 'UNAVAILABLE';
        case 'INVALID_CONFIGURATION':
          return 'CONFIGURATION_ERROR';
        default:
          return 'UNKNOWN_ERROR';
      }
    }
  }

  /** Check if credentials are configured. */
  isConfigured(): boolean {
    return this.credentials.isConfigured(this.config.credentialRef);
  }

  /** Get masked credential for UI display. */
  getMaskedCredential(): string {
    return this.credentials.getMasked(this.config.credentialRef);
  }

  /** Update config (e.g., model defaults). */
  updateConfig(updates: Partial<GeminiProviderConfig>): void {
    Object.assign(this.config, updates);
    if (updates.credentialRef) {
      this.resetClient();
    }
  }

  /** Get current config (without raw credentials). */
  getConfig(): Omit<GeminiProviderConfig, 'credentialRef'> & { credentialConfigured: boolean } {
    return {
      defaultImageModel: this.config.defaultImageModel,
      defaultVideoModel: this.config.defaultVideoModel,
      defaultTTSModel: this.config.defaultTTSModel,
      requestTimeoutMs: this.config.requestTimeoutMs,
      pollingIntervalMs: this.config.pollingIntervalMs,
      maxPollingAttempts: this.config.maxPollingAttempts,
      credentialConfigured: this.isConfigured(),
    };
  }
}
