function getUser() {
  try { return JSON.parse(localStorage.getItem("kirana_user") || "null"); }
  catch { return null; }
}

function setAuth(token, user) {
  localStorage.setItem("kirana_token", token);
  localStorage.setItem("kirana_user", JSON.stringify(user));
}

function clearAuth() {
  localStorage.removeItem("kirana_token");
  localStorage.removeItem("kirana_user");
}

// Customer pages: owners should not shop
function guardCustomerPage() {
  const u = getUser();
  if (u?.role === "owner") { location.href = "/login.html"; return false; }
  return true;
}

function renderHeaderAuth() {
  const slot = document.getElementById("authSlot");
  if (!slot) return;
  const u = getUser();
  if (u) {
    slot.innerHTML = `
      <span class="greeting">Hi, ${u.name.split(" ")[0]}</span>
      <button class="btn-login" onclick="logout()">Logout</button>`;
  } else {
    slot.innerHTML = `<button class="btn-login" onclick="location.href='/login.html'">Login</button>`;
  }
}

function logout() {
  if (!confirm("Logout?")) return;
  clearAuth();
  location.href = "/";
}