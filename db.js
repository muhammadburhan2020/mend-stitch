const { DatabaseSync } = require("node:sqlite");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "mend_and_stitch.db");

fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_FILE);
db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");

// Password hashing helpers (scrypt + per-user random salt)
function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const keyBuf = Buffer.from(keyHex, "hex");
  const derived = crypto.scryptSync(String(password), salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

function offsetDate(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().split("T")[0];
}

// Initialize relational schema
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('customer', 'shop')),
      neighborhood TEXT NOT NULL DEFAULT 'Maplewood',
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS requests (
      id TEXT PRIMARY KEY,
      owner_id TEXT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      turnaround TEXT NOT NULL,
      neighborhood TEXT NOT NULL,
      customer TEXT NOT NULL,
      budget TEXT DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('Pending', 'Quoted', 'In Progress', 'Ready for Pickup')),
      photo TEXT,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      shop_id TEXT,
      shop_name TEXT NOT NULL,
      price REAL NOT NULL,
      completion_date TEXT NOT NULL,
      pickup_window TEXT NOT NULL,
      note TEXT DEFAULT '',
      accepted INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (request_id) REFERENCES requests(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_requests_category ON requests(category);
    CREATE INDEX IF NOT EXISTS idx_requests_status ON requests(status);
    CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_quotes_request_id ON quotes(request_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
  `);
}

function seedUsers() {
  const count = db.prepare("SELECT COUNT(*) AS c FROM users").get().c;
  if (count > 0) return;

  const now = Date.now();
  const insert = db.prepare(`
    INSERT INTO users (id, name, email, role, neighborhood, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insert.run("user-clara", "Clara Bennett", "clara@example.com", "customer", "Maplewood Ave", hashPassword("demo123"), now - 1000 * 60 * 60 * 72);
  insert.run("user-alder", "Alder & Thread Tailors", "alder@example.com", "shop", "Maplewood Ave", hashPassword("demo123"), now - 1000 * 60 * 60 * 72);
  insert.run("user-cobbler", "Cobbler's Bench", "cobbler@example.com", "shop", "Cedar Street", hashPassword("demo123"), now - 1000 * 60 * 60 * 72);
}

function seedRequests() {
  const count = db.prepare("SELECT COUNT(*) AS c FROM requests").get().c;
  if (count > 0) return;

  const now = Date.now();
  const insertReq = db.prepare(`
    INSERT INTO requests (id, owner_id, title, category, description, turnaround, neighborhood, customer, budget, status, photo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertQuote = db.prepare(`
    INSERT INTO quotes (id, request_id, shop_id, shop_name, price, completion_date, pickup_window, note, accepted, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertReq.run(
    "req-101", "user-clara", "Wool overcoat sleeve lining tear", "Clothing",
    "Torn about 4 inches inside the left sleeve near the shoulder seam. Dark navy wool coat; would love a clean invisible mend or partial satin lining patch.",
    "2–3 days", "Maplewood Ave", "Clara Bennett", "$30–$45", "Quoted", null, now - 1000 * 60 * 60 * 5
  );
  insertQuote.run(
    "q-201", "req-101", "user-alder", "Alder & Thread Tailors", 38, offsetDate(2),
    "Thu–Sat, 10am–6pm", "Includes matching navy Bemberg lining patch and pressing.", 0, now - 1000 * 60 * 60 * 3
  );
  insertQuote.run(
    "q-202", "req-101", "user-oakridge", "Oakridge Seamstress", 42, offsetDate(1),
    "Wed–Fri, 11am–5:30pm", "Can fit you in for express turnaround tomorrow afternoon.", 0, now - 1000 * 60 * 60 * 2
  );

  insertReq.run(
    "req-102", "user-clara", "Goodyear-welt boot heel replacement", "Shoes",
    "Left leather heel cap is worn down close to the wooden stack. Right side still has a little life, so I'd like both tops replaced with rubber lugs.",
    "Within 1 week", "Cedar Street", "Marcus Hale", "$45–$60", "Ready for Pickup", null, now - 1000 * 60 * 60 * 14
  );
  insertQuote.run(
    "q-203", "req-102", "user-cobbler", "Cobbler's Bench", 48, offsetDate(0),
    "Today until 6:30pm · Sat 9am–3pm", "Vibram heel caps fitted, conditioned leather, and polished.", 1, now - 1000 * 60 * 60 * 10
  );

  insertReq.run(
    "req-103", "user-clara", "Vintage brass table lamp rewiring", "Electronics",
    "Cloth-wrapped cord is frayed near the base plug and the rotary switch flickers. Hoping to replace with a warm braided linen cord and safe polarized plug.",
    "Flexible", "Linden Park", "Nadia Okafor", "$50–$75", "Pending", null, now - 1000 * 60 * 60 * 2
  );

  insertReq.run(
    "req-104", "user-clara", "Crossbody tote strap clasp snapped", "Bags",
    "The antique brass swivel clasp on my everyday saddle-brown leather tote broke. Need a sturdy matching replacement riveted securely to the strap.",
    "Same day (24h)", "Oakridge Blvd", "Devon Park", "$25–$35", "In Progress", null, now - 1000 * 60 * 60 * 9
  );
  insertQuote.run(
    "q-204", "req-104", "user-marrow", "Marrow Leatherworks", 28, offsetDate(1),
    "Tomorrow, 1pm–5pm", "Have solid brass swivel clasps in stock and will hand-stitch the tab.", 1, now - 1000 * 60 * 60 * 6
  );
}

initSchema();
seedUsers();
seedRequests();

// Data mappers (snake_case DB rows -> camelCase API JSON)
function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    neighborhood: row.neighborhood,
    createdAt: row.created_at,
  };
}

function mapQuote(row) {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    price: row.price,
    completionDate: row.completion_date,
    pickupWindow: row.pickup_window,
    note: row.note,
    accepted: Boolean(row.accepted),
    createdAt: row.created_at,
  };
}

function mapRequest(row, quotes = []) {
  return {
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    category: row.category,
    description: row.description,
    turnaround: row.turnaround,
    neighborhood: row.neighborhood,
    customer: row.customer,
    budget: row.budget,
    status: row.status,
    photo: row.photo,
    createdAt: row.created_at,
    quotes,
  };
}

// --- Public API ---
const TURNAROUND_RANK = {
  "Same day (24h)": 1,
  "2–3 days": 2,
  "Within 1 week": 3,
  "Flexible": 4,
};

function findUserByEmail(email) {
  return db.prepare("SELECT * FROM users WHERE email = ?").get(email);
}

function createUser({ name, email, role, neighborhood, password }) {
  const id = `user-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO users (id, name, email, role, neighborhood, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, name, email, role, neighborhood, hashPassword(password), now);
  return mapUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

function createSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, userId, Date.now());
  return token;
}

function getUserBySession(token) {
  const row = db.prepare(`
    SELECT u.* FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  return mapUser(row);
}

function deleteSession(token) {
  db.prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

function getRequestById(id) {
  const row = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
  if (!row) return null;
  const quotes = db.prepare("SELECT * FROM quotes WHERE request_id = ? ORDER BY created_at ASC").all(id).map(mapQuote);
  return mapRequest(row, quotes);
}

function listRequests({ category = "All", status = "All", search = "", sort = "newest" } = {}) {
  const allRows = db.prepare("SELECT * FROM requests ORDER BY created_at DESC").all();
  const allQuotes = db.prepare("SELECT * FROM quotes ORDER BY created_at ASC").all();
  const quotesByReq = new Map();
  for (const q of allQuotes) {
    if (!quotesByReq.has(q.request_id)) quotesByReq.set(q.request_id, []);
    quotesByReq.get(q.request_id).push(mapQuote(q));
  }

  const allRequests = allRows.map((row) => mapRequest(row, quotesByReq.get(row.id) || []));
  const q = search.trim().toLowerCase();

  const filtered = allRequests
    .filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (status !== "All" && item.status !== status) return false;
      if (!q) return true;
      const inQuotes = item.quotes.some(
        (qt) => qt.shopName.toLowerCase().includes(q) || (qt.note || "").toLowerCase().includes(q)
      );
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.neighborhood.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        inQuotes
      );
    })
    .sort((a, b) => {
      if (sort === "urgent") return (TURNAROUND_RANK[a.turnaround] || 9) - (TURNAROUND_RANK[b.turnaround] || 9);
      if (sort === "quotes") return b.quotes.length - a.quotes.length;
      return b.createdAt - a.createdAt;
    });

  const stats = {
    total: allRequests.length,
    quotes: allQuotes.length,
    ready: allRequests.filter((r) => r.status === "Ready for Pickup").length,
  };

  return { requests: filtered, stats };
}

function createRequest({ ownerId, title, category, description, turnaround, neighborhood, customer, budget, photo }) {
  const id = `req-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO requests (id, owner_id, title, category, description, turnaround, neighborhood, customer, budget, status, photo, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)
  `).run(id, ownerId, title, category, description, turnaround, neighborhood, customer, budget, photo, now);
  return getRequestById(id);
}

function updateRequestStatus(id, status) {
  const result = db.prepare("UPDATE requests SET status = ? WHERE id = ?").run(status, id);
  if (result.changes === 0) return null;
  return getRequestById(id);
}

function deleteRequest(id) {
  db.prepare("DELETE FROM requests WHERE id = ?").run(id);
}

function addQuote({ requestId, shopId, shopName, price, completionDate, pickupWindow, note }) {
  const req = getRequestById(requestId);
  if (!req) return null;
  const id = `q-${crypto.randomUUID().slice(0, 8)}`;
  const now = Date.now();
  db.prepare(`
    INSERT INTO quotes (id, request_id, shop_id, shop_name, price, completion_date, pickup_window, note, accepted, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
  `).run(id, requestId, shopId, shopName, price, completionDate, pickupWindow, note, now);

  if (req.status === "Pending") {
    db.prepare("UPDATE requests SET status = 'Quoted' WHERE id = ?").run(requestId);
  }
  const updated = getRequestById(requestId);
  return { request: updated, quote: updated.quotes.find((q) => q.id === id) };
}

function acceptQuote(requestId, quoteId) {
  const quoteRow = db.prepare("SELECT * FROM quotes WHERE id = ? AND request_id = ?").get(quoteId, requestId);
  if (!quoteRow) return null;
  db.prepare("UPDATE quotes SET accepted = 0 WHERE request_id = ?").run(requestId);
  db.prepare("UPDATE quotes SET accepted = 1 WHERE id = ?").run(quoteId);
  db.prepare("UPDATE requests SET status = 'In Progress' WHERE id = ?").run(requestId);
  return getRequestById(requestId);
}

function resetSampleData() {
  db.exec("DELETE FROM quotes; DELETE FROM requests;");
  seedUsers();
  seedRequests();
}

function getHealth() {
  return {
    status: "ok",
    database: "sqlite",
    file: path.relative(__dirname, DB_FILE),
    counts: {
      users: db.prepare("SELECT COUNT(*) AS c FROM users").get().c,
      sessions: db.prepare("SELECT COUNT(*) AS c FROM sessions").get().c,
      requests: db.prepare("SELECT COUNT(*) AS c FROM requests").get().c,
      quotes: db.prepare("SELECT COUNT(*) AS c FROM quotes").get().c,
    },
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  findUserByEmail,
  createUser,
  createSession,
  getUserBySession,
  deleteSession,
  getRequestById,
  listRequests,
  createRequest,
  updateRequestStatus,
  deleteRequest,
  addQuote,
  acceptQuote,
  resetSampleData,
  getHealth,
};
