const TOKEN_KEY = "mend_and_stitch_token_v1";
const STATUS_STEPS = ["Pending", "Quoted", "In Progress", "Ready for Pickup"];

function makeIllustration(bg, accent, label, iconSvg) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
      <rect width="240" height="240" fill="${bg}"/>
      <circle cx="120" cy="112" r="64" fill="rgba(255,253,249,0.55)" stroke="${accent}" stroke-width="1.5" stroke-dasharray="4 4"/>
      <g transform="translate(80,72)" stroke="${accent}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${iconSvg}
      </g>
      <text x="120" y="206" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#2a241f" opacity="0.72">${label}</text>
    </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const CATEGORY_ART = {
  Clothing: makeIllustration(
    "#EDE4D6",
    "#8E4A32",
    "Garment",
    `<path d="M24 12 L40 22 L56 12 L72 28 L60 38 L54 32 L54 70 L26 70 L26 32 L20 38 L8 28 Z"/><path d="M32 20 L40 34 L48 20"/>`
  ),
  Shoes: makeIllustration(
    "#E5E0D5",
    "#5E4A38",
    "Footwear",
    `<path d="M12 56 C12 42 18 28 24 22 L38 22 C40 36 52 44 68 48 C72 50 72 58 66 60 L14 60 C10 60 10 58 12 56 Z"/><path d="M14 54 L68 54"/><path d="M30 30 L42 30 M32 38 L46 38"/>`
  ),
  Bags: makeIllustration(
    "#ECE0D4",
    "#9E5B32",
    "Leather Bag",
    `<rect x="14" y="28" width="52" height="40" rx="6"/><path d="M28 28 V20 C28 13 52 13 52 20 V28"/><path d="M14 42 H66"/><circle cx="40" cy="48" r="3"/>`
  ),
  Electronics: makeIllustration(
    "#DFE6E2",
    "#3F5E4B",
    "Small Appliance",
    `<rect x="20" y="18" width="40" height="46" rx="5"/><circle cx="40" cy="36" r="9"/><path d="M30 56 H50"/><path d="M34 64 V72 M46 64 V72"/>`
  ),
  "Home Goods": makeIllustration(
    "#EAE3DA",
    "#7A5D3B",
    "Home Piece",
    `<path d="M22 18 H58 L64 40 H16 Z"/><path d="M40 40 V64"/><path d="M26 64 H54"/>`
  ),
};

// State
const state = {
  token: localStorage.getItem(TOKEN_KEY) || null,
  user: null,
  requests: [],
  stats: { total: 0, quotes: 0, ready: 0 },
  category: "All",
  statusFilter: "All",
  search: "",
  sort: "newest",
  uploadedPhotoData: null,
  authMode: "login",
};

// API Helper
async function apiFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// Utilities
function offsetDate(daysFromToday) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().split("T")[0];
}

function formatReadableDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

function timeAgo(timestamp) {
  const mins = Math.max(1, Math.floor((Date.now() - timestamp) / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function statusClass(status) {
  switch (status) {
    case "Pending": return "status-pending";
    case "Quoted": return "status-quoted";
    case "In Progress": return "status-in-progress";
    case "Ready for Pickup": return "status-ready";
    default: return "status-pending";
  }
}

// DOM Elements
const requestFeed = document.getElementById("requestFeed");
const emptyState = document.getElementById("emptyState");
const feedCount = document.getElementById("feedCount");
const statTotal = document.getElementById("statTotal");
const statQuotes = document.getElementById("statQuotes");
const statReady = document.getElementById("statReady");

const authControls = document.getElementById("authControls");
const userChip = document.getElementById("userChip");
const userRoleBadge = document.getElementById("userRoleBadge");
const userNameDisplay = document.getElementById("userNameDisplay");

const postModal = document.getElementById("postModal");
const postForm = document.getElementById("postForm");
const dropzone = document.getElementById("dropzone");
const photoInput = document.getElementById("photoInput");
const dropzonePrompt = document.getElementById("dropzonePrompt");
const photoPreviewWrap = document.getElementById("photoPreviewWrap");
const photoPreview = document.getElementById("photoPreview");

const quoteModal = document.getElementById("quoteModal");
const quoteForm = document.getElementById("quoteForm");
const quoteRequestId = document.getElementById("quoteRequestId");
const quoteTargetLabel = document.getElementById("quoteTargetLabel");

const authModal = document.getElementById("authModal");
const authForm = document.getElementById("authForm");
const registerFields = document.getElementById("registerFields");
const authError = document.getElementById("authError");
const authSubmitBtn = document.getElementById("authSubmitBtn");

const toastEl = document.getElementById("toast");
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3200);
}

// Auth UI
function renderAuth() {
  if (state.user) {
    authControls.classList.add("hidden");
    userChip.classList.remove("hidden");
    userRoleBadge.textContent = state.user.role === "shop" ? "Local Shop" : "Customer";
    userNameDisplay.textContent = state.user.name;
  } else {
    authControls.classList.remove("hidden");
    userChip.classList.add("hidden");
  }
}

function openAuthModal(message) {
  authError.classList.add("hidden");
  if (message) {
    authError.textContent = message;
    authError.classList.remove("hidden");
  }
  authModal.classList.remove("hidden");
}

function closeAuthModal() {
  authModal.classList.add("hidden");
  authForm.reset();
  authError.classList.add("hidden");
}

async function restoreSession() {
  if (!state.token) {
    renderAuth();
    return;
  }
  try {
    const data = await apiFetch("/api/auth/me");
    state.user = data.user;
  } catch {
    state.token = null;
    state.user = null;
    localStorage.removeItem(TOKEN_KEY);
  }
  renderAuth();
}

// Load & Render Feed from Server
async function loadFeed() {
  const params = new URLSearchParams({
    category: state.category,
    status: state.statusFilter,
    search: state.search,
    sort: state.sort,
  });
  try {
    const data = await apiFetch(`/api/requests?${params.toString()}`);
    state.requests = data.requests || [];
    state.stats = data.stats || { total: 0, quotes: 0, ready: 0 };
    render();
  } catch (err) {
    showToast(`Could not load feed: ${err.message}`);
  }
}

function render() {
  statTotal.textContent = state.stats.total;
  statQuotes.textContent = state.stats.quotes;
  statReady.textContent = state.stats.ready;
  feedCount.textContent = `Showing ${state.requests.length} ${state.requests.length === 1 ? "request" : "requests"}`;

  if (state.requests.length === 0) {
    requestFeed.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }
  emptyState.classList.add("hidden");
  requestFeed.innerHTML = state.requests.map(renderCard).join("");
}

function renderCard(req) {
  const currentIdx = STATUS_STEPS.indexOf(req.status);
  const photoSrc = req.photo || CATEGORY_ART[req.category] || CATEGORY_ART.Clothing;

  const trackerHtml = STATUS_STEPS.map((step, idx) => {
    const cls = idx < currentIdx ? "done" : idx === currentIdx ? "current" : "";
    return `
      <button type="button" class="tracker-step ${cls}" data-action="set-status" data-id="${req.id}" data-status="${step}" title="Set status to ${step}">
        <span class="tracker-dot"></span>
        <span class="tracker-step-name">${step}</span>
      </button>`;
  }).join("");

  const quotesHtml =
    req.quotes.length === 0
      ? `<p class="no-quotes">No shop quotes yet. Nearby workshops are reviewing this item.</p>`
      : `<div class="quote-list">
          ${req.quotes
            .map(
              (qt) => `
            <div class="quote-item ${qt.accepted ? "accepted" : ""}">
              <div class="quote-top">
                <span class="quote-shop">${escapeHtml(qt.shopName)}</span>
                <span class="quote-price">$${escapeHtml(qt.price)}</span>
              </div>
              <div class="quote-details">
                <span>Est. ready: <strong>${formatReadableDate(qt.completionDate)}</strong></span>
                <span>Pickup: <strong>${escapeHtml(qt.pickupWindow)}</strong></span>
              </div>
              ${qt.note ? `<p class="quote-note">“${escapeHtml(qt.note)}”</p>` : ""}
              <div class="quote-actions">
                ${
                  qt.accepted
                    ? `<span class="accepted-badge">✓ Accepted quote</span>`
                    : `<button type="button" class="btn btn-sm btn-sage" data-action="accept-quote" data-id="${req.id}" data-quote-id="${qt.id}">Accept Quote</button>`
                }
              </div>
            </div>`
            )
            .join("")}
        </div>`;

  const nextStatus = currentIdx < STATUS_STEPS.length - 1 ? STATUS_STEPS[currentIdx + 1] : null;
  const replyBtnClass = state.user?.role === "shop" ? "btn btn-sm btn-primary" : "btn btn-sm btn-secondary";

  return `
    <article class="request-card">
      <div class="card-top">
        <div class="card-media">
          <img src="${photoSrc}" alt="${escapeHtml(req.title)}" loading="lazy" />
          <span class="category-badge">${escapeHtml(req.category)}</span>
        </div>

        <div class="card-summary">
          <div class="card-meta-row">
            <span class="status-pill ${statusClass(req.status)}">${escapeHtml(req.status)}</span>
            <span class="turnaround-tag">Target: ${escapeHtml(req.turnaround)}</span>
          </div>
          <h4 class="card-title">${escapeHtml(req.title)}</h4>
          <p class="card-desc">${escapeHtml(req.description)}</p>
          <div class="card-footer-meta">
            <span>${escapeHtml(req.customer)} · ${escapeHtml(req.neighborhood)}</span>
            ${req.budget ? `<span>Budget: ${escapeHtml(req.budget)}</span>` : ""}
            <span>${timeAgo(req.createdAt)}</span>
          </div>
        </div>
      </div>

      <div class="tracker">
        <div class="tracker-head">
          <span class="tracker-label">Status Tracker</span>
          ${
            nextStatus
              ? `<button type="button" class="text-link" data-action="set-status" data-id="${req.id}" data-status="${nextStatus}">Move to "${nextStatus}" →</button>`
              : `<span class="accepted-badge">✓ Ready for pickup</span>`
          }
        </div>
        <div class="tracker-steps" role="group" aria-label="Status steps for ${escapeHtml(req.title)}">
          ${trackerHtml}
        </div>
      </div>

      <div class="quotes-section">
        <div class="quotes-header">
          <span class="quotes-title">${req.quotes.length} ${req.quotes.length === 1 ? "Shop Quote" : "Shop Quotes"}</span>
          <button type="button" class="${replyBtnClass}" data-action="open-quote" data-id="${req.id}">
            + Reply with Quote
          </button>
        </div>
        ${quotesHtml}
      </div>
    </article>
  `;
}

// Event Listeners
document.getElementById("openAuthModalBtn").addEventListener("click", () => openAuthModal());
document.getElementById("closeAuthModalBtn").addEventListener("click", closeAuthModal);
document.getElementById("cancelAuthBtn").addEventListener("click", closeAuthModal);
authModal.addEventListener("click", (e) => {
  if (e.target === authModal) closeAuthModal();
});

document.querySelectorAll(".auth-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".auth-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    state.authMode = tab.dataset.authTab;
    const isReg = state.authMode === "register";
    registerFields.classList.toggle("hidden", !isReg);
    authSubmitBtn.textContent = isReg ? "Create Account" : "Sign In";
    authError.classList.add("hidden");
  });
});

document.querySelectorAll("[data-demo-email]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    try {
      const data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: btn.dataset.demoEmail, password: "demo123" }),
      });
      state.token = data.token;
      state.user = data.user;
      localStorage.setItem(TOKEN_KEY, data.token);
      renderAuth();
      closeAuthModal();
      render();
      showToast(`Signed in as ${data.user.name} (${data.user.role}).`);
    } catch (err) {
      authError.textContent = err.message;
      authError.classList.remove("hidden");
    }
  });
});

authForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.classList.add("hidden");
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;

  try {
    let data;
    if (state.authMode === "register") {
      data = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("authName").value.trim(),
          role: document.getElementById("authRole").value,
          neighborhood: document.getElementById("authNeighborhood").value.trim(),
          email,
          password,
        }),
      });
    } else {
      data = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
    }
    state.token = data.token;
    state.user = data.user;
    localStorage.setItem(TOKEN_KEY, data.token);
    renderAuth();
    closeAuthModal();
    render();
    showToast(`Welcome, ${data.user.name}!`);
  } catch (err) {
    authError.textContent = err.message;
    authError.classList.remove("hidden");
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch {}
  state.token = null;
  state.user = null;
  localStorage.removeItem(TOKEN_KEY);
  renderAuth();
  render();
  showToast("Signed out.");
});

// Filters
document.getElementById("categoryChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll("#categoryChips .chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  state.category = chip.dataset.category;
  loadFeed();
});

let searchTimer = null;
document.getElementById("searchInput").addEventListener("input", (e) => {
  state.search = e.target.value;
  clearTimeout(searchTimer);
  searchTimer = setTimeout(loadFeed, 180);
});

document.getElementById("statusFilter").addEventListener("change", (e) => {
  state.statusFilter = e.target.value;
  loadFeed();
});

document.getElementById("sortSelect").addEventListener("change", (e) => {
  state.sort = e.target.value;
  loadFeed();
});

document.getElementById("resetFiltersBtn").addEventListener("click", () => {
  state.category = "All";
  state.statusFilter = "All";
  state.search = "";
  document.getElementById("searchInput").value = "";
  document.getElementById("statusFilter").value = "All";
  document.querySelectorAll("#categoryChips .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.category === "All");
  });
  loadFeed();
});

document.getElementById("resetDemoBtn").addEventListener("click", async () => {
  await apiFetch("/api/reset", { method: "POST" });
  await loadFeed();
  showToast("Sample neighborhood requests restored on the server.");
});

// Feed Actions
requestFeed.addEventListener("click", async (e) => {
  const actionBtn = e.target.closest("[data-action]");
  if (!actionBtn) return;

  const { action, id } = actionBtn.dataset;
  const req = state.requests.find((r) => r.id === id);
  if (!req) return;

  if (!state.user) {
    openAuthModal("Please sign in to perform this action.");
    return;
  }

  if (action === "set-status") {
    try {
      await apiFetch(`/api/requests/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: actionBtn.dataset.status }),
      });
      await loadFeed();
      showToast(`Status updated to "${actionBtn.dataset.status}".`);
    } catch (err) {
      showToast(err.message);
    }
  }

  if (action === "accept-quote") {
    try {
      await apiFetch(`/api/requests/${id}/quotes/${actionBtn.dataset.quoteId}/accept`, {
        method: "POST",
      });
      await loadFeed();
      showToast("Quote accepted! Status moved to In Progress.");
    } catch (err) {
      showToast(err.message);
    }
  }

  if (action === "open-quote") {
    if (state.user.role !== "shop") {
      showToast("Sign in as a Local Shop (e.g. alder@example.com) to send quotes.");
      return;
    }
    quoteRequestId.value = req.id;
    quoteTargetLabel.textContent = `Replying to "${req.title}"`;
    document.getElementById("shopName").value = state.user.name;
    document.getElementById("quoteDate").value = offsetDate(2);
    quoteModal.classList.remove("hidden");
  }
});

// Post Modal
function openPostModal() {
  if (!state.user) {
    openAuthModal("Please sign in to post a repair request.");
    return;
  }
  document.getElementById("reqCustomer").value = state.user.name;
  document.getElementById("reqNeighborhood").value = state.user.neighborhood || "";
  postModal.classList.remove("hidden");
}
function closePostModal() {
  postModal.classList.add("hidden");
}
document.getElementById("openPostModalBtn").addEventListener("click", openPostModal);
document.getElementById("closePostModalBtn").addEventListener("click", closePostModal);
document.getElementById("cancelPostBtn").addEventListener("click", closePostModal);
postModal.addEventListener("click", (e) => {
  if (e.target === postModal) closePostModal();
});

// Photo Upload
dropzone.addEventListener("click", (e) => {
  if (e.target.id === "removePhotoBtn") return;
  photoInput.click();
});
dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("dragover");
  const file = e.dataTransfer.files[0];
  if (file) handlePhotoFile(file);
});
photoInput.addEventListener("change", () => {
  const file = photoInput.files[0];
  if (file) handlePhotoFile(file);
});

function handlePhotoFile(file) {
  if (!file.type.startsWith("image/")) {
    showToast("Please select an image file.");
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    state.uploadedPhotoData = reader.result;
    photoPreview.src = reader.result;
    dropzonePrompt.classList.add("hidden");
    photoPreviewWrap.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
}

document.getElementById("removePhotoBtn").addEventListener("click", (e) => {
  e.stopPropagation();
  state.uploadedPhotoData = null;
  photoInput.value = "";
  photoPreview.src = "";
  photoPreviewWrap.classList.add("hidden");
  dropzonePrompt.classList.remove("hidden");
});

postForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await apiFetch("/api/requests", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("reqTitle").value.trim(),
        category: document.getElementById("reqCategory").value,
        description: document.getElementById("reqDescription").value.trim(),
        turnaround: document.getElementById("reqTurnaround").value,
        neighborhood: document.getElementById("reqNeighborhood").value.trim(),
        customer: document.getElementById("reqCustomer").value.trim(),
        budget: document.getElementById("reqBudget").value.trim(),
        photo: state.uploadedPhotoData,
      }),
    });
    postForm.reset();
    state.uploadedPhotoData = null;
    photoPreviewWrap.classList.add("hidden");
    dropzonePrompt.classList.remove("hidden");
    closePostModal();
    await loadFeed();
    showToast("Your repair request is now live!");
  } catch (err) {
    showToast(err.message);
  }
});

// Quote Modal
function closeQuoteModal() {
  quoteModal.classList.add("hidden");
  quoteForm.reset();
}
document.getElementById("closeQuoteModalBtn").addEventListener("click", closeQuoteModal);
document.getElementById("cancelQuoteBtn").addEventListener("click", closeQuoteModal);
quoteModal.addEventListener("click", (e) => {
  if (e.target === quoteModal) closeQuoteModal();
});

quoteForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await apiFetch(`/api/requests/${quoteRequestId.value}/quotes`, {
      method: "POST",
      body: JSON.stringify({
        shopName: document.getElementById("shopName").value.trim(),
        price: Number(document.getElementById("quotePrice").value),
        completionDate: document.getElementById("quoteDate").value,
        pickupWindow: document.getElementById("quotePickup").value.trim(),
        note: document.getElementById("quoteNote").value.trim(),
      }),
    });
    closeQuoteModal();
    await loadFeed();
    showToast("Quote posted to the request.");
  } catch (err) {
    showToast(err.message);
  }
});

// Boot
(async function init() {
  await restoreSession();
  await loadFeed();
})();
