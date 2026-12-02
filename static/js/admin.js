// Admin Dashboard Script

// 1. Verify Authentication & Role
const userStr = localStorage.getItem("kirana_user");
if (!userStr) {
  window.location.href = "/login.html";
}
const user = JSON.parse(userStr);

// Setup UI based on role
document.getElementById("userName").textContent = user.name;
document.getElementById("userRole").textContent = user.role.toUpperCase();

if (user.role === "owner") {
  document.querySelectorAll(".owner-only").forEach(el => el.classList.remove("hidden"));
  document.getElementById("orderRoleIndicator").textContent = "Viewing as Owner";
} else if (user.role === "employee") {
  document.getElementById("orderRoleIndicator").textContent = "Viewing as Order Specialist";
}

// Logout function
function logout() {
  localStorage.removeItem("kirana_token");
  localStorage.removeItem("kirana_user");
  window.location.href = "/login.html";
}

// 2. Tab Switching
function switchTab(tabId) {
  // Hide all sections
  document.querySelectorAll(".tab-section").forEach(el => el.classList.add("hidden"));
  // Deactivate all nav links
  document.querySelectorAll(".sidebar nav a").forEach(el => el.classList.remove("active"));
  
  // Show selected section
  document.getElementById(`tab-${tabId}`).classList.remove("hidden");
  
  // Highlight selected nav link (basic matching)
  if (event && event.target) {
    event.target.classList.add("active");
  } else {
    // If called programmatically, activate the first matching link
    const link = document.querySelector(`.sidebar nav a[onclick*="${tabId}"]`);
    if (link) link.classList.add("active");
  }

  // Load data if switching to specific tabs
  if (tabId === "orders") loadOrders();
  if (tabId === "products") loadProducts();
}

// 3. Load Orders (Placeholder Data for UI)
async function loadOrders() {
  const tbody = document.getElementById("ordersBody");
  tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;">Loading orders...</td></tr>`;
  
  try {
    const orders = await adminApi.allOrders();
    
    if (orders.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;">No orders yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = orders.map(o => {
      let actionBtn = "";
      
      // The flow logic based on status
      if (o.status === "pending") {
        actionBtn = `<button class="btn-action" style="background:#10b981;" onclick="changeOrderStatus(${o.id}, 'confirmed')">Confirm Order</button>`;
      } else if (o.status === "confirmed") {
        // For Packer
        actionBtn = `<button class="btn-action" style="background:#6366f1;" onclick="changeOrderStatus(${o.id}, 'packed')">Mark Packed</button>`;
      } else if (o.status === "packed") {
        // For Delivery Boy
        actionBtn = `<button class="btn-action" style="background:#f59e0b;" onclick="changeOrderStatus(${o.id}, 'dispatched')">Out for Delivery</button>`;
      } else if (o.status === "dispatched") {
        actionBtn = `<button class="btn-action" style="background:#0ea5e9;" onclick="changeOrderStatus(${o.id}, 'delivered')">Mark Delivered</button>`;
      } else if (o.status === "delivered") {
        actionBtn = `<span style="color:#059669; font-weight:bold;">✓ Delivered</span>`;
      } else if (o.status === "cancelled") {
        actionBtn = `<span style="color:#dc2626; font-weight:bold;">Cancelled</span>`;
      }

      // Format items array into a string list
      const itemsStr = o.items.map(i => `${i.quantity}x ${i.product_name}`).join(", ");
      
      // Format date
      const dateStr = new Date(o.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});

      return `
        <tr>
          <td>
            <strong>#${o.id}</strong><br>
            <span style="font-size:11px; color:#9ca3af;">${dateStr}</span>
          </td>
          <td>
            <strong>${o.customer_name}</strong><br>
            <span style="font-size:12px; color:#6b7280;">${o.customer_phone}</span>
          </td>
          <td style="font-size:13px; color:#4b5563; max-width: 200px;">
            ${o.delivery_address || 'No address provided'}
          </td>
          <td style="font-size:13px;">${itemsStr}</td>
          <td>₹${o.total_amount}</td>
          <td><span class="status-badge status-${o.status}">${o.status.toUpperCase()}</span></td>
          <td>${actionBtn}</td>
        </tr>
      `;
    }).join("");
    
  } catch (error) {
    console.error(error);
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:red;">Failed to load orders.</td></tr>`;
  }
}

async function changeOrderStatus(orderId, newStatus) {
  if (!confirm(`Change order #${orderId} to ${newStatus}?`)) return;
  
  try {
    await adminApi.updateStatus(orderId, newStatus);
    loadOrders(); // Refresh table
  } catch (e) {
    alert("Error: " + e.message);
  }
}

// 4. Load Products (Placeholder Data for UI)
async function loadProducts() {
  const tbody = document.getElementById("productsBody");
  tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">Loading...</td></tr>`;
  
  try {
    const products = await adminApi.products();
    if (!products.length) {
       tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">No products in database. Add one above.</td></tr>`;
       return;
    }
    
    tbody.innerHTML = products.map(p => `
      <tr>
        <td><strong>${p.name}</strong></td>
        <td>₹${p.price}</td>
        <td>${p.stock_qty}</td>
        <td>${p.is_active ? '🟢 Active' : '🔴 Hidden'}</td>
        <td><button class="btn-action">Edit</button></td>
      </tr>
    `).join("");
  } catch (error) {
    console.error(error);
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:red;">Failed to load products.</td></tr>`;
  }
}

// --- PRODUCT MODAL LOGIC ---
function openProductModal() {
  document.getElementById("productModal").style.display = "flex";
}

function closeProductModal() {
  document.getElementById("productModal").style.display = "none";
  document.getElementById("pName").value = "";
  document.getElementById("pPrice").value = "";
  document.getElementById("pUnit").value = "";
  document.getElementById("pStock").value = "";
}

async function saveProduct() {
  const name = document.getElementById("pName").value.trim();
  const price = parseFloat(document.getElementById("pPrice").value);
  const unit = document.getElementById("pUnit").value.trim();
  const stock = parseFloat(document.getElementById("pStock").value);

  if (!name || !price || !unit || isNaN(stock)) {
    alert("Please fill all fields correctly.");
    return;
  }

  try {
    await adminApi.addProduct({ name, price, unit, stock_qty: stock });
    closeProductModal();
    loadProducts(); // Refresh the table
  } catch (e) {
    alert("Error: " + e.message);
  }
}

// Initialize
loadOrders();