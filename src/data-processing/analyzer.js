/**
 * src/data-processing/analyzer.js
 *
 * Real-Time Analysis Module.
 *
 * Provides algorithms that analyse incoming news and market data streams,
 * compute sentiment scores, and map events to the portfolio tickers they
 * are most likely to impact.
 */

import { TICKER_SECTORS, SECTOR_COLORS } from "../data-collection/marketApi.js";

/* ─── Keyword → ticker relevance tables ─────────────────────────────────── */

/**
 * Industry-keyword map.
 * Keys are lowercase terms that frequently appear in news headlines;
 * values are arrays of ticker symbols that are directly exposed to those terms.
 */
export const KEYWORD_TICKER_MAP = {
  /* AI / semiconductors */
  "artificial intelligence": ["NVDA", "GOOGL", "META", "AMZN", "TEM"],
  "gpu":                     ["NVDA"],
  "semiconductor":           ["NVDA", "MU", "AVGO"],
  "chips act":               ["NVDA", "MU", "AVGO"],
  "large language model":    ["NVDA", "GOOGL", "META"],
  llm:                       ["NVDA", "GOOGL", "META"],
  /* Cloud / hyperscalers */
  "data center":             ["NVDA", "AMZN", "GOOGL", "CEG", "VST", "NEE"],
  cloud:                     ["AMZN", "GOOGL", "META"],
  /* Storage */
  "memory shortage":         ["MU", "SNDK", "WDC", "STX", "PSTG"],
  nand:                      ["SNDK", "WDC", "STX", "MU"],
  dram:                      ["MU"],
  storage:                   ["SNDK", "WDC", "STX", "MU", "PSTG"],
  /* Power / nuclear */
  nuclear:                   ["CEG", "CCJ", "VST"],
  uranium:                   ["CCJ", "CEG"],
  "power grid":              ["GEV", "ETN", "NEE", "CEG"],
  renewable:                 ["NEE", "GEV"],
  electricity:               ["CEG", "VST", "NEE", "GEV"],
  /* Logistics / transportation */
  freight:                   ["UBER", "AMZN"],
  shipping:                  ["AMZN", "UBER"],
  "supply chain":            ["AMZN", "UBER", "GOOGL"],
  /* Finance / payments */
  fintech:                   ["V"],
  payments:                  ["V"],
  "credit card":             ["V"],
  /* Energy / oil */
  "crude oil":               ["VST", "CEG"],
  opec:                      ["VST"],
  /* Congressional / regulatory */
  congress:                  ["AVGO", "ETN"],
  regulation:                ["GOOGL", "META", "AVGO"],
  antitrust:                 ["GOOGL", "META", "AMZN"],
};

/**
 * Sentiment signal words used for basic rule-based analysis.
 */
const BULLISH_WORDS = [
  "surge", "rally", "beat", "record", "upgrade", "partnership", "contract",
  "growth", "expansion", "breakthrough", "acquisition", "approval",
  "bullish", "buy", "long", "invest",
];

const BEARISH_WORDS = [
  "drop", "fall", "miss", "downgrade", "layoff", "breach", "delay",
  "shortage", "recall", "fine", "ban", "bearish", "sell", "short", "crash",
  "decline", "loss", "cut",
];

/* ─── Public functions ───────────────────────────────────────────────────── */

/**
 * Compute a numeric sentiment score in [-1, 1] for the given text.
 *   +1.0 → strongly bullish
 *    0.0 → neutral
 *   -1.0 → strongly bearish
 *
 * @param {string} text - Headline, summary, or post content.
 * @returns {number}
 */
export function scoreSentiment(text) {
  if (!text || typeof text !== "string") return 0;
  const lower = text.toLowerCase();

  let score = 0;
  BULLISH_WORDS.forEach((w) => { if (lower.includes(w)) score += 1; });
  BEARISH_WORDS.forEach((w) => { if (lower.includes(w)) score -= 1; });

  /* Clamp and normalise to [-1, 1] */
  const max = Math.max(BULLISH_WORDS.length, BEARISH_WORDS.length);
  return Math.max(-1, Math.min(1, score / max));
}

/**
 * Convert a numeric sentiment score to a human-readable label.
 *
 * @param {number} score - Value in [-1, 1].
 * @returns {"bullish"|"bearish"|"neutral"}
 */
export function scoreToLabel(score) {
  if (score > 0.05) return "bullish";
  if (score < -0.05) return "bearish";
  return "neutral";
}

/**
 * Extract portfolio ticker symbols mentioned in the given text.
 * Checks both the predefined keyword map and direct ticker mentions
 * (e.g. "$NVDA" or bare "NVDA").
 *
 * @param {string} text       - Text to scan.
 * @param {string[]} tickers  - Full list of tracked tickers.
 * @returns {string[]} Deduplicated array of matching tickers.
 */
export function extractMentionedTickers(text, tickers) {
  if (!text || !Array.isArray(tickers)) return [];
  const lower = text.toLowerCase();
  const upper = text.toUpperCase();
  const found = new Set();

  /* Direct ticker mentions (with or without leading $, must be whole word) */
  tickers.forEach((t) => {
    /* Match $TICKER or bare TICKER as a whole word */
    const pattern = new RegExp(`(?:^|[\\s,$])${t}(?=[\\s,.$!?]|$)`, "i");
    if (pattern.test(upper)) found.add(t);
  });

  /* Keyword-based inference */
  Object.entries(KEYWORD_TICKER_MAP).forEach(([keyword, related]) => {
    if (lower.includes(keyword)) {
      related.forEach((t) => {
        if (tickers.includes(t)) found.add(t);
      });
    }
  });

  return Array.from(found);
}

/**
 * Analyse a news item and return an enriched version with computed fields.
 *
 * @param {import('../data-collection/newsApi').NewsItem} newsItem
 * @param {string[]} [trackedTickers]
 * @returns {AnalysedNewsItem}
 *
 * @typedef {object} AnalysedNewsItem
 * @property {string}   headline
 * @property {string}   source
 * @property {string}   time
 * @property {string[]} tickers
 * @property {string}   sentiment     - Original label from the API
 * @property {number}   sentimentScore
 * @property {string}   computedSentiment - scoreSentiment result label
 * @property {string}   summary
 * @property {string}   industry
 * @property {string[]} impactedSectors  - Unique sector names
 * @property {number}   relevanceScore  - 0–100 relevance to portfolio
 */
export function analyseNewsItem(newsItem, trackedTickers = Object.keys(TICKER_SECTORS)) {
  const combinedText = `${newsItem.headline ?? ""} ${newsItem.summary ?? ""}`;
  const sentimentScore = scoreSentiment(combinedText);
  const computedSentiment = scoreToLabel(sentimentScore);

  /* Merge tickers from API response with those inferred from text */
  const inferredTickers = extractMentionedTickers(combinedText, trackedTickers);
  const allTickers = Array.from(
    new Set([...(newsItem.tickers ?? []), ...inferredTickers])
  ).filter((t) => trackedTickers.includes(t));

  /* Derive impacted sectors */
  const impactedSectors = Array.from(
    new Set(allTickers.map((t) => TICKER_SECTORS[t]).filter(Boolean))
  );

  /* Relevance score: proportion of tickers impacted, scaled to 100 */
  const relevanceScore =
    trackedTickers.length > 0
      ? Math.round((allTickers.length / trackedTickers.length) * 100)
      : 0;

  return {
    ...newsItem,
    tickers: allTickers,
    sentimentScore,
    computedSentiment,
    impactedSectors,
    relevanceScore,
  };
}

/**
 * Analyse an array of news items, sorted descending by relevance.
 *
 * @param {import('../data-collection/newsApi').NewsItem[]} items
 * @param {string[]} [trackedTickers]
 * @returns {AnalysedNewsItem[]}
 */
export function analyseNewsFeed(items, trackedTickers) {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => analyseNewsItem(item, trackedTickers))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}

/**
 * Compute a summary of portfolio exposure to the current news environment.
 *
 * @param {AnalysedNewsItem[]} analysedItems
 * @returns {PortfolioExposureSummary}
 *
 * @typedef {object} PortfolioExposureSummary
 * @property {number} overallScore     - Weighted average sentiment (-1 to 1)
 * @property {string} overallSentiment
 * @property {Record<string,number>} sectorScores  - Per-sector average scores
 * @property {string[]} topBullishTickers
 * @property {string[]} topBearishTickers
 */
export function computePortfolioExposure(analysedItems) {
  if (!Array.isArray(analysedItems) || analysedItems.length === 0) {
    return {
      overallScore: 0,
      overallSentiment: "neutral",
      sectorScores: {},
      topBullishTickers: [],
      topBearishTickers: [],
    };
  }

  const tickerScores = {};
  const sectorAccum = {};

  analysedItems.forEach((item) => {
    const w = (item.relevanceScore ?? 0) + 1; /* weight by relevance */
    item.tickers?.forEach((t) => {
      tickerScores[t] = (tickerScores[t] ?? 0) + item.sentimentScore * w;
    });
    item.impactedSectors?.forEach((s) => {
      if (!sectorAccum[s]) sectorAccum[s] = { sum: 0, count: 0 };
      sectorAccum[s].sum   += item.sentimentScore;
      sectorAccum[s].count += 1;
    });
  });

  /* Overall score = mean of item scores */
  const totalScore =
    analysedItems.reduce((acc, i) => acc + i.sentimentScore, 0) /
    analysedItems.length;

  const sectorScores = Object.fromEntries(
    Object.entries(sectorAccum).map(([s, { sum, count }]) => [s, sum / count])
  );

  const sorted = Object.entries(tickerScores).sort((a, b) => b[1] - a[1]);
  const topBullishTickers = sorted.filter(([, v]) => v > 0).slice(0, 5).map(([t]) => t);
  const topBearishTickers = sorted.filter(([, v]) => v < 0).slice(-5).reverse().map(([t]) => t);

  return {
    overallScore:     totalScore,
    overallSentiment: scoreToLabel(totalScore),
    sectorScores,
    topBullishTickers,
    topBearishTickers,
  };
}
