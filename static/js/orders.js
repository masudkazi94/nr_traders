if (!guardCustomerPage()) {
  // redirected
} else {
  // 1. Render Header (only if authSlot exists on this page)
  if (document.getElementById("authSlot")) {
    renderHeaderAuth();
  }
  
  // 2. Load Orders
  loadOrders();
}

async function loadOrders() {
  const container = document.getElementById("ordersList");
  container.innerHTML = `<div style="text-align:center; padding: 40px;">Loading your orders...</div>`;
  
  try {
    // The API call to fetch orders
    const orders = await api.myOrders();
    
    if (!orders || orders.length === 0) {
      container.innerHTML = `<div style="text-align:center; padding: 60px; background: white; border-radius: 8px;">
        <h3>No orders found.</h3>
        <p style="color: #6b7280; margin-top: 10px;">Looks like you haven't ordered anything yet.</p>
        <a href="/" style="display: inline-block; margin-top: 20px; padding: 10px 20px; background: #10b981; color: white; text-decoration: none; border-radius: 5px;">Start Shopping</a>
      </div>`;
      return;
    }

    container.innerHTML = orders.map(o => {
      // Determine badge color
      let badgeColor = "#fef3c7"; // pending
      let badgeText = "#92400e";
      if (o.status === "delivered") { badgeColor = "#d1fae5"; badgeText = "#065f46"; }
      if (o.status === "cancelled") { badgeColor = "#fee2e2"; badgeText = "#991b1b"; }
      if (["confirmed", "packed", "dispatched"].includes(o.status)) { badgeColor = "#e0e7ff"; badgeText = "#3730a3"; }

      const items = o.items.map(i => `<li>${i.quantity} x ${i.product_name}</li>`).join("");
      const date = new Date(o.created_at).toLocaleDateString();

      return `
        <div style="background: white; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.1);">
          <div style="display: flex; justify-content: space-between; border-bottom: 1px solid #e5e7eb; padding-bottom: 15px; margin-bottom: 15px;">
            <div>
              <strong style="font-size: 16px;">Order #${o.id}</strong>
              <div style="color: #6b7280; font-size: 13px; margin-top: 4px;">${date}</div>
            </div>
            <div>
              <span style="background: ${badgeColor}; color: ${badgeText}; padding: 4px 10px; border-radius: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase;">
                ${o.status}
              </span>
            </div>
          </div>
          
          <div style="display: flex; justify-content: space-between; align-items: flex-end;">
            <div>
              <div style="font-size: 14px; font-weight: 600; margin-bottom: 8px;">Items:</div>
              <ul style="list-style: none; padding: 0; margin: 0; font-size: 14px; color: #4b5563;">
                ${items}
              </ul>
            </div>
            <div style="text-align: right;">
              <div style="font-size: 14px; color: #6b7280;">Total Paid</div>
              <div style="font-size: 20px; font-weight: 800; color: #10b981;">₹${o.total_amount}</div>
            </div>
          </div>
          
          ${o.status === "pending" ? `
            <div style="margin-top: 15px; text-align: right;">
              <button onclick="cancelOrder(${o.id})" style="background: #fee2e2; color: #991b1b; border: none; padding: 8px 16px; border-radius: 4px; cursor: pointer; font-weight: 600;">Cancel Order</button>
            </div>
          ` : ""}
        </div>
      `;
    }).join("");
    
  } catch (e) {
    console.error("Orders page error:", e);
    container.innerHTML = `<div style="text-align:center; padding: 40px; color: red;">Failed to load orders. Please refresh.</div>`;
  }
}

async function cancelOrder(id) {
  if (!confirm("Are you sure you want to cancel this order?")) return;
  try {
    await api.cancelOrder(id);
    alert("Order cancelled successfully.");
    loadOrders();
  } catch (e) {
    alert("Failed to cancel: " + e.message);
  }
}