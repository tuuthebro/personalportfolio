/**
 * src/pipeline/bronze.js
 *
 * Bronze Layer – Raw Ingestion
 * ─────────────────────────────
 * The Bronze layer is the first stage of the Medallion Architecture pipeline.
 * Its sole responsibility is to ingest raw data from all source systems exactly
 * as received, preserving the original structure, and to stamp each record with
 * ingestion metadata before handing it downstream.
 *
 * Sources supported (mirrors the "Big Company → Sources" diagram):
 *   • Database tables  (Sales, Products, Customers)
 *   • External APIs    (market data, news, government filings)
 *   • Application logs / event streams
 *
 * Design principles
 * ─────────────────
 * • NO transformation – raw data is stored verbatim.
 * • Every record receives an `_ingested_at` ISO timestamp and a `_source` tag.
 * • Errors are recorded in the record itself (`_error`) and never thrown,
 *   so one bad record never aborts the batch.
 */

/** @typedef {"database"|"api"|"app"} SourceType */

/**
 * @typedef {object} BronzeRecord
 * @property {string}     _id           - Unique ingestion ID
 * @property {SourceType} _source       - Where the record came from
 * @property {string}     _table        - Logical table / feed name
 * @property {string}     _ingested_at  - ISO timestamp
 * @property {any}        _raw          - The unmodified source payload
 * @property {string|null} _error       - Error message if ingestion failed
 */

let _seq = 1;

/**
 * Generate a deterministic-enough ingestion ID.
 * (In production, replace with a proper UUID v4 library.)
 *
 * @param {string} source
 * @param {string} table
 * @returns {string}
 */
function makeId(source, table) {
  return `bronze-${source}-${table}-${Date.now()}-${_seq++}`;
}

/**
 * Wrap a single raw value (object, array, or primitive) in a BronzeRecord.
 *
 * @param {object} params
 * @param {SourceType} params.source  - Source system type
 * @param {string}     params.table   - Table / feed name
 * @param {any}        params.raw     - The raw payload
 * @returns {BronzeRecord}
 */
export function wrapRecord({ source, table, raw }) {
  return {
    _id:          makeId(source, table),
    _source:      source,
    _table:       table,
    _ingested_at: new Date().toISOString(),
    _raw:         raw,
    _error:       null,
  };
}

/**
 * Ingest an array of raw records from a single source/table, wrapping each.
 * Records that fail wrapping are captured with an `_error` field.
 *
 * @param {object} params
 * @param {SourceType} params.source
 * @param {string}     params.table
 * @param {any[]}      params.records - Array of raw payloads
 * @returns {BronzeRecord[]}
 */
export function ingestRecords({ source, table, records }) {
  if (!Array.isArray(records)) {
    return [
      {
        _id:          makeId(source, table),
        _source:      source,
        _table:       table,
        _ingested_at: new Date().toISOString(),
        _raw:         null,
        _error:       `Expected array of records, got ${typeof records}`,
      },
    ];
  }

  return records.map((raw) => {
    try {
      return wrapRecord({ source, table, raw });
    } catch (err) {
      return {
        _id:          makeId(source, table),
        _source:      source,
        _table:       table,
        _ingested_at: new Date().toISOString(),
        _raw:         null,
        _error:       String(err?.message ?? err),
      };
    }
  });
}

/**
 * Ingest records from multiple source feeds in a single call.
 * Useful for simulating the "pipeline funnel" in the diagram where DB, API,
 * and App streams all converge simultaneously.
 *
 * @param {Array<{source: SourceType, table: string, records: any[]}>} feeds
 * @returns {BronzeRecord[]}
 */
export function ingestFeeds(feeds) {
  if (!Array.isArray(feeds)) return [];
  return feeds.flatMap((feed) => {
    if (!feed || typeof feed !== "object") {
      return [
        {
          _id:          `bronze-unknown-unknown-${Date.now()}-0`,
          _source:      "unknown",
          _table:       "unknown",
          _ingested_at: new Date().toISOString(),
          _raw:         null,
          _error:       `Invalid feed item: expected object, got ${feed === null ? "null" : typeof feed}`,
        },
      ];
    }
    const { source, table, records } = feed;
    return ingestRecords({ source, table, records });
  });
}

/**
 * Return only the records that were ingested without errors.
 *
 * @param {BronzeRecord[]} bronzeRecords
 * @returns {BronzeRecord[]}
 */
export function filterValid(bronzeRecords) {
  return bronzeRecords.filter((r) => r._error === null);
}
