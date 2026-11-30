// ===== Owner-only guard =====
(function guard() {
  let user;
  try { user = JSON.parse(localStorage.getItem("kirana_user") || "null"); } catch {}
  if (!user) { location.href = "/login.html"; return; }
  if (user.role !== "owner") { location.href = "/"; return; }
  renderSidebarUser(user);
})();

function renderSidebarUser(user) {
  document.getElementById("userName").textContent = user.name;
  document.getElementById("userRole").textContent = user.role;
}

function logout() {
  if (!confirm("Logout?")) return;
  localStorage.removeItem("kirana_token");
  localStorage.removeItem("kirana_user");
  location.href = "/login.html";
}

// ===== Formatting =====
function money(n) { return "₹" + Number(n).toFixed(2); }
function fmtDate(s) { return s ? new Date(s).toLocaleString() : "—"; }

// ===== Stats =====
async function loadStats() {
  try {
    const s = await adminApi.stats();
    document.getElementById("statTotal").textContent = s.total_orders;
    document.getElementById("statPending").textContent = s.pending_orders;
    document.getElementById("statToday").textContent = money(s.revenue_today);
    document.getElementById("statPendingRev").textContent = s.dispatched_today + " dispatched today";
    document.getElementById("statTotalRev").textContent = money(s.revenue_total);
  } catch (e) {
    console.error("Stats failed:", e);
  }
}

// ===== Orders table =====
async function loadOrders() {
  const tbody = document.getElementById("ordersBody");
  try {
    const orders = await adminApi.allOrders();
    document.getElementById("orderCount").textContent = orders.length + " total";

    if (!orders.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="7">No orders yet</td></tr>`;
      return;
    }

    tbody.innerHTML = orders.map(o => {
      const items = o.items.map(i =>
        `${escapeHtml(i.product_name)} × ${i.quantity}`
      ).join("<br>");
      const action = o.status === "pending"
        ? `<button class="btn-sm btn-dispatch" onclick="dispatchOrder(${o.id})">Dispatch</button>`
        : "—";
      return `<tr>
        <td>#${o.id}</td>
        <td>${escapeHtml(o.customer_name)}<br>
            <small style="color:#888">${escapeHtml(o.customer_phone)}</small></td>
        <td>${items}</td>
        <td>${money(o.total_amount)}</td>
        <td><span class="badge ${o.status}">${o.status}</span></td>
        <td>${fmtDate(o.created_at)}</td>
        <td>${action}</td>
      </tr>`;
    }).join("");
  } catch (e) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Failed to load: ${escapeHtml(e.message)}</td></tr>`;
  }
}

async function dispatchOrder(id) {
  if (!confirm(`Mark order #${id} as dispatched?`)) return;
  try {
    await adminApi.dispatch(id);
    showToast(`Order #${id} dispatched`, "success");
    loadOrders();
    loadStats();
  } catch (e) {
    showToast(e.message, "error");
  }
}

// ===== Utilities (escapeHtml + showToast) =====
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
}
function showToast(msg, kind) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
  t.textContent = msg;
  t.className = "toast show " + (kind || "");
  clearTimeout(window._tt); window._tt = setTimeout(() => t.className = "toast", 2400);
}

// ===== Live SSE =====
function initSSE() {
  const dot = document.getElementById("liveDot");
  const label = document.getElementById("liveLabel");
  const es = new EventSource(API_BASE + "/orders/stream");

  es.onopen = () => {
    dot.classList.add("on");
    label.textContent = "Live — new orders appear instantly";
  };
  es.onmessage = (e) => {
    console.log("SSE push:", e.data);
    loadOrders();
    loadStats();
  };
  es.onerror = () => {
    dot.classList.remove("on");
    label.textContent = "Reconnecting…";
  };
}

// ===== Init =====
loadStats();
loadOrders();
initSSE();
setInterval(loadStats, 30000);