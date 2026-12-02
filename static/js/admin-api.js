// Admin API wrapper — every call is owner-guarded on the backend,
// but we also attach the JWT here for convenience.
const API_BASE = window.KIRANA_API_BASE || "/api/v1";

async function adminFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = localStorage.getItem("kirana_token");
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(API_BASE + path, { ...options, headers });

  if (res.status === 401 || res.status === 403) {
    localStorage.removeItem("kirana_token");
    localStorage.removeItem("kirana_user");
    location.href = "/login.html";
    throw new Error("Session expired or not authorized");
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try { const b = await res.json(); detail = b.detail || detail; } catch {}
    throw new Error(detail);
  }
  return res.status === 204 ? null : res.json();
}

const adminApi = {
  stats:         ()       => adminFetch("/admin/stats"),
  allOrders:     ()       => adminFetch("/admin/all"), // Fixed path!
  updateStatus:  (id, status) => adminFetch(`/orders/${id}/status?new_status=${status}`, { method: "PUT" }),
  
  products:      ()       => adminFetch("/admin/products"),
  addProduct:    (data)   => adminFetch("/products", { method: "POST", body: JSON.stringify(data) }),
  updateProduct: (id, data) => adminFetch(`/products/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  toggleProduct: (id)     => adminFetch(`/products/${id}/toggle`, { method: "PUT" }),
};