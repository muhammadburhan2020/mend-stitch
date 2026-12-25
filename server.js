const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const store = require("./db");

const PORT = process.env.PORT || 3000;
const ROOT_DIR = __dirname;
const UPLOADS_DIR = path.join(ROOT_DIR, "uploads");
const STATUS_STEPS = ["Pending", "Quoted", "In Progress", "Ready for Pickup"];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req, limitBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf-8")));
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

async function getAuthUser(req) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  return store.getUserBySession(authHeader.slice(7).trim());
}

function savePhotoDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const filename = `${crypto.randomUUID()}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), Buffer.from(match[2], "base64"));
  return `/uploads/${filename}`;
}

async function handleApi(req, res, pathname, searchParams) {
  if (pathname === "/api/health" && req.method === "GET") {
    return sendJson(res, 200, await store.getHealth());
  }

  if (pathname === "/api/auth/register" && req.method === "POST") {
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const role = body.role === "shop" ? "shop" : "customer";
    const neighborhood = String(body.neighborhood || "Maplewood").trim();

    if (!name || !email || password.length < 4) {
      return sendJson(res, 400, { error: "Name, email, and password (4+ chars) are required." });
    }
    if (await store.findUserByEmail(email)) {
      return sendJson(res, 409, { error: "An account with this email already exists." });
    }

    const user = await store.createUser({ name, email, role, neighborhood, password });
    const token = await store.createSession(user.id);
    return sendJson(res, 201, { token, user });
  }

  if (pathname === "/api/auth/login" && req.method === "POST") {
    const body = await readBody(req);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const row = await store.findUserByEmail(email);
    if (!row || !store.verifyPassword(password, row.password_hash)) {
      return sendJson(res, 401, { error: "Invalid email or password." });
    }
    const token = await store.createSession(row.id);
    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      neighborhood: row.neighborhood,
      createdAt: Number(row.created_at),
    };
    return sendJson(res, 200, { token, user });
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    const authHeader = req.headers.authorization || "";
    if (authHeader.startsWith("Bearer ")) {
      await store.deleteSession(authHeader.slice(7).trim());
    }
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/auth/me" && req.method === "GET") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Not authenticated" });
    return sendJson(res, 200, { user });
  }

  if (pathname === "/api/requests" && req.method === "GET") {
    const data = await store.listRequests({
      category: searchParams.get("category") || "All",
      status: searchParams.get("status") || "All",
      search: searchParams.get("search") || "",
      sort: searchParams.get("sort") || "newest",
    });
    return sendJson(res, 200, data);
  }

  if (pathname === "/api/requests" && req.method === "POST") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Please sign in to post a repair request." });

    const body = await readBody(req);
    const title = String(body.title || "").trim();
    const category = String(body.category || "Clothing").trim();
    const description = String(body.description || "").trim();
    const turnaround = String(body.turnaround || "2–3 days").trim();
    const neighborhood = String(body.neighborhood || user.neighborhood || "").trim();
    const customer = String(body.customer || user.name).trim();
    const budget = String(body.budget || "").trim();

    if (!title || !description || !neighborhood) {
      return sendJson(res, 400, { error: "Title, description, and neighborhood are required." });
    }

    const photo = savePhotoDataUrl(body.photo);
    const request = await store.createRequest({
      ownerId: user.id,
      title,
      category,
      description,
      turnaround,
      neighborhood,
      customer,
      budget,
      photo,
    });
    return sendJson(res, 201, { request });
  }

  const statusMatch = pathname.match(/^\/api\/requests\/([^/]+)\/status$/);
  if (statusMatch && req.method === "PATCH") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Please sign in to update status." });

    const body = await readBody(req);
    if (!STATUS_STEPS.includes(body.status)) {
      return sendJson(res, 400, { error: "Invalid status value." });
    }
    const updated = await store.updateRequestStatus(statusMatch[1], body.status);
    if (!updated) return sendJson(res, 404, { error: "Request not found." });
    return sendJson(res, 200, { request: updated });
  }

  const quoteMatch = pathname.match(/^\/api\/requests\/([^/]+)\/quotes$/);
  if (quoteMatch && req.method === "POST") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Please sign in as a local shop to reply with a quote." });
    if (user.role !== "shop") {
      return sendJson(res, 403, { error: "Only local shop accounts can submit price quotes." });
    }

    const body = await readBody(req);
    const shopName = String(body.shopName || user.name).trim();
    const price = Number(body.price);
    const completionDate = String(body.completionDate || "").trim();
    const pickupWindow = String(body.pickupWindow || "").trim();
    const note = String(body.note || "").trim();

    if (!shopName || !Number.isFinite(price) || price <= 0 || !completionDate || !pickupWindow) {
      return sendJson(res, 400, { error: "Shop name, valid price, completion date, and pickup window are required." });
    }

    const result = await store.addQuote({
      requestId: quoteMatch[1],
      shopId: user.id,
      shopName,
      price,
      completionDate,
      pickupWindow,
      note,
    });
    if (!result) return sendJson(res, 404, { error: "Request not found." });
    return sendJson(res, 201, result);
  }

  const acceptMatch = pathname.match(/^\/api\/requests\/([^/]+)\/quotes\/([^/]+)\/accept$/);
  if (acceptMatch && req.method === "POST") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Please sign in to accept a quote." });

    const updated = await store.acceptQuote(acceptMatch[1], acceptMatch[2]);
    if (!updated) return sendJson(res, 404, { error: "Request or quote not found." });
    return sendJson(res, 200, { request: updated });
  }

  const deleteMatch = pathname.match(/^\/api\/requests\/([^/]+)$/);
  if (deleteMatch && req.method === "DELETE") {
    const user = await getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: "Please sign in." });
    const existing = await store.getRequestById(deleteMatch[1]);
    if (!existing) return sendJson(res, 404, { error: "Request not found." });
    if (existing.ownerId !== user.id) {
      return sendJson(res, 403, { error: "Only the request owner can delete it." });
    }
    await store.deleteRequest(deleteMatch[1]);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/reset" && req.method === "POST") {
    await store.resetSampleData();
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: "API route not found" });
}

function serveStatic(req, res, pathname) {
  let filePath = pathname === "/" ? "/index.html" : pathname;
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT_DIR, safePath);

  if (!fullPath.startsWith(ROOT_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (urlObj.pathname.startsWith("/api/")) {
      await handleApi(req, res, urlObj.pathname, urlObj.searchParams);
    } else {
      serveStatic(req, res, urlObj.pathname);
    }
  } catch (err) {
    console.error("Server error:", err);
    sendJson(res, 500, { error: err.message || "Internal server error" });
  }
});

server.listen(PORT, () => {
  console.log(`Mend & Stitch server running at http://localhost:${PORT} (Supabase)`);
});
