// NR Patil customer storefront.
if (!guardCustomerPage()) {
  // redirected
} else {
  renderHeaderAuth();
  loadProducts();
  updateFloatingBar();
}

const SAMPLE_PRODUCTS = [
  { id: 101, name: "Ashirvaad Atta", price: 240, unit: "5 kg", stock_qty: 10 },
  { id: 102, name: "Organic Chana Dal", price: 110, unit: "kg", stock_qty: 15 },
  { id: 103, name: "Mixed Dal", price: 125, unit: "kg", stock_qty: 4 },
  { id: 104, name: "Original Masala Pack", price: 60, unit: "pack", stock_qty: 20 },
  { id: 105, name: "Pink Delight Moong Dal", price: 130, unit: "kg", stock_qty: 8 },
  { id: 106, name: "Queen Basmati Rice", price: 95, unit: "kg", stock_qty: 25 },
  { id: 107, name: "Oscar Basmati Rice", price: 115, unit: "kg", stock_qty: 3 },
  { id: 108, name: "Sakhi Combo Pack", price: 85, unit: "pack", stock_qty: 12 },
  { id: 109, name: "Whole Wheat Flour", price: 55, unit: "kg", stock_qty: 30 },
];

let globalProducts = {};
let allProducts = [];
let activeCategory = "all";
let searchTerm = "";
let slideIndex = 0;
let slideTimer = null;

async function loadProducts() {
  const container = document.getElementById("products");
  let products = [];
  try {
    products = await api.listProducts();
    if (!products || !products.length) products = SAMPLE_PRODUCTS;
  } catch (error) {
    console.warn("Could not load products; showing sample products.", error);
    products = SAMPLE_PRODUCTS;
  }
  allProducts = products;
  globalProducts = {};
  products.forEach(p => { globalProducts[p.id] = p; });
  renderProducts();
  updateFloatingBar();
}

function renderProducts() {
  const container = document.getElementById("products");
  const countEl = document.getElementById("productCount");
  const empty = document.getElementById("emptyProducts");
  if (!container) return;

  const filtered = allProducts.filter(p => {
    const name = String(p.name || "").toLowerCase();
    const matchesSearch = !searchTerm || name.includes(searchTerm);
    const matchesCategory = activeCategory === "all" || name.includes(activeCategory);
    return matchesSearch && matchesCategory;
  });

  countEl.textContent = `${filtered.length} of ${allProducts.length} products`;
  container.innerHTML = filtered.map(renderProductCard).join("");
  empty.classList.toggle("hidden", filtered.length !== 0);
  container.classList.toggle("hidden", filtered.length === 0);
}

function renderProductCard(p) {
  const stock = Number(p.stock_qty || 0);
  const isOutOfStock = stock <= 0;
  const lowStock = stock > 0 && stock <= 5;
  const cart = getCart();
  const qtyInCart = cart[p.id] ? cart[p.id].qty : 0;
  const imgName = String(p.name).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") + ".jpg";
  const safeName = escapeHtml(p.name);
  const fallbackEmoji = productEmoji(p.name);

  return `
    <article class="product-card">
      <div class="product-image-container">
        <img src="/images/${imgName}" alt="${safeName}" loading="lazy"
          onerror="this.outerHTML='<div class=&quot;product-emoji&quot;>${fallbackEmoji}</div>'">
      </div>
      <div class="product-name">${safeName}</div>
      <div class="product-unit">Per ${escapeHtml(p.unit || "unit")}</div>
      ${lowStock ? `<div class="stock-warning">Only ${stock} left</div>` : '<div class="stock-spacer"></div>'}
      <div class="product-footer">
        <div class="product-price">${money(p.price)}</div>
        ${isOutOfStock
          ? `<button class="add-btn" disabled>Sold out</button>`
          : `<div id="action-${p.id}">${qtyInCart > 0 ? renderStepper(p.id, qtyInCart) : renderAddButton(p.id)}</div>`
        }
      </div>
    </article>`;
}

function productEmoji(name) {
  const n = String(name).toLowerCase();
  if (n.includes("rice")) return "🍚";
  if (n.includes("atta") || n.includes("flour") || n.includes("wheat")) return "🌾";
  if (n.includes("dal") || n.includes("moong") || n.includes("chana")) return "🫘";
  if (n.includes("masala")) return "🌶️";
  return "🛍️";
}

function renderAddButton(pid) {
  return `<button class="add-btn" onclick="handleAddClick(${Number(pid)})">+ ADD</button>`;
}
function renderStepper(pid, qty) {
  return `<div class="qty-stepper">
    <button aria-label="Remove one" onclick="handleStepClick(${pid},-1)">−</button>
    <span>${qty}</span>
    <button aria-label="Add one" onclick="handleStepClick(${pid},1)">+</button>
  </div>`;
}

function handleAddClick(pid) {
  if (!getUser()) {
    location.href = "/login.html";
    return;
  }
  const product = globalProducts[pid];
  if (!product) return;
  
  const cart = getCart();
  cart[pid] = {
    name: product.name,
    price: product.price,
    unit: product.unit,
    qty: 1 
    // Removed selectedSize
  };
  saveCart(cart);
  
  refreshButtonUI(pid);
  updateFloatingBar();
}

function handleStepClick(pid, delta) {
  const cart = getCart();
  const currentQty = cart[pid]?.qty || 0;
  const nextQty = currentQty + delta;
  if (nextQty <= 0) {
    delete cart[pid];
    saveCart(cart);
  } else {
    cart[pid].qty = nextQty;
    saveCart(cart);
  }
  refreshButtonUI(pid);
  updateFloatingBar();
}

function refreshButtonUI(pid) {
  const cart = getCart();
  const qty = cart[pid]?.qty || 0;
  const action = document.getElementById(`action-${pid}`);
  if (action) action.innerHTML = qty > 0 ? renderStepper(pid, qty) : renderAddButton(pid);
}

function updateFloatingBar() {
  const cart = getCart();
  const items = Object.values(cart || {});
  
  let totalQty = 0;
  let totalPrice = 0;

  items.forEach(item => {
    totalQty += item.qty; 
    totalPrice += (item.price * item.qty);
  });
  
  const bar = document.getElementById("floatingCartBar");
  const badge = document.getElementById("cartBadge");
  if (!bar) return;

  document.getElementById("fcbCount").textContent = `${totalQty} item${totalQty === 1 ? "" : "s"}`;
  document.getElementById("fcbTotal").textContent = money(totalPrice);
  bar.classList.toggle("hidden", totalQty === 0);

  document.getElementById("headerCartTotal").textContent = money(totalPrice);
  badge.textContent = totalQty;
  badge.classList.toggle("hidden", totalQty === 0);
}

// ===== Slider Logic =====
function showSlide(index) {
  const slides = [...document.querySelectorAll(".hero-slide")];
  const dots = [...document.querySelectorAll("#sliderDots button")];
  if (!slides.length) return;
  slideIndex = (index + slides.length) % slides.length;
  slides.forEach((slide, i) => slide.classList.toggle("is-active", i === slideIndex));
  dots.forEach((dot, i) => dot.classList.toggle("is-active", i === slideIndex));
}
function restartSlider() {
  clearInterval(slideTimer);
  slideTimer = setInterval(() => showSlide(slideIndex + 1), 2500);
}
document.getElementById("slidePrev")?.addEventListener("click", () => { showSlide(slideIndex - 1); restartSlider(); });
document.getElementById("slideNext")?.addEventListener("click", () => { showSlide(slideIndex + 1); restartSlider(); });
document.querySelectorAll("#sliderDots button").forEach((dot, i) => dot.addEventListener("click", () => { showSlide(i); restartSlider(); }));
const slider = document.getElementById("heroSlider");
slider?.addEventListener("mouseenter", () => clearInterval(slideTimer));
slider?.addEventListener("mouseleave", restartSlider);
restartSlider();

// ===== Search & Filter Logic =====
document.getElementById("productSearch")?.addEventListener("input", event => {
  searchTerm = event.target.value.trim().toLowerCase();
  renderProducts();
});
document.querySelectorAll("[data-search]").forEach(button => {
  button.addEventListener("click", () => {
    const value = button.dataset.search;
    document.getElementById("productSearch").value = value;
    searchTerm = value.toLowerCase();
    activeCategory = "all";
    document.querySelectorAll(".category-pill").forEach(p => p.classList.toggle("active", p.dataset.category === "all"));
    renderProducts();
    document.getElementById("shop").scrollIntoView({ behavior: "smooth", block: "start" });
  });
});
document.querySelectorAll(".category-pill").forEach(button => {
  button.addEventListener("click", () => {
    activeCategory = button.dataset.category;
    document.querySelectorAll(".category-pill").forEach(p => p.classList.toggle("active", p === button));
    renderProducts();
  });
});
document.getElementById("clearSearch")?.addEventListener("click", () => {
  searchTerm = "";
  activeCategory = "all";
  document.getElementById("productSearch").value = "";
  document.querySelectorAll(".category-pill").forEach(p => p.classList.toggle("active", p.dataset.category === "all"));
  renderProducts();
});

// ===== Location Logic =====
const locationInput = document.getElementById("deliveryLocation");
const locationBox = document.getElementById("locationSuggestions");
const deliveryAreas = ["Gadhinglaj", "Kadgaon", "Ajra", "Nesari", "Chandgad", "Kolhapur", "Belgaum"];
function renderLocationSuggestions(query = "") {
  const matches = deliveryAreas.filter(area => area.toLowerCase().includes(query.toLowerCase()));
  locationBox.innerHTML = matches.length
    ? matches.map(area => `<button type="button" class="location-option">${escapeHtml(area)}</button>`).join("")
    : `<div class="location-option">No suggested area. You can enter your address manually.</div>`;
  locationBox.classList.add("show");
  locationBox.querySelectorAll("button").forEach(button => button.addEventListener("click", () => {
    locationInput.value = button.textContent;
    locationBox.classList.remove("show");
    try { localStorage.setItem("nrpatil_delivery_location", button.textContent); } catch (_) {}
  }));
}
locationInput?.addEventListener("focus", () => renderLocationSuggestions(locationInput.value));
locationInput?.addEventListener("input", () => renderLocationSuggestions(locationInput.value));
locationInput?.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    try { localStorage.setItem("nrpatil_delivery_location", locationInput.value.trim()); } catch (_) {}
    locationBox.classList.remove("show");
  }
});
document.addEventListener("click", event => {
  if (!event.target.closest(".delivery-wrap")) locationBox?.classList.remove("show");
});
try {
  const savedLocation = localStorage.getItem("nrpatil_delivery_location");
  if (savedLocation && locationInput) locationInput.value = savedLocation;
} catch (_) {}