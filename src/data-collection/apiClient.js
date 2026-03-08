/**
 * src/data-collection/apiClient.js
 *
 * Core HTTP client used by every data-collection sub-module.
 * Reads the Anthropic API key from the environment (ANTHROPIC_API_KEY) so that
 * credentials are never hard-coded in source files.
 *
 * In a browser build the key must be injected via a backend proxy or a build-
 * time environment variable (e.g. Vite's import.meta.env.VITE_ANTHROPIC_API_KEY).
 * The helper below accepts an optional override so both paths are supported.
 */

const DEFAULT_MODEL = "claude-sonnet-4-20250514";
const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";

/**
 * Resolve the Anthropic API key from the runtime environment.
 * Supports Node.js (process.env) and browser build tools (import.meta.env).
 *
 * @returns {string|undefined}
 */
function resolveApiKey() {
  if (typeof process !== "undefined" && process.env?.ANTHROPIC_API_KEY) {
    return process.env.ANTHROPIC_API_KEY;
  }
  /* Vite / CRA style build-time injection */
  try {
    if (import.meta?.env?.VITE_ANTHROPIC_API_KEY) {
      return import.meta.env.VITE_ANTHROPIC_API_KEY;
    }
  } catch (_) {
    /* import.meta not available in Node – ignore */
  }
  return undefined;
}

/**
 * Send a request to the Anthropic Messages API and return the parsed JSON
 * payload, or null on failure.
 *
 * @param {string} systemPrompt  - Instructions that shape the model's response.
 * @param {string} userMessage   - The specific query / task.
 * @param {object} [options]     - Optional overrides.
 * @param {string} [options.apiKey]    - API key (overrides env resolution).
 * @param {string} [options.model]     - Model identifier override.
 * @param {number} [options.maxTokens] - Max tokens for the response.
 * @returns {Promise<any|null>}  Parsed JSON value, or null on error.
 */
export async function aiSearch(systemPrompt, userMessage, options = {}) {
  const apiKey = options.apiKey ?? resolveApiKey();
  if (!apiKey) {
    console.warn(
      "[apiClient] ANTHROPIC_API_KEY is not set. " +
        "Copy .env.example to .env and fill in your key."
    );
    return null;
  }

  try {
    const response = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: options.model ?? DEFAULT_MODEL,
        max_tokens: options.maxTokens ?? 1000,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
        tools: [{ type: "web_search_20250305", name: "web_search" }],
      }),
    });

    if (!response.ok) {
      console.error(`[apiClient] HTTP ${response.status}: ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    const text =
      data.content
        ?.filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("") ?? "";

    return parseJsonFromText(text);
  } catch (err) {
    console.error("[apiClient] Request failed:", err);
    return null;
  }
}

/**
 * Extract the first valid JSON array or object from a text string.
 * Strips markdown code-fences before parsing.
 *
 * @param {string} text
 * @returns {any|null}
 */
export function parseJsonFromText(text) {
  if (!text || typeof text !== "string") return null;
  const clean = text.replace(/```json|```/g, "").trim();

  /* Try array first */
  const arrStart = clean.indexOf("[");
  const arrEnd = clean.lastIndexOf("]");
  if (arrStart !== -1 && arrEnd !== -1 && arrEnd > arrStart) {
    try {
      return JSON.parse(clean.substring(arrStart, arrEnd + 1));
    } catch (_) {
      /* fall through to object attempt */
    }
  }

  /* Try object */
  const objStart = clean.indexOf("{");
  const objEnd = clean.lastIndexOf("}");
  if (objStart !== -1 && objEnd !== -1 && objEnd > objStart) {
    try {
      return JSON.parse(clean.substring(objStart, objEnd + 1));
    } catch (_) {
      /* fall through */
    }
  }

  return null;
}
