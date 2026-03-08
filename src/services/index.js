/**
 * src/services/index.js
 *
 * Public API for the Services module.
 * Re-exports the canonical service functions consumed by the API Gateway
 * aggregator and route handlers.
 */

export {
  getUsers,
  getUserById,
  upsertUser,
  deleteUser,
  resetUsers,
} from "./userService.js";

export {
  getOrders,
  getOrderById,
  placeOrder,
  resetOrders,
} from "./orderService.js";

export {
  getPayments,
  getPaymentById,
  recordPayment,
  resetPayments,
} from "./paymentService.js";
