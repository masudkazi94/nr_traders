// Centralized API wrapper. Every fetch goes through here.
const API_BASE = window.KIRANA_API_BASE || "/api/v1";

function getToken() {
  return localStorage.getItem("kirana_token");
}

async function apiFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(API_BASE + path, { ...options, headers });
  } catch (e) {
    throw new Error("Network error — is the server running?");
  }

  if (res.status === 401) {
    localStorage.removeItem("kirana_token");
    localStorage.removeItem("kirana_user");
    if (!location.pathname.endsWith("login.html")) {
      location.href = "/login.html";
    }
    throw new Error("Session expired. Please login.");
  }

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try { const body = await res.json(); detail = body.detail || detail; } catch {}
    throw new Error(detail);
  }
  return res.status === 204 ? null : res.json();
}

const api = {
  // Auth
  register: (d) => apiFetch("/auth/register", { method: "POST", body: JSON.stringify(d) }),
  login:    (d) => apiFetch("/auth/login",    { method: "POST", body: JSON.stringify(d) }),
  me:       ()  => apiFetch("/auth/me"),

  // Products
  listProducts: ()   => apiFetch("/products"),
  getProduct:   (id) => apiFetch(`/products/${id}`),

  // Orders
  placeOrder:  (d)  => apiFetch("/orders",          { method: "POST", body: JSON.stringify(d) }),
  myOrders:    ()   => apiFetch("/orders/me"),
  getOrder:    (id) => apiFetch(`/orders/${id}`),
  cancelOrder: (id) => apiFetch(`/orders/${id}/cancel`, { method: "PUT" }),
  updateOrder: (id, d) => apiFetch(`/orders/${id}`, { method: "PUT", body: JSON.stringify(d) }),
};