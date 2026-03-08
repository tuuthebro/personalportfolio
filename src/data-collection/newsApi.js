/**
 * src/data-collection/newsApi.js
 *
 * Fetches live headlines and structured news items from a variety of industry
 * verticals: AI/tech, logistics & transportation, finance, energy/oil, and
 * other commercial sectors.
 *
 * Primary method: the AI-search helper in apiClient.js (backed by Claude with
 * web-search tool access), which returns pre-structured JSON.
 *
 * Secondary method: direct News API calls via fetchHeadlinesDirect(), used
 * when a NEWS_API_KEY is configured and a fallback is desired.
 */

import { aiSearch } from "./apiClient.js";

/**
 * Industry verticals used to scope news queries.
 * Maps a short key to human-readable labels used in prompts.
 */
export const INDUSTRY_VERTICALS = {
  ai_tech:        "AI, semiconductors, and cloud computing",
  logistics:      "logistics, supply chain, and freight transportation",
  finance:        "financial markets, banking, and fintech",
  energy_oil:     "energy, oil & gas, nuclear power, and renewables",
  commercial:     "retail, e-commerce, and commercial real estate",
  congress:       "congressional stock trades and STOCK Act filings",
};

/**
 * Fetch live market-moving news headlines.
 * Returns an array of structured news items.
 *
 * @param {string[]} [verticals] - Keys from INDUSTRY_VERTICALS to include.
 *   Defaults to all verticals.
 * @param {number}  [limit=8]   - Maximum items to return.
 * @returns {Promise<NewsItem[]>}
 *
 * @typedef {object} NewsItem
 * @property {string}   headline
 * @property {string}   source
 * @property {string}   time        - Human-readable age, e.g. "2h ago"
 * @property {string[]} tickers     - Affected ticker symbols
 * @property {string}   sentiment   - "bullish" | "bearish" | "neutral"
 * @property {string}   summary     - One-sentence summary
 * @property {string}   industry    - Vertical key from INDUSTRY_VERTICALS
 */
export async function fetchLiveNews(
  verticals = Object.keys(INDUSTRY_VERTICALS),
  limit = 8
) {
  const topicList = verticals
    .map((k) => INDUSTRY_VERTICALS[k])
    .filter(Boolean)
    .join("; ");

  const data = await aiSearch(
    `Return ONLY a JSON array of ${limit} items. ` +
      'Each element: {"headline":"...","source":"...","time":"2h ago",' +
      '"tickers":["NVDA"],"sentiment":"bullish","summary":"One sentence summary",' +
      '"industry":"ai_tech"}. ' +
      "Sentiment must be bullish, bearish, or neutral. " +
      "Industry must be one of: " + Object.keys(INDUSTRY_VERTICALS).join(", ") + ". " +
      "Focus on market-moving events. No text outside JSON.",
    `Latest breaking news and market-moving events for: ${topicList}`
  );

  if (!Array.isArray(data)) return [];

  /* Normalise and validate each item */
  return data.map((item) => ({
    headline: item.headline ?? "",
    source:   item.source   ?? "Unknown",
    time:     item.time     ?? "recently",
    tickers:  Array.isArray(item.tickers) ? item.tickers : [],
    sentiment: normaliseSentiment(item.sentiment),
    summary:  item.summary  ?? "",
    industry: item.industry ?? "commercial",
  }));
}

/**
 * Fetch news specifically about global logistics & transportation disruptions.
 * These events can ripple into multiple portfolio sectors.
 *
 * @param {number} [limit=5]
 * @returns {Promise<NewsItem[]>}
 */
export async function fetchLogisticsNews(limit = 5) {
  const data = await aiSearch(
    `Return ONLY a JSON array of ${limit} items. ` +
      'Each element: {"headline":"...","source":"...","time":"3h ago",' +
      '"tickers":["UBER","AMZN"],"sentiment":"bearish","summary":"...","industry":"logistics"}. ' +
      "No text outside JSON.",
    "Latest news on global shipping, freight, port disruptions, and supply chain events"
  );

  if (!Array.isArray(data)) return [];
  return data.map(normaliseNewsItem);
}

/**
 * Fetch energy-sector headlines (oil price, nuclear, renewables).
 *
 * @param {number} [limit=5]
 * @returns {Promise<NewsItem[]>}
 */
export async function fetchEnergyNews(limit = 5) {
  const data = await aiSearch(
    `Return ONLY a JSON array of ${limit} items. ` +
      'Each element: {"headline":"...","source":"...","time":"1h ago",' +
      '"tickers":["CEG","GEV","VST","CCJ","NEE"],"sentiment":"bullish","summary":"...","industry":"energy_oil"}. ' +
      "No text outside JSON.",
    "Latest news on oil prices, OPEC decisions, nuclear energy, and renewable power buildout"
  );

  if (!Array.isArray(data)) return [];
  return data.map(normaliseNewsItem);
}

/**
 * Fallback: fetch raw headlines from the News API service.
 * Requires NEWS_API_KEY in the environment.
 * Returns an empty array when the key is absent.
 *
 * @param {string} query - Search query string.
 * @param {number} [pageSize=5]
 * @returns {Promise<{title:string, source:string, url:string, publishedAt:string}[]>}
 */
export async function fetchHeadlinesDirect(query, pageSize = 5) {
  const apiKey =
    (typeof process !== "undefined" && process.env?.NEWS_API_KEY) ?? "";

  if (!apiKey) {
    console.warn("[newsApi] NEWS_API_KEY not set – skipping direct fetch.");
    return [];
  }

  try {
    const url =
      `https://newsapi.org/v2/everything?` +
      `q=${encodeURIComponent(query)}&pageSize=${pageSize}&sortBy=publishedAt` +
      `&apiKey=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = await res.json();
    return (json.articles ?? []).map((a) => ({
      title:       a.title ?? "",
      source:      a.source?.name ?? "Unknown",
      url:         a.url ?? "",
      publishedAt: a.publishedAt ?? "",
    }));
  } catch (err) {
    console.error("[newsApi] fetchHeadlinesDirect error:", err);
    return [];
  }
}

/* ─── Internal helpers ──────────────────────────────────────────────────── */

function normaliseSentiment(raw) {
  if (!raw) return "neutral";
  const lower = String(raw).toLowerCase();
  if (lower === "bullish") return "bullish";
  if (lower === "bearish") return "bearish";
  return "neutral";
}

function normaliseNewsItem(item) {
  return {
    headline: item.headline ?? "",
    source:   item.source   ?? "Unknown",
    time:     item.time     ?? "recently",
    tickers:  Array.isArray(item.tickers) ? item.tickers : [],
    sentiment: normaliseSentiment(item.sentiment),
    summary:  item.summary  ?? "",
    industry: item.industry ?? "commercial",
  };
}
