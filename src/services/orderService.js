/**
 * src/services/orderService.js
 *
 * Order Service
 * ──────────────
 * Downstream service for portfolio trade orders.
 * In the API Gateway diagram this corresponds to "order-service".
 */

/** @type {Map<string, OrderRecord>} */
const ORDERS_DB = new Map();

let _orderSeq = 1;

/**
 * @typedef {object} OrderRecord
 * @property {string} id
 * @property {string} userId
 * @property {string} ticker
 * @property {string} action      - "BUY" | "SELL"
 * @property {number} quantity
 * @property {number} price
 * @property {string} status      - "pending" | "filled" | "cancelled"
 * @property {string} createdAt
 */

/* ─── Seed data ────────────────────────────────────────────────────────────── */

const SEED_ORDERS = [
  { id: "o1", userId: "u1", ticker: "NVDA", action: "BUY",  quantity: 10, price: 875.00, status: "filled",    createdAt: "2026-01-15T09:30:00.000Z" },
  { id: "o2", userId: "u1", ticker: "MU",   action: "BUY",  quantity: 50, price: 112.50, status: "filled",    createdAt: "2026-01-20T10:00:00.000Z" },
  { id: "o3", userId: "u2", ticker: "CEG",  action: "BUY",  quantity: 20, price: 240.00, status: "filled",    createdAt: "2026-02-01T11:15:00.000Z" },
  { id: "o4", userId: "u3", ticker: "AAPL", action: "SELL", quantity: 5,  price: 195.00, status: "cancelled", createdAt: "2026-02-10T14:30:00.000Z" },
];

SEED_ORDERS.forEach((o) => ORDERS_DB.set(o.id, o));

/* ─── Service functions ─────────────────────────────────────────────────────── */

/**
 * List orders, optionally filtered by user ID.
 *
 * @param {object}  [ctx]
 * @param {string}  [ctx.userId]
 * @param {number}  [ctx.limit=20]
 * @param {number}  [ctx.offset=0]
 * @returns {Promise<{orders: OrderRecord[], total: number}>}
 */
export async function getOrders({ userId, limit = 20, offset = 0 } = {}) {
  let all = Array.from(ORDERS_DB.values());
  if (userId) all = all.filter((o) => o.userId === userId);
  return {
    orders: all.slice(offset, offset + limit),
    total:  all.length,
  };
}

/**
 * Get a single order by ID.
 *
 * @param {string} id
 * @returns {Promise<OrderRecord|null>}
 */
export async function getOrderById(id) {
  return ORDERS_DB.get(id) ?? null;
}

/**
 * Place a new order.
 *
 * @param {Omit<OrderRecord,"id"|"createdAt"|"status">} order
 * @returns {Promise<OrderRecord>}
 */
export async function placeOrder(order) {
  const id = `o${Date.now()}-${_orderSeq++}`;
  const record = { ...order, id, status: "pending", createdAt: new Date().toISOString() };
  ORDERS_DB.set(id, record);
  return record;
}

/** Reset to seed data. */
export function resetOrders() {
  ORDERS_DB.clear();
  SEED_ORDERS.forEach((o) => ORDERS_DB.set(o.id, o));
}
