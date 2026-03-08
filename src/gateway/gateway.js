/**
 * src/gateway/gateway.js
 *
 * API Gateway Router
 * ───────────────────
 * Wires all middleware components into a single `handleRequest` function that
 * mirrors the full API Gateway flow shown in the architecture diagram:
 *
 *   1. Rate Limiting      – reject if client exceeds tier quota (429)
 *   2. Authentication     – reject if Bearer token is missing/invalid (401)
 *   3. Version Resolution – determine v1 or v2 from request path/header
 *   4. Route Dispatch     – forward to the correct handler
 *      a. GET /:ver/dashboard  -> Request Aggregation (BFF)
 *      b. GET /:ver/users      -> user-service
 *      c. GET /:ver/orders     -> order-service
 *      d. GET /:ver/payments   -> payment-service
 *   5. Payload Transform  – adapt the canonical response to the client version
 *
 * The gateway is framework-agnostic: it operates on plain JS request/response
 * objects so it can be wrapped in Express, Fastify, or called directly in
 * tests without spinning up an HTTP server.
 *
 * Request shape accepted:
 * {
 *   path:          string       // e.g. "/v2/dashboard"
 *   method:        string       // "GET" | "POST" etc.
 *   headers:       object       // e.g. { authorization: "Bearer xyz" }
 *   query:         object       // query-string params
 *   body:          any          // for POST/PUT
 *   clientId:      string       // stable identifier used by rate limiter
 * }
 *
 * Response shape returned:
 * {
 *   statusCode:    number
 *   body:          any
 *   headers:       object       // e.g. X-RateLimit-Remaining
 * }
 */

import { checkRateLimit } from "./rateLimiter.js";
import { authenticate } from "./auth.js";
import { aggregateDashboard } from "./aggregator.js";
import { resolveVersion, applyVersionTransform } from "./versioning.js";

/* ─── Default service adapters ───────────────────────────────────────────── */
/* These are the "canonical" service implementations used when no overrides    */
/* are injected.  Replace them with real HTTP calls to micro-services in       */
/* production, or with stubs in tests via the `services` option of handleRequest. */

import { getUsers, getOrders, getPayments } from "../services/index.js";

const DEFAULT_SERVICES = { getUsers, getOrders, getPayments };

/* ─── Route matching ──────────────────────────────────────────────────────── */

/**
 * Strip the version prefix from a path so "/v2/dashboard" → "/dashboard".
 *
 * @param {string} path
 * @returns {string}
 */
function stripVersionPrefix(path) {
  return path.replace(/^\/v\d+/i, "") || "/";
}

/* ─── Main handler ────────────────────────────────────────────────────────── */

/**
 * Process an incoming request through the full gateway pipeline.
 *
 * @param {object} request                  - Incoming request object
 * @param {object} [options]
 * @param {object} [options.services]       - Service adapter overrides (for testing)
 * @param {boolean}[options.skipAuth]       - Bypass auth (e.g. health checks)
 * @param {number} [options.nowMs]          - Injectable clock for rate limiter
 * @returns {Promise<{statusCode:number, body:any, headers:object}>}
 */
export async function handleRequest(request, options = {}) {
  const {
    services  = DEFAULT_SERVICES,
    skipAuth  = false,
    nowMs     = Date.now(),
  } = options;

  const clientId = request.clientId ?? request.headers?.["x-client-id"] ?? "anonymous";

  /* ── Step 1: Authentication ───────────────────────────────────────────── */
  /* Authentication runs first so that the tier used for rate-limiting is    */
  /* always derived from the verified token, never from the client request.  */
  /* This prevents unauthenticated callers from claiming a premium tier to   */
  /* bypass throttle limits (tier-elevation attack).                         */
  let authTier = "free";
  if (!skipAuth) {
    const authResult = authenticate(request);
    if (!authResult.valid) {
      return {
        statusCode: authResult.statusCode,
        body:       { error: authResult.message },
        headers:    {},
      };
    }
    request._authPayload = authResult.payload;
    authTier = authResult.payload?.tier ?? "free";
  }

  /* ── Step 2: Rate Limiting ────────────────────────────────────────────── */
  const rateResult = checkRateLimit(clientId, authTier, nowMs);
  const rateLimitHeaders = {
    "X-RateLimit-Limit":     String(rateResult.limit),
    "X-RateLimit-Remaining": String(rateResult.remaining),
  };

  if (!rateResult.allowed) {
    return {
      statusCode: 429,
      body:       { error: rateResult.message, retryAfterMs: rateResult.retryAfterMs },
      headers:    { ...rateLimitHeaders, "Retry-After": String(Math.ceil(rateResult.retryAfterMs / 1000)) },
    };
  }

  /* ── Step 3: Version Resolution ───────────────────────────────────────── */
  const version = resolveVersion(request);

  /* ── Step 4: Route Dispatch ───────────────────────────────────────────── */
  const method       = (request.method ?? "GET").toUpperCase();
  const strippedPath = stripVersionPrefix(request.path ?? "/");
  const context      = { authPayload: request._authPayload, version };

  let body;

  if (method === "GET" && strippedPath === "/dashboard") {
    /* BFF aggregation */
    body = await aggregateDashboard({
      getUsers:    services.getUsers,
      getOrders:   services.getOrders,
      getPayments: services.getPayments,
      context,
    });
  } else if (method === "GET" && strippedPath === "/users") {
    body = await services.getUsers(context);
  } else if (method === "GET" && strippedPath === "/orders") {
    body = await services.getOrders(context);
  } else if (method === "GET" && strippedPath === "/payments") {
    body = await services.getPayments(context);
  } else {
    return {
      statusCode: 404,
      body:       { error: `Route not found: ${method} ${request.path}` },
      headers:    rateLimitHeaders,
    };
  }

  /* ── Step 5: Payload Transform ────────────────────────────────────────── */
  const adapted = applyVersionTransform(body, version);

  return {
    statusCode: 200,
    body:       adapted,
    headers:    {
      ...rateLimitHeaders,
      "X-Api-Version": version,
    },
  };
}
