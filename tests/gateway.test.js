/**
 * tests/gateway.test.js
 *
 * Unit tests for the API Gateway components:
 * rateLimiter, auth, aggregator, versioning, and the full gateway handler.
 */

import {
  checkRateLimit, resetBucket, resetAllBuckets, RATE_LIMITS,
} from "../src/gateway/rateLimiter.js";

import {
  validateToken, extractBearerToken, authenticate,
  hasRole, registerToken, revokeToken, clearTokenRegistry,
} from "../src/gateway/auth.js";

import { aggregateDashboard, aggregateServices } from "../src/gateway/aggregator.js";

import {
  extractVersionFromPath, resolveVersion, applyVersionTransform,
  transformV1, transformV2, SUPPORTED_VERSIONS, DEFAULT_VERSION,
} from "../src/gateway/versioning.js";

import { handleRequest } from "../src/gateway/gateway.js";

import {
  resetUsers, resetOrders, resetPayments,
} from "../src/services/index.js";

/* ─── Setup / teardown ──────────────────────────────────────────────────── */

beforeEach(() => {
  resetAllBuckets();
  clearTokenRegistry();
  resetUsers();
  resetOrders();
  resetPayments();
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* RATE LIMITER                                                               */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("rateLimiter – RATE_LIMITS", () => {
  test("free tier is 10 req/s", () => expect(RATE_LIMITS.free).toBe(10));
  test("premium tier is 500 req/s", () => expect(RATE_LIMITS.premium).toBe(500));
});

describe("rateLimiter – checkRateLimit", () => {
  test("allows requests within the free-tier limit", () => {
    const result = checkRateLimit("client-a", "free", Date.now());
    expect(result.allowed).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.limit).toBe(10);
  });

  test("rejects when free-tier bucket is exhausted", () => {
    const t0 = Date.now();
    /* Drain all 10 free-tier tokens */
    for (let i = 0; i < 10; i++) checkRateLimit("client-b", "free", t0);
    const result = checkRateLimit("client-b", "free", t0);
    expect(result.allowed).toBe(false);
    expect(result.statusCode).toBe(429);
    expect(result.message).toContain("Too Many Requests");
    expect(result.retryAfterMs).toBeGreaterThan(0);
  });

  test("premium tier has larger capacity", () => {
    const t0 = Date.now();
    /* Drain 11 tokens – should still be allowed for premium */
    for (let i = 0; i < 11; i++) checkRateLimit("client-c", "premium", t0);
    const result = checkRateLimit("client-c", "premium", t0);
    expect(result.allowed).toBe(true);
    expect(result.limit).toBe(500);
  });

  test("bucket refills over time", () => {
    const t0 = Date.now();
    /* Drain all 10 free tokens */
    for (let i = 0; i < 10; i++) checkRateLimit("client-d", "free", t0);
    /* Simulate 200ms (2 tokens should refill at 10/s) */
    const result = checkRateLimit("client-d", "free", t0 + 200);
    expect(result.allowed).toBe(true);
  });

  test("resetBucket restores full capacity", () => {
    const t0 = Date.now();
    for (let i = 0; i < 10; i++) checkRateLimit("client-e", "free", t0);
    resetBucket("client-e");
    const result = checkRateLimit("client-e", "free", t0);
    expect(result.allowed).toBe(true);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* AUTH                                                                       */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("auth – extractBearerToken", () => {
  test("extracts token from valid Authorization header", () => {
    expect(extractBearerToken("Bearer mytoken123")).toBe("mytoken123");
  });

  test("returns null for missing header", () => {
    expect(extractBearerToken(null)).toBeNull();
    expect(extractBearerToken("")).toBeNull();
  });

  test("returns null for non-Bearer scheme", () => {
    expect(extractBearerToken("Basic dXNlcjpwYXNz")).toBeNull();
  });

  test("returns null for malformed header", () => {
    expect(extractBearerToken("Bearer")).toBeNull();
  });
});

describe("auth – validateToken", () => {
  test("returns valid for a registered token", () => {
    registerToken("tok-free", { sub: "u1", tier: "free", roles: ["user"], exp: 0 });
    const result = validateToken("tok-free");
    expect(result.valid).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(result.payload.sub).toBe("u1");
  });

  test("returns 401 for unknown token", () => {
    const result = validateToken("unknown-token");
    expect(result.valid).toBe(false);
    expect(result.statusCode).toBe(401);
  });

  test("returns 401 for missing token", () => {
    const result = validateToken(undefined);
    expect(result.valid).toBe(false);
    expect(result.statusCode).toBe(401);
    expect(result.message).toContain("missing");
  });

  test("returns 401 for expired token", () => {
    const past = Math.floor(Date.now() / 1000) - 3600; /* 1 hour ago */
    registerToken("tok-expired", { sub: "u2", tier: "free", roles: [], exp: past });
    const result = validateToken("tok-expired");
    expect(result.valid).toBe(false);
    expect(result.message).toContain("expired");
  });

  test("never-expiring token (exp=0) is always valid", () => {
    registerToken("tok-perm", { sub: "u3", tier: "premium", roles: ["user"], exp: 0 });
    const farFutureSec = Math.floor(Date.now() / 1000) + 1_000_000;
    const result = validateToken("tok-perm", farFutureSec);
    expect(result.valid).toBe(true);
  });

  test("revoked token returns 401", () => {
    registerToken("tok-revoke", { sub: "u4", tier: "free", roles: ["user"], exp: 0 });
    revokeToken("tok-revoke");
    const result = validateToken("tok-revoke");
    expect(result.valid).toBe(false);
  });
});

describe("auth – hasRole", () => {
  test("returns true when role is present", () => {
    expect(hasRole({ roles: ["admin", "user"] }, "admin")).toBe(true);
  });

  test("returns false when role is absent", () => {
    expect(hasRole({ roles: ["user"] }, "admin")).toBe(false);
  });

  test("returns false for null payload", () => {
    expect(hasRole(null, "user")).toBe(false);
  });
});

describe("auth – authenticate", () => {
  test("returns valid for correct Bearer token in header", () => {
    registerToken("tok-ok", { sub: "u1", tier: "free", roles: ["user"], exp: 0 });
    const req = { headers: { authorization: "Bearer tok-ok" } };
    const result = authenticate(req);
    expect(result.valid).toBe(true);
  });

  test("returns 401 for missing Authorization header", () => {
    const result = authenticate({ headers: {} });
    expect(result.statusCode).toBe(401);
  });

  test("returns 403 for wrong role", () => {
    registerToken("tok-user", { sub: "u2", tier: "free", roles: ["user"], exp: 0 });
    const req = { headers: { authorization: "Bearer tok-user" } };
    const result = authenticate(req, "admin");
    expect(result.statusCode).toBe(403);
    expect(result.message).toContain("admin");
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* AGGREGATOR                                                                 */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("aggregateDashboard", () => {
  test("aggregates three services into one response", async () => {
    const result = await aggregateDashboard({
      getUsers:    async () => ({ users: [{ id: "u1" }], total: 1 }),
      getOrders:   async () => ({ orders: [], total: 0 }),
      getPayments: async () => ({ payments: [{ id: "p1" }], total: 1 }),
    });
    expect(result.users.users).toHaveLength(1);
    expect(result.orders.orders).toHaveLength(0);
    expect(result.payments.payments).toHaveLength(1);
    expect(result._errors).toHaveLength(0);
    expect(new Date(result._aggregated_at).toISOString()).toBe(result._aggregated_at);
  });

  test("records error for failing service but still returns other data", async () => {
    const result = await aggregateDashboard({
      getUsers:    async () => { throw new Error("DB timeout"); },
      getOrders:   async () => ({ orders: [] }),
      getPayments: async () => ({ payments: [] }),
    });
    expect(result.users).toBeNull();
    expect(result._errors).toHaveLength(1);
    expect(result._errors[0]).toContain("DB timeout");
    expect(result.orders).not.toBeNull();
  });
});

describe("aggregateServices", () => {
  test("calls all services in parallel and returns map", async () => {
    const result = await aggregateServices({
      alpha: async () => ({ val: 1 }),
      beta:  async () => ({ val: 2 }),
    });
    expect(result.alpha).toEqual({ val: 1 });
    expect(result.beta).toEqual({ val: 2 });
    expect(result._errors).toHaveLength(0);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* VERSIONING                                                                 */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("versioning – extractVersionFromPath", () => {
  test("extracts v1 from /v1/home", ()   => expect(extractVersionFromPath("/v1/home")).toBe("v1"));
  test("extracts v2 from /v2/dashboard", () => expect(extractVersionFromPath("/v2/dashboard")).toBe("v2"));
  test("returns null for paths with no version", () => expect(extractVersionFromPath("/dashboard")).toBeNull());
  test("returns null for unsupported version", () => expect(extractVersionFromPath("/v99/home")).toBeNull());
  test("handles /api/v1/endpoint", () => expect(extractVersionFromPath("/api/v1/endpoint")).toBe("v1"));
});

describe("versioning – resolveVersion", () => {
  test("picks version from path", () => {
    expect(resolveVersion({ path: "/v1/home" })).toBe("v1");
    expect(resolveVersion({ path: "/v2/home" })).toBe("v2");
  });

  test("falls back to Accept-Version header", () => {
    expect(resolveVersion({ headers: { "accept-version": "v1" } })).toBe("v1");
  });

  test("defaults to v2 when nothing is specified", () => {
    expect(resolveVersion({ headers: {} })).toBe(DEFAULT_VERSION);
    expect(resolveVersion({})).toBe(DEFAULT_VERSION);
  });
});

describe("versioning – transformV1 (reduced payload)", () => {
  const canonical = {
    ticker:      "NVDA",
    name:        "NVIDIA",
    price:       875,
    changePct:   2.5,
    marketCap:   "2.1T",
    volume:      "45M",
    high:        880,
    low:         860,
    sector:      "AI Infra",
    sentiment:   "bullish",
    rationale:   "Strong AI demand",
  };

  test("strips heavy fields", () => {
    const v1 = transformV1(canonical);
    expect(v1).not.toHaveProperty("marketCap");
    expect(v1).not.toHaveProperty("volume");
    expect(v1).not.toHaveProperty("high");
    expect(v1).not.toHaveProperty("low");
    expect(v1).not.toHaveProperty("sector");
    expect(v1).not.toHaveProperty("sentiment");
    expect(v1).not.toHaveProperty("rationale");
  });

  test("keeps core fields", () => {
    const v1 = transformV1(canonical);
    expect(v1.ticker).toBe("NVDA");
    expect(v1.price).toBe(875);
    expect(v1.changePct).toBe(2.5);
  });

  test("handles arrays", () => {
    const v1 = transformV1([canonical, { ticker: "MU", price: 110, marketCap: "150B" }]);
    expect(Array.isArray(v1)).toBe(true);
    expect(v1[0].ticker).toBe("NVDA");
    expect(v1[0]).not.toHaveProperty("marketCap");
    expect(v1[1]).not.toHaveProperty("marketCap");
  });
});

describe("versioning – transformV2 (rich payload)", () => {
  test("passes through unchanged", () => {
    const obj = { ticker: "MU", marketCap: "150B" };
    expect(transformV2(obj)).toBe(obj); /* same reference */
  });
});

describe("versioning – applyVersionTransform", () => {
  test("v1 strips fields", () => {
    const result = applyVersionTransform({ ticker: "CEG", sector: "Power", price: 240 }, "v1");
    expect(result).not.toHaveProperty("sector");
    expect(result.price).toBe(240);
  });

  test("v2 is identity", () => {
    const obj = { ticker: "CEG", sector: "Power" };
    expect(applyVersionTransform(obj, "v2")).toBe(obj);
  });

  test("unknown version falls back to v2", () => {
    const obj = { ticker: "CEG" };
    expect(applyVersionTransform(obj, "v99")).toBe(obj);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* GATEWAY HANDLER (end-to-end)                                               */
/* ══════════════════════════════════════════════════════════════════════════ */

const VALID_TOKEN     = "gateway-test-token";
const VALID_PAYLOAD   = { sub: "u1", tier: "premium", roles: ["user"], exp: 0 };

const mockServices = {
  getUsers:    async () => ({ users: [{ id: "u1", name: "Alice", tier: "premium" }], total: 1 }),
  getOrders:   async () => ({ orders: [{ id: "o1", ticker: "NVDA" }], total: 1 }),
  getPayments: async () => ({ payments: [{ id: "p1", amount: 8750, currency: "USD" }], total: 1 }),
};

function makeRequest(overrides = {}) {
  return {
    path:      "/v2/dashboard",
    method:    "GET",
    headers:   { authorization: `Bearer ${VALID_TOKEN}` },
    clientId:  "gw-test-client",
    tier:      "premium",
    ...overrides,
  };
}

describe("handleRequest – rate limiting (429)", () => {
  test("allows requests within limit", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD);
    const res = await handleRequest(makeRequest(), { services: mockServices, nowMs: Date.now() });
    expect(res.statusCode).toBe(200);
    expect(res.headers["X-RateLimit-Limit"]).toBeDefined();
  });

  test("returns 429 when free-tier exhausted", async () => {
    /* Use a free-tier token so the rate limiter receives the correct tier  */
    /* from the authenticated payload (Bug 4 fix: tier comes from the token). */
    const FREE_TOKEN = "free-tier-limit-test";
    registerToken(FREE_TOKEN, { sub: "u-free", tier: "free", roles: ["user"], exp: 0 });
    const t0 = Date.now();
    const freeReq = {
      ...makeRequest(),
      headers:  { authorization: `Bearer ${FREE_TOKEN}` },
      clientId: "flood-client",
    };
    /* Drain all 10 free-tier tokens */
    for (let i = 0; i < 10; i++) {
      await handleRequest(freeReq, { services: mockServices, nowMs: t0 });
    }
    const res = await handleRequest(freeReq, { services: mockServices, nowMs: t0 });
    expect(res.statusCode).toBe(429);
  });
});

describe("handleRequest – authentication (401)", () => {
  test("returns 401 when no token provided", async () => {
    const req = makeRequest({ headers: {} });
    const res = await handleRequest(req, { services: mockServices });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toContain("Unauthorized");
  });

  test("returns 401 for invalid token", async () => {
    const req = makeRequest({ headers: { authorization: "Bearer bad-token" } });
    const res = await handleRequest(req, { services: mockServices });
    expect(res.statusCode).toBe(401);
  });

  test("returns 200 for valid token", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD);
    const res = await handleRequest(makeRequest(), { services: mockServices });
    expect(res.statusCode).toBe(200);
  });

  test("skipAuth bypasses authentication", async () => {
    const res = await handleRequest(
      { ...makeRequest(), headers: {} },
      { services: mockServices, skipAuth: true }
    );
    expect(res.statusCode).toBe(200);
  });
});

describe("handleRequest – BFF aggregation (/dashboard)", () => {
  test("aggregates users, orders, payments", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD);
    const res = await handleRequest(makeRequest({ path: "/v2/dashboard" }), { services: mockServices });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("users");
    expect(res.body).toHaveProperty("orders");
    expect(res.body).toHaveProperty("payments");
  });
});

describe("handleRequest – API versioning", () => {
  test("v2 response includes X-Api-Version: v2 header", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD);
    const res = await handleRequest(makeRequest({ path: "/v2/users" }), { services: mockServices });
    expect(res.headers["X-Api-Version"]).toBe("v2");
  });

  test("v1 response strips heavy fields", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD);
    const services = {
      ...mockServices,
      getUsers: async () => ({
        users: [{ id: "u1", name: "Alice", tier: "premium", marketCap: "N/A", volume: "—" }],
        total: 1,
      }),
    };
    const res = await handleRequest(makeRequest({ path: "/v1/users" }), { services });
    expect(res.headers["X-Api-Version"]).toBe("v1");
    expect(res.body?.users?.[0]).not.toHaveProperty("marketCap");
  });
});

describe("handleRequest – routing", () => {
  beforeEach(() => registerToken(VALID_TOKEN, VALID_PAYLOAD));

  test("GET /v2/users routes to user service", async () => {
    const res = await handleRequest(makeRequest({ path: "/v2/users" }), { services: mockServices });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("users");
  });

  test("GET /v2/orders routes to order service", async () => {
    const res = await handleRequest(makeRequest({ path: "/v2/orders" }), { services: mockServices });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("orders");
  });

  test("GET /v2/payments routes to payment service", async () => {
    const res = await handleRequest(makeRequest({ path: "/v2/payments" }), { services: mockServices });
    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty("payments");
  });

  test("unknown route returns 404", async () => {
    const res = await handleRequest(makeRequest({ path: "/v2/unknown" }), { services: mockServices });
    expect(res.statusCode).toBe(404);
  });
});

/* ══════════════════════════════════════════════════════════════════════════ */
/* BUG REGRESSION TESTS                                                       */
/* ══════════════════════════════════════════════════════════════════════════ */

describe("Regression – Bug 4: tier elevation attack is blocked", () => {
  test("unauthenticated request with claimed 'premium' tier is still rejected (401)", async () => {
    /* No token registered – the client claims premium but has no valid token. */
    const res = await handleRequest(
      { path: "/v2/users", method: "GET", headers: {}, clientId: "attacker", tier: "premium" },
      { services: mockServices }
    );
    /* Auth runs first; the request must be rejected before rate limiting. */
    expect(res.statusCode).toBe(401);
  });

  test("rate limit tier is derived from token, not from request.tier field", async () => {
    /* Register a free-tier token. The request also sets tier:'premium' – this   */
    /* should be ignored; rate limiting must use the token's tier ('free').       */
    const FREE_TOKEN = "tier-elev-test";
    registerToken(FREE_TOKEN, { sub: "u-free", tier: "free", roles: ["user"], exp: 0 });
    const t0 = Date.now();
    const req = {
      path:     "/v2/users",
      method:   "GET",
      headers:  { authorization: `Bearer ${FREE_TOKEN}` },
      clientId: "tier-elev-client",
      tier:     "premium", /* attacker's attempt to elevate tier */
    };
    for (let i = 0; i < 10; i++) {
      await handleRequest(req, { services: mockServices, nowMs: t0 });
    }
    const res = await handleRequest(req, { services: mockServices, nowMs: t0 });
    /* Must be throttled at free-tier (10/s) despite the premium claim. */
    expect(res.statusCode).toBe(429);
  });

  test("premium token gets premium rate limit (500/s, not 10/s)", async () => {
    registerToken(VALID_TOKEN, VALID_PAYLOAD); /* VALID_PAYLOAD.tier = 'premium' */
    const t0 = Date.now();
    /* Send 11 requests – would be rejected under free tier but allowed under premium */
    for (let i = 0; i < 11; i++) {
      const res = await handleRequest(makeRequest(), { services: mockServices, nowMs: t0 });
      expect(res.statusCode).toBe(200);
    }
  });
});

describe("Regression – Bug 5: concurrent placeOrder and recordPayment produce unique IDs", () => {
  test("concurrent placeOrder calls produce unique IDs", async () => {
    const { placeOrder, resetOrders } = await import("../src/services/orderService.js");
    resetOrders();
    const orders = await Promise.all([
      placeOrder({ userId: "u1", ticker: "NVDA", action: "BUY", quantity: 1, price: 875 }),
      placeOrder({ userId: "u1", ticker: "MU",   action: "BUY", quantity: 1, price: 110 }),
      placeOrder({ userId: "u1", ticker: "CEG",  action: "BUY", quantity: 1, price: 240 }),
    ]);
    const ids = orders.map((o) => o.id);
    expect(new Set(ids).size).toBe(3); /* all unique */
  });

  test("concurrent recordPayment calls produce unique IDs", async () => {
    const { recordPayment, resetPayments } = await import("../src/services/paymentService.js");
    resetPayments();
    const payments = await Promise.all([
      recordPayment({ orderId: "o1", userId: "u1", amount: 1000, currency: "USD", status: "completed", method: "card" }),
      recordPayment({ orderId: "o2", userId: "u1", amount: 2000, currency: "USD", status: "completed", method: "wire" }),
      recordPayment({ orderId: "o3", userId: "u2", amount: 3000, currency: "USD", status: "completed", method: "card" }),
    ]);
    const ids = payments.map((p) => p.id);
    expect(new Set(ids).size).toBe(3); /* all unique */
  });
});
