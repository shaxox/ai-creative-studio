/**
 * GeminiErrorMapper — Maps Gemini SDK/API errors to ProviderError codes.
 *
 * Uses structured error fields when available.
 * Falls back to status codes, then message patterns.
 * Never logs secrets.
 */

import { ProviderError, type ProviderErrorCode } from '../types';
import type { GeminiErrorType } from './GeminiTypes';

/** Map a Gemini/SDK error to a structured ProviderError. */
export function mapGeminiError(err: unknown, providerId = 'gemini'): ProviderError {
  const { code, message, retryable } = classifyError(err);

  return new ProviderError(
    code,
    sanitizeMessage(message),
    providerId,
    retryable,
  );
}

function classifyError(err: unknown): {
  code: ProviderErrorCode;
  message: string;
  retryable: boolean;
} {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    const name = err.name;

    // Check for AbortError (cancellation)
    if (name === 'AbortError' || msg.includes('aborted') || msg.includes('cancelled')) {
      return { code: 'CANCELLED', message: err.message, retryable: false };
    }

    // SDK structured errors often have status codes or specific error types
    const statusCode = extractStatusCode(err);

    if (statusCode !== null) {
      return mapStatusCode(statusCode, err.message);
    }

    // Pattern-based classification
    if (msg.includes('api key') || msg.includes('api_key') || msg.includes('authentication') || msg.includes('unauthenticated')) {
      return { code: 'AUTHENTICATION_ERROR', message: err.message, retryable: false };
    }
    if (msg.includes('permission') || msg.includes('forbidden')) {
      return { code: 'AUTHENTICATION_ERROR', message: err.message, retryable: false };
    }
    if (msg.includes('rate limit') || msg.includes('resource_exhausted') || msg.includes('429')) {
      return { code: 'RATE_LIMITED', message: err.message, retryable: true };
    }
    if (msg.includes('quota')) {
      return { code: 'RATE_LIMITED', message: err.message, retryable: false };
    }
    if (msg.includes('not found') || msg.includes('model')) {
      return { code: 'MODEL_NOT_FOUND', message: err.message, retryable: false };
    }
    if (msg.includes('invalid') || msg.includes('bad request')) {
      return { code: 'INVALID_REQUEST', message: err.message, retryable: false };
    }
    if (msg.includes('safety') || msg.includes('blocked') || msg.includes('policy')) {
      return { code: 'INVALID_REQUEST', message: 'Content blocked by safety policy', retryable: false };
    }
    if (msg.includes('timeout') || msg.includes('deadline')) {
      return { code: 'TIMEOUT', message: err.message, retryable: true };
    }
    if (msg.includes('unavailable') || msg.includes('503') || msg.includes('internal')) {
      return { code: 'PROVIDER_UNAVAILABLE', message: err.message, retryable: true };
    }

    return { code: 'PROVIDER_EXECUTION_ERROR', message: err.message, retryable: false };
  }

  return { code: 'UNKNOWN', message: String(err), retryable: false };
}

function mapStatusCode(code: number, message: string): {
  code: ProviderErrorCode;
  message: string;
  retryable: boolean;
} {
  switch (code) {
    case 400: return { code: 'INVALID_REQUEST', message, retryable: false };
    case 401: return { code: 'AUTHENTICATION_ERROR', message, retryable: false };
    case 403: return { code: 'AUTHENTICATION_ERROR', message, retryable: false };
    case 404: return { code: 'MODEL_NOT_FOUND', message, retryable: false };
    case 429: return { code: 'RATE_LIMITED', message, retryable: true };
    case 500: return { code: 'PROVIDER_EXECUTION_ERROR', message, retryable: true };
    case 503: return { code: 'PROVIDER_UNAVAILABLE', message, retryable: true };
    default:
      if (code >= 500) return { code: 'PROVIDER_UNAVAILABLE', message, retryable: true };
      return { code: 'PROVIDER_EXECUTION_ERROR', message, retryable: false };
  }
}

/** Extract HTTP status code from error if available. */
function extractStatusCode(err: Error): number | null {
  // Google SDK errors often have a status or code property
  const errAny = err as unknown as Record<string, unknown>;
  if (typeof errAny.status === 'number') return errAny.status;
  if (typeof errAny.code === 'number') return errAny.code;
  if (typeof errAny.httpStatusCode === 'number') return errAny.httpStatusCode;

  // Try to extract from message (e.g., "400 Bad Request")
  const match = err.message.match(/\b(\d{3})\b/);
  if (match) {
    const code = parseInt(match[1], 10);
    if (code >= 400 && code < 600) return code;
  }

  return null;
}

/** Remove any potential credential leakage from error messages. */
function sanitizeMessage(message: string): string {
  // Remove anything that looks like an API key
  return message
    .replace(/AIza[A-Za-z0-9_-]{30,}/g, '[REDACTED_API_KEY]')
    .replace(/key=[A-Za-z0-9_-]+/g, 'key=[REDACTED]');
}

/** Convert our internal type to ProviderErrorCode. */
export function geminiErrorToProviderCode(type: GeminiErrorType): ProviderErrorCode {
  const mapping: Record<GeminiErrorType, ProviderErrorCode> = {
    'INVALID_CONFIGURATION': 'INVALID_CONFIGURATION',
    'AUTHENTICATION_ERROR': 'AUTHENTICATION_ERROR',
    'PERMISSION_DENIED': 'AUTHENTICATION_ERROR',
    'RATE_LIMITED': 'RATE_LIMITED',
    'QUOTA_EXCEEDED': 'RATE_LIMITED',
    'INVALID_REQUEST': 'INVALID_REQUEST',
    'MODEL_NOT_FOUND': 'MODEL_NOT_FOUND',
    'UNAVAILABLE': 'PROVIDER_UNAVAILABLE',
    'TIMEOUT': 'TIMEOUT',
    'CANCELLED': 'CANCELLED',
    'CONTENT_BLOCKED': 'INVALID_REQUEST',
    'OUTPUT_INVALID': 'PROVIDER_EXECUTION_ERROR',
    'PROVIDER_EXECUTION_ERROR': 'PROVIDER_EXECUTION_ERROR',
    'UNKNOWN': 'UNKNOWN',
  };
  return mapping[type];
}
