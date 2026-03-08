/**
 * src/gateway/aggregator.js
 *
 * BFF Request Aggregator
 * ───────────────────────
 * Implements the "Request Aggregation (BFF)" use case from the API Gateway
 * diagram: a single client request to GET /dashboard is fanned out to
 * GET /users, GET /orders, and GET /payments, and the results are merged
 * into a single aggregated JSON response.
 *
 * This eliminates multiple client↔server round trips (the "Reducing
 * Client-Server Roundtrips" use case in the diagram).
 *
 * Architecture:
 *   Client ──GET /dashboard──►  Aggregator
 *                               ├─► GET /users     → user-service
 *                               ├─► GET /orders    → order-service
 *                               └─► GET /payments  → payment-service
 *                ◄──Aggregated JSON Response────────
 *
 * The aggregator calls service adapters (functions passed in or imported
 * from src/services/) rather than making raw HTTP calls, so the gateway
 * is decoupled from transport-layer concerns.
 */

/**
 * @typedef {object} AggregatedDashboard
 * @property {object}   users      - From user-service
 * @property {object}   orders     - From order-service
 * @property {object}   payments   - From payment-service
 * @property {string}   _aggregated_at
 * @property {string[]} _errors    - Non-fatal service errors collected
 */

/**
 * Aggregate data from three downstream services into a single dashboard
 * payload.  All service calls run in parallel (Promise.allSettled).
 * Individual service failures are recorded in `_errors` rather than
 * aborting the entire response.
 *
 * @param {object} params
 * @param {function} params.getUsers    - Async fn returning users data
 * @param {function} params.getOrders   - Async fn returning orders data
 * @param {function} params.getPayments - Async fn returning payments data
 * @param {object}   [params.context]   - Optional context (auth payload, etc.)
 * @returns {Promise<AggregatedDashboard>}
 */
export async function aggregateDashboard({ getUsers, getOrders, getPayments, context = {} }) {
  const [usersResult, ordersResult, paymentsResult] = await Promise.allSettled([
    getUsers(context),
    getOrders(context),
    getPayments(context),
  ]);

  const errors = [];

  const users = usersResult.status === "fulfilled"
    ? usersResult.value
    : (errors.push(`users: ${usersResult.reason?.message ?? usersResult.reason}`), null);

  const orders = ordersResult.status === "fulfilled"
    ? ordersResult.value
    : (errors.push(`orders: ${ordersResult.reason?.message ?? ordersResult.reason}`), null);

  const payments = paymentsResult.status === "fulfilled"
    ? paymentsResult.value
    : (errors.push(`payments: ${paymentsResult.reason?.message ?? paymentsResult.reason}`), null);

  return {
    users,
    orders,
    payments,
    _aggregated_at: new Date().toISOString(),
    _errors:        errors,
  };
}

/**
 * Generic n-service aggregator.
 * Pass an object mapping route names to async service functions.
 * All services are called in parallel.
 *
 * @param {Record<string, function>} services - Map of { key: asyncFn }
 * @param {object}                  [context] - Passed to every service fn
 * @returns {Promise<Record<string, any> & { _aggregated_at: string, _errors: string[] }>}
 */
export async function aggregateServices(services, context = {}) {
  const keys    = Object.keys(services);
  const results = await Promise.allSettled(keys.map((k) => services[k](context)));

  const output  = { _aggregated_at: new Date().toISOString(), _errors: [] };

  keys.forEach((key, i) => {
    if (results[i].status === "fulfilled") {
      output[key] = results[i].value;
    } else {
      output[key] = null;
      output._errors.push(`${key}: ${results[i].reason?.message ?? results[i].reason}`);
    }
  });

  return output;
}
