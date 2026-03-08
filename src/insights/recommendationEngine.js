/**
 * src/insights/recommendationEngine.js
 *
 * Recommendation Engine (Insights & Recommendations module).
 *
 * Combines rule-based signal scoring (from the data-processing module) with
 * an AI-powered predictive layer to surface actionable portfolio suggestions.
 *
 * Architecture:
 *  1. Rule-based tier  – fast, deterministic, no API calls.
 *  2. AI predictive tier – asks Claude to synthesise recent events into
 *     forward-looking portfolio recommendations (requires API key).
 */

import { aiSearch } from "../data-collection/apiClient.js";
import {
  analyseNewsFeed,
  computePortfolioExposure,
  scoreSentiment,
  scoreToLabel,
} from "../data-processing/analyzer.js";
import { identifyRippleEffects } from "../data-processing/matcher.js";
import { TICKER_SECTORS, TICKER_NAMES } from "../data-collection/marketApi.js";

/* ─── Signal weights for rule-based scoring ──────────────────────────────── */

const SIGNAL_WEIGHTS = {
  newsImpact:   0.35,   /* cumulative news sentiment for the ticker        */
  rippleEffect: 0.25,   /* cross-sector ripple effects                     */
  momentum:     0.25,   /* recent price momentum (changePct)               */
  congressional:0.15,   /* recent congressional BUY activity for the ticker */
};

/* ─── Public functions ───────────────────────────────────────────────────── */

/**
 * Generate rule-based portfolio recommendations from live data.
 *
 * @param {object} params
 * @param {import('../data-collection/newsApi').NewsItem[]} params.news
 * @param {Record<string, import('../data-collection/marketApi').StockQuote>} params.stocks
 * @param {import('../data-collection/marketApi').CongressTrade[]} params.congressTrades
 * @param {string[]} [params.trackedTickers]
 * @returns {Recommendation[]}
 *
 * @typedef {object} Recommendation
 * @property {string}   ticker
 * @property {string}   company
 * @property {string}   sector
 * @property {string}   action      - "BUY" | "WATCH" | "SELL" | "HOLD"
 * @property {number}   score       - Composite score in [-1, 1]
 * @property {string}   rationale   - Human-readable reasoning
 * @property {string[]} catalysts   - Key drivers
 * @property {string}   confidence  - "high" | "medium" | "low"
 */
export function generateRuleBasedRecommendations({
  news = [],
  stocks = {},
  congressTrades = [],
  trackedTickers = Object.keys(TICKER_SECTORS),
}) {
  const analysedNews = analyseNewsFeed(news, trackedTickers);

  return trackedTickers
    .map((ticker) => {
      const catalysts = [];
      let compositeScore = 0;

      /* 1. News impact */
      const relevantNews = analysedNews.filter((n) => n.tickers.includes(ticker));
      const newsScore =
        relevantNews.length > 0
          ? relevantNews.reduce((s, n) => s + n.sentimentScore, 0) / relevantNews.length
          : 0;
      if (newsScore > 0.05)  catalysts.push(`Positive news sentiment (${relevantNews.length} articles)`);
      if (newsScore < -0.05) catalysts.push(`Negative news sentiment (${relevantNews.length} articles)`);
      compositeScore += newsScore * SIGNAL_WEIGHTS.newsImpact;

      /* 2. Cross-sector ripple effects */
      const rippleTexts = news.map((n) => `${n.headline} ${n.summary}`).join(". ");
      const ripples = identifyRippleEffects(rippleTexts, trackedTickers);
      const tickerRipples = ripples.filter((r) => r.tickers.includes(ticker));
      const posRipples = tickerRipples.filter((r) => r.direction === "positive").length;
      const negRipples = tickerRipples.filter((r) => r.direction === "negative").length;
      const rippleScore = posRipples - negRipples;

      if (posRipples > 0) catalysts.push(`${posRipples} positive ripple effect(s)`);
      if (negRipples > 0) catalysts.push(`${negRipples} negative ripple effect(s)`);
      compositeScore += (rippleScore / Math.max(1, tickerRipples.length)) * SIGNAL_WEIGHTS.rippleEffect;

      /* 3. Price momentum */
      const quote = stocks[ticker];
      const momentumScore = quote?.changePct != null ? Math.min(1, Math.max(-1, quote.changePct / 5)) : 0;
      if (momentumScore > 0.1)  catalysts.push(`Strong positive price momentum (+${(quote?.changePct ?? 0).toFixed(2)}%)`);
      if (momentumScore < -0.1) catalysts.push(`Negative price momentum (${(quote?.changePct ?? 0).toFixed(2)}%)`);
      compositeScore += momentumScore * SIGNAL_WEIGHTS.momentum;

      /* 4. Congressional signal */
      const recentBuys  = congressTrades.filter((t) => t.ticker === ticker && t.action === "Purchase").length;
      const recentSells = congressTrades.filter((t) => t.ticker === ticker && t.action === "Sale").length;
      const congressScore = (recentBuys - recentSells) / Math.max(1, recentBuys + recentSells);
      if (recentBuys  > 0) catalysts.push(`${recentBuys} congressional purchase(s)`);
      if (recentSells > 0) catalysts.push(`${recentSells} congressional sale(s)`);
      compositeScore += congressScore * SIGNAL_WEIGHTS.congressional;

      /* Determine action */
      const action =
        compositeScore >  0.25 ? "BUY"   :
        compositeScore >  0.05 ? "WATCH" :
        compositeScore < -0.15 ? "SELL"  : "HOLD";

      const confidence =
        catalysts.length >= 3 ? "high" :
        catalysts.length >= 1 ? "medium" : "low";

      const rationale =
        catalysts.length > 0
          ? catalysts.slice(0, 3).join("; ") + "."
          : "No significant signals at this time.";

      return {
        ticker,
        company: TICKER_NAMES[ticker] ?? ticker,
        sector:  TICKER_SECTORS[ticker] ?? "Unknown",
        action,
        score:   compositeScore,
        rationale,
        catalysts,
        confidence,
      };
    })
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
}

/**
 * Use the Claude API to generate AI-powered forward-looking portfolio
 * recommendations based on the latest analysed data.
 *
 * Falls back to rule-based recommendations when the API is unavailable.
 *
 * @param {object} params - Same parameters as generateRuleBasedRecommendations.
 * @returns {Promise<AIRecommendation[]>}
 *
 * @typedef {object} AIRecommendation
 * @property {string}   ticker
 * @property {string}   company
 * @property {string}   sector
 * @property {string}   action
 * @property {string}   rationale
 * @property {string}   timeframe    - e.g. "1-2 weeks"
 * @property {string}   priceTarget  - e.g. "$950" or "N/A"
 * @property {string}   riskLevel    - "low" | "medium" | "high"
 * @property {string[]} catalysts
 */
export async function generateAIRecommendations(params) {
  const {
    news = [],
    stocks = {},
    congressTrades = [],
    trackedTickers = Object.keys(TICKER_SECTORS),
  } = params;

  /* Build a concise data summary to include in the AI prompt */
  const newsSummary = news
    .slice(0, 6)
    .map((n) => `• ${n.headline} [${n.sentiment}]`)
    .join("\n");

  const congressSummary = congressTrades
    .slice(0, 5)
    .map((t) => `• ${t.politician} ${t.action} ${t.ticker} (${t.amount})`)
    .join("\n");

  const topMovers = trackedTickers
    .filter((t) => stocks[t]?.changePct != null)
    .sort((a, b) => Math.abs(stocks[b].changePct) - Math.abs(stocks[a].changePct))
    .slice(0, 8)
    .map((t) => `${t}: ${stocks[t].changePct >= 0 ? "+" : ""}${stocks[t].changePct?.toFixed(2)}%`)
    .join(", ");

  const systemPrompt =
    `You are a professional equity analyst. Return ONLY a JSON array of up to 5 portfolio recommendations. ` +
    `Each element: {"ticker":"NVDA","company":"NVIDIA","sector":"AI Infra","action":"BUY",` +
    `"rationale":"...","timeframe":"1-2 weeks","priceTarget":"$950","riskLevel":"medium",` +
    `"catalysts":["catalyst1","catalyst2"]}. ` +
    `action must be BUY, WATCH, HOLD, or SELL. riskLevel: low, medium, or high. No text outside JSON.`;

  const userMsg =
    `Portfolio: ${trackedTickers.join(", ")}\n\n` +
    `Latest news:\n${newsSummary || "None"}\n\n` +
    `Congressional activity:\n${congressSummary || "None"}\n\n` +
    `Today's price movers: ${topMovers || "N/A"}\n\n` +
    `Which positions should be actioned this week and why?`;

  const aiData = await aiSearch(systemPrompt, userMsg, { maxTokens: 1500 });

  if (Array.isArray(aiData) && aiData.length > 0) {
    return aiData.map((r) => ({
      ticker:      r.ticker      ?? "",
      company:     r.company     ?? TICKER_NAMES[r.ticker] ?? r.ticker,
      sector:      r.sector      ?? TICKER_SECTORS[r.ticker] ?? "Unknown",
      action:      r.action      ?? "HOLD",
      rationale:   r.rationale   ?? "",
      timeframe:   r.timeframe   ?? "1-2 weeks",
      priceTarget: r.priceTarget ?? "N/A",
      riskLevel:   r.riskLevel   ?? "medium",
      catalysts:   Array.isArray(r.catalysts) ? r.catalysts : [],
    }));
  }

  /* Fallback: convert rule-based output to the same shape */
  return generateRuleBasedRecommendations(params)
    .slice(0, 5)
    .map((r) => ({
      ticker:      r.ticker,
      company:     r.company,
      sector:      r.sector,
      action:      r.action,
      rationale:   r.rationale,
      timeframe:   "1-2 weeks",
      priceTarget: "N/A",
      riskLevel:   r.confidence === "high" ? "medium" : "low",
      catalysts:   r.catalysts,
    }));
}
