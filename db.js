const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Load .env if present (zero-dependency)
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const eqIdx = trimmed.indexOf("=");
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  "";

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error("Missing SUPABASE_URL or SUPABASE_KEY in environment / .env");
}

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

async function sbFetch(endpoint, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.message || data?.error || `Supabase error (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    neighborhood: row.neighborhood,
    createdAt: Number(row.created_at),
  };
}

function mapQuote(row) {
  return {
    id: row.id,
    shopId: row.shop_id,
    shopName: row.shop_name,
    price: Number(row.price),
    completionDate: row.completion_date,
    pickupWindow: row.pickup_window,
    note: row.note || "",
    accepted: Boolean(row.accepted),
    createdAt: Number(row.created_at),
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
    budget: row.budget || "",
    status: row.status,
    photo: row.photo,
    createdAt: Number(row.created_at),
    quotes,
  };
}

const TURNAROUND_RANK = {
  "Same day (24h)": 1,
  "2–3 days": 2,
  "Within 1 week": 3,
  "Flexible": 4,
};

function offsetDate(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().split("T")[0];
}

// --- Users & Sessions ---
async function findUserByEmail(email) {
  const rows = await sbFetch(`users?email=eq.${encodeURIComponent(email)}&limit=1`);
  return rows?.[0] || null;
}

async function createUser({ name, email, role, neighborhood, password }) {
  const rows = await sbFetch("users", {
    method: "POST",
    body: JSON.stringify({
      id: `user-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      role,
      neighborhood,
      password_hash: hashPassword(password),
      created_at: Date.now(),
    }),
  });
  return mapUser(rows[0]);
}

async function createSession(userId) {
  const token = crypto.randomBytes(24).toString("hex");
  await sbFetch("sessions", {
    method: "POST",
    body: JSON.stringify({ token, user_id: userId, created_at: Date.now() }),
  });
  return token;
}

async function getUserBySession(token) {
  const rows = await sbFetch(`sessions?token=eq.${encodeURIComponent(token)}&select=user_id&limit=1`);
  if (!rows?.[0]) return null;
  const users = await sbFetch(`users?id=eq.${encodeURIComponent(rows[0].user_id)}&limit=1`);
  return mapUser(users?.[0]);
}

async function deleteSession(token) {
  await sbFetch(`sessions?token=eq.${encodeURIComponent(token)}`, { method: "DELETE" });
}

// --- Requests & Quotes ---
async function getRequestById(id) {
  const rows = await sbFetch(`requests?id=eq.${encodeURIComponent(id)}&limit=1`);
  if (!rows?.[0]) return null;
  const quotes = await sbFetch(`quotes?request_id=eq.${encodeURIComponent(id)}&order=created_at.asc`);
  return mapRequest(rows[0], (quotes || []).map(mapQuote));
}

async function listRequests({ category = "All", status = "All", search = "", sort = "newest" } = {}) {
  const [reqRows, quoteRows] = await Promise.all([
    sbFetch("requests?order=created_at.desc"),
    sbFetch("quotes?order=created_at.asc"),
  ]);

  const quotesByReq = new Map();
  for (const q of quoteRows || []) {
    if (!quotesByReq.has(q.request_id)) quotesByReq.set(q.request_id, []);
    quotesByReq.get(q.request_id).push(mapQuote(q));
  }

  const allRequests = (reqRows || []).map((row) => mapRequest(row, quotesByReq.get(row.id) || []));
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

  return {
    requests: filtered,
    stats: {
      total: allRequests.length,
      quotes: (quoteRows || []).length,
      ready: allRequests.filter((r) => r.status === "Ready for Pickup").length,
    },
  };
}

async function createRequest({ ownerId, title, category, description, turnaround, neighborhood, customer, budget, photo }) {
  const id = `req-${crypto.randomUUID().slice(0, 8)}`;
  const rows = await sbFetch("requests", {
    method: "POST",
    body: JSON.stringify({
      id,
      owner_id: ownerId,
      title,
      category,
      description,
      turnaround,
      neighborhood,
      customer,
      budget: budget || "",
      status: "Pending",
      photo: photo || null,
      created_at: Date.now(),
    }),
  });
  return mapRequest(rows[0], []);
}

async function updateRequestStatus(id, status) {
  const rows = await sbFetch(`requests?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
  if (!rows?.[0]) return null;
  return getRequestById(id);
}

async function deleteRequest(id) {
  await sbFetch(`requests?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
}

async function addQuote({ requestId, shopId, shopName, price, completionDate, pickupWindow, note }) {
  const req = await getRequestById(requestId);
  if (!req) return null;
  const id = `q-${crypto.randomUUID().slice(0, 8)}`;
  await sbFetch("quotes", {
    method: "POST",
    body: JSON.stringify({
      id,
      request_id: requestId,
      shop_id: shopId,
      shop_name: shopName,
      price,
      completion_date: completionDate,
      pickup_window: pickupWindow,
      note: note || "",
      accepted: false,
      created_at: Date.now(),
    }),
  });
  if (req.status === "Pending") {
    await sbFetch(`requests?id=eq.${encodeURIComponent(requestId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Quoted" }),
    });
  }
  const updated = await getRequestById(requestId);
  return { request: updated, quote: updated.quotes.find((q) => q.id === id) };
}

async function acceptQuote(requestId, quoteId) {
  const found = await sbFetch(`quotes?id=eq.${encodeURIComponent(quoteId)}&request_id=eq.${encodeURIComponent(requestId)}&limit=1`);
  if (!found?.[0]) return null;
  await sbFetch(`quotes?request_id=eq.${encodeURIComponent(requestId)}`, {
    method: "PATCH",
    body: JSON.stringify({ accepted: false }),
  });
  await sbFetch(`quotes?id=eq.${encodeURIComponent(quoteId)}`, {
    method: "PATCH",
    body: JSON.stringify({ accepted: true }),
  });
  await sbFetch(`requests?id=eq.${encodeURIComponent(requestId)}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "In Progress" }),
  });
  return getRequestById(requestId);
}

async function resetSampleData() {
  const now = Date.now();
  await sbFetch("quotes?id=neq.__none__", { method: "DELETE" });
  await sbFetch("requests?id=neq.__none__", { method: "DELETE" });

  await sbFetch("requests", {
    method: "POST",
    body: JSON.stringify([
      {
        id: "req-101", owner_id: null, title: "Wool overcoat sleeve lining tear", category: "Clothing",
        description: "Torn about 4 inches inside the left sleeve near the shoulder seam. Dark navy wool coat; would love a clean invisible mend or partial satin lining patch.",
        turnaround: "2–3 days", neighborhood: "Maplewood Ave", customer: "Clara Bennett", budget: "$30–$45",
        status: "Quoted", photo: null, created_at: now - 1000 * 60 * 60 * 5,
      },
      {
        id: "req-102", owner_id: null, title: "Goodyear-welt boot heel replacement", category: "Shoes",
        description: "Left leather heel cap is worn down close to the wooden stack. Right side still has a little life, so I'd like both tops replaced with rubber lugs.",
        turnaround: "Within 1 week", neighborhood: "Cedar Street", customer: "Marcus Hale", budget: "$45–$60",
        status: "Ready for Pickup", photo: null, created_at: now - 1000 * 60 * 60 * 14,
      },
      {
        id: "req-103", owner_id: null, title: "Vintage brass table lamp rewiring", category: "Electronics",
        description: "Cloth-wrapped cord is frayed near the base plug and the rotary switch flickers. Hoping to replace with a warm braided linen cord and safe polarized plug.",
        turnaround: "Flexible", neighborhood: "Linden Park", customer: "Nadia Okafor", budget: "$50–$75",
        status: "Pending", photo: null, created_at: now - 1000 * 60 * 60 * 2,
      },
      {
        id: "req-104", owner_id: null, title: "Crossbody tote strap clasp snapped", category: "Bags",
        description: "The antique brass swivel clasp on my everyday saddle-brown leather tote broke. Need a sturdy matching replacement riveted securely to the strap.",
        turnaround: "Same day (24h)", neighborhood: "Oakridge Blvd", customer: "Devon Park", budget: "$25–$35",
        status: "In Progress", photo: null, created_at: now - 1000 * 60 * 60 * 9,
      },
    ]),
  });

  await sbFetch("quotes", {
    method: "POST",
    body: JSON.stringify([
      {
        id: "q-201", request_id: "req-101", shop_id: null, shop_name: "Alder & Thread Tailors",
        price: 38, completion_date: offsetDate(2), pickup_window: "Thu–Sat, 10am–6pm",
        note: "Includes matching navy Bemberg lining patch and pressing.", accepted: false, created_at: now - 1000 * 60 * 60 * 3,
      },
      {
        id: "q-202", request_id: "req-101", shop_id: null, shop_name: "Oakridge Seamstress",
        price: 42, completion_date: offsetDate(1), pickup_window: "Wed–Fri, 11am–5:30pm",
        note: "Can fit you in for express turnaround tomorrow afternoon.", accepted: false, created_at: now - 1000 * 60 * 60 * 2,
      },
      {
        id: "q-203", request_id: "req-102", shop_id: null, shop_name: "Cobbler's Bench",
        price: 48, completion_date: offsetDate(0), pickup_window: "Today until 6:30pm · Sat 9am–3pm",
        note: "Vibram heel caps fitted, conditioned leather, and polished.", accepted: true, created_at: now - 1000 * 60 * 60 * 10,
      },
      {
        id: "q-204", request_id: "req-104", shop_id: null, shop_name: "Marrow Leatherworks",
        price: 28, completion_date: offsetDate(1), pickup_window: "Tomorrow, 1pm–5pm",
        note: "Have solid brass swivel clasps in stock and will hand-stitch the tab.", accepted: true, created_at: now - 1000 * 60 * 60 * 6,
      },
    ]),
  });
}

async function getHealth() {
  const [reqRows, quoteRows] = await Promise.all([
    sbFetch("requests?select=id"),
    sbFetch("quotes?select=id"),
  ]);
  return {
    status: "ok",
    database: "supabase",
    url: SUPABASE_URL,
    counts: {
      requests: (reqRows || []).length,
      quotes: (quoteRows || []).length,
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
