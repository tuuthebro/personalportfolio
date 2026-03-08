/**
 * src/services/paymentService.js
 *
 * Payment Service
 * ────────────────
 * Downstream service for payment records linked to orders.
 * In the API Gateway diagram this corresponds to "payment-service".
 */

/** @type {Map<string, PaymentRecord>} */
const PAYMENTS_DB = new Map();

let _paymentSeq = 1;

/**
 * @typedef {object} PaymentRecord
 * @property {string} id
 * @property {string} orderId
 * @property {string} userId
 * @property {number} amount
 * @property {string} currency   - e.g. "USD"
 * @property {string} status     - "pending" | "completed" | "failed" | "refunded"
 * @property {string} method     - "card" | "wire" | "crypto"
 * @property {string} createdAt
 */

/* ─── Seed data ────────────────────────────────────────────────────────────── */

const SEED_PAYMENTS = [
  { id: "p1", orderId: "o1", userId: "u1", amount: 8750.00, currency: "USD", status: "completed", method: "card",  createdAt: "2026-01-15T09:32:00.000Z" },
  { id: "p2", orderId: "o2", userId: "u1", amount: 5625.00, currency: "USD", status: "completed", method: "wire",  createdAt: "2026-01-20T10:05:00.000Z" },
  { id: "p3", orderId: "o3", userId: "u2", amount: 4800.00, currency: "USD", status: "completed", method: "card",  createdAt: "2026-02-01T11:20:00.000Z" },
];

SEED_PAYMENTS.forEach((p) => PAYMENTS_DB.set(p.id, p));

/* ─── Service functions ─────────────────────────────────────────────────────── */

/**
 * List payments, optionally filtered by user ID.
 *
 * @param {object}  [ctx]
 * @param {string}  [ctx.userId]
 * @param {number}  [ctx.limit=20]
 * @param {number}  [ctx.offset=0]
 * @returns {Promise<{payments: PaymentRecord[], total: number}>}
 */
export async function getPayments({ userId, limit = 20, offset = 0 } = {}) {
  let all = Array.from(PAYMENTS_DB.values());
  if (userId) all = all.filter((p) => p.userId === userId);
  return {
    payments: all.slice(offset, offset + limit),
    total:    all.length,
  };
}

/**
 * Get a single payment by ID.
 *
 * @param {string} id
 * @returns {Promise<PaymentRecord|null>}
 */
export async function getPaymentById(id) {
  return PAYMENTS_DB.get(id) ?? null;
}

/**
 * Record a new payment.
 *
 * @param {Omit<PaymentRecord,"id"|"createdAt">} payment
 * @returns {Promise<PaymentRecord>}
 */
export async function recordPayment(payment) {
  const id = `p${Date.now()}-${_paymentSeq++}`;
  const record = { ...payment, id, createdAt: new Date().toISOString() };
  PAYMENTS_DB.set(id, record);
  return record;
}

/** Reset to seed data. */
export function resetPayments() {
  PAYMENTS_DB.clear();
  SEED_PAYMENTS.forEach((p) => PAYMENTS_DB.set(p.id, p));
}
