/**
 * src/gateway/auth.js
 *
 * Authentication & Authorization Middleware
 * ──────────────────────────────────────────
 * Implements the "AuthN + AuthZ Enforcement" layer from the API Gateway diagram.
 *
 * Flow (mirrors the diagram):
 *   Client ──HTTPS/Bearer──► API Gateway ──Validation Request──► Identity Provider
 *                                         ◄──Access Decision────
 *   → If valid  : forwards to downstream service  (AuthorizedRequest)
 *   → If invalid: returns 401 Unauthorized
 *
 * This module is intentionally simple so it can be swapped for a real
 * JWT-verification library (e.g. jsonwebtoken) without changing the rest of
 * the gateway.  The `validateToken` function is the seam.
 *
 * Token format (for demo/test purposes):
 *   A token string encoded as base64(JSON.stringify(payload)) where payload is:
 *   { sub: "userId", tier: "free"|"premium", roles: string[], exp: epochSeconds }
 *
 * In production, replace `validateToken` with a proper JWT.verify() call.
 */

/* ─── Token store (test / demo) ───────────────────────────────────────────── */

/**
 * In-memory registry of valid tokens for test/demo purposes.
 * Replace with a call to a real Identity Provider in production.
 *
 * @type {Map<string, TokenPayload>}
 */
const TOKEN_REGISTRY = new Map();

/**
 * @typedef {object} TokenPayload
 * @property {string}   sub      - Subject / user ID
 * @property {string}   tier     - "free" | "premium"
 * @property {string[]} roles    - ["user"] | ["admin","user"] etc.
 * @property {number}   exp      - Expiry as epoch-seconds (0 = no expiry)
 */

/**
 * Register a token in the in-memory store (used in tests and seeding).
 *
 * @param {string}       token
 * @param {TokenPayload} payload
 */
export function registerToken(token, payload) {
  TOKEN_REGISTRY.set(token, payload);
}

/**
 * Remove a token from the registry (simulate revocation).
 *
 * @param {string} token
 */
export function revokeToken(token) {
  TOKEN_REGISTRY.delete(token);
}

/**
 * Clear the registry (useful in tests).
 */
export function clearTokenRegistry() {
  TOKEN_REGISTRY.clear();
}

/* ─── Core validation ─────────────────────────────────────────────────────── */

/**
 * @typedef {object} AuthResult
 * @property {boolean}          valid        - Whether the token is accepted
 * @property {TokenPayload|null} payload      - Decoded payload or null
 * @property {number}           statusCode   - 200 | 401
 * @property {string}           message
 */

/**
 * Validate a Bearer token string.
 * Consults the in-memory TOKEN_REGISTRY and checks expiry.
 *
 * @param {string} [token] - The raw token value (without "Bearer " prefix)
 * @param {number} [nowSec]  - Injectable clock in epoch-seconds
 * @returns {AuthResult}
 */
export function validateToken(token, nowSec = Math.floor(Date.now() / 1000)) {
  if (!token) {
    return { valid: false, payload: null, statusCode: 401, message: "Unauthorized – missing token" };
  }

  const payload = TOKEN_REGISTRY.get(token);
  if (!payload) {
    return { valid: false, payload: null, statusCode: 401, message: "Unauthorized – invalid token" };
  }

  if (payload.exp > 0 && nowSec > payload.exp) {
    return { valid: false, payload: null, statusCode: 401, message: "Unauthorized – token expired" };
  }

  return { valid: true, payload, statusCode: 200, message: "OK" };
}

/**
 * Extract the Bearer token from an Authorization header value.
 * Returns the token string, or null if the header is absent / malformed.
 *
 * @param {string} [authHeader] - e.g. "Bearer eyJ..."
 * @returns {string|null}
 */
export function extractBearerToken(authHeader) {
  if (!authHeader || typeof authHeader !== "string") return null;
  const parts = authHeader.split(" ");
  if (parts.length !== 2 || parts[0].toLowerCase() !== "bearer") return null;
  return parts[1] || null;
}

/* ─── Authorization ───────────────────────────────────────────────────────── */

/**
 * Check whether an authenticated user has the required role.
 *
 * @param {TokenPayload} payload
 * @param {string}       requiredRole
 * @returns {boolean}
 */
export function hasRole(payload, requiredRole) {
  return Array.isArray(payload?.roles) && payload.roles.includes(requiredRole);
}

/* ─── Middleware-style helper ─────────────────────────────────────────────── */

/**
 * Authenticate and optionally authorise an incoming request object.
 * This is the single entry-point used by gateway.js.
 *
 * @param {object} request
 * @param {object} [request.headers]   - Header map (keys lowercase or camelCase)
 * @param {string} [request.authorization] - Shortcut: raw Authorization header value
 * @param {string} [requiredRole]      - If provided, the caller must hold this role
 * @param {number} [nowSec]            - Injectable clock
 * @returns {AuthResult}
 */
export function authenticate(request, requiredRole = null, nowSec) {
  const authHeader =
    request?.authorization ??
    request?.headers?.authorization ??
    request?.headers?.Authorization ??
    "";

  const token = extractBearerToken(authHeader);
  const result = validateToken(token, nowSec);

  if (!result.valid) return result;

  if (requiredRole && !hasRole(result.payload, requiredRole)) {
    return {
      valid:      false,
      payload:    result.payload,
      statusCode: 403,
      message:    `Forbidden – requires role: ${requiredRole}`,
    };
  }

  return result;
}
