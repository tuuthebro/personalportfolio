/**
 * src/pipeline/pipeline.js
 *
 * Medallion Pipeline Orchestrator
 * ─────────────────────────────────
 * Wires the Bronze → Silver → Gold stages into a single automated run.
 * Matches the "Automated Pipeline" section of the architecture diagram:
 *
 *   Sources ──► Bronze (Ingest) ──► Silver (Clean) ──► Gold (Model)
 *
 * Usage:
 *   import { runPipeline } from "./pipeline.js";
 *   const result = await runPipeline({ feeds, recommendations });
 *
 * The orchestrator:
 *   1. Ingests all feeds via the Bronze layer.
 *   2. Filters valid (non-error) Bronze records.
 *   3. Cleans every valid Bronze record via the Silver layer.
 *   4. Filters clean (no-violation) Silver records.
 *   5. Builds all Gold models from the clean Silver records.
 *   6. Returns a PipelineResult containing each layer's output and metrics.
 */

import { ingestFeeds, filterValid } from "./bronze.js";
import { cleanRecords, filterClean } from "./silver.js";
import {
  buildSalesSummary,
  buildProductPerformance,
  buildMarketSnapshot,
  buildNewsSentimentRoll,
  buildPortfolioMetrics,
} from "./gold.js";

/**
 * @typedef {object} PipelineResult
 * @property {import("./bronze.js").BronzeRecord[]} bronze      - All ingested records
 * @property {import("./silver.js").SilverRecord[]} silver      - All cleaned records
 * @property {object}                                gold        - Gold model outputs
 * @property {PipelineMetrics}                       metrics
 */

/**
 * @typedef {object} PipelineMetrics
 * @property {number} bronzeTotal      - Total Bronze records ingested
 * @property {number} bronzeValid      - Bronze records without ingest errors
 * @property {number} silverTotal      - Silver records produced
 * @property {number} silverClean      - Silver records with no violations
 * @property {number} silverRejected   - Silver records with violations
 * @property {number} goldModels       - Number of Gold models built
 * @property {string} startedAt        - ISO timestamp
 * @property {string} completedAt      - ISO timestamp
 * @property {number} durationMs       - Wall-clock pipeline duration
 */

/**
 * Run the full Bronze → Silver → Gold pipeline.
 *
 * @param {object} params
 * @param {Array<{source: string, table: string, records: any[]}>} params.feeds
 *   Source feeds to ingest (same shape as ingestFeeds() expects).
 * @param {object[]} [params.recommendations]
 *   Optional pre-computed recommendations to include in Gold portfolio metrics.
 * @returns {PipelineResult}
 */
export function runPipeline({ feeds = [], recommendations = [] } = {}) {
  const startedAt = new Date().toISOString();
  const t0 = Date.now();

  /* ── Stage 1: Bronze ──────────────────────────────────────────────── */
  const bronze      = ingestFeeds(feeds);
  const bronzeValid = filterValid(bronze);

  /* ── Stage 2: Silver ──────────────────────────────────────────────── */
  const silver      = cleanRecords(bronzeValid);
  const silverClean = filterClean(silver);

  /* ── Stage 3: Gold ────────────────────────────────────────────────── */
  const gold = {
    salesSummary:       buildSalesSummary(silverClean),
    productPerformance: buildProductPerformance(silverClean),
    marketSnapshot:     buildMarketSnapshot(silverClean),
    newsSentimentRoll:  buildNewsSentimentRoll(silverClean),
    portfolioMetrics:   buildPortfolioMetrics(silverClean, recommendations),
  };

  const completedAt = new Date().toISOString();

  const metrics = {
    bronzeTotal:    bronze.length,
    bronzeValid:    bronzeValid.length,
    silverTotal:    silver.length,
    silverClean:    silverClean.length,
    silverRejected: silver.length - silverClean.length,
    goldModels:     Object.keys(gold).length,
    startedAt,
    completedAt,
    durationMs: Date.now() - t0,
  };

  return { bronze, silver, gold, metrics };
}
