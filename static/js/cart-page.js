if (!guardCustomerPage()) {
  // redirected to login
} else {
  renderHeaderAuth();
  render();
}

const EMOJI = {
  Rice:"🍚", Wheat:"🌾", Sugar:"🧂", Dal:"🫘", Milk:"🥛",
  Oil:"🛢️", Salt:"🧂", Tea:"🍵", Biscuits:"🍪", Soap:"🧼",
};
function emojiFor(name) {
  for (const k in EMOJI) if (name.includes(k)) return EMOJI[k];
  return "🛒";
}

function render() {
  const cart = getCart();
  const items = Object.entries(cart);
  const container = document.getElementById("cartContainer");

  if (items.length === 0) {
    container.innerHTML = `<div class="empty">
      Your cart is empty.<br><br><a href="/">← Browse products</a>
    </div>`;
    return;
  }

  let subtotal = 0;
  const rows = items.map(([pid, item]) => {
    const lineTotal = item.price * item.qty;
    subtotal += lineTotal;
    return `
      <div class="cart-item">
        <div class="emoji">${emojiFor(item.name)}</div>
        <div class="info">
          <h3>${escapeHtml(item.name)}</h3>
          <div class="meta">${money(item.price)} / ${escapeHtml(item.unit)}</div>
        </div>
        <div class="qty-control">
          <button onclick="changeQty('${pid}', -1)">−</button>
          <input type="number" min="0.25" step="0.25" value="${item.qty}"
                 onchange="setQty('${pid}', this.value)">
          <button onclick="changeQty('${pid}', 1)">+</button>
        </div>
        <div class="line-total">${money(lineTotal)}</div>
        <button class="remove" onclick="removeItem('${pid}')">✕</button>
      </div>`;
  }).join("");

  container.innerHTML = `
    ${rows}
    <div class="summary">
      <div class="line"><span>Items</span><span>${items.length}</span></div>
      <div class="line"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      <div class="line"><span>Delivery</span><span>Free</span></div>
      <div class="line total"><span>Total</span><span>${money(subtotal)}</span></div>
      <button class="checkout-btn" onclick="openCheckout()">Checkout →</button>
    </div>`;
}

function changeQty(pid, delta) {
  const cart = getCart();
  if (!cart[pid]) return;
  const newQty = parseFloat(cart[pid].qty) + delta;
  if (newQty <= 0) delete cart[pid];
  else cart[pid].qty = newQty;
  saveCart(cart);
  render();
}

function setQty(pid, value) {
  const cart = getCart();
  if (!cart[pid]) return;
  const v = parseFloat(value);
  if (!v || v <= 0) delete cart[pid];
  else cart[pid].qty = v;
  saveCart(cart);
  render();
}

function removeItem(pid) {
  const cart = getCart();
  delete cart[pid];
  saveCart(cart);
  render();
  showToast("Removed from cart");
}

function openCheckout() {
  const user = getUser();
  if (!user) {
    showToast("Please login to place an order", "error");
    setTimeout(() => location.href = "/login.html", 800);
    return;
  }
  const cart = getCart();
  const items = Object.values(cart);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  document.getElementById("checkoutSummary").innerHTML =
    `Ordering as <strong>${escapeHtml(user.name)}</strong> (${escapeHtml(user.phone)})<br>` +
    `${items.length} item(s) · Total: <strong>${money(total)}</strong><br>` +
    `<span style="font-size:12px">Payment: Cash on Delivery</span>`;
  openModal("checkoutModal");
}

async function confirmOrder() {
  const user = getUser();
  const cart = getCart();
  const items = Object.entries(cart).map(([pid, item]) => ({
    product_id: parseInt(pid),
    quantity: item.qty,
  }));
  if (!items.length) { showToast("Cart empty", "error"); return; }

  const btn = document.querySelector(".btn-confirm");
  btn.disabled = true;
  try {
    await api.placeOrder({
      customer_phone: user.phone,
      customer_name: user.name,
      items,
    });
    clearCart();
    closeModal("checkoutModal");
    showToast("Order placed successfully!", "success");
    setTimeout(() => location.href = "/orders.html", 1000);
  } catch (e) {
    showToast(e.message, "error");
    btn.disabled = false;
  }
}