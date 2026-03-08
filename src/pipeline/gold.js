/**
 * src/pipeline/gold.js
 *
 * Gold Layer – Data Modelling & Aggregation
 * ──────────────────────────────────────────
 * The Gold layer consumes clean Silver records and produces business-ready
 * models: aggregations, KPIs, joined views, and ranked datasets that power
 * BI dashboards, ad-hoc SQL queries, and the AI recommendation engine.
 *
 * Models produced:
 *
 *   salesSummary      – total revenue, avg. order value, top customers
 *   productPerformance – revenue per product, units sold, category breakdown
 *   marketSnapshot    – latest price, sector aggregations, top movers
 *   newsSentimentRoll – rolling sentiment counts per ticker per day
 *   portfolioMetrics  – composite score, sector weights, BUY/HOLD/SELL dist.
 *
 * Every Gold model carries:
 *   _model      – name of the model
 *   _gold_at    – ISO timestamp of when this model was built
 *   _record_count – number of Silver records consumed
 */

/** @typedef {import("./silver.js").SilverRecord} SilverRecord */

/**
 * @typedef {object} GoldModel
 * @property {string} _model        - Model identifier
 * @property {string} _gold_at      - ISO timestamp
 * @property {number} _record_count - Silver records consumed
 * @property {object} result        - The business-ready payload
 */

function nowIso() { return new Date().toISOString(); }

/* ─── Helper utilities ────────────────────────────────────────────────────── */

function sum(arr) { return arr.reduce((a, b) => a + b, 0); }
function avg(arr) { return arr.length ? sum(arr) / arr.length : 0; }

function groupBy(arr, keyFn) {
  return arr.reduce((acc, item) => {
    const k = keyFn(item);
    if (!acc[k]) acc[k] = [];
    acc[k].push(item);
    return acc;
  }, {});
}

/* ─── Model builders ──────────────────────────────────────────────────────── */

/**
 * Build a sales summary from Silver sales records.
 *
 * Result shape:
 * {
 *   totalRevenue: number,
 *   orderCount:   number,
 *   avgOrderValue:number,
 *   topCustomers: [{customerId, totalSpend}]  // top 5
 * }
 *
 * @param {SilverRecord[]} silverRecords
 * @returns {GoldModel}
 */
export function buildSalesSummary(silverRecords) {
  const sales = silverRecords
    .filter((r) => r._table === "sales" && r._clean)
    .map((r) => r.data);

  const totalRevenue = sum(sales.map((s) => s.amount || 0));
  const orderCount   = sales.length;
  const avgOrderValue = avg(sales.map((s) => s.amount || 0));

  const byCustomer = groupBy(sales, (s) => s.customerId);
  const topCustomers = Object.entries(byCustomer)
    .map(([customerId, rows]) => ({ customerId, totalSpend: sum(rows.map((r) => r.amount || 0)) }))
    .sort((a, b) => b.totalSpend - a.totalSpend)
    .slice(0, 5);

  return {
    _model:        "salesSummary",
    _gold_at:      nowIso(),
    _record_count: sales.length,
    result: { totalRevenue, orderCount, avgOrderValue, topCustomers },
  };
}

/**
 * Build product performance metrics.
 *
 * Result shape:
 * {
 *   products: [{id, name, category, price, unitsSold, revenue}],
 *   categories: [{category, totalRevenue, productCount}]
 * }
 *
 * @param {SilverRecord[]} silverRecords  – must include both products and sales
 * @returns {GoldModel}
 */
export function buildProductPerformance(silverRecords) {
  const products = silverRecords
    .filter((r) => r._table === "products" && r._clean)
    .map((r) => r.data);

  const sales = silverRecords
    .filter((r) => r._table === "sales" && r._clean)
    .map((r) => r.data);

  const salesByProduct = groupBy(sales, (s) => s.productId);

  const enriched = products.map((p) => {
    const productSales = salesByProduct[p.id] ?? [];
    const unitsSold    = productSales.length;
    const revenue      = sum(productSales.map((s) => s.amount || 0));
    return { ...p, unitsSold, revenue };
  });

  const byCategory = groupBy(enriched, (p) => p.category ?? "unknown");
  const categories = Object.entries(byCategory).map(([category, prods]) => ({
    category,
    totalRevenue:  sum(prods.map((p) => p.revenue)),
    productCount:  prods.length,
  })).sort((a, b) => b.totalRevenue - a.totalRevenue);

  return {
    _model:        "productPerformance",
    _gold_at:      nowIso(),
    _record_count: products.length,
    result: { products: enriched, categories },
  };
}

/**
 * Build a market snapshot aggregating the latest prices by sector.
 *
 * Result shape:
 * {
 *   tickers:     [{ticker, price, changePct, sector}]  // sorted by |changePct|
 *   sectorAvgs:  [{sector, avgChangePct, tickerCount}]
 *   topGainers:  [{ticker, changePct}]   // top 3
 *   topLosers:   [{ticker, changePct}]   // worst 3
 * }
 *
 * @param {SilverRecord[]} silverRecords
 * @returns {GoldModel}
 */
export function buildMarketSnapshot(silverRecords) {
  const quotes = silverRecords
    .filter((r) => r._table === "market_data" && r._clean)
    .map((r) => r.data);

  const sorted = [...quotes].sort(
    (a, b) => Math.abs(b.changePct ?? 0) - Math.abs(a.changePct ?? 0)
  );

  const bySector = groupBy(quotes, (q) => q.sector ?? "Unknown");
  const sectorAvgs = Object.entries(bySector).map(([sector, qs]) => ({
    sector,
    avgChangePct: avg(qs.map((q) => q.changePct ?? 0)),
    tickerCount:  qs.length,
  })).sort((a, b) => b.avgChangePct - a.avgChangePct);

  const byChangePct = [...quotes].sort((a, b) => (b.changePct ?? 0) - (a.changePct ?? 0));
  const topGainers = byChangePct.slice(0, 3).map(({ ticker, changePct }) => ({ ticker, changePct }));
  const topLosers  = byChangePct.slice(-3).reverse().map(({ ticker, changePct }) => ({ ticker, changePct }));

  return {
    _model:        "marketSnapshot",
    _gold_at:      nowIso(),
    _record_count: quotes.length,
    result: { tickers: sorted, sectorAvgs, topGainers, topLosers },
  };
}

/**
 * Build a rolling news sentiment summary per ticker.
 *
 * Result shape:
 * {
 *   byTicker: [{ticker, bullish, bearish, neutral, total, dominantSentiment}]
 * }
 *
 * @param {SilverRecord[]} silverRecords
 * @returns {GoldModel}
 */
export function buildNewsSentimentRoll(silverRecords) {
  const newsItems = silverRecords
    .filter((r) => r._table === "news" && r._clean)
    .map((r) => r.data);

  const tickerCounts = {};
  newsItems.forEach((item) => {
    (item.tickers ?? []).forEach((ticker) => {
      if (!tickerCounts[ticker]) {
        tickerCounts[ticker] = { bullish: 0, bearish: 0, neutral: 0 };
      }
      tickerCounts[ticker][item.sentiment] = (tickerCounts[ticker][item.sentiment] ?? 0) + 1;
    });
  });

  const byTicker = Object.entries(tickerCounts).map(([ticker, counts]) => {
    const total = counts.bullish + counts.bearish + counts.neutral;
    const dominantSentiment =
      counts.bullish >= counts.bearish && counts.bullish >= counts.neutral
        ? "bullish"
        : counts.bearish >= counts.neutral
          ? "bearish"
          : "neutral";
    return { ticker, ...counts, total, dominantSentiment };
  }).sort((a, b) => b.total - a.total);

  return {
    _model:        "newsSentimentRoll",
    _gold_at:      nowIso(),
    _record_count: newsItems.length,
    result: { byTicker },
  };
}

/**
 * Build overall portfolio-level metrics from recommendations and market data.
 *
 * Result shape:
 * {
 *   actionDistribution: {BUY, WATCH, HOLD, SELL}
 *   sectorWeights:      [{sector, weight}]
 *   topOpportunities:   [{ticker, action, score}]
 * }
 *
 * @param {SilverRecord[]} silverRecords
 * @param {object[]}       [recommendations]  – output of recommendationEngine
 * @returns {GoldModel}
 */
export function buildPortfolioMetrics(silverRecords, recommendations = []) {
  const actionCounts = { BUY: 0, WATCH: 0, HOLD: 0, SELL: 0 };
  recommendations.forEach((r) => {
    const key = r.action?.toUpperCase();
    if (key in actionCounts) actionCounts[key]++;
  });

  const bySector = groupBy(recommendations, (r) => r.sector ?? "Unknown");
  const total = recommendations.length || 1;

  /* Largest-remainder method: ensures weights always sum to exactly 100. */
  const rawEntries = Object.entries(bySector).map(([sector, recs]) => ({
    sector,
    exact:   (recs.length / total) * 100,
    floored: Math.floor((recs.length / total) * 100),
  }));
  let remainder = 100 - rawEntries.reduce((s, e) => s + e.floored, 0);
  const sectorWeights = rawEntries
    .map((e) => ({ ...e, frac: e.exact - e.floored }))
    .sort((a, b) => b.frac - a.frac)
    .map((e, i) => ({ sector: e.sector, weight: e.floored + (i < remainder ? 1 : 0) }))
    .sort((a, b) => b.weight - a.weight);

  const topOpportunities = recommendations
    .filter((r) => r.action === "BUY" || r.action === "WATCH")
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
    .slice(0, 5)
    .map(({ ticker, action, score }) => ({ ticker, action, score }));

  return {
    _model:        "portfolioMetrics",
    _gold_at:      nowIso(),
    _record_count: silverRecords.length,
    result: { actionDistribution: actionCounts, sectorWeights, topOpportunities },
  };
}
