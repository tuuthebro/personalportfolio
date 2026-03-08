/**
 * src/insights/approvalQueue.js
 *
 * Manual Approval System for Dynamic Portfolio Updates.
 *
 * Incoming AI recommendations and automated data insights are staged here
 * before being applied to the live portfolio view.  A human reviewer can
 * approve, reject, or request a revision for each pending update.
 *
 * Storage backend: in-memory by default (works in both browser and Node).
 * Swap `store` for a persistent backend (IndexedDB, REST API, etc.) in
 * production by replacing the three helpers at the bottom of this file.
 */

/* ─── Types ──────────────────────────────────────────────────────────────── */

/**
 * @typedef {"pending"|"approved"|"rejected"|"revision_requested"} QueueStatus
 *
 * @typedef {object} QueueEntry
 * @property {string}      id           - UUID-like unique identifier
 * @property {string}      type         - "recommendation" | "news_post" | "portfolio_update"
 * @property {object}      payload      - The actual data awaiting approval
 * @property {QueueStatus} status
 * @property {string}      createdAt    - ISO timestamp
 * @property {string|null} reviewedAt   - ISO timestamp or null
 * @property {string|null} reviewNote   - Reviewer's note
 * @property {string}      source       - "ai" | "rule_engine" | "manual"
 */

/* ─── In-memory store (replace with a persistent backend as needed) ──────── */

/** @type {QueueEntry[]} */
let store = [];

let _idCounter = 1;

function generateId() {
  return `aq-${Date.now()}-${_idCounter++}`;
}

/* ─── Public API ─────────────────────────────────────────────────────────── */

/**
 * Stage a new item for review.
 *
 * @param {object} params
 * @param {string} params.type    - Entry type (see QueueEntry.type).
 * @param {object} params.payload - Data to be reviewed.
 * @param {string} [params.source] - Originating system (default "ai").
 * @returns {QueueEntry} The newly created queue entry.
 */
export function enqueue({ type, payload, source = "ai" }) {
  const entry = {
    id:         generateId(),
    type,
    payload,
    status:     "pending",
    createdAt:  new Date().toISOString(),
    reviewedAt: null,
    reviewNote: null,
    source,
  };
  store.push(entry);
  return entry;
}

/**
 * Approve a pending queue entry.
 *
 * @param {string} id   - Entry ID.
 * @param {string} [note] - Optional reviewer note.
 * @returns {QueueEntry|null} Updated entry, or null if not found.
 */
export function approve(id, note = "") {
  return _updateStatus(id, "approved", note);
}

/**
 * Reject a pending queue entry.
 *
 * @param {string} id
 * @param {string} [note]
 * @returns {QueueEntry|null}
 */
export function reject(id, note = "") {
  return _updateStatus(id, "rejected", note);
}

/**
 * Request a revision for a pending queue entry.
 *
 * @param {string} id
 * @param {string} [note]
 * @returns {QueueEntry|null}
 */
export function requestRevision(id, note = "") {
  return _updateStatus(id, "revision_requested", note);
}

/**
 * Retrieve all entries with the given status.
 * If no status is provided, returns all entries.
 *
 * @param {QueueStatus} [status]
 * @returns {QueueEntry[]}
 */
export function getEntries(status) {
  return status ? store.filter((e) => e.status === status) : [...store];
}

/**
 * Retrieve a single entry by ID.
 *
 * @param {string} id
 * @returns {QueueEntry|undefined}
 */
export function getEntry(id) {
  return store.find((e) => e.id === id);
}

/**
 * Return all approved entries and remove them from the queue.
 * Call this to "drain" approved updates into the live portfolio state.
 *
 * @returns {QueueEntry[]}
 */
export function drainApproved() {
  const approved = store.filter((e) => e.status === "approved");
  store = store.filter((e) => e.status !== "approved");
  return approved;
}

/**
 * Clear all entries (useful for testing or resetting state).
 */
export function clearQueue() {
  store = [];
  _idCounter = 1;
}

/* ─── Internal helpers ───────────────────────────────────────────────────── */

function _updateStatus(id, status, note) {
  const idx = store.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  store[idx] = {
    ...store[idx],
    status,
    reviewedAt: new Date().toISOString(),
    reviewNote: note || null,
  };
  return store[idx];
}
