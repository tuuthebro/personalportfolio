/**
 * tests/pipeline.test.js
 *
 * Unit tests for the Medallion Pipeline (Bronze → Silver → Gold).
 */

import {
  wrapRecord, ingestRecords, ingestFeeds, filterValid,
} from "../src/pipeline/bronze.js";

import {
  cleanRecord, cleanRecords, filterClean,
} from "../src/pipeline/silver.js";

import {
  buildSalesSummary,
  buildProductPerformance,
  buildMarketSnapshot,
  buildNewsSentimentRoll,
  buildPortfolioMetrics,
} from "../src/pipeline/gold.js";

import { runPipeline } from "../src/pipeline/pipeline.js";

/* ══════════════════════════════════════════════════════════════════════════ */
/* BRONZE LAYER                                                               */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("Bronze – wrapRecord", () => {
  test("wraps a raw record with required metadata", () => {
    const r = wrapRecord({ source: "database", table: "sales", raw: { id: "s1", amount: 100 } });
    expect(r._source).toBe("database");
    expect(r._table).toBe("sales");
    expect(r._error).toBeNull();
    expect(r._raw).toEqual({ id: "s1", amount: 100 });
    expect(r._id).toMatch(/^bronze-database-sales-/);
    expect(new Date(r._ingested_at).toISOString()).toBe(r._ingested_at);
  });
});

describe("Bronze – ingestRecords", () => {
  test("wraps each record in the array", () => {
    const result = ingestRecords({
      source: "api",
      table: "market_data",
      records: [{ ticker: "NVDA" }, { ticker: "MU" }],
    });
    expect(result).toHaveLength(2);
    result.forEach((r) => expect(r._error).toBeNull());
  });

  test("produces an error record for non-array input", () => {
    const result = ingestRecords({ source: "api", table: "market_data", records: "bad" });
    expect(result).toHaveLength(1);
    expect(result[0]._error).toContain("Expected array");
  });

  test("assigns unique IDs to each record", () => {
    const result = ingestRecords({
      source: "database",
      table: "sales",
      records: [{ id: "a" }, { id: "b" }, { id: "c" }],
    });
    const ids = result.map((r) => r._id);
    const unique = [...new Set(ids)];
    expect(unique).toHaveLength(3);
  });
});

describe("Bronze – ingestFeeds", () => {
  test("flattens multiple feeds", () => {
    const result = ingestFeeds([
      { source: "database", table: "sales",    records: [{ id: "s1" }] },
      { source: "api",      table: "news",     records: [{ headline: "AI boom" }] },
      { source: "app",      table: "customers",records: [{ id: "c1" }, { id: "c2" }] },
    ]);
    expect(result).toHaveLength(4);
    expect(result.map((r) => r._table).sort()).toEqual(["customers", "customers", "news", "sales"]);
  });
});

describe("Bronze – filterValid", () => {
  test("removes records with _error set", () => {
    const records = ingestRecords({ source: "api", table: "t", records: "bad" });
    expect(filterValid(records)).toHaveLength(0);
  });

  test("keeps records with _error = null", () => {
    const records = ingestRecords({
      source: "database",
      table: "sales",
      records: [{ id: "s1" }, { id: "s2" }],
    });
    expect(filterValid(records)).toHaveLength(2);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* SILVER LAYER                                                               */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("Silver – cleanRecord (sales)", () => {
  function makeSalesBronze(raw) {
    return wrapRecord({ source: "database", table: "sales", raw });
  }

  test("valid sales record is clean", () => {
    const silver = cleanRecord(makeSalesBronze({ id: "s1", amount: "150.50", customerId: "c1", date: "2026-01-01" }));
    expect(silver._clean).toBe(true);
    expect(silver.data.amount).toBe(150.50);
    expect(silver._violations).toHaveLength(0);
    expect(silver._bronze_id).toMatch(/^bronze-/);
  });

  test("missing id is a violation", () => {
    const silver = cleanRecord(makeSalesBronze({ amount: "100", customerId: "c1", date: "2026-01-01" }));
    expect(silver._clean).toBe(false);
    expect(silver._violations).toContain("missing: id");
  });

  test("non-numeric amount is a violation", () => {
    const silver = cleanRecord(makeSalesBronze({ id: "s1", amount: "abc", customerId: "c1", date: "2026-01-01" }));
    expect(silver._clean).toBe(false);
    expect(silver._violations.some((v) => v.includes("amount"))).toBe(true);
  });
});

describe("Silver – cleanRecord (customers)", () => {
  function makeCustBronze(raw) {
    return wrapRecord({ source: "database", table: "customers", raw });
  }

  test("normalises email to lowercase", () => {
    const silver = cleanRecord(makeCustBronze({ id: "c1", name: "  Alice ", email: "ALICE@EXAMPLE.COM" }));
    expect(silver.data.email).toBe("alice@example.com");
    expect(silver.data.name).toBe("Alice");
  });

  test("missing email is a violation", () => {
    const silver = cleanRecord(makeCustBronze({ id: "c1", name: "Bob" }));
    expect(silver._clean).toBe(false);
    expect(silver._violations).toContain("missing: email");
  });
});

describe("Silver – cleanRecord (products)", () => {
  function makeProdBronze(raw) {
    return wrapRecord({ source: "database", table: "products", raw });
  }

  test("lowercases category and trims name", () => {
    const silver = cleanRecord(makeProdBronze({ id: "p1", name: "  Widget  ", category: "TECH", price: "49.99" }));
    expect(silver.data.category).toBe("tech");
    expect(silver.data.name).toBe("Widget");
    expect(silver.data.price).toBe(49.99);
  });
});

describe("Silver – cleanRecord (market_data)", () => {
  function mkMkt(raw) {
    return wrapRecord({ source: "api", table: "market_data", raw });
  }

  test("coerces string numbers", () => {
    const silver = cleanRecord(mkMkt({ ticker: "NVDA", price: "875.50", changePct: "-1.23" }));
    expect(silver.data.price).toBe(875.50);
    expect(silver.data.changePct).toBe(-1.23);
    expect(silver._clean).toBe(true);
  });

  test("missing ticker is a violation", () => {
    const silver = cleanRecord(mkMkt({ price: "100" }));
    expect(silver._clean).toBe(false);
  });
});

describe("Silver – cleanRecord (news)", () => {
  function mkNews(raw) {
    return wrapRecord({ source: "api", table: "news", raw });
  }

  test("normalises sentiment to bullish/bearish/neutral", () => {
    expect(cleanRecord(mkNews({ headline: "h", sentiment: "BULLISH" })).data.sentiment).toBe("bullish");
    expect(cleanRecord(mkNews({ headline: "h", sentiment: "random"  })).data.sentiment).toBe("neutral");
    expect(cleanRecord(mkNews({ headline: "h" })).data.sentiment).toBe("neutral");
  });

  test("missing headline is a violation", () => {
    const silver = cleanRecord(mkNews({ sentiment: "bullish" }));
    expect(silver._clean).toBe(false);
  });
});

describe("Silver – filterClean", () => {
  test("returns only clean records", () => {
    const bronze = ingestRecords({
      source: "database",
      table: "sales",
      records: [
        { id: "s1", amount: "100", customerId: "c1", date: "2026-01-01" }, // clean
        { amount: "bad", customerId: "c1", date: "2026-01-01" },           // violations
      ],
    });
    const silver = cleanRecords(bronze);
    expect(filterClean(silver)).toHaveLength(1);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* GOLD LAYER                                                                 */
/* ══════════════════════════════════════════════════════════════════════════ */

function makeSilverSales(records) {
  const bronze = ingestRecords({ source: "database", table: "sales", records });
  return cleanRecords(bronze);
}

function makeSilverMarket(records) {
  const bronze = ingestRecords({ source: "api", table: "market_data", records });
  return cleanRecords(bronze);
}

function makeSilverNews(records) {
  const bronze = ingestRecords({ source: "api", table: "news", records });
  return cleanRecords(bronze);
}

describe("Gold – buildSalesSummary", () => {
  test("calculates totalRevenue and avgOrderValue", () => {
    const silver = makeSilverSales([
      { id: "s1", amount: "100", customerId: "c1", date: "2026-01-01" },
      { id: "s2", amount: "200", customerId: "c2", date: "2026-01-02" },
      { id: "s3", amount: "300", customerId: "c1", date: "2026-01-03" },
    ]);
    const gold = buildSalesSummary(silver);
    expect(gold._model).toBe("salesSummary");
    expect(gold.result.totalRevenue).toBe(600);
    expect(gold.result.orderCount).toBe(3);
    expect(gold.result.avgOrderValue).toBeCloseTo(200);
  });

  test("topCustomers lists highest spenders first", () => {
    const silver = makeSilverSales([
      { id: "s1", amount: "500", customerId: "c1", date: "2026-01-01" },
      { id: "s2", amount: "100", customerId: "c2", date: "2026-01-01" },
      { id: "s3", amount: "200", customerId: "c1", date: "2026-01-01" },
    ]);
    const gold = buildSalesSummary(silver);
    expect(gold.result.topCustomers[0].customerId).toBe("c1");
    expect(gold.result.topCustomers[0].totalSpend).toBe(700);
  });

  test("returns zero totals for empty input", () => {
    const gold = buildSalesSummary([]);
    expect(gold.result.totalRevenue).toBe(0);
    expect(gold.result.orderCount).toBe(0);
  });
});

describe("Gold – buildMarketSnapshot", () => {
  const records = [
    { ticker: "NVDA", price: "875", changePct: "2.5",  sector: "AI Infra" },
    { ticker: "MU",   price: "110", changePct: "-1.2",  sector: "Storage"  },
    { ticker: "CEG",  price: "240", changePct: "0.8",  sector: "Power"    },
  ];

  test("returns model with required fields", () => {
    const silver = makeSilverMarket(records);
    const gold   = buildMarketSnapshot(silver);
    expect(gold._model).toBe("marketSnapshot");
    expect(gold.result.tickers).toHaveLength(3);
    expect(gold.result.topGainers).toHaveLength(3);
    expect(gold.result.topLosers).toHaveLength(3);
  });

  test("topGainers has highest changePct first", () => {
    const silver = makeSilverMarket(records);
    const gold   = buildMarketSnapshot(silver);
    expect(gold.result.topGainers[0].ticker).toBe("NVDA");
  });

  test("topLosers has most negative changePct first", () => {
    const silver = makeSilverMarket(records);
    const gold   = buildMarketSnapshot(silver);
    expect(gold.result.topLosers[0].ticker).toBe("MU");
  });

  test("sectorAvgs includes all sectors", () => {
    const silver = makeSilverMarket(records);
    const gold   = buildMarketSnapshot(silver);
    const sectors = gold.result.sectorAvgs.map((s) => s.sector);
    expect(sectors).toContain("AI Infra");
    expect(sectors).toContain("Storage");
    expect(sectors).toContain("Power");
  });
});

describe("Gold – buildNewsSentimentRoll", () => {
  test("counts sentiment per ticker", () => {
    const silver = makeSilverNews([
      { headline: "NVDA surges", sentiment: "bullish", tickers: ["NVDA", "GOOGL"] },
      { headline: "NVDA dips",   sentiment: "bearish", tickers: ["NVDA"] },
      { headline: "MU neutral",  sentiment: "neutral", tickers: ["MU"] },
    ]);
    const gold = buildNewsSentimentRoll(silver);
    const nvda = gold.result.byTicker.find((t) => t.ticker === "NVDA");
    expect(nvda).toBeDefined();
    expect(nvda.bullish).toBe(1);
    expect(nvda.bearish).toBe(1);
    expect(nvda.total).toBe(2);
  });
});

describe("Gold – buildPortfolioMetrics", () => {
  const recs = [
    { ticker: "NVDA", action: "BUY",   sector: "AI Infra", score: 0.8 },
    { ticker: "MU",   action: "WATCH", sector: "Storage",  score: 0.3 },
    { ticker: "CEG",  action: "HOLD",  sector: "Power",    score: 0.1 },
    { ticker: "VST",  action: "SELL",  sector: "Power",    score: -0.4 },
  ];

  test("counts actions correctly", () => {
    const gold = buildPortfolioMetrics([], recs);
    expect(gold.result.actionDistribution.BUY).toBe(1);
    expect(gold.result.actionDistribution.WATCH).toBe(1);
    expect(gold.result.actionDistribution.HOLD).toBe(1);
    expect(gold.result.actionDistribution.SELL).toBe(1);
  });

  test("topOpportunities only includes BUY and WATCH", () => {
    const gold = buildPortfolioMetrics([], recs);
    gold.result.topOpportunities.forEach((o) => {
      expect(["BUY", "WATCH"]).toContain(o.action);
    });
  });

  test("sectorWeights sum to 100", () => {
    const gold = buildPortfolioMetrics([], recs);
    const total = gold.result.sectorWeights.reduce((a, s) => a + s.weight, 0);
    expect(total).toBe(100);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* PIPELINE ORCHESTRATOR                                                      */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("runPipeline", () => {
  const feeds = [
    {
      source: "database",
      table:  "sales",
      records: [
        { id: "s1", amount: "200", customerId: "c1", date: "2026-01-01" },
        { id: "s2", amount: "bad", customerId: "c2", date: "2026-01-02" }, // violation
      ],
    },
    {
      source: "api",
      table:  "market_data",
      records: [
        { ticker: "NVDA", price: "875", changePct: "2.0", sector: "AI Infra" },
      ],
    },
    {
      source: "api",
      table:  "news",
      records: [
        { headline: "NVDA all-time high", sentiment: "bullish", tickers: ["NVDA"] },
      ],
    },
  ];

  test("returns bronze, silver, gold, metrics", () => {
    const result = runPipeline({ feeds });
    expect(result).toHaveProperty("bronze");
    expect(result).toHaveProperty("silver");
    expect(result).toHaveProperty("gold");
    expect(result).toHaveProperty("metrics");
  });

  test("bronze total matches record count", () => {
    const result = runPipeline({ feeds });
    expect(result.metrics.bronzeTotal).toBe(4);
    expect(result.metrics.bronzeValid).toBe(4);
  });

  test("silver rejected count reflects violations", () => {
    const result = runPipeline({ feeds });
    expect(result.metrics.silverRejected).toBeGreaterThan(0);
  });

  test("gold contains all 5 models", () => {
    const result = runPipeline({ feeds });
    expect(result.metrics.goldModels).toBe(5);
    expect(result.gold).toHaveProperty("salesSummary");
    expect(result.gold).toHaveProperty("marketSnapshot");
    expect(result.gold).toHaveProperty("newsSentimentRoll");
    expect(result.gold).toHaveProperty("portfolioMetrics");
    expect(result.gold).toHaveProperty("productPerformance");
  });

  test("metrics.durationMs is a non-negative number", () => {
    const result = runPipeline({ feeds });
    expect(typeof result.metrics.durationMs).toBe("number");
    expect(result.metrics.durationMs).toBeGreaterThanOrEqual(0);
  });

  test("gold salesSummary totalRevenue equals valid sales only", () => {
    const result = runPipeline({ feeds });
    /* Only s1 with amount=200 is valid; s2 has invalid amount */
    expect(result.gold.salesSummary.result.totalRevenue).toBe(200);
  });

  test("works with no feeds (empty run)", () => {
    const result = runPipeline({ feeds: [] });
    expect(result.metrics.bronzeTotal).toBe(0);
    expect(result.gold.salesSummary.result.totalRevenue).toBe(0);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* BUG REGRESSION TESTS                                                       */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("Regression – Bug 1: Silver NaN validation for market_data", () => {
  function mkMktBronze(raw) {
    return wrapRecord({ source: "api", table: "market_data", raw });
  }

  test("string price that is not a number produces a violation", () => {
    const silver = cleanRecord(mkMktBronze({ ticker: "NVDA", price: "not-a-number" }));
    expect(silver._clean).toBe(false);
    expect(silver._violations.some((v) => v.includes("price"))).toBe(true);
  });

  test("string changePct that is not a number produces a violation", () => {
    const silver = cleanRecord(mkMktBronze({ ticker: "NVDA", price: "875", changePct: "bad" }));
    expect(silver._clean).toBe(false);
    expect(silver._violations.some((v) => v.includes("changePct"))).toBe(true);
  });

  test("valid numeric strings remain clean", () => {
    const silver = cleanRecord(mkMktBronze({ ticker: "NVDA", price: "875.50", changePct: "-1.23" }));
    expect(silver._clean).toBe(true);
    expect(silver.data.price).toBe(875.50);
    expect(silver.data.changePct).toBe(-1.23);
  });

  test("NaN market_data record is excluded from Gold marketSnapshot", () => {
    const bronze = ingestRecords({
      source: "api", table: "market_data",
      records: [
        { ticker: "NVDA", price: "875", changePct: "2.0", sector: "AI" },
        { ticker: "BAD",  price: "not-a-number", changePct: "also-bad" }, // violated
      ],
    });
    const silver = cleanRecords(bronze);
    const clean  = filterClean(silver);
    expect(clean).toHaveLength(1);
    expect(clean[0].data.ticker).toBe("NVDA");
  });
});

describe("Regression – Bug 2: Gold dominantSentiment respects neutral", () => {
  function mkNews(records) {
    const bronze = ingestRecords({ source: "api", table: "news", records });
    return cleanRecords(bronze);
  }

  test("neutral dominates when neutral count is highest", () => {
    const silver = mkNews([
      { headline: "h1", sentiment: "neutral", tickers: ["MU"] },
      { headline: "h2", sentiment: "neutral", tickers: ["MU"] },
      { headline: "h3", sentiment: "neutral", tickers: ["MU"] },
    ]);
    const gold = buildNewsSentimentRoll(silver);
    expect(gold.result.byTicker[0].dominantSentiment).toBe("neutral");
  });

  test("bearish dominates when bearish > bullish and bearish > neutral", () => {
    const silver = mkNews([
      { headline: "h1", sentiment: "bearish", tickers: ["CEG"] },
      { headline: "h2", sentiment: "bearish", tickers: ["CEG"] },
      { headline: "h3", sentiment: "neutral", tickers: ["CEG"] },
    ]);
    const gold = buildNewsSentimentRoll(silver);
    expect(gold.result.byTicker[0].dominantSentiment).toBe("bearish");
  });

  test("bullish dominates when bullish > bearish and bullish > neutral", () => {
    const silver = mkNews([
      { headline: "h1", sentiment: "bullish", tickers: ["NVDA"] },
      { headline: "h2", sentiment: "bullish", tickers: ["NVDA"] },
      { headline: "h3", sentiment: "bearish", tickers: ["NVDA"] },
    ]);
    const gold = buildNewsSentimentRoll(silver);
    expect(gold.result.byTicker[0].dominantSentiment).toBe("bullish");
  });
});

describe("Regression – Bug 3: sectorWeights always sum to 100", () => {
  test("three equal sectors (each 33.33%) sum to 100", () => {
    const recs = [
      { ticker: "A", action: "BUY",  sector: "S1", score: 1 },
      { ticker: "B", action: "SELL", sector: "S2", score: 1 },
      { ticker: "C", action: "HOLD", sector: "S3", score: 1 },
    ];
    const gold = buildPortfolioMetrics([], recs);
    const total = gold.result.sectorWeights.reduce((a, s) => a + s.weight, 0);
    expect(total).toBe(100);
  });

  test("seven items in five sectors sum to 100", () => {
    const recs = [
      { ticker: "A", action: "BUY",   sector: "S1", score: 1 },
      { ticker: "B", action: "BUY",   sector: "S1", score: 1 },
      { ticker: "C", action: "BUY",   sector: "S2", score: 1 },
      { ticker: "D", action: "WATCH", sector: "S3", score: 1 },
      { ticker: "E", action: "HOLD",  sector: "S4", score: 1 },
      { ticker: "F", action: "SELL",  sector: "S5", score: 1 },
      { ticker: "G", action: "HOLD",  sector: "S5", score: 1 },
    ];
    const gold = buildPortfolioMetrics([], recs);
    const total = gold.result.sectorWeights.reduce((a, s) => a + s.weight, 0);
    expect(total).toBe(100);
  });
});

describe("Regression – Bug 6: Bronze ingestFeeds guards against bad input", () => {
  test("null feeds array returns empty array without throwing", () => {
    expect(() => ingestFeeds(null)).not.toThrow();
    expect(ingestFeeds(null)).toEqual([]);
  });

  test("null feed item produces an error record without throwing", () => {
    const result = ingestFeeds([null]);
    expect(result).toHaveLength(1);
    expect(result[0]._error).toBeTruthy();
    expect(result[0]._error).toContain("null");
  });

  test("valid feeds alongside a null item still processes valid feeds", () => {
    const result = ingestFeeds([
      { source: "database", table: "sales", records: [{ id: "s1", amount: "100", customerId: "c1", date: "2026-01-01" }] },
      null,
    ]);
    expect(result).toHaveLength(2);
    const valid = result.filter((r) => r._error === null);
    const error = result.filter((r) => r._error !== null);
    expect(valid).toHaveLength(1);
    expect(error).toHaveLength(1);
  });
});
