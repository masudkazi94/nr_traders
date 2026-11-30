if (!guardCustomerPage()) { /* redirected */ } else {
  renderHeaderAuth();
  updateCartBadge();
  initSlider();
  loadProducts();
}

function initSlider() {
  const slides = document.querySelectorAll(".slide");
  const dotsContainer = document.getElementById("dots");
  let current = 0;

  slides.forEach((_, i) => {
    const d = document.createElement("button");
    d.className = "dot" + (i === 0 ? " active" : "");
    d.onclick = () => goTo(i);
    dotsContainer.appendChild(d);
  });
  const dots = document.querySelectorAll(".dot");

  function goTo(i) {
    slides[current].classList.remove("active");
    dots[current].classList.remove("active");
    current = i;
    slides[current].classList.add("active");
    dots[current].classList.add("active");
  }
  setInterval(() => goTo((current + 1) % slides.length), 3000);
}

const EMOJI = {
  Rice:"🍚", Wheat:"🌾", Sugar:"🧂", Dal:"🫘", Milk:"🥛",
  Oil:"🛢️", Salt:"🧂", Tea:"🍵", Biscuits:"🍪", Soap:"🧼",
};
function emojiFor(name) {
  for (const k in EMOJI) if (name.includes(k)) return EMOJI[k];
  return "🛒";
}

/*async function loadProducts() {
  const container = document.getElementById("products");
  try {
    const products = await api.listProducts();
    if (!products.length) {
      container.innerHTML = `<p style="text-align:center;color:#888;grid-column:1/-1">No products yet.</p>`;
      return;
    }
    container.innerHTML = products.map(p => `
      <div class="product">
        <div class="emoji">${emojiFor(p.name)}</div>
        <h3>${escapeHtml(p.name)}</h3>
        <div class="meta">per ${escapeHtml(p.unit)} · ${p.stock_qty} in stock</div>
        <div class="price">${money(p.price)}</div>
        <div class="row">
          <input type="number" id="qty-${p.id}" min="0.25" step="0.25" value="1"
                 ${p.stock_qty <= 0 ? "disabled" : ""}>
          <button onclick='handleAdd(${JSON.stringify(p).replace(/'/g, "&#39;")})'
                  ${p.stock_qty <= 0 ? "disabled" : ""}>
            ${p.stock_qty <= 0 ? "Out of stock" : "Add to Cart"}
          </button>
        </div>
      </div>`).join("");
  } catch (e) {
    container.innerHTML = `<p style="color:#c00;text-align:center;grid-column:1/-1">
      Failed to load products: ${escapeHtml(e.message)}</p>`;
  }
}*/

function handleAdd(product) {
  const qty = parseFloat(document.getElementById("qty-" + product.id).value);
  if (!qty || qty <= 0) { showToast("Enter a valid quantity", "error"); return; }
  addToCart(product, qty);
}