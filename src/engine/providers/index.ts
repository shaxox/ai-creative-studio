/**
 * Provider Layer — Public API
 *
 * All imports from the provider layer should go through this barrel.
 *
 * Usage:
 *   import { ProviderService, MockProvider, ProviderError } from '../providers';
 */

// Types
export type {
  ProviderId,
  ProviderType,
  ProviderCapability,
  ProviderCapabilities,
  ProviderStatus,
  ProviderHealth,
  ProviderMetadata,
  ProviderConfig,
  CredentialRef,
  ModelDescriptor,
  ExecutionContext,
  ProviderRequest,
  ProviderOutput,
  ProviderResult,
  OnProgress,
  ProviderErrorCode,
  Provider,
} from './types';

// Values / Classes
export {
  ProviderError,
  CAPABILITY_LABELS,
  ALL_CAPABILITIES,
} from './types';

// Registry
export { ProviderRegistry } from './ProviderRegistry';

// Router
export { ProviderRouter } from './ProviderRouter';
export type { RouteRequest, RouteResult } from './ProviderRouter';

// Service (facade)
export { ProviderService } from './ProviderService';
export type { ProviderSummary, CapabilityMatrix } from './ProviderService';

// Providers
export { MockProvider } from './MockProvider';
