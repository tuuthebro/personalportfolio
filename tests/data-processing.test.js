/**
 * tests/data-processing.test.js
 *
 * Unit tests for the Data Processing module (analyzer + matcher).
 */

import {
  scoreSentiment,
  scoreToLabel,
  extractMentionedTickers,
  analyseNewsItem,
  analyseNewsFeed,
  computePortfolioExposure,
  KEYWORD_TICKER_MAP,
} from "../src/data-processing/analyzer.js";

import {
  detectTriggers,
  mapRippleEffects,
  identifyRippleEffects,
  IMPACT_GRAPH,
} from "../src/data-processing/matcher.js";

import { DEFAULT_TICKERS, TICKER_SECTORS } from "../src/data-collection/marketApi.js";

/* ─── scoreSentiment ─────────────────────────────────────────────────────── */

describe("scoreSentiment", () => {
  test("returns a number in [-1, 1]", () => {
    const s = scoreSentiment("NVIDIA surges to record high on AI chip demand");
    expect(typeof s).toBe("number");
    expect(s).toBeGreaterThanOrEqual(-1);
    expect(s).toBeLessThanOrEqual(1);
  });

  test("returns positive score for bullish text", () => {
    expect(scoreSentiment("stock surges to record on strong buy signals")).toBeGreaterThan(0);
  });

  test("returns negative score for bearish text", () => {
    expect(scoreSentiment("stock crashes and falls on short sell wave")).toBeLessThan(0);
  });

  test("returns zero for neutral text", () => {
    expect(scoreSentiment("")).toBe(0);
    expect(scoreSentiment(null)).toBe(0);
  });

  test("handles mixed signals – score is between extremes", () => {
    const s = scoreSentiment("stock surges then crashes sharply");
    expect(s).toBeGreaterThan(-1);
    expect(s).toBeLessThan(1);
  });
});

/* ─── scoreToLabel ───────────────────────────────────────────────────────── */

describe("scoreToLabel", () => {
  test("bullish for positive scores", () => {
    expect(scoreToLabel(0.5)).toBe("bullish");
    expect(scoreToLabel(0.06)).toBe("bullish");
  });

  test("bearish for negative scores", () => {
    expect(scoreToLabel(-0.5)).toBe("bearish");
    expect(scoreToLabel(-0.06)).toBe("bearish");
  });

  test("neutral for scores near zero", () => {
    expect(scoreToLabel(0)).toBe("neutral");
    expect(scoreToLabel(0.04)).toBe("neutral");
    expect(scoreToLabel(-0.04)).toBe("neutral");
  });
});

/* ─── extractMentionedTickers ────────────────────────────────────────────── */

describe("extractMentionedTickers", () => {
  test("finds direct ticker mentions", () => {
    const result = extractMentionedTickers("NVDA and AAPL rose sharply today", DEFAULT_TICKERS);
    expect(result).toContain("NVDA");
    expect(result).toContain("AAPL");
  });

  test("finds tickers prefixed with $", () => {
    const result = extractMentionedTickers("$META earnings beat estimates", DEFAULT_TICKERS);
    expect(result).toContain("META");
  });

  test("infers tickers from keywords", () => {
    const result = extractMentionedTickers("nuclear energy deal announced", DEFAULT_TICKERS);
    /* "nuclear" keyword maps to CEG, CCJ, VST */
    expect(result.some((t) => ["CEG", "CCJ", "VST"].includes(t))).toBe(true);
  });

  test("returns empty array when no tickers match", () => {
    const result = extractMentionedTickers("nothing relevant here", DEFAULT_TICKERS);
    expect(result).toEqual([]);
  });

  test("deduplicates results", () => {
    const result = extractMentionedTickers("NVDA NVDA NVDA", DEFAULT_TICKERS);
    const unique = [...new Set(result)];
    expect(result).toEqual(unique);
  });
});

/* ─── analyseNewsItem ────────────────────────────────────────────────────── */

describe("analyseNewsItem", () => {
  const sampleItem = {
    headline: "NVIDIA record revenue beats expectations on AI chip surge",
    source: "Reuters",
    time: "1h ago",
    tickers: ["NVDA"],
    sentiment: "bullish",
    summary: "Data-centre GPU demand drives record quarterly results.",
    industry: "ai_tech",
  };

  test("returns enriched object with required fields", () => {
    const result = analyseNewsItem(sampleItem, DEFAULT_TICKERS);
    expect(result).toHaveProperty("sentimentScore");
    expect(result).toHaveProperty("computedSentiment");
    expect(result).toHaveProperty("impactedSectors");
    expect(result).toHaveProperty("relevanceScore");
  });

  test("sentimentScore is a number in [-1, 1]", () => {
    const result = analyseNewsItem(sampleItem, DEFAULT_TICKERS);
    expect(result.sentimentScore).toBeGreaterThanOrEqual(-1);
    expect(result.sentimentScore).toBeLessThanOrEqual(1);
  });

  test("impactedSectors is an array", () => {
    const result = analyseNewsItem(sampleItem, DEFAULT_TICKERS);
    expect(Array.isArray(result.impactedSectors)).toBe(true);
  });

  test("relevanceScore is 0-100", () => {
    const result = analyseNewsItem(sampleItem, DEFAULT_TICKERS);
    expect(result.relevanceScore).toBeGreaterThanOrEqual(0);
    expect(result.relevanceScore).toBeLessThanOrEqual(100);
  });

  test("handles missing tickers gracefully", () => {
    const item = { ...sampleItem, tickers: undefined };
    expect(() => analyseNewsItem(item, DEFAULT_TICKERS)).not.toThrow();
  });
});

/* ─── analyseNewsFeed ────────────────────────────────────────────────────── */

describe("analyseNewsFeed", () => {
  const feed = [
    { headline: "NVDA record revenue", source: "X", time: "1h", tickers: ["NVDA"], sentiment: "bullish", summary: "AI boom", industry: "ai_tech" },
    { headline: "Memory prices crash", source: "Y", time: "2h", tickers: ["MU"], sentiment: "bearish", summary: "NAND oversupply", industry: "ai_tech" },
  ];

  test("returns an array of the same length", () => {
    expect(analyseNewsFeed(feed, DEFAULT_TICKERS)).toHaveLength(2);
  });

  test("returns empty array for empty input", () => {
    expect(analyseNewsFeed([], DEFAULT_TICKERS)).toEqual([]);
    expect(analyseNewsFeed(null, DEFAULT_TICKERS)).toEqual([]);
  });

  test("sorted by relevanceScore descending", () => {
    const result = analyseNewsFeed(feed, DEFAULT_TICKERS);
    if (result.length > 1) {
      expect(result[0].relevanceScore).toBeGreaterThanOrEqual(result[1].relevanceScore);
    }
  });
});

/* ─── computePortfolioExposure ───────────────────────────────────────────── */

describe("computePortfolioExposure", () => {
  test("returns object with required keys", () => {
    const items = [
      { sentimentScore: 0.4, tickers: ["NVDA"], impactedSectors: ["AI Infra"], relevanceScore: 5 },
    ];
    const result = computePortfolioExposure(items);
    expect(result).toHaveProperty("overallScore");
    expect(result).toHaveProperty("overallSentiment");
    expect(result).toHaveProperty("sectorScores");
    expect(result).toHaveProperty("topBullishTickers");
    expect(result).toHaveProperty("topBearishTickers");
  });

  test("returns neutral defaults for empty input", () => {
    const result = computePortfolioExposure([]);
    expect(result.overallSentiment).toBe("neutral");
    expect(result.overallScore).toBe(0);
  });
});

/* ─── detectTriggers ─────────────────────────────────────────────────────── */

describe("detectTriggers", () => {
  test("detects nuclear energy trigger", () => {
    const triggers = detectTriggers("nuclear power deal announced with Big Tech");
    expect(triggers).toContain("Nuclear/Energy Policy Shift");
  });

  test("detects supply chain trigger", () => {
    const triggers = detectTriggers("major supply chain disruption hits semiconductor industry");
    expect(triggers).toContain("Supply Chain Disruption");
  });

  test("detects regulatory trigger", () => {
    const triggers = detectTriggers("antitrust investigation launched against tech giant");
    expect(triggers).toContain("Regulatory Action (Tech)");
  });

  test("returns empty array for unrelated text", () => {
    expect(detectTriggers("sunny day in the park")).toEqual([]);
  });

  test("handles empty / null input", () => {
    expect(detectTriggers("")).toEqual([]);
    expect(detectTriggers(null)).toEqual([]);
  });
});

/* ─── mapRippleEffects ───────────────────────────────────────────────────── */

describe("mapRippleEffects", () => {
  test("returns RippleEffect objects with required fields", () => {
    const effects = mapRippleEffects(["Energy Price Spike"], DEFAULT_TICKERS);
    expect(effects.length).toBeGreaterThan(0);
    effects.forEach((e) => {
      expect(e).toHaveProperty("trigger");
      expect(e).toHaveProperty("sector");
      expect(e).toHaveProperty("direction");
      expect(e).toHaveProperty("reason");
      expect(e).toHaveProperty("tickers");
    });
  });

  test("tickers in ripple effects are all tracked", () => {
    const effects = mapRippleEffects(["Supply Chain Disruption"], DEFAULT_TICKERS);
    effects.forEach((e) => {
      e.tickers.forEach((t) => expect(DEFAULT_TICKERS).toContain(t));
    });
  });

  test("returns empty array for unknown trigger", () => {
    expect(mapRippleEffects(["Unknown Event XYZ"], DEFAULT_TICKERS)).toEqual([]);
  });

  test("handles empty triggers array", () => {
    expect(mapRippleEffects([], DEFAULT_TICKERS)).toEqual([]);
  });
});

/* ─── identifyRippleEffects ──────────────────────────────────────────────── */

describe("identifyRippleEffects", () => {
  test("end-to-end: text → ripple effects", () => {
    const effects = identifyRippleEffects(
      "OPEC announces supply chain disruption affecting semiconductor shipments",
      DEFAULT_TICKERS
    );
    expect(Array.isArray(effects)).toBe(true);
  });

  test("returns effects with direction field", () => {
    const effects = identifyRippleEffects("nuclear energy policy shift announced", DEFAULT_TICKERS);
    effects.forEach((e) => {
      expect(["positive", "negative", "mixed"]).toContain(e.direction);
    });
  });
});

/* ─── IMPACT_GRAPH integrity ─────────────────────────────────────────────── */

describe("IMPACT_GRAPH", () => {
  test("each entry has at least one downstream effect", () => {
    Object.entries(IMPACT_GRAPH).forEach(([, effects]) => {
      expect(effects.length).toBeGreaterThan(0);
    });
  });

  test("all directions are valid", () => {
    const validDirections = new Set(["positive", "negative", "mixed"]);
    Object.values(IMPACT_GRAPH).flat().forEach(({ direction }) => {
      expect(validDirections.has(direction)).toBe(true);
    });
  });
});
