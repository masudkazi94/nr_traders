const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => '₹' + Number(n || 0).toFixed(2).replace(/\.00$/, '');
const dt = s => s ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z').toLocaleString('en-IN', {dateStyle:'medium', timeStyle:'short'}) : '';
const PH = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="100%" height="100%" fill="#eceae0"/><text x="50%" y="56%" font-size="90" text-anchor="middle">🛒</text></svg>');
const imgTag = (p, cls = '') => `<img class="${cls}" src="${esc(p.image_url || PH)}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src=PH">`;

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 3200);
}

function modal(html) {
  const o = document.createElement('div');
  o.className = 'overlay'; o.innerHTML = '<div class="modal">' + html + '</div>';
  document.body.appendChild(o);
  const close = () => o.remove();
  o.addEventListener('mousedown', e => { if (e.target === o) close(); });
  return { el: o.firstChild, close };
}

function makeApi(key) {
  const a = {
    get token() { return localStorage.getItem(key); },
    set token(v) { v ? localStorage.setItem(key, v) : localStorage.removeItem(key); },
    async req(method, path, body, isForm) {
      const h = {};
      if (a.token) h.Authorization = 'Bearer ' + a.token;
      if (body && !isForm) h['Content-Type'] = 'application/json';
      let r;
      try {
        r = await fetch('/api/v1' + path, { method, headers: h, body: body ? (isForm ? body : JSON.stringify(body)) : undefined });
      } catch { throw new Error('Cannot reach server. Check your internet connection.'); }
      let data = null; try { data = await r.json(); } catch {}
      if (!r.ok) {
        const d = data && data.detail;
        const e = new Error(Array.isArray(d) ? d.map(x => (x.loc ? x.loc[x.loc.length - 1] + ': ' : '') + x.msg).join(', ') : (d || 'Request failed (' + r.status + ')'));
        e.status = r.status; throw e;
      }
      return data;
    },
    get: p => a.req('GET', p),
    post: (p, b) => a.req('POST', p, b || {}),
    put: (p, b) => a.req('PUT', p, b || {}),
  };
  return a;
}

// Resize big phone photos in the browser (max 1000px JPEG) so uploads are fast and light
function compressImage(file, max = 1000) {
  return new Promise((res, rej) => {
    const img = new Image(), u = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob(b => b ? res(b) : rej(new Error('Could not process image')), 'image/jpeg', 0.82);
    };
    img.onerror = () => rej(new Error('That file is not a valid image'));
    img.src = u;
  });
}
async function uploadImage(api, file) {
  const fd = new FormData(); fd.append('file', await compressImage(file), 'product.jpg');
  return (await api.req('POST', '/uploads/image', fd, true)).url;
}

// Add / edit product form, shared by Admin (vendors list given) and Vendor portal (no vendors list)
function productModal({ api, base, vendors, product, onSaved }) {
  const p = product || {}, edit = !!p.id;
  let img = p.image_url || '';
  const units = ['kg', 'g', 'litre', 'ml', 'piece', 'packet', 'dozen', 'box'];
  const m = modal(`<h3>${edit ? 'Edit' : 'Add'} product</h3>
    ${vendors ? `<label>Vendor *</label><select id="pv"><option value="">Select vendor</option>${vendors.map(v => `<option value="${v.id}" ${v.id == p.vendor_id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>` : ''}
    <label>Product name *</label><input id="pn" value="${esc(p.name)}">
    <div class="grid2"><div><label>Price (₹) *</label><input id="pp" type="number" min="0" step="0.01" value="${p.price ?? ''}"></div>
    <div><label>Unit *</label><input id="pu" list="units" value="${esc(p.unit)}" placeholder="kg, packet…"><datalist id="units">${units.map(u => `<option value="${u}">`).join('')}</datalist></div></div>
    <label>Stock quantity *</label><input id="ps" type="number" min="0" step="any" value="${p.stock_qty ?? ''}">
    <label>Short description (shown on product card)</label><input id="pd" maxlength="140" value="${esc(p.description)}">
    <label>Product details (brand, ingredients, shelf life, how to use…)</label><textarea id="pt" rows="5">${esc(p.details)}</textarea>
    <label>Product image</label>
    <div class="imgbox"><img id="pi" src="${esc(img || PH)}" onerror="this.onerror=null;this.src=PH"><div class="sp"><input type="file" id="pf" accept="image/*"><small id="pst" class="mut">JPG/PNG/WEBP. Resized automatically.</small></div></div>
    <div class="err" id="pe"></div>
    <div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn sec" id="px">Cancel</button><button class="btn" id="psv">Save product</button></div>`);
  const q = s => $(s, m.el);
  q('#px').onclick = m.close;
  q('#pf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    q('#psv').disabled = true; q('#pst').textContent = 'Uploading…';
    try {
      img = await uploadImage(api, f);
      q('#pi').src = img; q('#pst').textContent = 'Image uploaded ✓';
    } catch (er) { q('#pst').textContent = ''; q('#pe').textContent = er.message; }
    q('#psv').disabled = false;
  };
  q('#psv').onclick = async () => {
    q('#pe').textContent = '';
    const body = {
      name: q('#pn').value.trim(), price: parseFloat(q('#pp').value), unit: q('#pu').value.trim(),
      stock_qty: parseFloat(q('#ps').value), description: q('#pd').value.trim() || null,
      details: q('#pt').value.trim() || null, image_url: img || null,
    };
    if (vendors) body.vendor_id = parseInt(q('#pv').value) || null;
    if (vendors && !body.vendor_id) return q('#pe').textContent = 'Please select a vendor';
    if (!body.name) return q('#pe').textContent = 'Product name is required';
    if (!(body.price > 0)) return q('#pe').textContent = 'Enter a valid price';
    if (!body.unit) return q('#pe').textContent = 'Unit is required';
    if (isNaN(body.stock_qty) || body.stock_qty < 0) return q('#pe').textContent = 'Enter stock quantity (0 or more)';
    q('#psv').disabled = true;
    try {
      await (edit ? api.put(`${base}/${p.id}`, body) : api.post(base, body));
      m.close(); toast(edit ? 'Product updated' : 'Product added'); onSaved && onSaved();
    } catch (er) { q('#pe').textContent = er.message; q('#psv').disabled = false; }
  };
}

// Shared shell for admin.html and vendor.html: login screen, header, tabs
async function staffApp(o) {
  const api = makeApi(o.key), root = $('#app');
  let user = null, current = null;
  async function start() {
    user = null;
    if (api.token) { try { user = (await api.get('/auth/me')).user; } catch {} }
    if (!user) return loginView('');
    if (user.role !== o.role) { api.token = null; return loginView('This account does not have access to this page.'); }
    shell();
  }
  function loginView(msg) {
    root.innerHTML = `<div class="card login"><h2>${esc(o.title)}</h2><label>Phone number</label><input id="lp" inputmode="numeric" maxlength="10"><label>Password</label><input id="lw" type="password"><button class="btn block" id="lb" style="margin-top:14px">Login</button><div class="err" id="le">${esc(msg)}</div></div>`;
    const go = async () => {
      $('#le').textContent = ''; $('#lb').disabled = true;
      try { const d = await api.post('/auth/login', { phone: $('#lp').value.trim(), password: $('#lw').value }); api.token = d.access_token; await start(); }
      catch (e) { $('#le').textContent = e.message; $('#lb').disabled = false; }
    };
    $('#lb').onclick = go; $('#lw').onkeydown = e => { if (e.key === 'Enter') go(); };
  }
  function shell() {
    root.innerHTML = `<div class="top"><b>${esc(o.title)}</b><span class="sp"></span><small>${esc(user.name)}</small><button class="btn" id="lo">Logout</button></div>
      <div class="tabs">${o.tabs.map(t => `<button data-t="${t.id}">${t.label}</button>`).join('')}</div><div class="page" id="content"></div>`;
    $('#lo').onclick = () => { api.token = null; location.reload(); };
    const ctx = { api, user, show };
    function show(id) {
      current = id;
      document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === id));
      const el = $('#content'); el.innerHTML = '<p class="mut">Loading…</p>';
      o.tabs.find(t => t.id === id).render(el, ctx).catch(e => {
        if (e.status === 401) return start();
        el.innerHTML = `<div class="card err">${esc(e.message)}</div>`;
      });
    }
    document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => show(b.dataset.t));
    ctx.reload = () => show(current);
    show(o.tabs[0].id);
    o.onReady && o.onReady(ctx);
  }
  start();
}
const statusBadge = s => `<span class="badge b-${esc(s)}">${esc(s)}</span>`;