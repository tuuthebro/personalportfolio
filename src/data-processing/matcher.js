/**
 * src/data-processing/matcher.js
 *
 * Ripple-Effect Matching Engine.
 *
 * Identifies causal chains between industry events and portfolio assets.
 * For example: an oil-price spike → higher energy costs → impacts data-centre
 * operators → impacts AI infrastructure stocks.
 *
 * The matching is done via a directed impact graph that encodes known
 * cross-sector dependencies.
 */

import { TICKER_SECTORS } from "../data-collection/marketApi.js";

/* ─── Impact graph ───────────────────────────────────────────────────────── */

/**
 * Directed impact graph.
 * Each key is a "trigger" sector / event type.
 * Each value is an array of downstream sectors (and reasoning) that are
 * affected when the trigger fires.
 *
 * @type {Record<string, Array<{sector:string, direction:"positive"|"negative"|"mixed", reason:string}>>}
 */
export const IMPACT_GRAPH = {
  "Energy Price Spike": [
    { sector: "AI Infra",  direction: "negative", reason: "Higher data-centre power costs compress margins" },
    { sector: "Power",     direction: "positive",  reason: "Higher electricity prices boost revenue for generators" },
    { sector: "Storage",   direction: "negative",  reason: "Storage fab energy costs increase" },
  ],
  "Oil Price Drop": [
    { sector: "AI Infra",  direction: "positive",  reason: "Lower power cost boosts data-centre margins" },
    { sector: "Power",     direction: "negative",  reason: "Lower energy prices reduce generator revenue" },
  ],
  "Supply Chain Disruption": [
    { sector: "Storage",   direction: "negative",  reason: "Memory/storage fab output constrained" },
    { sector: "AI Infra",  direction: "negative",  reason: "GPU and component deliveries delayed" },
    { sector: "Super Pick",direction: "negative",  reason: "E-commerce and ride-share logistics impacted" },
  ],
  "Interest Rate Hike": [
    { sector: "AI Infra",  direction: "negative",  reason: "Higher discount rate compresses growth valuations" },
    { sector: "Congress",  direction: "mixed",     reason: "Rate-sensitive sectors – mixed impact" },
    { sector: "Super Pick",direction: "negative",  reason: "Consumer spending slows" },
  ],
  "Regulatory Action (Tech)": [
    { sector: "AI Infra",  direction: "negative",  reason: "Antitrust or AI regulation constrains hyperscalers" },
    { sector: "Congress",  direction: "negative",  reason: "Congressional picks in spotlight" },
  ],
  "Nuclear/Energy Policy Shift": [
    { sector: "Power",     direction: "positive",  reason: "Policy support for nuclear & clean energy builds" },
    { sector: "AI Infra",  direction: "positive",  reason: "Abundant low-carbon power enables more data centres" },
  ],
  "AI Chip Export Restriction": [
    { sector: "AI Infra",  direction: "negative",  reason: "Revenue curtailed in key export markets" },
    { sector: "Storage",   direction: "negative",  reason: "Lower AI build-out reduces memory demand" },
  ],
};

/* ─── Helper to detect trigger type from news text ───────────────────────── */

const TRIGGER_PATTERNS = [
  { trigger: "Energy Price Spike",       patterns: ["energy price", "electricity price", "power cost", "energy surge"] },
  { trigger: "Oil Price Drop",           patterns: ["oil price drop", "crude falls", "opec cut", "oil crash"] },
  { trigger: "Supply Chain Disruption",  patterns: ["supply chain", "port disruption", "freight delay", "chip shortage", "shortage"] },
  { trigger: "Interest Rate Hike",       patterns: ["rate hike", "fed raises", "higher rates", "tightening"] },
  { trigger: "Regulatory Action (Tech)", patterns: ["antitrust", "regulation", "ban", "fine", "probe", "investigation"] },
  { trigger: "Nuclear/Energy Policy Shift", patterns: ["nuclear", "uranium", "clean energy", "energy policy", "renewable"] },
  { trigger: "AI Chip Export Restriction", patterns: ["export ban", "export restriction", "chip export", "china ban"] },
];

/**
 * Detect which trigger events are signalled in the given text.
 *
 * @param {string} text - News headline + summary concatenated.
 * @returns {string[]} List of triggered event keys from IMPACT_GRAPH.
 */
export function detectTriggers(text) {
  if (!text || typeof text !== "string") return [];
  const lower = text.toLowerCase();
  return TRIGGER_PATTERNS
    .filter(({ patterns }) => patterns.some((p) => lower.includes(p)))
    .map(({ trigger }) => trigger);
}

/**
 * Map a set of triggered events to affected portfolio tickers.
 *
 * @param {string[]} triggers       - Output of detectTriggers().
 * @param {string[]} trackedTickers - Portfolio tickers.
 * @returns {RippleEffect[]}
 *
 * @typedef {object} RippleEffect
 * @property {string}   trigger
 * @property {string}   sector
 * @property {string}   direction  - "positive" | "negative" | "mixed"
 * @property {string}   reason
 * @property {string[]} tickers    - Tracked tickers in this sector
 */
export function mapRippleEffects(triggers, trackedTickers = Object.keys(TICKER_SECTORS)) {
  const effects = [];

  triggers.forEach((trigger) => {
    const downstream = IMPACT_GRAPH[trigger];
    if (!downstream) return;

    downstream.forEach(({ sector, direction, reason }) => {
      const tickers = trackedTickers.filter(
        (t) => TICKER_SECTORS[t] === sector
      );
      effects.push({ trigger, sector, direction, reason, tickers });
    });
  });

  return effects;
}

/**
 * Given a news item's text, identify all ripple effects on the portfolio.
 *
 * @param {string}   text           - Combined headline + summary.
 * @param {string[]} trackedTickers - Portfolio tickers.
 * @returns {RippleEffect[]}
 */
export function identifyRippleEffects(text, trackedTickers) {
  const triggers = detectTriggers(text);
  return mapRippleEffects(triggers, trackedTickers);
}
