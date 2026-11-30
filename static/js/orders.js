if (!guardCustomerPage()) {
  // redirected
} else {
  renderHeaderAuth();
  updateCartBadge();
  loadOrders();
}

async function loadOrders() {
  const container = document.getElementById("ordersList");
  try {
    const orders = await api.myOrders();
    if (!orders.length) {
      container.innerHTML = `<div class="empty">
        No orders yet.<br><br><a href="/">← Start shopping</a>
      </div>`;
      return;
    }
    container.innerHTML = orders.map(o => {
      const items = o.items.map(i =>
        `<div class="item-line">${escapeHtml(i.product_name)} × ${i.quantity} — ${money(i.line_total)}</div>`
      ).join("");
      const canCancel = o.status === "pending";
      const canEdit = o.status === "pending";
      return `
        <div class="order-card">
          <div class="order-head">
            <h3>Order #${o.id}</h3>
            <span class="status ${o.status}">${o.status}</span>
          </div>
          <div class="order-body">
            ${items}
            <div style="margin-top:8px;font-weight:700;color:var(--text)">
              Total: ${money(o.total_amount)}
            </div>
            <div style="font-size:12px;margin-top:4px">
              Placed: ${new Date(o.created_at).toLocaleString()}
            </div>
          </div>
          <div class="order-actions">
            ${canEdit ? `<button class="btn-edit" onclick="editOrder(${o.id})">Edit</button>` : ""}
            ${canCancel ? `<button class="btn-danger" onclick="cancelOrder(${o.id})">Cancel</button>` : ""}
          </div>
        </div>`;
    }).join("");
  } catch (e) {
    container.innerHTML = `<p style="color:#c00;text-align:center">
      Failed to load orders: ${escapeHtml(e.message)}</p>`;
  }
}

async function cancelOrder(id) {
  if (!confirm("Cancel this order? Stock will be restored.")) return;
  try {
    await api.cancelOrder(id);
    showToast("Order cancelled", "success");
    loadOrders();
  } catch (e) {
    showToast(e.message, "error");
  }
}

async function editOrder(id) {
  // Simple edit: re-fetch the order, let user change quantities via prompts
  // (A proper modal is a future enhancement)
  try {
    const order = await api.getOrder(id);
    const cart = {};
    for (const item of order.items) {
      const newQty = prompt(
        `Quantity for ${item.product_name} (current: ${item.quantity}):`,
        item.quantity
      );
      if (newQty === null) return; // cancelled
      const q = parseFloat(newQty);
      if (!q || q <= 0) { showToast("Invalid quantity", "error"); return; }
      cart[String(item.product_id)] = {
        name: item.product_name,
        price: item.price,
        unit: "unit",
        qty: q,
      };
    }
    const items = Object.entries(cart).map(([pid, it]) => ({
      product_id: parseInt(pid),
      quantity: it.qty,
    }));
    await api.updateOrder(id, { items });
    showToast("Order updated", "success");
    loadOrders();
  } catch (e) {
    showToast(e.message, "error");
  }
}