const STORAGE_KEY = "mend_and_stitch_requests_v1";

const STATUS_STEPS = ["Pending", "Quoted", "In Progress", "Ready for Pickup"];

const TURNAROUND_RANK = {
  "Same day (24h)": 1,
  "2–3 days": 2,
  "Within 1 week": 3,
  "Flexible": 4,
};

// Warm editorial SVG illustrations as data URIs so sample cards look crisp offline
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

const SEED_REQUESTS = [
  {
    id: "req-101",
    title: "Wool overcoat sleeve lining tear",
    category: "Clothing",
    description:
      "Torn about 4 inches inside the left sleeve near the shoulder seam. Dark navy wool coat; would love a clean invisible mend or partial satin lining patch.",
    turnaround: "2–3 days",
    neighborhood: "Maplewood Ave",
    customer: "Clara Bennett",
    budget: "$30–$45",
    createdAt: Date.now() - 1000 * 60 * 60 * 5,
    status: "Quoted",
    photo: CATEGORY_ART.Clothing,
    quotes: [
      {
        id: "q-201",
        shopName: "Alder & Thread Tailors",
        price: 38,
        completionDate: offsetDate(2),
        pickupWindow: "Thu–Sat, 10am–6pm",
        note: "Includes matching navy Bemberg lining patch and pressing.",
        accepted: false,
      },
      {
        id: "q-202",
        shopName: "Oakridge Seamstress",
        price: 42,
        completionDate: offsetDate(1),
        pickupWindow: "Wed–Fri, 11am–5:30pm",
        note: "Can fit you in for express turnaround tomorrow afternoon.",
        accepted: false,
      },
    ],
  },
  {
    id: "req-102",
    title: "Goodyear-welt boot heel replacement",
    category: "Shoes",
    description:
      "Left leather heel cap is worn down close to the wooden stack. Right side still has a little life, so I'd like both tops replaced with rubber lugs.",
    turnaround: "Within 1 week",
    neighborhood: "Cedar Street",
    customer: "Marcus Hale",
    budget: "$45–$60",
    createdAt: Date.now() - 1000 * 60 * 60 * 14,
    status: "Ready for Pickup",
    photo: CATEGORY_ART.Shoes,
    quotes: [
      {
        id: "q-203",
        shopName: "Cobbler's Bench",
        price: 48,
        completionDate: offsetDate(0),
        pickupWindow: "Today until 6:30pm · Sat 9am–3pm",
        note: "Vibram heel caps fitted, conditioned leather, and polished.",
        accepted: true,
      },
    ],
  },
  {
    id: "req-103",
    title: "Vintage brass table lamp rewiring",
    category: "Electronics",
    description:
      "Cloth-wrapped cord is frayed near the base plug and the rotary switch flickers. Hoping to replace with a warm braided linen cord and safe polarized plug.",
    turnaround: "Flexible",
    neighborhood: "Linden Park",
    customer: "Nadia Okafor",
    budget: "$50–$75",
    createdAt: Date.now() - 1000 * 60 * 60 * 2,
    status: "Pending",
    photo: CATEGORY_ART.Electronics,
    quotes: [],
  },
  {
    id: "req-104",
    title: "Crossbody tote strap clasp snapped",
    category: "Bags",
    description:
      "The antique brass swivel clasp on my everyday saddle-brown leather tote broke. Need a sturdy matching replacement riveted securely to the strap.",
    turnaround: "Same day (24h)",
    neighborhood: "Oakridge Blvd",
    customer: "Devon Park",
    budget: "$25–$35",
    createdAt: Date.now() - 1000 * 60 * 60 * 9,
    status: "In Progress",
    photo: CATEGORY_ART.Bags,
    quotes: [
      {
        id: "q-204",
        shopName: "Marrow Leatherworks",
        price: 28,
        completionDate: offsetDate(1),
        pickupWindow: "Tomorrow, 1pm–5pm",
        note: "Have solid brass swivel clasps in stock and will hand-stitch the tab.",
        accepted: true,
      },
    ],
  },
];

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

// App State
let state = {
  requests: loadRequests(),
  role: "customer", // "customer" | "shop"
  category: "All",
  statusFilter: "All",
  search: "",
  sort: "newest",
  uploadedPhotoData: null,
};

function loadRequests() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch (e) {
    console.warn("Could not load saved requests", e);
  }
  return structuredClone(SEED_REQUESTS);
}

function saveRequests() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.requests));
  } catch (e) {
    showToast("Note: Image was too large for local storage, saved for this session.");
  }
}

// Elements
const requestFeed = document.getElementById("requestFeed");
const emptyState = document.getElementById("emptyState");
const feedCount = document.getElementById("feedCount");
const statTotal = document.getElementById("statTotal");
const statQuotes = document.getElementById("statQuotes");
const statReady = document.getElementById("statReady");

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

const toastEl = document.getElementById("toast");
let toastTimer = null;

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3000);
}

// Render
function getFilteredRequests() {
  const q = state.search.trim().toLowerCase();
  return state.requests
    .filter((item) => {
      if (state.category !== "All" && item.category !== state.category) return false;
      if (state.statusFilter !== "All" && item.status !== state.statusFilter) return false;
      if (!q) return true;
      const inQuotes = item.quotes.some(
        (qt) =>
          qt.shopName.toLowerCase().includes(q) ||
          (qt.note || "").toLowerCase().includes(q)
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
      if (state.sort === "urgent") {
        return (TURNAROUND_RANK[a.turnaround] || 9) - (TURNAROUND_RANK[b.turnaround] || 9);
      }
      if (state.sort === "quotes") {
        return b.quotes.length - a.quotes.length;
      }
      return b.createdAt - a.createdAt;
    });
}

function renderStats() {
  statTotal.textContent = state.requests.length;
  statQuotes.textContent = state.requests.reduce((sum, r) => sum + r.quotes.length, 0);
  statReady.textContent = state.requests.filter((r) => r.status === "Ready for Pickup").length;
}

function render() {
  renderStats();
  const list = getFilteredRequests();
  feedCount.textContent = `Showing ${list.length} ${list.length === 1 ? "request" : "requests"}`;

  if (list.length === 0) {
    requestFeed.innerHTML = "";
    emptyState.classList.remove("hidden");
    return;
  }

  emptyState.classList.add("hidden");
  requestFeed.innerHTML = list.map(renderCard).join("");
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
      </button>
    `;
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
  const replyBtnClass = state.role === "shop" ? "btn btn-sm btn-primary" : "btn btn-sm btn-secondary";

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

// Event Wiring
document.querySelectorAll(".role-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".role-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.role = btn.dataset.role;
    showToast(
      state.role === "shop"
        ? "Shop view active — Reply buttons highlighted."
        : "Customer view active."
    );
    render();
  });
});

document.getElementById("categoryChips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  document.querySelectorAll("#categoryChips .chip").forEach((c) => c.classList.remove("active"));
  chip.classList.add("active");
  state.category = chip.dataset.category;
  render();
});

document.getElementById("searchInput").addEventListener("input", (e) => {
  state.search = e.target.value;
  render();
});

document.getElementById("statusFilter").addEventListener("change", (e) => {
  state.statusFilter = e.target.value;
  render();
});

document.getElementById("sortSelect").addEventListener("change", (e) => {
  state.sort = e.target.value;
  render();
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
  render();
});

document.getElementById("resetDemoBtn").addEventListener("click", () => {
  state.requests = structuredClone(SEED_REQUESTS);
  saveRequests();
  render();
  showToast("Sample neighborhood requests restored.");
});

// Delegated Feed Actions
requestFeed.addEventListener("click", (e) => {
  const actionBtn = e.target.closest("[data-action]");
  if (!actionBtn) return;

  const { action, id } = actionBtn.dataset;
  const req = state.requests.find((r) => r.id === id);
  if (!req) return;

  if (action === "set-status") {
    req.status = actionBtn.dataset.status;
    saveRequests();
    render();
    showToast(`Status updated to "${req.status}".`);
  }

  if (action === "accept-quote") {
    const qId = actionBtn.dataset.quoteId;
    req.quotes.forEach((q) => (q.accepted = q.id === qId));
    req.status = "In Progress";
    saveRequests();
    render();
    showToast("Quote accepted! Status moved to In Progress.");
  }

  if (action === "open-quote") {
    quoteRequestId.value = req.id;
    quoteTargetLabel.textContent = `Replying to "${req.title}"`;
    document.getElementById("quoteDate").value = offsetDate(2);
    quoteModal.classList.remove("hidden");
  }
});

// Post Modal Controls
function openPostModal() {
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

// Photo Upload / Drag & Drop
dropzone.addEventListener("click", (e) => {
  if (e.target.id === "removePhotoBtn") return;
  photoInput.click();
});

dropzone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("dragover");
});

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

// Publish New Request
postForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const category = document.getElementById("reqCategory").value;
  const newRequest = {
    id: `req-${Date.now()}`,
    title: document.getElementById("reqTitle").value.trim(),
    category,
    description: document.getElementById("reqDescription").value.trim(),
    turnaround: document.getElementById("reqTurnaround").value,
    neighborhood: document.getElementById("reqNeighborhood").value.trim(),
    customer: document.getElementById("reqCustomer").value.trim(),
    budget: document.getElementById("reqBudget").value.trim(),
    createdAt: Date.now(),
    status: "Pending",
    photo: state.uploadedPhotoData || CATEGORY_ART[category] || CATEGORY_ART.Clothing,
    quotes: [],
  };

  state.requests.unshift(newRequest);
  saveRequests();
  postForm.reset();
  state.uploadedPhotoData = null;
  photoPreviewWrap.classList.add("hidden");
  dropzonePrompt.classList.remove("hidden");
  closePostModal();
  render();
  showToast("Your repair request is now live for nearby shops!");
});

// Quote Modal Controls
function closeQuoteModal() {
  quoteModal.classList.add("hidden");
  quoteForm.reset();
}
document.getElementById("closeQuoteModalBtn").addEventListener("click", closeQuoteModal);
document.getElementById("cancelQuoteBtn").addEventListener("click", closeQuoteModal);
quoteModal.addEventListener("click", (e) => {
  if (e.target === quoteModal) closeQuoteModal();
});

quoteForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const req = state.requests.find((r) => r.id === quoteRequestId.value);
  if (!req) return;

  req.quotes.push({
    id: `q-${Date.now()}`,
    shopName: document.getElementById("shopName").value.trim(),
    price: Number(document.getElementById("quotePrice").value),
    completionDate: document.getElementById("quoteDate").value,
    pickupWindow: document.getElementById("quotePickup").value.trim(),
    note: document.getElementById("quoteNote").value.trim(),
    accepted: false,
  });

  if (req.status === "Pending") {
    req.status = "Quoted";
  }

  saveRequests();
  closeQuoteModal();
  render();
  showToast("Quote posted to the request.");
});

// Initial render
render();
