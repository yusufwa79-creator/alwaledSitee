"use strict";

/* =========================================================
   الوليد تكستايل — لوحة التحكم (Vanilla JS)
   تتصل بمسارات الـ API على نفس الأصل عبر fetch + كوكي الجلسة
   ========================================================= */

/* ===================== أدوات مساعدة ===================== */
const $ = (id) => document.getElementById(id);

function esc(v){
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function num(v){
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

function money(v){
  const n = Number(v);
  if (!isFinite(n)) return "—";
  return n.toLocaleString("en-US", { maximumFractionDigits: 2 }) + " ج.م";
}

function digitsOnly(v){
  return String(v == null ? "" : v).replace(/\D/g, "");
}

function formatDate(str){
  const m = String(str || "").match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!m) return esc(str || "");
  return `${m[3]}/${m[2]}/${m[1]} - ${m[4]}:${m[5]}`;
}

/* ===================== إشعار التوست ===================== */
let toastTimer;
function toast(msg, type){
  const el = $("toast");
  el.className = "toast show " + (type === "error" ? "error" : "success");
  $("toastMsg").textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}

/* ===================== غلاف fetch ===================== */
async function api(path, opts){
  opts = opts || {};
  const res = await fetch(path, {
    method: opts.method || "GET",
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });

  let data = null;
  const text = await res.text();
  if (text){ try { data = JSON.parse(text); } catch { data = null; } }

  if (!res.ok){
    const err = new Error((data && data.error) || "تعذّر تنفيذ الطلب");
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ===================== حالة تحميل على الأزرار ===================== */
function setLoading(btn, on, loadingLabel){
  if (!btn) return;
  if (on){
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.disabled = true;
    btn.classList.add("loading");
    if (loadingLabel) btn.textContent = loadingLabel;
  } else {
    btn.disabled = false;
    btn.classList.remove("loading");
    if (btn.dataset.label) btn.textContent = btn.dataset.label;
  }
}

/* ===================== الثوابت ===================== */
const STATUSES = ["جديد", "تم التواصل", "تم التجهيز", "تم التسليم", "ملغي"];
const STATUS_CLASS = {
  "جديد": "s-new",
  "تم التواصل": "s-contact",
  "تم التجهيز": "s-ready",
  "تم التسليم": "s-done",
  "ملغي": "s-cancel"
};

/* ===================== التبويبات ===================== */
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    const panel = $("panel-" + tab.dataset.tab);
    if (panel) panel.classList.add("active");
  });
});

/* ===================== الدخول / الخروج ===================== */
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("loginBtn");
  const errBox = $("loginError");
  errBox.hidden = true;

  setLoading(btn, true, "جارٍ الدخول...");
  try {
    await api("/api/auth/login", {
      method: "POST",
      body: { email: $("loginEmail").value.trim(), password: $("loginPass").value }
    });
    $("loginPass").value = "";
    await enterDashboard();
  } catch (err) {
    errBox.textContent = err.message;
    errBox.hidden = false;
  } finally {
    setLoading(btn, false);
  }
});

$("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method: "POST" }); } catch { /* تجاهل */ }
  location.reload();
});

async function enterDashboard(){
  $("loginScreen").hidden = true;
  $("admin").hidden = false;
  await Promise.all([loadProducts(), loadOrders(), loadSettings(), loadCoupons(), loadTopProducts()]);
}

/* ===================== تبويب المنتجات ===================== */
let PRODUCTS = [];
let selectedId = null;

function prodThumb(p){
  if (p.img){
    return `<img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy" />`;
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M3 14h18"/></svg>`;
}

function renderProducts(){
  $("prodCount").textContent = PRODUCTS.length;
  const box = $("prodList");

  if (!PRODUCTS.length){
    box.innerHTML = `<p class="empty">لا توجد أقمشة بعد. أضِف أول قماش من النموذج.</p>`;
    return;
  }

  box.innerHTML = PRODUCTS.map((p) => `
    <div class="prod-row${selectedId !== null && String(selectedId) === String(p.id) ? " selected" : ""}">
      <div class="prod-thumb">${prodThumb(p)}</div>
      <div class="prod-info">
        <b>${esc(p.name)}</b>
        <span class="prod-meta">${esc(p.code)} • ${esc(p.type || "—")}${p.color ? " • " + esc(p.color) : ""}</span>
        <span class="prod-meta"><span class="p-price">${money(p.price)}</span> / المتر • المتاح: ${num(p.stock).toLocaleString("en-US")} م</span>
      </div>
      <div class="prod-actions">
        <button type="button" class="mini-btn" data-edit="${esc(p.id)}">تعديل</button>
        <button type="button" class="mini-btn danger" data-del="${esc(p.id)}">حذف</button>
      </div>
    </div>`).join("");
}

async function loadProducts(){
  try {
    PRODUCTS = await api("/api/products");
    renderProducts();
  } catch (err) {
    toast(err.message, "error");
  }
}

function resetProdForm(){
  selectedId = null;
  $("productForm").reset();
  $("prodId").value = "";
  $("prodFormTitle").textContent = "إضافة قماش جديد";
  $("prodSaveBtn").textContent = "إضافة قماش";
  $("prodCancelBtn").hidden = true;
  setImgPreview("");
  renderProducts();
}

$("prodCancelBtn").addEventListener("click", () => {
  resetProdForm();
  $("prodFormTitle").scrollIntoView({ behavior: "smooth", block: "start" });
});

$("productForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("prodSaveBtn");

  const data = {
    code: $("pCode").value.trim(),
    name: $("pName").value.trim(),
    type: $("pType").value,
    color: $("pColor").value.trim(),
    width: num($("pWidth").value),
    price: num($("pPrice").value),
    minMeters: num($("pMin").value),
    stock: num($("pStock").value),
    desc: $("pDesc").value.trim(),
    img: $("pImg").value.trim()
  };

  if (!data.code){ toast("كود القماش مطلوب", "error"); return; }
  if (!data.name){ toast("اسم القماش مطلوب", "error"); return; }

  setLoading(btn, true, "جارٍ الحفظ...");
  try {
    if (selectedId !== null){
      await api("/api/products/" + encodeURIComponent(selectedId), { method: "PUT", body: data });
      toast("تم حفظ التعديلات");
    } else {
      await api("/api/products", { method: "POST", body: data });
      toast("تمت إضافة القماش");
    }
    resetProdForm();
    await loadProducts();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
});

function editProduct(id){
  const p = PRODUCTS.find((x) => String(x.id) === String(id));
  if (!p) return;

  selectedId = p.id;
  $("prodId").value = p.id;
  $("pCode").value = p.code || "";
  $("pName").value = p.name || "";
  $("pType").value = p.type || "مخمل";
  $("pColor").value = p.color || "";
  $("pWidth").value = p.width != null ? p.width : "";
  $("pPrice").value = p.price != null ? p.price : "";
  $("pMin").value = p.minMeters != null ? p.minMeters : "";
  $("pStock").value = p.stock != null ? p.stock : "";
  $("pDesc").value = p.desc || "";
  $("pImg").value = p.img || "";

  $("prodFormTitle").textContent = "تعديل القماش";
  $("prodSaveBtn").textContent = "حفظ التعديلات";
  $("prodCancelBtn").hidden = false;
  setImgPreview(p.img || "");
  renderProducts();

  $("prodFormTitle").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ===================== رفع صورة القماش من الجهاز ===================== */
function setImgPreview(url){
  const box = $("imgPreview"), img = $("imgPreviewImg");
  if (!box || !img) return;
  if (url){ img.src = url; box.hidden = false; }
  else { img.removeAttribute("src"); box.hidden = true; }
}

$("pImg").addEventListener("input", () => setImgPreview($("pImg").value.trim()));

$("pImgFile").addEventListener("change", async (e) => {
  const input = e.target;
  const file = input.files && input.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024){ toast("حجم الصورة كبير — الحد الأقصى 5 ميجا", "error"); input.value = ""; return; }

  let dataUrl;
  try {
    dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("تعذّر قراءة الصورة"));
      reader.readAsDataURL(file);
    });
  } catch (err) { toast(err.message, "error"); input.value = ""; return; }

  input.disabled = true;
  try {
    const res = await api("/api/upload", { method: "POST", body: { name: file.name, data: dataUrl } });
    $("pImg").value = res.url;
    setImgPreview(res.url);
    toast("تم رفع الصورة");
  } catch (err) {
    toast(err.message, "error");
  } finally {
    input.disabled = false;
    input.value = "";
  }
});

$("imgClearBtn").addEventListener("click", () => {
  $("pImg").value = "";
  setImgPreview("");
  $("pImgFile").value = "";
});

$("prodList").addEventListener("click", async (e) => {
  const editBtn = e.target.closest("[data-edit]");
  if (editBtn){ editProduct(editBtn.dataset.edit); return; }

  const delBtn = e.target.closest("[data-del]");
  if (delBtn){
    const p = PRODUCTS.find((x) => String(x.id) === String(delBtn.dataset.del));
    if (!confirm(`هل تريد حذف «${p ? p.name : "القماش"}»؟`)) return;
    try {
      await api("/api/products/" + encodeURIComponent(delBtn.dataset.del), { method: "DELETE" });
      if (selectedId !== null && String(selectedId) === String(delBtn.dataset.del)) resetProdForm();
      toast("تم حذف القماش");
      await loadProducts();
    } catch (err) {
      toast(err.message, "error");
    }
  }
});

/* ===================== تبويب الطلبات ===================== */
let ORDERS = [];

function statusOptions(current){
  return STATUSES.map((s) =>
    `<option value="${esc(s)}"${s === current ? " selected" : ""}>${esc(s)}</option>`
  ).join("");
}

function waLink(o){
  const d = digitsOnly(o.customer && o.customer.phone);
  if (!d) return null;
  const intl = "2" + d.replace(/^0+/, "");
  const msg = `مرحباً ${o.customer.name || ""}، بخصوص طلبكم رقم ${o.id} من الوليد تكستايل.`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(msg)}`;
}

function telLink(o){
  const d = digitsOnly(o.customer && o.customer.phone);
  return d ? "tel:" + d : null;
}

function renderOrders(){
  const box = $("orderList");

  if (!ORDERS.length){
    box.innerHTML = `<p class="empty">لا توجد طلبات مطابقة.</p>`;
    return;
  }

  box.innerHTML = ORDERS.map((o) => {
    const c = o.customer || {};
    const cls = STATUS_CLASS[o.status] || "s-contact";

    const items = (o.items || []).map((it) => {
      const lineTotal = num(it.price) * num(it.meters);
      return `<tr>
        <td data-label="الصنف">${esc(it.name)}</td>
        <td data-label="الكود">${esc(it.code || "—")}</td>
        <td data-label="سعر المتر">${money(it.price)}</td>
        <td data-label="الأمتار">${num(it.meters).toLocaleString("en-US")}</td>
        <td data-label="الإجمالي">${money(lineTotal)}</td>
      </tr>`;
    }).join("") || `<tr><td data-label="الصنف" colspan="5">لا توجد أصناف</td></tr>`;

    const wa = waLink(o);
    const tel = telLink(o);

    return `
      <div class="order-card">
        <div class="order-top">
          <div>
            <div class="order-id">${esc(o.id)}</div>
            <div class="order-date">${formatDate(o.date)}</div>
          </div>
          <span class="badge ${cls}">${esc(o.status)}</span>
        </div>

        <div class="cust">
          <span class="cust-row"><b>${esc(c.name || "—")}</b></span>
          <span class="cust-row"><span>موبايل:</span>${esc(c.phone || "—")}</span>
          ${c.city ? `<span class="cust-row"><span>المدينة:</span>${esc(c.city)}</span>` : ""}
          ${c.address ? `<span class="cust-row"><span>العنوان:</span>${esc(c.address)}</span>` : ""}
          ${c.note ? `<span class="cust-row"><span>ملاحظات:</span>${esc(c.note)}</span>` : ""}
        </div>

        <table class="items-table">
          <thead>
            <tr><th>الصنف</th><th>الكود</th><th>سعر المتر</th><th>الأمتار</th><th>الإجمالي</th></tr>
          </thead>
          <tbody>${items}</tbody>
        </table>

        ${num(o.discount) > 0 ? `
        <div class="order-sub"><span>الإجمالي قبل الخصم</span><span>${money(o.total)}</span></div>
        <div class="order-sub"><span>خصم ${esc(o.coupon)}</span><span>− ${money(o.discount)}</span></div>` : ""}

        <div class="order-total">
          <span>${num(o.discount) > 0 ? "الإجمالي بعد الخصم" : "إجمالي الطلب"}</span>
          <b>${money(num(o.total) - num(o.discount))}</b>
        </div>

        <div class="order-actions">
          <select data-status="${esc(o.id)}" aria-label="حالة الطلب">${statusOptions(o.status)}</select>
          ${wa ? `<a class="act-btn wa" href="${esc(wa)}" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 12a9 9 0 0 1-13.3 7.9L3 21l1.2-4.5A9 9 0 1 1 21 12Z"/><path d="M8.5 9.5c0 3.5 2.5 6 6 6l1.3-1.7-2-1-.9 1a5 5 0 0 1-2.7-2.7l1-.9-1-2Z"/></svg>
            واتساب</a>` : ""}
          ${tel ? `<a class="act-btn call" href="${esc(tel)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h3l1.5 4-2 1.5a12 12 0 0 0 5 5l1.5-2 4 1.5v3a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2Z"/></svg>
            اتصال</a>` : ""}
          <button type="button" class="act-btn del" data-delorder="${esc(o.id)}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>
            حذف</button>
        </div>
      </div>`;
  }).join("");
}

async function loadOrders(){
  const status = $("orderFilter").value;
  try {
    const path = "/api/orders" + (status ? "?status=" + encodeURIComponent(status) : "");
    ORDERS = await api(path);
    renderOrders();
  } catch (err) {
    if (err.status === 401){ location.reload(); return; }
    toast(err.message, "error");
  }
}

$("orderFilter").addEventListener("change", loadOrders);

$("ordersRefreshBtn").addEventListener("click", async () => {
  const btn = $("ordersRefreshBtn");
  setLoading(btn, true, "جارٍ التحديث...");
  await loadOrders();
  setLoading(btn, false);
});

$("orderList").addEventListener("change", async (e) => {
  const sel = e.target.closest("[data-status]");
  if (!sel) return;
  const code = sel.dataset.status;
  sel.disabled = true;
  try {
    await api("/api/orders/" + encodeURIComponent(code), { method: "PATCH", body: { status: sel.value } });
    toast("تم تحديث حالة الطلب");
  } catch (err) {
    toast(err.message, "error");
  } finally {
    sel.disabled = false;
    await loadOrders();
  }
});

$("orderList").addEventListener("click", async (e) => {
  const del = e.target.closest("[data-delorder]");
  if (!del) return;
  const code = del.dataset.delorder;
  if (!confirm(`هل تريد حذف الطلب ${code}؟`)) return;
  try {
    await api("/api/orders/" + encodeURIComponent(code), { method: "DELETE" });
    toast("تم حذف الطلب");
    await loadOrders();
  } catch (err) {
    toast(err.message, "error");
  }
});

/* ===================== تبويب الكوبونات ===================== */
let COUPONS = [];
let selectedCouponId = null;

function renderCoupons(){
  $("couponCount").textContent = COUPONS.length;
  const box = $("couponList");

  if (!COUPONS.length){
    box.innerHTML = `<p class="empty">لا توجد كوبونات بعد. أضِف أول كوبون من النموذج.</p>`;
    return;
  }

  box.innerHTML = COUPONS.map((c) => `
    <div class="prod-row coupon-row${c.active ? "" : " off"}${selectedCouponId !== null && String(selectedCouponId) === String(c.id) ? " selected" : ""}">
      <div class="coupon-badge">${esc(c.code)}</div>
      <div class="prod-info">
        <b>خصم ${c.kind === "amount" ? money(c.value) : num(c.value) + "%"}</b>
        <span class="prod-meta coupon-value">${c.kind === "amount" ? "مبلغ ثابت لكل طلب" : "نسبة من إجمالي الطلب"} • ${c.active ? "فعّال" : "موقوف"}</span>
      </div>
      <div class="prod-actions">
        <button type="button" class="mini-btn" data-cedit="${esc(c.id)}">تعديل</button>
        <button type="button" class="mini-btn danger" data-cdel="${esc(c.id)}">حذف</button>
      </div>
    </div>`).join("");
}

async function loadCoupons(){
  try {
    COUPONS = await api("/api/coupons");
    renderCoupons();
  } catch (err) {
    if (err.status === 401){ location.reload(); return; }
    toast(err.message, "error");
  }
}

function resetCouponForm(){
  selectedCouponId = null;
  $("couponForm").reset();
  $("couponId").value = "";
  $("couponFormTitle").textContent = "إضافة كوبون خصم";
  $("couponSaveBtn").textContent = "إضافة الكوبون";
  $("couponCancelBtn").hidden = true;
  renderCoupons();
}

$("couponCancelBtn").addEventListener("click", resetCouponForm);

$("couponForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("couponSaveBtn");
  const data = {
    code: $("cCode").value.trim().toUpperCase(),
    kind: $("cKind").value,
    value: num($("cValue").value),
    active: $("cActive").value === "1"
  };

  if (!data.code){ toast("كود الخصم مطلوب", "error"); return; }
  if (!(data.value > 0)){ toast("قيمة الخصم غير صحيحة", "error"); return; }

  setLoading(btn, true, "جارٍ الحفظ...");
  try {
    if (selectedCouponId !== null){
      await api("/api/coupons/" + encodeURIComponent(selectedCouponId), { method: "PUT", body: data });
      toast("تم حفظ التعديلات");
    } else {
      await api("/api/coupons", { method: "POST", body: data });
      toast("تمت إضافة الكوبون");
    }
    resetCouponForm();
    await loadCoupons();
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
});

function editCoupon(id){
  const c = COUPONS.find((x) => String(x.id) === String(id));
  if (!c) return;

  selectedCouponId = c.id;
  $("couponId").value = c.id;
  $("cCode").value = c.code || "";
  $("cKind").value = c.kind || "percent";
  $("cValue").value = c.value != null ? c.value : "";
  $("cActive").value = c.active ? "1" : "0";

  $("couponFormTitle").textContent = "تعديل الكوبون";
  $("couponSaveBtn").textContent = "حفظ التعديلات";
  $("couponCancelBtn").hidden = false;
  renderCoupons();

  $("couponFormTitle").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("couponList").addEventListener("click", async (e) => {
  const editBtn = e.target.closest("[data-cedit]");
  if (editBtn){ editCoupon(editBtn.dataset.cedit); return; }

  const delBtn = e.target.closest("[data-cdel]");
  if (delBtn){
    const c = COUPONS.find((x) => String(x.id) === String(delBtn.dataset.cdel));
    if (!confirm(`هل تريد حذف الكوبون «${c ? c.code : ""}»؟`)) return;
    try {
      await api("/api/coupons/" + encodeURIComponent(delBtn.dataset.cdel), { method: "DELETE" });
      if (selectedCouponId !== null && String(selectedCouponId) === String(delBtn.dataset.cdel)) resetCouponForm();
      toast("تم حذف الكوبون");
      await loadCoupons();
    } catch (err) {
      toast(err.message, "error");
    }
  }
});

/* ===================== الأكثر طلباً ===================== */
async function loadTopProducts(){
  const box = $("topList");
  if (!box) return;
  try {
    const top = await api("/api/admin/top-products?limit=8");
    if (!top.length){
      box.innerHTML = `<p class="empty">لا توجد مبيعات بعد. الأكثر طلباً هتظهر بعد أول طلبات.</p>`;
      return;
    }
    box.innerHTML = top.map((p, i) => `
      <div class="top-row">
        <span class="top-rank">${i + 1}</span>
        <div class="top-info">
          <b>${esc(p.name)}</b>
          <span>${esc(p.code || "—")} • ${money(p.price)} / المتر • ${num(p.sold_count).toLocaleString("en-US")} طلب</span>
        </div>
        <span class="top-meters">${num(p.sold_meters).toLocaleString("en-US")} م</span>
      </div>`).join("");
  } catch {
    box.innerHTML = `<p class="empty">تعذّر تحميل البيانات.</p>`;
  }
}

/* ===================== تبويب الإعدادات ===================== */
async function loadSettings(){
  try {
    const s = await api("/api/settings");
    $("sStoreName").value = s.store_name || "";
    $("sHashtag").value = s.hashtag || "";
    $("sSlogan").value = s.slogan || "";
    $("sAbout").value = s.about || "";
    $("sWhatsapp").value = s.whatsapp || "";
    $("sPhone1").value = s.phone1 || "";
    $("sPhone2").value = s.phone2 || "";
    $("sFacebook").value = s.facebook || "";
    $("sInstagram").value = s.instagram || "";
    $("sTiktok").value = s.tiktok || "";
    $("sAddress").value = s.address || "";
    $("sHours").value = s.hours || "";
    $("sMapQuery").value = s.map_query || "";
  } catch (err) {
    if (err.status === 401){ location.reload(); return; }
    toast(err.message, "error");
  }
}

$("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("settingsSaveBtn");

  const body = {
    store_name: $("sStoreName").value.trim(),
    hashtag: $("sHashtag").value.trim(),
    slogan: $("sSlogan").value.trim(),
    about: $("sAbout").value.trim(),
    whatsapp: digitsOnly($("sWhatsapp").value),
    phone1: $("sPhone1").value.trim(),
    phone2: $("sPhone2").value.trim(),
    facebook: $("sFacebook").value.trim(),
    instagram: $("sInstagram").value.trim(),
    tiktok: $("sTiktok").value.trim(),
    address: $("sAddress").value.trim(),
    hours: $("sHours").value.trim(),
    map_query: $("sMapQuery").value.trim()
  };

  setLoading(btn, true, "جارٍ الحفظ...");
  try {
    await api("/api/settings", { method: "PUT", body });
    toast("تم حفظ الإعدادات");
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
});

/* ===================== تبويب الحساب ===================== */
$("passwordForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = $("newPass").value;
  const confirmPass = $("confirmPass").value;

  if (pass.length < 6){ toast("كلمة المرور يجب أن تكون 6 أحرف على الأقل", "error"); return; }
  if (pass !== confirmPass){ toast("كلمتا المرور غير متطابقتين", "error"); return; }

  const btn = $("passSaveBtn");
  setLoading(btn, true, "جارٍ التغيير...");
  try {
    await api("/api/auth/change-password", { method: "POST", body: { password: pass } });
    $("passwordForm").reset();
    toast("تم تغيير كلمة المرور بنجاح");
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
});

/* ===================== البدء ===================== */
(async function init(){
  try {
    await api("/api/auth/me");
    await enterDashboard();
  } catch {
    $("loginScreen").hidden = false;
    $("admin").hidden = true;
  }
})();
