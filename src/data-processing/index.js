/**
 * src/data-processing/index.js
 *
 * Public API for the Data Processing module.
 */

export {
  KEYWORD_TICKER_MAP,
  scoreSentiment,
  scoreToLabel,
  extractMentionedTickers,
  analyseNewsItem,
  analyseNewsFeed,
  computePortfolioExposure,
} from "./analyzer.js";

export {
  IMPACT_GRAPH,
  detectTriggers,
  mapRippleEffects,
  identifyRippleEffects,
} from "./matcher.js";
