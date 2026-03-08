/**
 * src/gateway/index.js
 *
 * Public API for the API Gateway module.
 */

export { checkRateLimit, resetBucket, resetAllBuckets, RATE_LIMITS } from "./rateLimiter.js";

export {
  validateToken,
  extractBearerToken,
  authenticate,
  hasRole,
  registerToken,
  revokeToken,
  clearTokenRegistry,
} from "./auth.js";

export { aggregateDashboard, aggregateServices } from "./aggregator.js";

export {
  extractVersionFromPath,
  resolveVersion,
  applyVersionTransform,
  transformV1,
  transformV2,
  SUPPORTED_VERSIONS,
  DEFAULT_VERSION,
} from "./versioning.js";

export { handleRequest } from "./gateway.js";
