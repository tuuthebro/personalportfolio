/**
 * src/data-collection/industryApi.js
 *
 * Aggregates industry-specific data for sectors that are relevant to the
 * portfolio but are not covered by the standard stock-price feeds:
 *   - Logistics & Transportation (freight rates, port status)
 *   - Energy & Oil (commodity prices, refinery capacity)
 *   - Financial sector (credit spreads, central-bank moves)
 *
 * All calls share the same aiSearch client so that API-key management
 * stays centralised in apiClient.js.
 */

import { aiSearch } from "./apiClient.js";

/**
 * Fetch current freight and logistics indicators.
 *
 * @returns {Promise<LogisticsSnapshot>}
 *
 * @typedef {object} LogisticsSnapshot
 * @property {string} bdiIndex        - Baltic Dry Index value
 * @property {string} truckloadRate   - Spot truckload rate ($/mile)
 * @property {string} portCongestion  - Narrative on major port status
 * @property {string} airFreight      - Air freight rate trend
 * @property {string} updatedAt       - ISO timestamp or "recently"
 */
export async function fetchLogisticsData() {
  const data = await aiSearch(
    'Return ONLY a JSON object: {"bdiIndex":"1234","truckloadRate":"$2.85/mile",' +
      '"portCongestion":"LA/LB normal, Rotterdam slight delays",' +
      '"airFreight":"up 4% WoW","updatedAt":"recently"}. No text outside JSON.',
    "Current Baltic Dry Index, spot truckload rates, major port congestion status, air freight rates"
  );

  return data && typeof data === "object" && !Array.isArray(data)
    ? data
    : { bdiIndex: "—", truckloadRate: "—", portCongestion: "—", airFreight: "—", updatedAt: "—" };
}

/**
 * Fetch current energy-commodity prices.
 *
 * @returns {Promise<EnergySnapshot>}
 *
 * @typedef {object} EnergySnapshot
 * @property {string} wtiCrude     - WTI crude price ($/bbl)
 * @property {string} brentCrude   - Brent crude price ($/bbl)
 * @property {string} naturalGas   - Henry Hub natural gas ($/MMBtu)
 * @property {string} uranium      - Uranium spot price ($/lb U3O8)
 * @property {string} electricityUS - US average wholesale electricity price
 * @property {string} updatedAt
 */
export async function fetchEnergyData() {
  const data = await aiSearch(
    'Return ONLY a JSON object: {"wtiCrude":"$75.40","brentCrude":"$79.10",' +
      '"naturalGas":"$2.85","uranium":"$92/lb","electricityUS":"$45/MWh","updatedAt":"recently"}. ' +
      "No text outside JSON.",
    "Current prices: WTI crude oil, Brent crude, Henry Hub natural gas, uranium spot, US wholesale electricity"
  );

  return data && typeof data === "object" && !Array.isArray(data)
    ? data
    : { wtiCrude: "—", brentCrude: "—", naturalGas: "—", uranium: "—", electricityUS: "—", updatedAt: "—" };
}

/**
 * Fetch key macro-financial indicators.
 *
 * @returns {Promise<FinanceSnapshot>}
 *
 * @typedef {object} FinanceSnapshot
 * @property {string} fed10yr      - 10-year US Treasury yield
 * @property {string} fed2yr       - 2-year US Treasury yield
 * @property {string} dxy          - US Dollar Index
 * @property {string} highYieldSpread - HY credit spread over Treasuries
 * @property {string} fearGreed    - CNN Fear & Greed index value
 * @property {string} updatedAt
 */
export async function fetchFinancialIndicators() {
  const data = await aiSearch(
    'Return ONLY a JSON object: {"fed10yr":"4.42%","fed2yr":"4.85%",' +
      '"dxy":"104.2","highYieldSpread":"350bps","fearGreed":"65 (Greed)","updatedAt":"recently"}. ' +
      "No text outside JSON.",
    "Current: 10-year Treasury yield, 2-year Treasury yield, DXY dollar index, high-yield credit spread, CNN Fear & Greed"
  );

  return data && typeof data === "object" && !Array.isArray(data)
    ? data
    : { fed10yr: "—", fed2yr: "—", dxy: "—", highYieldSpread: "—", fearGreed: "—", updatedAt: "—" };
}
