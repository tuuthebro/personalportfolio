/**
 * src/pipeline/silver.js
 *
 * Silver Layer – Data Cleaning & Normalisation
 * ─────────────────────────────────────────────
 * The Silver layer receives Bronze records and applies deterministic cleaning
 * rules to produce a consistently-typed, de-duplicated, validated dataset that
 * downstream Gold models can rely on without defensive coding.
 *
 * Cleaning operations applied per table:
 *
 *   sales       – parse numeric amounts, normalise date strings, validate
 *                 required fields (id, amount, customerId, date).
 *   products    – trim whitespace, lower-case category, coerce price to float.
 *   customers   – normalise email to lowercase, trim name fields.
 *   market_data – coerce price/changePct to numbers, default missing to null.
 *   news        – trim headline, normalise sentiment label to
 *                 "bullish" | "bearish" | "neutral".
 *   (default)   – pass through with basic whitespace trimming on string fields.
 *
 * Every Silver record receives:
 *   _silver_at  – ISO timestamp of when cleaning ran.
 *   _bronze_id  – back-reference to the originating Bronze record.
 *   _clean      – true if all required fields passed validation.
 *   _violations – array of field-level violation messages (empty = clean).
 */

/** @typedef {import("./bronze.js").BronzeRecord} BronzeRecord */

/**
 * @typedef {object} SilverRecord
 * @property {string}   _id          - New Silver-layer ID
 * @property {string}   _bronze_id   - Source Bronze record ID
 * @property {string}   _table       - Logical table / feed name
 * @property {string}   _silver_at   - ISO timestamp
 * @property {boolean}  _clean       - true if no violations
 * @property {string[]} _violations  - List of validation messages
 * @property {object}   data         - The cleaned payload
 */

let _seq = 1;
function makeId(table) {
  return `silver-${table}-${Date.now()}-${_seq++}`;
}

/* ─── Table-specific cleaners ─────────────────────────────────────────────── */

function cleanSalesRecord(raw) {
  const violations = [];
  const data = { ...raw };

  if (!data.id) violations.push("missing: id");
  data.amount    = parseFloat(data.amount);
  if (isNaN(data.amount)) violations.push("invalid: amount is not a number");
  if (!data.customerId) violations.push("missing: customerId");
  if (!data.date) {
    violations.push("missing: date");
  } else {
    const d = new Date(data.date);
    data.date = isNaN(d.getTime()) ? data.date : d.toISOString();
  }
  return { data, violations };
}

function cleanProductRecord(raw) {
  const violations = [];
  const data = { ...raw };

  if (!data.id) violations.push("missing: id");
  if (typeof data.name === "string") data.name = data.name.trim();
  if (typeof data.category === "string") data.category = data.category.toLowerCase().trim();
  data.price = parseFloat(data.price);
  if (isNaN(data.price)) violations.push("invalid: price is not a number");
  return { data, violations };
}

function cleanCustomerRecord(raw) {
  const violations = [];
  const data = { ...raw };

  if (!data.id) violations.push("missing: id");
  if (typeof data.email === "string") data.email = data.email.toLowerCase().trim();
  if (!data.email) violations.push("missing: email");
  if (typeof data.name === "string") data.name = data.name.trim();
  return { data, violations };
}

function cleanMarketDataRecord(raw) {
  const violations = [];
  const data = { ...raw };

  if (!data.ticker) violations.push("missing: ticker");
  data.price     = data.price     != null ? Number(data.price)     : null;
  data.changePct = data.changePct != null ? Number(data.changePct) : null;
  if (data.price !== null && isNaN(data.price)) violations.push("invalid: price is not a number");
  if (data.changePct !== null && isNaN(data.changePct)) violations.push("invalid: changePct is not a number");
  data.volume    = data.volume    ?? null;
  data.marketCap = data.marketCap ?? null;
  return { data, violations };
}

function cleanNewsRecord(raw) {
  const violations = [];
  const data = { ...raw };

  if (!data.headline) violations.push("missing: headline");
  if (typeof data.headline === "string") data.headline = data.headline.trim();
  const VALID_SENTIMENTS = new Set(["bullish", "bearish", "neutral"]);
  if (data.sentiment) {
    const lower = String(data.sentiment).toLowerCase();
    data.sentiment = VALID_SENTIMENTS.has(lower) ? lower : "neutral";
  } else {
    data.sentiment = "neutral";
  }
  if (!Array.isArray(data.tickers)) data.tickers = [];
  return { data, violations };
}

function cleanGenericRecord(raw) {
  const data = {};
  Object.entries(raw ?? {}).forEach(([k, v]) => {
    data[k] = typeof v === "string" ? v.trim() : v;
  });
  return { data, violations: [] };
}

/** Dispatch raw payload to the correct cleaner based on table name. */
function cleanByTable(table, raw) {
  switch (table) {
    case "sales":       return cleanSalesRecord(raw);
    case "products":    return cleanProductRecord(raw);
    case "customers":   return cleanCustomerRecord(raw);
    case "market_data": return cleanMarketDataRecord(raw);
    case "news":        return cleanNewsRecord(raw);
    default:            return cleanGenericRecord(raw);
  }
}

/* ─── Public API ──────────────────────────────────────────────────────────── */

/**
 * Clean a single Bronze record and return a Silver record.
 *
 * @param {BronzeRecord} bronzeRecord
 * @returns {SilverRecord}
 */
export function cleanRecord(bronzeRecord) {
  const { data, violations } = cleanByTable(bronzeRecord._table, bronzeRecord._raw ?? {});
  return {
    _id:         makeId(bronzeRecord._table),
    _bronze_id:  bronzeRecord._id,
    _table:      bronzeRecord._table,
    _silver_at:  new Date().toISOString(),
    _clean:      violations.length === 0,
    _violations: violations,
    data,
  };
}

/**
 * Clean an array of Bronze records.
 *
 * @param {BronzeRecord[]} bronzeRecords
 * @returns {SilverRecord[]}
 */
export function cleanRecords(bronzeRecords) {
  return bronzeRecords.map((r) => cleanRecord(r));
}

/**
 * Return only clean Silver records (no violations).
 *
 * @param {SilverRecord[]} silverRecords
 * @returns {SilverRecord[]}
 */
export function filterClean(silverRecords) {
  return silverRecords.filter((r) => r._clean);
}
