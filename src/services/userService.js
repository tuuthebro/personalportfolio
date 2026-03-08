/**
 * src/services/userService.js
 *
 * User Service
 * ─────────────
 * Downstream service that manages user profiles.
 * In the API Gateway diagram this corresponds to "user-service".
 *
 * The data store is in-memory for demo/test purposes.
 * Replace `USERS_DB` with a real database adapter in production.
 */

/** @type {Map<string, UserRecord>} */
const USERS_DB = new Map();

/**
 * @typedef {object} UserRecord
 * @property {string}   id
 * @property {string}   name
 * @property {string}   email
 * @property {string}   tier        - "free" | "premium"
 * @property {string}   createdAt   - ISO timestamp
 * @property {string[]} roles
 */

/* ─── Seed data ───────────────────────────────────────────────────────────── */

const SEED_USERS = [
  { id: "u1", name: "Alice Trader",   email: "alice@example.com",   tier: "premium", roles: ["admin", "user"] },
  { id: "u2", name: "Bob Investor",   email: "bob@example.com",     tier: "free",    roles: ["user"] },
  { id: "u3", name: "Carol Analyst",  email: "carol@example.com",   tier: "premium", roles: ["user"] },
];

SEED_USERS.forEach((u) =>
  USERS_DB.set(u.id, { ...u, createdAt: "2025-01-01T00:00:00.000Z" })
);

/* ─── Service functions ────────────────────────────────────────────────────── */

/**
 * Get a list of all users (paginated).
 *
 * @param {object}  [ctx]
 * @param {number}  [ctx.limit=20]
 * @param {number}  [ctx.offset=0]
 * @returns {Promise<{users: UserRecord[], total: number}>}
 */
export async function getUsers({ limit = 20, offset = 0 } = {}) {
  const all = Array.from(USERS_DB.values());
  return {
    users: all.slice(offset, offset + limit),
    total: all.length,
  };
}

/**
 * Get a single user by ID.
 *
 * @param {string} id
 * @returns {Promise<UserRecord|null>}
 */
export async function getUserById(id) {
  return USERS_DB.get(id) ?? null;
}

/**
 * Create or update a user record.
 *
 * @param {UserRecord} user
 * @returns {Promise<UserRecord>}
 */
export async function upsertUser(user) {
  const record = { ...user, createdAt: user.createdAt ?? new Date().toISOString() };
  USERS_DB.set(user.id, record);
  return record;
}

/**
 * Delete a user by ID.
 *
 * @param {string} id
 * @returns {Promise<boolean>} true if deleted
 */
export async function deleteUser(id) {
  return USERS_DB.delete(id);
}

/** Reset to seed data (useful in tests). */
export function resetUsers() {
  USERS_DB.clear();
  SEED_USERS.forEach((u) =>
    USERS_DB.set(u.id, { ...u, createdAt: "2025-01-01T00:00:00.000Z" })
  );
}
