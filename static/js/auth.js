// --- AUTHENTICATION HELPERS ---

function getUser() {
  try { return JSON.parse(localStorage.getItem("kirana_user") || "null"); }
  catch { return null; }
}

function getToken() {
  return localStorage.getItem("kirana_token");
}

function setAuth(token, user) {
  localStorage.setItem("kirana_token", token);
  localStorage.setItem("kirana_user", JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem("kirana_token");
  localStorage.removeItem("kirana_user");
}

// --- GUARDS (Page Protections) ---

// Customer pages: owners should not shop
function guardCustomerPage() {
  const u = getUser();
  if (u?.role === "owner") { location.href = "/admin.html"; return false; }
  return true;
}

// Admin pages: customers should not enter
function guardAdminPage() {
  const u = getUser();
  if (!u) { location.href = "/login.html"; return false; }
  if (u.role !== "owner" && u.role !== "employee") { location.href = "/"; return false; }
  return true;
}

// --- HEADER RENDERING ---

function renderHeaderAuth() {
  const slot = document.getElementById("authSlot");
  if (!slot) return;
  const u = getUser();
  if (u) {
    slot.innerHTML = `
      <a href="/orders.html" style="font-size:14px; font-weight:600; color:#4b5563; text-decoration:none; margin-right:12px;">My Orders</a>
      <span class="greeting" style="font-size:14px; color:#555; margin-right:8px;">Hi, ${u.name.split(" ")[0]}</span>
      <button class="btn-login" onclick="logout()">Logout</button>`;
  } else {
    slot.innerHTML = `<button class="btn-login" onclick="location.href='/login.html'">Login</button>`;
  }
}

function logout() {
  if (!confirm("Logout?")) return;
  clearAuth();
  location.href = "/login.html";
}