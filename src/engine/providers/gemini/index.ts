/**
 * Gemini Provider — Public API
 */

// Provider
export { GeminiProvider } from './GeminiProvider';

// Client
export { GeminiClient } from './GeminiClient';

// Services
export { GeminiImageService } from './GeminiImageService';

// Credentials
export { CredentialService } from './CredentialService';

// Error Mapping
export { mapGeminiError, geminiErrorToProviderCode } from './GeminiErrorMapper';

// Types
export type {
  GeminiProviderConfig,
  GeminiCredentialRef,
  GeminiModelDescriptor,
  GeminiImageRequest,
  GeminiImageResult,
  GeminiVideoRequest,
  GeminiVideoResult,
  GeminiTTSRequest,
  GeminiTTSResult,
  GeminiErrorType,
  AsyncOperationStatus,
  ConnectionTestResult,
} from './GeminiTypes';

// Constants
export { DEFAULT_GEMINI_CONFIG, GEMINI_MODELS } from './GeminiTypes';
