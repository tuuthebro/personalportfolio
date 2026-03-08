/**
 * src/gateway/versioning.js
 *
 * API Versioning & Payload Transformation
 * ────────────────────────────────────────
 * Implements the "API Adaptation" use case from the diagram:
 *
 *   Web    ──GET /v2/home──►  API Gateway  ──► Rich payload (v2 format)
 *   Mobile ──GET /v1/home──►  API Gateway  ──► Reduced payload (v1 format)
 *
 * Responsibilities:
 *   1. Route versioning  – extract the API version from the request path
 *      ("/v1/...", "/v2/...") or Accept-Version header.
 *   2. Upstream routing  – always call the latest service regardless of
 *      the client's requested version.
 *   3. Payload transformation  – adapt the canonical service response to the
 *      format expected by the requesting client.
 *
 * Transformation rules:
 *
 *   v2 (web / rich)
 *     • Identical to the canonical service response.
 *     • Extra fields: marketCap, high, low, volume, sector, sentiment details.
 *
 *   v1 (mobile / reduced)
 *     • Stripped-down payload: only ticker, price, changePct, name, action.
 *     • No nested objects; flat structure for efficient mobile parsing.
 *
 * Adding a new API version:
 *   1. Add a transformer to TRANSFORMERS.
 *   2. Register the version string in SUPPORTED_VERSIONS.
 */

/** @typedef {"v1"|"v2"} ApiVersion */

/** Supported version identifiers. */
export const SUPPORTED_VERSIONS = new Set(["v1", "v2"]);

/** Default / latest version used when none is specified. */
export const DEFAULT_VERSION = "v2";

/* ─── Version extraction ──────────────────────────────────────────────────── */

/**
 * Extract the API version from a URL path string.
 * Matches "/v1/...", "/v2/...", "/api/v1/..." etc.
 *
 * @param {string} path - URL path, e.g. "/v2/home"
 * @returns {ApiVersion|null} Extracted version, or null if not found.
 */
export function extractVersionFromPath(path) {
  if (typeof path !== "string") return null;
  const match = path.match(/\/(v\d+)\//i) ?? path.match(/\/(v\d+)$/i);
  if (!match) return null;
  const v = match[1].toLowerCase();
  return SUPPORTED_VERSIONS.has(v) ? v : null;
}

/**
 * Determine the API version from a request object.
 * Checks (in order): path, Accept-Version header, query param.
 *
 * @param {object} request
 * @param {string} [request.path]
 * @param {object} [request.headers]
 * @param {object} [request.query]
 * @returns {ApiVersion}
 */
export function resolveVersion(request) {
  if (request?.path) {
    const fromPath = extractVersionFromPath(request.path);
    if (fromPath) return fromPath;
  }

  const headerVersion = request?.headers?.["accept-version"] ??
                        request?.headers?.["Accept-Version"];
  if (headerVersion && SUPPORTED_VERSIONS.has(headerVersion.toLowerCase())) {
    return headerVersion.toLowerCase();
  }

  const queryVersion = request?.query?.version;
  if (queryVersion && SUPPORTED_VERSIONS.has(queryVersion.toLowerCase())) {
    return queryVersion.toLowerCase();
  }

  return DEFAULT_VERSION;
}

/* ─── Payload transformers ────────────────────────────────────────────────── */

/**
 * v2 transformer – rich payload (web clients).
 * Passes through the full canonical response unchanged.
 *
 * @param {any} canonicalResponse
 * @returns {any}
 */
export function transformV2(canonicalResponse) {
  return canonicalResponse;
}

/**
 * v1 transformer – reduced payload (mobile clients).
 *
 * For arrays of stock quotes, strips to: ticker, name, price, changePct, action.
 * For dashboard objects, strips each nested service payload.
 * For any other shape, removes fields listed in V1_STRIP_FIELDS.
 *
 * @param {any} canonicalResponse
 * @returns {any}
 */

const V1_STRIP_FIELDS = new Set([
  "marketCap", "high", "low", "volume", "sector", "sentiment",
  "impactedSectors", "sentimentScore", "relevanceScore", "catalysts",
  "priceTarget", "timeframe", "confidence", "rationale",
]);

export function transformV1(canonicalResponse) {
  if (Array.isArray(canonicalResponse)) {
    return canonicalResponse.map((item) => stripV1(item));
  }
  if (canonicalResponse && typeof canonicalResponse === "object") {
    return stripV1(canonicalResponse);
  }
  return canonicalResponse;
}

/** Remove V1_STRIP_FIELDS from a plain object (shallow). */
function stripV1(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  const result = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (!V1_STRIP_FIELDS.has(k)) {
      result[k] = Array.isArray(v) ? v.map((i) => stripV1(i)) : v;
    }
  });
  return result;
}

/** @type {Record<ApiVersion, function>} */
const TRANSFORMERS = {
  v1: transformV1,
  v2: transformV2,
};

/* ─── Public entry point ──────────────────────────────────────────────────── */

/**
 * Transform a canonical service response to the format expected by the
 * requesting API version.
 *
 * @param {any}        canonicalResponse - Full response from upstream service
 * @param {ApiVersion} version           - Target version
 * @returns {any} Transformed response
 */
export function applyVersionTransform(canonicalResponse, version = DEFAULT_VERSION) {
  const transformer = TRANSFORMERS[version] ?? TRANSFORMERS[DEFAULT_VERSION];
  return transformer(canonicalResponse);
}
