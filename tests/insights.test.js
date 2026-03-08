/**
 * tests/insights.test.js
 *
 * Unit tests for the Insights & Recommendations module.
 * Covers: approvalQueue, generateRuleBasedRecommendations
 */

import {
  enqueue,
  approve,
  reject,
  requestRevision,
  getEntries,
  getEntry,
  drainApproved,
  clearQueue,
} from "../src/insights/approvalQueue.js";

import { generateRuleBasedRecommendations } from "../src/insights/recommendationEngine.js";
import { DEFAULT_TICKERS } from "../src/data-collection/marketApi.js";

/* ─── approvalQueue ──────────────────────────────────────────────────────── */

describe("approvalQueue – enqueue", () => {
  beforeEach(() => clearQueue());

  test("adds an entry with 'pending' status", () => {
    const entry = enqueue({ type: "recommendation", payload: { ticker: "NVDA" } });
    expect(entry.status).toBe("pending");
    expect(entry.type).toBe("recommendation");
    expect(entry.payload.ticker).toBe("NVDA");
  });

  test("assigns a unique id to each entry", () => {
    const a = enqueue({ type: "news_post", payload: {} });
    const b = enqueue({ type: "news_post", payload: {} });
    expect(a.id).not.toBe(b.id);
  });

  test("sets createdAt as an ISO timestamp", () => {
    const entry = enqueue({ type: "test", payload: {} });
    expect(() => new Date(entry.createdAt)).not.toThrow();
    expect(new Date(entry.createdAt).toISOString()).toBe(entry.createdAt);
  });

  test("defaults source to 'ai'", () => {
    const entry = enqueue({ type: "test", payload: {} });
    expect(entry.source).toBe("ai");
  });
});

describe("approvalQueue – approve / reject / requestRevision", () => {
  beforeEach(() => clearQueue());

  test("approve sets status to 'approved'", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    const updated = approve(id, "Looks good");
    expect(updated.status).toBe("approved");
    expect(updated.reviewNote).toBe("Looks good");
  });

  test("reject sets status to 'rejected'", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    const updated = reject(id, "Not relevant");
    expect(updated.status).toBe("rejected");
  });

  test("requestRevision sets status to 'revision_requested'", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    const updated = requestRevision(id, "Update rationale");
    expect(updated.status).toBe("revision_requested");
  });

  test("returns null for unknown id", () => {
    expect(approve("nonexistent")).toBeNull();
    expect(reject("nonexistent")).toBeNull();
  });

  test("reviewedAt is set after status change", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    const updated = approve(id);
    expect(updated.reviewedAt).not.toBeNull();
    expect(new Date(updated.reviewedAt).toISOString()).toBe(updated.reviewedAt);
  });
});

describe("approvalQueue – getEntries / getEntry", () => {
  beforeEach(() => clearQueue());

  test("getEntries returns all entries when no filter given", () => {
    enqueue({ type: "rec", payload: {} });
    enqueue({ type: "rec", payload: {} });
    expect(getEntries()).toHaveLength(2);
  });

  test("getEntries filters by status", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    enqueue({ type: "rec", payload: {} });
    approve(id);
    expect(getEntries("pending")).toHaveLength(1);
    expect(getEntries("approved")).toHaveLength(1);
  });

  test("getEntry returns the correct entry", () => {
    const { id } = enqueue({ type: "news_post", payload: { headline: "test" } });
    const entry = getEntry(id);
    expect(entry).toBeDefined();
    expect(entry.payload.headline).toBe("test");
  });

  test("getEntry returns undefined for unknown id", () => {
    expect(getEntry("does-not-exist")).toBeUndefined();
  });
});

describe("approvalQueue – drainApproved", () => {
  beforeEach(() => clearQueue());

  test("returns only approved entries", () => {
    const { id: id1 } = enqueue({ type: "rec", payload: { n: 1 } });
    enqueue({ type: "rec", payload: { n: 2 } }); /* stays pending */
    approve(id1);

    const drained = drainApproved();
    expect(drained).toHaveLength(1);
    expect(drained[0].payload.n).toBe(1);
  });

  test("removes drained entries from the queue", () => {
    const { id } = enqueue({ type: "rec", payload: {} });
    approve(id);
    drainApproved();
    expect(getEntries("approved")).toHaveLength(0);
  });

  test("returns empty array when no approved entries exist", () => {
    enqueue({ type: "rec", payload: {} }); /* pending */
    expect(drainApproved()).toEqual([]);
  });
});

/* ─── generateRuleBasedRecommendations ───────────────────────────────────── */

describe("generateRuleBasedRecommendations", () => {
  const baseParams = {
    news: [],
    stocks: {},
    congressTrades: [],
    trackedTickers: DEFAULT_TICKERS,
  };

  test("returns an array with one entry per tracked ticker", () => {
    const recs = generateRuleBasedRecommendations(baseParams);
    expect(recs).toHaveLength(DEFAULT_TICKERS.length);
  });

  test("each recommendation has required fields", () => {
    const recs = generateRuleBasedRecommendations(baseParams);
    recs.forEach((r) => {
      expect(r).toHaveProperty("ticker");
      expect(r).toHaveProperty("company");
      expect(r).toHaveProperty("sector");
      expect(r).toHaveProperty("action");
      expect(r).toHaveProperty("score");
      expect(r).toHaveProperty("rationale");
      expect(r).toHaveProperty("catalysts");
      expect(r).toHaveProperty("confidence");
    });
  });

  test("action is one of the valid values", () => {
    const valid = new Set(["BUY", "WATCH", "HOLD", "SELL"]);
    generateRuleBasedRecommendations(baseParams).forEach((r) => {
      expect(valid.has(r.action)).toBe(true);
    });
  });

  test("positive price momentum produces bullish catalyst", () => {
    const stocks = { NVDA: { ticker: "NVDA", price: 900, changePct: 4.5 } };
    const recs = generateRuleBasedRecommendations({ ...baseParams, stocks });
    const nvdaRec = recs.find((r) => r.ticker === "NVDA");
    expect(nvdaRec).toBeDefined();
    /* Positive momentum should push score upward */
    expect(nvdaRec.score).toBeGreaterThan(0);
  });

  test("congressional purchase boosts score", () => {
    const congressTrades = [
      { politician: "Nancy Pelosi", party: "D", chamber: "House", ticker: "NVDA", action: "Purchase", amount: "$50K-$100K", date: "2026-02-01", company: "NVIDIA" },
    ];
    const recs = generateRuleBasedRecommendations({ ...baseParams, congressTrades });
    const nvdaRec = recs.find((r) => r.ticker === "NVDA");
    expect(nvdaRec.score).toBeGreaterThan(0);
    expect(nvdaRec.catalysts.some((c) => c.includes("congressional purchase"))).toBe(true);
  });

  test("results are sorted by absolute score descending", () => {
    const recs = generateRuleBasedRecommendations(baseParams);
    for (let i = 1; i < recs.length; i++) {
      expect(Math.abs(recs[i - 1].score)).toBeGreaterThanOrEqual(Math.abs(recs[i].score));
    }
  });
});
