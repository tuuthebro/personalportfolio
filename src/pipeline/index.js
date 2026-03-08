/**
 * src/pipeline/index.js
 *
 * Public API for the Medallion Pipeline module.
 */

/* Bronze layer */
export { wrapRecord, ingestRecords, ingestFeeds, filterValid } from "./bronze.js";

/* Silver layer */
export { cleanRecord, cleanRecords, filterClean } from "./silver.js";

/* Gold layer */
export {
  buildSalesSummary,
  buildProductPerformance,
  buildMarketSnapshot,
  buildNewsSentimentRoll,
  buildPortfolioMetrics,
} from "./gold.js";

/* Pipeline orchestrator */
export { runPipeline } from "./pipeline.js";
