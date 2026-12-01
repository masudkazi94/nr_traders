const EMOJI = {
  Rice:"🍚", Wheat:"🌾", Sugar:"🧂", Dal:"🫘", Milk:"🥛",
  Oil:"🛢️", Salt:"🧂", Tea:"🍵", Biscuits:"🍪", Soap:"🧼",
};

if (!guardCustomerPage()) {
  // redirected to login
} else {
  renderHeaderAuth();
  render();
}


function emojiFor(name) {
  for (const k in EMOJI) if (name.includes(k)) return EMOJI[k];
  return "🛒";
}

function render() {
  const cart = getCart();
  const items = Object.entries(cart);
  const container = document.getElementById("cartContainer");
  const user = getUser() || {};

  // Pre-fill saved delivery details from localStorage (or storefront location)
  const savedName = localStorage.getItem("kirana_receiver_name") || user.name || "";
  const savedPhone = localStorage.getItem("kirana_receiver_phone") || user.phone || "";
  const savedAddress = localStorage.getItem("kirana_delivery_address") || localStorage.getItem("kirana_location") || "";
  const savedPayment = localStorage.getItem("kirana_payment_method") || "COD";
  const savedNote = localStorage.getItem("kirana_order_note") || "";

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

    <div class="cart-card">
      <h2 class="card-title">Delivery Address &amp; Contact</h2>
      <div class="form-row">
        <div class="field">
          <label for="receiverName">Receiver Name</label>
          <input type="text" id="receiverName" placeholder="Full name" value="${escapeHtml(savedName)}">
        </div>
        <div class="field">
          <label for="receiverPhone">Contact Number</label>
          <input type="tel" id="receiverPhone" placeholder="10-digit mobile" value="${escapeHtml(savedPhone)}">
        </div>
      </div>
      <div class="field">
        <label for="deliveryAddress">House / Flat, Landmark &amp; Area</label>
        <textarea id="deliveryAddress" rows="2" placeholder="e.g., Flat 204, Sai Krupa Apt, Near Hanuman Mandir, Station Road">${escapeHtml(savedAddress)}</textarea>
      </div>
    </div>

    <div class="cart-card">
      <h2 class="card-title">Payment &amp; Delivery Instructions</h2>
      <div class="payment-options">
        <label class="pay-option">
          <input type="radio" name="paymentMethod" value="COD" ${savedPayment === "COD" ? "checked" : ""}>
          <div>
            <strong>Cash on Delivery</strong>
            <small>Pay cash when order arrives</small>
          </div>
        </label>
        <label class="pay-option">
          <input type="radio" name="paymentMethod" value="UPI" ${savedPayment === "UPI" ? "checked" : ""}>
          <div>
            <strong>UPI on Delivery</strong>
            <small>Scan store QR at doorstep</small>
          </div>
        </label>
      </div>

      <div class="note-chips">
        <button type="button" onclick="setOrderNote('Call on arrival')">Call on arrival</button>
        <button type="button" onclick="setOrderNote('Leave at gate')">Leave at gate</button>
        <button type="button" onclick="setOrderNote('Do not ring bell')">Do not ring bell</button>
        <button type="button" onclick="setOrderNote('Deliver after 6 PM')">Deliver after 6 PM</button>
      </div>
      <input type="text" id="orderNote" placeholder="Add delivery note (optional)" value="${escapeHtml(savedNote)}">
    </div>

    <div class="summary">
      <h2 class="bill-title">Bill details</h2>
      <div class="line"><span>Items</span><span>${items.length}</span></div>
      <div class="line"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      <div class="line"><span>Delivery</span><span>Free</span></div>
      <div class="line total"><span>Total</span><span>${money(subtotal)}</span></div>
      <button class="checkout-btn" onclick="openCheckout()">Checkout →</button>
    </div>`;
}

function setOrderNote(text) {
  const input = document.getElementById("orderNote");
  if (input) input.value = text;
}

function saveDeliveryPrefs() {
  const name = document.getElementById("receiverName")?.value.trim() || "";
  const phone = document.getElementById("receiverPhone")?.value.trim() || "";
  const address = document.getElementById("deliveryAddress")?.value.trim() || "";
  const payment = document.querySelector('input[name="paymentMethod"]:checked')?.value || "COD";
  const note = document.getElementById("orderNote")?.value.trim() || "";

  localStorage.setItem("kirana_receiver_name", name);
  localStorage.setItem("kirana_receiver_phone", phone);
  localStorage.setItem("kirana_delivery_address", address);
  localStorage.setItem("kirana_payment_method", payment);
  localStorage.setItem("kirana_order_note", note);

  return { name, phone, address, payment, note };
}

function changeQty(pid, delta) {
  saveDeliveryPrefs();
  const cart = getCart();
  if (!cart[pid]) return;
  const newQty = parseFloat(cart[pid].qty) + delta;
  if (newQty <= 0) delete cart[pid];
  else cart[pid].qty = newQty;
  saveCart(cart);
  render();
}

function setQty(pid, value) {
  saveDeliveryPrefs();
  const cart = getCart();
  if (!cart[pid]) return;
  const v = parseFloat(value);
  if (!v || v <= 0) delete cart[pid];
  else cart[pid].qty = v;
  saveCart(cart);
  render();
}

function removeItem(pid) {
  saveDeliveryPrefs();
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

  const { name, phone, address, payment, note } = saveDeliveryPrefs();

  if (!name || !phone || !address) {
    showToast("Please enter receiver name, phone, and delivery address", "error");
    return;
  }

  const cart = getCart();
  const items = Object.values(cart);
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  const paymentLabel = payment === "UPI" ? "UPI on Delivery (QR)" : "Cash on Delivery";

  document.getElementById("checkoutSummary").innerHTML =
    `Delivering to <strong>${escapeHtml(name)}</strong> (${escapeHtml(phone)})<br>` +
    `<strong>Address:</strong> ${escapeHtml(address)}<br>` +
    `<strong>Items:</strong> ${items.length} · <strong>Total:</strong> ${money(total)}<br>` +
    `<strong>Payment:</strong> ${paymentLabel}` +
    (note ? `<br><strong>Note:</strong> ${escapeHtml(note)}` : "");

  openModal("checkoutModal");
}

async function confirmOrder() {
  const cart = getCart();
  const items = Object.entries(cart).map(([pid, item]) => ({
    product_id: parseInt(pid),
    quantity: item.qty,
  }));
  if (!items.length) { showToast("Cart empty", "error"); return; }

  const { name, phone, address, payment, note } = saveDeliveryPrefs();

  const btn = document.querySelector(".btn-confirm");
  btn.disabled = true;
  try {
    await api.placeOrder({
      customer_phone: phone,
      customer_name: name,
      delivery_address: address,
      payment_method: payment,
      order_note: note || null,
      items,
    });
    localStorage.removeItem("kirana_order_note");
    clearCart();
    closeModal("checkoutModal");
    showToast("Order placed successfully!", "success");
    setTimeout(() => location.href = "/orders.html", 1000);
  } catch (e) {
    showToast(e.message, "error");
    btn.disabled = false;
  }
}