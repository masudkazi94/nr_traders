const CART_KEY = "kirana_cart";

function getCart() {
  try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; }
  catch { return {}; }
}
function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartBadge();
}
function cartCount() { return Object.keys(getCart()).length; }
function updateCartBadge() {
  const el = document.getElementById("cartBadge");
  if (!el) return;
  const n = cartCount();
  el.textContent = n;
  el.classList.toggle("hidden", n === 0);
}
function addToCart(product, qty) {
  const cart = getCart();
  const key = String(product.id);
  const existing = cart[key]?.qty || 0;
  cart[key] = {
    name: product.name, price: product.price,
    unit: product.unit, qty: existing + qty,
  };
  saveCart(cart);
  showToast(`Added ${qty} ${product.unit} of ${product.name}`, "success");
}
function clearCart() { localStorage.removeItem(CART_KEY); updateCartBadge(); }