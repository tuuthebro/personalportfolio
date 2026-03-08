/**
 * src/data-collection/index.js
 *
 * Public API for the Data Collection module.
 * Consumers import from here rather than from individual files so that
 * internal structure can change without breaking callers.
 */

export { aiSearch, parseJsonFromText } from "./apiClient.js";

export {
  DEFAULT_TICKERS,
  TICKER_NAMES,
  TICKER_SECTORS,
  SECTOR_COLORS,
  fetchStockPrices,
  fetchMarketIndices,
  fetchCongressTrades,
  fetchDarkPoolActivity,
} from "./marketApi.js";

export {
  INDUSTRY_VERTICALS,
  fetchLiveNews,
  fetchLogisticsNews,
  fetchEnergyNews,
  fetchHeadlinesDirect,
} from "./newsApi.js";

export {
  fetchLogisticsData,
  fetchEnergyData,
  fetchFinancialIndicators,
} from "./industryApi.js";
