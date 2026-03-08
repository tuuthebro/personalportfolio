/**
 * src/gateway/rateLimiter.js
 *
 * Token-Bucket Rate Limiter
 * ──────────────────────────
 * Implements the "Rate Limiter" box from the API Gateway architecture diagram.
 *
 * Policy rules (from the diagram):
 *   Subscription Type | Requests / sec
 *   ──────────────────┼───────────────
 *   Premium           | 500
 *   Free-tier         | 10
 *
 * The token-bucket algorithm refills tokens at the configured rate and
 * deducts one token per request.  When the bucket is empty the request is
 * rejected with HTTP 429 Too Many Requests.
 *
 * Design notes:
 * • All state is in-memory (Map keyed by clientId).
 * • Timestamps use Date.now() so tests can inject a custom clock.
 * • The module is framework-agnostic; it returns plain result objects rather
 *   than writing HTTP responses, so it works with Express, Fastify, or
 *   anything else.
 */

/** @typedef {"free"|"premium"} SubscriptionType */

/**
 * Per-subscription-tier policy.
 * Keys are subscription type strings; values are max requests per second.
 *
 * @type {Record<SubscriptionType, number>}
 */
export const RATE_LIMITS = {
  free:    10,
  premium: 500,
};

/**
 * @typedef {object} BucketState
 * @property {number} tokens       - Current tokens in bucket
 * @property {number} lastRefillAt - epoch-ms of last refill
 * @property {SubscriptionType} tier
 */

/** @type {Map<string, BucketState>} */
const buckets = new Map();

/**
 * Retrieve or initialise the token bucket for a given client.
 *
 * @param {string}           clientId
 * @param {SubscriptionType} [tier="free"]
 * @param {number}           [nowMs]       - Injectable clock (default Date.now())
 * @returns {BucketState}
 */
function getBucket(clientId, tier = "free", nowMs = Date.now()) {
  if (!buckets.has(clientId)) {
    const capacity = RATE_LIMITS[tier] ?? RATE_LIMITS.free;
    buckets.set(clientId, {
      tokens:       capacity,
      lastRefillAt: nowMs,
      tier,
    });
  }
  return buckets.get(clientId);
}

/**
 * Refill tokens proportional to the elapsed time since the last refill.
 * Uses the configured rate (tokens per second) as the refill rate.
 *
 * @param {BucketState} bucket
 * @param {number}      nowMs
 * @returns {BucketState} Mutated bucket reference
 */
function refill(bucket, nowMs) {
  const rate     = RATE_LIMITS[bucket.tier] ?? RATE_LIMITS.free;
  const capacity = rate; /* max burst = 1 second worth of tokens */
  const elapsed  = (nowMs - bucket.lastRefillAt) / 1000; /* seconds */
  const added    = elapsed * rate;

  bucket.tokens       = Math.min(capacity, bucket.tokens + added);
  bucket.lastRefillAt = nowMs;
  return bucket;
}

/**
 * @typedef {object} RateLimitResult
 * @property {boolean} allowed      - Whether the request is permitted
 * @property {number}  remaining    - Tokens remaining after this request
 * @property {number}  limit        - Max tokens (requests/sec) for this tier
 * @property {number}  retryAfterMs - Milliseconds until next token available
 * @property {number}  statusCode   - 200 if allowed, 429 if blocked
 * @property {string}  message
 */

/**
 * Attempt to consume one token for the given client.
 * Creates the bucket on first call.
 *
 * @param {string}           clientId
 * @param {SubscriptionType} [tier="free"]
 * @param {number}           [nowMs]      - Injectable clock
 * @returns {RateLimitResult}
 */
export function checkRateLimit(clientId, tier = "free", nowMs = Date.now()) {
  const bucket = getBucket(clientId, tier, nowMs);
  refill(bucket, nowMs);

  const limit = RATE_LIMITS[bucket.tier] ?? RATE_LIMITS.free;

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return {
      allowed:      true,
      remaining:    Math.floor(bucket.tokens),
      limit,
      retryAfterMs: 0,
      statusCode:   200,
      message:      "OK",
    };
  }

  /* Bucket empty – calculate how long until one token refills */
  const retryAfterMs = Math.ceil(((1 - bucket.tokens) / limit) * 1000);
  return {
    allowed:      false,
    remaining:    0,
    limit,
    retryAfterMs,
    statusCode:   429,
    message:      `Too Many Requests – retry after ${retryAfterMs}ms`,
  };
}

/**
 * Reset the token bucket for a client (useful in tests or admin endpoints).
 *
 * @param {string} clientId
 */
export function resetBucket(clientId) {
  buckets.delete(clientId);
}

/**
 * Reset all buckets (useful for testing).
 */
export function resetAllBuckets() {
  buckets.clear();
}
