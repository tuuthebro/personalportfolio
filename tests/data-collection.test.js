/**
 * tests/data-collection.test.js
 *
 * Unit tests for the Data Collection module.
 * Tests focus on pure utility functions that do not require network access.
 */

import { parseJsonFromText } from "../src/data-collection/apiClient.js";
import {
  DEFAULT_TICKERS,
  TICKER_NAMES,
  TICKER_SECTORS,
} from "../src/data-collection/marketApi.js";
import {
  INDUSTRY_VERTICALS,
} from "../src/data-collection/newsApi.js";

/* ─── parseJsonFromText ──────────────────────────────────────────────────── */

describe("parseJsonFromText", () => {
  test("parses a plain JSON array", () => {
    const text = '[{"ticker":"NVDA","price":900}]';
    const result = parseJsonFromText(text);
    expect(Array.isArray(result)).toBe(true);
    expect(result[0].ticker).toBe("NVDA");
    expect(result[0].price).toBe(900);
  });

  test("parses a plain JSON object", () => {
    const text = '{"bdiIndex":"1234","truckloadRate":"$2.85/mile"}';
    const result = parseJsonFromText(text);
    expect(result).not.toBeNull();
    expect(result.bdiIndex).toBe("1234");
  });

  test("strips markdown code fences before parsing", () => {
    const text = "```json\n[{\"ticker\":\"AAPL\",\"price\":195}]\n```";
    const result = parseJsonFromText(text);
    expect(Array.isArray(result)).toBe(true);
    expect(result[0].ticker).toBe("AAPL");
  });

  test("extracts JSON embedded in surrounding prose", () => {
    const text = "Here is the data: [{\"ticker\":\"META\",\"price\":500}] — end of data.";
    const result = parseJsonFromText(text);
    expect(Array.isArray(result)).toBe(true);
    expect(result[0].ticker).toBe("META");
  });

  test("returns null for non-JSON text", () => {
    expect(parseJsonFromText("no json here")).toBeNull();
    expect(parseJsonFromText("")).toBeNull();
    expect(parseJsonFromText(null)).toBeNull();
  });

  test("returns null for malformed JSON", () => {
    expect(parseJsonFromText("[{broken")).toBeNull();
  });
});

/* ─── Static data integrity ──────────────────────────────────────────────── */

describe("DEFAULT_TICKERS", () => {
  test("contains at least 10 symbols", () => {
    expect(DEFAULT_TICKERS.length).toBeGreaterThanOrEqual(10);
  });

  test("every ticker has a name in TICKER_NAMES", () => {
    DEFAULT_TICKERS.forEach((t) => {
      expect(TICKER_NAMES[t]).toBeDefined();
    });
  });

  test("every ticker has a sector in TICKER_SECTORS", () => {
    DEFAULT_TICKERS.forEach((t) => {
      expect(TICKER_SECTORS[t]).toBeDefined();
    });
  });

  test("NVDA is in the AI Infra sector", () => {
    expect(TICKER_SECTORS["NVDA"]).toBe("AI Infra");
  });
});

/* ─── INDUSTRY_VERTICALS ─────────────────────────────────────────────────── */

describe("INDUSTRY_VERTICALS", () => {
  test("includes required industry sectors", () => {
    const keys = Object.keys(INDUSTRY_VERTICALS);
    expect(keys).toContain("ai_tech");
    expect(keys).toContain("logistics");
    expect(keys).toContain("energy_oil");
    expect(keys).toContain("finance");
  });

  test("each vertical has a non-empty description", () => {
    Object.values(INDUSTRY_VERTICALS).forEach((desc) => {
      expect(typeof desc).toBe("string");
      expect(desc.length).toBeGreaterThan(5);
    });
  });
});
