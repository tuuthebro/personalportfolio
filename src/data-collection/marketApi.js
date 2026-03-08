/**
 * src/data-collection/marketApi.js
 *
 * Fetches live stock prices, market indices, congressional trades, and
 * unusual institutional activity (dark-pool / block trades).
 *
 * All network calls are routed through the shared aiSearch helper in
 * apiClient.js, which keeps credential handling in a single place.
 */

import { aiSearch } from "./apiClient.js";

/**
 * Default portfolio tickers tracked by the system.
 * Covers AI infrastructure, storage, power, and congressional-activity plays.
 */
export const DEFAULT_TICKERS = [
  "NVDA", "GOOGL", "META", "AMZN", "AAPL", "TEM",
  "SNDK", "WDC", "STX", "MU", "PSTG",
  "CEG", "GEV", "VST", "CCJ", "NEE",
  "AVGO", "ETN",
  "V", "UBER",
];

/** Human-readable company names keyed by ticker symbol. */
export const TICKER_NAMES = {
  NVDA: "NVIDIA", GOOGL: "Alphabet", META: "Meta", AMZN: "Amazon",
  AAPL: "Apple", TEM: "Tempus AI", SNDK: "SanDisk", WDC: "Western Digital",
  STX: "Seagate", MU: "Micron", PSTG: "Pure Storage", CEG: "Constellation",
  GEV: "GE Vernova", VST: "Vistra", CCJ: "Cameco", NEE: "NextEra",
  AVGO: "Broadcom", ETN: "Eaton", V: "Visa", UBER: "Uber",
};

/** Sector classification for each tracked ticker. */
export const TICKER_SECTORS = {
  NVDA: "AI Infra", GOOGL: "AI Infra", META: "AI Infra", AMZN: "AI Infra",
  AAPL: "Super Pick", TEM: "AI Infra",
  SNDK: "Storage", WDC: "Storage", STX: "Storage", MU: "Storage", PSTG: "Storage",
  CEG: "Power", GEV: "Power", VST: "Power", CCJ: "Power", NEE: "Power",
  AVGO: "Congress", ETN: "Congress",
  V: "Super Pick", UBER: "Super Pick",
};

/** Brand colors associated with each sector label. */
export const SECTOR_COLORS = {
  "AI Infra": "#a78bfa",
  "Storage": "#22d3ee",
  "Power": "#fbbf24",
  "Super Pick": "#34d399",
  "Congress": "#fb7185",
};

/**
 * Fetch current stock prices for the given tickers.
 * Batches requests in groups of ten to stay within token limits.
 *
 * @param {string[]} [tickers] - Ticker symbols to fetch (defaults to DEFAULT_TICKERS).
 * @returns {Promise<Record<string, StockQuote>>} Map of ticker → quote object.
 *
 * @typedef {object} StockQuote
 * @property {string} ticker
 * @property {number} price
 * @property {number} change
 * @property {number} changePct
 * @property {string} volume
 * @property {string} marketCap
 * @property {number} high
 * @property {number} low
 */
export async function fetchStockPrices(tickers = DEFAULT_TICKERS) {
  const BATCH_SIZE = 10;
  const result = {};

  for (let i = 0; i < tickers.length; i += BATCH_SIZE) {
    const batch = tickers.slice(i, i + BATCH_SIZE);
    const data = await aiSearch(
      "Return ONLY a JSON array. Each element: " +
        '{"ticker":"XXX","price":123.45,"change":-1.23,"changePct":-0.98,' +
        '"volume":"12M","marketCap":"1.2T","high":125,"low":121}. ' +
        "Use real current market data. No explanatory text, only JSON.",
      `Current stock prices for: ${batch.join(", ")}`
    );

    if (Array.isArray(data)) {
      data.forEach((quote) => {
        if (quote?.ticker) result[quote.ticker] = quote;
      });
    }
  }

  return result;
}

/**
 * Fetch current values for major market indices.
 *
 * @returns {Promise<IndexQuote[]>}
 *
 * @typedef {object} IndexQuote
 * @property {string} symbol    - e.g. "^GSPC"
 * @property {string} name      - e.g. "S&P 500"
 * @property {number} price
 * @property {number} changePct
 */
export async function fetchMarketIndices() {
  const data = await aiSearch(
    'Return ONLY a JSON array. Each element: {"symbol":"^GSPC","name":"S&P 500","price":5800,"changePct":0.21}. ' +
      "No text outside JSON.",
    "Current values for: S&P 500, DOW Jones, NASDAQ, Russell 2000, VIX, Bitcoin USD, Gold, Crude Oil"
  );
  return Array.isArray(data) ? data : [];
}

/**
 * Fetch the most recent U.S. congressional stock-trade filings (STOCK Act).
 *
 * @param {number} [limit=10] - Maximum number of records to return.
 * @returns {Promise<CongressTrade[]>}
 *
 * @typedef {object} CongressTrade
 * @property {string} politician
 * @property {string} party       - "D" | "R"
 * @property {string} chamber     - "House" | "Senate"
 * @property {string} ticker
 * @property {string} action      - "Purchase" | "Sale"
 * @property {string} amount      - e.g. "$50K-$100K"
 * @property {string} date        - ISO date string
 * @property {string} company
 */
export async function fetchCongressTrades(limit = 10) {
  const data = await aiSearch(
    `Return ONLY a JSON array of ${limit} recent congressional stock trades. ` +
      'Each element: {"politician":"Name","party":"D","chamber":"House","ticker":"NVDA",' +
      '"action":"Purchase","amount":"$50K-$100K","date":"2026-02-15","company":"NVIDIA Corp"}. ' +
      "Use real data from STOCK Act filings. No text outside JSON.",
    "Most recent congressional stock trades filed in 2026 (include Pelosi, Fields, McCaul, Mullin, Hickenlooper)"
  );
  return Array.isArray(data) ? data : [];
}

/**
 * Fetch unusual institutional activity: dark-pool prints, block trades, unusual
 * options flow for the tracked portfolio tickers.
 *
 * @param {string[]} [tickers] - Tickers to scan (defaults to DEFAULT_TICKERS).
 * @returns {Promise<DarkPoolEntry[]>}
 *
 * @typedef {object} DarkPoolEntry
 * @property {string} ticker
 * @property {string} type       - e.g. "Dark Pool" | "Unusual Options"
 * @property {string} volume
 * @property {string} value
 * @property {string} sentiment  - "bullish" | "bearish" | "neutral"
 * @property {string} detail
 * @property {string} time
 */
export async function fetchDarkPoolActivity(tickers = DEFAULT_TICKERS) {
  const subset = tickers.slice(0, 8).join(", ");
  const data = await aiSearch(
    "Return ONLY a JSON array of 8 items showing unusual institutional activity. " +
      'Each element: {"ticker":"NVDA","type":"Dark Pool","volume":"2.4M shares",' +
      '"value":"$312M","sentiment":"bullish","detail":"Large block above ask","time":"today"}. ' +
      "No text outside JSON.",
    `Unusual institutional activity, dark pool trades, block trades, unusual options for: ${subset}`
  );
  return Array.isArray(data) ? data : [];
}
